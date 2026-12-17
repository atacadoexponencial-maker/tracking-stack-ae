// Reuniões criadas no período para GET /api/feedback-marketing (issue S16-01).
//
// A conta é a de `reunioesAgendadas` (_reunioes-agendadas.js), a mesma do card
// "Reuniões agendadas" do dash e do custo por reunião do /api/cpl: agenda
// própria comercial + consultorias do Calendly agendadas pelo próprio lead,
// pelo dia em que a pessoa agendou, a mesma pessoa uma vez só.
//
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.

import { reunioesAgendadas } from './_reunioes-agendadas.js';

export const AVISO_REUNIOES = 'Reuniões não puderam ser lidas agora.';

/**
 * `limites` = limitesDoPeriodoUnix (fim exclusivo); reunioesAgendadas usa fim
 * inclusivo. Falha na leitura não derruba o relatório: vira aviso.
 */
export async function lerReunioesDoPeriodo(DB, limites) {
  try {
    return { ok: true, reunioes: await reunioesAgendadas(DB, limites.desde, limites.ate - 1) };
  } catch (e) {
    console.error('feedback-marketing: reuniões', e && e.message ? e.message : e);
    return { ok: false, aviso: AVISO_REUNIOES };
  }
}

/**
 * Cada reunião vai para o primeiro bloco de lead (`lead_mql`) com o mesmo
 * `funil_tracking`, na ordem recebida (ativos antes dos arquivados, como em
 * montarFeedback); a que não cai em nenhum conta em "sem funil".
 * `reunioes` null (leitura falhou) → tudo null, nunca 0.
 */
export function distribuirReunioes(funis, reunioes) {
  const deLead = (funis || []).filter((f) => f.tipo === 'lead_mql');
  const porFunil = new Map(deLead.map((f) => [f.id, reunioes ? 0 : null]));
  if (!Array.isArray(reunioes)) return { porFunil, semFunil: null, total: null };
  let semFunil = 0;
  for (const r of reunioes) {
    const dono = r.funil ? deLead.find((f) => f.funil_tracking === r.funil) : null;
    if (dono) porFunil.set(dono.id, porFunil.get(dono.id) + 1);
    else semFunil += 1;
  }
  return { porFunil, semFunil, total: reunioes.length };
}
