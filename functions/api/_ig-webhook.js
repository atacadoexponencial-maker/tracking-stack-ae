// Porta de entrada do Instagram (S18-01, spec-manychat-proprio.md).
//
// Confere a assinatura da Meta, separa os itens do corpo e grava cada um cru
// em ig_eventos, sem repetir. Não interpreta o conteúdo: o motor (S18-05) só
// é desenhado depois de termos corpos reais gravados aqui.
//
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

// Comparação em tempo constante (mesma ideia de webhooks/postmark.js).
function iguais(a, b) {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let dif = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) dif |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return dif === 0;
}

/** true quando `X-Hub-Signature-256` é o HMAC-SHA256 do corpo cru com o segredo do app. */
export async function assinaturaValida(corpo, cabecalho, segredo) {
  if (!segredo || !cabecalho || !cabecalho.startsWith('sha256=')) return false;
  const chave = await crypto.subtle.importKey('raw', enc.encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const esperado = 'sha256=' + hex(await crypto.subtle.sign('HMAC', chave, enc.encode(corpo)));
  return iguais(cabecalho, esperado);
}

/** Itens do corpo: [{ conta, campo, item }]. Corpo sem `entry` devolve []. */
export function itensDoCorpo(corpo) {
  const saida = [];
  for (const e of Array.isArray(corpo?.entry) ? corpo.entry : []) {
    const conta = e?.id != null ? String(e.id) : null;
    for (const c of Array.isArray(e?.changes) ? e.changes : []) saida.push({ conta, campo: String(c?.field || 'desconhecido'), item: c });
    for (const m of Array.isArray(e?.messaging) ? e.messaging : []) saida.push({ conta, campo: 'messaging', item: m });
  }
  return saida;
}

/** Grava os itens; repetido é ignorado pela chave. Devolve quantos eram novos. */
export async function gravarItens(env, itens, t = Math.floor(Date.now() / 1000)) {
  let novos = 0;
  for (const { conta, campo, item } of itens) {
    const corpo = JSON.stringify(item);
    const chave = hex(await crypto.subtle.digest('SHA-256', enc.encode(`${conta}|${campo}|${corpo}`)));
    const r = await env.DB.prepare(
      'INSERT OR IGNORE INTO ig_eventos (chave, conta, campo, corpo, recebido_em) VALUES (?, ?, ?, ?, ?)',
    ).bind(chave, conta, campo, corpo, t).run();
    novos += r?.meta?.changes || 0;
  }
  return novos;
}
