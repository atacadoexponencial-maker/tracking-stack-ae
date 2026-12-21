// POST /api/sync/meta-ads
//
// Pulls spend, impressions, clicks and pixel checkouts initiated (S14-01) from Meta Marketing API v22 for the
// configured ad account and UPSERTs them into the `ad_spend` table. Called
// on a schedule by an external cron (see docs/ad-spend-sync.md). The
// dashboard reads ad_spend directly — it never hits this endpoint in the
// request path.
//
// Auth:     header `x-sync-secret: <env.SYNC_SECRET>` — any request missing
//           or mismatching the secret is rejected 401.
// Body:     { date_from?: 'YYYY-MM-DD', date_to?: 'YYYY-MM-DD' }
//           Defaults to the last 7 days if omitted, which is the right
//           window for hourly cron re-fetches of recent spend.
// Required env:
//   SYNC_SECRET              random string, shared between cron and this endpoint
//   META_ADS_ACCESS_TOKEN    Meta Marketing API user/system token
//   META_ADS_ACCOUNT_ID      Meta ad account ID (e.g. '1234567890' — no 'act_' prefix)
//
// If any required env is missing, returns 200 with skipped:true so the cron
// provider doesn't mark the endpoint as failing — a recipient who hasn't
// configured ad spend sync still wants a healthy ping response.

// Alerta com throttle (1/h por tipo) do tracker — o mesmo canal dos alertas de
// Meta CAPI e ClickUp. Reusado em vez de duplicado.
import { sendThrottledAlert } from '../../tracker.js';
// Mesma conta e mesmo token que o Argo já usa para ler os anúncios.
import { contaMeta, tokenMeta } from '../_argo-meta.js';

// Janela a partir da qual "0 linhas" não é um dia parado, é a conexão caída.
// A conta veicula todo dia; uma semana inteira sem gasto não existe.
const DIAS_JANELA_SUSPEITA = 7;
// Aos domingos a janela padrão cresce para 28 dias: o Meta reatribui
// conversões e ajusta gasto retroativamente por até 28 dias, e o upsert diário
// de 7 dias nunca revisitava o mês. Uma rodada semanal maior corrige o
// histórico sem custar 4× todo dia.
const DIAS_JANELA_DOMINGO = 28;

