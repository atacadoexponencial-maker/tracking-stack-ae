// Motor dos fluxos do Instagram (S18-05). SQLite real com as migrations do
// Instagram (0020, 0075–0079) e uma Meta simulada (fetch trocado). Os corpos
// de messaging seguem o formato real gravado em 22/12/2026; o de comentário,
// a documentação oficial.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { gravarItens } from '../functions/api/_ig-webhook.js';
import { processarPendentes, rodar, interpretar } from '../functions/api/_ig-motor.js';
import { criarFluxo, salvarFluxo, publicarFluxo } from '../functions/api/_ig-fluxos.js';
import { contato } from '../functions/api/_ig-contatos.js';

const mig = (n) => readFileSync(new URL(`../migrations/${n}`, import.meta.url), 'utf8');
const MIGS = ['0020_crm_bridge.sql', '0075_ig_eventos.sql', '0076_ig_envios.sql', '0077_ig_contatos.sql', '0078_ig_fluxos.sql', '0079_ig_fluxo_pessoas.sql', '0080_ig_links.sql', '0081_ig_comentarios.sql'];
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

let db, env, enviados, segue;
const fetchOriginal = globalThis.fetch;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  for (const m of MIGS) db.exec(mig(m));
  env = { DB: d1(db), IG_PAGE_TOKEN: 'tok', IG_CONTA_ID: CONTA };
  enviados = []; segue = true;
  globalThis.fetch = async (url, op = {}) => {
    const u = String(url);
    if (op.method === 'POST') { enviados.push({ url: u, corpo: JSON.parse(op.body) }); return Response.json({ message_id: 'm' + enviados.length, id: 'r' + enviados.length }); }
    return Response.json({ username: 'ana', is_user_follow_business: segue });
  };
});
afterEach(() => { globalThis.fetch = fetchOriginal; });

const comentario = (texto, { id = 'c1', pessoa = 'p1', midia = 'post1' } = {}) => ({ conta: CONTA, campo: 'comments', item: { field: 'comments', value: { id, from: { id: pessoa, username: 'ana' }, text: texto, media: { id: midia, media_product_type: 'REELS' } } } });
const dm = (texto, { pessoa = 'p1', ms = T * 1000, mid = 'x' + Math.random() } = {}) => ({ conta: CONTA, campo: 'messaging', item: { sender: { id: pessoa }, recipient: { id: CONTA }, timestamp: ms, message: { mid, text: texto } } });
const botao = (payload, { pessoa = 'p1', ms = T * 1000 } = {}) => ({ conta: CONTA, campo: 'messaging', item: { sender: { id: pessoa }, recipient: { id: CONTA }, timestamp: ms, postback: { mid: 'b' + Math.random(), title: 'ok', payload } } });
const eco = () => ({ conta: CONTA, campo: 'messaging', item: { sender: { id: CONTA }, recipient: { id: 'p1' }, timestamp: T * 1000, message: { mid: 'e1', text: 'oi', is_echo: true } } });

async function chegar(...itens) { await gravarItens(env, itens, T); return processarPendentes(env, T); }
async function publicar(grafo, nome = 'F') {
  const f = await criarFluxo(env, { nome }, T);
  await salvarFluxo(env, { id: f.id, grafo, versao: f.versao }, T);
  return publicarFluxo(env, { id: f.id }, T);
}

const FLUXO_GUIA = {
  nos: [
    { id: 'g', tipo: 'gatilho', dados: { gatilho: 'comentario', midia: 'qualquer', palavras: ['guia'] } },
    { id: 'pub', tipo: 'resposta_publica', dados: { variacoes: ['Te mandei no direct!'] } },
    { id: 'd1', tipo: 'direct', dados: { texto: 'Oi! Toca no botão', botoes: [{ titulo: 'Quero' }] } },
    { id: 's', tipo: 'segue', dados: {} },
    { id: 'd2', tipo: 'direct', dados: { texto: 'Aqui está', botoes: [{ titulo: 'Baixar', url: 'https://atacadoexponencial.com/guia' }] } },
    { id: 'd3', tipo: 'direct', dados: { texto: 'Me segue primeiro' } },
  ],
  arestas: [
    { de: 'g', saida: 'proximo', para: 'pub' }, { de: 'pub', saida: 'proximo', para: 'd1' }, { de: 'd1', saida: 'botao:0', para: 's' },
    { de: 's', saida: 'sim', para: 'd2' }, { de: 's', saida: 'nao', para: 'd3' },
  ],
};

test('CA-S18-22: "Quero o GUIA!" num post com fluxo da palavra guia entra; sem palavra, nada', async () => {
  const f = await publicar(FLUXO_GUIA);
  assert.deepEqual(await chegar(comentario('Quero o GUIA!')), ['entrou']);
  assert.ok(db.prepare('SELECT * FROM ig_fluxo_pessoas WHERE fluxo_id = ?').get(f.id));
  assert.deepEqual(await chegar(comentario('que lindo', { id: 'c2', pessoa: 'p2' })), ['sem_fluxo']);
  assert.deepEqual(await chegar(comentario('guiado', { id: 'c3', pessoa: 'p3' })), ['sem_fluxo']); // palavra inteira
});

