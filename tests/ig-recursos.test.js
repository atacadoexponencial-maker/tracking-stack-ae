// Recursos dos funis do ManyChat (S19, spec-ig-recursos-manychat.md).
// SQLite real com as migrations do Instagram e uma Meta simulada.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { gravarItens } from '../functions/api/_ig-webhook.js';
import { processarPendentes, relogio, personalizar } from '../functions/api/_ig-motor.js';
import { criarFluxo, salvarFluxo, publicarFluxo, pendencias, conferirForma } from '../functions/api/_ig-fluxos.js';
import { montarMensagem } from '../functions/api/_ig-envio.js';
import { contato } from '../functions/api/_ig-contatos.js';
import { numerosDoFluxo } from '../functions/api/_ig-numeros.js';
import * as ir from '../functions/ir/[codigo].js';
import * as posts from '../functions/api/ig/posts.js';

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

let db, env, enviados, perfil, dormiu;
const fetchOriginal = globalThis.fetch;
const dormirOriginal = relogio.dormir;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  for (const m of MIGS) db.exec(mig(m));
  env = { DB: d1(db), IG_PAGE_TOKEN: 'tok', IG_CONTA_ID: CONTA, DASH_KEY: 'k', SITE_BASE_URL: 'https://site.test' };
  enviados = []; perfil = { username: 'ana.loja', name: 'Ana Paula Souza', is_user_follow_business: true }; dormiu = [];
  relogio.dormir = async (ms) => { dormiu.push(ms); };
  globalThis.fetch = async (url, op = {}) => {
    const u = String(url);
    if (op.method === 'POST') { enviados.push({ url: u, corpo: JSON.parse(op.body), em: dormiu.reduce((a, b) => a + b, 0) }); return Response.json({ message_id: 'm' + enviados.length, recipient_id: 'p' }); }
    if (u.includes('/media?')) return Response.json({ data: [{ id: 'post1', caption: 'Reels do guia\ncom quebra', media_type: 'VIDEO', media_product_type: 'REELS', thumbnail_url: 'https://cdn/x.jpg', permalink: 'https://instagram.com/p/1' }] });
    return Response.json(perfil);
  };
});
afterEach(() => { globalThis.fetch = fetchOriginal; relogio.dormir = dormirOriginal; });

const dm = (texto, { pessoa = 'p1', mid = 'x' + Math.random() } = {}) => ({ conta: CONTA, campo: 'messaging', item: { sender: { id: pessoa }, recipient: { id: CONTA }, timestamp: T * 1000, message: { mid, text: texto } } });
const story = (texto, mid = 'st-msg') => ({ conta: CONTA, campo: 'messaging', item: { sender: { id: 'p1' }, recipient: { id: CONTA }, timestamp: T * 1000, message: { mid, text: texto, reply_to: { story: { id: 's', url: 'u' } } } } });
const chegar = async (...itens) => { await gravarItens(env, itens, T); return processarPendentes(env, T); };
async function publicar(grafo) {
  const f = await criarFluxo(env, { nome: 'F' }, T);
  const s = await salvarFluxo(env, { id: f.id, grafo, versao: f.versao }, T);
  assert.deepEqual(s.pendencias, []);
  return publicarFluxo(env, { id: f.id }, T);
}
const clicar = async (url, ua = 'Mozilla/5.0 (iPhone) Instagram') => {
  const codigo = new URL(url).pathname.split('/').pop();
  const espera = [];
  const r = await ir.onRequestGet({ request: new Request(url, { headers: { 'user-agent': ua } }), env, params: { codigo }, waitUntil: (p) => espera.push(p) });
  await Promise.all(espera);
  return r;
};

const CONSULTORIA = {
  nos: [
    { id: 'g', tipo: 'gatilho', dados: { gatilho: 'dm_palavra', palavras: ['atacado'] } },
    { id: 'd1', tipo: 'direct', dados: { texto: 'Fala, {nome}! Aqui está', botoes: [{ titulo: 'AGENDAR', url: 'https://atacadoexponencial.com/aplicacao', etiqueta: 'clicou-consultoria' }] } },
    { id: 'e', tipo: 'esperar', dados: { segundos: 600 } },
    { id: 'c', tipo: 'clicou', dados: {} },
    { id: 'lembrete', tipo: 'direct', dados: { texto: 'E aí, deu certo o link?' } },
    { id: 'fim', tipo: 'fim', dados: {} },
    { id: 'obrigado', tipo: 'direct', dados: { texto: 'Que bom que abriu!' } },
  ],
  arestas: [
    { de: 'g', saida: 'proximo', para: 'd1' }, { de: 'd1', saida: 'proximo', para: 'e' }, { de: 'e', saida: 'proximo', para: 'c' },
    { de: 'c', saida: 'nao', para: 'lembrete' }, { de: 'c', saida: 'sim', para: 'fim' }, { de: 'd1', saida: 'link:0', para: 'obrigado' },
  ],
};
const linkEnviado = (i = 0) => enviados.find((e) => e.corpo.message?.attachment?.payload?.buttons)?.corpo.message.attachment.payload.buttons[i].url;

