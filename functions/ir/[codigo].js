// GET /ir/<codigo>: anota o clique num botão de link do Instagram e leva ao destino
// (S19, spec-ig-recursos-manychat.md).
//
// Pública de propósito: quem abre é a pessoa no celular. A proteção é o código
// aleatório, que não revela quem é a pessoa nem o destino. Robôs de prévia de
// link (da própria Meta) são levados ao destino sem contar clique.
import { registrarClique } from '../api/_ig-links.js';
import { aoClicarLink } from '../api/_ig-motor.js';

const ROBO = /facebookexternalhit|facebot|meta-externalagent|meta-externalfetcher|whatsapp|bot\b|crawler|spider/i;

const ir = (url) => new Response(null, { status: 302, headers: { Location: url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } });

export async function onRequestGet({ request, env, params, waitUntil }) {
  const inicio = new URL('/', request.url).toString();
  const codigo = String(params?.codigo || '');
  const ua = request.headers.get('user-agent') || '';
  try {
    if (ROBO.test(ua)) {
      const l = await env.DB.prepare('SELECT destino FROM ig_links WHERE codigo = ?').bind(codigo).first();
      return ir(l?.destino || inicio);
    }
    const r = await registrarClique(env, codigo);
    if (!r) return ir(inicio);
    if (r.primeiro) {
      const tarefa = aoClicarLink(env, r.link).catch((e) => console.error('ir: fluxo:', e?.message));
      if (typeof waitUntil === 'function') waitUntil(tarefa); else await tarefa;
    }
    return ir(r.link.destino);
  } catch (e) {
    console.error('ir:', e?.message);
    return ir(inicio);
  }
}
