// GET /api/ig/numeros?key=...&id=<fluxo>&dias=7|30|tudo  (S18-07)
//
// Números de um fluxo do Instagram, por cartão e no total. Só com a chave do dash.
import { numerosDoFluxo } from '../_ig-numeros.js';

const json = (dados, status = 200) => Response.json(dados, { status });

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.DASH_KEY || url.searchParams.get('key') !== env.DASH_KEY) return json({ error: 'Unauthorized' }, 401);
  const id = Number(url.searchParams.get('id'));
  if (!id) return json({ error: 'Informe o fluxo' }, 400);
  const d = url.searchParams.get('dias');
  return json(await numerosDoFluxo(env, id, d === 'tudo' ? 'tudo' : Number(d) || 30));
}
