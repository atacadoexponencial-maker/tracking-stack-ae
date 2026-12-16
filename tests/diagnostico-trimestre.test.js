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
