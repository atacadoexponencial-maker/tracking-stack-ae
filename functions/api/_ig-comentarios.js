// Caixa de comentários do Instagram (S20, spec-ig-comentarios.md).
//
// O motor (S18-05) registra aqui cada comentário que chega. Uma resposta da
// própria conta (ManyChat, equipe ou este sistema) marca o comentário de
// cima como respondido. A lista, as respostas e o ocultar do dash passam por
// este arquivo. O envio em si fica em _ig-envio.js.
//
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.
import { GRAPH, respostaPublica, respostaPrivada, LIMITES } from './_ig-envio.js';
import { fluxosAtivos } from './_ig-fluxos.js';
import { contato } from './_ig-contatos.js';
import { iniciarManual, ErroContato } from './_ig-contato-ficha.js';

const agora = () => Math.floor(Date.now() / 1000);

export class ErroComentario extends Error {
  constructor(mensagem, status = 400) { super(mensagem); this.status = status; }
}

/** Grava o comentário vindo do webhook (linha de ig_eventos, campo comments). */
export async function registrarComentario(env, linha) {
  let v;
  try { v = JSON.parse(linha.corpo)?.value; } catch { return; }
  if (!v?.id) return;
  const proprio = v.from?.id && String(v.from.id) === String(linha.conta) ? 1 : 0;
  await env.DB.prepare(
    `INSERT OR IGNORE INTO ig_comentarios (id, pai_id, pessoa_id, usuario, texto, midia_id, midia_original, anuncio, proprio, recebido_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(String(v.id), v.parent_id ? String(v.parent_id) : null, v.from?.id ? String(v.from.id) : null, v.from?.username || null,
    v.text || '', v.media?.id ? String(v.media.id) : null, v.media?.original_media_id ? String(v.media.original_media_id) : null,
    v.media?.ad_id ? 1 : 0, proprio, linha.recebido_em).run();
  if (proprio && v.parent_id) await marcarRespondido(env, String(v.parent_id), linha.recebido_em);
}

export const marcarRespondido = (env, id, t = agora()) => env.DB.prepare(
  'UPDATE ig_comentarios SET respondido_em = COALESCE(respondido_em, ?) WHERE id = ?',
).bind(t, String(id)).run();

export const marcarFunil = (env, id, fluxoId) => env.DB.prepare(
  'UPDATE ig_comentarios SET fluxo_id = COALESCE(fluxo_id, ?) WHERE id = ?',
).bind(Number(fluxoId), String(id)).run();

/** Lista para o dash: comentários das pessoas (não os da conta), com as respostas da conta. */
export async function listar(env, { situacao = '', midia = '', limite = 100 } = {}, t = agora()) {
  const onde = ['c.proprio = 0'];
  const binds = [];
  if (situacao === 'sem_resposta') onde.push('c.respondido_em IS NULL AND c.oculto = 0');
  if (situacao === 'respondido') onde.push('c.respondido_em IS NOT NULL');
  if (situacao === 'funil') onde.push('c.fluxo_id IS NOT NULL');
  if (situacao === 'oculto') onde.push('c.oculto = 1');
  if (midia) { onde.push('(c.midia_id = ? OR c.midia_original = ?)'); binds.push(String(midia), String(midia)); }
  const r = await env.DB.prepare(
    `SELECT c.*, f.nome AS fluxo_nome FROM ig_comentarios c LEFT JOIN ig_fluxos f ON f.id = c.fluxo_id
     WHERE ${onde.join(' AND ')} ORDER BY c.recebido_em DESC LIMIT ?`,
  ).bind(...binds, Math.min(300, Number(limite) || 100)).all();
  const lista = r.results || [];
  if (!lista.length) return [];
  const ids = lista.map((c) => c.id);
  const marcas = ids.map(() => '?').join(',');
  const resp = await env.DB.prepare(`SELECT id, pai_id, texto, recebido_em FROM ig_comentarios WHERE proprio = 1 AND pai_id IN (${marcas}) ORDER BY recebido_em`).bind(...ids).all();
  const priv = await env.DB.prepare(`SELECT alvo FROM ig_envios WHERE tipo = 'privada' AND status IN ('enviado', 'fila') AND alvo IN (${marcas})`).bind(...ids).all();
  const comPrivada = new Set((priv.results || []).map((x) => x.alvo));
  return lista.map((c) => ({
    id: c.id,
    eh_resposta: !!c.pai_id,
    usuario: c.usuario,
    texto: c.texto,
    post: c.midia_original || c.midia_id,
    anuncio: !!c.anuncio,
    recebido_em: c.recebido_em,
    respondido_em: c.respondido_em,
    funil: c.fluxo_id ? { id: c.fluxo_id, nome: c.fluxo_nome } : null,
    oculto: !!c.oculto,
    respostas: (resp.results || []).filter((x) => x.pai_id === c.id).map((x) => ({ texto: x.texto, em: x.recebido_em })),
    direct_enviado: comPrivada.has(c.id),
    pode_direct: !comPrivada.has(c.id) && t - c.recebido_em < LIMITES.diasComentario * 86400 && !c.pai_id,
  }));
}

async function comentario(env, id) {
  const c = await env.DB.prepare('SELECT * FROM ig_comentarios WHERE id = ? AND proprio = 0').bind(String(id || '')).first();
  if (!c) throw new ErroComentario('Comentário não encontrado.', 404);
  return c;
}

const textoOk = (texto) => {
  const s = String(texto || '').trim();
  if (!s) throw new ErroComentario('Escreva a resposta.');
  return s;
};

/** Resposta pública embaixo do comentário. */
export async function responder(env, { id, texto }, t = agora()) {
  const c = await comentario(env, id);
  const r = await respostaPublica(env, { comentarioId: c.id, variacoes: [textoOk(texto)] }, t);
  if (r.status !== 'enviado') throw new ErroComentario(`Não foi enviada: ${r.motivo || 'erro da Meta'}.`, 502);
  await marcarRespondido(env, c.id, t);
  return { ok: true };
}

/** Resposta no direct (resposta privada): uma por comentário, até 7 dias. */
export async function responderDirect(env, { id, texto }, t = agora()) {
  const c = await comentario(env, id);
  const r = await respostaPrivada(env, { comentarioId: c.id, comentadoEm: c.recebido_em, mensagem: { texto: textoOk(texto) } }, t);
  if (r.status !== 'enviado' && r.status !== 'fila') throw new ErroComentario(`Não foi enviada: ${r.motivo || 'erro da Meta'}.`, r.status === 'recusado' ? 409 : 502);
  await marcarRespondido(env, c.id, t);
  return { ok: true };
}

/** Responde o comentário com um fluxo ativo, como se ele tivesse disparado o gatilho. */
export async function responderComFluxo(env, { id, fluxo_id: fluxoId }, t = agora()) {
  const c = await comentario(env, id);
  if (c.pai_id) throw new ErroComentario('Resposta a outro comentário não recebe fluxo.', 409);
  if (t - c.recebido_em >= LIMITES.diasComentario * 86400) throw new ErroComentario('Comentário com mais de 7 dias: a Meta não deixa mais responder no direct.', 409);
  const ja = await env.DB.prepare("SELECT 1 FROM ig_envios WHERE tipo = 'privada' AND alvo = ? AND status IN ('enviado', 'fila') LIMIT 1").bind(c.id).first();
  if (ja) throw new ErroComentario('Este comentário já recebeu uma mensagem no direct.', 409);
  const p = await contato(env, c.pessoa_id);
  if (p?.pausado) throw new ErroComentario('A conversa desta pessoa está com a equipe. Devolva para a automação em Contatos antes.', 409);
  const fluxo = (await fluxosAtivos(env)).find((f) => f.id === Number(fluxoId));
  if (!fluxo) throw new ErroComentario('Escolha um fluxo ativo. Rascunhos e pausados não podem ser enviados.', 409);
  try {
    await iniciarManual(env, fluxo, c.pessoa_id, { desde: t, manual: true, comentarioId: c.id, comentadoEm: c.recebido_em }, t);
  } catch (e) {
    if (e instanceof ErroContato) throw new ErroComentario(e.message, e.status);
    throw e;
  }
  await marcarFunil(env, c.id, fluxo.id);
  await marcarRespondido(env, c.id, t);
  return { ok: true };
}

/** Oculta ou mostra o comentário no Instagram (API oficial: POST /{id}?hide=). */
export async function ocultar(env, { id, ocultar: sim = true }, t = agora()) {
  const c = await comentario(env, id);
  if (!env.IG_PAGE_TOKEN) throw new ErroComentario('Instagram não configurado.', 503);
  let d = {};
  try {
    const r = await fetch(`${GRAPH}/${encodeURIComponent(c.id)}?hide=${sim ? 'true' : 'false'}`, { method: 'POST', headers: { Authorization: `Bearer ${env.IG_PAGE_TOKEN}` } });
    d = await r.json().catch(() => ({}));
    if (!r.ok || d.error) throw new Error('meta');
  } catch { throw new ErroComentario('A Meta não aceitou ocultar agora. Tente de novo.', 502); }
  await env.DB.prepare('UPDATE ig_comentarios SET oculto = ? WHERE id = ?').bind(sim ? 1 : 0, c.id).run();
  return { ok: true, oculto: !!sim, em: t };
}
