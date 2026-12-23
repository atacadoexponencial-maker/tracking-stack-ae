# Spec: caixa de comentários do Instagram no dash

Status: APROVADA pela Marcelle em 23/12/2026 ("pode fazer").
Série: S20. Usa o que a S18/S19 já recebe (`ig_eventos`, campo comments) e já envia
(`_ig-envio.js`: resposta pública e resposta privada).

## Por quê

Acompanhar os comentários é trabalho do marketing. Hoje o sistema recebe todos os
comentários do @felipesantosae, mas eles não aparecem em lugar nenhum. A equipe
precisa ver os comentários, saber quais já foram respondidos e responder dali mesmo.
O social selling fica com o comercial, no CRM novo, que é outra etapa.

## O que entra

1. **Lista de comentários** dentro de Marketing > Automação do Instagram, numa aba
   "Comentários", do mais novo para o mais antigo. Cada comentário mostra a pessoa, o
   texto, o post (com miniatura), a hora e se foi feito em anúncio.
2. **Situação de cada comentário:** "pegou o funil X", "respondido" (pelo ManyChat, pela
   equipe ou pelo sistema) ou "sem resposta". Filtros por situação e por post.
3. **Responder em público** por ali: a resposta aparece embaixo do comentário, no
   Instagram.
4. **Responder no direct** (resposta privada): uma por comentário, em até 7 dias. É regra
   da Meta.
5. **Ignorar respostas entre seguidores nos funis.** Uma resposta ao comentário de outra
   pessoa não dispara funil. Na lista, ela aparece agrupada com o comentário original.
6. **Ocultar comentário** (spam ou ofensa), pela API oficial.

## O que não entra

- O direct completo, com a conversa inteira da pessoa: fica para o CRM.
- Comentários antigos, anteriores a 22/12/2026, quando o sistema começou a receber.
- Apagar comentário de outras pessoas.

## Critérios de aceite

- CA-S20-01: um comentário novo aparece na lista em até 1 minuto, com o post e a hora.
- CA-S20-02: um comentário que o ManyChat ou a equipe já respondeu aparece como
  "respondido".
- CA-S20-03: uma resposta pública enviada pela lista aparece no Instagram e marca o
  comentário como respondido.
- CA-S20-04: a resposta no direct sai uma vez só. Depois de 7 dias, o botão some e a tela
  explica o motivo.
- CA-S20-05: uma resposta entre seguidores com palavra de gatilho não dispara funil.
- CA-S20-06: ocultar tira o comentário do Instagram e marca "oculto" na lista.
- CA-S20-07: sem a chave do dash, nada é listado nem enviado.
