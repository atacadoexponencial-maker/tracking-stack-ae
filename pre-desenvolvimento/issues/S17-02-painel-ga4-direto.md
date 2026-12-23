# S17-02: Painel busca visitas, funil e produtos direto no GA4

**Tipo:** Série S17
**Spec:** spec-painel-sem-windsor.md (aprovada pela dona em 21/12/2026)
**Depende de:** nenhuma
**Risco:** sim: secret novo `GA4_SA_JSON` no projeto do painel (gravar antes do deploy, com o "pode" da dona)

## Descrição

As fontes `ga4`, `funil` e `produtos` do sync do painel deixam de chamar o Windsor. Um
módulo novo `painel/functions/api/sync/_ga4.js` entra com a conta de serviço
(`GA4_SA_JSON`, escopo `analytics.readonly`) e chama `runReport` da Data API do GA4 na
propriedade `clientes.ga4_property_id`. O caminho do Google Ads pelo Windsor é removido
(spec: fora do escopo, nenhum cliente usa).

## Critérios de aceite

- **CA-S17-07** (automática): Visitas. `ga4_diario` recebe dia, grupo de canais, origem e mídia da sessão, sessões, usuários, novos usuários, sessões engajadas, compras e receita.
- **CA-S17-08** (automática): Funil. `ga4_funil` recebe dia, sessões, carrinho, checkout, compras, usuários, novos, engajadas e receita.
- **CA-S17-09** (automática): Produtos. `ga4_produtos` recebe dia, produto, receita e quantidade.
- **CA-S17-10** (automática): Data do GA4 (`20261219`) vira `2026-12-19`.
- **CA-S17-11** (automática): Sem Windsor nas fontes do GA4 nem do Google Ads.
- **CA-S17-12** (manual): Conferência. Sessões, compras e receita por dia batem (até 1%) com o gravado pelo Windsor nos 30 dias antes de 20/12/2026.

## Perguntas em aberto

Nenhuma.
