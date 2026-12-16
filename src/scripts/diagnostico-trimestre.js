// Diagnóstico automático do 1º trimestre de 2027 (página /planejamento-trimestre).
//
// Material do Encontro das 11: o mentorado responde 10 perguntas e a página
// devolve as notas, a faixa e as frentes do trimestre. Tudo roda no navegador e
// nada vai para o servidor; a conta fica aqui, sem DOM, para o teste conferir
// a regra da nota contra o exemplo da copy.

export const RESPOSTAS_PADRAO = [
  { valor: 'sim', texto: 'Sim, é assim hoje', pontos: 2 },
  { valor: 'parte', texto: 'Em parte', pontos: 1 },
  { valor: 'nao', texto: 'Não, isso está resolvido', pontos: 0 },
];

export const RESPOSTAS_P8 = [
  { valor: '6mais', texto: '6 ou mais', pontos: 0 },
  { valor: '4ou5', texto: '4 ou 5', pontos: 1 },
  { valor: '3menos', texto: '3 ou menos', pontos: 2 },
  { valor: 'naosei', texto: 'Não sei', pontos: 2 },
];

// `gargalo` e `acao` são as duas colunas da tabela "O que travou".
export const PERGUNTAS = [
  { n: 1, bloco: 'entrada', texto: 'O Instagram atrai lead que não é revendedora', gargalo: 'O Instagram atrai lead que não é revendedora', acao: 'Fale com quem revende: margem, giro e pedido mínimo. Conteúdo para consumidora final traz consumidora final.' },
  { n: 2, bloco: 'entrada', texto: 'Não está definido o perfil da revendedora ideal da marca', gargalo: 'Perfil da revendedora ideal não definido', acao: 'Escreva quem é a sua revendedora ideal (onde vende, quanto compra, de quanto em quanto tempo) antes de mexer no anúncio.' },
  { n: 3, bloco: 'entrada', texto: 'O tráfego pago não converte revendedora nova', gargalo: 'Tráfego pago não converte revendedora nova', acao: 'Meça custo por revendedora nova com pedido pago, não custo por lead.' },
  { n: 4, bloco: 'entrada', texto: 'A entrada de revendedoras não tem funil definido', gargalo: 'Entrada sem funil definido', acao: 'Desenhe o caminho do anúncio até o primeiro pedido pago e quem atende em cada etapa.' },
  { n: 5, bloco: 'entrada', texto: 'O comercial e o time de vendas não têm processo nem rotina', gargalo: 'Comercial sem processo nem rotina', acao: 'Defina a rotina do comercial e dê a ele a meta de revendedoras novas.' },
  { n: 6, bloco: 'recompra', texto: 'A carteira não está separada nos grupos A, B, C e N', nota: 'A ativas, até 90 dias · B inativas, de 3 a 6 meses · C perdidas, mais de 6 meses · N novas, primeiro pedido feito', gargalo: 'Carteira fora dos grupos A, B, C e N', acao: 'Separe a carteira nos 4 grupos. Sem isso, você não sabe quem chamar primeiro.' },
  { n: 7, bloco: 'recompra', texto: 'A recompra é baixa e ninguém no time é dono dela', gargalo: 'Recompra baixa e sem dono', acao: 'Coloque uma pessoa do time com a meta de recompra e churn, separada da meta de novas. Mesmo que no começo seja a mesma pessoa.' },
  { n: 8, bloco: 'recompra', texto: 'De cada 10 revendedoras novas, quantas fazem o 2º pedido?', escala: true, gargalo: 'Reposição abaixo de 6 de cada 10 (ou não medida)', acao: 'Cuide dos primeiros 30 dias da revendedora nova. A primeira compra é um teste, o 2º pedido é a venda.' },
  { n: 9, bloco: 'recompra', texto: 'A revendedora não tem ajuda para vender (sell-out, política de revenda)', gargalo: 'Revendedora sem ajuda para vender', acao: 'Monte o sell-out e a política de revenda. Revendedora que vende, repõe.' },
  { n: 10, bloco: 'recompra', texto: 'Não crio nem organizo campanhas para as minhas revendedoras', gargalo: 'Sem campanhas para as revendedoras', acao: 'Feche o calendário do trimestre: janeiro pronto até o Natal, fevereiro até 12/01, março até 12/02.' },
];

