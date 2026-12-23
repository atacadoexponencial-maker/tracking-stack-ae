// Leitura direta da Data API do Google Analytics 4 para o sync do painel
// (S17-02). Substitui o conector `googleanalytics4` do Windsor.
//
// Credencial: GA4_SA_JSON (chave JSON da conta de serviço, crua ou em base64).
// O cliente adiciona o e-mail dessa conta como Leitor na propriedade do GA4.
// Sem delegação de domínio: a conta entra como ela mesma.
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.

const ESCOPO = 'https://www.googleapis.com/auth/analytics.readonly';
const LIMITE = 100000;

function lerChave(env) {
  const bruto = (env.GA4_SA_JSON || '').trim();
  if (!bruto) throw new Error('GA4: GA4_SA_JSON não configurada');
  return JSON.parse(bruto.startsWith('{') ? bruto : atob(bruto));
}

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlTexto = (s) => b64url(new TextEncoder().encode(s));

function pemParaDer(pem) {
  const bin = atob(pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

// Token guardado enquanto o isolate vive; o Google dá 1h, renovamos com folga.
let guardado = null;

async function tokenGoogle(env) {
  const agora = Math.floor(Date.now() / 1000);
  const chave = lerChave(env);
  if (guardado && guardado.email === chave.client_email && guardado.expira - 300 > agora) return guardado.token;

  const cabecalho = b64urlTexto(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const corpo = b64urlTexto(JSON.stringify({
    iss: chave.client_email, scope: ESCOPO, aud: 'https://oauth2.googleapis.com/token', iat: agora, exp: agora + 3600,
  }));
  const privada = await crypto.subtle.importKey('pkcs8', pemParaDer(chave.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const assinatura = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privada, new TextEncoder().encode(`${cabecalho}.${corpo}`));

  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${cabecalho}.${corpo}.${b64url(assinatura)}`,
  });
  const dados = await r.json().catch(() => ({}));
  if (!r.ok || !dados.access_token) throw new Error(`GA4: Google recusou o login da conta de serviço (${dados.error || r.status})`);
  guardado = { email: chave.client_email, token: dados.access_token, expira: agora + (dados.expires_in || 3600) };
  return guardado.token;
}

// '20261219' → '2026-12-19'
const dataGa4 = (v) => (/^\d{8}$/.test(v) ? `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` : v);

/**
 * Relatório do GA4 com os nomes de campo do Windsor.
 * `dimensoes` e `metricas`: { nomeWindsor: nomeGa4 }.
 */
export async function lerGa4(env, propriedade, dimensoes, metricas, de, ate) {
  const token = await tokenGoogle(env);
  const nomesDim = Object.keys(dimensoes);
  const nomesMet = Object.keys(metricas);
  const linhas = [];
  for (let offset = 0; ; offset += LIMITE) {
    const r = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${propriedade}:runReport`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dateRanges: [{ startDate: de, endDate: ate }],
        dimensions: nomesDim.map((k) => ({ name: dimensoes[k] })),
        metrics: nomesMet.map((k) => ({ name: metricas[k] })),
        limit: LIMITE,
        offset,
      }),
    });
    if (!r.ok) {
      const texto = await r.text().catch(() => '');
      throw new Error(`GA4 HTTP ${r.status}: ${texto.slice(0, 180)}`);
    }
    const corpo = await r.json();
    for (const l of corpo.rows || []) {
      const obj = {};
      nomesDim.forEach((k, i) => { const v = l.dimensionValues[i].value; obj[k] = dimensoes[k] === 'date' ? dataGa4(v) : v; });
      nomesMet.forEach((k, i) => { obj[k] = l.metricValues[i].value; });
      linhas.push(obj);
    }
    if (!corpo.rowCount || offset + LIMITE >= corpo.rowCount) break;
  }
  return linhas;
}