test('CA-S18-23: comentário → resposta pública → resposta privada com botão, e fica esperando o clique', async () => {
  await publicar(FLUXO_GUIA);
  await chegar(comentario('guia'));
  assert.equal(enviados.length, 2);
  assert.match(enviados[0].url, /\/c1\/replies$/);
  assert.deepEqual(enviados[1].corpo.recipient, { comment_id: 'c1' }); // sem janela aberta: resposta privada
  const payload = enviados[1].corpo.message.attachment.payload.buttons[0].payload;
  assert.match(payload, /^ig:\d+:d1:0$/);
  const p = db.prepare('SELECT * FROM ig_fluxo_pessoas').get();
  assert.equal(p.esperando, 'botao'); assert.equal(p.no_atual, 'd1');
});

test('CA-S18-24: o clique retoma pela saída certa, e "segue o perfil?" decide sim ou não', async () => {
  await publicar(FLUXO_GUIA);
  await chegar(comentario('guia'));
  const payload = enviados[1].corpo.message.attachment.payload.buttons[0].payload;
  assert.deepEqual(await chegar(botao(payload)), ['botao']);
  assert.equal(enviados.length, 3);
  assert.deepEqual(enviados[2].corpo.recipient, { id: 'p1' }); // o clique abriu a janela: agora é direct
  assert.equal(enviados[2].corpo.message.attachment.payload.text, 'Aqui está');
  segue = false;
  await chegar(comentario('guia', { id: 'c9', pessoa: 'p2' }));
  const pl2 = enviados.at(-1).corpo.message.attachment.payload.buttons[0].payload;
  await chegar(botao(pl2, { pessoa: 'p2' }));
  assert.equal(enviados.at(-1).corpo.message.text, 'Me segue primeiro');
});

test('CA-S18-25: pedir e-mail grava o válido; inválido pede de novo uma vez', async () => {
  await publicar({
    nos: [
      { id: 'g', tipo: 'gatilho', dados: { gatilho: 'dm_palavra', palavras: ['planner'] } },
      { id: 'pe', tipo: 'pedir_dado', dados: { campo: 'email', pergunta: 'Qual seu e-mail?' } },
      { id: 'ok', tipo: 'direct', dados: { texto: 'Anotado!' } },
    ],
    arestas: [{ de: 'g', saida: 'proximo', para: 'pe' }, { de: 'pe', saida: 'recebido', para: 'ok' }],
  });
  await chegar(dm('quero o planner'));
  assert.equal(enviados.at(-1).corpo.message.text, 'Qual seu e-mail?');
  assert.deepEqual(await chegar(dm('nao sei')), ['dado']);
  assert.match(enviados.at(-1).corpo.message.text, /de novo/);
  await chegar(dm('Ana@Loja.com'));
  assert.equal(enviados.at(-1).corpo.message.text, 'Anotado!');
  assert.equal((await contato(env, 'p1')).email, 'ana@loja.com');
  // Segunda vez inválido: desiste sem insistir.
  await chegar(dm('planner', { pessoa: 'p2' }));
  await chegar(dm('x', { pessoa: 'p2' }));
  const n = enviados.length;
  await chegar(dm('y', { pessoa: 'p2' }));
  assert.equal(enviados.length, n);
});

test('CA-S18-26: espera de 1 hora segue só depois da hora, na rodada do cron', async () => {
  await publicar({
    nos: [
      { id: 'g', tipo: 'gatilho', dados: { gatilho: 'story_resposta' } },
      { id: 'a', tipo: 'direct', dados: { texto: 'Valeu!' } },
      { id: 'e', tipo: 'esperar', dados: { minutos: 60 } },
      { id: 'b', tipo: 'direct', dados: { texto: 'Passou 1 hora' } },
    ],
    arestas: [{ de: 'g', saida: 'proximo', para: 'a' }, { de: 'a', saida: 'proximo', para: 'e' }, { de: 'e', saida: 'proximo', para: 'b' }],
  });
  const story = { conta: CONTA, campo: 'messaging', item: { sender: { id: 'p1' }, recipient: { id: CONTA }, timestamp: T * 1000, message: { mid: 's1', text: '🔥', reply_to: { story: { id: 'st', url: 'u' } } } } };
  await chegar(story);
  assert.equal(enviados.length, 1);
  await rodar(env, T + 59 * 60);
  assert.equal(enviados.length, 1);
  await rodar(env, T + 60 * 60);
  assert.equal(enviados.at(-1).corpo.message.text, 'Passou 1 hora');
});

