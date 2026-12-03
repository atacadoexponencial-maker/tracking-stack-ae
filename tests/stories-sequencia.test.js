// Bolinhas de depoimento como story (pedido da usuária em 03/12, em todas as
// páginas que usam o componente): o vídeo começa sozinho, a barrinha segue o
// tempo do vídeo, no fim passa para o próximo e há setas visíveis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const C = readFileSync(new URL('../src/components/StoriesDepoimentos.astro', import.meta.url), 'utf8');

test('stories: vídeo abre tocando, do início', () => {
  assert.match(C, /autoplay=true/);
  assert.match(C, /saveProgress=false/);
});

test('stories: fim do vídeo passa para o próximo e a barrinha segue o tempo', () => {
  assert.match(C, /d\.message === 'panda_ended'\) mostrar\(atual \+ 1\)/);
  assert.match(C, /d\.message === 'panda_timeupdate' && duracao > 0/);
  assert.match(C, /d\.message === 'panda_allData' && d\.playerData\?\.duration > 0/);
});

test('stories: só aceita eventos do Panda e do vídeo aberto', () => {
  assert.match(C, /e\.origin\.endsWith\('\.pandavideo\.com\.br'\)/);
  assert.match(C, /d\.video !== s\.videoId/);
});

test('stories: setas visíveis para voltar e avançar', () => {
  assert.match(C, /data-story-ant aria-label="Anterior"><span class="stories__seta"/);
  assert.match(C, /data-story-prox aria-label="Próximo"><span class="stories__seta"/);
});
