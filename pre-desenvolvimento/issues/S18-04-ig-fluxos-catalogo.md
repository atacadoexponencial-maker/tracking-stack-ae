# S18-04: Fluxos do Instagram: catálogo, rascunho e publicar

**Tipo:** Spec
**Spec:** `pre-desenvolvimento/spec-manychat-proprio.md`
**Depende de:** S18-03
**Risco:** sim (migration no D1)

## Descrição

Guarda os fluxos do Instagram como quadro (cartões e ligações), no mesmo jeito do fluxo de e-mail
(`_email-fluxos.js`): rascunho com versão, conferência da estrutura e lista do que impede publicar.
Catálogo de cartões. Gatilhos: comentou (post, reels ou anúncio, com palavras-chave), palavra no
direct, respondeu story, mencionou em story e boas-vindas (primeira mensagem). Passos: mandar
direct, responder no comentário, pedir e-mail ou telefone, colocar ou tirar etiqueta, passar para
a equipe, esperar. Decisões: segue o perfil?, clicou no botão?, tem etiqueta?.

## Pronto quando

Um fluxo montado pela API é salvo, aponta o que falta e só publica sem pendências.

## Critérios de aceite

- **CA-S18-17** (automática) — Salvar rascunho com versão. Dado duas abas salvando o mesmo fluxo, quando a segunda chega com versão velha, então é recusada com aviso.
- **CA-S18-18** (automática) — Pendências. Dado um cartão de direct sem texto, um gatilho sem palavra ou uma decisão com saída solta, quando o fluxo é conferido, então a lista de pendências aponta cada um.
- **CA-S18-19** (automática) — Publicar. Dado um fluxo sem pendências, quando é publicado, então vira a versão ativa; com pendências, recusa.
- **CA-S18-20** (automática) — Palavra-chave disputada. Dado dois fluxos ativos com a mesma palavra no mesmo post, quando o segundo é publicado, então avisa o conflito.
- **CA-S18-21** (automática) — Catálogo aberto. Dado um tipo de cartão novo no catálogo, quando é usado, então funciona sem mexer no resto (preparado para o WhatsApp depois).

## Suposições

Nenhuma.

## Perguntas em aberto

Nenhuma.

## Arquivos

- **Criar:** `migrations/0078_ig_fluxos.sql`
- **Criar:** `functions/api/_ig-fluxos.js`
- **Criar:** `functions/api/ig/fluxos.js`
- **Criar:** `tests/ig-fluxos.test.js`
