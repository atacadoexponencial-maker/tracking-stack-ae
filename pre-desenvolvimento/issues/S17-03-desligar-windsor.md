# S17-03: Desligar o Windsor de vez

**Tipo:** Série S17
**Spec:** spec-painel-sem-windsor.md (aprovada pela dona em 21/12/2026)
**Depende de:** S17-01, S17-02 no ar e conferidas
**Risco:** sim: apaga secrets de produção (`WINDSOR_API_KEY`, `WINDSOR_META_ACCOUNT`); pedir o "pode" da dona

## Descrição

O site do Atacado perde a reserva do Windsor em `functions/api/sync/meta-ads.js`, o
painel de credenciais deixa de listar o Windsor, README do painel e documentação deixam
de citá-lo, e os secrets do Windsor são apagados dos dois projetos.

## Critérios de aceite

- **CA-S17-13** (automática): o sync de investimento do site só chama o Meta; falha do Meta vira erro no `sync_log`.
- **CA-S17-14** (automática): o catálogo de credenciais não tem mais `WINDSOR_*`.
- **CA-S17-15** (manual): conferência de gasto do site continua batendo com o Meta.

## Perguntas em aberto

Nenhuma.
