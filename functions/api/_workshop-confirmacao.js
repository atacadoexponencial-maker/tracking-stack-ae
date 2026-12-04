// Confirmação de presença no workshop (issue avulsa S15-01).
//
// A página /workshop-confirmacao só coleta nome, e-mail e WhatsApp. Aqui mora
// a regra: valida (mesmas mensagens da agenda), barra robô, grava uma linha por
// pessoa e comenta no card do ClickUp quando ele existe. Confirmação NÃO é
// lead: fica fora da rota de captação, então não vai às plataformas de anúncio,
// ao e-mail de marketing nem à aba Leads (e não mexe no custo por lead).
import { validarDadosAgendamento } from './_agenda-regras.js';
import { registrarNoCrm } from './_agenda.js';
import { padronizarTelefone } from '../_telefone.js';
import { detectBot, detectBotPorIp } from '../_bots.js';
import { motivoBloqueio } from '../_lead-bloqueio.js';

export const EVENTO = {
  slug: 'workshop-2026-12-09',
  nome: 'Workshop Atacado Exponencial',
  inicio: Date.UTC(2026, 11, 9, 22, 0, 0) / 1000, // 09/12/2026 19h de Brasília
  duracao_min: 60,
  quando: '09/12 às 19h',
  meet: 'https://meet.google.com/ckr-kina-vfy',
};

export const textoCrm = () => `✅ Confirmou presença no ${EVENTO.nome} · ${EVENTO.quando}`;

/**
 * Confirma a presença. `adiar` recebe a promessa do aviso no ClickUp (o
 * context.waitUntil da rota), para a resposta não esperar o CRM.
 * Devolve { status, corpo }.
 */
export async function confirmarPresenca(env, entrada, { ip = '', ua = '' } = {}, adiar = (p) => p) {
  const v = validarDadosAgendamento(entrada, [], padronizarTelefone);
  if (v.erros) return { status: 400, corpo: { error: 'Confira os campos destacados.', campos: v.erros } };
  const { nome, email, telefone } = v.dados;

  // Mesmas regras de bloqueio da agenda. Robô recebe erro genérico, que não
  // ensina o que foi detectado (texto adaptado de "agendamento" para "presença").
  const robo = detectBot(ua).isBot || detectBotPorIp(ip).isBot || motivoBloqueio(email, ip, '') !== '';
  if (robo) return { status: 403, corpo: { error: 'Não foi possível confirmar a presença.' } };

  const agora = Math.floor(Date.now() / 1000);
  // INSERT que não falha se a pessoa já confirmou (inclusive dois envios ao
  // mesmo tempo): só a primeira confirmação avisa o ClickUp.
  const ins = await env.DB.prepare(
    `INSERT INTO workshop_confirmacoes (evento, email, nome, telefone, ip, criado_em, atualizado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(evento, email) DO NOTHING`
  ).bind(EVENTO.slug, email, nome, telefone, ip, agora, agora).run();

  if (ins.meta && ins.meta.changes === 1) {
    const gravar = async (situacao) => {
      await env.DB.prepare('UPDATE workshop_confirmacoes SET crm_situacao = ? WHERE evento = ? AND email = ?')
        .bind(situacao, EVENTO.slug, email).run();
      return situacao;
    };
    adiar(registrarNoCrm(env, { comercial: 1, email, telefone }, textoCrm(), gravar)
      .catch((e) => console.error('workshop-confirmacao: ClickUp', e.message)));
  } else {
    // Confirmou de novo: atualiza os dados, sem novo aviso no ClickUp.
    await env.DB.prepare(
      'UPDATE workshop_confirmacoes SET nome = ?, telefone = ?, ip = ?, atualizado_em = ? WHERE evento = ? AND email = ?'
    ).bind(nome, telefone, ip, agora, EVENTO.slug, email).run();
  }

  return { status: 200, corpo: { ok: true, meet: EVENTO.meet } };
}

/** Lista para o dash, da confirmação mais nova para a mais antiga. */
export async function listarConfirmacoes(env) {
  const { results } = await env.DB.prepare(
    `SELECT nome, email, telefone, criado_em, crm_situacao FROM workshop_confirmacoes
     WHERE evento = ? ORDER BY criado_em DESC`
  ).bind(EVENTO.slug).all();
  const linhas = results || [];
  return {
    evento: { nome: EVENTO.nome, inicio: EVENTO.inicio, quando: EVENTO.quando },
    total: linhas.length,
    linhas,
  };
}
