import { escolherVariante } from './_ab-sorteio.js';
import { carregarTestesAtivos, normalizarPath } from './_ab-consulta.js';
import { detectBot, detectBotPorIp } from './_bots.js';
import { fbcValido, fbclidValido, vidaRestanteFbc } from './_fbc.js';

export async function onRequest(context) {
  const { request, next, env } = context;
  const url = new URL(request.url);

  // Only intercept HTML page requests, skip static assets, API endpoints,
  // and the operator-facing dashboard (we don't want tracking cookies set
  // when an admin checks metrics).
  const isPageRequest = !url.pathname.match(
    /\.(js|css|png|jpg|jpeg|gif|svg|ico|woff2?|ttf|eot|map|json|webp|avif|mp4|webm|pdf|xml|txt|robots)$/i
  ) && !url.pathname.startsWith('/tracker')
    && !url.pathname.startsWith('/analytics')
    && !url.pathname.startsWith('/scripts/')
    && !url.pathname.startsWith('/webhook/')
    && !url.pathname.startsWith('/checkout-session')
    && !url.pathname.startsWith('/api/')
    && !url.pathname.startsWith('/dash')
    // /links só redireciona para fora (grupo de WhatsApp, checkout, LP). Criar
    // sessão e cookies aqui encheria o dashboard de visitas que nunca existiram:
    // clicar num link de disparo não é visitar o site. A contagem de cliques
    // vive em short_link_clicks, não nas sessões.
    && !url.pathname.startsWith('/links')
    && !url.pathname.startsWith('/ir/')
    // Mesma regra para os dois redirecionadores de grupo de WhatsApp: são
    // destino de botão de template do WhatsApp e só respondem 302 para fora.
    // Quem clica já é lead (ou já comprou); a visita não existe. Medido em
    // 13/09/2026: cada clique virava uma sessão nova com landing_url do
    // redirect e entrava no denominador da Conversão por LP.
    && !url.pathname.startsWith('/grupo-da-live')
    && !url.pathname.startsWith('/grupo-workshop')
    // O planner da Black é material de turma fechada, entregue a quem comprou o
    // workshop e protegido por senha. Não é página de aquisição: quem abre já
    // comprou. Criar sessão aqui poria as duas horas de preenchimento dentro da
    // Conversão por LP e do denominador dos testes A/B, medindo como visita de
    // funil o que é uso de ferramenta. A página também não carrega pixel algum
    // (ver `src/layouts/PlannerLayout.astro`) — esta linha é a metade
    // server-side da mesma decisão.
    && !url.pathname.startsWith('/planner-workshop-black')
    // A aplicação do plano ao vivo (spec-aplicacao-plano-ao-vivo.md) não vira
    // lead nem número no dash: as respostas vão só para uma planilha. A página
    // não carrega pixel algum (ver `src/layouts/SemRastreioLayout.astro`) e
    // esta linha impede que a visita vire sessão.
    && !url.pathname.startsWith('/aplicacao-plano-ao-vivo')
    // Hotseat com Giulliano Puga (16/11/2026): marketing interno, mesma regra.
    && !url.pathname.startsWith('/hotseat-giulliano-puga')
    // Inscrição do grupo gratuito na mesma mentoria: mesma regra.
    && !url.pathname.startsWith('/mentoria-giulliano-puga')
    // Diagnóstico do 1º trimestre (Encontro das 11): ferramenta de mentorado, mesma regra.
    && !url.pathname.startsWith('/planejamento-trimestre');

  if (!isPageRequest) {
    return next();
  }

  const caminho = normalizarPath(url.pathname);

  // As páginas de variante são detalhe interno: quem chega em /aplicacao-mentoria
  // recebe uma delas por reescrita, sem nunca ver este endereço. Deixá-las
  // abertas criaria conteúdo duplicado para o Google e, pior, permitiria entrar
  // na variante por fora do sorteio — visitas que sujariam a medição sem
  // aparecer como anomalia.
  //
  // O preview é a exceção: serve para conferir a variante antes de ligar o
  // teste, e a sessão que o usa é marcada e excluída da estatística.
  const ehPathDeVariante = caminho.startsWith('/ab/');
  const querPreview = url.searchParams.get('ab_preview') === '1';
  if (ehPathDeVariante && !querPreview) {
    return new Response('Not found', { status: 404 });
  }

  // --- Extract tracking parameters from URL ---
  // CRITICAL: Use raw query string extraction, NOT url.searchParams.get().
  // searchParams.get() URL-decodes the value, but Meta expects the exact
  // raw fbclid as it appears in the URL.
  // fbclid de exemplo (`?fbclid=fbclid` dos robôs do Meta) conta como ausente:
  // não vira fbc nem vai para a sessão (ver _fbc.js).
  const fbclidBruto = getRawParam(url.search, 'fbclid');
  const fbclid = fbclidValido(fbclidBruto) ? fbclidBruto : '';
  const gclid = getRawParam(url.search, 'gclid');
  const msclkid = getRawParam(url.search, 'msclkid');

  // --- Extract UTM parameters ---
  const utmSource = url.searchParams.get('utm_source') || '';
  const utmMedium = url.searchParams.get('utm_medium') || '';
  const utmCampaign = url.searchParams.get('utm_campaign') || '';
  const utmContent = url.searchParams.get('utm_content') || '';
  const utmTerm = url.searchParams.get('utm_term') || '';

  // --- Funil ---
  // Marcador próprio (fora dos UTMs) que diz QUAL oferta/jornada o lead entrou.
  // Necessário porque um mesmo funil pode compartilhar página com outros
  // (ex.: home), então não dá para deduzir só de landing_url, e os UTMs já
  // carregam origem/campanha/criativo. Persiste como FIRST-TOUCH, igual aos
  // UTMs e aos click ids: o upsert lá embaixo só preenche o que ainda está
  // vazio na sessão. Até 13/09/2026 o comentário dizia isso mas o SQL fazia o
  // contrário (valor novo não-vazio sobrescrevia o antigo), e o tracker, que
  // também grava funnel, já era first-touch — as duas escritas discordavam.
  // A Conversão por LP conta a sessão como coorte pela 1ª visita (created_at
  // e landing_url nunca mudam), então a atribuição precisa seguir a mesma
  // regra para a taxa e a origem falarem da mesma pessoa.
  const funnel = url.searchParams.get('funnel') || '';

  // --- Read existing cookies ---
  const cookies = parseCookies(request.headers.get('Cookie') || '');
  let sessionId = cookies['_krob_sid'] || '';
  let externalId = cookies['_krob_eid'] || '';
  let existingFbc = cookies['_fbc'] || '';
  let existingFbp = cookies['_fbp'] || '';

  // --- Generate identifiers if missing ---
  const isNewSession = !sessionId;
  if (!sessionId) sessionId = crypto.randomUUID();
  if (!externalId) externalId = crypto.randomUUID();

  // --- Compute sub_domain_index per Meta SDK spec ---
  // Index = number of labels in the ETLD+1 minus 1.
  //   example.com     → 2 → index 1
  //   example.com.br  → 3 → index 2  (country-code second-level domain)
  // Computed from the Host header so the same code works for every recipient
  // without configuration. Falls back to 1 if the host can't be parsed.
  const SUB_DOMAIN_INDEX = computeSubDomainIndex(request.headers.get('host') || '');

  // --- Build _fbc from fbclid ---
  // Clique com mais de 90 dias sai (recomendação do Meta, ver _fbc.js): sem
  // isso o cookie, regravado a cada visita, levaria um clique velho para
  // sempre e o Meta o receberia como atribuição. Cookie com fbclid de exemplo
  // (gravado antes de 03/10/2026) também sai por aqui.
  let fbc = fbcValido(existingFbc) ? existingFbc : '';
  const fbcVencido = !!existingFbc && !fbc;
  if (fbclid) {
    const existingPayload = existingFbc ? extractFbcPayload(existingFbc) : '';
    if (!existingFbc || existingPayload !== fbclid) {
      fbc = `fb.${SUB_DOMAIN_INDEX}.${Date.now()}.${fbclid}`;
    }
  }

  // --- Generate _fbp if missing ---
  let fbp = existingFbp;
  if (!fbp) {
    fbp = `fb.${SUB_DOMAIN_INDEX}.${Date.now()}.${Math.floor(Math.random() * 9000000000) + 1000000000}`;
  }

  // --- Teste A/B ---
  // Toda esta seção é inerte quando não há teste ativo para o path.
  let abTeste = null;
  let abVariante = 'a';
  let abPreviewDoTeste = null;

  try {
    if (ehPathDeVariante) {
      // Preview consulta o D1 direto, sem o cache de testes ATIVOS: ele existe
      // para conferir a variante antes de ligar o teste, quando o teste ainda
      // está em rascunho e não aparece naquela lista. Sem isto, a sessão que
      // espiou a variante não seria marcada e voltaria a ser sorteada como
      // visitante limpo depois — contaminando o denominador em silêncio.
      // Preview é raro e manual, então a consulta extra não pesa.
      const slug = caminho.split('/')[2] || '';
      abPreviewDoTeste = slug
        ? await env.DB.prepare('SELECT id FROM ab_tests WHERE slug = ?').bind(slug).first()
        : null;
    } else {
      const testes = await carregarTestesAtivos(env);
      abTeste = testes.find((t) => t.path === caminho) || null;
    }
  } catch (e) {
    // D1 indisponível não pode derrubar o site: sem teste, a página original.
    console.error('AB: falha ao ler testes ativos:', e.message);
  }

  // --- Capture request metadata ---
  const clientIp = request.headers.get('cf-connecting-ip') || '';
  const userAgent = request.headers.get('user-agent') || '';
  const referrer = request.headers.get('referer') || '';
  const now = Math.floor(Date.now() / 1000);

  // Julgado aqui, antes do sorteio, porque o teste A/B depende dele (ver
  // abaixo). O motivo de cada corte está no bloco que grava a sessão.
  const botPorUa = detectBot(userAgent);
  const bot = botPorUa.isBot ? botPorUa : detectBotPorIp(clientIp);

  if (abTeste) {
    if (bot.isBot) {
      // Robô sempre recebe A. A variante B costuma carregar `noindex` (foi
      // feita para morar num path próprio); servida na URL da A, ela dizia ao
      // Googlebot para tirar a página original da busca. Medido em 01/10/2026:
      // 1 de 6 acessos com UA do Googlebot em /workshop-gratuito caiu na B.
      // Não mexe na estatística: bot já não grava exposição nem sessão.
      abVariante = 'a';
    } else {
      // O cookie vem ANTES do sorteio: quem já foi exposto continua onde estava,
      // mesmo que os pesos mudem no meio do teste. Trocar alguém de variante em
      // andamento creditaria a conversão à página errada.
      const salva = lerCookieAb(cookies['_krob_ab'] || '')[abTeste.slug];
      abVariante = salva === 'a' || salva === 'b' ? salva : escolherVariante(abTeste, sessionId);
    }
  }

  // --- Serve the page FIRST, then write to D1 in background ---
  let response;
  if (abTeste && abVariante === 'b') {
    const destino = (abTeste.variantes.find((v) => v.chave === 'b') || {}).page_path || '';
    if (!destino.startsWith('/')) {
      // Destino vazio ou malformado resolveria para a home, que responde 200 —
      // o fallback de 404 abaixo nunca dispararia e metade do tráfego iria para
      // a página errada contada como 'b'. Cair para A é a falha segura.
      console.error('AB: variante B com destino inválido:', JSON.stringify(destino), '— servindo A');
      abVariante = 'a';
      response = await next();
    } else {
      const alvo = new URL(url);
      // O Astro builda com `format: 'directory'`, então cada página vive em
      // <path>/index.html e o servidor de assets só entrega o path COM barra
      // final — sem ela responde 308 para a forma canônica. Esse 308 chegava ao
      // navegador, que então pedia /ab/<slug>/b/ como requisição de primeira
      // classe, batia na guarda de acesso direto e tomava 404. Resultado: metade
      // do tráfego via "Not found" enquanto a exposição era gravada como visita.
      alvo.pathname = destino.endsWith('/') ? destino : destino + '/';
      response = await next(new Request(alvo.toString(), request));

      // Cair para A em QUALQUER resposta que não seja entrega normal. A regra
      // anterior olhava só 404, e foi essa estreiteza que deixou o 308 passar —
      // o modo de falha que ninguém previu é justamente o que precisa ser
      // capturado por uma condição larga. O 304 fica de fora porque é entrega
      // válida (o navegador já tem a página em cache).
      if (response.status >= 300 && response.status !== 304) {
        console.error('AB: variante B respondeu', response.status, 'em', alvo.pathname, '— servindo A');
        abVariante = 'a';
        response = await next();
      }
    }
  } else {
    response = await next();
  }

  // --- Set HTTP cookies ---
  const maxAge = 34560000; // 400 days
  const cookieBase = `Path=/; Max-Age=${maxAge}; SameSite=Lax; Secure`;

  const newHeaders = new Headers(response.headers);
  newHeaders.append('Set-Cookie', `_krob_sid=${sessionId}; ${cookieBase}`);
  newHeaders.append('Set-Cookie', `_krob_eid=${externalId}; ${cookieBase}`);
  newHeaders.append('Set-Cookie', `_fbp=${fbp}; ${cookieBase}`);

  if (fbc) {
    // Max-Age = o que resta dos 90 dias desde o clique, não 400 dias a cada visita.
    const vidaFbc = Math.max(1, Math.floor(vidaRestanteFbc(fbc) / 1000));
    newHeaders.append('Set-Cookie', `_fbc=${fbc}; Path=/; Max-Age=${vidaFbc}; SameSite=Lax; Secure`);
  } else if (fbcVencido) {
    newHeaders.append('Set-Cookie', '_fbc=; Path=/; Max-Age=0; SameSite=Lax; Secure');
  }

  if (abTeste) {
    // 30 dias, e não os 400 dos cookies de atribuição: passado o teste, a
    // marca não serve mais para nada e só atrapalharia o próximo.
    const abAtual = lerCookieAb(cookies['_krob_ab'] || '');
    abAtual[abTeste.slug] = abVariante;
    newHeaders.append('Set-Cookie', `_krob_ab=${escreverCookieAb(abAtual)}; Path=/; Max-Age=2592000; SameSite=Lax; Secure`);

    // Duas versões da mesma URL: um cache intermediário que guardasse uma
    // delas serviria a variante errada para o visitante errado. O Set-Cookie
    // acima já impede o cache de borda da Cloudflare; o cabeçalho explícito
    // cobre proxies no caminho.
    newHeaders.set('Cache-Control', 'private, no-store');
  }

  const newResponse = new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });

  // --- D1 UPSERT (background, non-blocking) ---
  // Não gravar sessão quando a página respondida é 404 ou 405: scanners de
  // vulnerabilidade varrem paths inexistentes (/wp-admin, /.env, /.git/HEAD...)
  // e tomam 404 em massa — não devem virar linhas lixo em `sessions`.
  //
  // O 405 entrou em 09/09/2026, junto do corte por IP abaixo. A guarda nasceu
  // olhando só 404 e o scanner de WordPress passou por baixo dela: ele faz
  // POST em wp-json/batch/v1, e um POST para path inexistente responde 405,
  // não 404 — foi assim que /wp/, /blog/ e /wordpress/, que NÃO existem neste
  // site, apareceram como landing_url de sessão real. Método não permitido
  // nunca é navegação de gente; não há atribuição a preservar.
  //
  // 500 e afins continuam gravando (visitante real com erro transitório ainda
  // merece atribuição). Cookies já foram setados acima, então o mesmo
  // _krob_sid cria a sessão se ele navegar p/ página real.
  //
  // O corte por IP é o outro lado: os bots que sobraram pedem páginas que
  // EXISTEM (a home, a LP da live) e respondem 200, então nenhuma guarda de
  // status os pega. Ver a lista e a medição que a motivou em _bots.js.
  //
  // O corte por user-agent (13/09/2026) fecha o lado que faltava: o tracker já
  // julgava o UA na gravação do event_log, mas o middleware só olhava IP —
  // crawler de preview (WhatsApp, facebookexternalhit) e scanner que se
  // identifica entravam em `sessions` como visita. Mesma ordem do tracker: UA
  // primeiro, para o motivo registrado ser o mais específico. (`bot` é
  // calculado lá em cima, antes do sorteio do teste A/B.)
  if (bot.isBot) {
    console.log('Sessão não gravada —', bot.botReason, '|', url.pathname);
  }
  const rotaInexistente = response.status === 404 || response.status === 405;
  // Redirect também não é visita: o navegador ainda vai pedir o destino, e É
  // essa segunda requisição que merece a sessão (com o landing_url certo). O
  // 308 da barra final do Astro (ver o bloco do teste A/B acima) é o caso mais
  // comum — sem esta guarda, cada visita sem barra gravava a sessão duas vezes.
  const ehRedirect = [301, 302, 307, 308].includes(response.status);
  if (!rotaInexistente && !ehRedirect && !bot.isBot) {
    context.waitUntil(
      (async () => {
        try {
          if (env.DB) {
            // LAST-TOUCH nas UTMs (desde 02/10/2026): quem volta com UTM na URL
            // troca as CINCO juntas pelas novas — em bloco, para nunca misturar
            // a campanha nova com o conteúdo da antiga. Quem volta SEM UTM
            // (direto, link sem parâmetro) mantém a última origem conhecida,
            // como o "último clique não direto" do GA. Motivo: a sessão é o
            // navegador (cookie de 400 dias), não uma visita — com first-touch,
            // quem clicou num anúncio em junho e virou lead por outro em outubro
            // entrava no CRM e no dash com a campanha de junho (33 de 196 leads
            // em 30 dias, medido em 02/10). Efeito aceito: o dash lê as UTMs da
            // sessão na hora da consulta, então um lead que depois clica em outro
            // anúncio "muda de campanha" no dash (o card do ClickUp não muda).
            // A correção disso é guardar a campanha junto do lead — fica para a
            // spec do histórico de pontos de contato.
            //
            // Funil e landing_url continuam FIRST-TOUCH: a Conversão por LP e o
            // teste A/B contam a pessoa pela página em que ela entrou.
            // fbclid/gclid/msclkid/fbc são last-touch: o Meta casa a conversão
            // pelo clique mais recente, e o tracker prefere sessions.fbc ao
            // cookie. A cláusula WHERE do DO UPDATE faz o conflito virar no-op
            // quando não há nada novo a gravar — um pageview de quem já tem tudo
            // preenchido (a maioria) não gera escrita no D1. `updated_at` é a
            // "última vez que ganhou atribuição"; ninguém lia a coluna.
            const chegouComUtm = `(excluded.utm_source != '' OR excluded.utm_medium != '' OR excluded.utm_campaign != '' OR excluded.utm_content != '' OR excluded.utm_term != '')`;
            await env.DB.prepare(`
              INSERT INTO sessions (session_id, external_id, fbclid, gclid, msclkid, fbc, fbp, ip_address, user_agent, referrer, landing_url, utm_source, utm_medium, utm_campaign, utm_content, utm_term, funnel, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(session_id) DO UPDATE SET
                fbclid = CASE WHEN excluded.fbclid != '' THEN excluded.fbclid ELSE sessions.fbclid END,
                gclid = CASE WHEN excluded.gclid != '' THEN excluded.gclid ELSE sessions.gclid END,
                msclkid = CASE WHEN excluded.msclkid != '' THEN excluded.msclkid ELSE sessions.msclkid END,
                fbc = CASE WHEN excluded.fbc != '' THEN excluded.fbc ELSE sessions.fbc END,
                utm_source = CASE WHEN ${chegouComUtm} THEN excluded.utm_source ELSE sessions.utm_source END,
                utm_medium = CASE WHEN ${chegouComUtm} THEN excluded.utm_medium ELSE sessions.utm_medium END,
                utm_campaign = CASE WHEN ${chegouComUtm} THEN excluded.utm_campaign ELSE sessions.utm_campaign END,
                utm_content = CASE WHEN ${chegouComUtm} THEN excluded.utm_content ELSE sessions.utm_content END,
                utm_term = CASE WHEN ${chegouComUtm} THEN excluded.utm_term ELSE sessions.utm_term END,
                funnel = CASE WHEN COALESCE(sessions.funnel, '') = '' THEN excluded.funnel ELSE sessions.funnel END,
                updated_at = excluded.updated_at
              WHERE (excluded.fbclid != '' AND excluded.fbclid != COALESCE(sessions.fbclid, ''))
                 OR (excluded.gclid != '' AND excluded.gclid != COALESCE(sessions.gclid, ''))
                 OR (excluded.msclkid != '' AND excluded.msclkid != COALESCE(sessions.msclkid, ''))
                 OR (excluded.fbc != '' AND excluded.fbc != COALESCE(sessions.fbc, ''))
                 OR (${chegouComUtm} AND (
                      excluded.utm_source != COALESCE(sessions.utm_source, '')
                   OR excluded.utm_medium != COALESCE(sessions.utm_medium, '')
                   OR excluded.utm_campaign != COALESCE(sessions.utm_campaign, '')
                   OR excluded.utm_content != COALESCE(sessions.utm_content, '')
                   OR excluded.utm_term != COALESCE(sessions.utm_term, '')))
                 OR (excluded.funnel != '' AND COALESCE(sessions.funnel, '') = '')
            `).bind(sessionId, externalId, fbclid, gclid, msclkid, fbc, fbp, clientIp, userAgent, referrer, url.toString(), utmSource, utmMedium, utmCampaign, utmContent, utmTerm, funnel, now, now).run();

            // Exposição ao teste. ON CONFLICT DO NOTHING garante o
            // first-touch no banco: o visitante entra uma vez e fica.
            if (abTeste) {
              await env.DB.prepare(`
                INSERT INTO ab_assignments (session_id, test_id, variante, assigned_at, is_preview)
                VALUES (?, ?, ?, ?, 0)
                ON CONFLICT(session_id, test_id) DO NOTHING
              `).bind(sessionId, abTeste.id, abVariante, now).run();
            }

            // Preview marca a sessão como contaminada — inclusive se ela já
            // tinha sido sorteada antes. Quem espiou a variante não pode
            // continuar valendo como visitante do teste.
            if (abPreviewDoTeste) {
              await env.DB.prepare(`
                INSERT INTO ab_assignments (session_id, test_id, variante, assigned_at, is_preview)
                VALUES (?, ?, 'b', ?, 1)
                ON CONFLICT(session_id, test_id) DO UPDATE SET is_preview = 1
              `).bind(sessionId, abPreviewDoTeste.id, now).run();
            }
          }
        } catch (e) {
          console.error('Middleware D1 error:', e.message);
        }
      })()
    );
  }

  return newResponse;
}

