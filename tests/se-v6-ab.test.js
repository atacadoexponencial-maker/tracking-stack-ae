// A /se-v6 precisa aparecer na lista de páginas da aba Testes A/B e contar
// como página do funil de sessão estratégica.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KNOWN_PAGE_PATHS } from '../functions/api/conversion.js';
import { funilDaPagina } from '../functions/api/_funil-paginas.js';

test('/se-v6 está na lista de páginas do site (seletor do teste A/B)', () => {
  assert.ok(KNOWN_PAGE_PATHS.has('/se-v6'));
});

test('/se-v6 conta como página do funil de sessão estratégica', () => {
  assert.equal(funilDaPagina('/se-v6'), 'sessao-estrategica');
});

// Trava para não esquecer de novo: toda página em src/pages precisa estar na
// lista de páginas do site (KNOWN_PAGE_PATHS, em functions/api/conversion.js)
// ou nesta lista de fora. Página nova que não está em nenhuma das duas quebra
// o teste, e com ele o merge, até alguém decidir onde ela entra.
import fs from 'node:fs';
import path from 'node:path';

const FORA_DA_LISTA = new Set([
  '/404',
  '/agendar',
  '/aplicacao-plano-ao-vivo',
  '/hotseat-giulliano-puga',
  '/materiais/[slug]',
  '/mentoria-giulliano-puga',
  '/obrigado-imersao-planejamento-atacado',
  '/planejamento-trimestre',
  '/planner-workshop-black',
  '/privacy-policy',
  '/reuniao',
]);

function paginasDoSite(dir = 'src/pages') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) return paginasDoSite(f);
    if (!f.endsWith('.astro')) return [];
    const p = ('/' + path.relative('src/pages', f).replace(/\.astro$/, '').replace(/(^|\/)index$/, '')).replace(/\/$/, '');
    return [p || '/'];
  });
}

test('toda página do site está na lista do teste A/B ou marcada como fora dela', () => {
  const esquecidas = paginasDoSite().filter((p) => !KNOWN_PAGE_PATHS.has(p) && !FORA_DA_LISTA.has(p));
  assert.deepEqual(esquecidas, [], `Página nova sem lugar: inclua em KNOWN_PAGE_PATHS (functions/api/conversion.js) ou em FORA_DA_LISTA: ${esquecidas.join(', ')}`);
});
