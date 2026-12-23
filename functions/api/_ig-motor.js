// Motor dos fluxos do Instagram (S18-05, spec-manychat-proprio.md).
//
// Um evento gravado pela porta de entrada (S18-01) é "pego" uma vez só
// (UPDATE ... WHERE processado_em IS NULL), interpretado, e então:
// - toque em botão retoma o fluxo pela saída do botão;
// - mensagem de quem está num "pedir e-mail/telefone" responde o pedido;
// - senão, procura um fluxo ativo cujo gatilho case e põe a pessoa nele.
// O fluxo anda na hora até uma espera (botão, dado ou tempo). A rodada do
// cron (sync/ig-fluxos) acorda as esperas de tempo e pega eventos que
// tenham ficado para trás.
//
// Formato dos eventos: messaging conferido com corpos reais em 22/12/2026
// (resposta a story, eco, postback). Comentário pela documentação oficial
// (changes[].field = comments, value { id, from { id, username }, text,
// media { id, media_product_type, ad_id?, original_media_id? }, parent_id? }),
// conferido com comentários reais em 22/12/2026. A própria conta (ManyChat ou
// equipe respondendo) chega com from.id = conta e é ignorada.
//
// Ecos (mensagens da própria conta, inclusive as que este motor manda) e
// comentários feitos pela própria conta são ignorados: senão o fluxo
// responderia a si mesmo.
//
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.
import { fluxosAtivos, chave, segundosDe } from './_ig-fluxos.js';
import { respostaPrivada, mandarDirect, respostaPublica, reagir } from './_ig-envio.js';
import { linkRastreado, clicouNoFluxo } from './_ig-links.js';
import { registrarComentario, marcarRespondido, marcarFunil } from './_ig-comentarios.js';
import { registrarInteracao, contato, mudarEtiquetas, gravarCampo, conferirSeguidor } from './_ig-contatos.js';
import { padronizarTelefone } from '../_telefone.js';

const agora = () => Math.floor(Date.now() / 1000);
const MAX_PASSOS = 30;
// Esperas curtas (S19) rodam na hora, até este total por rodada; acima disso, vão
// para a rodada de cada minuto. O Cloudflare segura a tarefa uns 30 s depois da resposta.
const ESPERA_NA_HORA = 20;
/** Trocável no teste. */
export const relogio = { dormir: (ms) => new Promise((r) => setTimeout(r, ms)) };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const lista = (v) => (Array.isArray(v) ? v : []);

/** Corpo cru → { tipo, pessoaId, usuario, texto, comentarioId, midiaId, payload, em }. */
export function interpretar(linha) {
  let e;
  try { e = JSON.parse(linha.corpo); } catch { return { tipo: 'ignorar' }; }
  const conta = linha.conta;
  if (linha.campo === 'comments') {
    const v = e?.value || {};
    if (!v.id || !v.from?.id || v.from.id === conta) return { tipo: 'ignorar' };
    // Resposta ao comentário de outra pessoa não dispara funil (S20).
    if (v.parent_id) return { tipo: 'ignorar' };
    return { tipo: 'comentario', pessoaId: String(v.from.id), usuario: v.from.username || null, texto: v.text || '', comentarioId: String(v.id), midiaId: v.media?.id ? String(v.media.id) : null, midiaOriginal: v.media?.original_media_id ? String(v.media.original_media_id) : null, em: linha.recebido_em };
  }
  if (linha.campo !== 'messaging') return { tipo: 'ignorar' };
  const pessoaId = e?.sender?.id ? String(e.sender.id) : null;
  if (!pessoaId || pessoaId === conta || e?.message?.is_echo) return { tipo: 'ignorar' };
  const em = e.timestamp ? Math.floor(Number(e.timestamp) / 1000) : linha.recebido_em;
  if (e.postback) return { tipo: 'botao', pessoaId, payload: String(e.postback.payload || ''), texto: e.postback.title || '', em };
  const m = e.message || {};
  if (m.is_deleted) return { tipo: 'ignorar' };
  if (m.quick_reply) return { tipo: 'botao', pessoaId, payload: String(m.quick_reply.payload || ''), texto: m.text || '', em };
  if (m.reply_to?.story) return { tipo: 'story_resposta', pessoaId, texto: m.text || '', mid: m.mid ? String(m.mid) : null, em };
  if (lista(m.attachments).some((a) => a?.type === 'story_mention')) return { tipo: 'story_mencao', pessoaId, texto: '', em };
  return { tipo: 'dm', pessoaId, texto: m.text || '', em };
}

