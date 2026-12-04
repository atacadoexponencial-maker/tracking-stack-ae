# S15-01: Página de confirmação de presença do workshop de 09/12

**Tipo:** Avulsa
**Spec:** nenhuma (issue avulsa, combinada na triagem)
**Depende de:** nenhuma
**Risco:** sim (migration no D1: tabela nova de confirmações)

## Descrição

Página pública `/workshop-confirmacao`, no visual da página de agendamento (`/agendar`), para a
pessoa confirmar presença no "Workshop Atacado Exponencial" de terça, 09/12/2026, às 19h
(Brasília), 1 hora, pelo Google Meet. O servidor valida, barra robô, grava a confirmação numa
tabela nova (sem repetir a mesma pessoa) e comenta no card do ClickUp quando ele existe. A
confirmação NÃO é lead: não vai ao Meta, GA4, GHL, ManyChat nem à aba Leads. A aba Workshops do
dash mostra o total e a lista de quem confirmou.

## Pronto quando

A pessoa confirma na página, vê o link do Meet e os botões de adicionar à agenda, e o nome dela
aparece na aba Workshops do dash.

## Critérios de aceite

- **CA-S15-01** (manual) — Página no visual da agenda. Dado o endereço atacadoexponencial.com/workshop-confirmacao, quando a pessoa abre no celular e no computador, então vê o logo, "Workshop Atacado Exponencial", terça, 09/12, às 19h (horário de Brasília), 1 hora, Google Meet, e o formulário com nome, e-mail, WhatsApp e o botão "Confirmar presença", no mesmo visual da página de agendamento.
- **CA-S15-02** (manual) — Tela de presença confirmada. Dado uma confirmação aceita, quando a resposta chega, então aparece "Presença confirmada" com o link https://meet.google.com/ckr-kina-vfy e os botões "Adicionar ao Google Agenda" e "Adicionar a outra agenda" (arquivo .ics), ambos com 09/12/2026 19h–20h (Brasília) e o link do Meet.
- **CA-S15-03** (automática) — Confirmação válida é gravada. Dado nome, e-mail e WhatsApp válidos, quando a página envia a confirmação, então o servidor grava evento, nome, e-mail (minúsculo), WhatsApp padronizado e a hora, e responde ok com o link do Meet.
- **CA-S15-04** (automática) — Dados inválidos são recusados. Dado nome curto, e-mail inválido ou WhatsApp inválido, quando a página envia, então o servidor responde erro por campo (mesmas mensagens da agenda) e não grava nada.
- **CA-S15-05** (automática) — Mesma pessoa não repete. Dado alguém que já confirmou com o mesmo e-mail, quando confirma de novo, então continua uma única linha (com nome e WhatsApp mais recentes), inclusive com dois envios ao mesmo tempo, e o ClickUp não recebe um segundo comentário.
- **CA-S15-06** (automática) — Robô e bloqueio não gravam. Dado um user-agent de robô ou um IP/bloco bloqueado pela regra de `_lead-bloqueio.js`, quando envia, então o servidor responde um erro genérico como o da agenda (403, "Não foi possível confirmar a presença."), sem gravar e sem chamar o ClickUp.
- **CA-S15-07** (automática) — Comentário no card do ClickUp. Dado uma confirmação nova de alguém com card no CRM (achado por e-mail ou WhatsApp), quando é gravada, então o card recebe o comentário "✅ Confirmou presença no Workshop Atacado Exponencial · 09/12 às 19h" e a linha guarda `ok:<id do card>`; sem card, guarda `sem_card`; com erro do ClickUp, guarda `erro: ...` e a confirmação continua valendo.
- **CA-S15-08** (automática) — Confirmação não é lead. Dado uma confirmação, quando é gravada, então nada é enviado ao Meta, GA4, GHL, ManyChat nem gravado como Lead no `event_log`.
- **CA-S15-09** (automática) — Lista no dash. Dado confirmações gravadas, quando o dash pede a lista com a chave do dash, então recebe o total e as linhas (nome, e-mail, WhatsApp, quando, situação do ClickUp), da mais nova para a mais antiga; sem a chave, recebe 401.
- **CA-S15-10** (manual) — Bloco na aba Workshops. Dado confirmações gravadas, quando a dona abre a aba Workshops, então vê o bloco "Confirmações de presença" com o total e a lista.

## Suposições

| Suposição | Status |
|---|---|
| Nome "Workshop Atacado Exponencial", 09/12/2026 19h Brasília, 1 hora, Meet https://meet.google.com/ckr-kina-vfy. | confirmada (dona, 04/12/2026) |
| Confirmações ficam no dash e comentam no ClickUp, sem virar lead. | confirmada (dona, cartão de decisão, 04/12/2026) |
| Lista na aba Workshops, não na aba Leads (não mexe no custo por lead). | confirmada (dona respondeu "Isso" ao desenho, 04/12/2026) |

## Perguntas em aberto

Nenhuma.

## Arquivos

- **Criar:** `migrations/0074_workshop_confirmacoes.sql` — tabela `workshop_confirmacoes` (uma linha por evento + e-mail).
- **Criar:** `functions/api/_workshop-confirmacao.js` — dados do evento, confirmar (valida, barra robô, grava, comenta no ClickUp) e listar.
- **Criar:** `functions/api/workshop-confirmacao.js` — POST público (confirmar) e GET com a chave do dash (lista).
- **Criar:** `src/pages/workshop-confirmacao.astro` — a página, no visual de `src/pages/agendar.astro`.
- **Modificar:** `public/dash/index.html` — bloco "Confirmações de presença" na aba Workshops.
- **Modificar:** `functions/api/conversion.js` — `/workshop-confirmacao` na lista de páginas reais do site (a trava de `tests/se-v6-ab.test.js` exige que toda página nova entre nela ou na lista de fora).
- **Criar:** `tests/workshop-confirmacao.test.js`

Reuso: `validarDadosAgendamento` (`_agenda-regras.js`), `registrarNoCrm` (`_agenda.js`), `padronizarTelefone`, `detectBot`, `detectBotPorIp`, `motivoBloqueio`.
