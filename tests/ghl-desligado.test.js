// O GoHighLevel saiu de uso (conta inativa desde 28/10/2026): nenhum caminho de
// lead ou de venda chama a API dele. Sobra só o sync do histórico de e-mail,
// que não envia contato e está desligado no cron.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

import '../functions/tracker.js';
import '../functions/api/bloqueios.js';
import '../functions/api/webhooks/greenn.js';
import '../functions/api/sync/meta-leads.js';
import { CATALOGO } from '../functions/api/_credenciais.js';

const raiz = new URL('../functions/', import.meta.url);

test('nenhum arquivo do backend envia contato ao GoHighLevel', () => {
  const comGhl = readdirSync(raiz, { recursive: true })
    .map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => f.endsWith('.js'))
    .filter((f) => /leadconnectorhq|sendToGHL/.test(readFileSync(new URL(f, raiz), 'utf8')));
  assert.deepEqual(comGhl, ['api/sync/ghl-email.js']);
});

test('credenciais do GoHighLevel não são mais obrigatórias', () => {
  for (const nome of ['TOKEN_GHL', 'LOCAL_ID']) {
    assert.equal(CATALOGO.find((c) => c.nome === nome).obrigatoria, false);
  }
});