const temPalavra = (texto, palavras) => {
  const t = ` ${chave(texto)} `;
  return lista(palavras).map(chave).filter(Boolean).some((p) => t.includes(` ${p} `));
};

/** O gatilho do fluxo casa com o evento? `primeira` = primeira mensagem da pessoa. */
export function casa(g, ev, { primeira = false } = {}) {
  if (!g) return false;
  if (g.gatilho === 'comentario') {
    if (ev.tipo !== 'comentario') return false;
    // Comentário em anúncio chega com o id do anúncio em media.id e o do post em original_media_id.
    if (g.midia && g.midia !== 'qualquer' && g.midia !== ev.midiaId && g.midia !== ev.midiaOriginal) return false;
    return !!g.qualquer_comentario || temPalavra(ev.texto, g.palavras);
  }
  if (g.gatilho === 'dm_palavra') return ev.tipo === 'dm' && temPalavra(ev.texto, g.palavras);
  if (g.gatilho === 'story_resposta') return ev.tipo === 'story_resposta' && (!lista(g.palavras).some((p) => chave(p)) || temPalavra(ev.texto, g.palavras));
  if (g.gatilho === 'story_mencao') return ev.tipo === 'story_mencao';
  if (g.gatilho === 'boas_vindas') return primeira && (ev.tipo === 'dm' || ev.tipo === 'story_resposta');
  return false;
}

const passo = (env, fluxoId, noId, pessoaId, resultado, t) => env.DB.prepare(
  'INSERT INTO ig_fluxo_passos (fluxo_id, no_id, pessoa_id, resultado, em) VALUES (?, ?, ?, ?, ?)',
).bind(fluxoId, noId, pessoaId, resultado, t).run();

async function guardarPessoa(env, fluxoId, pessoaId, { no = null, esperando = null, acordarEm = null, contexto = {}, entrou = false }, t) {
  const sit = esperando ? 'esperando' : 'fim';
  if (entrou) {
    await env.DB.prepare(
      `INSERT INTO ig_fluxo_pessoas (fluxo_id, pessoa_id, no_atual, esperando, acordar_em, contexto, situacao, entrou_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(fluxo_id, pessoa_id) DO UPDATE SET no_atual = excluded.no_atual, esperando = excluded.esperando,
         acordar_em = excluded.acordar_em, contexto = excluded.contexto, situacao = excluded.situacao,
         entrou_em = excluded.entrou_em, atualizado_em = excluded.atualizado_em`,
    ).bind(fluxoId, pessoaId, no, esperando, acordarEm, JSON.stringify(contexto), sit, t, t).run();
    return;
  }
  await env.DB.prepare(
    'UPDATE ig_fluxo_pessoas SET no_atual = ?, esperando = ?, acordar_em = ?, contexto = ?, situacao = ?, atualizado_em = ? WHERE fluxo_id = ? AND pessoa_id = ?',
  ).bind(no, esperando, acordarEm, JSON.stringify(contexto), sit, t, fluxoId, pessoaId).run();
}

const seguinte = (grafo, noId, saida) => grafo.arestas.find((a) => a.de === noId && a.saida === saida)?.para || null;

async function enviarMensagem(env, fluxo, no, pessoaId, ctx, mensagem, t) {
  const c = await contato(env, pessoaId);
  // Sem janela aberta e com um comentário ainda não usado, a primeira mensagem vai como resposta privada.
  const janela = c?.ultima_mensagem_em && t - c.ultima_mensagem_em <= 24 * 3600;
  if (!janela && ctx.comentarioId && !ctx.privadaUsada) {
    ctx.privadaUsada = true;
    const r = await respostaPrivada(env, { comentarioId: ctx.comentarioId, comentadoEm: ctx.comentadoEm, mensagem }, t);
    if (r.status === 'enviado') await marcarRespondido(env, ctx.comentarioId, t);
    return r;
  }
  return mandarDirect(env, { pessoaId, ultimaMensagemEm: c?.ultima_mensagem_em, mensagem }, t);
}

/** `{nome}` vira o primeiro nome do perfil; sem nome, o @usuario; sem os dois, some. */
export async function personalizar(env, pessoaId, texto, t) {
  const s = String(texto || '');
  if (!s.includes('{nome}')) return s;
  let c = await contato(env, pessoaId);
  if (c && !c.nome && !c.usuario) { await conferirSeguidor(env, pessoaId, t); c = await contato(env, pessoaId); }
  const primeiro = String(c?.nome || '').trim().split(/\s+/)[0];
  const nome = primeiro || (c?.usuario ? `@${c.usuario}` : '');
  return s.split('{nome}').join(nome).replace(/[ \t]+([,.!?])/g, '$1').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+/gm, '');
}