test('CA-S18-27: contato passado para a equipe não recebe automação', async () => {
  await publicar({
    nos: [
      { id: 'g', tipo: 'gatilho', dados: { gatilho: 'dm_palavra', palavras: ['ajuda'] } },
      { id: 'eq', tipo: 'equipe', dados: {} },
    ],
    arestas: [{ de: 'g', saida: 'proximo', para: 'eq' }],
  }, 'Equipe');
  await publicar({ nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'dm_palavra', palavras: ['guia'] } }, { id: 'd', tipo: 'direct', dados: { texto: 'Oi' } }], arestas: [{ de: 'g', saida: 'proximo', para: 'd' }] }, 'Guia');
  await chegar(dm('preciso de ajuda'));
  assert.equal((await contato(env, 'p1')).pausado, 1);
  assert.deepEqual(await chegar(dm('guia')), ['pausado']);
  assert.equal(enviados.length, 0);
});

test('CA-S18-28: evento reentregue não manda nada em dobro; eco e comentário da própria conta são ignorados', async () => {
  await publicar(FLUXO_GUIA);
  const c = comentario('guia');
  await chegar(c);
  const n = enviados.length;
  await chegar(c); // mesma entrega de novo
  assert.equal(enviados.length, n);
  assert.deepEqual(await chegar(eco()), ['ignorado']);
  const proprio = comentario('guia', { id: 'c7', pessoa: CONTA });
  assert.deepEqual(await chegar(proprio), ['ignorado']);
  assert.equal(enviados.length, n);
  // Duas rodadas ao mesmo tempo não pegam o mesmo evento.
  await gravarItens(env, [comentario('guia', { id: 'c8', pessoa: 'p5' })], T);
  const [a, b] = await Promise.all([processarPendentes(env, T), processarPendentes(env, T)]);
  assert.equal([...a, ...b].filter((x) => x === 'entrou').length, 1);
});

test('S18-05: interpretar reconhece os tipos do formato real', () => {
  const l = (campo, item) => ({ conta: CONTA, campo, corpo: JSON.stringify(item), recebido_em: T });
  assert.equal(interpretar(l('messaging', { sender: { id: 'p' }, recipient: { id: CONTA }, timestamp: 1, message: { mid: 'm', text: 'x', reply_to: { story: { id: 's', url: 'u' } } } })).tipo, 'story_resposta');
  assert.equal(interpretar(l('messaging', { sender: { id: 'p' }, recipient: { id: CONTA }, timestamp: 1, message: { mid: 'm', attachments: [{ type: 'story_mention', payload: { url: 'u' } }] } })).tipo, 'story_mencao');
  assert.equal(interpretar(l('messaging', { sender: { id: 'p' }, recipient: { id: CONTA }, timestamp: 1, message: { mid: 'm', text: 'Sim', quick_reply: { payload: 'ig:1:a:0' } } })).tipo, 'botao');
  assert.equal(interpretar(l('mentions', {})).tipo, 'ignorar');
});

test('S18-05: comentário em anúncio casa com o post original (original_media_id)', async () => {
  const g = JSON.parse(JSON.stringify(FLUXO_GUIA));
  g.nos[0].dados.midia = 'post-original';
  await publicar(g);
  const c = comentario('guia', { id: 'ca', midia: 'midia-do-anuncio' });
  c.item.value.media.original_media_id = 'post-original';
  c.item.value.media.ad_id = 'ad1';
  assert.deepEqual(await chegar(c), ['entrou']);
  assert.deepEqual(await chegar(comentario('guia', { id: 'cb', pessoa: 'p2', midia: 'outro-post' })), ['sem_fluxo']);
});

test('S18-05: resposta a story com palavra-chave; pontuação na palavra não atrapalha', async () => {
  await publicar({ nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'story_resposta', palavras: ['sell-out', "'atacado'"] } }, { id: 'd', tipo: 'direct', dados: { texto: 'Oi' } }], arestas: [{ de: 'g', saida: 'proximo', para: 'd' }] });
  const story = (texto, pessoa) => ({ conta: CONTA, campo: 'messaging', item: { sender: { id: pessoa }, recipient: { id: CONTA }, timestamp: T * 1000, message: { mid: 'm' + pessoa, text: texto, reply_to: { story: { id: 'st', url: 'u' } } } } });
  assert.deepEqual(await chegar(story('quero o SELL OUT', 'a')), ['entrou']);
  assert.deepEqual(await chegar(story('"Atacado"!', 'b')), ['entrou']);
  assert.deepEqual(await chegar(story('🔥', 'c')), ['sem_fluxo']);
  await publicar({ nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'comentario', palavras: ['#workshop'] } }, { id: 'd', tipo: 'direct', dados: { texto: 'Oi' } }], arestas: [{ de: 'g', saida: 'proximo', para: 'd' }] }, 'W');
  assert.deepEqual(await chegar(comentario('quero o workshop', { id: 'cw', pessoa: 'w' })), ['entrou']);
});
