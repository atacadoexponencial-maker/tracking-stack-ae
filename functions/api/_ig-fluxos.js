// Fluxos do Instagram (S18-04, spec-manychat-proprio.md).
//
// Um fluxo é um quadro { nos, arestas }. Cada nó tem { id, tipo, dados, x, y }.
// Cada aresta tem { de, saida, para }. Mesmo jeito do fluxo de e-mail
// (_email-fluxos.js): rascunho com versão (duas abas não se atropelam),
// conferência da estrutura, lista de pendências e publicar só sem pendência.
//
// O catálogo TIPOS diz as saídas e as pendências de cada tipo de cartão.
// Um tipo novo entra aqui (e no desenho do cartão no dash), sem mexer no
// resto. O WhatsApp entra depois do mesmo jeito.
//
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.
import { LIMITES } from './_ig-envio.js';

const agora = () => Math.floor(Date.now() / 1000);
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const MAX_NOS = 150;
const MAX_BYTES = 150 * 1024;
const bytes = (s) => new TextEncoder().encode(s).length;
const lista = (v) => (Array.isArray(v) ? v : []);

export class ErroFluxo extends Error {
  constructor(mensagem, status = 400) { super(mensagem); this.status = status; }
}

/** Palavra para comparar: minúscula, sem acento e sem espaço sobrando. */
export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Palavra-chave para casar: como normalizar, e pontuação vira espaço ('atacado', #workshop, sell-out). */
export const chave = (s) => normalizar(String(s || '').replace(/[^\p{L}\p{N}@]+/gu, ' '));

/** Espera em segundos: `segundos` (S19) ou, nos quadros antigos, `minutos`. */
export const segundosDe = (d) => (d?.segundos !== undefined && d?.segundos !== null && d?.segundos !== '' ? Number(d.segundos) : Number(d?.minutos) * 60);

export const GATILHOS = ['comentario', 'dm_palavra', 'story_resposta', 'story_mencao', 'boas_vindas'];
export const CAMPOS_PEDIDOS = ['email', 'telefone'];

function problemasMensagem(d) {
  const p = [];
  if (!String(d.texto || '').trim()) p.push('Mensagem sem texto');
  else if (bytes(d.texto) > LIMITES.bytes) p.push('Mensagem acima de 1.000 bytes');
  const b = lista(d.botoes);
  if (b.length > LIMITES.botoes) p.push('Mais de 3 botões');
  if (b.some((x) => !String(x.titulo || '').trim())) p.push('Botão sem nome');
  if (b.some((x) => x.url && !/^https:\/\//.test(x.url))) p.push('Link do botão precisa começar com https://');
  if (d.imagem) {
    if (!/^https:\/\//.test(String(d.imagem))) p.push('Imagem sem endereço válido');
    if ([...String(d.texto || '')].length > LIMITES.tituloCartao) p.push('Com imagem, o texto é a legenda do cartão: até 80 caracteres');
  }
  return p;
}

/** Tipos de cartão: saidas(dados) → ['proximo', ...]; problemas(dados) → ['...']. */
export const TIPOS = {
  gatilho: {
    saidas: () => ['proximo'],
    problemas: (d) => {
      if (!GATILHOS.includes(d.gatilho)) return ['Gatilho sem tipo'];
      if ((d.gatilho === 'comentario' || d.gatilho === 'dm_palavra') && !lista(d.palavras).some((x) => normalizar(x))) {
        return d.gatilho === 'comentario' && d.qualquer_comentario ? [] : ['Gatilho sem palavra-chave'];
      }
      return [];
    },
  },
  direct: {
    // Botão de resposta vira a saída "botao:<i>" (obrigatória); botão de link, a saída
    // opcional "link:<i>", seguida quando a pessoa abre o link (S19).
    saidas: (d) => ['proximo', ...lista(d.botoes).map((b, i) => (b.url ? `link:${i}` : `botao:${i}`))],
    problemas: problemasMensagem,
  },
  resposta_publica: {
    saidas: () => ['proximo'],
    problemas: (d) => (lista(d.variacoes).some((v) => String(v || '').trim()) ? [] : ['Resposta pública sem texto']),
  },
  pedir_dado: {
    saidas: () => ['recebido'],
    problemas: (d) => [
      ...(CAMPOS_PEDIDOS.includes(d.campo) ? [] : ['Escolha e-mail ou telefone']),
      ...(String(d.pergunta || '').trim() ? [] : ['Pergunta sem texto']),
    ],
  },
  etiqueta: {
    saidas: () => ['proximo'],
    problemas: (d) => (lista(d.colocar).length || lista(d.tirar).length ? [] : ['Etiqueta vazia']),
  },
  equipe: { saidas: () => [], problemas: () => [] },
  esperar: {
    saidas: () => ['proximo'],
    problemas: (d) => { const s = segundosDe(d); return s >= 1 && s <= 23 * 3600 ? [] : ['Espera entre 1 segundo e 23 horas (janela de 24 horas da Meta)']; },
  },
  segue: { saidas: () => ['sim', 'nao'], problemas: () => [] },
  clicou: { saidas: () => ['sim', 'nao'], problemas: () => [] },
  tem_etiqueta: {
    saidas: () => ['sim', 'nao'],
    problemas: (d) => (String(d.etiqueta || '').trim() ? [] : ['Escolha a etiqueta']),
  },
  fim: { saidas: () => [], problemas: () => [] },
};

/** Confere a forma do quadro; lança ErroFluxo quando não dá nem para guardar. */
export function conferirForma(grafo) {
  if (!grafo || typeof grafo !== 'object') throw new ErroFluxo('Quadro inválido');
  const nos = lista(grafo.nos);
  const arestas = lista(grafo.arestas);
  if (nos.length > MAX_NOS) throw new ErroFluxo('Quadro com cartões demais');
  if (bytes(JSON.stringify(grafo)) > MAX_BYTES) throw new ErroFluxo('Quadro grande demais');
  const ids = new Set();
  for (const n of nos) {
    if (!ID.test(String(n?.id || ''))) throw new ErroFluxo('Cartão com id inválido');
    if (ids.has(n.id)) throw new ErroFluxo('Cartão repetido');
    if (!TIPOS[n.tipo]) throw new ErroFluxo(`Tipo de cartão desconhecido: ${n.tipo}`);
    ids.add(n.id);
  }
  for (const a of arestas) if (!ids.has(a?.de) || !ids.has(a?.para)) throw new ErroFluxo('Ligação para cartão que não existe');
  return {
    nos: nos.map((n) => ({ id: n.id, tipo: n.tipo, dados: n.dados && typeof n.dados === 'object' ? n.dados : {}, x: Number(n.x) || 0, y: Number(n.y) || 0 })),
    arestas: arestas.map((a) => ({ de: a.de, saida: String(a.saida || 'proximo'), para: a.para })),
  };
}

/** Pendências: [{ no, problema }]. Vazio = pode publicar. */
export function pendencias(grafo) {
  const saida = [];
  const gat = grafo.nos.filter((n) => n.tipo === 'gatilho');
  if (gat.length !== 1) saida.push({ no: null, problema: gat.length ? 'Só pode haver um gatilho' : 'Fluxo sem gatilho' });
  for (const n of grafo.nos) {
    for (const p of TIPOS[n.tipo].problemas(n.dados)) saida.push({ no: n.id, problema: p });
    const validas = TIPOS[n.tipo].saidas(n.dados);
    const usadas = grafo.arestas.filter((a) => a.de === n.id);
    for (const a of usadas) if (!validas.includes(a.saida)) saida.push({ no: n.id, problema: 'Ligação numa saída que não existe' });
    // Decisões precisam das duas saídas ligadas; botão de resposta precisa levar a algum lugar.
    if (n.tipo === 'segue' || n.tipo === 'tem_etiqueta' || n.tipo === 'clicou') {
      for (const s of validas) if (!usadas.some((a) => a.saida === s)) saida.push({ no: n.id, problema: `Saída "${s === 'sim' ? 'sim' : 'não'}" solta` });
    }
    for (const s of validas.filter((x) => x.startsWith('botao:'))) {
      if (!usadas.some((a) => a.saida === s)) saida.push({ no: n.id, problema: 'Botão sem próximo passo' });
    }
    if (n.tipo === 'gatilho' && !usadas.length) saida.push({ no: n.id, problema: 'Gatilho sem próximo passo' });
  }
  return saida;
}

const gatilhoDe = (grafo) => grafo.nos.find((n) => n.tipo === 'gatilho')?.dados || null;

/** true quando dois gatilhos disputam as mesmas pessoas. */
export function disputam(a, b) {
  if (!a || !b || a.gatilho !== b.gatilho) return false;
  if (a.gatilho === 'comentario') {
    const ma = a.midia || 'qualquer', mb = b.midia || 'qualquer';
    if (ma !== 'qualquer' && mb !== 'qualquer' && ma !== mb) return false;
    if (a.qualquer_comentario || b.qualquer_comentario) return true;
  }
  const pa = new Set(lista(a.palavras).map(chave).filter(Boolean));
  const pb = lista(b.palavras).map(chave).filter(Boolean);
  if (a.gatilho === 'comentario' || a.gatilho === 'dm_palavra') return pb.some((p) => pa.has(p));
  // Story com palavra: só disputa se as palavras baterem; sem palavra, vale qualquer story.
  if (a.gatilho === 'story_resposta' && pa.size && pb.length) return pb.some((p) => pa.has(p));
  return true; // story e boas-vindas: só um fluxo ativo de cada
}

// ---------------------------------------------------------------------------
// Banco
// ---------------------------------------------------------------------------

function formatar(l) {
  if (!l) return null;
  const rascunho = JSON.parse(l.rascunho);
  return {
    id: l.id, nome: l.nome, situacao: l.situacao, versao: l.versao,
    rascunho, publicado: l.publicado ? JSON.parse(l.publicado) : null,
    pendencias: pendencias(rascunho),
    mudancas_nao_publicadas: !!l.publicado && l.publicado !== l.rascunho,
    criado_em: l.criado_em, atualizado_em: l.atualizado_em, publicado_em: l.publicado_em,
  };
}

export async function lerFluxo(env, id) {
  const f = formatar(await env.DB.prepare('SELECT * FROM ig_fluxos WHERE id = ?').bind(Number(id)).first());
  if (!f) throw new ErroFluxo('Fluxo não encontrado', 404);
  return f;
}

export async function listarFluxos(env) {
  const r = await env.DB.prepare('SELECT * FROM ig_fluxos ORDER BY atualizado_em DESC').all();
  return (r.results || []).map((l) => {
    const f = formatar(l);
    return { id: f.id, nome: f.nome, situacao: f.situacao, gatilho: gatilhoDe(f.rascunho), pendencias: f.pendencias.length, mudancas_nao_publicadas: f.mudancas_nao_publicadas, atualizado_em: f.atualizado_em };
  });
}

const QUADRO_NOVO = { nos: [{ id: 'gatilho', tipo: 'gatilho', dados: { gatilho: 'comentario', palavras: [] }, x: 60, y: 200 }], arestas: [] };

export async function criarFluxo(env, { nome } = {}, t = agora()) {
  const n = String(nome || '').trim().slice(0, 100) || 'Fluxo sem nome';
  const r = await env.DB.prepare(
    "INSERT INTO ig_fluxos (nome, situacao, rascunho, versao, criado_em, atualizado_em) VALUES (?, 'rascunho', ?, 1, ?, ?) RETURNING id",
  ).bind(n, JSON.stringify(QUADRO_NOVO), t, t).first();
  return lerFluxo(env, r.id);
}

export async function salvarFluxo(env, { id, nome, grafo, versao }, t = agora()) {
  const atual = await lerFluxo(env, id);
  const g = conferirForma(grafo);
  const r = await env.DB.prepare(
    'UPDATE ig_fluxos SET nome = ?, rascunho = ?, versao = versao + 1, atualizado_em = ? WHERE id = ? AND versao = ?',
  ).bind(String(nome ?? atual.nome).trim().slice(0, 100) || atual.nome, JSON.stringify(g), t, Number(id), Number(versao)).run();
  if (!r.meta.changes) throw new ErroFluxo('Este fluxo foi mudado em outra aba. Recarregue antes de salvar.', 409);
  return lerFluxo(env, id);
}

export async function publicarFluxo(env, { id }, t = agora()) {
  const f = await lerFluxo(env, id);
  if (f.pendencias.length) throw new ErroFluxo(`Falta resolver: ${f.pendencias.map((p) => p.problema).join('; ')}`, 422);
  const g = gatilhoDe(f.rascunho);
  const ativos = await env.DB.prepare("SELECT id, nome, publicado FROM ig_fluxos WHERE situacao = 'ativo' AND id <> ?").bind(f.id).all();
  const choque = (ativos.results || []).find((o) => disputam(g, gatilhoDe(JSON.parse(o.publicado))));
  if (choque) throw new ErroFluxo(`O fluxo "${choque.nome}" já usa este gatilho. Pause um dos dois.`, 409);
  await env.DB.prepare("UPDATE ig_fluxos SET situacao = 'ativo', publicado = rascunho, publicado_em = ?, atualizado_em = ? WHERE id = ?").bind(t, t, f.id).run();
  return lerFluxo(env, id);
}

export async function pausarFluxo(env, { id }, t = agora()) {
  const f = await lerFluxo(env, id);
  await env.DB.prepare('UPDATE ig_fluxos SET situacao = ?, atualizado_em = ? WHERE id = ?').bind(f.publicado ? 'pausado' : 'rascunho', t, f.id).run();
  return lerFluxo(env, id);
}

/** Fluxos ativos com o quadro publicado (o motor usa). */
export async function fluxosAtivos(env) {
  const r = await env.DB.prepare("SELECT id, nome, publicado FROM ig_fluxos WHERE situacao = 'ativo'").all();
  return (r.results || []).map((l) => ({ id: l.id, nome: l.nome, grafo: JSON.parse(l.publicado) }));
}
