# S17-01: Painel busca anúncios e criativos direto no Meta

**Tipo:** Série S17
**Spec:** spec-painel-sem-windsor.md (aprovada pela dona em 21/12/2026)
**Depende de:** nenhuma
**Risco:** sim: secret novo `META_ADS_TOKEN` no projeto do painel (gravar antes do deploy, com o "pode" da dona)

## Descrição

O sync do painel (`painel/functions/api/sync/_core.js`) deixa de chamar o Windsor para as
fontes `meta` e `criativos`. Um módulo novo `painel/functions/api/sync/_meta.js` lê a API
de insights do Meta (v22.0) na conta `clientes.meta_account_id`, com o token
`META_ADS_TOKEN`, e devolve as linhas no formato que o `_core.js` já grava.

## Pronto quando

O painel da UP volta a mostrar investimento e criativos, conferidos com o que o Windsor
gravou antes da queda.

## Critérios de aceite

- **CA-S17-01** (automática): Campanhas. Dado insights por campanha e dia, quando o sync roda, então `ads_diario` (fonte `meta`) recebe dia, campanha, gasto em centavos, impressões, cliques, compras (ação `purchase`) e valor das compras em centavos.
- **CA-S17-02** (automática): Criativos. Dado insights por anúncio e dia, quando o sync roda, então `criativos_diario` recebe gasto, alcance, frequência, impressões, cliques, compras, receita e a miniatura do criativo do anúncio.
- **CA-S17-03** (automática): Sem Windsor. Quando o sync do Meta roda, nenhuma chamada vai para `windsor.ai`.
- **CA-S17-04** (automática): Erro sem token. Dado que o Meta responde erro repetindo o token, quando o sync registra a falha, então o `sync_log` traz o erro sem o token, e as outras fontes rodam.
- **CA-S17-05** (automática): Paginação. Dado resposta com `paging.next`, todas as páginas são lidas.
- **CA-S17-06** (manual): Conferência. Gasto por dia da busca direta bate (até R$ 0,01) com o gravado pelo Windsor nos 30 dias antes de 20/12/2026.

## Suposições

| Suposição | Status |
|---|---|
| "Compras" do Windsor (`actions_purchase`) = ação `purchase` do Meta. | a confirmar na conferência CA-S17-06 |

## Perguntas em aberto

Nenhuma.
