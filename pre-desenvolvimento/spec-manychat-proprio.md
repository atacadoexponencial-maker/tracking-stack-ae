# Spec: automação de Instagram própria (sair do ManyChat)

> série: S18

Status: APROVADA pela Marcelle em 22/12/2026 ("pode seguir").

## Objetivo

Substituir o ManyChat por automação própria no dash, usando só a API oficial da Meta,
aproveitando o construtor de fluxos que já existe no e-mail (gatilhos, desvios, espera).

## Etapas

### Etapa 1: Instagram (esta spec)

1. **Comentário vira direct.** Alguém comenta em post, reels ou anúncio do @felipesantosae
   (com palavra-chave opcional) e recebe uma mensagem no direct. Opcional: resposta pública
   no comentário.
2. **Palavra-chave no direct.** A pessoa escreve uma palavra e recebe a resposta do fluxo.
3. **Novas etapas no construtor de fluxos:** gatilhos "comentou" e "mandou direct"; ação
   "mandar direct" (texto e botão com link); a mesma espera e os mesmos desvios do e-mail.
4. **Contato único:** quem interage no Instagram vira contato no dash, ligado ao lead quando
   houver e-mail ou telefone em comum. Link com UTM para medir no funil.
5. **Resultados no dash:** quantos comentaram, receberam, clicaram e viraram lead, por fluxo.

**Decidido 22/12: paridade com o ManyChat no Instagram.** Entram também: resposta pública
automática no comentário (variações sorteadas), gatilho por resposta a story e por menção
em story, mensagem de boas-vindas, botões e respostas rápidas, pedir e-mail/telefone na
conversa, etiquetas e campos do contato, condição "segue o perfil", passar a conversa para
uma pessoa (pausa a automação). Conferir cada uma na documentação oficial antes do desenho.

**Construtor visual (pedido dela):** quadro bonito estilo ManyChat, cartões ligados por
setas, prévia da mensagem como aparece no celular. Passa por skill de design e protótipo
aprovado por ela antes do código.

Fluxos ativos hoje no ManyChat: ela manda depois; não trava a spec.

### Etapa 2: WhatsApp (spec separada, depois)

O que o ManyChat faz hoje no WhatsApp (tag dos formulários, mensagem para entrar no grupo,
avisos da agenda, disparos por tag) só sai do ManyChat com a API oficial do WhatsApp da Meta
(Cloud API), que cobra por conversa e pede modelos aprovados. Até lá, o ManyChat continua
fazendo isso e nada que funciona hoje é desligado.

## Regras da Meta que limitam o desenho

- Uma resposta privada por comentário, em até 7 dias depois do comentário.
- Depois da última mensagem da pessoa, só se responde por 24 horas. Não se puxa conversa
  com quem nunca escreveu.
- Mensagem de até 1.000 bytes; limite de 750 respostas a comentários por hora por conta.
- App só para conta própria: acesso padrão, sem App Review da Meta.

## O que já temos

- Chave da Meta com permissão de comentários e de mensagens do Instagram (conferido
  22/12). Falta confirmar que ela enxerga a conta do Felipe.
- Construtor de fluxos e motor de acontecimentos do e-mail.

## Fora desta spec

WhatsApp, Messenger, disparo em massa no direct (proibido pela Meta), IA conversando
sozinha.

## Perguntas para ela

1. Quais fluxos do ManyChat no Instagram estão ativos hoje e precisam vir primeiro?
2. ~~Resposta pública?~~ Decidido 22/12: entra (paridade com o ManyChat).
3. ~~Lead do Instagram vai para o ClickUp?~~ Decidido 22/12: NÃO. Contato do Instagram fica
   só no dash; não cria card no ClickUp. É "por enquanto": pode mudar depois, então o
   desenho deve permitir ligar o envio ao ClickUp mais tarde sem refazer nada.
