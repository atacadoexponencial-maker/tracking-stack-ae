// S17-01 e S17-02: o sync do painel de clientes busca direto no Meta e no GA4,
// sem Windsor. SQLite real com as migrations do painel; Meta, Google e o login
// do Google são um fetch falso.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { webcrypto } from 'node:crypto';

import { d1 } from './_fluxos-banco.js';
import { sincronizarCliente } from '../painel/functions/api/sync/_core.js';

let db, env, chamadas;
const fetchOriginal = globalThis.fetch;
const cliente = { id: 1, nome: 'UP', meta_account_id: '111', gads_customer_id: null, ga4_property_id: '222' };

async function chaveDeTeste() {
  const par = await webcrypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = Buffer.from(await webcrypto.subtle.exportKey('pkcs8', par.privateKey)).toString('base64');
  return `-----BEGIN PRIVATE KEY-----\n${der.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
}
const PEM = await chaveDeTeste();

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  for (const m of ['0001_schema.sql', '0002_ga4_funil_totais.sql']) {
    db.exec(readFileSync(new URL(`../painel/migrations/${m}`, import.meta.url), 'utf8'));
  }
  db.prepare(`INSERT INTO clientes (id, nome, slug, meta_account_id, ga4_property_id, criado_em) VALUES (1, 'UP', 'up', '111', '222', 0)`).run();
  const base = d1(db);
  env = {
    DB: { ...base, batch: async (stmts) => Promise.all(stmts.map((s) => s.run())) },
    META_ADS_TOKEN: 'TOKEN_META',
    GA4_SA_JSON: JSON.stringify({ client_email: 'robo@projeto.iam.gserviceaccount.com', private_key: PEM }),
    WINDSOR_API_KEY: 'w',
  };
  chamadas = [];
});
afterEach(() => { globalThis.fetch = fetchOriginal; });

const acoes = (n, v) => ({
  actions: [{ action_type: 'purchase', value: String(n) }, { action_type: 'link_click', value: '99' }],
  action_values: [{ action_type: 'purchase', value: String(v) }],
});

// Respostas falsas por endereço. `meta` e `ga4` podem ser trocados por teste.
function servir({ meta = {}, ga4 = {} } = {}) {
  globalThis.fetch = async (url, opcoes = {}) => {
    const u = String(url);
    chamadas.push({ url: u, body: opcoes.body ? String(opcoes.body) : '' });
    if (u.includes('windsor')) return Response.json({ data: [] });
    if (u.startsWith('https://oauth2.googleapis.com/token')) return Response.json({ access_token: 'TK_GOOGLE', expires_in: 3600 });
    if (u.includes('graph.facebook.com')) {
      if (meta.erro) return new Response(meta.erro, { status: 400 });
      if (u.includes('/insights') && u.includes('level=campaign')) {
        if (u.includes('after=pg2')) return Response.json({ data: [{ date_start: '2026-12-19', campaign_id: 'c2', campaign_name: 'Camp 2', spend: '10.00', impressions: '100', clicks: '5' }] });
        return Response.json({
          data: [{ date_start: '2026-12-19', campaign_id: 'c1', campaign_name: 'Camp 1', spend: '123.45', impressions: '1000', clicks: '40', ...acoes(3, 450.9) }],
          paging: { next: 'https://graph.facebook.com/v22.0/act_111/insights?level=campaign&after=pg2&access_token=TOKEN_META' },
        });
      }
      if (u.includes('/insights') && u.includes('level=ad')) {
        return Response.json({ data: [{ date_start: '2026-12-19', ad_id: 'a1', ad_name: 'Anúncio 1', spend: '50.5', reach: '800', frequency: '1.25', impressions: '1000', clicks: '20', ...acoes(2, 300) }] });
      }
      if (u.includes('ids=')) return Response.json({ a1: { id: 'a1', creative: { id: 'cr1', thumbnail_url: 'https://img/a1.jpg' } } });
    }
    if (u.startsWith('https://analyticsdata.googleapis.com/')) {
      if (ga4.erro) return new Response(ga4.erro, { status: 403 });
      const pedido = JSON.parse(String(opcoes.body));
      const dims = pedido.dimensions.map((d) => d.name);
      const mets = pedido.metrics.map((m) => m.name);
      const valorDim = { date: '20261219', sessionDefaultChannelGroup: 'Paid Social', sessionSource: 'facebook', sessionMedium: 'cpc', itemName: 'Brinco' };
      const valorMet = { sessions: '120', totalUsers: '100', newUsers: '70', engagedSessions: '60', transactions: '4', totalRevenue: '812.34', addToCarts: '15', checkouts: '8', itemRevenue: '199.9', itemsPurchased: '2' };
      return Response.json({
        dimensionHeaders: dims.map((name) => ({ name })),
        metricHeaders: mets.map((name) => ({ name })),
        rows: [{ dimensionValues: dims.map((d) => ({ value: valorDim[d] })), metricValues: mets.map((m) => ({ value: valorMet[m] })) }],
        rowCount: 1,
      });
    }
    return new Response('inesperado', { status: 599 });
  };
}

const linhas = (sql) => db.prepare(sql).all().map((l) => ({ ...l }));

test('CA-S17-01 e CA-S17-05: campanhas do Meta, todas as páginas, nas colunas de sempre', async () => {
  servir();
  await sincronizarCliente(env, cliente, '2026-12-19', '2026-12-19');
  assert.deepEqual(linhas(`SELECT fonte, data, campanha_id, campanha, gasto_cents, impressoes, cliques, conversoes, receita_cents FROM ads_diario ORDER BY campanha_id`), [
    { fonte: 'meta', data: '2026-12-19', campanha_id: 'c1', campanha: 'Camp 1', gasto_cents: 12345, impressoes: 1000, cliques: 40, conversoes: 3, receita_cents: 45090 },
    { fonte: 'meta', data: '2026-12-19', campanha_id: 'c2', campanha: 'Camp 2', gasto_cents: 1000, impressoes: 100, cliques: 5, conversoes: 0, receita_cents: 0 },
  ]);
  const meta = chamadas.find((c) => c.url.includes('level=campaign'));
  assert.match(meta.url, /act_111\/insights/);
  assert.match(meta.url, /time_increment=1/);
});

test('CA-S17-02: criativos com alcance, frequência e miniatura', async () => {
  servir();
  await sincronizarCliente(env, cliente, '2026-12-19', '2026-12-19');
  assert.deepEqual(linhas(`SELECT data, ad_id, ad_nome, thumbnail_url, gasto_cents, alcance, frequencia, impressoes, cliques, pedidos, receita_cents FROM criativos_diario`), [
    { data: '2026-12-19', ad_id: 'a1', ad_nome: 'Anúncio 1', thumbnail_url: 'https://img/a1.jpg', gasto_cents: 5050, alcance: 800, frequencia: 1.25, impressoes: 1000, cliques: 20, pedidos: 2, receita_cents: 30000 },
  ]);
});

test('CA-S17-03, CA-S17-11: nenhuma chamada ao Windsor, mesmo com a chave dele configurada', async () => {
  servir();
  const r = await sincronizarCliente(env, { ...cliente, gads_customer_id: '333' }, '2026-12-19', '2026-12-19');
  assert.equal(chamadas.filter((c) => c.url.includes('windsor')).length, 0);
  assert.equal(r.find((x) => x.fonte === 'google'), undefined);
});

test('CA-S17-04: erro do Meta vai para o sync_log sem o token, e o GA4 roda mesmo assim', async () => {
  servir({ meta: { erro: '{"error":{"message":"token TOKEN_META invalido"}}' } });
  await sincronizarCliente(env, cliente, '2026-12-19', '2026-12-19');
  const log = linhas(`SELECT fonte, status, erro FROM sync_log ORDER BY id`);
  const meta = log.find((l) => l.fonte === 'meta');
  assert.equal(meta.status, 'error');
  assert.match(meta.erro, /Meta/);
  assert.doesNotMatch(meta.erro, /TOKEN_META/);
  assert.equal(log.find((l) => l.fonte === 'ga4').status, 'ok');
});

test('CA-S17-07 e CA-S17-10: visitas do GA4 por canal, origem e mídia, com a data convertida', async () => {
  servir();
  await sincronizarCliente(env, cliente, '2026-12-19', '2026-12-19');
  assert.deepEqual(linhas(`SELECT data, canal, origem, midia, sessoes, usuarios, novos_usuarios, sessoes_engajadas, pedidos, receita_cents FROM ga4_diario`), [
    { data: '2026-12-19', canal: 'Paid Social', origem: 'facebook', midia: 'cpc', sessoes: 120, usuarios: 100, novos_usuarios: 70, sessoes_engajadas: 60, pedidos: 4, receita_cents: 81234 },
  ]);
  const ga4 = chamadas.find((c) => c.url.includes('analyticsdata'));
  assert.match(ga4.url, /properties\/222:runReport/);
  assert.deepEqual(JSON.parse(ga4.body).dateRanges, [{ startDate: '2026-12-19', endDate: '2026-12-19' }]);
});

test('CA-S17-08: funil do GA4', async () => {
  servir();
  await sincronizarCliente(env, cliente, '2026-12-19', '2026-12-19');
  assert.deepEqual(linhas(`SELECT data, sessoes, carrinho, checkout, pedidos, usuarios, novos_usuarios, sessoes_engajadas, receita_cents FROM ga4_funil`), [
    { data: '2026-12-19', sessoes: 120, carrinho: 15, checkout: 8, pedidos: 4, usuarios: 100, novos_usuarios: 70, sessoes_engajadas: 60, receita_cents: 81234 },
  ]);
});

test('CA-S17-09: produtos do GA4', async () => {
  servir();
  await sincronizarCliente(env, cliente, '2026-12-19', '2026-12-19');
  assert.deepEqual(linhas(`SELECT data, produto, receita_cents, pedidos FROM ga4_produtos`), [
    { data: '2026-12-19', produto: 'Brinco', receita_cents: 19990, pedidos: 2 },
  ]);
});

test('erro do GA4 fica no sync_log e o Meta grava mesmo assim', async () => {
  servir({ ga4: { erro: '{"error":{"status":"PERMISSION_DENIED"}}' } });
  await sincronizarCliente(env, cliente, '2026-12-19', '2026-12-19');
  const log = linhas(`SELECT fonte, status, erro FROM sync_log ORDER BY id`);
  assert.equal(log.find((l) => l.fonte === 'ga4').status, 'error');
  assert.match(log.find((l) => l.fonte === 'ga4').erro, /PERMISSION_DENIED/);
  assert.equal(log.find((l) => l.fonte === 'meta').status, 'ok');
});
