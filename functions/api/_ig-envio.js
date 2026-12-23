// Envio pelo Instagram (S18-02, spec-manychat-proprio.md).
//
// Único lugar que fala com a API de mensagens do Instagram (Facebook Login:
// graph.facebook.com com o token da página do Felipe). Antes de chamar a Meta,
// confere as regras dela; toda tentativa fica em ig_envios, inclusive as
// recusadas, para a tela mostrar por que algo não saiu.
//
// Regras (documentação oficial, conferida em 22/12/2026):
// - resposta privada: uma por comentário, até 7 dias depois do comentário;
// - direct: só até 24 horas depois da última mensagem da pessoa;
// - texto até 1.000 bytes; até 3 botões; até 13 respostas rápidas de 20 caracteres;
// - 750 respostas a comentários por hora por conta (acima disso, fila).
//
// Endpoint: `me/messages` com o token da página. Testado em 22/12/2026 com
// envio real: `<id da conta>/messages` devolve "usuário não encontrado".
//
// Nenhum token vai para registro ou log.
//
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.

export const GRAPH = 'https://graph.facebook.com/v21.0';
const HORA = 3600;
const DIA = 86400;

export const LIMITES = { bytes: 1000, botoes: 3, rapidas: 13, tituloRapida: 20, porHora: 750, diasComentario: 7, horasJanela: 24, tituloCartao: 80 };

const agora = () => Math.floor(Date.now() / 1000);
const bytes = (s) => new TextEncoder().encode(s).length;

/**
 * { texto, botoes?: [{ titulo, url } | { titulo, resposta }], rapidas?: [{ titulo, resposta }] }
 * → objeto `message` da Meta. Lança Error com o motivo quando quebra uma regra.
 */
export function montarMensagem({ texto, botoes = [], rapidas = [], imagem = null } = {}) {
  if (!texto || !String(texto).trim()) throw new Error('mensagem sem texto');
  const botao = (b) => (b.url ? { type: 'web_url', url: b.url, title: b.titulo } : { type: 'postback', title: b.titulo, payload: b.resposta });
  // Com imagem vai como cartão (generic template): imagem, texto de legenda e botões numa
  // mensagem só, o que também cabe na resposta privada (que permite uma mensagem).
  if (imagem) {
    if (!/^https:\/\//.test(String(imagem))) throw new Error('imagem sem endereço https');
    if ([...String(texto)].length > LIMITES.tituloCartao) throw new Error('com imagem, o texto vai até 80 caracteres');
    if (botoes.length > LIMITES.botoes) throw new Error('mais de 3 botões');
    if (rapidas.length) throw new Error('imagem e respostas rápidas não vão na mesma mensagem');
    const el = { title: String(texto), image_url: String(imagem) };
    if (botoes.length) el.buttons = botoes.map(botao);
    return { attachment: { type: 'template', payload: { template_type: 'generic', elements: [el] } } };
  }
  if (bytes(texto) > LIMITES.bytes) throw new Error('texto acima de 1.000 bytes');
  if (botoes.length > LIMITES.botoes) throw new Error('mais de 3 botões');
  if (rapidas.length > LIMITES.rapidas) throw new Error('mais de 13 respostas rápidas');
  if (rapidas.some((r) => String(r.titulo || '').length > LIMITES.tituloRapida)) throw new Error('resposta rápida com mais de 20 caracteres');
  if (botoes.length && rapidas.length) throw new Error('botões e respostas rápidas não vão na mesma mensagem');
  if (botoes.length) {
    return { attachment: { type: 'template', payload: { template_type: 'button', text: texto, buttons: botoes.map(botao) } } };
  }
  if (rapidas.length) return { text: texto, quick_replies: rapidas.map((r) => ({ content_type: 'text', title: r.titulo, payload: r.resposta })) };
  return { text: texto };
}

async function registrar(env, { tipo, alvo, status, motivo = null, texto = null, mensagemId = null, pedido = null }, t) {
  await env.DB.prepare(
    'INSERT INTO ig_envios (tipo, alvo, status, motivo, texto, mensagem_id, pedido, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  ).bind(tipo, alvo, status, motivo, texto, mensagemId, pedido, t).run();
  return { status, motivo, mensagem_id: mensagemId };
}

// Tira o token de qualquer texto que a Meta devolva.
const limpar = (s, env) => String(s || '').split(env.IG_PAGE_TOKEN || '\u0000').join('[token]').slice(0, 500);

async function chamarMeta(env, caminho, corpo) {
  const r = await fetch(`${GRAPH}/${caminho}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.IG_PAGE_TOKEN}` },
    body: JSON.stringify(corpo),
  });
  let dados = {};
  try { dados = await r.json(); } catch { /* corpo vazio */ }
  if (!r.ok || dados.error) return { erro: limpar(dados?.error?.message || `HTTP ${r.status}`, env) };
  return { id: dados.message_id || dados.id || null };
}

async function enviar(env, base, caminho, corpo, t) {
  const r = await chamarMeta(env, caminho, corpo);
  if (r.erro) return registrar(env, { ...base, status: 'erro', motivo: r.erro }, t);
  return registrar(env, { ...base, status: 'enviado', mensagemId: r.id }, t);
}

