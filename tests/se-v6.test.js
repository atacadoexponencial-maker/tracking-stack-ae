// /se-v6 (03/12/2026): variante B do A/B da home com o visual do site do
// Felipe. A copy, o chat de cadastro e os botões têm de ser os da home, senão
// o teste mede outra coisa além do visual (e o tracking muda).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const V6 = ler('../src/pages/se-v6.astro');
const HOME = ler('../src/pages/index.astro');

test('se-v6: é variante, fora da busca', () => {
  assert.match(V6, /<BaseLayout[^>]*\n\s*noindex\n/);
});

test('se-v6: mesmo chat de cadastro, mesmo funil e mesma barra fixa', () => {
  assert.match(V6, /<LeadChat funnel="sessao-estrategica" \/>/);
  assert.match(V6, /<StickyCta label="Descobrir meu gargalo" note="35 min · grátis" watch="\.fh" \/>/);
});

test('se-v6: botões do topo abrem o chat e contam como clique no CTA', () => {
  const botoes = V6.match(/<button type="button" class="btn-cta[^"]*" data-open-chat>/g) || [];
  assert.equal(botoes.length, 2);
});

test('se-v6: seções que vieram da home mantêm a copy da home', () => {
  // Desde 03/12 o "Quem é" e a parede de logos são os do site do Felipe
  // (escolha da usuária); as outras seções seguem iguais às da home.
  for (const comp of ['Fit', 'HowItWorks', 'Pillars', 'Pain', 'VideoTestimonials', 'Faq', 'FinalCta']) {
    const bloco = (s) => {
      const i = s.indexOf(`    <${comp}`);
      assert.ok(i >= 0, `${comp} ausente`);
      const fim = s.indexOf(comp === 'Pillars' ? '</Pillars>' : '/>\n', i);
      // O diagrama do método (03/12) entra no slot da seção Pillars; o texto
      // da seção continua o da home.
      return s.slice(i, fim).replace(/\n\s*\{\/\* Diagrama do método[\s\S]*?<\/figure>/, '');
    };
    assert.equal(bloco(V6), bloco(HOME), `${comp} diferente da home`);
  }
});

test('se-v6: "Quem é" e marcas no formato do site do Felipe (escolha de 03/12)', () => {
  assert.doesNotMatch(V6, /<AboutFelipe|<LogoWall/);
  assert.match(V6, /Do Bom Retiro <em>para o digital<\/em>/);
  for (const ano of ["'2013'", "'2018'", "'2020'", "'Hoje'"]) assert.ok(V6.includes(`ano: ${ano}`));
  for (const arroba of ['diamandijoias', 'lazarf_', 'up_semijoia', 'valenttmodaa', 'barracadowillinha', 'uzzytshirt.atacado']) {
    assert.ok(V6.includes(`arroba: '${arroba}'`));
  }
});

test('se-v6: título, subtítulo e selo do topo iguais aos da home', () => {
  const props = (nome) => HOME.match(new RegExp(`${nome}="([^"]+)"`))[1];
  const textoV6 = V6.replace(/<\/?em>/g, '').replace(/\s+/g, ' ');
  for (const nome of ['badge', 'headline', 'subheadline', 'ctaLabel']) {
    assert.ok(textoV6.includes(props(nome)), `${nome} diferente da home`);
  }
});

test('se-v6: faixa de números do site do Felipe (aprovada em 03/12)', () => {
  const felipe = ler('../site-felipe/index.html');
  for (const n of ['<b>+7</b><span>anos no atacado</span>', '<b>+100</b><span>marcas de atacado mentoradas</span>', '<b>R$ 200 mil</b><span>a 7 dígitos por mês</span>']) {
    assert.ok(felipe.includes(n));
    assert.ok(V6.includes(n));
  }
});

test('se-v6: sem travessão no texto da página', () => {
  assert.doesNotMatch(V6, /[—–]/);
});

test('se-v6: duas seções de prova nunca ficam coladas (correção de 03/12)', () => {
  const ordem = [...V6.matchAll(/^    <(VideoTestimonials|section class="section (fsobre|fmarcas)"|Fit|HowItWorks|Pillars|Pain|Faq|FinalCta)/gm)]
    .map((m) => m[2] || m[1]);
  const prova = new Set(['VideoTestimonials', 'fmarcas']);
  for (let i = 1; i < ordem.length; i++) {
    assert.ok(!(prova.has(ordem[i]) && prova.has(ordem[i - 1])), `${ordem[i - 1]} colada em ${ordem[i]}`);
  }
  assert.ok(ordem.indexOf('fsobre') < ordem.indexOf('fmarcas'));
});
