// Fluxos do Instagram (S18-04): rascunho com versão, pendências, publicar,
// gatilho disputado e catálogo aberto. SQLite real (migration 0078).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { TIPOS, pendencias, conferirForma, criarFluxo, salvarFluxo, publicarFluxo, pausarFluxo, fluxosAtivos, normalizar } from '../functions/api/_ig-fluxos.js';
import * as rota from '../functions/api/ig/fluxos.js';

const M = readFileSync(new URL('../migrations/0078_ig_fluxos.sql', import.meta.url), 'utf8');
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
beforeEach(() => { db = new DatabaseSync(':memory:'); db.exec(M); env = { DB: d1(db), DASH_KEY: 'k' }; });

// Fluxo do protótipo: comentou GUIA → resposta pública + direct com botão → segue? → sim/não.
const completo = (palavras = ['GUIA']) => ({
  nos: [
    { id: 'g', tipo: 'gatilho', dados: { gatilho: 'comentario', midia: 'qualquer', palavras } },
    { id: 'pub', tipo: 'resposta_publica', dados: { variacoes: ['Te mandei no direct!'] } },
    { id: 'd1', tipo: 'direct', dados: { texto: 'Oi! Me segue antes 😉', botoes: [{ titulo: 'Já estou seguindo' }] } },
    { id: 's', tipo: 'segue', dados: {} },
    { id: 'd2', tipo: 'direct', dados: { texto: 'Aqui está o guia', botoes: [{ titulo: 'Baixar', url: 'https://atacadoexponencial.com/guia' }] } },
    { id: 'd3', tipo: 'direct', dados: { texto: 'Segue lá e toca de novo', botoes: [{ titulo: 'Pronto, segui' }] } },
  ],
  arestas: [
    { de: 'g', saida: 'proximo', para: 'pub' }, { de: 'pub', saida: 'proximo', para: 'd1' },
    { de: 'd1', saida: 'botao:0', para: 's' }, { de: 's', saida: 'sim', para: 'd2' }, { de: 's', saida: 'nao', para: 'd3' },
    { de: 'd3', saida: 'botao:0', para: 's' },
  ],
});

test('CA-S18-17: duas abas salvando com versão velha, a segunda é recusada', async () => {
  const f = await criarFluxo(env, { nome: 'Guia' });
  const a = await salvarFluxo(env, { id: f.id, nome: 'Guia', grafo: completo(), versao: f.versao });
  assert.equal(a.versao, f.versao + 1);
  await assert.rejects(salvarFluxo(env, { id: f.id, nome: 'Guia', grafo: completo(), versao: f.versao }), (e) => e.status === 409);
});

test('CA-S18-18: pendências apontam direct sem texto, gatilho sem palavra e decisão com saída solta', () => {
  const g = completo([]);
  g.nos.find((n) => n.id === 'd2').dados.texto = '';
  g.arestas = g.arestas.filter((a) => !(a.de === 's' && a.saida === 'nao'));
  const p = pendencias(conferirForma(g));
  const de = (no) => p.filter((x) => x.no === no).map((x) => x.problema);
  assert.ok(de('g').includes('Gatilho sem palavra-chave'));
  assert.ok(de('d2').includes('Mensagem sem texto'));
  assert.ok(de('s').some((x) => /solta/.test(x)));
  assert.ok(de('d3').length === 0);
  assert.deepEqual(pendencias(conferirForma(completo())), []);
});

test('CA-S18-18: botão de resposta sem próximo passo e link sem https também são pendência', () => {
  const g = completo();
  g.arestas = g.arestas.filter((a) => a.de !== 'd3');
  g.nos.find((n) => n.id === 'd2').dados.botoes[0].url = 'http://x.com';
  const p = pendencias(conferirForma(g));
  assert.ok(p.some((x) => x.no === 'd3' && /Botão sem próximo/.test(x.problema)));
  assert.ok(p.some((x) => x.no === 'd2' && /https/.test(x.problema)));
});

