// Porta de entrada do Instagram (S18-01): verificação da Meta no GET,
// assinatura X-Hub-Signature-256 no POST, gravação de cada item do corpo
// sem repetir. Roda contra SQLite real (migration 0075).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

import * as rota from '../functions/api/webhooks/instagram.js';
import { CATALOGO } from '../functions/api/_credenciais.js';

const MIGRATION = readFileSync(new URL('../migrations/0075_ig_eventos.sql', import.meta.url), 'utf8');
const SEGREDO = 'segredo-do-app';
const VERIFY = 'token-de-verificacao';

function d1(db) {
  const conv = (b) => b.map((v) => (v === undefined ? null : v));
  const stmt = (sql, binds = []) => ({
    bind: (...b) => stmt(sql, conv(b)),
    all: async () => ({ results: db.prepare(sql).all(...binds) }),
    first: async () => db.prepare(sql).get(...binds) ?? null,
    run: async () => { const r = db.prepare(sql).run(...binds); return { meta: { changes: Number(r.changes) } }; },
  });
  return { prepare: (sql) => stmt(sql), batch: async (ss) => Promise.all(ss.map((s) => s.run())) };
}

let db, env;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(MIGRATION);
  env = { DB: d1(db), META_APP_SECRET: SEGREDO, IG_WEBHOOK_VERIFY_TOKEN: VERIFY };
});

const assinar = (corpo, segredo = SEGREDO) => 'sha256=' + createHmac('sha256', segredo).update(corpo).digest('hex');
function post(obj, { assinatura } = {}) {
  const corpo = typeof obj === 'string' ? obj : JSON.stringify(obj);
  const headers = { 'content-type': 'application/json' };
  const sig = assinatura === undefined ? assinar(corpo) : assinatura;
  if (sig) headers['x-hub-signature-256'] = sig;
  return rota.onRequestPost({ request: new Request('https://x/api/webhooks/instagram', { method: 'POST', headers, body: corpo }), env });
}
const get = (q) => rota.onRequestGet({ request: new Request('https://x/api/webhooks/instagram?' + new URLSearchParams(q)), env });
const linhas = () => db.prepare('SELECT * FROM ig_eventos ORDER BY rowid').all();

// Corpo de exemplo só para o teste; o formato real é guardado cru e conferido na CA-S18-05.
const CORPO = {
  object: 'instagram',
  entry: [{
    id: '111', time: 1766400000,
    changes: [{ field: 'comments', value: { id: 'c1', text: 'GUIA' } }],
    messaging: [{ sender: { id: 'p1' }, recipient: { id: '111' }, timestamp: 1766400001000, message: { mid: 'm1', text: 'oi' } }],
  }],
};

test('CA-S18-01: GET com token certo devolve o challenge; errado ou ausente, 403', async () => {
  const ok = await get({ 'hub.mode': 'subscribe', 'hub.verify_token': VERIFY, 'hub.challenge': '12345' });
  assert.equal(ok.status, 200);
  assert.equal(await ok.text(), '12345');
  assert.equal((await get({ 'hub.mode': 'subscribe', 'hub.verify_token': 'outro', 'hub.challenge': '1' })).status, 403);
  assert.equal((await get({ 'hub.mode': 'subscribe', 'hub.challenge': '1' })).status, 403);
  delete env.IG_WEBHOOK_VERIFY_TOKEN;
  assert.equal((await get({ 'hub.mode': 'subscribe', 'hub.verify_token': '', 'hub.challenge': '1' })).status, 403);
});

test('CA-S18-02: assinatura errada ou ausente dá 401 e não grava', async () => {
  const corpo = JSON.stringify(CORPO);
  assert.equal((await post(corpo, { assinatura: assinar(corpo, 'outro') })).status, 401);
  assert.equal((await post(corpo, { assinatura: '' })).status, 401);
  assert.equal((await post(corpo, { assinatura: 'sha256=zz' })).status, 401);
  delete env.META_APP_SECRET;
  assert.equal((await post(corpo)).status, 401);
  assert.equal(linhas().length, 0);
});

test('CA-S18-03: cada item de changes e messaging vira uma linha, resposta 200', async () => {
  const r = await post(CORPO);
  assert.equal(r.status, 200);
  const ls = linhas();
  assert.equal(ls.length, 2);
  assert.deepEqual(ls.map((l) => l.campo), ['comments', 'messaging']);
  assert.ok(ls.every((l) => l.conta === '111' && l.recebido_em > 0 && l.chave));
  assert.deepEqual(JSON.parse(ls[0].corpo), CORPO.entry[0].changes[0]);
  assert.deepEqual(JSON.parse(ls[1].corpo), CORPO.entry[0].messaging[0]);
});

test('CA-S18-03: corpo que não é JSON ou sem entry responde 200 sem gravar', async () => {
  assert.equal((await post('nao-e-json')).status, 200);
  assert.equal((await post({ object: 'instagram' })).status, 200);
  assert.equal(linhas().length, 0);
});

test('CA-S18-04: o mesmo evento entregue duas vezes fica uma linha só', async () => {
  await post(CORPO);
  await post(CORPO);
  assert.equal(linhas().length, 2);
});

test('S18-01: credenciais novas no catálogo, opcionais até a conta ser ligada', () => {
  for (const nome of ['META_APP_SECRET', 'IG_WEBHOOK_VERIFY_TOKEN']) {
    const c = CATALOGO.find((x) => x.nome === nome);
    assert.ok(c, nome);
    assert.equal(c.obrigatoria, false);
  }
});
