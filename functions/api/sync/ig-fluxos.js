// POST /api/sync/ig-fluxos  (S18-05, spec-manychat-proprio.md)
//
// Rodada do cron da VPS: acorda as esperas de tempo vencidas dos fluxos do
// Instagram e processa eventos que tenham ficado para trás.
// Auth: header `x-sync-secret: <SYNC_SECRET>` (mesmo padrão dos outros syncs).
import { rodar } from '../_ig-motor.js';

const json = (dados, status = 200) => Response.json(dados, { status });

export async function onRequestPost({ request, env }) {
  const enviado = request.headers.get('x-sync-secret') || '';
  if (!env.SYNC_SECRET || enviado !== env.SYNC_SECRET) return json({ error: 'Unauthorized' }, 401);
  try {
    return json({ ok: true, ...(await rodar(env)) });
  } catch (e) {
    console.error('sync/ig-fluxos:', e?.message);
    return json({ error: 'falha na rodada' }, 500);
  }
}
