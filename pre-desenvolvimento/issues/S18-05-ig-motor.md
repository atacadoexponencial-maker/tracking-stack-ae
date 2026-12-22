# S18-05: Motor: o evento entra, o fluxo responde

**Tipo:** Spec
**Spec:** `pre-desenvolvimento/spec-manychat-proprio.md`
**Depende de:** S18-01, S18-02, S18-03, S18-04 (e corpos reais da S18-01)
**Risco:** sim (migration no D1: pessoas em fluxo; cron novo na VPS para as esperas)

## Descrição

Quando um evento chega, o motor acha o fluxo ativo cujo gatilho casa (post, palavra-chave sem
diferença de maiúscula e acento), põe a pessoa no fluxo e anda os passos na hora até chegar numa
espera: clique em botão, resposta com e-mail ou telefone, ou tempo. Um clique ou resposta retoma
de onde parou; a rodada do cron retoma as esperas de tempo. Conversa passada para a equipe pausa
a automação. Desenhado sobre corpos reais gravados na S18-01.

## Pronto quando

Comentar a palavra num post de teste dispara a resposta pública e o direct, e tocar no botão
segue o fluxo.

## Critérios de aceite

- **CA-S18-22** (automática) — Gatilho casa. Dado um comentário "Quero o GUIA!" num post com fluxo ativo da palavra "guia", quando é processado, então a pessoa entra no fluxo; sem palavra que case, nada acontece.
- **CA-S18-23** (automática) — Anda até a espera. Dado um fluxo comentário → resposta pública → direct com botão, quando a pessoa entra, então os dois envios saem na ordem e ela fica esperando o clique.
- **CA-S18-24** (automática) — Retoma no clique. Dado alguém esperando o botão, quando o evento do clique chega, então segue pela saída certa; na decisão "segue o perfil?", vai para sim ou não conforme a consulta.
- **CA-S18-25** (automática) — Pedir e-mail. Dado o passo pedir e-mail, quando a pessoa responde um e-mail válido, então grava no contato e segue; inválido, pede de novo uma vez.
- **CA-S18-26** (automática) — Esperas de tempo. Dado alguém numa espera de 1 hora, quando o cron roda depois da hora, então segue; antes, continua esperando.
- **CA-S18-27** (automática) — Pausa pela equipe. Dado um contato passado para a equipe, quando chega um evento, então nenhuma automação responde até a pausa sair.
- **CA-S18-28** (automática) — Mesmo evento duas vezes. Dado um evento reentregue, quando é processado, então não manda nada em dobro.

## Suposições

| Suposição | Status |
|---|---|
| Formato dos eventos de comentário, direct, story e botão. | a confirmar com corpos reais da S18-01 antes do plano |

## Perguntas em aberto

Nenhuma.

## Arquivos

- **Criar:** `migrations/0079_ig_fluxo_pessoas.sql`
- **Criar:** `functions/api/_ig-motor.js`
- **Criar:** `functions/api/sync/ig-fluxos.js` (rodada do cron)
- **Modificar:** `functions/api/webhooks/instagram.js` (chama o motor depois de gravar)
- **Criar:** `tests/ig-motor.test.js`
