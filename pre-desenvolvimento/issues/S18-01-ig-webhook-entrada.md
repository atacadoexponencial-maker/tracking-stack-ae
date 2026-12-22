# S18-01: Porta de entrada do Instagram (webhook da Meta)

**Tipo:** Spec
**Spec:** `pre-desenvolvimento/spec-manychat-proprio.md`
**Depende de:** nenhuma
**Risco:** sim (migration no D1: tabela de eventos; secret novo IG_WEBHOOK_VERIFY_TOKEN; usa META_APP_SECRET no Pages)

## Descrição

Rota `/api/webhooks/instagram` que a Meta chama quando alguém comenta, manda direct, responde ou
menciona em story, ou toca num botão. O GET responde a verificação da Meta. O POST confere a
assinatura `X-Hub-Signature-256` com o segredo do app, grava o corpo cru numa tabela de eventos
(sem repetir o mesmo evento) e responde 200 rápido. Nada é respondido ainda: esta issue só recebe
e guarda, para termos corpos reais antes de desenhar o motor.

## Pronto quando

Um comentário real no Instagram do Felipe aparece gravado na tabela de eventos.

## Critérios de aceite

- **CA-S18-01** (automática) — Verificação. Dado `hub.mode=subscribe` e `hub.verify_token` igual ao secret, quando a Meta faz o GET, então responde 200 com o `hub.challenge`; token errado ou ausente, 403.
- **CA-S18-02** (automática) — Assinatura. Dado um POST com `X-Hub-Signature-256` que não bate com o HMAC-SHA256 do corpo usando o segredo do app, quando chega, então responde 401 e não grava nada.
- **CA-S18-03** (automática) — Grava o evento. Dado um POST assinado, quando chega, então cada item de `entry[].changes[]` e `entry[].messaging[]` vira uma linha (conta, campo, id do evento, corpo cru, recebido_em) e a resposta é 200.
- **CA-S18-04** (automática) — Sem repetição. Dado o mesmo evento entregue duas vezes (a Meta reentrega), quando chega, então continua uma linha só.
- **CA-S18-05** (manual) — Corpo real. Dado o app assinado no Instagram do Felipe (S18-08), quando alguém comenta, então o evento aparece na tabela e o corpo é guardado como amostra para as próximas issues.

## Suposições

| Suposição | Status |
|---|---|
| A Meta reentrega eventos e pede 200 rápido. | a confirmar na documentação oficial no plano |
| Formato exato dos corpos: não supor; o motor (S18-05) só é desenhado sobre corpos reais desta issue. | regra do projeto |

## Perguntas em aberto

Nenhuma.

## Arquivos

- **Criar:** `migrations/0075_ig_eventos.sql`
- **Criar:** `functions/api/webhooks/instagram.js`
- **Criar:** `functions/api/_ig-webhook.js` (assinatura, separação dos itens, gravação)
- **Modificar:** `functions/api/_credenciais.js` (IG_WEBHOOK_VERIFY_TOKEN e META_APP_SECRET no catálogo)
- **Criar:** `tests/ig-webhook.test.js`
