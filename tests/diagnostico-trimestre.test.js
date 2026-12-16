// Testes da regra da nota do diagnóstico do 1º trimestre (/planejamento-trimestre).

import test from 'node:test';
import assert from 'node:assert/strict';

import { calcularDiagnostico, formatarNota, respondidas } from '../src/scripts/diagnostico-trimestre.js';

function respostas(lista) {
  return Object.fromEntries(lista.map((v, i) => [i + 1, v]));
}

test('exemplo de cálculo da copy', () => {
  // 1 a 5: Sim, Não, Em parte, Não, Não · 6, 7, 9, 10: Sim, Sim, Em parte, Sim · 8: 4 ou 5
  const r = calcularDiagnostico(respostas(['sim', 'nao', 'parte', 'nao', 'nao', 'sim', 'sim', '4ou5', 'parte', 'sim']));
  assert.equal(r.notaEntrada, 7);
  assert.equal(r.notaRecompra, 2);
  assert.equal(r.nota, 4.5);
  assert.equal(formatarNota(r.nota), '4,5');
  assert.equal(r.faixa, 'travado');
  assert.equal(r.frente1, 'recompra');
  assert.equal(r.frente2, null);
  assert.equal(r.vazamento, 'reposicaoBaixa');
  assert.deepEqual(r.gargalos, [1, 6, 7, 10]);
  assert.deepEqual(r.atencao, [3, 8, 9]);
});

test('pergunta 8 em "Não sei" põe Recompra na frente e usa o texto próprio', () => {
  const r = calcularDiagnostico(respostas(['sim', 'sim', 'sim', 'sim', 'sim', 'nao', 'nao', 'naosei', 'nao', 'nao']));
  assert.equal(r.frente1, 'recompra');
  assert.equal(r.frente2, 'entrada');
  assert.equal(r.vazamento, 'naoSei');
  assert.ok(r.gargalos.includes(8));
});

test('reposição em "6 ou mais": a frente é o bloco de menor nota', () => {
  const r = calcularDiagnostico(respostas(['sim', 'sim', 'nao', 'nao', 'nao', 'nao', 'nao', '6mais', 'nao', 'nao']));
  assert.equal(r.notaEntrada, 6);
  assert.equal(r.notaRecompra, 10);
  assert.equal(r.frente1, 'entrada');
  assert.equal(r.frente2, null);
  assert.equal(r.vazamento, 'entrada');
});

test('empate com reposição em "6 ou mais" vai para Recompra, e a outra entra como frente 2 se for 6 ou menos', () => {
  const r = calcularDiagnostico(respostas(['sim', 'sim', 'nao', 'nao', 'nao', 'sim', 'sim', '6mais', 'nao', 'nao']));
  assert.equal(r.notaEntrada, 6);
  assert.equal(r.notaRecompra, 6);
  assert.equal(r.frente1, 'recompra');
  assert.equal(r.frente2, 'entrada');
  assert.equal(r.vazamento, 'recompraSemGestao');
});

test('faixas da nota do atacado', () => {
  const tudo = (v, p8) => calcularDiagnostico(respostas([v, v, v, v, v, v, v, p8, v, v]));
  assert.equal(tudo('nao', '6mais').faixa, 'acelerar');
  assert.equal(tudo('nao', '6mais').nota, 10);
  assert.equal(tudo('parte', '4ou5').faixa, 'vazamento');
  assert.equal(tudo('sim', 'naosei').nota, 0);
  assert.equal(tudo('sim', 'naosei').faixa, 'travado');
});

test('só avança com o bloco todo respondido', () => {
  assert.equal(respondidas({ 1: 'sim', 2: 'sim', 3: 'sim', 4: 'sim' }, 'entrada'), false);
  assert.equal(respondidas({ 1: 'sim', 2: 'sim', 3: 'sim', 4: 'sim', 5: 'parte' }, 'entrada'), true);
  assert.equal(respondidas({ 6: 'sim', 7: 'sim', 8: 'sim', 9: 'sim', 10: 'sim' }, 'recompra'), false);
});

// ---- Gravação na planilha (functions/api/planejamento-trimestre.js) ----
import { processarDiagnostico, CABECALHO } from '../functions/api/planejamento-trimestre.js';

const EXEMPLO = { 1: 'sim', 2: 'nao', 3: 'parte', 4: 'nao', 5: 'nao', 6: 'sim', 7: 'sim', 8: '4ou5', 9: 'parte', 10: 'sim' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';
const pedido = (corpo, ua = UA) => new Request('https://x/api/planejamento-trimestre', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'user-agent': ua, 'cf-connecting-ip': '200.10.20.30' },
  body: JSON.stringify(corpo),
});

test('diagnóstico concluído vira uma linha com as notas refeitas no servidor', async () => {
  const gravadas = [];
  const r = await processarDiagnostico({
    request: pedido({ nome: 'Ana', marca: 'Marca X', respostas: EXEMPLO }),
    env: {}, agoraMs: Date.parse('2026-12-16T14:30:00Z'),
    gravar: async (_env, dados) => { gravadas.push(dados); },
  });
  assert.equal(r.status, 200);
  assert.equal(gravadas.length, 1);
  const { linha, cabecalho, criarAba } = gravadas[0];
  assert.equal(criarAba, true);
  assert.equal(linha.length, cabecalho.length);
  assert.deepEqual(cabecalho, CABECALHO);
  assert.deepEqual(linha.slice(0, 11), ['16/12/2026 11:30:00', 'Ana', 'Marca X', '4,5', 'Atacado travado', '7', '2', 'Recompra Escalável', '', '1, 6, 7, 10', '3, 8, 9']);
  assert.equal(linha[11], 'Sim, é assim hoje');
  assert.equal(linha[18], '4 ou 5');
});

test('resposta faltando ou inventada não grava', async () => {
  let gravou = false;
  const gravar = async () => { gravou = true; };
  const semP8 = { ...EXEMPLO }; delete semP8[8];
  let r = await processarDiagnostico({ request: pedido({ nome: 'Ana', marca: 'X', respostas: semP8 }), env: {}, gravar });
  assert.equal(r.status, 400);
  r = await processarDiagnostico({ request: pedido({ nome: 'Ana', marca: 'X', respostas: { ...EXEMPLO, 1: 'talvez' } }), env: {}, gravar });
  assert.equal(r.status, 400);
  r = await processarDiagnostico({ request: pedido({ nome: '', marca: 'X', respostas: EXEMPLO }), env: {}, gravar });
  assert.equal(r.status, 400);
  assert.equal(gravou, false);
});

test('robô recebe ok e não vira linha; falha da planilha devolve 502', async () => {
  let gravou = false;
  let r = await processarDiagnostico({ request: pedido({ nome: 'Ana', marca: 'X', respostas: EXEMPLO }, 'Googlebot/2.1'), env: {}, gravar: async () => { gravou = true; } });
  assert.equal(r.status, 200);
  assert.equal(gravou, false);
  r = await processarDiagnostico({ request: pedido({ nome: 'Ana', marca: 'X', respostas: EXEMPLO }), env: {}, gravar: async () => { throw new Error('x'); } });
  assert.equal(r.status, 502);
});
