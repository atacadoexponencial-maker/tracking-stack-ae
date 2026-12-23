// Contatos do Instagram (S18-03, spec-manychat-proprio.md).
//
// Quem interage com o @felipesantosae vira um contato: usuário, etiquetas,
// campos, se segue o perfil, última mensagem (janela de 24 horas) e pausa
// quando a conversa passa para a equipe. E-mail ou telefone igual ao de um
// lead do site (lead_dispatch) liga o contato ao lead. Nada vai para o ClickUp
// por enquanto (decisão de 22/12/2026); se mudar, a ligação nasce em
// `ligarLead`, sem refazer o resto.
//
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.
import { padronizarTelefone } from '../_telefone.js';

const GRAPH = 'https://graph.facebook.com/v21.0';
const agora = () => Math.floor(Date.now() / 1000);
const lerJson = (s, padrao) => { try { return JSON.parse(s); } catch { return padrao; } };

function formatar(l) {
  if (!l) return null;
  return { ...l, etiquetas: lerJson(l.etiquetas, []), campos: lerJson(l.campos, {}) };
}

export async function contato(env, pessoaId) {
  return formatar(await env.DB.prepare('SELECT * FROM ig_contatos WHERE pessoa_id = ?').bind(String(pessoaId)).first());
}

/** Cria ou atualiza. Campo ausente no evento não apaga o que já se sabe. */
export async function registrarInteracao(env, { pessoaId, usuario = null, nome = null, ultimaMensagemEm = null }, t = agora()) {
  await env.DB.prepare(
    `INSERT INTO ig_contatos (pessoa_id, usuario, nome, ultima_mensagem_em, criado_em, atualizado_em)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(pessoa_id) DO UPDATE SET
       usuario = COALESCE(excluded.usuario, usuario),
       nome = COALESCE(excluded.nome, nome),
       ultima_mensagem_em = MAX(COALESCE(excluded.ultima_mensagem_em, 0), COALESCE(ultima_mensagem_em, 0)),
       atualizado_em = excluded.atualizado_em`,
  ).bind(String(pessoaId), usuario, nome, ultimaMensagemEm, t, t).run();
  // MAX(0, 0) gravaria 0 em quem nunca mandou mensagem: volta para vazio.
  await env.DB.prepare('UPDATE ig_contatos SET ultima_mensagem_em = NULL WHERE pessoa_id = ? AND ultima_mensagem_em = 0').bind(String(pessoaId)).run();
}

export async function mudarEtiquetas(env, pessoaId, { colocar = [], tirar = [] }, t = agora()) {
  const c = await contato(env, pessoaId);
  if (!c) return null;
  const fora = new Set(tirar.map(String));
  const nova = [...new Set([...c.etiquetas, ...colocar.map(String)])].filter((e) => e && !fora.has(e));
  await env.DB.prepare('UPDATE ig_contatos SET etiquetas = ?, atualizado_em = ? WHERE pessoa_id = ?').bind(JSON.stringify(nova), t, String(pessoaId)).run();
  return nova;
}

async function ligarLead(env, pessoaId, { email, telefone }) {
  const l = await env.DB.prepare(
    `SELECT event_id FROM lead_dispatch
     WHERE (? IS NOT NULL AND lower(email) = ?) OR (? IS NOT NULL AND (phone = ? OR phone = '+' || ?))
     ORDER BY criado_em DESC LIMIT 1`,
  ).bind(email, email, telefone, telefone, telefone).first();
  if (l?.event_id) await env.DB.prepare('UPDATE ig_contatos SET lead_event_id = ? WHERE pessoa_id = ?').bind(l.event_id, String(pessoaId)).run();
}

/** Grava um campo. `email` e `telefone` vão para colunas próprias e tentam ligar ao lead. */
export async function gravarCampo(env, pessoaId, nome, valor, t = agora()) {
  const c = await contato(env, pessoaId);
  if (!c) return null;
  if (nome === 'email') {
    const email = String(valor || '').trim().toLowerCase() || null;
    await env.DB.prepare('UPDATE ig_contatos SET email = ?, atualizado_em = ? WHERE pessoa_id = ?').bind(email, t, String(pessoaId)).run();
    if (email) await ligarLead(env, pessoaId, { email, telefone: null });
    return email;
  }
  if (nome === 'telefone') {
    const telefone = padronizarTelefone(valor).digitos || null;
    await env.DB.prepare('UPDATE ig_contatos SET telefone = ?, atualizado_em = ? WHERE pessoa_id = ?').bind(telefone, t, String(pessoaId)).run();
    if (telefone) await ligarLead(env, pessoaId, { email: null, telefone });
    return telefone;
  }
  const campos = { ...c.campos, [String(nome)]: valor };
  await env.DB.prepare('UPDATE ig_contatos SET campos = ?, atualizado_em = ? WHERE pessoa_id = ?').bind(JSON.stringify(campos), t, String(pessoaId)).run();
  return valor;
}

/** Consulta o perfil na Meta: true | false, ou null quando a consulta falha (mantém o último valor). */
export async function conferirSeguidor(env, pessoaId, t = agora()) {
  if (!env.IG_PAGE_TOKEN) return null;
  let p;
  try {
    const r = await fetch(`${GRAPH}/${encodeURIComponent(pessoaId)}?fields=username,name,is_user_follow_business&access_token=${encodeURIComponent(env.IG_PAGE_TOKEN)}`);
    p = await r.json();
  } catch { return null; }
  if (!p || p.error || typeof p.is_user_follow_business !== 'boolean') return null;
  await env.DB.prepare(
    'UPDATE ig_contatos SET segue = ?, segue_conferido_em = ?, usuario = COALESCE(?, usuario), nome = COALESCE(?, nome), atualizado_em = ? WHERE pessoa_id = ?',
  ).bind(p.is_user_follow_business ? 1 : 0, t, p.username || null, p.name || null, t, String(pessoaId)).run();
  return p.is_user_follow_business;
}

/** Lista para o dash, mais recentes primeiro. */
export async function listar(env, { busca = '', etiqueta = '', limite = 200 } = {}) {
  const onde = [];
  const binds = [];
  if (busca) { onde.push('(lower(usuario) LIKE ? OR lower(nome) LIKE ?)'); const b = `%${String(busca).toLowerCase()}%`; binds.push(b, b); }
  if (etiqueta) { onde.push('EXISTS (SELECT 1 FROM json_each(etiquetas) WHERE value = ?)'); binds.push(String(etiqueta)); }
  const sql = `SELECT * FROM ig_contatos ${onde.length ? 'WHERE ' + onde.join(' AND ') : ''} ORDER BY atualizado_em DESC LIMIT ?`;
  const r = await env.DB.prepare(sql).bind(...binds, Math.min(Number(limite) || 200, 500)).all();
  return (r.results || []).map(formatar);
}