test('CA-S19-01: o botão de link sai pelo nosso endereço, o clique é gravado e leva ao destino', async () => {
  await publicar(CONSULTORIA);
  await chegar(dm('quero atacado'));
  const url = linkEnviado();
  assert.match(url, /^https:\/\/site\.test\/ir\/[A-Za-z0-9]{16}$/);
  assert.doesNotMatch(url, /aplicacao/); // o destino não aparece no código
  const r = await clicar(url);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), 'https://atacadoexponencial.com/aplicacao');
  assert.equal(db.prepare('SELECT cliques FROM ig_links').get().cliques, 1);
  const x = await clicar('https://site.test/ir/AAAAAAAAAAAAAAAA');
  assert.equal(x.headers.get('location'), 'https://site.test/');
  // Robô de prévia da Meta vai ao destino sem contar clique.
  await clicar(url, 'facebookexternalhit/1.1');
  assert.equal(db.prepare('SELECT cliques FROM ig_links').get().cliques, 1);
});

test('CA-S19-02: o clique coloca a etiqueta e segue o fluxo uma vez só, mesmo com dois cliques', async () => {
  await publicar(CONSULTORIA);
  await chegar(dm('atacado'));
  const url = linkEnviado();
  await clicar(url); await clicar(url);
  assert.deepEqual((await contato(env, 'p1')).etiquetas, ['clicou-consultoria']);
  assert.equal(enviados.filter((e) => e.corpo.message?.text === 'Que bom que abriu!').length, 1);
  assert.equal(db.prepare('SELECT cliques FROM ig_links').get().cliques, 2);
});

test('CA-S19-03: "clicou no link?" dá sim para quem clicou e não para quem não clicou', async () => {
  const { rodar } = await import('../functions/api/_ig-motor.js');
  await publicar(CONSULTORIA);
  await chegar(dm('atacado', { pessoa: 'p1' }), dm('atacado', { pessoa: 'p2' }));
  const urls = enviados.filter((e) => e.corpo.message?.attachment).map((e) => [e.corpo.recipient.id, e.corpo.message.attachment.payload.buttons[0].url]);
  await clicar(urls.find(([p]) => p === 'p1')[1]);
  // O clique abre o ramo do link sem cancelar a espera do caminho principal.
  assert.equal(db.prepare("SELECT esperando FROM ig_fluxo_pessoas WHERE pessoa_id = 'p1'").get().esperando, 'tempo');
  await rodar(env, T + 600);
  assert.deepEqual(db.prepare("SELECT pessoa_id, resultado FROM ig_fluxo_passos WHERE no_id = 'c' ORDER BY pessoa_id").all().map((r) => [r.pessoa_id, r.resultado]), [['p1', 'sim'], ['p2', 'nao']]);
  const lembretes = enviados.filter((e) => e.corpo.message?.text === 'E aí, deu certo o link?').map((e) => e.corpo.recipient.id);
  assert.deepEqual(lembretes, ['p2']);
});

test('CA-S19-04: com imagem vai um cartão com imagem, texto e botões; acima de 80 caracteres é pendência', () => {
  const m = montarMensagem({ texto: 'Clique para destravar!', imagem: 'https://site.test/email/i/a.png', botoes: [{ titulo: 'DESTRAVAR', resposta: 'ig:1:d:0' }] });
  assert.deepEqual(m, { attachment: { type: 'template', payload: { template_type: 'generic', elements: [{ title: 'Clique para destravar!', image_url: 'https://site.test/email/i/a.png', buttons: [{ type: 'postback', title: 'DESTRAVAR', payload: 'ig:1:d:0' }] }] } } });
  assert.throws(() => montarMensagem({ texto: 'x'.repeat(81), imagem: 'https://a/b.png' }), /80/);
  const g = { nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'story_resposta' } }, { id: 'd', tipo: 'direct', dados: { texto: 'x'.repeat(81), imagem: 'https://a/b.png' } }], arestas: [{ de: 'g', saida: 'proximo', para: 'd' }] };
  assert.ok(pendencias(conferirForma(g)).some((p) => p.no === 'd' && /80 caracteres/.test(p.problema)));
});

