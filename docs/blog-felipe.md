# Blog do site do Felipe (felipesantosae.com.br/blog/)

HTML puro, como o resto de `site-felipe/`. Sem build: cada artigo é uma pasta com `index.html`.

## O que existe

| Arquivo | Para quê |
|---|---|
| `site-felipe/blog/index.html` | Listagem. Hoje mostra o estado vazio e está em `noindex`. |
| `site-felipe/blog/previa/` | Prévia da listagem com cards de exemplo (`noindex`, fora do sitemap). |
| `site-felipe/blog/modelo/` | Modelo de artigo (`noindex`, fora do sitemap). |
| `site-felipe/blog/feed.xml` | Feed RSS. |
| `site-felipe/sitemap.xml`, `robots.txt`, `llms.txt`, `404.html` | Arquivos de busca do site inteiro. |
| `site-felipe/estilo.css` | Estilos do blog no bloco "blog: listagem, artigo e modelo". |

## Publicar um artigo

1. Copie `site-felipe/blog/modelo/` para `site-felipe/blog/<slug>/`. Slug curto, minúsculo, com hífen, sem acento e sem data (`/blog/como-trazer-revendedora-nova/`). Sempre com barra no fim.
2. Troque todo texto entre colchetes. Apague a faixa `aviso-modelo`.
3. `<head>`:
   - `robots` = `index, follow, max-image-preview:large, max-snippet:-1`
   - `title` até ~60 caracteres; `description` com 140 a 160.
   - `canonical`, `og:url` e `mainEntityOfPage` = URL final do artigo.
   - Datas com fuso (`-03:00`) iguais em `article:*`, JSON-LD e no texto visível.
4. Capa: 1600x900 (16:9) em `.webp` para a página e `.jpg` para o JSON-LD/Open Graph, mais recortes 4:3 (1200x900) e 1:1 (900x900) em `img/blog/<slug>/`. Atualize o `preload` do `<head>`.
5. Texto (o que faz o Google e as IAs citarem):
   - Resposta direta no `artigo-lead` e no "Em resumo".
   - Subtítulos (h2) em forma de pergunta real; a primeira frase de cada seção já responde.
   - Parágrafos que se sustentam sozinhos, listas e tabelas para comparação e passo a passo.
   - Número com fonte linkada; caso ou dado da experiência do Felipe.
   - Um único h1. h2 e h3 sem pular nível. Sumário com os ids dos h2.
   - Copy passa pela skill `anti-vibe-copy`. Sem travessão.
6. Listagem (`blog/index.html`): no primeiro artigo, troque o bloco `.blog-vazio` pela estrutura de `/blog/previa/` (destaque + `.posts`), mude o `robots` para `index, follow, max-image-preview:large, max-snippet:-1` e preencha `blogPost` no JSON-LD com `{ "@id": "<url>#artigo" }` de cada artigo. Cards do mais novo para o mais antigo. Só a imagem do destaque leva `fetchpriority="high"`; as outras, `loading="lazy"`.
7. `sitemap.xml`: adicione o artigo (e o `/blog/` no primeiro) com `lastmod` do dia. Só mude `lastmod` quando o conteúdo mudar de verdade.
8. `blog/feed.xml`: novo `<item>` no topo.
9. Link do artigo em "Leia também" de 2 ou 3 artigos do mesmo tema.
10. Depois do deploy: Inspeção de URL no Google Search Console e envio no Bing Webmaster Tools.

O ideal é estrear com 3 a 5 artigos completos de uma vez, e não com um texto só.

## Temas

Revendedoras, Recompra, Catálogo, Tráfego pago, Gestão comercial. Página própria por tema (`/blog/tema/<slug>/`) só quando o tema tiver 3 artigos ou mais. Sem tags.

## Paginação

Acima de ~12 artigos: `/blog/pagina/2/`, cada página com canonical para ela mesma, ligadas por `<a href>`. Sem `noindex` e sem `rel=prev/next`.

## O que não fazer

- FAQPage e HowTo esperando resultado especial no Google (os dois foram descontinuados). As perguntas frequentes ficam como texto normal.
- `nosnippet` ou `max-snippet:0`: tira o artigo das respostas de IA do Google.
- Conteúdo importante só dentro de imagem, PDF, aba ou acordeão.
- Ligar "Block AI bots" ou bloquear "Training" no Cloudflare (Security > Settings): pode bloquear o Googlebot junto.

## IndexNow (Bing, Copilot e outros)

A chave pública do IndexNow fica em `site-felipe/<chave>.txt` (o nome do arquivo é a própria chave; ela é pública por definição).
Depois de publicar ou atualizar um artigo, avise os buscadores:

```
curl -s -X POST https://api.indexnow.org/indexnow -H 'Content-Type: application/json' \
  -d '{"host":"felipesantosae.com.br","key":"<chave>","keyLocation":"https://felipesantosae.com.br/<chave>.txt","urlList":["https://felipesantosae.com.br/blog/<slug>/","https://felipesantosae.com.br/blog/"]}'
```
