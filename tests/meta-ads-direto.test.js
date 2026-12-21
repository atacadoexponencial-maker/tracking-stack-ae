// Coleta de investimento direto no Meta (o Windsor vira reserva).
// Incidente de 20/12/2026: a conexão do Facebook no Windsor caiu e o
// investimento parou. A coleta passa a usar o token de usuário do sistema do
// Argo (não expira) e só cai no Windsor se o Meta falhar.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { d1 } from './_fluxos-banco.js';
import { onRequestPost as syncMeta } from '../functions/api/sync/meta-ads.js';

let db, env;
const fetchOriginal = globalThis.fetch;
const migration = (nome) => db.exec(readFileSync(new URL(`../migrations/${nome}`, import.meta.url), 'utf8'));

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  migration('0014_sync_log.sql');
  migration('0013_ad_spend.sql');
  migration('0073_ad_spend_inicios_checkout.sql');
  const base = d1(db);
  env = {
    SYNC_SECRET: 's',
    ARGO_META_TOKEN: 'TOKEN_ARGO',
    WINDSOR_API_KEY: 'w',
    WINDSOR_META_ACCOUNT: 'conta',
    DB: { ...base, batch: async (stmts) => Promise.all(stmts.map((s) => s.run())) },
  };
});
afterEach(() => { globalThis.fetch = fetchOriginal; });

const rodar = () => syncMeta({
  request: new Request('https://x/api/sync/meta-ads', { method: 'POST', headers: { 'x-sync-secret': 's' }, body: JSON.stringify({ date_from: '2026-12-19', date_to: '2026-12-20' }) }),
  env,
});
const linhaMeta = { date_start: '2026-12-20', campaign_id: '1', campaign_name: 'ae_campanha', spend: '297.16', impressions: '5000', clicks: '80', account_currency: 'BRL', actions: [{ action_type: 'offsite_conversion.fb_pixel_initiate_checkout', value: '4' }] };
const linhaWindsor = { date: '2026-12-20', campaign_id: '9', campaign: 'via_windsor', spend: 10, impressions: 1, clicks: 1 };
const log = () => ({ ...db.prepare('SELECT status, rows_upserted, error_message FROM sync_log ORDER BY id DESC LIMIT 1').get() });

test('busca direto no Meta, na conta do Atacado, com o token do Argo, sem passar pelo Windsor', async () => {
  const urls = [];
  globalThis.fetch = async (url) => { urls.push(String(url)); return Response.json({ data: [linhaMeta] }); };
  const res = await rodar();
  assert.equal(res.status, 200);
  assert.equal(urls.length, 1);
  assert.match(urls[0], /graph\.facebook\.com\/v22\.0\/act_4577256079174658\/insights/);
  assert.match(urls[0], /access_token=TOKEN_ARGO/);
  const linhas = db.prepare('SELECT campaign_id, spend_cents, initiate_checkouts FROM ad_spend').all().map((l) => ({ ...l }));
  assert.deepEqual(linhas, [{ campaign_id: '1', spend_cents: 29716, initiate_checkouts: 4 }]);
  assert.equal(log().status, 'ok');
});

test('se o Meta falhar, usa o Windsor como reserva', async () => {
  globalThis.fetch = async (url) => (String(url).includes('graph.facebook.com')
    ? new Response('{"error":{"message":"falhou"}}', { status: 400 })
    : Response.json({ data: [linhaWindsor] }));
  const res = await rodar();
  assert.equal(res.status, 200);
  const linhas = db.prepare('SELECT campaign_id FROM ad_spend').all().map((l) => l.campaign_id);
  assert.deepEqual(linhas, ['9']);
  assert.equal(log().status, 'ok');
});

test('se os dois falharem, registra erro dos dois e nunca grava o token', async () => {
  globalThis.fetch = async (url) => (String(url).includes('graph.facebook.com')
    ? new Response('{"error":{"message":"token TOKEN_ARGO invalido"}}', { status: 400 })
    : new Response('{"error":"no_accounts_configured"}', { status: 400 }));
  const res = await rodar();
  assert.equal(res.status, 500);
  const l = log();
  assert.equal(l.status, 'error');
  assert.match(l.error_message, /Meta API 400/);
  assert.match(l.error_message, /Windsor 400/);
  assert.doesNotMatch(l.error_message, /TOKEN_ARGO/);
});

test('sem Windsor configurado, o erro do Meta é registrado como está', async () => {
  delete env.WINDSOR_API_KEY;
  globalThis.fetch = async () => new Response('{"error":{"message":"falhou"}}', { status: 400 });
  const res = await rodar();
  assert.equal(res.status, 500);
  assert.match(log().error_message, /^Meta API 400/);
});
