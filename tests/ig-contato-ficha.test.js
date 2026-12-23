// Contatos do Instagram: ficha e "enviar automação" (S21, spec-ig-contatos.md).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { gravarItens } from '../functions/api/_ig-webhook.js';
import { processarPendentes } from '../functions/api/_ig-motor.js';
import { criarFluxo, salvarFluxo, publicarFluxo } from '../functions/api/_ig-fluxos.js';
import * as rota from '../functions/api/ig/contatos.js';

const mig = (n) => readFileSync(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
const MIGS = ['0020_crm_bridge.sql', '0075_ig_eventos.sql', '0076_ig_envios.sql', '0077_ig_contatos.sql', '0078_ig_fluxos.sql', '0079_ig_fluxo_pessoas.sql', '0080_ig_links.sql', '0081_ig_comentarios.sql'];
const CONTA = '999';
const T = Math.floor(Date.now() / 1000);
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
let db, env, enviados;
const fetchOriginal = globalThis.fetch;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  for (const m of MIGS) db.exec(mig(m));
  env = { DB: d1(db), IG_PAGE_TOKEN: 'tok', IG_CONTA_ID: CONTA, DASH_KEY: 'k' };
  enviados = [];
  globalThis.fetch = async (url, op = {}) => {
    if (op.method === 'POST') { enviados.push(JSON.parse(op.body)); return Response.json({ message_id: 'm' + enviados.length }); }
    return Response.json({ username: 'ana', is_user_follow_business: true });
  };
});
afterEach(() => { globalThis.fetch = fetchOriginal; });

const dm = (texto, pessoa, t) => ({ conta: CONTA, campo: 'messaging', item: { sender: { id: pessoa }, recipient: { id: CONTA }, timestamp: t * 1000, message: { mid: 'x' + Math.random(), text: texto } } });
const com = (texto, id, pessoa) => ({ conta: CONTA, campo: 'comments', item: { field: 'comments', value: { id, from: { id: pessoa, username: 'bia' }, text: texto, media: { id: 'post1' } } } });
const chegar = async (itens, t) => { await gravarItens(env, itens, t); return processarPendentes(env, t); };
const get = async (id) => rota.onRequestGet({ request: new Request(`https://x/api/ig/contatos?key=k&id=${id}`), env });
const post = (b, k = 'k') => rota.onRequestPost({ request: new Request(`https://x/api/ig/contatos?key=${k}`, { method: 'POST', body: JSON.stringify(b) }), env });
async function fluxoAtivo(nome = 'Boas-vindas') {
  const f = await criarFluxo(env, { nome });
  await salvarFluxo(env, { id: f.id, grafo: { nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'dm_palavra', palavras: ['nunca-' + nome] } }, { id: 'd', tipo: 'direct', dados: { texto: 'Oi, {nome}! Material aqui' } }], arestas: [{ de: 'g', saida: 'proximo', para: 'd' }] }, versao: f.versao });
  return publicarFluxo(env, { id: f.id });
}

test('CA-S21-01: a ficha traz contato, comentários, fluxos e se dá para enviar', async () => {
  await fluxoAtivo();
  await chegar([dm('oi', 'p1', T - 60), com('lindo', 'c1', 'p1')], T - 30);
  const d = await (await get('p1')).json();
  assert.equal(d.contato.pessoa_id, 'p1');
  assert.deepEqual(d.comentarios.map((c) => c.texto), ['lindo']);
  assert.equal(d.envio.pode, true);
  assert.equal(d.envio.como, 'direct');
  assert.deepEqual(d.fluxos_ativos.map((f) => f.nome), ['Boas-vindas']);
  assert.equal((await get('naoexiste')).status, 404);
});

test('CA-S21-02: com mensagem nas últimas 24 horas, o fluxo sai pelo direct e a pessoa entra nele', async () => {
  const f = await fluxoAtivo();
  await chegar([dm('oi', 'p1', T - 3600)], T - 3600);
  const r = await post({ acao: 'enviar_fluxo', id: 'p1', fluxo_id: f.id });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).como, 'direct');
  assert.deepEqual(enviados.at(-1).recipient, { id: 'p1' });
  assert.match(enviados.at(-1).message.text, /^Oi, @ana! Material aqui$/);
  assert.equal((await (await get('p1')).json()).fluxos[0].nome, 'Boas-vindas');
});

test('CA-S21-03: só com comentário de até 7 dias, a primeira mensagem vai como resposta ao comentário', async () => {
  const f = await fluxoAtivo();
  await chegar([com('quero', 'c1', 'p2')], T - 86400);
  const r = await post({ acao: 'enviar_fluxo', id: 'p2', fluxo_id: f.id });
  assert.equal((await r.json()).como, 'privada');
  assert.deepEqual(enviados.at(-1).recipient, { comment_id: 'c1' });
  // O comentário já foi usado: sem outra forma de falar com a pessoa, agora não dá.
  const d = await (await get('p2')).json();
  assert.equal(d.envio.pode, false);
  assert.equal((await post({ acao: 'enviar_fluxo', id: 'p2', fluxo_id: f.id })).status, 409);
});

test('CA-S21-04: fora dos prazos da Meta, ou com a conversa com a equipe, não envia e explica', async () => {
  const f = await fluxoAtivo();
  await chegar([dm('oi', 'p3', T - 25 * 3600), com('velho', 'c3', 'p3')], T - 8 * 86400);
  const d = await (await get('p3')).json();
  assert.equal(d.envio.pode, false);
  assert.match(d.envio.motivo, /24 horas/);
  const r = await post({ acao: 'enviar_fluxo', id: 'p3', fluxo_id: f.id });
  assert.equal(r.status, 409);
  assert.equal(enviados.length, 0);
  await chegar([dm('oi', 'p4', T - 60)], T - 60);
  await post({ acao: 'pausar', id: 'p4', pausado: true });
  assert.match((await (await get('p4')).json()).envio.motivo, /equipe/);
  await post({ acao: 'pausar', id: 'p4', pausado: false });
  assert.equal((await (await get('p4')).json()).envio.pode, true);
});

test('CA-S21-05: só fluxo ativo pode ser enviado', async () => {
  const f = await criarFluxo(env, { nome: 'Rascunho' });
  await chegar([dm('oi', 'p1', T - 60)], T - 60);
  const r = await post({ acao: 'enviar_fluxo', id: 'p1', fluxo_id: f.id });
  assert.equal(r.status, 409);
  assert.match((await r.json()).error, /ativo/);
});

test('CA-S21-06: colocar e tirar etiqueta pela ficha; sem a chave, nada', async () => {
  await chegar([dm('oi', 'p1', T - 60)], T - 60);
  assert.deepEqual((await (await post({ acao: 'etiquetas', id: 'p1', colocar: ['vip', ' quente '] })).json()).etiquetas, ['vip', 'quente']);
  assert.deepEqual((await (await post({ acao: 'etiquetas', id: 'p1', tirar: ['vip'] })).json()).etiquetas, ['quente']);
  assert.equal((await post({ acao: 'etiquetas', id: 'p1', colocar: ['x'] }, 'errada')).status, 401);
  assert.equal((await rota.onRequestGet({ request: new Request('https://x/api/ig/contatos?id=p1'), env })).status, 401);
});