const semConfig = (env) => (!env.IG_PAGE_TOKEN || !env.IG_CONTA_ID ? 'Instagram não configurado' : null);

function mensagemOuMotivo(mensagem) {
  try { return { msg: montarMensagem(mensagem) }; } catch (e) { return { motivo: e.message }; }
}

/** Resposta privada a um comentário: { comentarioId, comentadoEm (unix), mensagem }. */
export async function respostaPrivada(env, { comentarioId, comentadoEm, mensagem }, t = agora()) {
  const base = { tipo: 'privada', alvo: String(comentarioId), texto: mensagem?.texto ?? null };
  const cfg = semConfig(env);
  if (cfg) return registrar(env, { ...base, status: 'recusado', motivo: cfg }, t);
  if (!comentadoEm || t - comentadoEm >= LIMITES.diasComentario * DIA) {
    return registrar(env, { ...base, status: 'recusado', motivo: 'comentário com 7 dias ou mais' }, t);
  }
  const ja = await env.DB.prepare("SELECT 1 FROM ig_envios WHERE tipo = 'privada' AND alvo = ? AND status IN ('enviado', 'fila') LIMIT 1").bind(base.alvo).first();
  if (ja) return registrar(env, { ...base, status: 'recusado', motivo: 'comentário já respondido' }, t);
  const { msg, motivo } = mensagemOuMotivo(mensagem);
  if (motivo) return registrar(env, { ...base, status: 'recusado', motivo }, t);
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM ig_envios WHERE tipo IN ('privada', 'publica') AND status = 'enviado' AND criado_em > ?").bind(t - HORA).first();
  if ((n?.n || 0) >= LIMITES.porHora) {
    return registrar(env, { ...base, status: 'fila', motivo: 'limite de 750 por hora', pedido: JSON.stringify({ comentarioId, comentadoEm, mensagem }) }, t);
  }
  return enviar(env, base, 'me/messages', { recipient: { comment_id: base.alvo }, message: msg }, t);
}

/** Direct para uma pessoa: { pessoaId, ultimaMensagemEm (unix), mensagem }. */
export async function mandarDirect(env, { pessoaId, ultimaMensagemEm, mensagem }, t = agora()) {
  const base = { tipo: 'direct', alvo: String(pessoaId), texto: mensagem?.texto ?? null };
  const cfg = semConfig(env);
  if (cfg) return registrar(env, { ...base, status: 'recusado', motivo: cfg }, t);
  if (!ultimaMensagemEm || t - ultimaMensagemEm > LIMITES.horasJanela * HORA) {
    return registrar(env, { ...base, status: 'recusado', motivo: 'fora da janela de 24 horas' }, t);
  }
  const { msg, motivo } = mensagemOuMotivo(mensagem);
  if (motivo) return registrar(env, { ...base, status: 'recusado', motivo }, t);
  return enviar(env, base, 'me/messages', { recipient: { id: base.alvo }, message: msg }, t);
}

/** Resposta pública no comentário, sorteando uma das variações. */
export async function respostaPublica(env, { comentarioId, variacoes = [], sortear = Math.random }, t = agora()) {
  const opcoes = variacoes.map((v) => String(v || '').trim()).filter(Boolean);
  const texto = opcoes.length ? opcoes[Math.min(opcoes.length - 1, Math.floor(sortear() * opcoes.length))] : null;
  const base = { tipo: 'publica', alvo: String(comentarioId), texto };
  const cfg = semConfig(env);
  if (cfg) return registrar(env, { ...base, status: 'recusado', motivo: cfg }, t);
  if (!texto) return registrar(env, { ...base, status: 'recusado', motivo: 'sem variação de texto' }, t);
  if (bytes(texto) > LIMITES.bytes) return registrar(env, { ...base, status: 'recusado', motivo: 'texto acima de 1.000 bytes' }, t);
  return enviar(env, base, `${base.alvo}/replies`, { message: texto }, t);
}

/** Reação (coração) a uma mensagem da pessoa. Só dentro da janela de 24 horas. */
export async function reagir(env, { pessoaId, mensagemId, ultimaMensagemEm, reacao = 'love' }, t = agora()) {
  const base = { tipo: 'reacao', alvo: String(pessoaId), texto: reacao };
  const cfg = semConfig(env);
  if (cfg) return registrar(env, { ...base, status: 'recusado', motivo: cfg }, t);
  if (!mensagemId) return registrar(env, { ...base, status: 'recusado', motivo: 'sem mensagem para reagir' }, t);
  if (!ultimaMensagemEm || t - ultimaMensagemEm > LIMITES.horasJanela * HORA) {
    return registrar(env, { ...base, status: 'recusado', motivo: 'fora da janela de 24 horas' }, t);
  }
  return enviar(env, base, 'me/messages', { recipient: { id: base.alvo }, sender_action: 'react', payload: { message_id: String(mensagemId), reaction: reacao } }, t);
}
