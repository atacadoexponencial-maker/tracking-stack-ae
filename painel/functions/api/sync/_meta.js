// Leitura direta da API de insights do Meta para o sync do painel (S17-01).
// Substitui o conector `facebook` do Windsor e devolve as linhas com os MESMOS
// nomes de campo que o Windsor usava, para o _core.js gravar sem mudanças.
//
// Token: META_ADS_TOKEN (usuário do sistema do Business Manager; não expira).
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.

const VERSAO = 'v22.0';
const MAX_PAGINAS = 50;
const ACAO_COMPRA = 'purchase';

function token(env) {
  const t = (env.META_ADS_TOKEN || '').trim();
  if (!t) throw new Error('Meta: META_ADS_TOKEN não configurado');
  return t;
}

// A mensagem do Meta pode repetir a URL com o token: nunca sai daqui com ele.
const semToken = (texto, t) => String(texto).split(t).join('***');

async function lerPaginas(url, t) {
  const linhas = [];
  let proxima = url;
  for (let i = 0; proxima && i < MAX_PAGINAS; i += 1) {
    const r = await fetch(proxima);
    if (!r.ok) {
      const texto = await r.text().catch(() => '');
      throw new Error(semToken(`Meta HTTP ${r.status}: ${texto.slice(0, 180)}`, t));
    }
    const corpo = await r.json();
    if (!Array.isArray(corpo.data)) throw new Error('Meta: resposta sem data[]');
    linhas.push(...corpo.data);
    proxima = corpo.paging && corpo.paging.next ? corpo.paging.next : null;
  }
  return linhas;
}

const acao = (lista, tipo) => {
  const a = (Array.isArray(lista) ? lista : []).find((x) => x && x.action_type === tipo);
  return a ? Number(a.value || 0) : 0;
};

function urlInsights(conta, nivel, campos, de, ate, t) {
  return `https://graph.facebook.com/${VERSAO}/act_${String(conta).replace(/^act_/, '')}/insights` +
    `?level=${nivel}` +
    `&fields=${campos.join(',')}` +
    `&time_range=${encodeURIComponent(JSON.stringify({ since: de, until: ate }))}` +
    `&time_increment=1&limit=500` +
    `&access_token=${t}`;
}

/** Por campanha e dia, no formato do conector `facebook` do Windsor. */
export async function lerCampanhasMeta(env, conta, de, ate) {
  const t = token(env);
  const dados = await lerPaginas(urlInsights(conta, 'campaign',
    ['campaign_id', 'campaign_name', 'spend', 'impressions', 'clicks', 'actions', 'action_values'], de, ate, t), t);
  return dados.map((d) => ({
    date: d.date_start,
    campaign_id: d.campaign_id,
    campaign: d.campaign_name,
    spend: d.spend,
    impressions: d.impressions,
    clicks: d.clicks,
    actions_purchase: acao(d.actions, ACAO_COMPRA),
    action_values_purchase: acao(d.action_values, ACAO_COMPRA),
  }));
}

/** Miniatura do criativo de cada anúncio, em lotes de 50 ids. */
async function miniaturas(ids, t) {
  const mapa = {};
  for (let i = 0; i < ids.length; i += 50) {
    const lote = ids.slice(i, i + 50);
    const r = await fetch(`https://graph.facebook.com/${VERSAO}/?ids=${lote.join(',')}` +
      `&fields=creative{thumbnail_url}&access_token=${t}`);
    if (!r.ok) {
      const texto = await r.text().catch(() => '');
      throw new Error(semToken(`Meta HTTP ${r.status} (miniaturas): ${texto.slice(0, 180)}`, t));
    }
    const corpo = await r.json();
    for (const id of lote) mapa[id] = (corpo[id] && corpo[id].creative && corpo[id].creative.thumbnail_url) || '';
  }
  return mapa;
}

/** Por anúncio e dia, no formato do conector `facebook` do Windsor. */
export async function lerCriativosMeta(env, conta, de, ate) {
  const t = token(env);
  const dados = await lerPaginas(urlInsights(conta, 'ad',
    ['ad_id', 'ad_name', 'spend', 'reach', 'frequency', 'impressions', 'clicks', 'actions', 'action_values'], de, ate, t), t);
  const fotos = await miniaturas([...new Set(dados.map((d) => d.ad_id).filter(Boolean))], t);
  return dados.map((d) => ({
    date: d.date_start,
    ad_id: d.ad_id,
    ad_name: d.ad_name,
    thumbnail_url: fotos[d.ad_id] || '',
    spend: d.spend,
    reach: d.reach,
    frequency: d.frequency,
    impressions: d.impressions,
    clicks: d.clicks,
    actions_purchase: acao(d.actions, ACAO_COMPRA),
    action_values_purchase: acao(d.action_values, ACAO_COMPRA),
  }));
}
