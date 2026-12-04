// Confirmação de presença no workshop de 09/12 (issue avulsa S15-01): o POST
// público grava a confirmação (sem repetir a pessoa), barra robô, comenta no
// card do ClickUp e não vira lead; o GET com a chave do dash devolve a lista.
// Roda contra SQLite real (migration 0074) e um ClickUp simulado (fetch trocado).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import * as rota from '../functions/api/workshop-confirmacao.js';
import { EVENTO } from '../functions/api/_workshop-confirmacao.js';

const MIGRATION = readFileSync(new URL('../migrations/0074_workshop_confirmacoes.sql', import.meta.url), 'utf8');
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
const VALIDO = { nome: 'Maria Teste', email: 'Maria@Exemplo.com', telefone: '(11) 98765-4321' };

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

let db, env, chamadas, cards, falharComentario;
const fetchOriginal = globalThis.fetch;

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(MIGRATION);
  env = { DB: d1(db), DASH_KEY: 'chave-dash', CLICKUP_API_TOKEN: 'tok', CLICKUP_LIST_ID: 'lista' };
  chamadas = [];
  cards = new Map(); // valor do campo (e-mail ou +telefone) → id do card
  falharComentario = false;
  globalThis.fetch = async (url, op = {}) => {
    const u = String(url);
    chamadas.push({ url: u, metodo: op.method || 'GET', corpo: op.body ? JSON.parse(op.body) : null });
    const resp = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
    if (u.includes('/list/lista/task?custom_fields=')) {
      const filtro = JSON.parse(decodeURIComponent(u.split('custom_fields=')[1]));
      const id = cards.get(filtro[0].value);
      return resp({ tasks: id ? [{ id }] : [] });
    }
    if (/\/task\/[^/]+\/comment$/.test(u)) {
      if (falharComentario) return resp({ err: 'x' }, 401);
      return resp({ id: 'c1' });
    }
    return resp({ erro: 'inesperado' }, 500);
  };
});

afterEach(() => { globalThis.fetch = fetchOriginal; });

async function confirmar(corpo, { ua = UA, ip = '200.100.50.25' } = {}) {
  const adiados = [];
  const request = new Request('https://atacadoexponencial.com/api/workshop-confirmacao', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'user-agent': ua, 'cf-connecting-ip': ip },
    body: JSON.stringify(corpo),
  });
  const r = await rota.onRequestPost({ request, env, waitUntil: (p) => adiados.push(p) });
  await Promise.all(adiados);
  return { status: r.status, corpo: await r.json() };
}

async function listar(chave) {
  const q = chave ? `?key=${chave}` : '';
  const request = new Request('https://atacadoexponencial.com/api/workshop-confirmacao' + q);
  const r = await rota.onRequestGet({ request, env });
  return { status: r.status, corpo: await r.json() };
}

const linhas = () => db.prepare('SELECT * FROM workshop_confirmacoes ORDER BY criado_em').all();
const comentarios = () => chamadas.filter((c) => c.metodo === 'POST' && c.url.endsWith('/comment'));

test('CA-S15-03: confirmação válida é gravada', async () => {
  const r = await confirmar(VALIDO);
  assert.equal(r.status, 200);
  assert.equal(r.corpo.ok, true);
  assert.equal(r.corpo.meet, 'https://meet.google.com/ckr-kina-vfy');
  const [l] = linhas();
  assert.equal(l.evento, EVENTO.slug);
  assert.equal(l.nome, 'Maria Teste');
  assert.equal(l.email, 'maria@exemplo.com');
  assert.equal(l.telefone, '5511987654321');
  assert.ok(l.criado_em > 1_700_000_000);
  assert.equal(EVENTO.inicio, Date.UTC(2026, 11, 9, 22, 0, 0) / 1000); // 19h de Brasília
  assert.equal(EVENTO.duracao_min, 60);
  assert.equal(EVENTO.nome, 'Workshop Atacado Exponencial');
});

test('CA-S15-04: dados inválidos são recusados', async () => {
  for (const [campo, valor, msg] of [
    ['nome', 'M', 'Informe seu nome.'],
    ['email', 'maria@', 'E-mail inválido.'],
    ['telefone', '123', 'WhatsApp inválido. Use DDD + número.'],
  ]) {
    const r = await confirmar({ ...VALIDO, [campo]: valor });
    assert.equal(r.status, 400);
    assert.equal(r.corpo.campos[campo], msg);
  }
  assert.equal(linhas().length, 0);
  assert.equal(chamadas.length, 0);
});

