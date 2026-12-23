// Ficha do contato do Instagram e "enviar automação" (S21, spec-ig-contatos.md).
//
// Junta o que o sistema sabe da pessoa (contato, comentários, fluxos) e diz se
// dá para mandar um fluxo agora, seguindo a regra da Meta:
// - mensagem da pessoa nas últimas 24 horas: o fluxo sai pelo direct;
// - senão, comentário dela de até 7 dias, sem resposta privada ainda: o fluxo
//   sai como resposta a esse comentário (uma mensagem; o resto só depois que
//   ela responder ou tocar num botão);
// - fora disso, não dá.
// Só fluxos ATIVOS podem ser enviados: os botões e as esperas dependem do
// fluxo estar ligado.
//
// Prefixo "_": o Cloudflare Pages não transforma o arquivo em rota.
import { contato, mudarEtiquetas } from './_ig-contatos.js';
import { fluxosAtivos } from './_ig-fluxos.js';
import { andar } from './_ig-motor.js';
import { LIMITES } from './_ig-envio.js';

const agora = () => Math.floor(Date.now() / 1000);

export class ErroContato extends Error {
  constructor(mensagem, status = 400) { super(mensagem); this.status = status; }
}

/** Como dá para falar com a pessoa agora: { pode, como, comentarioId?, motivo }. */
export async function comoEnviar(env, c, t = agora()) {
  if (!c) return { pode: false, motivo: 'Contato não encontrado.' };
  if (c.pausado) return { pode: false, motivo: 'A conversa está com a equipe. Devolva para a automação antes de enviar.' };
  if (c.ultima_mensagem_em && t - c.ultima_mensagem_em <= LIMITES.horasJanela * 3600) {
    const ate = c.ultima_mensagem_em + LIMITES.horasJanela * 3600;
    return { pode: true, como: 'direct', ate, motivo: 'A pessoa mandou mensagem nas últimas 24 horas: o fluxo sai pelo direct.' };
  }
  const com = await env.DB.prepare(
    `SELECT c.id, c.recebido_em FROM ig_comentarios c
     WHERE c.pessoa_id = ? AND c.proprio = 0 AND c.pai_id IS NULL AND c.recebido_em > ?
       AND NOT EXISTS (SELECT 1 FROM ig_envios e WHERE e.tipo = 'privada' AND e.alvo = c.id AND e.status IN ('enviado', 'fila'))
     ORDER BY c.recebido_em DESC LIMIT 1`,
  ).bind(String(c.pessoa_id), t - LIMITES.diasComentario * 86400).first();
  if (com) {
    return { pode: true, como: 'privada', comentarioId: com.id, comentadoEm: com.recebido_em, ate: com.recebido_em + LIMITES.diasComentario * 86400,
      motivo: 'A pessoa só comentou: a primeira mensagem sai como resposta ao comentário dela. O resto do fluxo continua quando ela responder ou tocar num botão.' };
  }
  return { pode: false, motivo: 'Pela regra da Meta, só dá para escrever até 24 horas depois da última mensagem da pessoa, ou responder um comentário dela de até 7 dias. Nenhum dos dois vale agora.' };
}

