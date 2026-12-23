// GET/POST /api/webhooks/instagram  (S18-01, spec-manychat-proprio.md)
//
// GET: verificação da Meta ao assinar o app (hub.verify_token contra
// IG_WEBHOOK_VERIFY_TOKEN; devolve hub.challenge).
// POST: eventos do Instagram (comentários, direct, stories, botões). Auth pela
// assinatura X-Hub-Signature-256 com META_APP_SECRET. Grava cada item cru em
// ig_eventos e responde 200 rápido; corpo inválido também responde 200 (evita
// reentrega infinita de lixo); 500 só quando o D1 falha, para a Meta reentregar.
//
// Nada do corpo vai para log: ele traz id e texto de pessoas.

import { assinaturaValida, itensDoCorpo, gravarItens } from '../_ig-webhook.js';
import { processarPendentes } from '../_ig-motor.js';

const json = (dados, status = 200) => Response.json(dados, { status });

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams;
  const token = env.IG_WEBHOOK_VERIFY_TOKEN;
  if (q.get('hub.mode') === 'subscribe' && token && q.get('hub.verify_token') === token) {
    return new Response(q.get('hub.challenge') || '', { status: 200 });
  }
  return new Response('Forbidden', { status: 403 });
}

export async function onRequestPost({ request, env, waitUntil }) {
  const corpo = await request.text();
  if (!(await assinaturaValida(corpo, request.headers.get('x-hub-signature-256') || '', env.META_APP_SECRET))) {
    // Só booleanos: nada do valor recebido nem do esperado.
    console.error('instagram: 401:', { configurado: !!env.META_APP_SECRET, recebido: !!request.headers.get('x-hub-signature-256') });
    return json({ error: 'Unauthorized' }, 401);
  }
  let dados;
  try { dados = JSON.parse(corpo); } catch { return json({ ok: true, ignorado: 'corpo inválido' }); }
  try {
    const novos = await gravarItens(env, itensDoCorpo(dados));
    // O motor (S18-05) roda depois da resposta: a Meta não espera o envio.
    if (novos) {
      const tarefa = processarPendentes(env).catch((e) => console.error('instagram: motor:', e?.message));
      if (typeof waitUntil === 'function') waitUntil(tarefa); else await tarefa;
    }
    return json({ ok: true, novos });
  } catch (e) {
    console.error('instagram: falha ao gravar:', e?.message);
    return json({ error: 'falha ao gravar' }, 500);
  }
}
