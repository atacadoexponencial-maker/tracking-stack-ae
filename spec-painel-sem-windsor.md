# Spec: Painel de clientes sem Windsor

> série: S17

## Visão Geral

**O que faz.** O painel de clientes (`painel/`) deixa de buscar dados pelo Windsor.ai e
passa a buscar direto na fonte: anúncios e criativos na API do Meta, visitas, funil e
produtos na API do Google Analytics 4. Depois disso, o site do Atacado perde a reserva do
Windsor e as chaves dele são apagadas, para a assinatura poder ser cancelada.

**Para quem.** Para a equipe da Seteads e para o cliente que abre o painel (hoje só a UP
Semijoias). O que eles veem não muda: as mesmas telas e os mesmos números, só a origem
muda.

**Qual problema resolve.** Em 20/12/2026 a conexão do Facebook no Windsor caiu (é a
segunda vez; a primeira durou 17 dias, de 24/07 a 10/08). O painel da UP ficou sem
investimento e sem criativos desde então. O site do Atacado já foi migrado (PR #75); o
painel é o último lugar que depende do Windsor.

**Princípios:**

- **O cliente não percebe a troca.** Telas, tabelas do banco e regras de cálculo ficam
  iguais. Muda só quem busca o dado.
- **Conferido antes de trocar.** Antes de ligar a busca direta, os números dela são
  comparados com os que o Windsor gravou nos últimos 30 dias. Só sobe se baterem.
- **Uma credencial por fonte, sem vencimento.** Meta: token de usuário do sistema.
  Google: conta de serviço. Nenhuma das duas cai quando alguém troca a senha.
- **Falha aparece.** Cada fonte continua registrando sucesso ou erro no `sync_log` do
  painel, com a mensagem do Meta ou do Google, nunca com o token.

---

## O que muda

### 1. Meta: anúncios e criativos

**Hoje:** Windsor, conector `facebook`, por campanha (gasto, impressões, cliques, compras,
receita) e por anúncio (o mesmo mais alcance, frequência e miniatura).

**Depois:** API de insights do Meta, na conta de anúncios cadastrada no cliente
(`clientes.meta_account_id`):

- **Por campanha** (`ads_diario`, fonte `meta`): dia, campanha, gasto, impressões,
  cliques, compras (ação `purchase`) e valor das compras.
- **Por anúncio** (`criativos_diario`): dia, anúncio, gasto, alcance, frequência,
  impressões, cliques, compras e valor. A miniatura vem do criativo do anúncio (uma
  consulta a mais, por anúncio que teve gasto no período).

**Credencial:** token de usuário do sistema do Business Manager da Seteads, gravado no
projeto do painel como secret novo `META_ADS_TOKEN`. Pode ser o mesmo token que o Argo e
o site do Atacado já usam, desde que ele ganhe acesso à conta da UP (passo da Marcelle,
abaixo).

### 2. Google Analytics 4: visitas, funil e produtos

**Hoje:** Windsor, conector `googleanalytics4`.

**Depois:** API de dados do GA4 (Data API, `runReport`), na propriedade cadastrada no
cliente (`clientes.ga4_property_id`), com os mesmos recortes de hoje:

- **Visitas** (`ga4_diario`): dia, grupo de canais, origem e mídia da sessão; sessões,
  usuários, novos usuários, sessões engajadas, compras e receita.
- **Funil** (`ga4_funil`): dia; sessões, adições ao carrinho, checkouts, compras,
  usuários, novos usuários, sessões engajadas e receita.
- **Produtos** (`ga4_produtos`): dia e produto; receita e quantidade vendida.

**Credencial:** conta de serviço do Google, gravada no projeto do painel como secret novo
`GA4_SA_JSON`. O cliente adiciona o e-mail dessa conta como **Leitor** na propriedade
do GA4 dele. A conta de serviço que o site já usa na Agenda pode ser reaproveitada
(basta ativar a API de dados do GA4 no projeto do Google dela), sem criar outra.

### 3. Google Ads

O painel tem o caminho do Google Ads pelo Windsor, mas nenhum cliente usa (a UP não tem
conta de Google Ads cadastrada). **Fica fora desta spec.** O caminho do Windsor para o
Google Ads é removido; se um cliente precisar no futuro, entra numa spec própria pela API
do Google Ads, que o site do Atacado já tem credencial.

### 4. Recuperação dos dias parados

Depois de no ar, o painel puxa de novo de 21/11/2026 até o dia, para cobrir o buraco
desde 20/12 e corrigir ajustes de atribuição do mês.

### 5. Desligar o Windsor de vez

Com o painel migrado e conferido:

- O site do Atacado perde a reserva do Windsor em `functions/api/sync/meta-ads.js` (passa
  a ser só Meta direto) e o painel de credenciais deixa de listar o Windsor.
- Os secrets `WINDSOR_API_KEY` e `WINDSOR_META_ACCOUNT` são apagados dos dois projetos.
- O README do painel e a documentação deixam de citar o Windsor.
- A Marcelle cancela a assinatura.

---

## Passos da Marcelle (fora do código)

1. **Meta:** no Business Manager da UP Semijoias, compartilhar a conta de anúncios da UP
   com o Business Manager da Seteads (como parceiro, com permissão de ver desempenho) e,
   no Business Manager da Seteads, dar ao usuário do sistema acesso a essa conta. O agente
   guia tela por tela.
2. **Google:** na propriedade GA4 da UP, adicionar o e-mail da conta de serviço como
   Leitor. O agente passa o e-mail e o caminho.
3. **Secrets do painel:** gravar `META_ADS_TOKEN` e `GA4_SA_JSON` no projeto do painel
   (o agente faz, com o "pode" dela, porque é credencial nova).
4. **Validar no painel no ar** que os números da UP voltaram.
5. **Cancelar o Windsor** só depois do item 5 da seção anterior.

---

## Critérios de aceite

1. O sync do painel não chama nenhum endereço do Windsor.
2. Meta por campanha e por anúncio gravam nas mesmas tabelas e colunas de hoje.
3. GA4 visitas, funil e produtos gravam nas mesmas tabelas e colunas de hoje.
4. **Conferência:** nos 30 dias anteriores a 20/12, o gasto por dia da busca direta bate
   com o que o Windsor gravou (diferença de até R$ 0,01 por dia), e sessões, compras e
   receita do GA4 batem por dia (diferença de até 1%, pela amostragem do GA4). Diferença
   maior trava a subida e é explicada para a Marcelle.
5. Erro do Meta ou do Google fica no `sync_log` do painel com a mensagem, nunca com o
   token ou a chave.
6. Falha numa fonte não impede as outras (como hoje).
7. Os dias de 21/11/2026 até a subida estão preenchidos.
8. O site do Atacado não tem mais caminho pelo Windsor e continua com a conferência de
   gasto do PR #75 batendo.
9. Nenhuma credencial em arquivo do repositório.

---

## Fora do escopo

- Google Ads no painel.
- Mudar telas, cálculos ou métricas do painel.
- Clientes novos no painel.
- Alerta de sync quebrado no painel (pode virar spec própria).

## Decisões em aberto

1. **Conta de serviço do Google:** reaproveitar a da Agenda (recomendado, menos coisa para
   manter) ou criar uma só para o painel.
2. **Token do Meta no painel:** reaproveitar o do Argo (recomendado) ou gerar um usuário
   do sistema só para o painel.
