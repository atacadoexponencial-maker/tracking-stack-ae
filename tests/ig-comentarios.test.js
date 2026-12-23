// Caixa de comentários do Instagram (S20, spec-ig-comentarios.md).
// SQLite real com as migrations do Instagram e uma Meta simulada.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { gravarItens } from '../functions/api/_ig-webhook.js';
import { processarPendentes } from '../functions/api/_ig-motor.js';
import { criarFluxo, salvarFluxo, publicarFluxo } from '../functions/api/_ig-fluxos.js';
import * as rota from '../functions/api/ig/comentarios.js';

const mig = (n) => readFileSync(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
const MIGS = ['0020_crm_bridge.sql', '0075_ig_eventos.sql', '0076_ig_envios.sql', '0077_ig_contatos.sql', '0078_ig_fluxos.sql', '0079_ig_fluxo_pessoas.sql', '0080_ig_links.sql'];
const CONTA = '999';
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
let db, env, chamadas;
const fetchOriginal = globalThis.fetch;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  for (const m of MIGS) db.exec(mig(m));
  db.exec(mig('0081_ig_comentarios.sql'));
  env = { DB: d1(db), IG_PAGE_TOKEN: 'tok', IG_CONTA_ID: CONTA, DASH_KEY: 'k' };
  chamadas = [];
  globalThis.fetch = async (url, op = {}) => { chamadas.push({ url: String(url), corpo: op.body ? JSON.parse(op.body) : null }); return Response.json({ id: 'r' + chamadas.length, success: true }); };
});
afterEach(() => { globalThis.fetch = fetchOriginal; });

const com = (texto, { id, pessoa = 'p1', pai = null, midia = 'post1', anuncio = false } = {}) => ({ conta: CONTA, campo: 'comments', item: { field: 'comments', value: { id, ...(pai ? { parent_id: pai } : {}), from: { id: pessoa, username: pessoa === CONTA ? 'felipesantosae' : 'ana' }, text: texto, media: { id: anuncio ? 'ad-midia' : midia, media_product_type: 'FEED', ...(anuncio ? { ad_id: 'ad1', original_media_id: midia } : {}) } } } });
const chegar = async (itens, t = T) => { await gravarItens(env, itens, t); return processarPendentes(env, t); };
const get = async (q = '') => (await (await rota.onRequestGet({ request: new Request(`https://x/api/ig/comentarios?key=k${q}`), env })).json()).comentarios;
const post = (b, k = 'k') => rota.onRequestPost({ request: new Request(`https://x/api/ig/comentarios?key=${k}`, { method: 'POST', body: JSON.stringify(b) }), env });

test('CA-S20-01: comentário novo aparece na lista com o post e a hora; os da própria conta não', async () => {
  await chegar([com('Que conteúdo bom', { id: 'c1', anuncio: true })]);
  const l = await get();
  assert.equal(l.length, 1);
  assert.equal(l[0].post, 'post1');
  assert.equal(l[0].anuncio, true);
  assert.equal(l[0].recebido_em, T);
  assert.equal(l[0].respondido_em, null);
});

test('CA-S20-02: resposta do ManyChat ou da equipe (a própria conta) marca o comentário como respondido', async () => {
  await chegar([com('Catálogo', { id: 'c1' })]);
  await chegar([com('Olha seu DM!', { id: 'r1', pessoa: CONTA, pai: 'c1' })], T + 5);
  const [c] = await get();
  assert.equal(c.respondido_em, T + 5);
  assert.deepEqual(c.respostas.map((r) => r.texto), ['Olha seu DM!']);
  assert.equal((await get('&situacao=sem_resposta')).length, 0);
});

test('CA-S20-03: resposta pública pela lista sai pela Meta e marca respondido', async () => {
  await chegar([com('Tem para revenda?', { id: 'c1' })]);
  const r = await post({ acao: 'responder', id: 'c1', texto: 'Tem sim! Te chamei no direct' });
  assert.equal(r.status, 200);
  assert.match(chamadas.at(-1).url, /\/c1\/replies$/);
  assert.equal(chamadas.at(-1).corpo.message, 'Tem sim! Te chamei no direct');
  assert.ok((await get())[0].respondido_em);
  assert.equal((await post({ acao: 'responder', id: 'c1', texto: '  ' })).status, 400);
});

test('CA-S20-04: direct sai uma vez só; depois de 7 dias não pode', async () => {
  await chegar([com('quero saber mais', { id: 'c1' })]);
  assert.equal((await get())[0].pode_direct, true);
  assert.equal((await post({ acao: 'direct', id: 'c1', texto: 'Oi! Posso te ajudar?' })).status, 200);
  assert.deepEqual(chamadas.at(-1).corpo.recipient, { comment_id: 'c1' });
  const c = (await get())[0];
  assert.equal(c.direct_enviado, true); assert.equal(c.pode_direct, false);
  assert.equal((await post({ acao: 'direct', id: 'c1', texto: 'De novo' })).status, 409);
  await chegar([com('antigo', { id: 'c2', pessoa: 'p2' })], T - 8 * 86400);
  assert.equal((await get()).find((x) => x.id === 'c2').pode_direct, false);
});

