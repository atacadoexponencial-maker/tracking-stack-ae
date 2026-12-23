// Envio pelo Instagram (S18-02): resposta privada, direct com botões e
// respostas rápidas, resposta pública, e as regras da Meta conferidas antes
// de chamar a API. Roda contra SQLite real (migration 0076) e uma Meta
// simulada (fetch trocado).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { respostaPrivada, mandarDirect, respostaPublica, montarMensagem, LIMITES } from '../functions/api/_ig-envio.js';
import { CATALOGO } from '../functions/api/_credenciais.js';

const MIGRATION = readFileSync(new URL('../migrations/0076_ig_envios.sql', import.meta.url), 'utf8');
const AGORA = 1798000000;
const HORA = 3600, DIA = 86400;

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

let db, env, chamadas, respostaMeta;
const fetchOriginal = globalThis.fetch;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(MIGRATION);
  env = { DB: d1(db), IG_PAGE_TOKEN: 'tok-pagina', IG_CONTA_ID: '999' };
  chamadas = [];
  respostaMeta = () => ({ status: 200, corpo: { recipient_id: 'p1', message_id: 'mid-1', id: 'r-1' } });
  globalThis.fetch = async (url, op = {}) => {
    chamadas.push({ url: String(url), metodo: op.method, headers: op.headers || {}, corpo: op.body ? JSON.parse(op.body) : null });
    const r = respostaMeta();
    return new Response(JSON.stringify(r.corpo), { status: r.status });
  };
});
afterEach(() => { globalThis.fetch = fetchOriginal; });
const envios = () => db.prepare('SELECT * FROM ig_envios ORDER BY id').all();

test('CA-S18-06: resposta privada dentro de 7 dias chama a API com o id do comentário', async () => {
  const r = await respostaPrivada(env, { comentarioId: 'c1', comentadoEm: AGORA - 6 * DIA, mensagem: { texto: 'Oi!' } }, AGORA);
  assert.equal(r.status, 'enviado');
  assert.equal(chamadas.length, 1);
  assert.match(chamadas[0].url, /\/999\/messages$/);
  assert.equal(chamadas[0].headers.Authorization, 'Bearer tok-pagina');
  assert.deepEqual(chamadas[0].corpo, { recipient: { comment_id: 'c1' }, message: { text: 'Oi!' } });
  const [e] = envios();
  assert.equal(e.tipo, 'privada'); assert.equal(e.alvo, 'c1'); assert.equal(e.status, 'enviado'); assert.equal(e.mensagem_id, 'mid-1');
});

test('CA-S18-06: com 7 dias ou mais, ou já respondido, recusa sem chamar a Meta', async () => {
  const velho = await respostaPrivada(env, { comentarioId: 'c1', comentadoEm: AGORA - 7 * DIA, mensagem: { texto: 'Oi' } }, AGORA);
  assert.equal(velho.status, 'recusado'); assert.match(velho.motivo, /7 dias/);
  await respostaPrivada(env, { comentarioId: 'c2', comentadoEm: AGORA - HORA, mensagem: { texto: 'Oi' } }, AGORA);
  const dupla = await respostaPrivada(env, { comentarioId: 'c2', comentadoEm: AGORA - HORA, mensagem: { texto: 'Oi de novo' } }, AGORA);
  assert.equal(dupla.status, 'recusado'); assert.match(dupla.motivo, /já respondido/);
  assert.equal(chamadas.length, 1);
});

test('CA-S18-07: direct fora da janela de 24 horas é recusado sem chamar a Meta', async () => {
  const fora = await mandarDirect(env, { pessoaId: 'p1', ultimaMensagemEm: AGORA - 24 * HORA - 1, mensagem: { texto: 'Oi' } }, AGORA);
  assert.equal(fora.status, 'recusado'); assert.match(fora.motivo, /fora da janela/);
  const semData = await mandarDirect(env, { pessoaId: 'p1', mensagem: { texto: 'Oi' } }, AGORA);
  assert.equal(semData.status, 'recusado');
  assert.equal(chamadas.length, 0);
  const dentro = await mandarDirect(env, { pessoaId: 'p1', ultimaMensagemEm: AGORA - HORA, mensagem: { texto: 'Oi' } }, AGORA);
  assert.equal(dentro.status, 'enviado');
  assert.deepEqual(chamadas[0].corpo.recipient, { id: 'p1' });
});

test('CA-S18-08: texto acima de 1.000 bytes ou botões demais são recusados', async () => {
  assert.equal(LIMITES.bytes, 1000);
  const longo = await mandarDirect(env, { pessoaId: 'p1', ultimaMensagemEm: AGORA, mensagem: { texto: 'é'.repeat(501) } }, AGORA);
  assert.equal(longo.status, 'recusado'); assert.match(longo.motivo, /1\.000 bytes/);
  const botoes = Array.from({ length: 4 }, (_, i) => ({ titulo: 'B' + i, url: 'https://atacadoexponencial.com' }));
  const muitos = await mandarDirect(env, { pessoaId: 'p1', ultimaMensagemEm: AGORA, mensagem: { texto: 'Oi', botoes } }, AGORA);
  assert.equal(muitos.status, 'recusado'); assert.match(muitos.motivo, /botões/);
  assert.equal(chamadas.length, 0);
  assert.equal(envios().length, 2);
});