test('CA-S15-05: mesma pessoa não repete', async () => {
  cards.set('maria@exemplo.com', 'card9');
  await confirmar(VALIDO);
  const r = await confirmar({ ...VALIDO, nome: 'Maria Souza', email: 'maria@exemplo.com', telefone: '(21) 99876-5432' });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.ok, true);
  const ls = linhas();
  assert.equal(ls.length, 1);
  assert.equal(ls[0].nome, 'Maria Souza');
  assert.equal(ls[0].telefone, '5521998765432');
  // Dois envios ao mesmo tempo (duas abas): nenhum dá erro, uma linha só.
  const juntos = await Promise.all([confirmar({ ...VALIDO, email: 'dupla@exemplo.com' }), confirmar({ ...VALIDO, email: 'dupla@exemplo.com' })]);
  assert.deepEqual(juntos.map((j) => j.status), [200, 200]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM workshop_confirmacoes WHERE email = 'dupla@exemplo.com'").get().n, 1);
  assert.equal(comentarios().length, 1);
});

test('CA-S15-06: robô e bloqueio não gravam', async () => {
  const robo = await confirmar(VALIDO, { ua: 'curl/8.4.0 (x86_64-pc-linux-gnu)' });
  assert.equal(robo.status, 403);
  const curto = await confirmar(VALIDO, { ua: 'x' });
  assert.equal(curto.status, 403);
  const blocoBloqueado = await confirmar(VALIDO, { ip: '2605:a143:2218:7058::1' });
  assert.equal(blocoBloqueado.status, 403);
  for (const r of [robo, curto, blocoBloqueado]) assert.equal(r.corpo.error, 'Não foi possível confirmar a presença.');
  assert.equal(linhas().length, 0);
  assert.equal(chamadas.length, 0);
});

test('CA-S15-07: comentário no card do ClickUp', async () => {
  cards.set('+5511987654321', 'card7');
  await confirmar(VALIDO);
  const [c] = comentarios();
  assert.match(c.url, /\/task\/card7\/comment$/);
  assert.equal(c.corpo.comment_text, '✅ Confirmou presença no Workshop Atacado Exponencial · 09/12 às 19h');
  assert.equal(linhas()[0].crm_situacao, 'ok:card7');

  await confirmar({ ...VALIDO, email: 'semcard@exemplo.com', telefone: '(21) 99876-5432' });
  assert.equal(db.prepare("SELECT crm_situacao FROM workshop_confirmacoes WHERE email = 'semcard@exemplo.com'").get().crm_situacao, 'sem_card');

  cards.set('erro@exemplo.com', 'card8');
  falharComentario = true;
  const r = await confirmar({ ...VALIDO, email: 'erro@exemplo.com', telefone: '(31) 99876-5432' });
  assert.equal(r.corpo.ok, true);
  assert.match(db.prepare("SELECT crm_situacao FROM workshop_confirmacoes WHERE email = 'erro@exemplo.com'").get().crm_situacao, /^erro: /);
});

test('CA-S15-08: confirmação não é lead', async () => {
  cards.set('maria@exemplo.com', 'card1');
  env.META_PIXEL_ID_2 = 'p'; env.META_ACCESS_TOKEN_2 = 't'; env.GHL_API_KEY = 'g'; env.MANYCHAT_API_KEY = 'm';
  env.LEAD_WEBHOOK_URL_CRM = 'https://crm.exemplo/x'; env.LEAD_WEBHOOK_URL_WHATSAPP = 'https://wa.exemplo/x';
  await confirmar(VALIDO);
  assert.ok(chamadas.length > 0);
  for (const c of chamadas) assert.ok(c.url.startsWith('https://api.clickup.com/'), c.url);
  const tabelas = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name);
  assert.deepEqual(tabelas, ['workshop_confirmacoes']);
  const fonte = readFileSync(new URL('../functions/api/_workshop-confirmacao.js', import.meta.url), 'utf8');
  assert.doesNotMatch(fonte, /event_log|tracker|graph\.facebook|google-analytics|manychat|gohighlevel/i);
});

test('CA-S15-09: lista no dash', async () => {
  assert.equal((await listar()).status, 401);
  assert.equal((await listar('errada')).status, 401);
  await confirmar(VALIDO);
  db.prepare('UPDATE workshop_confirmacoes SET criado_em = criado_em - 100').run();
  await confirmar({ ...VALIDO, nome: 'João', email: 'joao@exemplo.com', telefone: '(21) 99876-5432' });
  const r = await listar('chave-dash');
  assert.equal(r.status, 200);
  assert.equal(r.corpo.evento.nome, 'Workshop Atacado Exponencial');
  assert.equal(r.corpo.total, 2);
  assert.deepEqual(r.corpo.linhas.map((l) => l.email), ['joao@exemplo.com', 'maria@exemplo.com']);
  assert.deepEqual(Object.keys(r.corpo.linhas[0]).sort(), ['criado_em', 'crm_situacao', 'email', 'nome', 'telefone']);
});
