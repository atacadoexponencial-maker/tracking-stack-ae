// Painel de credenciais depois da troca de 21/12/2026: o investimento vem
// direto do Meta com o token do Argo; o Windsor virou reserva.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOGO } from '../functions/api/_credenciais.js';

const item = (nome) => CATALOGO.find((c) => c.nome === nome);

test('o token do Argo é obrigatório e aparece como fonte do investimento', () => {
  const c = item('ARGO_META_TOKEN');
  assert.ok(c);
  assert.equal(c.obrigatoria, true);
  assert.match(c.integracao, /investimento/);
});

test('Windsor e o token de anúncios antigo deixam de ser obrigatórios', () => {
  for (const nome of ['WINDSOR_API_KEY', 'WINDSOR_META_ACCOUNT', 'META_ADS_ACCESS_TOKEN']) {
    assert.equal(item(nome).obrigatoria, false, nome);
  }
});
