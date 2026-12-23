// Contatos do Instagram (S21, spec-ig-contatos.md): lista, ficha e "enviar
// automação". Cliente fino: a regra de quando dá para enviar (janela de 24 horas
// e comentário de até 7 dias) vem pronta de /api/ig/contatos.
// Todo texto vindo do banco passa por esc().
(function () {
  const ESTILO = `
  .igk{max-width:1100px}
  .igk-busca{display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap}
  .igk-busca input{font:inherit;border:1px solid var(--fio);border-radius:8px;padding:8px 10px;min-width:260px}
  .igk-tabela{width:100%;border-collapse:collapse;background:var(--etiqueta);border:1px solid var(--fio);border-radius:12px;overflow:hidden}
  .igk-tabela th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--apagado);font-weight:500;padding:10px 12px;border-bottom:1px solid var(--fio)}
  .igk-tabela td{padding:10px 12px;border-bottom:1px solid var(--papel-escuro);font-size:13px;vertical-align:top}
  .igk-tabela tr.l{cursor:pointer}
  .igk-tabela tr.l:hover td{background:var(--papel)}
  .igk-chips{display:flex;gap:4px;flex-wrap:wrap}
  .igk-chip{font-size:11px;background:var(--papel-escuro);border-radius:99px;padding:2px 8px;display:inline-flex;gap:4px;align-items:center}
  .igk-chip button{border:0;background:none;cursor:pointer;color:var(--apagado);padding:0;font-size:12px}
  .igk-ficha{display:grid;grid-template-columns:320px 1fr;gap:16px}
  .igk-caixa{border:1px solid var(--fio);border-radius:12px;background:var(--etiqueta);padding:14px 16px}
  .igk-caixa h3{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--apagado);margin:0 0 10px;font-weight:500}
  .igk-av{width:52px;height:52px;border-radius:50%;background:linear-gradient(135deg,#f58529,#dd2a7b,#8134af);display:grid;place-items:center;color:#fff;font-weight:700;font-size:20px}
  .igk-linha{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:5px 0;border-bottom:1px solid var(--papel-escuro)}
  .igk-linha span:first-child{color:var(--apagado)}
  .igk-item{font-size:13px;padding:8px 0;border-bottom:1px solid var(--papel-escuro)}
  .igk-item small{color:var(--apagado);display:block;font-size:11.5px}
  .igk-envio select{width:100%;font:inherit;border:1px solid var(--fio);border-radius:8px;padding:8px 10px;margin:8px 0}
  .igk-nota{font-size:12.5px;line-height:1.45;border-radius:8px;padding:8px 10px;margin-top:8px}
  .igk-nota.ok{background:#e3f3ea;color:var(--alta-texto)}
  .igk-nota.nao{background:#fbf3e4;color:var(--alerta-texto)}
  .igk-ok{font-size:12.5px;color:var(--alta-texto);margin-top:8px}
  .igk-erro{font-size:12.5px;color:var(--queda);margin-top:8px}
  @media (max-width: 900px){.igk-ficha{grid-template-columns:1fr}}
  `;
  const E = { busca: '', ctx: null };
  const raiz = () => document.getElementById('ig-contatos-conteudo');
  const quando = (t) => (t ? new Date(t * 1000).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
  const SIT = { esperando: 'no meio do fluxo', fim: 'terminou' };

  function estilo() {
    if (document.getElementById('igk-css')) return;
    const s = document.createElement('style'); s.id = 'igk-css'; s.textContent = ESTILO; document.head.appendChild(s);
  }

  function render(ctx) {
    E.ctx = ctx; estilo();
    const id = new URLSearchParams(location.hash.split('?')[1] || '').get('pessoa');
    return id ? abrir(id) : lista();
  }

  async function lista() {
    const { esc } = E.ctx; const el = raiz(); if (!el) return;
    el.innerHTML = `<div class="igk"><div class="igk-busca"><input id="igk-q" placeholder="Buscar por @ ou nome" value="${esc(E.busca)}"><button class="igf-bt" id="igk-ir">Buscar</button></div><div id="igk-l"><p style="color:var(--apagado)">Carregando…</p></div></div>`;
    const ir = () => { E.busca = el.querySelector('#igk-q').value.trim(); lista(); };
    el.querySelector('#igk-ir').onclick = ir;
    el.querySelector('#igk-q').onkeydown = (e) => { if (e.key === 'Enter') ir(); };
    let d;
    try { d = await E.ctx.fetchJson(`/api/ig/contatos?busca=${encodeURIComponent(E.busca)}`); } catch { el.querySelector('#igk-l').innerHTML = '<div class="igf-vazio">Não foi possível carregar os contatos.</div>'; return; }
    const cs = d.contatos || [];
    el.querySelector('#igk-l').innerHTML = cs.length ? `<table class="igk-tabela"><thead><tr><th>Pessoa</th><th>Etiquetas</th><th>Contato</th><th>Última interação</th></tr></thead><tbody>${cs.map((c) => `<tr class="l" data-id="${esc(c.pessoa_id)}" tabindex="0"><td><b>@${esc(c.usuario || 'sem usuário')}</b>${c.nome ? `<br><small style="color:var(--apagado)">${esc(c.nome)}</small>` : ''}${c.pausado ? ' <span class="igf-tag alerta">Com a equipe</span>' : ''}</td><td><div class="igk-chips">${(c.etiquetas || []).map((t) => `<span class="igk-chip">${esc(t)}</span>`).join('') || '<span style="color:var(--apagado)">—</span>'}</div></td><td>${esc(c.email || '')}${c.email && c.telefone ? '<br>' : ''}${esc(c.telefone || '')}${!c.email && !c.telefone ? '<span style="color:var(--apagado)">—</span>' : ''}</td><td>${quando(c.atualizado_em)}</td></tr>`).join('')}</tbody></table>`
      : '<div class="igf-vazio">Nenhum contato encontrado.</div>';
    el.querySelectorAll('tr.l').forEach((tr) => { const ir2 = () => { location.hash = `#ig-contatos?pessoa=${encodeURIComponent(tr.dataset.id)}`; }; tr.onclick = ir2; tr.onkeydown = (e) => { if (e.key === 'Enter') ir2(); }; });
  }

  async function abrir(id) {
    const { esc } = E.ctx; const el = raiz(); if (!el) return;
    el.innerHTML = '<p style="color:var(--apagado)">Carregando…</p>';
    let d;
    try { d = await E.ctx.fetchJson(`/api/ig/contatos?id=${encodeURIComponent(id)}`); } catch { el.innerHTML = '<div class="igf-vazio">Contato não encontrado. <a href="#ig-contatos">Voltar</a></div>'; return; }
    const c = d.contato; const env = d.envio;
    const inicial = esc(String(c.usuario || c.nome || '?').slice(0, 1).toUpperCase());
    el.innerHTML = `<div class="igk"><div style="margin-bottom:12px"><a href="#ig-contatos" class="igf-bt">← Contatos</a></div><div class="igk-ficha">
      <div style="display:grid;gap:16px;align-content:start">
        <div class="igk-caixa"><div style="display:flex;gap:12px;align-items:center;margin-bottom:12px"><div class="igk-av">${inicial}</div><div><b>@${esc(c.usuario || 'sem usuário')}</b><br><small style="color:var(--apagado)">${esc(c.nome || '')}</small></div></div>
          <div class="igk-linha"><span>E-mail</span><span>${esc(c.email || '—')}</span></div>
          <div class="igk-linha"><span>Telefone</span><span>${esc(c.telefone || '—')}</span></div>
          <div class="igk-linha"><span>Segue o Felipe</span><span>${c.segue === 1 ? 'Sim' : c.segue === 0 ? 'Não' : '—'}</span></div>
          <div class="igk-linha"><span>Última mensagem</span><span>${quando(c.ultima_mensagem_em)}</span></div>
          <div class="igk-linha"><span>Conversa</span><span>${c.pausado ? 'Com a equipe' : 'Na automação'}</span></div>
          <div style="margin-top:10px"><button class="igf-bt" id="igk-pausa">${c.pausado ? 'Devolver para a automação' : 'Equipe assume a conversa'}</button></div></div>
        <div class="igk-caixa"><h3>Etiquetas</h3><div class="igk-chips" id="igk-tags">${(c.etiquetas || []).map((t) => `<span class="igk-chip">${esc(t)}<button data-tirar="${esc(t)}" aria-label="Tirar etiqueta">×</button></span>`).join('') || '<span style="color:var(--apagado);font-size:13px">Nenhuma</span>'}</div>
          <div style="display:flex;gap:6px;margin-top:10px"><input id="igk-nova" placeholder="Nova etiqueta" style="flex:1;font:inherit;border:1px solid var(--fio);border-radius:8px;padding:7px 10px"><button class="igf-bt" id="igk-por">Colocar</button></div></div>
      </div>
      <div style="display:grid;gap:16px;align-content:start">
        <div class="igk-caixa igk-envio"><h3>Enviar automação</h3>
          ${d.fluxos_ativos.length ? `<select id="igk-fluxo" ${env.pode ? '' : 'disabled'}>${d.fluxos_ativos.map((f) => `<option value="${f.id}">${esc(f.nome)}</option>`).join('')}</select><button class="igf-bt pri" id="igk-enviar" ${env.pode ? '' : 'disabled'}>Enviar</button>` : '<p style="font-size:13px;color:var(--apagado);margin:0">Nenhum fluxo ativo ainda. Só fluxos ativos podem ser enviados.</p>'}
          <div class="igk-nota ${env.pode ? 'ok' : 'nao'}">${esc(env.motivo)}${env.pode && env.ate ? ` Dá até ${quando(env.ate)}.` : ''}</div><div id="igk-res"></div></div>
        <div class="igk-caixa"><h3>Fluxos por onde passou</h3>${d.fluxos.length ? d.fluxos.map((f) => `<div class="igk-item">${esc(f.nome)} <span class="igf-tag">${esc(SIT[f.situacao] || f.situacao)}</span><small>Entrou em ${quando(f.entrou_em)}</small></div>`).join('') : '<p style="font-size:13px;color:var(--apagado);margin:0">Nenhum ainda.</p>'}</div>
        <div class="igk-caixa"><h3>Comentários</h3>${d.comentarios.length ? d.comentarios.map((x) => `<div class="igk-item">${esc(x.texto)}<small>${quando(x.recebido_em)}${x.anuncio ? ' · anúncio' : ''}${x.eh_resposta ? ' · resposta a outro comentário' : ''} · ${x.respondido ? 'respondido' : 'sem resposta'}${x.oculto ? ' · oculto' : ''}</small></div>`).join('') : '<p style="font-size:13px;color:var(--apagado);margin:0">Nenhum comentário guardado.</p>'}</div>
      </div></div></div>`;
    const post = (b) => E.ctx.postJson('/api/ig/contatos', { id: c.pessoa_id, ...b });
    const erro = (e) => { el.querySelector('#igk-res').innerHTML = `<div class="igk-erro">${esc(e.mensagemUsuario || e.message)}</div>`; };
    el.querySelector('#igk-pausa').onclick = async () => { try { await post({ acao: 'pausar', pausado: !c.pausado }); abrir(id); } catch (e) { erro(e); } };
    el.querySelector('#igk-por').onclick = async () => { const v = el.querySelector('#igk-nova').value.trim(); if (!v) return; try { await post({ acao: 'etiquetas', colocar: [v] }); abrir(id); } catch (e) { erro(e); } };
    el.querySelectorAll('[data-tirar]').forEach((b) => { b.onclick = async () => { try { await post({ acao: 'etiquetas', tirar: [b.dataset.tirar] }); abrir(id); } catch (e) { erro(e); } }; });
    const env2 = el.querySelector('#igk-enviar');
    if (env2) env2.onclick = async () => {
      const sel = el.querySelector('#igk-fluxo');
      if (!confirm(`Enviar "${sel.options[sel.selectedIndex].text}" para @${c.usuario || 'esta pessoa'} agora?`)) return;
      env2.disabled = true;
      try {
        const r = await post({ acao: 'enviar_fluxo', fluxo_id: Number(sel.value) });
        el.querySelector('#igk-res').innerHTML = `<div class="igk-ok">Enviado ${r.como === 'privada' ? 'como resposta ao comentário' : 'pelo direct'}.</div>`;
        setTimeout(() => abrir(id), 1500);
      } catch (e) { erro(e); env2.disabled = false; }
    };
  }

  window.IgContatos = { render };
})();