/** Anda o fluxo a partir de `noId` até uma espera ou o fim. */
// `ramo`: caminho aberto pelo clique num link (S19). Ele corre ao lado do caminho
// principal: quando termina, não mexe em onde a pessoa está (por exemplo, numa espera).
export async function andar(env, fluxo, pessoaId, noId, ctx, t = agora(), { entrou = false, ramo = false } = {}) {
  const { grafo } = fluxo;
  let atual = noId;
  let primeiro = entrou;
  let dormido = 0;
  for (let i = 0; atual && i < MAX_PASSOS; i++) {
    const no = grafo.nos.find((n) => n.id === atual);
    if (!no) break;
    const d = no.dados || {};
    const guardar = (o) => { if (ramo && !o.esperando) return Promise.resolve(); const r = guardarPessoa(env, fluxo.id, pessoaId, { ...o, contexto: ctx, entrou: primeiro }, t); primeiro = false; return r; };
    let saida = 'proximo';
    if (no.tipo === 'gatilho') {
      await passo(env, fluxo.id, no.id, pessoaId, 'entrou', t);
    } else if (no.tipo === 'direct') {
      const botoes = [];
      for (const [j, b] of lista(d.botoes).entries()) {
        botoes.push(b.url
          ? { titulo: b.titulo, url: await linkRastreado(env, { fluxoId: fluxo.id, noId: no.id, botao: j, pessoaId, destino: b.url }, t) }
          : { titulo: b.titulo, resposta: `ig:${fluxo.id}:${no.id}:${j}` });
      }
      const texto = await personalizar(env, pessoaId, d.texto, t);
      const r = await enviarMensagem(env, fluxo, no, pessoaId, ctx, { texto, botoes, imagem: d.imagem || null }, t);
      await passo(env, fluxo.id, no.id, pessoaId, r.status, t);
      if (r.status !== 'enviado' && r.status !== 'fila') { await guardar({}); return; }
      if (botoes.some((b) => b.resposta)) { await guardar({ no: no.id, esperando: 'botao' }); return; }
    } else if (no.tipo === 'resposta_publica') {
      if (ctx.comentarioId) {
        const r = await respostaPublica(env, { comentarioId: ctx.comentarioId, variacoes: d.variacoes }, t);
        await passo(env, fluxo.id, no.id, pessoaId, r.status, t);
      }
    } else if (no.tipo === 'pedir_dado') {
      const r = await enviarMensagem(env, fluxo, no, pessoaId, ctx, { texto: await personalizar(env, pessoaId, d.pergunta, t) }, t);
      await passo(env, fluxo.id, no.id, pessoaId, r.status, t);
      if (r.status !== 'enviado' && r.status !== 'fila') { await guardar({}); return; }
      ctx.tentativas = 0;
      await guardar({ no: no.id, esperando: 'dado' });
      return;
    } else if (no.tipo === 'etiqueta') {
      await mudarEtiquetas(env, pessoaId, { colocar: lista(d.colocar), tirar: lista(d.tirar) }, t);
      await passo(env, fluxo.id, no.id, pessoaId, 'feito', t);
    } else if (no.tipo === 'equipe') {
      await env.DB.prepare('UPDATE ig_contatos SET pausado = 1, atualizado_em = ? WHERE pessoa_id = ?').bind(t, pessoaId).run();
      await passo(env, fluxo.id, no.id, pessoaId, 'feito', t);
      await guardar({});
      return;
    } else if (no.tipo === 'esperar') {
      const prox = seguinte(grafo, no.id, 'proximo');
      const seg = segundosDe(d);
      await passo(env, fluxo.id, no.id, pessoaId, 'feito', t);
      if (prox && seg > 0 && dormido + seg <= ESPERA_NA_HORA) { dormido += seg; await relogio.dormir(seg * 1000); }
      else { await guardar(prox ? { no: no.id, esperando: 'tempo', acordarEm: t + Math.max(1, Math.round(seg)) } : {}); return; }
    } else if (no.tipo === 'clicou') {
      saida = (await clicouNoFluxo(env, fluxo.id, pessoaId, ctx.desde || 0)) ? 'sim' : 'nao';
      await passo(env, fluxo.id, no.id, pessoaId, saida, t);
    } else if (no.tipo === 'segue') {
      saida = (await conferirSeguidor(env, pessoaId, t)) ? 'sim' : 'nao';
      await passo(env, fluxo.id, no.id, pessoaId, saida, t);
    } else if (no.tipo === 'tem_etiqueta') {
      const c = await contato(env, pessoaId);
      saida = c?.etiquetas.includes(String(d.etiqueta)) ? 'sim' : 'nao';
      await passo(env, fluxo.id, no.id, pessoaId, saida, t);
    } else if (no.tipo === 'fim') {
      await guardar({});
      return;
    }
    const prox = seguinte(grafo, no.id, saida);
    if (!prox) { await guardar({}); return; }
    atual = prox;
  }
}

