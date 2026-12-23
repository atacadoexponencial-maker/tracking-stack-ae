# Spec: contatos do Instagram e telas separadas no dash

Status: APROVADA pela Marcelle em 23/12/2026 ("pode").
Série: S21. Usa os contatos (S18-03), os comentários (S20) e o motor (S18-05).

## O que entra

1. **Comentários numa tela própria.** O menu de Marketing ganha o item "Comentários do
   Instagram", e a aba sai de dentro da Automação, que volta a mostrar só os fluxos.
2. **Contatos do Instagram**, também no menu de Marketing: lista de quem já interagiu
   com o @felipesantosae, com busca por @ ou nome.
3. **Ficha do contato:** e-mail, telefone, se segue o Felipe, última mensagem,
   etiquetas, comentários e fluxos por onde a pessoa passou.
4. **Enviar automação:** escolhe um fluxo ativo e a pessoa recebe desde o começo, como
   se tivesse disparado o gatilho. Segue a regra da Meta:
   - com mensagem da pessoa nas últimas 24 horas, o fluxo sai pelo direct;
   - sem mensagem, mas com comentário dela de até 7 dias ainda sem resposta privada,
     a primeira mensagem sai como resposta a esse comentário, e o resto continua
     quando ela responder ou tocar num botão;
   - fora disso, o botão fica desligado e a tela explica o motivo.
   Só fluxo ativo pode ser enviado, porque botões e esperas dependem do fluxo ligado.
5. **Etiquetas pela ficha** (colocar e tirar), e **equipe assume / devolver para a
   automação**.

## Critérios de aceite

- CA-S21-01: a ficha traz o contato, os comentários, os fluxos e se dá para enviar.
- CA-S21-02: com mensagem nas últimas 24 horas, o fluxo sai pelo direct e a pessoa
  passa a aparecer nele.
- CA-S21-03: só com comentário de até 7 dias, a primeira mensagem vai como resposta
  ao comentário; o mesmo comentário não serve duas vezes.
- CA-S21-04: fora dos prazos, ou com a conversa com a equipe, não envia e explica.
- CA-S21-05: fluxo em rascunho ou pausado não pode ser enviado.
- CA-S21-06: dá para colocar e tirar etiqueta pela ficha; sem a chave do dash, nada.