test('CA-S20-05: resposta entre seguidores com palavra de gatilho não dispara funil', async () => {
  const f = await criarFluxo(env, { nome: 'Rev' }, T);
  await salvarFluxo(env, { id: f.id, grafo: { nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'comentario', midia: 'qualquer', palavras: ['revendedor'] } }, { id: 'd', tipo: 'direct', dados: { texto: 'Oi' } }], arestas: [{ de: 'g', saida: 'proximo', para: 'd' }] }, versao: f.versao }, T);
  await publicarFluxo(env, { id: f.id }, T);
  assert.deepEqual(await chegar([com('@outra o revendedor tem que ver isso', { id: 'c9', pessoa: 'p3', pai: 'c0' })]), ['ignorado']);
  assert.equal(chamadas.length, 0);
  assert.deepEqual(await chegar([com('sou revendedor', { id: 'c10', pessoa: 'p4' })]), ['entrou']);
  const l = await get('&situacao=funil');
  assert.deepEqual(l.map((c) => [c.id, c.funil.nome]), [['c10', 'Rev']]);
  assert.ok(l[0].respondido_em); // a resposta privada do funil conta como resposta
});

test('CA-S20-06: ocultar chama a Meta e marca oculto; mostrar de novo desfaz', async () => {
  await chegar([com('spam spam', { id: 'c1' })]);
  assert.equal((await post({ acao: 'ocultar', id: 'c1', ocultar: true })).status, 200);
  assert.match(chamadas.at(-1).url, /\/c1\?hide=true$/);
  assert.equal((await get('&situacao=oculto')).length, 1);
  await post({ acao: 'ocultar', id: 'c1', ocultar: false });
  assert.match(chamadas.at(-1).url, /hide=false$/);
  assert.equal((await get('&situacao=oculto')).length, 0);
});

test('CA-S20-07: sem a chave do dash, nada é listado nem enviado', async () => {
  await chegar([com('oi', { id: 'c1' })]);
  assert.equal((await rota.onRequestGet({ request: new Request('https://x/api/ig/comentarios'), env })).status, 401);
  assert.equal((await post({ acao: 'responder', id: 'c1', texto: 'x' }, 'errada')).status, 401);
  assert.equal(chamadas.length, 0);
});

test('S20: a migration preenche com os comentários antigos e marca os já respondidos', () => {
  const d = new DatabaseSync(':memory:');
  d.exec(mig('0075_ig_eventos.sql'));
  const ins = d.prepare('INSERT INTO ig_eventos (chave, conta, campo, corpo, recebido_em) VALUES (?, ?, ?, ?, ?)');
  ins.run('a', CONTA, 'comments', JSON.stringify(com('Atacado', { id: 'c1' }).item), 10);
  ins.run('b', CONTA, 'comments', JSON.stringify(com('Confere seu direct', { id: 'r1', pessoa: CONTA, pai: 'c1' }).item), 12);
  ins.run('c', CONTA, 'comments', JSON.stringify(com('lindo', { id: 'c2', anuncio: true }).item), 20);
  d.exec(mig('0081_ig_comentarios.sql'));
  const rs = d.prepare('SELECT id, proprio, respondido_em, anuncio, midia_original FROM ig_comentarios ORDER BY id').all().map((r) => ({ ...r }));
  assert.deepEqual(rs, [
    { id: 'c1', proprio: 0, respondido_em: 12, anuncio: 0, midia_original: null },
    { id: 'c2', proprio: 0, respondido_em: null, anuncio: 1, midia_original: 'post1' },
    { id: 'r1', proprio: 1, respondido_em: null, anuncio: 0, midia_original: null },
  ]);
});

test('S21: responder com fluxo manda o fluxo ativo como resposta ao comentário, uma vez só', async () => {
  const f = await criarFluxo(env, { nome: 'Guia' }, T);
  await salvarFluxo(env, { id: f.id, grafo: { nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'comentario', midia: 'qualquer', palavras: ['nunca'] } }, { id: 'pub', tipo: 'resposta_publica', dados: { variacoes: ['Te mandei no direct!'] } }, { id: 'd', tipo: 'direct', dados: { texto: 'Aqui está o guia' } }], arestas: [{ de: 'g', saida: 'proximo', para: 'pub' }, { de: 'pub', saida: 'proximo', para: 'd' }] }, versao: f.versao }, T);
  const rascunho = await criarFluxo(env, { nome: 'R' }, T);
  await chegar([com('adorei', { id: 'c1' })]);
  assert.equal((await post({ acao: 'fluxo', id: 'c1', fluxo_id: f.id })).status, 409); // ainda é rascunho
  await publicarFluxo(env, { id: f.id }, T);
  assert.equal((await post({ acao: 'fluxo', id: 'c1', fluxo_id: rascunho.id })).status, 409);
  const r = await post({ acao: 'fluxo', id: 'c1', fluxo_id: f.id });
  assert.equal(r.status, 200);
  assert.match(chamadas.find((x) => /\/c1\/replies$/.test(x.url)).corpo.message, /Te mandei/);
  assert.deepEqual(chamadas.find((x) => x.corpo?.recipient?.comment_id).corpo.recipient, { comment_id: 'c1' });
  const [c] = await get();
  assert.equal(c.funil.nome, 'Guia'); assert.ok(c.respondido_em); assert.equal(c.pode_direct, false);
  assert.equal((await post({ acao: 'fluxo', id: 'c1', fluxo_id: f.id })).status, 409);
});
