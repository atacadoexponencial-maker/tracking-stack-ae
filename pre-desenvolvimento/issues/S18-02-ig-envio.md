# S18-02: Mandar direct, resposta privada e resposta pública

**Tipo:** Spec
**Spec:** `pre-desenvolvimento/spec-manychat-proprio.md`
**Depende de:** S18-01
**Risco:** sim (secret novo IG_PAGE_TOKEN, token da página do Felipe)

## Descrição

Módulo único de envio para o Instagram pela API oficial: resposta privada a um comentário, direct
com texto, botões e respostas rápidas, e resposta pública no comentário (sorteando uma das
variações). Antes de mandar, confere as regras da Meta: uma resposta privada por comentário em até
7 dias, direct só até 24 horas depois da última mensagem da pessoa, mensagem de até 1.000 bytes e
limite de 750 respostas a comentários por hora. Todo envio fica registrado.

## Pronto quando

Um teste manual manda um direct de verdade para uma conta de teste e o envio aparece registrado.

## Critérios de aceite

- **CA-S18-06** (automática) — Resposta privada. Dado um comentário recebido há menos de 7 dias e ainda sem resposta privada, quando o envio é pedido, então chama a API oficial com o id do comentário e registra o envio; com 7 dias ou mais, ou já respondido, recusa sem chamar a Meta.
- **CA-S18-07** (automática) — Janela de 24 horas. Dado um contato cuja última mensagem tem mais de 24 horas, quando um direct é pedido, então recusa com o motivo "fora da janela" sem chamar a Meta.
- **CA-S18-08** (automática) — Tamanho e botões. Dado um texto acima de 1.000 bytes ou mais botões que o permitido, quando o envio é pedido, então recusa com o motivo; dentro do limite, monta a mensagem com os botões.
- **CA-S18-09** (automática) — Resposta pública. Dado uma lista de variações, quando a resposta pública é pedida, então sorteia uma e responde no comentário, registrando qual saiu.
- **CA-S18-10** (automática) — Limite por hora. Dado 750 respostas a comentários na última hora, quando chega mais uma, então fica na fila para depois, não é perdida.
- **CA-S18-11** (automática) — Erro da Meta. Dado um erro da API, quando acontece, então o envio fica registrado como erro com a mensagem, sem token no registro.

## Suposições

| Suposição | Status |
|---|---|
| Limites: 7 dias, 24 horas, 1.000 bytes, 750 por hora. | pesquisa de 22/12; reconferir na documentação oficial no plano |

## Perguntas em aberto

Nenhuma.

## Arquivos

- **Criar:** `migrations/0076_ig_envios.sql`
- **Criar:** `functions/api/_ig-envio.js`
- **Modificar:** `functions/api/_credenciais.js` (IG_PAGE_TOKEN e IG_CONTA_ID, o id da conta fica em secret porque o repo é público)
- **Criar:** `tests/ig-envio.test.js`
