// Números dos fluxos do Instagram (S18-07, spec-manychat-proprio.md).
//
// Conta no servidor, a partir de ig_fluxo_passos (um registro por cartão
// executado) e de ig_contatos (quem virou lead). Sem dado é null (traço na
// tela), nunca zero.
//
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.

const agora = () => Math.floor(Date.now() / 1000);

// Rótulo de cada resultado no cartão, por tipo de registro.
const ROTULOS = { entrou: 'entraram', enviado: 'enviados', clicou: 'cliques', dado: 'responderam', sim: 'sim', nao: 'não', feito: 'feitos', recusado: 'bloqueados', erro: 'erros', abriu_link: 'abriram o link' };

export async function numerosDoFluxo(env, fluxoId, dias = 30, t = agora()) {
  const desde = dias === 'tudo' ? 0 : t - Math.max(1, Math.min(365, Number(dias) || 30)) * 86400;
  const r = await env.DB.prepare(
    `SELECT no_id, resultado, COUNT(*) AS n, COUNT(DISTINCT pessoa_id) AS pessoas
     FROM ig_fluxo_passos WHERE fluxo_id = ? AND em >= ? GROUP BY no_id, resultado`,
  ).bind(Number(fluxoId), desde).all();
  const nos = {};
  for (const l of r.results || []) {
    const rot = ROTULOS[l.resultado];
    if (!rot || !l.n) continue;
    nos[l.no_id] = nos[l.no_id] || {};
    // "entraram" e "abriram o link" contam pessoas; o resto conta vezes.
    nos[l.no_id][rot] = l.resultado === 'entrou' || l.resultado === 'abriu_link' ? l.pessoas : l.n;
  }
  const tot = await env.DB.prepare(
    `SELECT COUNT(DISTINCT p.pessoa_id) AS pessoas,
            COUNT(DISTINCT CASE WHEN c.lead_event_id IS NOT NULL THEN p.pessoa_id END) AS leads,
            COUNT(DISTINCT CASE WHEN c.email IS NOT NULL OR c.telefone IS NOT NULL THEN p.pessoa_id END) AS com_contato
     FROM ig_fluxo_passos p LEFT JOIN ig_contatos c ON c.pessoa_id = p.pessoa_id
     WHERE p.fluxo_id = ? AND p.em >= ?`,
  ).bind(Number(fluxoId), desde).first();
  const vazio = !tot?.pessoas;
  return {
    fluxo_id: Number(fluxoId),
    dias: dias === 'tudo' ? 'tudo' : Number(dias) || 30,
    nos,
    totais: vazio ? null : { pessoas: tot.pessoas, deram_contato: tot.com_contato || null, viraram_lead: tot.leads || null },
  };
}
