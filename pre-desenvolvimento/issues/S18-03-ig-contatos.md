# S18-03: Contatos do Instagram

**Tipo:** Spec
**Spec:** `pre-desenvolvimento/spec-manychat-proprio.md`
**Depende de:** S18-01
**Risco:** sim (migration no D1)

## Descrição

Cada pessoa que interage vira um contato do Instagram: id da pessoa, usuário, nome, se segue o
perfil, etiquetas, campos (e-mail, telefone e outros), última mensagem (para a janela de 24 horas)
e se a automação está pausada porque a conversa passou para a equipe. Quando o e-mail ou o
telefone bate com um lead do site, o contato fica ligado a ele. Nada vai para o ClickUp
(decisão de 22/12), mas a ligação fica num ponto só para poder ser ligada depois.

## Pronto quando

Os contatos aparecem numa lista no dash com etiquetas e campos.

## Critérios de aceite

- **CA-S18-12** (automática) — Cria ou atualiza. Dado um evento de uma pessoa nova, quando é processado, então cria o contato; de uma pessoa conhecida, atualiza usuário e última mensagem sem duplicar.
- **CA-S18-13** (automática) — Etiquetas e campos. Dado um pedido de colocar ou tirar etiqueta e gravar campo, quando é aplicado, então o contato reflete a mudança, sem etiqueta repetida.
- **CA-S18-14** (automática) — Ligação com lead. Dado e-mail ou telefone igual ao de um lead, quando é gravado, então o contato guarda a ligação; nenhum card é criado no ClickUp.
- **CA-S18-15** (automática) — Segue o perfil. Dado o perfil da pessoa pela API oficial, quando é consultado, então guarda se segue o perfil e quando foi conferido.
- **CA-S18-16** (automática) — Lista no dash. Dado contatos gravados, quando o dash pede com a chave, então recebe a lista com busca por usuário ou etiqueta; sem a chave, 401.

## Suposições

| Suposição | Status |
|---|---|
| Contato do Instagram não vai ao ClickUp por enquanto. | confirmada (dona, 22/12/2026) |

## Perguntas em aberto

Nenhuma.

## Arquivos

- **Criar:** `migrations/0077_ig_contatos.sql`
- **Criar:** `functions/api/_ig-contatos.js`
- **Criar:** `functions/api/ig/contatos.js`
- **Criar:** `tests/ig-contatos.test.js`
