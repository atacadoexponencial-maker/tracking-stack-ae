// Links que anotam o clique (S19, spec-ig-recursos-manychat.md).
//
// Na hora de mandar um botão de link, o motor troca o destino por
// <site>/ir/<codigo>. O código é aleatório (sem quem é a pessoa nem o destino
// à vista) e é reaproveitado se a mesma pessoa receber o mesmo botão de novo.
// O clique é gravado por /ir/<codigo> (functions/ir/[codigo].js), que leva a
// pessoa ao destino na hora.
//
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.

const agora = () => Math.floor(Date.now() / 1000);
export const CODIGO = /^[A-Za-z0-9]{16}$/;
const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function novoCodigo() {
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => LETRAS[x % LETRAS.length]).join('');
}

const base = (env) => String(env?.SITE_BASE_URL || 'https://atacadoexponencial.com').replace(/\/+$/, '');

/** Endereço com anotação de clique para este botão e esta pessoa. */
export async function linkRastreado(env, { fluxoId, noId, botao, pessoaId, destino }, t = agora()) {
  const ja = await env.DB.prepare(
    'SELECT codigo FROM ig_links WHERE fluxo_id = ? AND no_id = ? AND botao = ? AND pessoa_id = ? AND destino = ? LIMIT 1',
  ).bind(Number(fluxoId), String(noId), Number(botao), String(pessoaId), String(destino)).first();
  const codigo = ja?.codigo || novoCodigo();
  if (!ja) {
    await env.DB.prepare(
      'INSERT INTO ig_links (codigo, fluxo_id, no_id, botao, pessoa_id, destino, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(codigo, Number(fluxoId), String(noId), Number(botao), String(pessoaId), String(destino), t).run();
  }
  return `${base(env)}/ir/${codigo}`;
}

/** Grava o clique. Devolve { link, primeiro } ou null se o código não existe. */
export async function registrarClique(env, codigo, t = agora()) {
  if (!CODIGO.test(String(codigo || ''))) return null;
  const link = await env.DB.prepare('SELECT * FROM ig_links WHERE codigo = ?').bind(codigo).first();
  if (!link) return null;
  // Só um pedido ganha o "primeiro clique", mesmo com dois toques ao mesmo tempo.
  const r = await env.DB.prepare(
    'UPDATE ig_links SET primeiro_clique_em = ?, cliques = cliques + 1, ultimo_clique_em = ? WHERE codigo = ? AND primeiro_clique_em IS NULL',
  ).bind(t, t, codigo).run();
  const primeiro = !!r.meta.changes;
  if (!primeiro) await env.DB.prepare('UPDATE ig_links SET cliques = cliques + 1, ultimo_clique_em = ? WHERE codigo = ?').bind(t, codigo).run();
  return { link, primeiro };
}

/** A pessoa abriu algum link deste fluxo enviado desde `desde`? */
export async function clicouNoFluxo(env, fluxoId, pessoaId, desde = 0) {
  const r = await env.DB.prepare(
    'SELECT 1 FROM ig_links WHERE fluxo_id = ? AND pessoa_id = ? AND criado_em >= ? AND primeiro_clique_em IS NOT NULL LIMIT 1',
  ).bind(Number(fluxoId), String(pessoaId), Number(desde) || 0).first();
  return !!r;
}
