# S16-01: Reuniões criadas e custo por reunião na API de feedback de marketing

**Tipo:** Avulsa
**Spec:** nenhuma (issue avulsa, combinada no chat)
**Depende de:** nenhuma
**Risco:** não (só leitura, sem migration e sem secret)

## Descrição

A `GET /api/feedback-marketing` passa a trazer as reuniões criadas no período, com a mesma
conta do card "Reuniões agendadas" do dash e do custo por reunião do `/api/cpl`
(`reunioesAgendadas` em `_reunioes-agendadas.js`: agenda própria comercial + consultorias do
Calendly agendadas pelo próprio lead, pelo dia em que a pessoa agendou, a mesma pessoa uma vez
só). Cada reunião vai para o funil de lead cujo `funil_tracking` é o funil da reunião (o ativo
vence o arquivado); a que não cai em nenhum vai para "sem funil". Só a resposta deste endpoint
muda: as metas e a Visão geral, que reaproveitam `montarFeedback`, continuam iguais.

## Pronto quando

O relatório do dia mostra, em cada funil de lead, quantas reuniões foram criadas e quanto custou
cada uma, e o total do dia.

## Critérios de aceite

- **CA-S16-01** (automática) — Reuniões por funil. Dado reuniões criadas no período com funis `sessao-estrategica` e `workshop-gratuito`, quando a API monta os blocos, então cada bloco de lead com esse `funil_tracking` traz `metricas.reunioes_criadas` com a contagem dele; o funil ativo vence o arquivado com o mesmo `funil_tracking`, e a reunião sem bloco vai para `sem_funil.reunioes_criadas`.
- **CA-S16-02** (automática) — Custo por reunião. Dado um bloco de lead com R$ 354,11 investidos e 1 reunião, quando é montado, então `metricas.custo_por_reuniao` é 354.11 (investido ÷ reuniões, duas casas); com 0 reuniões, é `null`, nunca 0.
- **CA-S16-03** (automática) — Total. Dado reuniões criadas no período, quando a resposta é montada, então `totais.reunioes_criadas` é a soma de todas (blocos + sem funil).
- **CA-S16-04** (automática) — Agenda fora do ar. Dado que a leitura das reuniões falha, quando a API responde, então `reunioes_criadas` e `custo_por_reuniao` vêm `null` (nunca 0), entra o aviso "Reuniões não puderam ser lidas agora." e o resto do relatório sai normal.
- **CA-S16-05** (automática) — Outros usos sem mudança. Dado a montagem sem pedir reuniões (metas e Visão geral), quando os blocos e os totais são montados, então não aparecem os campos de reunião.

## Suposições

| Suposição | Status |
|---|---|
| A conta é a mesma do card "Reuniões agendadas" e do `/api/cpl` (pela data em que agendou). | confirmada (dona respondeu "Sim" à proposta, 17/12/2026) |
| Por funil de lead, com custo por reunião, e total. | confirmada (dona, 17/12/2026) |

## Perguntas em aberto

Nenhuma.

## Arquivos

- **Criar:** `functions/api/_feedback-marketing-reunioes.js` — lê as reuniões (sem derrubar o relatório) e distribui pelos blocos.
- **Modificar:** `functions/api/_feedback-marketing-blocos.js` — `montarBlocoLead` com reuniões e custo por reunião quando pedido.
- **Modificar:** `functions/api/_feedback-marketing-resposta.js` — `reunioes_criadas` nos totais quando pedido.
- **Modificar:** `functions/api/feedback-marketing.js` — liga as reuniões só neste endpoint.
- **Criar:** `tests/feedback-marketing-reunioes.test.js`

Reuso: `reunioesAgendadas` (`_reunioes-agendadas.js`), `calcularCusto` (`_feedback-marketing-blocos.js`).

## Prova

| Critério | Teste |
|---|---|
| CA-S16-01 | `tests/feedback-marketing-reunioes.test.js` — "CA-S16-01 …" |
| CA-S16-02 | `tests/feedback-marketing-reunioes.test.js` — "CA-S16-02 …" |
| CA-S16-03 | `tests/feedback-marketing-reunioes.test.js` — "CA-S16-03 …" |
| CA-S16-04 | `tests/feedback-marketing-reunioes.test.js` — "CA-S16-04 …" |
| CA-S16-05 | `tests/feedback-marketing-reunioes.test.js` — "CA-S16-05 …" |
