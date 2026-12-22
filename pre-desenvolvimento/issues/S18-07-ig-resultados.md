# S18-07: Números de cada fluxo

**Tipo:** Spec
**Spec:** `pre-desenvolvimento/spec-manychat-proprio.md`
**Depende de:** S18-05
**Risco:** não

## Descrição

Os números que aparecem nos cartões e na lista de fluxos: quantos entraram, receberam, clicaram,
deram e-mail e viraram lead, por cartão e por fluxo, no período escolhido. Conta no servidor.

## Pronto quando

Os cartões do construtor mostram os números reais do fluxo.

## Critérios de aceite

- **CA-S18-34** (automática) — Por cartão. Dado envios e cliques registrados, quando o dash pede os números do fluxo, então recebe entrados, enviados e cliques por cartão no período.
- **CA-S18-35** (automática) — Viraram lead. Dado contatos do fluxo ligados a lead, quando os números são pedidos, então o total de leads vem certo e sem contar a mesma pessoa duas vezes.
- **CA-S18-36** (automática) — Sem dado é traço. Dado um cartão sem envios, quando os números são pedidos, então vem vazio (traço na tela), não zero.
- **CA-S18-37** (manual) — Números na tela batem com os registros.

## Suposições

Nenhuma.

## Perguntas em aberto

Nenhuma.

## Arquivos

- **Criar:** `functions/api/_ig-numeros.js`
- **Criar:** `functions/api/ig/numeros.js`
- **Modificar:** `public/dash/ig-fluxos.js`
- **Criar:** `tests/ig-numeros.test.js`
