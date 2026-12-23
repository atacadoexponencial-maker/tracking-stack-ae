// GET  /api/ig/fluxos?key=...            → lista
// GET  /api/ig/fluxos?key=...&id=<id>    → um fluxo, com as pendências
// POST /api/ig/fluxos?key=...  → { acao: 'criar', nome? }
//                                { acao: 'salvar', id, nome, grafo, versao }   (conflito entre abas → 409)
//                                { acao: 'publicar' | 'pausar', id }
//
// S18-04, spec-manychat-proprio.md. Regras em ../_ig-fluxos.js.
import { ErroFluxo, listarFluxos, lerFluxo, criarFluxo, salvarFluxo, publicarFluxo, pausarFluxo } from '../_ig-fluxos.js';

const json = (dados, status = 200) => Response.json(dados, { status });
const autorizado = (url, env) => !!env.DASH_KEY && url.searchParams.get('key') === env.DASH_KEY;

async function responder(fn) {
  try {
    return json(await fn());
  } catch (e) {
    if (e instanceof ErroFluxo) return json({ error: e.message }, e.status);
    console.error('ig/fluxos:', e?.message);
    return json({ error: 'Não foi possível concluir agora. Tente de novo.' }, 500);
  }
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!autorizado(url, env)) return json({ error: 'Unauthorized' }, 401);
  const id = url.searchParams.get('id');
  if (id) return responder(async () => ({ fluxo: await lerFluxo(env, id) }));
  return responder(async () => ({ fluxos: await listarFluxos(env) }));
}

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  if (!autorizado(url, env)) return json({ error: 'Unauthorized' }, 401);
  let b;
  try { b = await request.json(); } catch { return json({ error: 'Corpo inválido' }, 400); }
  const acoes = {
    criar: () => criarFluxo(env, b),
    salvar: () => salvarFluxo(env, b),
    publicar: () => publicarFluxo(env, b),
    pausar: () => pausarFluxo(env, b),
  };
  if (!acoes[b?.acao]) return json({ error: 'Ação desconhecida' }, 400);
  return responder(async () => ({ fluxo: await acoes[b.acao]() }));
}