async function pessoaNoFluxo(env, fluxoId, pessoaId) {
  const p = await env.DB.prepare('SELECT * FROM ig_fluxo_pessoas WHERE fluxo_id = ? AND pessoa_id = ?').bind(fluxoId, pessoaId).first();
  return p ? { ...p, contexto: JSON.parse(p.contexto || '{}') } : null;
}

async function tratarBotao(env, ev, fluxos, t) {
  const m = /^ig:(\d+):([A-Za-z0-9_-]+):(\d+)$/.exec(ev.payload);
  if (!m) return false;
  const fluxo = fluxos.find((f) => f.id === Number(m[1]));
  if (!fluxo) return true; // fluxo pausado: o toque não faz nada
  const p = await pessoaNoFluxo(env, fluxo.id, ev.pessoaId);
  const ctx = p?.contexto || {};
  await passo(env, fluxo.id, m[2], ev.pessoaId, 'clicou', t);
  const prox = seguinte(fluxo.grafo, m[2], `botao:${m[3]}`);
  if (!prox) return true;
  if (!p) await guardarPessoa(env, fluxo.id, ev.pessoaId, { contexto: ctx, entrou: true }, t);
  await andar(env, fluxo, ev.pessoaId, prox, ctx, t);
  return true;
}

async function tratarDado(env, ev, fluxos, t) {
  const r = await env.DB.prepare("SELECT * FROM ig_fluxo_pessoas WHERE pessoa_id = ? AND esperando = 'dado' ORDER BY atualizado_em DESC LIMIT 1").bind(ev.pessoaId).first();
  if (!r) return false;
  const fluxo = fluxos.find((f) => f.id === r.fluxo_id);
  if (!fluxo) return false;
  const no = fluxo.grafo.nos.find((n) => n.id === r.no_atual);
  const ctx = JSON.parse(r.contexto || '{}');
  const texto = String(ev.texto || '').trim();
  const valido = no?.dados.campo === 'email' ? EMAIL.test(texto) : ['celular', 'fixo', 'estrangeiro'].includes(padronizarTelefone(texto).situacao);
  if (!valido) {
    ctx.tentativas = (ctx.tentativas || 0) + 1;
    if (ctx.tentativas > 1) { await passo(env, fluxo.id, no.id, ev.pessoaId, 'recusado', t); await guardarPessoa(env, fluxo.id, ev.pessoaId, { contexto: ctx }, t); return true; }
    const msg = no.dados.campo === 'email' ? 'Não consegui entender o e-mail. Pode mandar de novo?' : 'Não consegui entender o telefone. Pode mandar de novo, com DDD?';
    await mandarDirect(env, { pessoaId: ev.pessoaId, ultimaMensagemEm: ev.em, mensagem: { texto: msg } }, t);
    await guardarPessoa(env, fluxo.id, ev.pessoaId, { no: no.id, esperando: 'dado', contexto: ctx }, t);
    return true;
  }
  await gravarCampo(env, ev.pessoaId, no.dados.campo, texto, t);
  await passo(env, fluxo.id, no.id, ev.pessoaId, 'dado', t);
  const prox = seguinte(fluxo.grafo, no.id, 'recebido');
  if (!prox) { await guardarPessoa(env, fluxo.id, ev.pessoaId, { contexto: ctx }, t); return true; }
  await andar(env, fluxo, ev.pessoaId, prox, ctx, t);
  return true;
}