export const FRENTES = {
  entrada: { nome: 'Entrada Previsível', numero: 'revendedoras novas por mês' },
  recompra: { nome: 'Recompra Escalável', numero: 'taxa de reposição e churn' },
};

export const FAIXAS = {
  travado: { nome: 'Atacado travado', texto: 'Tem muita coisa travando ao mesmo tempo. O erro aqui é querer arrumar tudo em janeiro. Escolha a frente abaixo, coloque um dono nela e deixe o resto para abril.' },
  vazamento: { nome: 'Atacado com vazamento', texto: 'Seu atacado funciona, mas perde revendedora por um ponto claro. É esse ponto que decide o seu trimestre.' },
  acelerar: { nome: 'Atacado pronto para acelerar', texto: 'Seu atacado tem estrutura. O trimestre é para empurrar o lado mais fraco da Equação, não para reconstruir a operação.' },
};

export const VAZAMENTOS = {
  reposicaoBaixa: 'Menos de 6 de cada 10 revendedoras novas fazem o 2º pedido. Enquanto for assim, cada revendedora nova que você paga para trazer vai embora depois do primeiro pedido, e a carteira de ativas termina março do tamanho que começou.',
  naoSei: 'Você não sabe quantas revendedoras novas fazem o 2º pedido. Número que ninguém mede, ninguém cuida. Antes de qualquer campanha, alguém do time levanta essa taxa.',
  recompraSemGestao: 'Suas novas voltam, mas a carteira ativa não tem gestão. A revendedora repõe por conta própria, e no dia em que parar ninguém vai perceber a tempo.',
  entrada: 'Sua base repõe bem. O que falta é revendedora nova entrando todo mês. O trimestre começa pela entrada: perfil, tráfego e processo comercial.',
};

function pontosDe(pergunta, valor) {
  const lista = pergunta.escala ? RESPOSTAS_P8 : RESPOSTAS_PADRAO;
  const achada = lista.find((r) => r.valor === valor);
  return achada ? achada.pontos : null;
}

// Diz se as perguntas de um bloco (ou de todos) estão respondidas.
export function respondidas(respostas, bloco) {
  return PERGUNTAS.filter((p) => !bloco || p.bloco === bloco).every((p) => pontosDe(p, respostas[p.n]) !== null);
}

export function faixaDa(nota) {
  if (nota <= 4.5) return 'travado';
  if (nota <= 7) return 'vazamento';
  return 'acelerar';
}

// `respostas` é { 1: 'sim', 2: 'nao', ..., 8: '4ou5', ... }.
export function calcularDiagnostico(respostas) {
  const soma = { entrada: 0, recompra: 0 };
  for (const p of PERGUNTAS) soma[p.bloco] += pontosDe(p, respostas[p.n]) ?? 0;

  const notaEntrada = 10 - soma.entrada;
  const notaRecompra = 10 - soma.recompra;
  const nota = Math.round(((notaEntrada + notaRecompra) / 2) * 10) / 10;

  const p8 = respostas[8];
  let frente1;
  let vazamento;
  if (p8 === '6mais') {
    frente1 = notaEntrada < notaRecompra ? 'entrada' : 'recompra';
    vazamento = frente1 === 'entrada' ? 'entrada' : 'recompraSemGestao';
  } else {
    frente1 = 'recompra';
    vazamento = p8 === 'naosei' ? 'naoSei' : 'reposicaoBaixa';
  }

  const outro = frente1 === 'entrada' ? 'recompra' : 'entrada';
  const notaDoOutro = outro === 'entrada' ? notaEntrada : notaRecompra;
  const frente2 = notaDoOutro <= 6 ? outro : null;

  const gargalos = [];
  const atencao = [];
  for (const p of PERGUNTAS) {
    const v = respostas[p.n];
    if (p.escala) {
      if (v === '3menos' || v === 'naosei') gargalos.push(p.n);
      else if (v === '4ou5') atencao.push(p.n);
    } else if (v === 'sim') gargalos.push(p.n);
    else if (v === 'parte') atencao.push(p.n);
  }

  return { notaEntrada, notaRecompra, nota, faixa: faixaDa(nota), frente1, frente2, vazamento, gargalos, atencao };
}

// 4.5 vira "4,5"; 7 vira "7,0" (uma casa decimal, como pede a copy).
export function formatarNota(nota) {
  return nota.toFixed(1).replace('.', ',');
}
