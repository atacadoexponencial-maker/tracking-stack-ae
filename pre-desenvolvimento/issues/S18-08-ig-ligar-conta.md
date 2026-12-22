# S18-08: Ligar o app no Instagram do Felipe

**Tipo:** Spec
**Spec:** `pre-desenvolvimento/spec-manychat-proprio.md`
**Depende de:** S18-01
**Risco:** sim (configuração externa na Meta; secrets no Pages)

## Descrição

Assinar o app da Meta nos eventos do Instagram do @felipesantosae (comentários, mensagens,
stories, botões) apontando para a rota da S18-01, gerar o token da página e gravar os secrets.
Feito pela API oficial com as chaves que já temos; o que só der pelo painel da Meta vira passo a
passo para a dona. O ManyChat continua ligado em paralelo: cada fluxo novo só é ativado aqui
depois de desligado lá, para a pessoa não receber duas respostas.

## Pronto quando

Um comentário real chega na rota e um direct de teste sai pela conta do Felipe.

## Critérios de aceite

- **CA-S18-38** (manual) — Assinatura feita. Dado o app, quando conferido na API, então está assinado nos campos de comentários e mensagens do Instagram do Felipe.
- **CA-S18-39** (manual) — Evento real chega (fecha também a CA-S18-05).
- **CA-S18-40** (manual) — Sem resposta dupla. Dado um fluxo ativo no ManyChat, quando o mesmo gatilho existe aqui, então só um dos dois fica ligado, e a dona confirma qual.

## Suposições

| Suposição | Status |
|---|---|
| App só para conta própria dispensa App Review. | documentação oficial, 22/12/2026 |

## Perguntas em aberto

Nenhuma.

## Arquivos

- Nenhum arquivo de código (configuração externa e secrets).
