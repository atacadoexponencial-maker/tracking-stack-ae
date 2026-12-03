// Vendas da Imersão encerradas à mão (pedido da usuária em 03/12): a página
// nasce no estado "vendas encerradas" e nenhum botão leva ao checkout.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const PAGINA = readFileSync(new URL('../src/pages/imersao-planejamento-atacado.astro', import.meta.url), 'utf8');

test('imersão: vendas encerradas ligadas e botões sem destino de compra', () => {
  assert.match(PAGINA, /const VENDAS_ENCERRADAS = true;/);
  assert.match(PAGINA, /const HREF_COMPRA = VENDAS_ENCERRADAS \? undefined : CHECKOUT_URL;/);
  assert.match(PAGINA, /data-vendas=\{VENDAS_ENCERRADAS \? 'encerradas' : 'abertas'\}/);
  assert.doesNotMatch(PAGINA, /<span>Garantir meu ingresso<\/span>/);
});

test('imersão: botões desabilitados ficam visíveis, apagados e sem clique', () => {
  const regra = PAGINA.match(/\.ipa\[data-vendas='encerradas'\] \[data-checkout\] \{([^}]*)\}/);
  assert.ok(regra);
  assert.match(regra[1], /pointer-events: none/);
  assert.doesNotMatch(regra[1], /display: none/);
});
