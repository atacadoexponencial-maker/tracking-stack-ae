// GET  /api/ig/contatos?key=...&busca=...&etiqueta=...   (S18-03) lista
// GET  /api/ig/contatos?key=...&id=<pessoa>              (S21) ficha completa
// POST /api/ig/contatos?key=...  { acao: 'enviar_fluxo', id, fluxo_id }
//                                { acao: 'etiquetas', id, colocar, tirar }
//                                { acao: 'pausar', id, pausado }
//
// Só com a chave do dash. Regras em ../_ig-contato-ficha.js.
import { listar } from '../_ig-contatos.js';
import { ErroContato, ficha, enviarFluxo, etiquetas, pausar } from '../_ig-contato-ficha.js';

const json = (dados, status = 200) => Response.json(dados, { status });
const autorizado = (url, env) => !!env.DASH_KEY && url.searchParams.get('key') === env.DASH_KEY;

async function responder(fn) {
  try { return json(await fn()); } catch (e) {
    if (e instanceof ErroContato) return json({ error: e.message }, e.status);
    console.error('ig/contatos:', e?.message);
    return json({ error: 'Não foi possível concluir agora. Tente de novo.' }, 500);
  }
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!autorizado(url, env)) return json({ error: 'Unauthorized' }, 401);
  const id = url.searchParams.get('id');
  if (id) return responder(() => ficha(env, id));
  const contatos = await listar(env, { busca: url.searchParams.get('busca') || '', etiqueta: url.searchParams.get('etiqueta') || '' });
  return json({ total: contatos.length, contatos });
}

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  if (!autorizado(url, env)) return json({ error: 'Unauthorized' }, 401);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'Corpo inválido' }, 400); }
  const acoes = { enviar_fluxo: () => enviarFluxo(env, b), etiquetas: () => etiquetas(env, b), pausar: () => pausar(env, b) };
  if (!acoes[b?.acao]) return json({ error: 'Ação desconhecida' }, 400);
  return responder(acoes[b.acao]);
}
