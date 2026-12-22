# S18-06: Tela do construtor de fluxos no dash

**Tipo:** Spec
**Spec:** `pre-desenvolvimento/spec-manychat-proprio.md`
**Depende de:** S18-04
**Risco:** não

## Descrição

Tela no app Marketing do dash, no visual do protótipo aprovado em 22/12
(`public/prototipos/construtor-instagram.html`): paleta à esquerda (Quando, Fazer, Decidir),
quadro com cartões arrastáveis ligados por setas, zoom e centralizar, painel de edição à direita e
aba "Prévia no celular" com a conversa animada. Lista de fluxos com ativo ou pausado. Salva
rascunho e publica pela API da S18-04. A tela não decide nada: pendências e regras vêm do servidor.

## Pronto quando

A dona monta, edita e publica um fluxo pela tela, igual ao protótipo.

## Critérios de aceite

- **CA-S18-29** (manual) — Visual do protótipo. Dado a tela aberta a 1440 px e no celular, quando a dona compara com o protótipo aprovado, então o visual é o mesmo.
- **CA-S18-30** (manual) — Montar e ligar. Dado o quadro, quando ela puxa um cartão da paleta e liga a outro, então a seta aparece e o rascunho é salvo.
- **CA-S18-31** (manual) — Pendências do servidor. Dado um cartão incompleto, quando ela tenta publicar, então vê a lista de pendências vinda do servidor e o cartão destacado.
- **CA-S18-32** (manual) — Prévia no celular. Dado um fluxo com direct e botão, quando ela abre a prévia, então vê a conversa como no Instagram.
- **CA-S18-33** (manual) — Passa pelo crítico de design antes de ir ao ar.

## Suposições

| Suposição | Status |
|---|---|
| Visual = protótipo de 22/12. | confirmada (dona: "Aprovado!", 22/12/2026) |

## Perguntas em aberto

Nenhuma.

## Arquivos

- **Criar:** `public/dash/ig-fluxos.js`
- **Modificar:** `public/dash/index.html` (entrada no app Marketing)