/** Processa um evento já gravado. Devolve o que foi feito (para teste e log). */
export async function processarLinha(env, linha, t = agora()) {
  const pego = await env.DB.prepare('UPDATE ig_eventos SET processado_em = ? WHERE chave = ? AND processado_em IS NULL').bind(t, linha.chave).run();
  if (!pego.meta.changes) return 'ja_processado';
  if (linha.campo === 'comments') await registrarComentario(env, linha);
  const ev = interpretar(linha);
  if (ev.tipo === 'ignorar') return 'ignorado';
  const antes = await contato(env, ev.pessoaId);
  await registrarInteracao(env, { pessoaId: ev.pessoaId, usuario: ev.usuario || null, ultimaMensagemEm: ev.tipo === 'comentario' ? null : ev.em }, t);
  if (antes?.pausado) return 'pausado';
  const fluxos = await fluxosAtivos(env);
  if (ev.tipo === 'botao') return (await tratarBotao(env, ev, fluxos, t)) ? 'botao' : 'sem_fluxo';
  if (ev.tipo === 'dm' && (await tratarDado(env, ev, fluxos, t))) return 'dado';
  const primeira = !antes || !antes.ultima_mensagem_em;
  const fluxo = fluxos.find((f) => casa(f.grafo.nos.find((n) => n.tipo === 'gatilho')?.dados, ev, { primeira }));
  if (!fluxo) return 'sem_fluxo';
  const ctx = ev.tipo === 'comentario' ? { comentarioId: ev.comentarioId, comentadoEm: ev.em, desde: t } : { desde: t };
  const ini = fluxo.grafo.nos.find((n) => n.tipo === 'gatilho');
  if (ev.tipo === 'comentario') await marcarFunil(env, ev.comentarioId, fluxo.id);
  // Coração automático na resposta a story (opção do gatilho).
  if (ev.tipo === 'story_resposta' && ini.dados?.coracao && ev.mid) {
    await reagir(env, { pessoaId: ev.pessoaId, mensagemId: ev.mid, ultimaMensagemEm: ev.em }, t);
  }
  await andar(env, fluxo, ev.pessoaId, ini.id, ctx, t, { entrou: true });
  return 'entrou';
}

/** Eventos ainda não processados, do mais antigo para o mais novo. */
export async function processarPendentes(env, t = agora(), limite = 25) {
  const r = await env.DB.prepare('SELECT * FROM ig_eventos WHERE processado_em IS NULL ORDER BY recebido_em, rowid LIMIT ?').bind(limite).all();
  const feitos = [];
  for (const l of r.results || []) {
    try { feitos.push(await processarLinha(env, l, t)); } catch (e) { console.error('ig-motor:', e?.message); feitos.push('erro'); }
  }
  return feitos;
}

/** Rodada do cron: acorda as esperas de tempo vencidas e pega eventos para trás. */
export async function rodar(env, t = agora()) {
  const fluxos = await fluxosAtivos(env);
  const r = await env.DB.prepare("SELECT * FROM ig_fluxo_pessoas WHERE esperando = 'tempo' AND acordar_em <= ? LIMIT 100").bind(t).all();
  let acordados = 0;
  for (const p of r.results || []) {
    const fluxo = fluxos.find((f) => f.id === p.fluxo_id);
    const ctx = JSON.parse(p.contexto || '{}');
    if (!fluxo) { await guardarPessoa(env, p.fluxo_id, p.pessoa_id, { contexto: ctx }, t); continue; }
    const prox = seguinte(fluxo.grafo, p.no_atual, 'proximo');
    if (!prox) { await guardarPessoa(env, fluxo.id, p.pessoa_id, { contexto: ctx }, t); continue; }
    await andar(env, fluxo, p.pessoa_id, prox, ctx, t);
    acordados++;
  }
  const eventos = await processarPendentes(env, t);
  return { acordados, eventos: eventos.length };
}

/** Primeiro clique num link rastreado: etiqueta do botão e saída "link:<i>" (S19). */
export async function aoClicarLink(env, link, t = agora()) {
  const fluxo = (await fluxosAtivos(env)).find((f) => f.id === Number(link.fluxo_id));
  if (!fluxo) return 'sem_fluxo';
  const no = fluxo.grafo.nos.find((n) => n.id === link.no_id);
  const botao = lista(no?.dados?.botoes)[Number(link.botao)];
  await passo(env, fluxo.id, link.no_id, link.pessoa_id, 'abriu_link', t);
  const etiqueta = String(botao?.etiqueta || '').trim();
  if (etiqueta) await mudarEtiquetas(env, link.pessoa_id, { colocar: [etiqueta] }, t);
  const prox = seguinte(fluxo.grafo, link.no_id, `link:${Number(link.botao)}`);
  if (!prox) return 'anotado';
  const p = await pessoaNoFluxo(env, fluxo.id, link.pessoa_id);
  const ctx = p?.contexto || { desde: t };
  if (!p) await guardarPessoa(env, fluxo.id, link.pessoa_id, { contexto: ctx, entrou: true }, t);
  await andar(env, fluxo, link.pessoa_id, prox, ctx, t, { ramo: true });
  return 'seguiu';
}
