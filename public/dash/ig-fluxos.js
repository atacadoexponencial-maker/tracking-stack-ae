// Automação do Instagram: lista de fluxos e construtor visual (S18-06,
// spec-manychat-proprio.md). Visual = protótipo aprovado em 22/12/2026
// (public/prototipos/construtor-instagram.html).
//
// Cliente fino: a tela só desenha, arrasta e manda o quadro. Pendências,
// regras da Meta, publicar e números vêm do servidor (/api/ig/fluxos e
// /api/ig/numeros). Todo texto vindo do banco passa por esc().
(function () {
  const ESTILO = `
  .igf{--ig1:#f58529;--ig2:#dd2a7b;--ig3:#8134af}
  .igf-lista{display:grid;gap:10px;max-width:980px}
  .igf-topo{display:flex;align-items:center;gap:12px;margin-bottom:14px;flex-wrap:wrap}
  .igf-topo h2{font-size:16px;margin:0}
  .igf-sp{flex:1}
  .igf-bt{font:inherit;cursor:pointer;border-radius:8px;border:1px solid var(--fio);background:var(--etiqueta);padding:7px 14px;color:var(--tinta)}
  .igf-bt:hover{border-color:var(--tinta)}
  .igf-bt:disabled{opacity:.5;cursor:not-allowed}
  .igf-bt.pri{background:var(--tinta);color:#fff;border-color:var(--tinta)}
  .igf-linha{display:flex;align-items:center;gap:14px;padding:14px 16px;border:1px solid var(--fio);border-radius:12px;background:var(--etiqueta);cursor:pointer}
  .igf-linha:hover{border-color:var(--tinta)}
  .igf-linha b{font-size:14px}
  .igf-linha small{display:block;color:var(--apagado);font-size:12px;margin-top:2px}
  .igf-tag{font-size:11px;padding:3px 8px;border-radius:99px;background:var(--papel-escuro);color:var(--apagado);font-weight:500;white-space:nowrap}
  .igf-tag.on{background:#e3f3ea;color:var(--alta-texto)}
  .igf-tag.alerta{background:#fbf3e4;color:var(--alerta-texto)}
  .igf-vazio{padding:40px;text-align:center;color:var(--apagado);border:1px dashed var(--fio);border-radius:12px}
  .igf-ed{display:grid;grid-template-rows:auto 1fr;height:calc(100vh - 150px);min-height:560px;border:1px solid var(--fio);border-radius:14px;overflow:hidden;background:var(--etiqueta)}
  .igf-cab{display:flex;align-items:center;gap:12px;padding:10px 16px;border-bottom:1px solid var(--fio);flex-wrap:wrap}
  .igf-cab input.igf-nome{font:inherit;font-weight:700;font-size:15px;border:1px solid transparent;background:none;border-radius:6px;padding:4px 6px;flex:1;min-width:220px;max-width:440px;color:var(--tinta)}
  .igf-cab input.igf-nome:hover,.igf-cab input.igf-nome:focus{border-color:var(--fio);background:#fff}
  .igf-salvo{font-size:12px;color:var(--apagado)}
  .igf-corpo{display:grid;grid-template-columns:184px 1fr 320px;min-height:0}
  .igf-paleta{border-right:1px solid var(--fio);padding:14px;overflow:auto}
  .igf-paleta h3{font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--apagado);margin:14px 0 8px;font-weight:500}
  .igf-paleta h3:first-child{margin-top:0}
  .igf-item{display:flex;align-items:center;gap:9px;padding:7px 8px;border-radius:10px;cursor:pointer;margin-bottom:3px;border:1px solid transparent;font-size:13px;background:none;width:100%;text-align:left;color:var(--tinta);font-family:inherit}
  .igf-item:hover{background:var(--papel);border-color:var(--fio)}
  .igf-ic{width:28px;height:28px;border-radius:8px;display:grid;place-items:center;font-size:13px;flex:none;color:#fff}
  .igf-ic.gat{background:linear-gradient(135deg,var(--ig1),var(--ig2),var(--ig3))}
  .igf-ic.msg{background:var(--info)}.igf-ic.cond{background:var(--alerta)}.igf-ic.acao{background:var(--alta)}.igf-ic.esp{background:var(--apagado)}
  .igf-quadro{position:relative;overflow:hidden;background-color:var(--papel);background-image:radial-gradient(var(--fio) 1px,transparent 1px);background-size:22px 22px;cursor:grab;touch-action:none}
  .igf-quadro.arrastando{cursor:grabbing}
  .igf-mundo{position:absolute;left:0;top:0;transform-origin:0 0}
  .igf-fios{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
  .igf-fios path{fill:none;stroke:#a89f92;stroke-width:2}
  .igf-fios path.ativo{stroke:var(--tinta);stroke-width:2.5}
  .igf-fios text{font-size:11px;fill:var(--apagado);font-weight:500}
  .igf-no{position:absolute;width:250px;background:var(--etiqueta);border:1.5px solid var(--fio);border-radius:14px;box-shadow:0 1px 2px rgba(0,0,0,.04),0 6px 18px rgba(22,21,19,.06);cursor:pointer;user-select:none}
  .igf-no:hover{box-shadow:0 2px 4px rgba(0,0,0,.06),0 12px 28px rgba(22,21,19,.10)}
  .igf-no.sel{border-color:var(--tinta);box-shadow:0 0 0 3px rgba(22,21,19,.08),0 12px 28px rgba(22,21,19,.10)}
  .igf-no.pend{border-color:var(--alerta)}
  .igf-no .t{display:flex;align-items:center;gap:10px;padding:12px 14px 8px}
  .igf-no .t b{font-size:13px}.igf-no .t small{display:block;font-size:11px;color:var(--apagado)}
  .igf-no .c{padding:0 14px 12px;font-size:12.5px;color:#3b3833;line-height:1.45;word-break:break-word}
  .igf-bolha{background:var(--papel);border-radius:12px 12px 12px 4px;padding:8px 10px;margin-top:4px;white-space:pre-wrap}
  .igf-bz{margin-top:6px;border:1px solid var(--fio);border-radius:8px;padding:5px;text-align:center;font-size:12px;color:var(--info);font-weight:500;background:#fff}
  .igf-chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
  .igf-chip{font-size:11px;background:var(--papel-escuro);border-radius:99px;padding:2px 8px}
  .igf-no .m{display:flex;gap:12px;border-top:1px solid var(--papel-escuro);padding:8px 14px;font-size:11px;color:var(--apagado);flex-wrap:wrap}
  .igf-no .m b{color:var(--tinta);font-size:12px}
  .igf-no .p{font-size:11px;color:var(--alerta-texto);padding:0 14px 10px}
  .igf-porta{position:absolute;right:-7px;width:12px;height:12px;border-radius:50%;background:#fff;border:2px solid #a89f92}
  .igf-ent{position:absolute;left:-7px;top:22px;width:12px;height:12px;border-radius:50%;background:#fff;border:2px solid #a89f92}
  .igf-zoom{position:absolute;left:14px;bottom:14px;display:flex;gap:6px}
  .igf-zoom .igf-bt{width:34px;height:34px;padding:0}
  .igf-dica{position:absolute;right:14px;bottom:14px;font-size:12px;color:var(--apagado);background:var(--etiqueta);border:1px solid var(--fio);padding:6px 10px;border-radius:8px}
  .igf-lado{border-left:1px solid var(--fio);overflow:auto;display:flex;flex-direction:column}
  .igf-abas{display:flex;border-bottom:1px solid var(--fio)}
  .igf-abas button{flex:1;border:0;border-radius:0;padding:12px;background:none;color:var(--apagado);border-bottom:2px solid transparent;font:inherit;cursor:pointer}
  .igf-abas button.on{color:var(--tinta);border-bottom-color:var(--tinta);font-weight:700}
  .igf-painel{padding:16px}
  .igf-painel label{display:block;font-size:12px;color:var(--apagado);margin:14px 0 6px;font-weight:500}
  .igf-painel input,.igf-painel textarea,.igf-painel select{width:100%;font:inherit;border:1px solid var(--fio);border-radius:8px;padding:8px 10px;background:#fff;color:var(--tinta);box-sizing:border-box}
  .igf-painel textarea{min-height:90px;resize:vertical}
  .igf-nota{font-size:12px;color:var(--alerta-texto);background:#fbf3e4;border-radius:8px;padding:8px 10px;margin-top:12px;line-height:1.4}
  .igf-ajuda{font-size:11px;color:var(--apagado);margin-top:4px}
  .igf-bl{display:grid;grid-template-columns:1fr 1fr auto;gap:6px;margin-bottom:6px}
  .igf-cel{margin:6px auto;width:260px;height:520px;border-radius:38px;background:#111;padding:12px;box-shadow:0 20px 40px rgba(0,0,0,.18)}
  .igf-tela{background:#fff;border-radius:28px;height:100%;display:flex;flex-direction:column;overflow:hidden}
  .igf-tela .bar{display:flex;align-items:center;gap:8px;padding:30px 14px 10px;border-bottom:1px solid #eee;font-size:13px;font-weight:700}
  .igf-av{width:28px;height:28px;border-radius:50%;background:linear-gradient(135deg,var(--ig1),var(--ig2),var(--ig3))}
  .igf-conv{flex:1;padding:12px;display:flex;flex-direction:column;gap:8px;overflow:auto;font-size:13px}
  .igf-msg{max-width:82%;padding:8px 12px;border-radius:18px;line-height:1.35;animation:igfEntra .3s ease;white-space:pre-wrap}
  .igf-msg.eles{background:#efefef;align-self:flex-start}.igf-msg.eu{background:#3797f0;color:#fff;align-self:flex-end}
  .igf-msg .bt{display:block;margin-top:6px;background:#fff;color:#3797f0;border-radius:10px;padding:6px;text-align:center;font-weight:700}
  @keyframes igfEntra{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
  .igf-pends{margin:0;padding:0 0 0 18px;font-size:12.5px;line-height:1.6;color:var(--alerta-texto)}
  @media (max-width: 900px){.igf-corpo{grid-template-columns:1fr}.igf-paleta{display:flex;flex-wrap:wrap;gap:4px;border-right:0;border-bottom:1px solid var(--fio)}.igf-paleta h3{width:100%}.igf-item{width:auto}.igf-quadro{min-height:420px}.igf-ed{height:auto}.igf-lado{border-left:0;border-top:1px solid var(--fio)}}
  `;

  const CATALOGO = {
    gatilho: { ic: '💬', cls: 'gat', sub: 'Quando', titulo: 'Gatilho' },
    direct: { ic: '➤', cls: 'msg', sub: 'Mensagem', titulo: 'Mandar direct' },
    resposta_publica: { ic: '↩', cls: 'msg', sub: 'Resposta pública', titulo: 'Responder no comentário' },
    pedir_dado: { ic: '✎', cls: 'msg', sub: 'Pergunta', titulo: 'Pedir e-mail ou telefone' },
    etiqueta: { ic: '#', cls: 'acao', sub: 'Ação', titulo: 'Etiqueta' },
    equipe: { ic: '👤', cls: 'acao', sub: 'Ação', titulo: 'Passar para a equipe' },
    esperar: { ic: '⏱', cls: 'esp', sub: 'Esperar', titulo: 'Esperar' },
    segue: { ic: '?', cls: 'cond', sub: 'Decidir', titulo: 'Segue o perfil?' },
    clicou: { ic: '?', cls: 'cond', sub: 'Decidir', titulo: 'Clicou no link?' },
    tem_etiqueta: { ic: '?', cls: 'cond', sub: 'Decidir', titulo: 'Tem a etiqueta?' },
    fim: { ic: '■', cls: 'esp', sub: 'Fim', titulo: 'Encerrar' },
  };
  const GATILHO_NOME = { comentario: 'Comentou no post ou reels', dm_palavra: 'Mandou palavra no direct', story_resposta: 'Respondeu um story', story_mencao: 'Mencionou em story', boas_vindas: 'Primeira mensagem (boas-vindas)' };
  const PALETA = [
    ['Quando', [['gatilho:comentario', '💬', 'gat', 'Comentou no post'], ['gatilho:dm_palavra', '✉️', 'gat', 'Palavra no direct'], ['gatilho:story_resposta', '◎', 'gat', 'Respondeu story'], ['gatilho:story_mencao', '@', 'gat', 'Menção em story'], ['gatilho:boas_vindas', '👋', 'gat', 'Boas-vindas']]],
    ['Fazer', [['direct', '➤', 'msg', 'Mandar direct'], ['resposta_publica', '↩', 'msg', 'Responder comentário'], ['pedir_dado', '✎', 'msg', 'Pedir e-mail ou telefone'], ['etiqueta', '#', 'acao', 'Colocar etiqueta'], ['equipe', '👤', 'acao', 'Passar para a equipe']]],
    ['Decidir', [['segue', '?', 'cond', 'Segue o perfil?'], ['clicou', '?', 'cond', 'Clicou no link?'], ['tem_etiqueta', '?', 'cond', 'Tem a etiqueta?'], ['esperar', '⏱', 'esp', 'Esperar'], ['fim', '■', 'esp', 'Encerrar']]],
  ];
  const DADOS_NOVOS = {
    direct: () => ({ texto: '', botoes: [] }), resposta_publica: () => ({ variacoes: ['Te mandei no direct! 💌'] }),
    pedir_dado: () => ({ campo: 'email', pergunta: 'Qual é o seu melhor e-mail?' }), etiqueta: () => ({ colocar: [], tirar: [] }),
    esperar: () => ({ segundos: 600 }), tem_etiqueta: () => ({ etiqueta: '' }), equipe: () => ({}), segue: () => ({}), clicou: () => ({}), fim: () => ({}),
  };
  const NOME_SAIDA = { proximo: 'próximo', sim: 'sim', nao: 'não', recebido: 'respondeu' };

  // Mesmas saídas do servidor (_ig-fluxos.js TIPOS). Só para desenhar; quem decide é o servidor.
  function saidas(n) {
    const d = n.dados || {};
    if (n.tipo === 'direct') return ['proximo', ...(d.botoes || []).map((b, i) => (b.url ? `link:${i}` : `botao:${i}`))];
    if (n.tipo === 'segue' || n.tipo === 'tem_etiqueta' || n.tipo === 'clicou') return ['sim', 'nao'];
    if (n.tipo === 'pedir_dado') return ['recebido'];
    if (n.tipo === 'equipe' || n.tipo === 'fim') return [];
    return ['proximo'];
  }
  const nomeSaida = (n, s) => (s.startsWith('botao:') ? `botão "${((n.dados.botoes || [])[Number(s.slice(6))] || {}).titulo || '?'}"`
    : s.startsWith('link:') ? `abriu "${((n.dados.botoes || [])[Number(s.slice(5))] || {}).titulo || '?'}"` : NOME_SAIDA[s] || s);
  // Mesma regra do servidor (segundosDe em _ig-fluxos.js).
  const segundosDe = (d) => (d.segundos !== undefined && d.segundos !== null && d.segundos !== '' ? Number(d.segundos) : Number(d.minutos) * 60);
  const tempoTexto = (s) => (s >= 3600 && s % 3600 === 0 ? `${s / 3600} hora${s > 3600 ? 's' : ''}` : s >= 60 && s % 60 === 0 ? `${s / 60} minuto${s > 60 ? 's' : ''}` : `${s} segundo${s === 1 ? '' : 's'}`);
  const comNome = (t) => String(t || '').split('{nome}').join('Ana');

  const E = { vista: 'lista', fluxo: null, sel: null, z: 0.7, px: 20, py: 40, aba: 'editar', salvando: null, estado: '', numeros: null, ctx: null, erro: '' };

  function estilo() {
    if (document.getElementById('igf-css')) return;
    const s = document.createElement('style'); s.id = 'igf-css'; s.textContent = ESTILO; document.head.appendChild(s);
  }

  const raiz = () => document.getElementById('ig-fluxos-conteudo');

  async function render(ctx) {
    E.ctx = ctx; estilo();
    const el = raiz(); if (!el) return;
    el.classList.add('igf');
    const id = new URLSearchParams(location.hash.split('?')[1] || '').get('fluxo');
    if (id && (!E.fluxo || String(E.fluxo.id) !== id)) return abrir(Number(id));
    if (!id) { E.vista = 'lista'; E.fluxo = null; return lista(); }
    desenharEditor();
  }

  // Abas da tela: fluxos e comentários (S20, public/dash/ig-comentarios.js).
  const abaAtual = () => new URLSearchParams(location.hash.split('?')[1] || '').get('aba') === 'comentarios' ? 'comentarios' : 'fluxos';
  const abasTopo = (a) => `<div class="igf-abas" style="max-width:980px;margin-bottom:14px"><button data-aba-topo="fluxos" class="${a === 'fluxos' ? 'on' : ''}">Fluxos</button><button data-aba-topo="comentarios" class="${a === 'comentarios' ? 'on' : ''}">Comentários</button></div>`;
  function ligarAbasTopo(el) {
    el.querySelectorAll('[data-aba-topo]').forEach((b) => { b.onclick = () => { location.hash = b.dataset.abaTopo === 'comentarios' ? '#ig-fluxos?aba=comentarios' : '#ig-fluxos'; }; });
  }

  async function lista() {
    const { esc } = E.ctx; const el = raiz();
    if (abaAtual() === 'comentarios' && window.IgComentarios) {
      el.innerHTML = abasTopo('comentarios') + '<div id="igf-comentarios"></div>';
      ligarAbasTopo(el);
      return window.IgComentarios.render(el.querySelector('#igf-comentarios'), E.ctx);
    }
    el.innerHTML = '<p style="color:var(--apagado)">Carregando…</p>';
    let d;
    try { d = await E.ctx.fetchJson('/api/ig/fluxos'); } catch { el.innerHTML = '<div class="igf-vazio">Não foi possível carregar os fluxos. Recarregue a página.</div>'; return; }
    const fl = d.fluxos || [];
    const sit = (f) => (f.situacao === 'ativo' ? '<span class="igf-tag on">Ativo</span>' : f.situacao === 'pausado' ? '<span class="igf-tag">Pausado</span>' : '<span class="igf-tag">Rascunho</span>');
    el.innerHTML = abasTopo('fluxos') + `<div class="igf-topo"><span class="igf-sp"></span><button class="igf-bt pri" id="igf-novo">+ Novo fluxo</button></div>
      <div class="igf-lista">${fl.length ? fl.map((f) => `<div class="igf-linha" data-id="${f.id}" role="button" tabindex="0"><span class="igf-ic gat">💬</span><div style="flex:1"><b>${esc(f.nome)}</b><small>${esc(GATILHO_NOME[f.gatilho?.gatilho] || 'Sem gatilho')}${(f.gatilho?.palavras || []).length ? ' · ' + esc(f.gatilho.palavras.join(', ')) : ''}</small></div>${f.mudancas_nao_publicadas ? '<span class="igf-tag alerta">Mudanças não publicadas</span>' : ''}${f.pendencias ? `<span class="igf-tag alerta">${f.pendencias} pendência${f.pendencias > 1 ? 's' : ''}</span>` : ''}${sit(f)}</div>`).join('') : '<div class="igf-vazio">Nenhum fluxo ainda. Crie o primeiro para responder comentários e mensagens do Instagram sozinho.</div>'}</div>`;
    ligarAbasTopo(el);
    el.querySelector('#igf-novo').onclick = async () => {
      try { const r = await E.ctx.postJson('/api/ig/fluxos', { acao: 'criar', nome: 'Novo fluxo' }); ir(r.fluxo.id); } catch (e) { alert(e.mensagemUsuario || e.message); }
    };
    el.querySelectorAll('.igf-linha').forEach((l) => { l.onclick = () => ir(l.dataset.id); l.onkeydown = (ev) => { if (ev.key === 'Enter') ir(l.dataset.id); }; });
  }

  function ir(id) { location.hash = id ? `#ig-fluxos?fluxo=${id}` : '#ig-fluxos'; }

  async function abrir(id) {
    raiz().innerHTML = '<p style="color:var(--apagado)">Carregando…</p>';
    try {
      const d = await E.ctx.fetchJson(`/api/ig/fluxos?id=${id}`);
      E.fluxo = d.fluxo; E.vista = 'editor'; E.sel = null; E.estado = '';
      E.numeros = null;
      E.ctx.fetchJson(`/api/ig/numeros?id=${id}&dias=30`).then((n) => { E.numeros = n; desenharQuadro(); }).catch(() => {});
      E.enquadrar = true;
      desenharEditor();
    } catch { raiz().innerHTML = '<div class="igf-vazio">Não foi possível abrir o fluxo. <a href="#ig-fluxos">Voltar</a></div>'; }
  }

  // Enquadra todos os cartões no quadro visível (precisa do quadro já desenhado).
  function ajustarZoom() {
    const ns = E.fluxo.rascunho.nos;
    const q = raiz().querySelector('#igf-quadro');
    const larg = q ? q.clientWidth : 800, alt = q ? q.clientHeight : 560;
    const minX = Math.min(...ns.map((n) => n.x)), maxX = Math.max(...ns.map((n) => n.x + 256));
    const minY = Math.min(...ns.map((n) => n.y)), maxY = Math.max(...ns.map((n) => n.y + 190));
    const cabe = Math.min(1, (larg - 60) / (maxX - minX + 40), (alt - 90) / (maxY - minY + 60));
    // Fluxo grande: em vez de encolher até ficar ilegível, começa legível pelo gatilho.
    E.z = cabe >= 0.62 ? cabe : 0.72;
    E.px = 30 - minX * E.z; E.py = (cabe >= 0.62 ? 30 : Math.max(20, (alt - (maxY - minY) * E.z) / 2)) - minY * E.z;
  }

  const g = () => E.fluxo.rascunho;
  const noDe = (id) => g().nos.find((n) => n.id === id);
  const pendDe = (id) => (E.fluxo.pendencias || []).filter((p) => p.no === id);

  function desenharEditor() {
    const { esc } = E.ctx; const f = E.fluxo;
    const sit = f.situacao === 'ativo' ? '<span class="igf-tag on">Ativo</span>' : f.situacao === 'pausado' ? '<span class="igf-tag">Pausado</span>' : '<span class="igf-tag">Rascunho</span>';
    raiz().innerHTML = `<div class="igf-ed">
      <div class="igf-cab"><a href="#ig-fluxos" class="igf-bt" aria-label="Voltar para a lista">←</a>
        <input class="igf-nome" id="igf-nome" value="${esc(f.nome)}" aria-label="Nome do fluxo" maxlength="100">
        ${sit}${f.mudancas_nao_publicadas ? '<span class="igf-tag alerta">Mudanças não publicadas</span>' : ''}<span class="igf-salvo" id="igf-salvo">${esc(E.estado)}</span>
        <span class="igf-sp"></span>
        <button class="igf-bt" id="igf-testar">Prévia no celular</button>
        ${f.situacao === 'ativo' ? '<button class="igf-bt" id="igf-pausar">Pausar</button>' : ''}
        <button class="igf-bt pri" id="igf-publicar">${f.situacao === 'ativo' ? 'Publicar mudanças' : 'Publicar'}</button></div>
      <div class="igf-corpo">
        <div class="igf-paleta">${PALETA.map(([h, its]) => `<h3>${h}</h3>${its.map(([k, ic, cls, nome]) => `<button type="button" class="igf-item" data-add="${k}"><span class="igf-ic ${cls}">${ic}</span>${nome}</button>`).join('')}`).join('')}</div>
        <div class="igf-quadro" id="igf-quadro"><div class="igf-mundo" id="igf-mundo"><svg class="igf-fios" id="igf-fios" width="4000" height="3000"></svg></div>
          <div class="igf-zoom"><button class="igf-bt" id="igf-zm" aria-label="Diminuir">−</button><button class="igf-bt" id="igf-zp" aria-label="Aumentar">+</button><button class="igf-bt" id="igf-zc" style="width:auto;padding:0 12px">Centralizar</button></div>
          <div class="igf-dica">Arraste os cartões · arraste o fundo para mover</div></div>
        <div class="igf-lado"><div class="igf-abas"><button data-aba="editar" class="${E.aba === 'editar' ? 'on' : ''}">Editar etapa</button><button data-aba="celular" class="${E.aba === 'celular' ? 'on' : ''}">Prévia no celular</button></div><div class="igf-painel" id="igf-painel"></div></div>
      </div></div>`;
    const $ = (s) => raiz().querySelector(s);
    $('#igf-nome').onchange = (e) => { E.fluxo.nome = e.target.value; salvar(); };
    $('#igf-testar').onclick = () => { E.aba = 'celular'; desenharEditor(); };
    $('#igf-publicar').onclick = publicar;
    if ($('#igf-pausar')) $('#igf-pausar').onclick = pausar;
    raiz().querySelectorAll('.igf-abas button').forEach((b) => { b.onclick = () => { E.aba = b.dataset.aba; desenharEditor(); }; });
    raiz().querySelectorAll('[data-add]').forEach((b) => { b.onclick = () => adicionar(b.dataset.add); });
    $('#igf-zp').onclick = () => { E.z = Math.min(1.5, E.z + 0.1); desenharQuadro(); };
    $('#igf-zm').onclick = () => { E.z = Math.max(0.35, E.z - 0.1); desenharQuadro(); };
    $('#igf-zc').onclick = () => { ajustarZoom(); desenharQuadro(); };
    ligarArrasto();
    if (E.enquadrar) { ajustarZoom(); E.enquadrar = false; }
    desenharQuadro();
    painel();
  }

  function corpoCartao(n) {
    const { esc } = E.ctx; const d = n.dados || {};
    if (n.tipo === 'gatilho') {
      const pal = d.qualquer_comentario ? ['qualquer comentário'] : (d.palavras || []);
      const post = d.gatilho === 'comentario' && d.midia && d.midia !== 'qualquer' ? `<div class="igf-ajuda">Só no post: ${esc(d.midia_legenda || d.midia)}</div>` : '';
      return `${esc(GATILHO_NOME[d.gatilho] || 'Escolha o gatilho')}${pal.length ? `<div class="igf-chips">${pal.map((p) => `<span class="igf-chip">${esc(p)}</span>`).join('')}</div>` : ''}${post}${d.gatilho === 'story_resposta' && d.coracao ? '<div class="igf-ajuda">❤️ reage à resposta</div>' : ''}`;
    }
    if (n.tipo === 'direct') return `${d.imagem ? `<img src="${esc(d.imagem)}" alt="" style="width:100%;border-radius:10px;margin-top:4px;display:block;max-height:140px;object-fit:cover">` : ''}<div class="igf-bolha">${esc(d.texto || 'Escreva a mensagem')}</div>${(d.botoes || []).map((b) => `<div class="igf-bz">${esc(b.titulo || 'Botão')}${b.url ? ' ↗' : ''}</div>`).join('')}`;
    if (n.tipo === 'resposta_publica') return `<div class="igf-bolha">${esc((d.variacoes || [])[0] || '')}</div>${(d.variacoes || []).length > 1 ? `<div class="igf-ajuda">${d.variacoes.length} variações sorteadas</div>` : ''}`;
    if (n.tipo === 'pedir_dado') return `<div class="igf-bolha">${esc(d.pergunta || '')}</div><div class="igf-ajuda">Guarda o ${d.campo === 'telefone' ? 'telefone' : 'e-mail'} no contato</div>`;
    if (n.tipo === 'etiqueta') return `<div class="igf-chips">${(d.colocar || []).map((p) => `<span class="igf-chip">+ ${esc(p)}</span>`).join('')}${(d.tirar || []).map((p) => `<span class="igf-chip">− ${esc(p)}</span>`).join('')}</div>`;
    if (n.tipo === 'esperar') return tempoTexto(segundosDe(d) || 0);
    if (n.tipo === 'clicou') return 'Confere se a pessoa abriu algum link deste fluxo';
    if (n.tipo === 'segue') return 'Confere se a pessoa segue @felipesantosae';
    if (n.tipo === 'tem_etiqueta') return `Etiqueta: <b>${esc(d.etiqueta || '?')}</b>`;
    if (n.tipo === 'equipe') return 'Pausa a automação para alguém da equipe responder';
    return 'O fluxo termina aqui';
  }

  function metricas(n) {
    const m = E.numeros?.nos?.[n.id];
    if (!m) return '';
    const itens = Object.entries(m).filter(([, v]) => v !== null && v !== undefined);
    if (!itens.length) return '';
    return `<div class="m">${itens.map(([k, v]) => `<span><b>${Number(v).toLocaleString('pt-BR')}</b> ${E.ctx.esc(k)}</span>`).join('')}</div>`;
  }

  function desenharQuadro() {
    const mundo = raiz().querySelector('#igf-mundo'); if (!mundo) return;
    const { esc } = E.ctx;
    mundo.querySelectorAll('.igf-no').forEach((e) => e.remove());
    for (const n of g().nos) {
      const c = CATALOGO[n.tipo] || CATALOGO.fim;
      const el = document.createElement('div');
      const pend = pendDe(n.id);
      el.className = 'igf-no' + (n.id === E.sel ? ' sel' : '') + (pend.length ? ' pend' : '');
      el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; el.dataset.id = n.id;
      const ss = saidas(n);
      const portas = ss.map((s, i) => `<span class="igf-porta" style="top:${ss.length > 1 ? 18 + (i * 64) / Math.max(1, ss.length - 1) + '%' : '22px'};border-color:${s === 'sim' ? 'var(--alta)' : s === 'nao' ? 'var(--queda)' : '#a89f92'}"></span>`).join('');
      const titulo = n.tipo === 'etiqueta' ? 'Etiqueta' : c.titulo;
      el.innerHTML = `${n.tipo !== 'gatilho' ? '<span class="igf-ent"></span>' : ''}<div class="t"><span class="igf-ic ${c.cls}">${c.ic}</span><div><small>${c.sub}</small><b>${esc(titulo)}</b></div></div><div class="c">${corpoCartao(n)}</div>${pend.length ? `<div class="p">⚠ ${esc(pend[0].problema)}${pend.length > 1 ? ` (+${pend.length - 1})` : ''}</div>` : ''}${metricas(n)}${portas}`;
      mundo.appendChild(el);
    }
    mundo.style.transform = `translate(${E.px}px,${E.py}px) scale(${E.z})`;
    fios();
  }

  function fios() {
    const mundo = raiz().querySelector('#igf-mundo'); const svg = raiz().querySelector('#igf-fios'); if (!svg) return;
    let h = '';
    for (const a of g().arestas) {
      const A = noDe(a.de), B = noDe(a.para); if (!A || !B) continue;
      const elA = mundo.querySelector(`.igf-no[data-id="${CSS.escape(a.de)}"]`); const hA = elA ? elA.offsetHeight : 120;
      const ss = saidas(A); const i = Math.max(0, ss.indexOf(a.saida));
      const y1 = A.y + (ss.length > 1 ? hA * (0.18 + (i * 0.64) / Math.max(1, ss.length - 1)) + 6 : 28);
      const x1 = A.x + 256, x2 = B.x - 6, y2 = B.y + 28;
      let d;
      if (x2 < x1 + 20) { const by = Math.max(A.y + hA, B.y + 160) + 40; d = `M${x1} ${y1} C${x1 + 60} ${y1},${x1 + 60} ${by},${x1} ${by} L${x2} ${by} C${x2 - 60} ${by},${x2 - 60} ${y2},${x2} ${y2}`; }
      else { const c = Math.max(60, (x2 - x1) / 2); d = `M${x1} ${y1} C${x1 + c} ${y1},${x2 - c} ${y2},${x2} ${y2}`; }
      h += `<path class="${a.de === E.sel || a.para === E.sel ? 'ativo' : ''}" d="${d}"/>`;
      if (ss.length > 1) h += `<text x="${x1 + 14}" y="${y1 - 8}">${E.ctx.esc(nomeSaida(A, a.saida))}</text>`;
    }
    svg.innerHTML = h;
  }

  function ligarArrasto() {
    const q = raiz().querySelector('#igf-quadro'); let drag = null;
    q.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.igf-zoom')) return;
      const no = e.target.closest('.igf-no');
      if (no) {
        const n = noDe(no.dataset.id); const mudou = E.sel !== n.id; E.sel = n.id;
        drag = { n, sx: e.clientX, sy: e.clientY, ox: n.x, oy: n.y, moveu: false };
        if (mudou) { if (E.aba !== 'editar') E.aba = 'editar'; desenharQuadro(); painel(); raiz().querySelectorAll('.igf-abas button').forEach((b) => b.classList.toggle('on', b.dataset.aba === E.aba)); }
      } else { drag = { fundo: true, sx: e.clientX, sy: e.clientY, ox: E.px, oy: E.py }; q.classList.add('arrastando'); }
      q.setPointerCapture(e.pointerId);
    });
    q.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (drag.fundo) { E.px = drag.ox + e.clientX - drag.sx; E.py = drag.oy + e.clientY - drag.sy; raiz().querySelector('#igf-mundo').style.transform = `translate(${E.px}px,${E.py}px) scale(${E.z})`; return; }
      const dx = (e.clientX - drag.sx) / E.z, dy = (e.clientY - drag.sy) / E.z;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moveu = true;
      drag.n.x = Math.round(drag.ox + dx); drag.n.y = Math.round(drag.oy + dy);
      const el = raiz().querySelector(`.igf-no[data-id="${CSS.escape(drag.n.id)}"]`); el.style.left = drag.n.x + 'px'; el.style.top = drag.n.y + 'px'; fios();
    });
    const fim = () => { if (drag && drag.moveu) salvar(); drag = null; q.classList.remove('arrastando'); };
    q.addEventListener('pointerup', fim); q.addEventListener('pointercancel', fim);
    q.addEventListener('wheel', (e) => { e.preventDefault(); E.z = Math.min(1.5, Math.max(0.35, E.z - e.deltaY * 0.001)); desenharQuadro(); }, { passive: false });
  }

  function novoId(tipo) { let i = 1; while (noDe(`${tipo}${i}`)) i++; return `${tipo}${i}`.slice(0, 40); }

  function adicionar(chave) {
    const [tipo, gatilho] = chave.split(':');
    if (tipo === 'gatilho') {
      const gn = g().nos.find((n) => n.tipo === 'gatilho');
      if (gn) { gn.dados = { ...gn.dados, gatilho }; E.sel = gn.id; desenharQuadro(); painel(); salvar(); return; }
    }
    const ref = noDe(E.sel);
    const id = novoId(tipo === 'gatilho' ? 'gatilho' : tipo.replace('_', ''));
    const n = { id, tipo, dados: tipo === 'gatilho' ? { gatilho, palavras: [] } : DADOS_NOVOS[tipo](), x: ref ? ref.x + 320 : 400, y: ref ? ref.y + 30 : 220 };
    g().nos.push(n);
    if (ref && tipo !== 'gatilho') {
      const livre = saidas(ref).find((s) => !g().arestas.some((a) => a.de === ref.id && a.saida === s));
      if (livre) g().arestas.push({ de: ref.id, saida: livre, para: id });
    }
    E.sel = id; E.aba = 'editar'; desenharEditor(); salvar();
  }

  const lista2 = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

  function painel() {
    const p = raiz().querySelector('#igf-painel'); if (!p) return;
    if (E.aba === 'celular') return previa(p);
    const { esc } = E.ctx; const n = noDe(E.sel);
    const pendGerais = (E.fluxo.pendencias || []).filter((x) => !x.no);
    if (!n) {
      p.innerHTML = `<p style="color:var(--apagado);font-size:13px">Escolha um cartão no quadro para editar, ou puxe uma etapa da lateral.</p>${pendGerais.length ? `<div class="igf-nota">${pendGerais.map((x) => esc(x.problema)).join('<br>')}</div>` : ''}`;
      return;
    }
    const c = CATALOGO[n.tipo]; const d = n.dados;
    let h = `<div style="display:flex;gap:10px;align-items:center"><span class="igf-ic ${c.cls}">${c.ic}</span><div><small style="color:var(--apagado);font-size:11px">${c.sub}</small><div style="font-weight:700">${esc(c.titulo)}</div></div></div>`;
    if (n.tipo === 'gatilho') {
      h += `<label for="igf-g">Quando</label><select id="igf-g">${Object.entries(GATILHO_NOME).map(([k, v]) => `<option value="${k}" ${d.gatilho === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
      if (d.gatilho === 'comentario') {
        const tem = d.midia && d.midia !== 'qualquer';
        h += `<label>Em qual post</label><div style="display:flex;gap:10px;align-items:center">${tem && d.midia_miniatura ? `<img src="${esc(d.midia_miniatura)}" alt="" style="width:44px;height:44px;border-radius:8px;object-fit:cover">` : ''}<div style="flex:1;font-size:12.5px">${tem ? esc(d.midia_legenda || 'Post escolhido') : 'Qualquer post ou reels'}</div></div>
          <div style="display:flex;gap:6px;margin-top:6px"><button class="igf-bt" id="igf-posts">Escolher post</button>${tem ? '<button class="igf-bt" id="igf-qualquer">Qualquer post</button>' : ''}</div><div id="igf-lista-posts"></div>`;
        h += `<label><input type="checkbox" id="igf-qq" ${d.qualquer_comentario ? 'checked' : ''} style="width:auto;margin-right:6px">Responder qualquer comentário</label>`;
      }
      if (d.gatilho === 'comentario' || d.gatilho === 'dm_palavra' || d.gatilho === 'story_resposta') h += `<label for="igf-pal">Palavras-chave (separe por vírgula)</label><input id="igf-pal" value="${esc((d.palavras || []).join(', '))}" ${d.qualquer_comentario ? 'disabled' : ''}><div class="igf-ajuda">Sem diferença de maiúscula e acento. Vale a palavra inteira.${d.gatilho === 'story_resposta' ? ' Vazio: responde qualquer resposta a story.' : ''}</div>`;
      if (d.gatilho === 'comentario') h += '<div class="igf-nota">Cada comentário recebe uma resposta no direct, em até 7 dias.</div>';
      if (d.gatilho === 'story_resposta') h += `<label><input type="checkbox" id="igf-cor" ${d.coracao ? 'checked' : ''} style="width:auto;margin-right:6px">Reagir com ❤️ à resposta</label>`;
      if (d.gatilho === 'boas_vindas') h += '<div class="igf-nota">Dispara só na primeira mensagem que a pessoa manda para o perfil.</div>';
    } else if (n.tipo === 'direct') {
      h += `<label>Imagem (opcional)</label>${d.imagem ? `<img src="${esc(d.imagem)}" alt="" style="width:100%;border-radius:10px;display:block;margin-bottom:6px">` : ''}<div style="display:flex;gap:6px"><label class="igf-bt" style="margin:0;display:inline-block;color:var(--tinta);font-weight:400">${d.imagem ? 'Trocar imagem' : 'Subir imagem'}<input type="file" id="igf-img" accept="image/png,image/jpeg" style="display:none"></label>${d.imagem ? '<button class="igf-bt" id="igf-imgx">Tirar imagem</button>' : ''}</div><div class="igf-ajuda" id="igf-img-aviso">JPG ou PNG até 1 MB. Com imagem, a mensagem vira um cartão: imagem, texto curto (até 80 caracteres) e botões.</div>`;
      h += `<label for="igf-t">${d.imagem ? 'Legenda do cartão' : 'Mensagem'}</label><textarea id="igf-t">${esc(d.texto || '')}</textarea><div class="igf-ajuda">${d.imagem ? 'Até 80 caracteres.' : 'Até 1.000 caracteres simples. Emojis contam mais.'} Escreva {nome} para usar o primeiro nome da pessoa.</div>`;
      h += '<label>Botões (até 3)</label>';
      (d.botoes || []).forEach((b, i) => { h += `<div class="igf-bl"><input data-bt="${i}" data-k="titulo" value="${esc(b.titulo || '')}" placeholder="Nome do botão"><input data-bt="${i}" data-k="url" value="${esc(b.url || '')}" placeholder="Link (opcional)"><button class="igf-bt" data-btx="${i}" aria-label="Tirar botão">×</button></div>${b.url ? `<div style="margin:-2px 0 8px"><input data-bt="${i}" data-k="etiqueta" value="${esc(b.etiqueta || '')}" placeholder="Etiqueta ao abrir o link (opcional)"></div>` : ''}`; });
      if ((d.botoes || []).length < 3) h += '<button class="igf-bt" id="igf-bmais">+ Botão</button>';
      h += '<div class="igf-ajuda">Botão com link abre o site e anota o clique. Botão sem link continua o fluxo quando a pessoa toca.</div>';
      h += '<div class="igf-nota">Regra da Meta: só dá para mandar até 24 horas depois da última mensagem da pessoa. Depois de um comentário, a primeira mensagem vai como resposta privada.</div>';
    } else if (n.tipo === 'resposta_publica') {
      h += `<label for="igf-v">Variações (uma por linha, uma é sorteada)</label><textarea id="igf-v">${esc((d.variacoes || []).join('\n'))}</textarea><div class="igf-ajuda">Só funciona em fluxos que começam por comentário.</div>`;
    } else if (n.tipo === 'pedir_dado') {
      h += `<label for="igf-campo">Pedir</label><select id="igf-campo"><option value="email" ${d.campo === 'email' ? 'selected' : ''}>E-mail</option><option value="telefone" ${d.campo === 'telefone' ? 'selected' : ''}>Telefone</option></select>`;
      h += `<label for="igf-perg">Pergunta</label><textarea id="igf-perg">${esc(d.pergunta || '')}</textarea><div class="igf-ajuda">Se a resposta vier errada, pede de novo uma vez.</div>`;
    } else if (n.tipo === 'etiqueta') {
      h += `<label for="igf-col">Colocar (separe por vírgula)</label><input id="igf-col" value="${esc((d.colocar || []).join(', '))}"><label for="igf-tir">Tirar</label><input id="igf-tir" value="${esc((d.tirar || []).join(', '))}">`;
    } else if (n.tipo === 'esperar') {
      const s = segundosDe(d) || 0; const un = s && s % 3600 === 0 ? 3600 : s && s % 60 === 0 ? 60 : 1;
      h += `<label for="igf-min">Esperar</label><div style="display:flex;gap:6px"><input id="igf-min" type="number" min="1" value="${s / un || 1}" style="flex:1"><select id="igf-un" style="width:120px"><option value="1" ${un === 1 ? 'selected' : ''}>segundos</option><option value="60" ${un === 60 ? 'selected' : ''}>minutos</option><option value="3600" ${un === 3600 ? 'selected' : ''}>horas</option></select></div><div class="igf-ajuda">De 1 segundo a 23 horas, por causa da janela de 24 horas da Meta. Esperas curtas saem na hora certa; a partir de 1 minuto, podem atrasar até 1 minuto.</div>`;
    } else if (n.tipo === 'tem_etiqueta') {
      h += `<label for="igf-et">Etiqueta</label><input id="igf-et" value="${esc(d.etiqueta || '')}">`;
    }
    const ss = saidas(n);
    if (ss.length) {
      h += '<label>Ligações</label>';
      for (const s of ss) {
        const atual = g().arestas.find((a) => a.de === n.id && a.saida === s)?.para || '';
        h += `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><span style="font-size:12px;min-width:90px">${esc(nomeSaida(n, s))} →</span><select data-saida="${esc(s)}"><option value="">(nenhum)</option>${g().nos.filter((o) => o.id !== n.id && o.tipo !== 'gatilho').map((o) => `<option value="${esc(o.id)}" ${o.id === atual ? 'selected' : ''}>${esc(CATALOGO[o.tipo].titulo)}${resumo(o) ? ': ' + esc(resumo(o)) : ''}</option>`).join('')}</select></div>`;
      }
    }
    const pend = pendDe(n.id);
    if (pend.length) h += `<div class="igf-nota">${pend.map((x) => esc(x.problema)).join('<br>')}</div>`;
    if (n.tipo !== 'gatilho') h += '<div style="margin-top:20px"><button class="igf-bt" id="igf-apagar">Apagar etapa</button></div>';
    p.innerHTML = h;
    ligarPainel(p, n);
  }

  const resumo = (o) => String(o.dados.texto || o.dados.pergunta || (o.dados.variacoes || [])[0] || o.dados.etiqueta || (o.dados.colocar || []).join(', ') || '').slice(0, 30);

  function ligarPainel(p, n) {
    const d = n.dados; const q = (s) => p.querySelector(s);
    const mudou = (redesenhar = false) => { desenharQuadro(); if (redesenhar) painel(); salvar(); };
    const on = (s, fn, ev = 'change') => { const el = q(s); if (el) el.addEventListener(ev, fn); };
    on('#igf-g', (e) => { d.gatilho = e.target.value; mudou(true); });
    on('#igf-qq', (e) => { d.qualquer_comentario = e.target.checked; mudou(true); });
    on('#igf-pal', (e) => { d.palavras = lista2(e.target.value); mudou(); });
    on('#igf-t', (e) => { d.texto = e.target.value; mudou(); });
    on('#igf-t', (e) => { d.texto = e.target.value; desenharQuadro(); }, 'input');
    p.querySelectorAll('[data-bt]').forEach((el) => el.addEventListener('change', () => {
      const b = d.botoes[Number(el.dataset.bt)]; const v = el.value.trim();
      if (el.dataset.k === 'url') { if (v) b.url = v; else { delete b.url; delete b.etiqueta; } } else if (el.dataset.k === 'etiqueta') { if (v) b.etiqueta = v; else delete b.etiqueta; } else b.titulo = v;
      // Botão que virou link perde a ligação da saída dele.
      g().arestas = g().arestas.filter((a) => !(a.de === n.id && !saidas(n).includes(a.saida)));
      mudou(true);
    }));
    p.querySelectorAll('[data-btx]').forEach((el) => el.addEventListener('click', () => {
      const i = Number(el.dataset.btx); d.botoes.splice(i, 1);
      const idx = (a) => (a.de === n.id && /^(botao|link):\d+$/.test(a.saida) ? Number(a.saida.split(':')[1]) : -1);
      g().arestas = g().arestas.filter((a) => idx(a) !== i)
        .map((a) => (idx(a) > i ? { ...a, saida: `${a.saida.split(':')[0]}:${idx(a) - 1}` } : a));
      mudou(true);
    }));
    on('#igf-bmais', () => { d.botoes = [...(d.botoes || []), { titulo: 'Quero' }]; mudou(true); }, 'click');
    on('#igf-v', (e) => { d.variacoes = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean); mudou(); });
    on('#igf-campo', (e) => { d.campo = e.target.value; mudou(); });
    on('#igf-perg', (e) => { d.pergunta = e.target.value; mudou(); });
    on('#igf-col', (e) => { d.colocar = lista2(e.target.value); mudou(); });
    on('#igf-tir', (e) => { d.tirar = lista2(e.target.value); mudou(); });
    const tempo = () => { d.segundos = Math.round(Number(q('#igf-min').value) * Number(q('#igf-un').value)); delete d.minutos; mudou(); };
    on('#igf-min', tempo); on('#igf-un', tempo);
    on('#igf-cor', (e) => { d.coracao = e.target.checked; mudou(); });
    on('#igf-imgx', () => { delete d.imagem; mudou(true); }, 'click');
    on('#igf-img', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const aviso = q('#igf-img-aviso'); aviso.textContent = 'Subindo…';
      const fd = new FormData(); fd.append('arquivo', f);
      try {
        const r = await fetch(`/api/email/imagens?key=${encodeURIComponent(E.ctx.key())}`, { method: 'POST', body: fd });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Não subiu');
        d.imagem = j.imagem.url; mudou(true);
      } catch (err) { aviso.textContent = err.message; }
    });
    on('#igf-qualquer', () => { d.midia = 'qualquer'; delete d.midia_legenda; delete d.midia_miniatura; mudou(true); }, 'click');
    on('#igf-posts', async () => {
      const box = q('#igf-lista-posts'); box.innerHTML = '<p class="igf-ajuda">Carregando posts…</p>';
      try {
        const { posts } = await E.ctx.fetchJson('/api/ig/posts');
        box.innerHTML = `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px;max-height:320px;overflow:auto">${posts.map((x, i) => `<button type="button" class="igf-item" data-post="${i}" title="${E.ctx.esc(x.legenda)}" style="display:block;padding:3px;border:1px solid var(--fio)">${x.miniatura ? `<img src="${E.ctx.esc(x.miniatura)}" alt="" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;display:block">` : '<div style="aspect-ratio:1;display:grid;place-items:center;background:var(--papel);border-radius:6px">▶</div>'}<span style="font-size:10.5px;display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;margin-top:3px">${E.ctx.esc(x.tipo)} · ${E.ctx.esc(x.legenda || 'sem legenda')}</span></button>`).join('')}</div>`;
        box.querySelectorAll('[data-post]').forEach((b) => b.addEventListener('click', () => {
          const x = posts[Number(b.dataset.post)];
          d.midia = x.id; d.midia_legenda = x.legenda.slice(0, 80) || x.tipo; if (x.miniatura) d.midia_miniatura = x.miniatura; else delete d.midia_miniatura;
          mudou(true);
        }));
      } catch { box.innerHTML = '<p class="igf-ajuda">Não foi possível buscar os posts.</p>'; }
    }, 'click');
    on('#igf-et', (e) => { d.etiqueta = e.target.value.trim(); mudou(); });
    p.querySelectorAll('[data-saida]').forEach((el) => el.addEventListener('change', () => {
      const s = el.dataset.saida;
      g().arestas = g().arestas.filter((a) => !(a.de === n.id && a.saida === s));
      if (el.value) g().arestas.push({ de: n.id, saida: s, para: el.value });
      mudou();
    }));
    on('#igf-apagar', () => {
      if (!confirm('Apagar esta etapa do rascunho?')) return;
      g().nos = g().nos.filter((x) => x.id !== n.id);
      g().arestas = g().arestas.filter((a) => a.de !== n.id && a.para !== n.id);
      E.sel = null; desenharQuadro(); painel(); salvar();
    }, 'click');
  }

  let timers = [];
  function previa(p) {
    const { esc } = E.ctx;
    p.innerHTML = '<div class="igf-cel"><div class="igf-tela"><div class="bar"><span class="igf-av"></span>felipesantosae</div><div class="igf-conv" id="igf-conv"></div></div></div><div style="text-align:center;margin-top:12px"><button class="igf-bt" id="igf-rodar">Rodar de novo</button></div><p class="igf-ajuda" style="text-align:center">Simulação do caminho principal. Nada é enviado.</p>';
    p.querySelector('#igf-rodar').onclick = () => previa(p);
    timers.forEach(clearTimeout); timers = [];
    const passos = [];
    const gat = g().nos.find((n) => n.tipo === 'gatilho');
    const gd = gat?.dados || {};
    const pal = (gd.palavras || [])[0] || 'oi';
    passos.push(['eles', gd.gatilho === 'comentario' ? `<i style="color:#888">Comentou:</i> ${esc(pal)}` : gd.gatilho === 'story_resposta' ? '<i style="color:#888">Respondeu seu story</i> 🔥' : gd.gatilho === 'story_mencao' ? '<i style="color:#888">Mencionou você no story</i>' : esc(gd.gatilho === 'dm_palavra' ? pal : 'Oi!')]);
    let atual = gat && g().arestas.find((a) => a.de === gat.id)?.para; let i = 0;
    while (atual && i++ < 12) {
      const n = noDe(atual); if (!n) break; const d = n.dados;
      let saida = 'proximo';
      if (n.tipo === 'direct') {
        passos.push(['eu', (d.imagem ? `<img src="${esc(d.imagem)}" alt="" style="width:100%;border-radius:12px;display:block;margin-bottom:6px">` : '') + esc(comNome(d.texto) || '…') + (d.botoes || []).map((b) => `<span class="bt">${esc(b.titulo || 'Botão')}</span>`).join('')]);
        const bi = (d.botoes || []).findIndex((b) => !b.url);
        if (bi >= 0) { passos.push(['eles', esc(d.botoes[bi].titulo)]); saida = `botao:${bi}`; }
      } else if (n.tipo === 'resposta_publica') passos.push(['eu', `<i style="opacity:.8">No comentário:</i> ${esc((d.variacoes || [])[0] || '')}`]);
      else if (n.tipo === 'pedir_dado') { passos.push(['eu', esc(comNome(d.pergunta))]); passos.push(['eles', d.campo === 'telefone' ? '(85) 99999-0000' : 'ana@loja.com']); saida = 'recebido'; }
      else if (n.tipo === 'clicou') saida = 'nao';
      else if (n.tipo === 'segue' || n.tipo === 'tem_etiqueta') saida = 'sim';
      else if (n.tipo === 'equipe' || n.tipo === 'fim') break;
      atual = g().arestas.find((a) => a.de === n.id && a.saida === saida)?.para;
    }
    const conv = p.querySelector('#igf-conv');
    passos.forEach(([q, t], k) => timers.push(setTimeout(() => { const el = document.createElement('div'); el.className = 'igf-msg ' + q; el.innerHTML = t; conv.appendChild(el); conv.scrollTop = 1e5; }, 300 + k * 800)));
  }

  function marcarEstado(t) { E.estado = t; const el = raiz().querySelector('#igf-salvo'); if (el) el.textContent = t; }

  let fila = Promise.resolve(); let atraso = null;
  function salvar() {
    marcarEstado('Salvando…');
    clearTimeout(atraso);
    atraso = setTimeout(() => {
      fila = fila.then(async () => {
        try {
          const r = await E.ctx.postJson('/api/ig/fluxos', { acao: 'salvar', id: E.fluxo.id, nome: E.fluxo.nome, grafo: E.fluxo.rascunho, versao: E.fluxo.versao });
          E.fluxo.versao = r.fluxo.versao; E.fluxo.pendencias = r.fluxo.pendencias; E.fluxo.mudancas_nao_publicadas = r.fluxo.mudancas_nao_publicadas;
          marcarEstado('Salvo'); desenharQuadro(); if (E.aba === 'editar') { const foco = document.activeElement?.id; if (!foco || !raiz().querySelector('#igf-painel')?.contains(document.activeElement)) painel(); }
        } catch (e) { marcarEstado(e.mensagemUsuario || 'Não salvou. Tente de novo.'); }
      });
    }, 500);
  }

  async function publicar() {
    clearTimeout(atraso); await fila;
    if ((E.fluxo.pendencias || []).length) {
      E.aba = 'editar'; E.sel = E.fluxo.pendencias.find((x) => x.no)?.no || null; desenharEditor();
      const p = raiz().querySelector('#igf-painel');
      p.insertAdjacentHTML('afterbegin', `<div class="igf-nota" style="margin-top:0;margin-bottom:12px"><b>Antes de publicar:</b><ul class="igf-pends">${E.fluxo.pendencias.map((x) => `<li>${E.ctx.esc(x.problema)}</li>`).join('')}</ul></div>`);
      return;
    }
    const texto = E.fluxo.situacao === 'ativo' ? 'Publicar as mudanças? Quem já está no fluxo continua de onde parou.' : 'Publicar este fluxo? Ele começa a responder no Instagram do Felipe agora. Confira se o mesmo gatilho não está ligado no ManyChat, para a pessoa não receber duas respostas.';
    if (!confirm(texto)) return;
    try { const r = await E.ctx.postJson('/api/ig/fluxos', { acao: 'publicar', id: E.fluxo.id }); E.fluxo = r.fluxo; marcarEstado('Publicado'); desenharEditor(); }
    catch (e) { alert(e.mensagemUsuario || e.message); }
  }

  async function pausar() {
    if (!confirm('Pausar este fluxo? Ele para de responder no Instagram até você publicar de novo.')) return;
    try { const r = await E.ctx.postJson('/api/ig/fluxos', { acao: 'pausar', id: E.fluxo.id }); E.fluxo = r.fluxo; marcarEstado('Pausado'); desenharEditor(); }
    catch (e) { alert(e.mensagemUsuario || e.message); }
  }

  window.IgFluxos = { render };
})();
