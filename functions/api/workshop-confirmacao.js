// POST /api/workshop-confirmacao  { nome, email, telefone }  (página pública)
// GET  /api/workshop-confirmacao?key=...                     (aba Workshops do dash)
//
// Confirmação de presença no workshop (issue avulsa S15-01). A regra mora em
// _workshop-confirmacao.js; aqui só entra e sai.
import { confirmarPresenca, listarConfirmacoes } from './_workshop-confirmacao.js';

const json = (dados, status = 200) => Response.json(dados, { status, headers: { 'Cache-Control': 'no-store' } });

export async function onRequestPost(context) {
  const { request, env } = context;
  const corpo = await request.json().catch(() => ({}));
  const r = await confirmarPresenca(env, corpo, {
    ip: request.headers.get('cf-connecting-ip') || '',
    ua: request.headers.get('user-agent') || '',
  }, (p) => context.waitUntil(p));
  return json(r.corpo, r.status);
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  if (!env.DASH_KEY || url.searchParams.get('key') !== env.DASH_KEY) return json({ error: 'Unauthorized' }, 401);
  return json(await listarConfirmacoes(env));
}
