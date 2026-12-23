// Números dos fluxos do Instagram (S18-07). SQLite real (0077, 0079).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { numerosDoFluxo } from '../functions/api/_ig-numeros.js';
import * as rota from '../functions/api/ig/numeros.js';

const mig = (n) => readFileSync(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
const T = 1798000000;
function d1(db) {
  const conv = (b) => b.map((v) => (v === undefined ? null : v));
  const stmt = (sql, binds = []) => ({
    bind: (...b) => stmt(sql, conv(b)),
    all: async () => ({ results: db.prepare(sql).all(...binds) }),
    first: async () => db.prepare(sql).get(...binds) ?? null,
    run: async () => { const r = db.prepare(sql).run(...binds); return { meta: { changes: Number(r.changes) } }; },
  });
  return { prepare: (sql) => stmt(sql) };
}
let db, env;
beforeEach(() => { db = new DatabaseSync(':memory:'); db.exec(mig('0077_ig_contatos.sql')); db.exec(mig('0079_ig_fluxo_pessoas.sql')); env = { DB: d1(db), DASH_KEY: 'k' }; });
const passo = (no, pessoa, resultado, em = T - 10) => db.prepare('INSERT INTO ig_fluxo_passos (fluxo_id, no_id, pessoa_id, resultado, em) VALUES (1, ?, ?, ?, ?)').run(no, pessoa, resultado, em);
const contato = (id, lead = null, email = null) => db.prepare('INSERT INTO ig_contatos (pessoa_id, lead_event_id, email, criado_em, atualizado_em) VALUES (?, ?, ?, 1, 1)').run(id, lead, email);

test('CA-S18-34: por cartão, entraram (pessoas), enviados e cliques no período', async () => {
  passo('g', 'p1', 'entrou'); passo('g', 'p2', 'entrou'); passo('g', 'p1', 'entrou');
  passo('d1', 'p1', 'enviado'); passo('d1', 'p2', 'enviado'); passo('d1', 'p1', 'clicou');
  passo('d1', 'p9', 'enviado', T - 40 * 86400); // fora dos 30 dias
  const n = await numerosDoFluxo(env, 1, 30, T);
  assert.deepEqual(n.nos.g, { entraram: 2 });
  assert.deepEqual(n.nos.d1, { enviados: 2, cliques: 1 });
  assert.equal((await numerosDoFluxo(env, 1, 'tudo', T)).nos.d1.enviados, 3);
});

test('CA-S18-35: viraram lead conta cada pessoa uma vez', async () => {
  contato('p1', 'ev-1', 'a@a.com'); contato('p2', null, 'b@b.com'); contato('p3');
  for (const p of ['p1', 'p1', 'p2', 'p3']) passo('g', p, 'entrou');
  passo('pe', 'p1', 'dado'); passo('pe', 'p1', 'dado');
  const n = await numerosDoFluxo(env, 1, 30, T);
  assert.deepEqual(n.totais, { pessoas: 3, deram_contato: 2, viraram_lead: 1 });
});

test('CA-S18-36: sem envios é vazio (traço), nunca zero', async () => {
  const n = await numerosDoFluxo(env, 1, 30, T);
  assert.deepEqual(n.nos, {});
  assert.equal(n.totais, null);
  passo('g', 'p1', 'entrou');
  const m = await numerosDoFluxo(env, 1, 30, T);
  assert.equal(m.nos.d1, undefined);
  assert.equal(m.totais.viraram_lead, null);
});

test('S18-07: a rota exige a chave e o fluxo', async () => {
  const r = (q) => rota.onRequestGet({ request: new Request('https://x/api/ig/numeros?' + q), env });
  assert.equal((await r('id=1')).status, 401);
  assert.equal((await r('key=k')).status, 400);
  assert.equal((await r('key=k&id=1&dias=7')).status, 200);
});