/** Tudo da pessoa para a tela. */
export async function ficha(env, pessoaId, t = agora()) {
  const c = await contato(env, pessoaId);
  if (!c) throw new ErroContato('Contato não encontrado.', 404);
  const coms = await env.DB.prepare(
    'SELECT id, texto, midia_id, midia_original, anuncio, pai_id, recebido_em, respondido_em, oculto FROM ig_comentarios WHERE pessoa_id = ? AND proprio = 0 ORDER BY recebido_em DESC LIMIT 50',
  ).bind(String(pessoaId)).all();
  const fl = await env.DB.prepare(
    `SELECT p.fluxo_id, f.nome, p.situacao, p.esperando, p.entrou_em, p.atualizado_em FROM ig_fluxo_pessoas p
     LEFT JOIN ig_fluxos f ON f.id = p.fluxo_id WHERE p.pessoa_id = ? ORDER BY p.atualizado_em DESC`,
  ).bind(String(pessoaId)).all();
  const ativos = await fluxosAtivos(env);
  return {
    contato: { pessoa_id: c.pessoa_id, usuario: c.usuario, nome: c.nome, email: c.email, telefone: c.telefone, etiquetas: c.etiquetas, campos: c.campos, segue: c.segue, pausado: !!c.pausado, ultima_mensagem_em: c.ultima_mensagem_em, criado_em: c.criado_em },
    comentarios: (coms.results || []).map((x) => ({ id: x.id, texto: x.texto, post: x.midia_original || x.midia_id, anuncio: !!x.anuncio, eh_resposta: !!x.pai_id, recebido_em: x.recebido_em, respondido: !!x.respondido_em, oculto: !!x.oculto })),
    fluxos: (fl.results || []).map((x) => ({ id: x.fluxo_id, nome: x.nome || 'Fluxo apagado', situacao: x.situacao, esperando: x.esperando, entrou_em: x.entrou_em, atualizado_em: x.atualizado_em })),
    envio: await comoEnviar(env, c, t),
    fluxos_ativos: ativos.map((f) => ({ id: f.id, nome: f.nome })),
  };
}

/** Manda um fluxo ativo para a pessoa, a partir do gatilho. */
export async function enviarFluxo(env, { id, fluxo_id: fluxoId }, t = agora()) {
  const c = await contato(env, id);
  const e = await comoEnviar(env, c, t);
  if (!e.pode) throw new ErroContato(e.motivo, 409);
  const fluxo = (await fluxosAtivos(env)).find((f) => f.id === Number(fluxoId));
  if (!fluxo) throw new ErroContato('Escolha um fluxo ativo. Fluxos em rascunho ou pausados não podem ser enviados.', 409);
  const ctx = e.como === 'privada' ? { desde: t, manual: true, comentarioId: e.comentarioId, comentadoEm: e.comentadoEm } : { desde: t, manual: true };
  const r = await iniciarManual(env, fluxo, c.pessoa_id, ctx, t);
  return { ok: true, como: e.como, enviados: r.enviados };
}

/** Põe a pessoa no fluxo desde o gatilho e confere se algo saiu (usado também em Comentários, S21). */
export async function iniciarManual(env, fluxo, pessoaId, ctx, t = agora()) {
  const ini = fluxo.grafo.nos.find((n) => n.tipo === 'gatilho');
  await andar(env, fluxo, pessoaId, ini.id, ctx, t, { entrou: true });
  const c = { pessoa_id: pessoaId };
  const falhas = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM ig_fluxo_passos WHERE fluxo_id = ? AND pessoa_id = ? AND em >= ? AND resultado IN ('recusado', 'erro')",
  ).bind(fluxo.id, c.pessoa_id, t).first();
  const enviados = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM ig_fluxo_passos WHERE fluxo_id = ? AND pessoa_id = ? AND em >= ? AND resultado = 'enviado'",
  ).bind(fluxo.id, c.pessoa_id, t).first();
  if (!enviados?.n && falhas?.n) throw new ErroContato('A Meta recusou a mensagem. Veja se a pessoa ainda está dentro do prazo e tente de novo.', 502);
  return { enviados: enviados?.n || 0 };
}

export async function etiquetas(env, { id, colocar = [], tirar = [] }, t = agora()) {
  const limpa = (l) => (Array.isArray(l) ? l : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 20);
  const r = await mudarEtiquetas(env, id, { colocar: limpa(colocar), tirar: limpa(tirar) }, t);
  if (!r) throw new ErroContato('Contato não encontrado.', 404);
  return { ok: true, etiquetas: r };
}

/** Equipe assume (pausa a automação) ou devolve a conversa para a automação. */
export async function pausar(env, { id, pausado }, t = agora()) {
  const r = await env.DB.prepare('UPDATE ig_contatos SET pausado = ?, atualizado_em = ? WHERE pessoa_id = ?').bind(pausado ? 1 : 0, t, String(id)).run();
  if (!r.meta.changes) throw new ErroContato('Contato não encontrado.', 404);
  return { ok: true, pausado: !!pausado };
}
