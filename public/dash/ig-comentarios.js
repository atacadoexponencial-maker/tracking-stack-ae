// Caixa de comentários do Instagram (S20, spec-ig-comentarios.md).
// Aba "Comentários" da Automação do Instagram. Cliente fino: lista, filtra e
// manda a resposta; regras da Meta e situação vêm de /api/ig/comentarios.
// Todo texto vindo do banco passa por esc().
(function () {
  const ESTILO = `
  .igc-filtros{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;align-items:center}
  .igc-filtros .igf-bt.on{background:var(--tinta);color:#fff;border-color:var(--tinta)}
  .igc-lista{display:grid;gap:10px;max-width:980px}
  .igc-item{display:grid;grid-template-columns:56px 1fr;gap:12px;padding:12px 14px;border:1px solid var(--fio);border-radius:12px;background:var(--etiqueta)}
  .igc-item.oculto{opacity:.55}
  .igc-mini{width:56px;height:56px;border-radius:8px;object-fit:cover;background:var(--papel);display:grid;place-items:center;font-size:11px;color:var(--apagado)}
  .igc-topo{display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12px;color:var(--apagado)}
  .igc-topo b{color:var(--tinta);font-size:13px}
  .igc-texto{font-size:14px;margin:4px 0 6px;white-space:pre-wrap;word-break:break-word}
  .igc-resp{font-size:12.5px;color:#3b3833;background:var(--papel);border-radius:8px;padding:6px 10px;margin-top:4px}
  .igc-acoes{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
  .igc-form{display:flex;gap:6px;margin-top:8px}
  .igc-form input{flex:1;font:inherit;border:1px solid var(--fio);border-radius:8px;padding:7px 10px}
  .igc-erro{font-size:12px;color:var(--queda);margin-top:4px}
  `;
  const FILTROS = [['', 'Todos'], ['sem_resposta', 'Sem resposta'], ['funil', 'Pegaram um funil'], ['respondido', 'Respondidos'], ['oculto', 'Ocultos']];
  const E = { filtro: 'sem_resposta', posts: null, ativos: [] };

  function estilo() {
    if (document.getElementById('igc-css')) return;
    const s = document.createElement('style'); s.id = 'igc-css'; s.textContent = ESTILO; document.head.appendChild(s);
  }

  const quando = (t) => new Date(t * 1000).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  async function render(el, ctx) {
    estilo();
    const { esc } = ctx;
    el.innerHTML = `<div class="igc-filtros">${FILTROS.map(([k, n]) => `<button class="igf-bt ${E.filtro === k ? 'on' : ''}" data-f="${k}">${n}</button>`).join('')}<span class="igf-sp"></span><button class="igf-bt" id="igc-atualizar">Atualizar</button></div><div class="igc-lista" id="igc-lista"><p style="color:var(--apagado)">Carregando…</p></div>`;
    el.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { E.filtro = b.dataset.f; render(el, ctx); }; });
    el.querySelector('#igc-atualizar').onclick = () => render(el, ctx);
    const lista = el.querySelector('#igc-lista');
    let d;
    try {
      [d] = await Promise.all([
        ctx.fetchJson(`/api/ig/comentarios?situacao=${encodeURIComponent(E.filtro)}`),
        ctx.fetchJson('/api/ig/fluxos').then((f) => { E.ativos = (f.fluxos || []).filter((x) => x.situacao === 'ativo'); }).catch(() => { E.ativos = []; }),
        E.posts ? null : ctx.fetchJson('/api/ig/posts').then((p) => { E.posts = Object.fromEntries((p.posts || []).map((x) => [x.id, x])); }).catch(() => { E.posts = {}; }),
      ]);
    } catch { lista.innerHTML = '<div class="igf-vazio">Não foi possível carregar os comentários. Tente atualizar.</div>'; return; }
    const cs = d.comentarios || [];
    if (!cs.length) { lista.innerHTML = '<div class="igf-vazio">Nenhum comentário aqui. O sistema guarda os comentários desde 22/12/2026.</div>'; return; }
    lista.innerHTML = cs.map((c) => {
      const p = E.posts[c.post];
      const sit = c.oculto ? '<span class="igf-tag">Oculto</span>' : c.respondido_em ? '<span class="igf-tag on">Respondido</span>' : '<span class="igf-tag alerta">Sem resposta</span>';
      return `<div class="igc-item ${c.oculto ? 'oculto' : ''}" data-id="${esc(c.id)}">
        ${p && p.miniatura ? `<a href="${esc(p.link || '#')}" target="_blank" rel="noopener"><img class="igc-mini" src="${esc(p.miniatura)}" alt="" title="${esc(p.legenda)}"></a>` : `<div class="igc-mini">${c.anuncio ? 'Anúncio' : 'Post'}</div>`}
        <div><div class="igc-topo"><b>@${esc(c.usuario || 'pessoa')}</b><span>${quando(c.recebido_em)}</span>${c.anuncio ? '<span class="igf-tag">Anúncio</span>' : ''}${c.eh_resposta ? '<span class="igf-tag">Resposta a outro comentário</span>' : ''}${c.funil ? `<span class="igf-tag on">Funil: ${esc(c.funil.nome)}</span>` : ''}${c.direct_enviado ? '<span class="igf-tag">Direct enviado</span>' : ''}${sit}</div>
          <div class="igc-texto">${esc(c.texto)}</div>
          ${c.respostas.map((r) => `<div class="igc-resp">↳ Felipe: ${esc(r.texto)}</div>`).join('')}
          <div class="igc-acoes"><button class="igf-bt" data-a="responder">Responder no comentário</button>${c.pode_direct ? '<button class="igf-bt" data-a="direct">Responder no direct</button><button class="igf-bt" data-a="fluxo">Responder com fluxo</button>' : ''}<button class="igf-bt" data-a="ocultar">${c.oculto ? 'Mostrar de novo' : 'Ocultar'}</button></div>
          <div class="igc-espaco"></div></div></div>`;
    }).join('');
    lista.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => acao(b, ctx, cs, el); });
  }

  async function acao(b, ctx, cs, el) {
    const item = b.closest('.igc-item'); const c = cs.find((x) => x.id === item.dataset.id); const espaco = item.querySelector('.igc-espaco');
    if (b.dataset.a === 'ocultar') {
      const vai = !c.oculto;
      if (vai && !confirm('Ocultar este comentário no Instagram? Ele some para os outros, mas a pessoa continua vendo.')) return;
      try { await ctx.postJson('/api/ig/comentarios', { acao: 'ocultar', id: c.id, ocultar: vai }); render(el, ctx); } catch (e) { espaco.innerHTML = `<div class="igc-erro">${ctx.esc(e.mensagemUsuario || e.message)}</div>`; }
      return;
    }
    if (b.dataset.a === 'fluxo') {
      if (!E.ativos.length) { espaco.innerHTML = '<div class="igc-erro">Nenhum fluxo ativo. Ative um fluxo em Automação do Instagram para poder usar aqui.</div>'; return; }
      espaco.innerHTML = `<div class="igc-form"><select style="flex:1;font:inherit;border:1px solid var(--fio);border-radius:8px;padding:7px 10px">${E.ativos.map((f) => `<option value="${f.id}">${ctx.esc(f.nome)}</option>`).join('')}</select><button class="igf-bt pri">Enviar fluxo</button></div><div class="igc-erro"></div>`;
      const bt = espaco.querySelector('.igf-bt'); const sel = espaco.querySelector('select');
      bt.onclick = async () => {
        bt.disabled = true;
        try { await ctx.postJson('/api/ig/comentarios', { acao: 'fluxo', id: c.id, fluxo_id: Number(sel.value) }); render(el, ctx); }
        catch (e) { espaco.querySelector('.igc-erro').textContent = e.mensagemUsuario || e.message; bt.disabled = false; }
      };
      return;
    }
    const direct = b.dataset.a === 'direct';
    espaco.innerHTML = `<div class="igc-form"><input maxlength="900" placeholder="${direct ? 'Mensagem no direct (uma só por comentário)' : 'Resposta embaixo do comentário'}"><button class="igf-bt pri">Enviar</button></div><div class="igc-erro"></div>`;
    const inp = espaco.querySelector('input'); inp.focus();
    const enviar = async () => {
      const texto = inp.value.trim(); if (!texto) return;
      espaco.querySelector('.igf-bt').disabled = true;
      try { await ctx.postJson('/api/ig/comentarios', { acao: direct ? 'direct' : 'responder', id: c.id, texto }); render(el, ctx); }
      catch (e) { espaco.querySelector('.igc-erro').textContent = e.mensagemUsuario || e.message; espaco.querySelector('.igf-bt').disabled = false; }
    };
    espaco.querySelector('.igf-bt').onclick = enviar;
    inp.onkeydown = (ev) => { if (ev.key === 'Enter') enviar(); };
  }

  window.IgComentarios = { render };
})();
