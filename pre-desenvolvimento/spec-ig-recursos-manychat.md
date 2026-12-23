# Spec: recursos que faltam para os funis do ManyChat (Instagram)

Status: APROVADA pela Marcelle em 23/12/2026 ("aprovado").
Série: S19. Complementa `spec-manychat-proprio.md` (S18, no ar).

## Por quê

Em 23/12/2026, os 15 funis ativos do ManyChat foram montados como rascunho no construtor
(21 fluxos). Seis recursos usados por eles ainda não existem. Sem eles, os funis ficam
diferentes do que o lead recebe hoje, ou não dá para medir o clique.

## O que entra

1. **Link que anota o clique.** Todo botão com link passa a apontar para um endereço nosso
   (`atacadoexponencial.com/ir/<código>`). Esse endereço grava o clique e leva a pessoa
   na hora ao destino original. O código é aleatório e não expõe quem é a pessoa nem o
   destino.
2. **Etiqueta e próximo passo no clique.** Um botão com link pode colocar uma etiqueta e
   seguir para um próximo passo quando a pessoa clica, como a etiqueta
   clicou-consultoria-gratuita.
3. **Condição "clicou no link?".** Esse cartão de decisão tem as saídas sim e não. Por
   exemplo: depois de esperar 10 minutos, o "deu certo?" vai só para quem não clicou.
4. **Imagem na mensagem.** Com imagem, a mensagem vira um cartão (generic template da
   Meta) com a imagem, um texto curto de até 80 caracteres e até 3 botões, tudo numa
   mensagem só. Assim também cabe na resposta privada, que permite uma única mensagem. A
   imagem fica na mesma biblioteca de imagens dos e-mails (JPG ou PNG de até 1 MB), e a
   biblioteca não deixa apagar imagem que algum fluxo esteja usando.
5. **Nome da pessoa no texto.** No texto, `{nome}` vira o primeiro nome do perfil da
   pessoa. Sem nome no perfil, vira o @usuario. Sem os dois, a palavra some sem deixar
   espaço sobrando.
6. **Espera em segundos.** A espera aceita de 1 segundo a 23 horas. Esperas de até 20
   segundos rodam na hora. As mais longas ficam para a rodada de cada minuto, como hoje.
7. **Coração automático.** Opção no gatilho de resposta a story: o sistema reage com ❤️ à
   mensagem da pessoa (`sender_action: react`, `reaction: love`).
8. **Escolher o post na lista.** No gatilho de comentário, o construtor mostra os posts e
   reels recentes do @felipesantosae, com miniatura e legenda, para clicar, em vez de
   pedir o id.

## O que não entra

- Mandar mensagem mais de 24 horas depois da última mensagem da pessoa. A regra é da Meta.
- Vídeo, áudio, carrossel e figurinha.
- Clique de quem abre o link fora do direct, porque o encaminhado conta como clique da
  mesma pessoa.

## Critérios de aceite

- CA-S19-01: clicar no botão com link grava o clique e redireciona para o destino em uma
  única ida. Um código que não existe leva à página inicial.
- CA-S19-02: com etiqueta configurada, o clique coloca a etiqueta e segue o fluxo uma vez
  só, mesmo com dois cliques.
- CA-S19-03: a condição "clicou no link?" dá sim para quem clicou e não para quem não
  clicou.
- CA-S19-04: a mensagem com imagem sai como cartão com a imagem, o texto e os botões.
  Texto acima de 80 caracteres vira pendência. Imagem acima de 1 MB ou fora de JPG/PNG é
  recusada no envio do arquivo.
- CA-S19-05: `{nome}` vira o primeiro nome, depois o @usuario e por último nada.
- CA-S19-06: uma espera de 3 segundos manda a mensagem seguinte cerca de 3 segundos
  depois, sem esperar o cron.
- CA-S19-07: com o coração ligado, a resposta a story recebe ❤️. Com ele desligado, não
  recebe.
- CA-S19-08: o gatilho de comentário mostra os posts recentes com miniatura e grava o id
  do post escolhido.
- CA-S19-09: os números do cartão de mensagem mostram os cliques de link (S18-07).

## Depois de pronto

Atualizar os rascunhos dos 21 fluxos com os recursos: imagens dos Criativos e do
Instagram da marca (a Marcelle manda), pausas de 2 a 10 segundos, `{nome}` no Workshop,
coração nos stories, lembrete só para quem não clicou e posts específicos dos Criativos.
Nada é ativado sem ela pedir.
