import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  distribuirReunioes,
  lerReunioesDoPeriodo,
  AVISO_REUNIOES,
} from '../functions/api/_feedback-marketing-reunioes.js';
import { montarBlocoLead } from '../functions/api/_feedback-marketing-blocos.js';
import { montarTotais } from '../functions/api/_feedback-marketing-resposta.js';

const SE = { id: 1, nome: 'SE', tipo: 'lead_mql', posicao: 1, funil_tracking: 'sessao-estrategica', arquivado: false };
const WO = { id: 2, nome: 'WORKSHOP', tipo: 'lead_mql', posicao: 2, funil_tracking: 'workshop-gratuito', arquivado: false };
const SE_ANTIGO = { id: 3, nome: 'SE antiga', tipo: 'lead_mql', posicao: 3, funil_tracking: 'sessao-estrategica', arquivado: true };
const LIVE = { id: 4, nome: 'LIVE', tipo: 'manual', posicao: 4, funil_tracking: 'lives-semanais', arquivado: false };
const INV = (investido) => ({ investido, sem_investimento: investido === 0, campanhas: [] });

test('CA-S16-01 reuniões vão para o bloco de lead do funil; ativo vence arquivado; resto em sem funil', () => {
  const reunioes = [
    { funil: 'sessao-estrategica' },
    { funil: 'sessao-estrategica' },
    { funil: 'workshop-gratuito' },
    { funil: 'lives-semanais' }, // funil Manual não conta reunião: vai para sem funil
    { funil: 'imersao' },
  ];
  // Ordem de montarFeedback: ativos primeiro.
  const r = distribuirReunioes([SE, WO, LIVE, SE_ANTIGO], reunioes);
  assert.equal(r.porFunil.get(1), 2);
  assert.equal(r.porFunil.get(2), 1);
  assert.equal(r.porFunil.get(3), 0);
  assert.equal(r.porFunil.has(4), false);
  assert.equal(r.semFunil, 2);
  assert.equal(r.total, 5);

  const bloco = montarBlocoLead({ funil: SE, investimento: INV(100), cards: [], reunioes: r.porFunil.get(1) });
  assert.equal(bloco.metricas.reunioes_criadas, 2);
});

test('CA-S16-01 sem a leitura das reuniões, a distribuição devolve tudo null', () => {
  const r = distribuirReunioes([SE, WO], null);
  assert.equal(r.porFunil.get(1), null);
  assert.equal(r.semFunil, null);
  assert.equal(r.total, null);
});

test('CA-S16-02 custo por reunião = investido ÷ reuniões; sem reunião é null', () => {
  const um = montarBlocoLead({ funil: SE, investimento: INV(354.11), cards: [{}, {}], reunioes: 1 });
  assert.equal(um.metricas.reunioes_criadas, 1);
  assert.equal(um.metricas.custo_por_reuniao, 354.11);
  const tres = montarBlocoLead({ funil: SE, investimento: INV(100), cards: [], reunioes: 3 });
  assert.equal(tres.metricas.custo_por_reuniao, 33.33);
  const zero = montarBlocoLead({ funil: SE, investimento: INV(354.11), cards: [], reunioes: 0 });
  assert.equal(zero.metricas.reunioes_criadas, 0);
  assert.equal(zero.metricas.custo_por_reuniao, null);
  // O CPL continua igual.
  assert.equal(um.custo_tipo, 'CPL');
  assert.equal(um.custo_por_resultado, 177.06);
});

test('CA-S16-03 totais trazem a soma das reuniões criadas', () => {
  const blocos = [
    { tipo: 'lead_mql', metricas: { novos_leads: 2, mqls: 1, reunioes_criadas: 1 } },
  ];
  const semFunil = { novos_leads: 0, mqls: 0 };
  const t = montarTotais({ investidoGeral: 354.11, blocos, semFunil, reunioesCriadas: 3 });
  assert.equal(t.reunioes_criadas, 3);
  const falhou = montarTotais({ investidoGeral: 354.11, blocos, semFunil, reunioesCriadas: null });
  assert.equal(falhou.reunioes_criadas, null);
});

test('CA-S16-04 leitura que falha vira aviso e números null, sem derrubar', async () => {
  const DB = { prepare() { throw new Error('agenda fora'); } };
  const r = await lerReunioesDoPeriodo(DB, { desde: 100, ate: 200 });
  assert.equal(r.ok, false);
  assert.equal(r.aviso, AVISO_REUNIOES);
  assert.equal(AVISO_REUNIOES, 'Reuniões não puderam ser lidas agora.');
  const bloco = montarBlocoLead({ funil: SE, investimento: INV(50), cards: [], reunioes: null });
  assert.equal(bloco.metricas.reunioes_criadas, null);
  assert.equal(bloco.metricas.custo_por_reuniao, null);
});

test('CA-S16-04 leitura que funciona usa o período com o fim inclusivo', async () => {
  const binds = [];
  const DB = {
    prepare(sql) {
      return {
        bind(...a) { binds.push({ sql, a }); return this; },
        async all() { return { results: [] }; },
        async first() { return null; },
      };
    },
  };
  const r = await lerReunioesDoPeriodo(DB, { desde: 100, ate: 200 });
  assert.equal(r.ok, true);
  assert.deepEqual(r.reunioes, []);
  const daAgenda = binds.find((b) => /FROM agenda_reunioes/.test(b.sql));
  assert.deepEqual(daAgenda.a, [100, 199]);
});

test('CA-S16-05 sem pedir reuniões, bloco e totais não ganham campos de reunião', () => {
  const bloco = montarBlocoLead({ funil: SE, investimento: INV(100), cards: [] });
  assert.deepEqual(Object.keys(bloco.metricas), ['novos_leads', 'mqls']);
  const t = montarTotais({ investidoGeral: 100, blocos: [bloco], semFunil: { novos_leads: 0, mqls: 0 } });
  assert.equal('reunioes_criadas' in t, false);
});
