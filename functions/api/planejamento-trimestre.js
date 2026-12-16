// Diagnóstico do 1º trimestre de 2027 (/planejamento-trimestre): grava cada
// diagnóstico concluído numa aba da planilha, para a equipe ver a turma.
//
// POST { nome, marca, respostas } → confere as respostas, refaz a conta aqui
// (mesma regra de src/scripts/diagnostico-trimestre.js) e acrescenta uma linha.
// Não vira lead: nada vai para /tracker, CRM, Meta, GA4 ou dash. Robô recebe ok
// e não vira linha. Mesmo molde de functions/api/hotseat-giulliano-puga.js.

import { detectBot, detectBotPorIp } from '../_bots.js';
import { acrescentarLinha } from './_google-planilha.js';
import { dataHoraBrasilia } from './hotseat-giulliano-puga.js';
import {
  PERGUNTAS, RESPOSTAS_PADRAO, RESPOSTAS_P8, FAIXAS, FRENTES,
  calcularDiagnostico, formatarNota,
} from '../../src/scripts/diagnostico-trimestre.js';

// Planilha da aplicação do plano ao vivo (dona: marcelle@seteads.com), numa
// aba própria criada na primeira gravação.
const PLANILHA = '1MeD3Fr4DJmHJOeGc9gs8YuGah4HcHwk3sV4xq6gG-f8';
const ABA = 'Diagnóstico 1º tri 2027';
const CONTA = 'marcelle@seteads.com';
const MAX_CORPO = 5000;
const MAX_TEXTO = 120;

export const CABECALHO = [
  'Data/hora', 'Nome', 'Marca', 'Nota do atacado', 'Faixa', 'Nota de Entrada', 'Nota de Recompra',
  'Frente 1', 'Frente 2', 'Gargalos', 'Pontos de atenção',
  ...PERGUNTAS.map((p) => `${p.n}. ${p.texto}`),
];

const json = (dados, status = 200) => new Response(JSON.stringify(dados), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});

const textoDa = (p, valor) => (p.escala ? RESPOSTAS_P8 : RESPOSTAS_PADRAO).find((r) => r.valor === valor)?.texto;

export function validarDiagnostico(corpo) {
  const nome = typeof corpo?.nome === 'string' ? corpo.nome.trim() : '';
  const marca = typeof corpo?.marca === 'string' ? corpo.marca.trim() : '';
  if (!nome || nome.length > MAX_TEXTO) return { ok: false, campo: 'nome' };
  if (!marca || marca.length > MAX_TEXTO) return { ok: false, campo: 'marca' };
  const respostas = {};
  for (const p of PERGUNTAS) {
    const v = corpo?.respostas?.[p.n];
    if (!textoDa(p, v)) return { ok: false, campo: `p${p.n}` };
    respostas[p.n] = v;
  }
  return { ok: true, nome, marca, respostas };
}

export function linhaDoDiagnostico({ nome, marca, respostas }, agoraMs) {
  const r = calcularDiagnostico(respostas);
  return [
    dataHoraBrasilia(agoraMs), nome, marca,
    formatarNota(r.nota), FAIXAS[r.faixa].nome, String(r.notaEntrada), String(r.notaRecompra),
    FRENTES[r.frente1].nome, r.frente2 ? FRENTES[r.frente2].nome : '',
    r.gargalos.join(', '), r.atencao.join(', '),
    ...PERGUNTAS.map((p) => textoDa(p, respostas[p.n])),
  ];
}

export async function processarDiagnostico({ request, env, agoraMs = Date.now(), gravar = acrescentarLinha }) {
  const ua = request.headers.get('user-agent') || '';
  const ip = request.headers.get('cf-connecting-ip') || '';
  if (detectBot(ua).isBot || detectBotPorIp(ip).isBot) return json({ ok: true });

  const texto = await request.text();
  if (texto.length > MAX_CORPO) return json({ ok: false, erro: 'grande_demais' }, 413);
  let corpo;
  try { corpo = JSON.parse(texto); } catch { return json({ ok: false, erro: 'json' }, 400); }

  const v = validarDiagnostico(corpo);
  if (!v.ok) return json({ ok: false, campo: v.campo }, 400);

  try {
    await gravar(env, {
      subject: CONTA, planilha: PLANILHA, aba: ABA, cabecalho: CABECALHO,
      linha: linhaDoDiagnostico(v, agoraMs), criarAba: true,
    });
  } catch (e) {
    console.error('[planejamento-trimestre] falha ao gravar na planilha:', e?.codigo || '', e?.status || '', e?.message || e);
    return json({ ok: false, erro: 'planilha' }, 502);
  }
  return json({ ok: true });
}

export async function onRequestPost(context) {
  return processarDiagnostico(context);
}