export async function onRequestPost(context) {
  const { request, env } = context;

  const sentSecret = request.headers.get('x-sync-secret') || '';
  if (!env.SYNC_SECRET || sentSecret !== env.SYNC_SECRET) {
    return json({ error: 'Unauthorized' }, 401);
  }

  // Fonte preferida: Meta Marketing API direta, com o token de usuário do
  // sistema do Argo (não expira nem cai com troca de senha). O Windsor fica de
  // reserva: em 20/12/2026 a conexão do Facebook lá caiu e o investimento parou.
  const adsToken = tokenMeta(env);
  const temWindsor = !!(env.WINDSOR_API_KEY && env.WINDSOR_META_ACCOUNT);
  if (!temWindsor && !adsToken) {
    return json({
      ok: true,
      skipped: true,
      reason: 'configure WINDSOR_API_KEY + WINDSOR_META_ACCOUNT (ou META_ADS_ACCESS_TOKEN + META_ADS_ACCOUNT_ID) para habilitar o sync',
    });
  }

  let body = {};
  try { body = await request.json(); } catch (_) { body = {}; }

  const { dateFrom, dateTo } = resolveRange(body.date_from, body.date_to);

  const runStartedAt = Date.now();
  let status = 'ok';
  let errorMessage = null;
  let rowsUpserted = 0;

  try {
    let rows;
    let viaWindsor = !adsToken;
    if (adsToken) {
      try {
        const url = `https://graph.facebook.com/v22.0/act_${contaMeta(env)}/insights` +
          `?fields=campaign_id,campaign_name,spend,impressions,clicks,actions,account_currency,date_start` +
          `&time_range=${encodeURIComponent(JSON.stringify({ since: dateFrom, until: dateTo }))}` +
          `&level=campaign` +
          `&time_increment=1` +
          `&limit=500` +
          `&access_token=${adsToken}`;
        rows = (await fetchAllPages(url)).map((r) => ({ ...r, initiate_checkouts: acaoDoPixel(r.actions, ACAO_INICIO_CHECKOUT) }));
      } catch (err) {
        // A mensagem do Meta pode repetir o token: nunca vai para o sync_log.
        const erroMeta = String(err.message || err).split(adsToken).join('***');
        if (!temWindsor) throw new Error(erroMeta);
        viaWindsor = true;
        try {
          rows = await fetchWindsorRows(env, dateFrom, dateTo);
        } catch (errW) {
          throw new Error(`${erroMeta} | reserva: ${errW.message || errW}`);
        }
      }
    } else {
      rows = await fetchWindsorRows(env, dateFrom, dateTo);
    }
    // 0 linhas numa janela de uma semana ou mais NÃO é sucesso (incidente de
    // 2026-07-24→08-10: a conexão OAuth do Meta no Windsor caiu sozinha, a API
    // respondeu 200 com lista vazia por 17 dias, o sync_log ficou "ok, 0" e o
    // CPL do dash virou "—" sem ninguém ser avisado). Nada é apagado: as linhas
    // já gravadas ficam como estão; só o status e o alerta mudam.
    if (rows.length === 0 && diasEntre(dateFrom, dateTo) >= DIAS_JANELA_SUSPEITA) {
      throw new Error(viaWindsor
        ? 'Windsor devolveu 0 linhas — conexão caiu?'
        : 'Meta API devolveu 0 linhas — token/conta caíram?');
    }
    rowsUpserted = await upsertAdSpend(env.DB, rows);
  } catch (err) {
    status = 'error';
    errorMessage = err.message || String(err);
    if (/0 linhas/.test(errorMessage)) {
      await sendThrottledAlert('meta_ads_sync_vazio',
        `⚠️ Sync Meta Ads (${dateFrom} → ${dateTo}): ${errorMessage} Confira o token do Meta (ARGO_META_TOKEN) e rode o backfill.`,
        env);
    }
  }

  const durationMs = Date.now() - runStartedAt;
  const runAt = Math.floor(Date.now() / 1000);

  // Sync log write always succeeds best-effort; a logging failure shouldn't
  // make the caller think the whole sync failed.
  try {
    await env.DB.prepare(`
      INSERT INTO sync_log (platform, status, rows_upserted, date_from, date_to, error_message, duration_ms, run_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind('meta', status, rowsUpserted, dateFrom, dateTo, errorMessage, durationMs, runAt).run();
  } catch (_) { /* ignore */ }

  if (status === 'error') {
    return json({ ok: false, error: errorMessage, rows_upserted: rowsUpserted, duration_ms: durationMs }, 500);
  }
  return json({ ok: true, rows_upserted: rowsUpserted, duration_ms: durationMs, date_from: dateFrom, date_to: dateTo });
}

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

// Inícios de checkout atribuídos aos anúncios (S14-01): o checkout da Zouti
// envia o InitiateCheckout direto ao Meta pelo pixel, então o número só existe
// lá. No Windsor é um campo próprio; na API direta vem dentro de `actions`.
const CAMPO_WINDSOR_INICIO_CHECKOUT = 'actions_offsite_conversion_fb_pixel_initiate_checkout';
const ACAO_INICIO_CHECKOUT = 'offsite_conversion.fb_pixel_initiate_checkout';

function acaoDoPixel(actions, tipo) {
  const a = (Array.isArray(actions) ? actions : []).find((x) => x && x.action_type === tipo);
  return a ? a.value : 0;
}

// Busca o resumo diário por campanha no Windsor e devolve no MESMO formato
// das linhas do insights da Meta, para reusar o upsertAdSpend sem mudanças.
async function fetchWindsorRows(env, dateFrom, dateTo) {
  const url = `https://connectors.windsor.ai/facebook` +
    `?api_key=${encodeURIComponent(env.WINDSOR_API_KEY)}` +
    `&date_from=${dateFrom}&date_to=${dateTo}` +
    `&fields=date,campaign_id,campaign,spend,impressions,clicks,${CAMPO_WINDSOR_INICIO_CHECKOUT}` +
    `&select_accounts=${encodeURIComponent(env.WINDSOR_META_ACCOUNT)}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`Windsor ${resp.status}: ${text.slice(0, 300)}`);
  }
  const data = await resp.json();
  return (data.data || [])
    .filter((r) => r.campaign_id)
    .map((r) => ({
      date_start: r.date,
      campaign_id: r.campaign_id,
      campaign_name: r.campaign || '',
      spend: r.spend,
      impressions: r.impressions,
      clicks: r.clicks,
      initiate_checkouts: r[CAMPO_WINDSOR_INICIO_CHECKOUT],
      account_currency: 'BRL',
    }));
}

async function fetchAllPages(url) {
  const all = [];
  let next = url;
  let safety = 20; // prevent runaway pagination on buggy responses
  while (next && safety-- > 0) {
    const resp = await fetch(next);
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`Meta API ${resp.status}: ${text.slice(0, 300)}`);
    }
    const data = await resp.json();
    if (Array.isArray(data.data)) all.push(...data.data);
    next = data.paging?.next || null;
  }
  return all;
}

async function upsertAdSpend(db, rows) {
  if (!db || rows.length === 0) return 0;
  const now = Math.floor(Date.now() / 1000);

  const stmt = db.prepare(`
    INSERT INTO ad_spend
      (platform, date, campaign_id, campaign_name, ad_id, ad_name, spend_cents, currency, impressions, clicks, initiate_checkouts, synced_at)
    VALUES ('meta', ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(platform, date, campaign_id, COALESCE(ad_id, ''))
    DO UPDATE SET
      campaign_name = excluded.campaign_name,
      spend_cents   = excluded.spend_cents,
      currency      = excluded.currency,
      impressions   = excluded.impressions,
      clicks        = excluded.clicks,
      initiate_checkouts = excluded.initiate_checkouts,
      synced_at     = excluded.synced_at
  `);

  const batch = rows.map(r => stmt.bind(
    r.date_start,
    String(r.campaign_id || ''),
    r.campaign_name || '',
    Math.round(parseFloat(r.spend || '0') * 100),
    r.account_currency || 'BRL',
    parseInt(r.impressions || '0', 10) || 0,
    parseInt(r.clicks || '0', 10) || 0,
    parseInt(r.initiate_checkouts || '0', 10) || 0,
    now,
  ));

  await db.batch(batch);
  return rows.length;
}

function resolveRange(dateFrom, dateTo) {
  const today = new Date();
  // Domingo (UTC) sem date_from explícito: janela de 28 dias (ver constante).
  const dias = today.getUTCDay() === 0 ? DIAS_JANELA_DOMINGO : 7;
  const fallbackFrom = addDays(today, -dias);
  const from = isYmd(dateFrom) ? dateFrom : ymd(fallbackFrom);
  const to = isYmd(dateTo) ? dateTo : ymd(today);
  return { dateFrom: from, dateTo: to };
}

// Dias inteiros entre duas datas 'YYYY-MM-DD' (inclusive → 7 dias atrás até
// hoje dá 7). Entrada inválida vira 0, e a checagem de "0 linhas" não dispara.
function diasEntre(from, to) {
  const a = Date.parse(from), b = Date.parse(to);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86400000);
}

function isYmd(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function ymd(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function addDays(d, n) {
  const nd = new Date(d);
  nd.setUTCDate(nd.getUTCDate() + n);
  return nd;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
