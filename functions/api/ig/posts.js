// GET /api/ig/posts?key=...  (S19, spec-ig-recursos-manychat.md)
//
// Posts e reels recentes do @felipesantosae, para escolher o post do gatilho
// de comentário no construtor. Só com a chave do dash; o token fica no servidor.
import { GRAPH } from '../_ig-envio.js';

const json = (dados, status = 200) => Response.json(dados, { status });
const CAMPOS = 'id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp';

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.DASH_KEY || url.searchParams.get('key') !== env.DASH_KEY) return json({ error: 'Unauthorized' }, 401);
  if (!env.IG_PAGE_TOKEN || !env.IG_CONTA_ID) return json({ error: 'Instagram não configurado' }, 503);
  let d;
  try {
    const r = await fetch(`${GRAPH}/${encodeURIComponent(env.IG_CONTA_ID)}/media?fields=${CAMPOS}&limit=50`, { headers: { Authorization: `Bearer ${env.IG_PAGE_TOKEN}` } });
    d = await r.json();
  } catch { return json({ error: 'Não foi possível buscar os posts' }, 502); }
  if (!d || d.error) return json({ error: 'Não foi possível buscar os posts' }, 502);
  const posts = (d.data || []).map((m) => ({
    id: String(m.id),
    legenda: String(m.caption || '').replace(/\s+/g, ' ').trim().slice(0, 140),
    miniatura: m.thumbnail_url || (m.media_type === 'VIDEO' ? null : m.media_url) || null,
    tipo: m.media_product_type === 'REELS' ? 'Reels' : m.media_type === 'CAROUSEL_ALBUM' ? 'Carrossel' : 'Post',
    link: m.permalink || null,
    data: m.timestamp || null,
  }));
  return json({ posts });
}