test('CA-S18-08: dentro do limite monta botões de link e de resposta, e respostas rápidas', () => {
  const m = montarMensagem({ texto: 'Escolha', botoes: [{ titulo: 'Baixar', url: 'https://atacadoexponencial.com/guia' }, { titulo: 'Já sigo', resposta: 'segui' }] });
  assert.deepEqual(m, { attachment: { type: 'template', payload: { template_type: 'button', text: 'Escolha', buttons: [
    { type: 'web_url', url: 'https://atacadoexponencial.com/guia', title: 'Baixar' },
    { type: 'postback', title: 'Já sigo', payload: 'segui' },
  ] } } });
  const q = montarMensagem({ texto: 'Qual?', rapidas: [{ titulo: 'Sim', resposta: 's' }, { titulo: 'Não', resposta: 'n' }] });
  assert.deepEqual(q, { text: 'Qual?', quick_replies: [{ content_type: 'text', title: 'Sim', payload: 's' }, { content_type: 'text', title: 'Não', payload: 'n' }] });
  assert.throws(() => montarMensagem({ texto: 'x', rapidas: Array.from({ length: 14 }, () => ({ titulo: 'a', resposta: 'a' })) }), /respostas rápidas/);
  assert.throws(() => montarMensagem({ texto: 'x', rapidas: [{ titulo: 'a'.repeat(21), resposta: 'a' }] }), /20 caracteres/);
  assert.throws(() => montarMensagem({ texto: '' }), /sem texto/);
});

test('CA-S18-09: resposta pública sorteia uma variação e registra qual saiu', async () => {
  const variacoes = ['Te mandei no direct!', 'Olha seu direct', 'Enviado!'];
  const r = await respostaPublica(env, { comentarioId: 'c9', variacoes, sortear: () => 0.5 }, AGORA);
  assert.equal(r.status, 'enviado');
  assert.match(chamadas[0].url, /\/c9\/replies$/);
  assert.deepEqual(chamadas[0].corpo, { message: 'Olha seu direct' });
  const [e] = envios();
  assert.equal(e.tipo, 'publica'); assert.equal(e.texto, 'Olha seu direct');
  const vazio = await respostaPublica(env, { comentarioId: 'c10', variacoes: [] }, AGORA);
  assert.equal(vazio.status, 'recusado');
});

test('CA-S18-10: com 750 respostas a comentários na última hora, a próxima vai para a fila', async () => {
  const ins = db.prepare("INSERT INTO ig_envios (tipo, alvo, status, criado_em) VALUES ('privada', ?, 'enviado', ?)");
  for (let i = 0; i < LIMITES.porHora; i++) ins.run('v' + i, AGORA - 10);
  const r = await respostaPrivada(env, { comentarioId: 'novo', comentadoEm: AGORA - HORA, mensagem: { texto: 'Oi' } }, AGORA);
  assert.equal(r.status, 'fila');
  assert.equal(chamadas.length, 0);
  const fila = db.prepare("SELECT * FROM ig_envios WHERE status = 'fila'").get();
  assert.equal(fila.alvo, 'novo');
  assert.ok(JSON.parse(fila.pedido).mensagem.texto === 'Oi');
  // Fora da hora, as antigas não contam.
  db.exec(`UPDATE ig_envios SET criado_em = ${AGORA - 2 * HORA} WHERE status = 'enviado'`);
  const depois = await respostaPrivada(env, { comentarioId: 'outro', comentadoEm: AGORA - HORA, mensagem: { texto: 'Oi' } }, AGORA);
  assert.equal(depois.status, 'enviado');
});

test('CA-S18-11: erro da Meta fica registrado com a mensagem, sem token', async () => {
  respostaMeta = () => ({ status: 400, corpo: { error: { message: 'Invalid OAuth access token tok-pagina', code: 190 } } });
  const r = await mandarDirect(env, { pessoaId: 'p1', ultimaMensagemEm: AGORA, mensagem: { texto: 'Oi' } }, AGORA);
  assert.equal(r.status, 'erro');
  const [e] = envios();
  assert.equal(e.status, 'erro');
  assert.match(e.motivo, /Invalid OAuth/);
  assert.ok(!e.motivo.includes('tok-pagina'));
  assert.ok(!JSON.stringify(e).includes('tok-pagina'));
});

test('S18-02: sem token ou sem conta configurados, recusa sem chamar a Meta', async () => {
  delete env.IG_PAGE_TOKEN;
  const r = await mandarDirect(env, { pessoaId: 'p1', ultimaMensagemEm: AGORA, mensagem: { texto: 'Oi' } }, AGORA);
  assert.equal(r.status, 'recusado');
  assert.equal(chamadas.length, 0);
  for (const nome of ['IG_PAGE_TOKEN', 'IG_CONTA_ID']) assert.equal(CATALOGO.find((c) => c.nome === nome)?.obrigatoria, false, nome);
});