function parseCookies(cookieHeader) {
  const cookies = {};
  cookieHeader.split(';').forEach(cookie => {
    const [name, ...rest] = cookie.trim().split('=');
    if (name) cookies[name.trim()] = rest.join('=');
  });
  return cookies;
}

// O cookie guarda VÁRIOS testes ('slug:variante|outro:variante') porque o
// visitante pode atravessar mais de um teste em páginas diferentes, e um
// cookie por teste encheria o cabeçalho de toda requisição.
function lerCookieAb(valor) {
  const mapa = {};
  for (const par of (valor || '').split('|')) {
    const [slug, variante] = par.split(':');
    if (slug && (variante === 'a' || variante === 'b')) mapa[slug] = variante;
  }
  return mapa;
}

function escreverCookieAb(mapa) {
  return Object.entries(mapa)
    .map(([slug, variante]) => `${slug}:${variante}`)
    .join('|');
}

function getRawParam(search, name) {
  const match = (search || '').match(new RegExp('[?&]' + name + '=([^&]*)'));
  return match ? match[1] : '';
}

function extractFbcPayload(fbc) {
  if (!fbc) return '';
  const parts = fbc.split('.');
  return parts.length >= 4 ? parts[3] : '';
}

// Country-code second-level domains where the ETLD+1 has three labels.
// A full public-suffix list is too heavy for an edge worker; this covers
// the common cases. Anything not listed defaults to the 2-label assumption
// (example.com → index 1), which is correct for .com / .net / .org / etc.
const CC_TLDS = new Set([
  'com.br', 'com.ar', 'com.mx', 'com.co', 'com.pe', 'com.ve', 'com.ec',
  'com.au', 'com.pt', 'com.pl', 'com.tr', 'com.ua', 'com.ru',
  'com.cn', 'com.tw', 'com.hk', 'com.sg', 'com.my', 'com.ph', 'com.vn',
  'co.uk', 'co.jp', 'co.kr', 'co.nz', 'co.za', 'co.in', 'co.id',
]);

function computeSubDomainIndex(host) {
  if (!host) return 1;
  const hostname = host.split(':')[0].toLowerCase();
  const parts = hostname.split('.');
  if (parts.length < 2) return 0;
  const lastTwo = parts.slice(-2).join('.');
  // Known country-code 2-label TLD → ETLD+1 has 3 labels → index 2
  if (CC_TLDS.has(lastTwo)) return 2;
  // Standard case: example.com → ETLD+1 has 2 labels → index 1
  return 1;
}