test('CA-S18-19: publica sem pendências; com pendências, recusa', async () => {
  const f = await criarFluxo(env, { nome: 'Guia' });
  await assert.rejects(publicarFluxo(env, { id: f.id }), (e) => e.status === 422);
  const s = await salvarFluxo(env, { id: f.id, grafo: completo(), versao: f.versao });
  const p = await publicarFluxo(env, { id: s.id });
  assert.equal(p.situacao, 'ativo');
  assert.deepEqual(p.publicado, p.rascunho);
  assert.equal((await fluxosAtivos(env)).length, 1);
  // Mudança depois de publicar fica só no rascunho até publicar de novo.
  const g2 = completo(); g2.nos[2].dados.texto = 'Novo texto';
  const m = await salvarFluxo(env, { id: f.id, grafo: g2, versao: p.versao });
  assert.equal(m.mudancas_nao_publicadas, true);
  assert.equal((await fluxosAtivos(env))[0].grafo.nos[2].dados.texto, 'Oi! Me segue antes 😉');
  const pa = await pausarFluxo(env, { id: f.id });
  assert.equal(pa.situacao, 'pausado');
  assert.equal((await fluxosAtivos(env)).length, 0);
});

test('CA-S18-20: duas palavras iguais (sem diferença de acento e maiúscula) no mesmo post, o segundo avisa', async () => {
  assert.equal(normalizar(' Guiá  '), 'guia');
  const a = await criarFluxo(env, { nome: 'A' });
  await salvarFluxo(env, { id: a.id, grafo: completo(['guia']), versao: a.versao });
  await publicarFluxo(env, { id: a.id });
  const b = await criarFluxo(env, { nome: 'B' });
  await salvarFluxo(env, { id: b.id, grafo: completo(['GUIÁ', 'outro']), versao: b.versao });
  await assert.rejects(publicarFluxo(env, { id: b.id }), (e) => e.status === 409 && /"A"/.test(e.message));
  const c = await criarFluxo(env, { nome: 'C' });
  await salvarFluxo(env, { id: c.id, grafo: completo(['planner']), versao: c.versao });
  assert.equal((await publicarFluxo(env, { id: c.id })).situacao, 'ativo');
});

test('CA-S18-21: um tipo novo no catálogo funciona sem mexer no resto', () => {
  TIPOS.teste_novo = { saidas: () => ['proximo'], problemas: (d) => (d.ok ? [] : ['Falta ok']) };
  try {
    const g = completo();
    g.nos.push({ id: 'n', tipo: 'teste_novo', dados: {} });
    g.arestas.push({ de: 'd2', saida: 'proximo', para: 'n' });
    assert.deepEqual(pendencias(conferirForma(g)).map((p) => p.problema), ['Falta ok']);
  } finally { delete TIPOS.teste_novo; }
  assert.throws(() => conferirForma({ nos: [{ id: 'x', tipo: 'inexistente' }], arestas: [] }), /desconhecido/);
});

test('S18-04: a rota exige a chave e responde as ações', async () => {
  const req = (metodo, corpo, q = 'key=k') => new Request(`https://x/api/ig/fluxos?${q}`, { method: metodo, body: corpo ? JSON.stringify(corpo) : undefined });
  assert.equal((await rota.onRequestGet({ request: req('GET', null, ''), env })).status, 401);
  const c = await (await rota.onRequestPost({ request: req('POST', { acao: 'criar', nome: 'X' }), env })).json();
  assert.equal(c.fluxo.nome, 'X');
  const l = await (await rota.onRequestGet({ request: req('GET'), env })).json();
  assert.equal(l.fluxos.length, 1);
  const p = await rota.onRequestPost({ request: req('POST', { acao: 'publicar', id: c.fluxo.id }), env });
  assert.equal(p.status, 422);
});

test('S18-04: stories com palavras diferentes convivem; sem palavra, disputa com qualquer story', async () => {
  const st = (palavras) => ({ nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'story_resposta', palavras } }, { id: 'd', tipo: 'direct', dados: { texto: 'Oi' } }], arestas: [{ de: 'g', saida: 'proximo', para: 'd' }] });
  const pub = async (nome, g) => { const f = await criarFluxo(env, { nome }); await salvarFluxo(env, { id: f.id, grafo: g, versao: f.versao }); return publicarFluxo(env, { id: f.id }); };
  await pub('Aula', st(['aula']));
  assert.equal((await pub('2027', st(['2027']))).situacao, 'ativo');
  await assert.rejects(pub('Qualquer', st([])), (e) => e.status === 409);
  await assert.rejects(pub('Aula 2', st(['AULA!'])), (e) => e.status === 409);
});
