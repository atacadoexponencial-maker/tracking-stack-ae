// GET  /api/ig/comentarios?key=...&situacao=sem_resposta|respondido|funil|oculto&post=<id>
// POST /api/ig/comentarios?key=...  { acao: 'responder' | 'direct', id, texto } | { acao: 'fluxo', id, fluxo_id } | { acao: 'ocultar', id, ocultar }
//
// S20, spec-ig-comentarios.md. Regras em ../_ig-comentarios.js. Só com a chave do dash.
import { ErroComentario, listar, responder, responderDirect, responderComFluxo, ocultar } from '../_ig-comentarios.js';

const json = (dados, status = 200) => Response.json(dados, { status });
const autorizado = (url, env) => !!env.DASH_KEY && url.searchParams.get('key') === env.DASH_KEY;

async function responderJson(fn) {
  try { return json(await fn()); } catch (e) {
    if (e instanceof ErroComentario) return json({ error: e.message }, e.status);
    console.error('ig/comentarios:', e?.message);
    return json({ error: 'Não foi possível concluir agora. Tente de novo.' }, 500);
  }
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!autorizado(url, env)) return json({ error: 'Unauthorized' }, 401);
  return responderJson(async () => ({ comentarios: await listar(env, { situacao: url.searchParams.get('situacao') || '', midia: url.searchParams.get('post') || '' }) }));
}

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  if (!autorizado(url, env)) return json({ error: 'Unauthorized' }, 401);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'Corpo inválido' }, 400); }
  const acoes = { responder: () => responder(env, b), direct: () => responderDirect(env, b), fluxo: () => responderComFluxo(env, b), ocultar: () => ocultar(env, b) };
  if (!acoes[b?.acao]) return json({ error: 'Ação desconhecida' }, 400);
  return responderJson(acoes[b.acao]);
}
