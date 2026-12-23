// Contatos do Instagram (S18-03): criar ou atualizar quem interage,
// etiquetas e campos, ligação com lead do site (sem ClickUp), se segue o
// perfil e a lista do dash. SQLite real (migrations 0020 e 0077) e uma Meta
// simulada (fetch trocado).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { registrarInteracao, mudarEtiquetas, gravarCampo, conferirSeguidor, listar, contato } from '../functions/api/_ig-contatos.js';
import * as rota from '../functions/api/ig/contatos.js';

const M0020 = readFileSync(new URL('../migrations/0020_crm_bridge.sql', import.meta.url), 'utf8');
const M0077 = readFileSync(new URL('../migrations/0077_ig_contatos.sql', import.meta.url), 'utf8');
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

let db, env, chamadas, perfil;
const fetchOriginal = globalThis.fetch;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(M0020); db.exec(M0077);
  env = { DB: d1(db), IG_PAGE_TOKEN: 'tok', DASH_KEY: 'chave' };
  chamadas = [];
  perfil = { username: 'ana.loja', name: 'Ana', is_user_follow_business: true };
  globalThis.fetch = async (url) => { chamadas.push(String(url)); return new Response(JSON.stringify(perfil), { status: 200 }); };
});
afterEach(() => { globalThis.fetch = fetchOriginal; });
const todos = () => db.prepare('SELECT * FROM ig_contatos').all();

test('CA-S18-12: pessoa nova é criada; conhecida é atualizada sem duplicar', async () => {
  await registrarInteracao(env, { pessoaId: 'p1', usuario: 'ana', ultimaMensagemEm: T - 100 }, T - 100);
  await registrarInteracao(env, { pessoaId: 'p1', usuario: 'ana.loja', ultimaMensagemEm: T }, T);
  const ls = todos();
  assert.equal(ls.length, 1);
  assert.equal(ls[0].usuario, 'ana.loja');
  assert.equal(ls[0].ultima_mensagem_em, T);
  assert.equal(ls[0].criado_em, T - 100);
  // Evento sem usuário (comentário anônimo, por exemplo) não apaga o que já se sabe.
  await registrarInteracao(env, { pessoaId: 'p1' }, T + 5);
  assert.equal(todos()[0].usuario, 'ana.loja');
  assert.equal(todos()[0].ultima_mensagem_em, T);
});

test('CA-S18-13: colocar e tirar etiqueta, sem repetir; gravar campo', async () => {
  await registrarInteracao(env, { pessoaId: 'p1' }, T);
  await mudarEtiquetas(env, 'p1', { colocar: ['guia-2027', 'quente', 'guia-2027'] }, T);
  await mudarEtiquetas(env, 'p1', { colocar: ['quente'], tirar: ['guia-2027'] }, T);
  await gravarCampo(env, 'p1', 'cidade', 'Fortaleza', T);
  const c = await contato(env, 'p1');
  assert.deepEqual(c.etiquetas, ['quente']);
  assert.deepEqual(c.campos, { cidade: 'Fortaleza' });
});

test('CA-S18-14: e-mail ou telefone igual ao de um lead liga o contato, sem ClickUp', async () => {
  db.prepare("INSERT INTO lead_dispatch (event_id, email, phone, resultado, criado_em) VALUES ('ev-1', 'ana@loja.com', '5585987654321', 'criado', 1)").run();
  db.prepare("INSERT INTO lead_dispatch (event_id, email, phone, resultado, criado_em) VALUES ('ev-2', 'bia@loja.com', '+5511912345678', 'criado', 1)").run();
  await registrarInteracao(env, { pessoaId: 'p1' }, T);
  await registrarInteracao(env, { pessoaId: 'p2' }, T);
  await gravarCampo(env, 'p1', 'email', ' Ana@Loja.com ', T);
  await gravarCampo(env, 'p2', 'telefone', '(11) 91234-5678', T);
  const c1 = await contato(env, 'p1'), c2 = await contato(env, 'p2');
  assert.equal(c1.email, 'ana@loja.com'); assert.equal(c1.lead_event_id, 'ev-1');
  assert.equal(c2.telefone, '5511912345678'); assert.equal(c2.lead_event_id, 'ev-2');
  assert.ok(!chamadas.some((u) => u.includes('clickup')));
  // Sem lead igual, fica sem ligação.
  await registrarInteracao(env, { pessoaId: 'p3' }, T);
  await gravarCampo(env, 'p3', 'email', 'nova@x.com', T);
  assert.equal((await contato(env, 'p3')).lead_event_id, null);
});

test('CA-S18-15: consulta se segue o perfil pela API oficial e guarda quando conferiu', async () => {
  await registrarInteracao(env, { pessoaId: 'p1' }, T);
  assert.equal(await conferirSeguidor(env, 'p1', T), true);
  assert.match(chamadas[0], /\/p1\?fields=[^&]*is_user_follow_business/);
  let c = await contato(env, 'p1');
  assert.equal(c.segue, 1); assert.equal(c.segue_conferido_em, T);
  assert.equal(c.usuario, 'ana.loja');
  perfil = { is_user_follow_business: false };
  assert.equal(await conferirSeguidor(env, 'p1', T + 1), false);
  c = await contato(env, 'p1');
  assert.equal(c.segue, 0);
  perfil = { error: { message: 'falhou' } };
  assert.equal(await conferirSeguidor(env, 'p1', T + 2), null);
  assert.equal((await contato(env, 'p1')).segue, 0); // erro não apaga o último valor
});

test('CA-S18-16: lista do dash com busca por usuário ou etiqueta; sem chave, 401', async () => {
  await registrarInteracao(env, { pessoaId: 'p1', usuario: 'ana.loja' }, T);
  await registrarInteracao(env, { pessoaId: 'p2', usuario: 'bia.moda' }, T + 1);
  await mudarEtiquetas(env, 'p2', { colocar: ['guia-2027'] }, T);
  assert.equal((await listar(env, {})).length, 2);
  assert.deepEqual((await listar(env, { busca: 'ANA' })).map((c) => c.pessoa_id), ['p1']);
  assert.deepEqual((await listar(env, { etiqueta: 'guia-2027' })).map((c) => c.pessoa_id), ['p2']);
  const sem = await rota.onRequestGet({ request: new Request('https://x/api/ig/contatos'), env });
  assert.equal(sem.status, 401);
  const ok = await rota.onRequestGet({ request: new Request('https://x/api/ig/contatos?key=chave&busca=bia'), env });
  assert.equal(ok.status, 200);
  const j = await ok.json();
  assert.equal(j.total, 1); assert.equal(j.contatos[0].usuario, 'bia.moda');
  assert.deepEqual(j.contatos[0].etiquetas, ['guia-2027']);
});
