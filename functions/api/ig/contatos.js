// GET /api/ig/contatos?key=...&busca=...&etiqueta=...  (S18-03)
//
// Lista dos contatos do Instagram para o dash. Só com a chave do dash.
import { listar } from '../_ig-contatos.js';

const json = (dados, status = 200) => Response.json(dados, { status });

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.DASH_KEY || url.searchParams.get('key') !== env.DASH_KEY) return json({ error: 'Unauthorized' }, 401);
  const contatos = await listar(env, { busca: url.searchParams.get('busca') || '', etiqueta: url.searchParams.get('etiqueta') || '' });
  return json({ total: contatos.length, contatos });
}