test('CA-S19-05: {nome} vira o primeiro nome, depois o @usuario, e por último some', async () => {
  db.prepare("INSERT INTO ig_contatos (pessoa_id, nome, usuario, criado_em, atualizado_em) VALUES ('a', 'Ana Paula', 'ana', 1, 1), ('b', NULL, 'bia.loja', 1, 1), ('c', NULL, NULL, 1, 1)").run();
  perfil = { error: { message: 'x' } };
  assert.equal(await personalizar(env, 'a', 'Fala, {nome}, Felipe aqui!', T), 'Fala, Ana, Felipe aqui!');
  assert.equal(await personalizar(env, 'b', 'Fala, {nome}!', T), 'Fala, @bia.loja!');
  assert.equal(await personalizar(env, 'c', 'Fala {nome}, Felipe aqui!', T), 'Fala, Felipe aqui!');
  assert.equal(await personalizar(env, 'c', 'Sem nome', T), 'Sem nome');
});

test('CA-S19-06: espera de 3 segundos manda a seguinte na hora, sem o cron', async () => {
  await publicar({
    nos: [
      { id: 'g', tipo: 'gatilho', dados: { gatilho: 'dm_palavra', palavras: ['oi'] } },
      { id: 'a', tipo: 'direct', dados: { texto: 'Primeira' } }, { id: 'e', tipo: 'esperar', dados: { segundos: 3 } }, { id: 'b', tipo: 'direct', dados: { texto: 'Segunda' } },
    ],
    arestas: [{ de: 'g', saida: 'proximo', para: 'a' }, { de: 'a', saida: 'proximo', para: 'e' }, { de: 'e', saida: 'proximo', para: 'b' }],
  });
  await chegar(dm('oi'));
  assert.deepEqual(dormiu, [3000]);
  assert.deepEqual(enviados.map((e) => [e.corpo.message.text, e.em]), [['Primeira', 0], ['Segunda', 3000]]);
  const gg = { nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'story_resposta' } }, { id: 'e', tipo: 'esperar', dados: { segundos: 0 } }], arestas: [{ de: 'g', saida: 'proximo', para: 'e' }] };
  assert.ok(pendencias(conferirForma(gg)).some((p) => /1 segundo/.test(p.problema)));
});

test('CA-S19-07: coração ligado reage à resposta do story; desligado, não', async () => {
  const fluxo = (coracao) => ({ nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'story_resposta', palavras: ['aula'], coracao } }, { id: 'd', tipo: 'direct', dados: { texto: 'Oi' } }], arestas: [{ de: 'g', saida: 'proximo', para: 'd' }] });
  const f = await publicar(fluxo(true));
  await chegar(story('quero a aula', 'mid-1'));
  const r = enviados.find((e) => e.corpo.sender_action);
  assert.deepEqual(r.corpo, { recipient: { id: 'p1' }, sender_action: 'react', payload: { message_id: 'mid-1', reaction: 'love' } });
  await salvarFluxo(env, { id: f.id, grafo: fluxo(false), versao: f.versao }, T);
  await publicarFluxo(env, { id: f.id }, T);
  enviados = [];
  await chegar(story('aula de novo', 'mid-2'));
  assert.equal(enviados.filter((e) => e.corpo.sender_action).length, 0);
});

test('CA-S19-08: a lista de posts traz miniatura e legenda, só com a chave', async () => {
  const r = (q) => posts.onRequestGet({ request: new Request('https://x/api/ig/posts?' + q), env });
  assert.equal((await r('')).status, 401);
  const d = await (await r('key=k')).json();
  assert.deepEqual(d.posts[0], { id: 'post1', legenda: 'Reels do guia com quebra', miniatura: 'https://cdn/x.jpg', tipo: 'Reels', link: 'https://instagram.com/p/1', data: null });
});

test('CA-S19-09: os números do cartão mostram quem abriu o link', async () => {
  const f = await publicar(CONSULTORIA);
  await chegar(dm('atacado'));
  await clicar(linkEnviado()); await clicar(linkEnviado());
  const n = await numerosDoFluxo(env, f.id, 30, T + 10);
  assert.equal(n.nos.d1['abriram o link'], 1);
});

test('S19: botão de link sem próximo passo não é pendência; botão de resposta continua sendo', () => {
  const g = { nos: [{ id: 'g', tipo: 'gatilho', dados: { gatilho: 'story_resposta' } }, { id: 'd', tipo: 'direct', dados: { texto: 'x', botoes: [{ titulo: 'Abrir', url: 'https://a.com' }, { titulo: 'Quero' }] } }], arestas: [{ de: 'g', saida: 'proximo', para: 'd' }] };
  assert.deepEqual(pendencias(conferirForma(g)).map((p) => p.problema), ['Botão sem próximo passo']);
});
