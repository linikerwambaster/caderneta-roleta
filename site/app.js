import * as M from './motor.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const reais = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const curto = v => Math.abs(v) < 1000 ? reais(v) : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const num = v => v.toLocaleString('pt-BR');
const pct = v => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
const cls = n => n === 0 ? 'z' : M.VERMELHOS.has(n) ? 'v' : 'p';
const nomeLado = l => l === 'impar' ? 'ímpar' : l;
const REGRA_INICIAL = 'depois de 3 iguais de cor, inverter';
const EXEMPLOS = ['depois de 3 vermelhos, entrar no preto', 'depois de 2 baixos, entrar no alto com 2 gales', 'depois de 2 iguais de cor, inverter'];

// ---------- guardado neste aparelho ----------
const CHAVE = 'caderneta-roleta';
let E = { regras: {}, seguidas: [REGRA_INICIAL], entrada: 10, limite: null, limiteFuturo: null, dias: {}, vivo: [], notificar: false };
try { E = { ...E, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') }; } catch { /* sem memória: vale só para esta visita */ }
const guardar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(E)); } catch { /* idem */ } };
const dia = (soma = 0) => { const d = new Date(); d.setDate(d.getDate() + soma); return d.toLocaleDateString('sv'); };
function lerValor(t) {
  const m = t.trim().replace(/^r\$\s*/i, '').match(/^(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,](\d{1,2}))?$/);
  const v = m ? Number(m[1].replaceAll('.', '') + '.' + (m[2] || '0')) : 0;
  return v > 0 && v <= 1e6 ? v : null;
}

// ---------- giros ----------
let blocos = [], atualizado = null, assinatura = '', falhou = false;
const total = () => blocos.reduce((s, b) => s + b.length, 0);

async function carregar() {
  try {
    const [g, l] = await Promise.all(['dados/giros.txt', 'dados/leitura.json'].map(u => fetch(`${u}?${Date.now()}`, { cache: 'no-store' })));
    if (!g.ok || !l.ok) throw new Error();
    const texto = await g.text();
    const lidos = M.lerBlocos(texto);
    atualizado = new Date((await l.json()).atualizado);
    falhou = false;
    if (texto !== assinatura) { assinatura = texto; blocos = lidos; desenhar(); }
  } catch { falhou = true; }
  situacao();
}

function situacao() {
  if (!blocos.length) { $('situacao').textContent = falhou ? 'Não consegui abrir os giros. Confira a internet e recarregue a página.' : 'Abrindo os giros...'; return; }
  const min = Math.round((Date.now() - atualizado) / 60000);
  const quando = atualizado.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  $('situacao').textContent = `${num(total())} giros reais. Última leitura em ${quando}.` +
    (falhou ? ' Sem conexão agora.' : min > 60 ? ' A coleta está atrasada.' : '');
}

function desenhar() { cartela(); roda(); simples(); avisos(); if (testada) mostrarTeste(false); }

function cartela() {
  const linhas = [];
  for (let b = blocos.length - 1; b >= 0 && linhas.length < 16; b--) {
    if (b < blocos.length - 1) linhas.push(el('li', { className: 'falha', textContent: 'giros não lidos' }));
    for (let i = blocos[b].length - 1; i >= 0 && linhas.length < 16; i--) linhas.push(el('li', {}, el('span', { className: cls(blocos[b][i]), textContent: blocos[b][i] })));
  }
  $('giros').replaceChildren(...linhas);
}

// ---------- avisos ----------
const VIVO_VALE = 15 * 60000;
const vivoAtivo = () => E.vivo.length > 0 && Date.now() - E.vivoHora < VIVO_VALE;
const prova = r => M.testar(r, M.depoisDe(blocos, E.regras[r.descricao] ?? total()));
const comprovada = p => p.sinais >= 100 && M.faixa95(p.primeira, p.sinais)[0] > 50;
const textoProva = p => p.sinais ? `Nos giros novos: ${p.primeira} de ${p.sinais} de primeira (${pct(100 * p.primeira / p.sinais)}).` : 'Ainda sem sinais em giros novos.';
let ultimoAviso = E.ultimoAviso || '';

function parou() { const s = E.dias[dia()] || 0; return E.limite !== null && -s >= E.limite; }

function avisos() {
  if (!blocos.length) return;
  const vivo = vivoAtivo(), base = vivo ? E.vivo : blocos.at(-1);
  const caixas = [], itens = [], marcas = [], feitos = [], placar = { g: 0, r: 0, s: 0 };
  const trechos = vivo ? [E.vivo] : null;
  for (const texto of E.seguidas) {
    const r = M.lerRegra(texto);
    if (!Object.hasOwn(E.regras, r.descricao)) { E.regras[r.descricao] = total(); guardar(); }
    const p = prova(r), { aberta } = M.acompanhar(r, base);
    const placarDe = trechos || M.depoisDe(blocos, E.regras[r.descricao]), x = M.testar(r, placarDe);
    placar.g += x.greens; placar.r += x.sinais - x.greens; placar.s += x.lucro * E.entrada;
    let pos = 0;
    for (const b of placarDe) { for (const h of M.acompanhar(r, b).historico) feitos.push({ ...h, ordem: pos + h.fim, saiu: b[h.fim] }); pos += b.length; }
    if (aberta && !parou()) {
      const entrada = nomeLado(aberta.entrada).toUpperCase(), gale = aberta.passo ? `Gale ${aberta.passo} de ${r.gales}. ` : '';
      const valor = E.entrada * 2 ** aberta.passo;
      caixas.push(el('div', { className: `aviso ${aberta.entrada}` },
        el('span', { textContent: 'Sinal' }), el('strong', { className: 'grito', textContent: `Entrada no ${entrada}` }),
        el('p', { textContent: `${gale}Valor: ${reais(valor)}. ${r.descricao}.` }),
        el('p', { textContent: `${textoProva(p)} Para empatar: 50%.` }),
        el('p', { textContent: vivo ? 'Seguindo os giros que você marcou.' : `Seguindo a leitura das ${atualizado.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. A mesa já pode ter girado de novo.` }),
        el('span', { className: 'selo', textContent: comprovada(p) ? 'Acima do empate até aqui' : 'Sem vantagem comprovada' })));
      marcas.push([`${r.descricao}|${vivo ? 'v' + E.vivo.length + E.vivoHora : assinatura.length + ':' + total()}`, `Entrada no ${entrada}`, `${gale}${textoProva(p)} ${comprovada(p) ? '' : 'Sem vantagem comprovada.'}`]);
    }
    const botao = el('button', { type: 'button', className: 'leve', textContent: 'Parar', ariaLabel: 'Parar de seguir: ' + r.descricao });
    botao.onclick = () => { E.seguidas = E.seguidas.filter(x => x !== texto); guardar(); avisos(); if (testada) mostrarTeste(false); };
    itens.push(el('li', {}, el('span', {}, r.descricao, el('small', { textContent: textoProva(p) })), botao));
  }
  if (!caixas.length) caixas.push(el('div', { className: 'quieto' }, el('p', {
    textContent: parou() ? 'Avisos pausados: você chegou ao limite de perda de hoje.'
      : E.seguidas.length ? 'Aguardando o próximo sinal.' : 'O robô está sem regra. Teste uma abaixo e toque em "Usar no robô".' })));
  $('quadro').replaceChildren(...caixas);
  $('placar').replaceChildren(el('strong', { textContent: `${placar.g} GREEN, ${placar.r} RED` }), ` Saldo se tivesse apostado: ${reais(placar.s)} (${vivo ? 'giros que você marcou' : 'giros novos da coleta'}).`);
  $('sinais').replaceChildren(...feitos.sort((a, b) => b.ordem - a.ordem).slice(0, 8).map(h => el('li', {},
    el('b', { className: h.ganhou ? 'green' : 'red', textContent: h.ganhou ? 'GREEN' : 'RED' }),
    el('span', { textContent: `Entrada no ${nomeLado(h.entrada)}, saiu ${h.saiu}${h.ganhou ? (h.passo ? `, no gale ${h.passo}` : ', de primeira') : ''}` }))));
  $('seguidas').replaceChildren(...itens);
  $('marcados').textContent = vivo ? `Marcados, do mais novo: ${E.vivo.slice(-10).reverse().join('  ')}` : 'Nenhum giro marcado agora.';
  const chave = marcas.map(m => m[0]).join('#');
  if (chave && chave !== ultimoAviso) for (const [, titulo, corpo] of marcas) notificar(titulo, corpo);
  if (chave) { ultimoAviso = E.ultimoAviso = chave; guardar(); }
}

async function notificar(titulo, corpo) {
  if (!E.notificar || !('Notification' in window) || Notification.permission !== 'granted') return;
  try { (await navigator.serviceWorker.ready).showNotification(titulo, { body: corpo, tag: titulo, renotify: true, lang: 'pt-BR' }); } catch { /* o aviso na tela continua */ }
}
function botaoNotificar() {
  const ligado = E.notificar && 'Notification' in window && Notification.permission === 'granted';
  $('notificar').textContent = ligado ? 'Desligar notificação' : 'Ligar notificação';
  return ligado;
}
$('notificar').onclick = async () => {
  if (botaoNotificar()) E.notificar = false;
  else {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) { $('notificar').textContent = 'Este navegador não aceita'; return; }
    if (await Notification.requestPermission() !== 'granted') { $('notificar').textContent = 'Bloqueada no navegador'; return; }
    E.notificar = true;
    notificar('Notificação ligada', 'O aviso chega aqui enquanto o painel estiver aberto.');
  }
  guardar(); botaoNotificar();
};

for (let n = 0; n <= 36; n++) {
  const b = el('button', { type: 'button', className: cls(n), textContent: n });
  b.onclick = () => { E.vivo = [...(vivoAtivo() ? E.vivo : []), n].slice(-200); E.vivoHora = Date.now(); guardar(); avisos(); };
  $('teclado').append(b);
}
$('desfazer').onclick = () => { E.vivo = E.vivo.slice(0, -1); guardar(); avisos(); };
$('encerrar').onclick = () => { E.vivo = []; guardar(); avisos(); };

// ---------- testador ----------
let testada = '';
for (const t of EXEMPLOS) { const b = el('button', { type: 'button', className: 'leve', textContent: t }); b.onclick = () => { $('regra').value = t; testar(); }; $('exemplos').append(b); }
$('entrada').value = String(E.entrada).replace('.', ',');
$('form').onsubmit = e => { e.preventDefault(); testar(); };
const falha = m => { testada = ''; $('resultado').replaceChildren(el('p', { className: 'erro', textContent: m })); };

function testar() {
  if (!blocos.length) return falha('Os giros ainda não abriram. Tente de novo em instantes.');
  const v = lerValor($('entrada').value);
  if (!v) return falha('Escreva o valor da entrada, por exemplo: 10');
  let r;
  try { r = M.lerRegra($('regra').value); } catch (e) { if (e instanceof M.RegraInvalida) return falha(e.message); throw e; }
  E.entrada = v;
  const novata = !Object.hasOwn(E.regras, r.descricao);
  if (novata) E.regras[r.descricao] = total();
  guardar(); testada = $('regra').value; mostrarTeste(novata); avisos();
}

function mostrarTeste(novata) {
  const r = M.lerRegra(testada), v = E.entrada;
  const real = M.testar(r, blocos), nova = prova(r), sim = M.testar(r, [M.girosSimulados()]);
  const cols = [real, nova, sim], cel = f => cols.map(x => x.sinais ? f(x) : '-');
  const linhas = [['Sinais', ...cols.map(x => num(x.sinais))], ['Acerto de primeira', ...cel(x => pct(100 * x.primeira / x.sinais))]];
  if (r.gales) linhas.push(['Acerto com gale', ...cel(x => pct(100 * x.greens / x.sinais))]);
  linhas.push(['Resultado', ...cel(x => curto(x.lucro * v))], ['Pior queda', ...cel(x => curto(x.piorQueda * v))], ['A cada R$ 100', ...cel(x => reais(100 * x.lucro / x.apostado))]);
  const tabela = el('table', {}, el('thead', {}, el('tr', {}, ...['', 'Giros salvos', 'Giros novos', 'Simulados'].map(t => el('th', { scope: 'col', textContent: t })))),
    el('tbody', {}, ...linhas.map(([t, ...c]) => el('tr', {}, el('th', { scope: 'row', textContent: t }), ...c.map(x => el('td', { textContent: x }))))));
  const empate = r.gales ? `Para empatar: 50% de primeira ou ${pct(100 * (1 - .5 ** (r.gales + 1)))} com gale. Um red completo custa ${reais(v * (2 ** (r.gales + 1) - 1))}.` : 'Para empatar: 50% de primeira.';
  const segue = E.seguidas.some(t => M.lerRegra(t).descricao === r.descricao), texto = testada;
  const b = el('button', { type: 'button', textContent: segue ? 'O robô já usa esta regra' : 'Usar no robô', disabled: segue });
  b.onclick = () => { E.seguidas.push(texto); guardar(); mostrarTeste(false); avisos(); $('avisos').scrollIntoView({ behavior: 'smooth' }); };
  $('resultado').replaceChildren(el('h3', { textContent: r.descricao }), el('p', { textContent: conclusao(real, nova, novata) }),
    el('div', { className: 'tabela' }, tabela), el('p', { textContent: empate }),
    el('p', { textContent: 'Giros novos são os que chegaram depois do seu primeiro teste desta regra. É essa coluna que prova alguma coisa.' }), b);
}

function conclusao(real, nova, novata) {
  const n = Object.keys(E.regras).length;
  if (nova.sinais >= 100) {
    const [lo, hi] = M.faixa95(nova.primeira, nova.sinais);
    return lo > 50 ? `Continuou acima do empate nos giros novos (entre ${pct(lo)} e ${pct(hi)}). Você já testou ${n} regra(s) e uma pode passar por sorte: junte milhares de giros antes de pensar em dinheiro.`
      : `Sem vantagem: nos giros novos, o acerto de primeira está entre ${pct(lo)} e ${pct(hi)}.`;
  }
  if (real.lucro > 0) return `Deu lucro nos giros salvos, mas isso pode ser só sorte. ${novata ? 'A prova começa agora' : `A prova tem ${nova.sinais} sinais`}: espere passar de 100 em giros novos.`;
  return real.sinais ? 'Nem nos giros salvos essa regra deu lucro.' : 'Essa regra ainda não bateu nos giros salvos.';
}

// ---------- gráficos ----------
const svg = (tag, a = {}, ...f) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...f); return e; };
function roda() {
  const c = Array(37).fill(0), n = total();
  for (const b of blocos) for (const x of b) c[x]++;
  const esp = n / 37, dp = Math.sqrt(n * (1 / 37) * (36 / 37)), R0 = 78, RM = 178;
  const raio = v => R0 + (RM - R0) * v / Math.max(...c, esp * 1.5), pt = (r, a) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
  const cor = { v: 'var(--vermelho)', z: 'var(--verde)', p: 'var(--tinta)' };
  const t1 = svg('text', { y: -12, 'font-size': 58 }), t2 = svg('text', { y: 30, 'font-size': 19, fill: 'var(--fraca)' }), t3 = svg('text', { y: 50, 'font-size': 16, fill: 'var(--fraca)' });
  const ver = x => { t1.textContent = x; t1.setAttribute('fill', cor[cls(x)]); t2.textContent = `saiu ${c[x]} vezes`; t3.textContent = `esperado ${esp.toFixed(1).replace('.', ',')}`; };
  const fatias = M.RODA.map((x, i) => {
    const a = i * 2 * Math.PI / 37, d = Math.PI / 37 - .012, r = raio(c[x]);
    const g = svg('g', { class: 'fatia', tabindex: 0, role: 'button', 'aria-label': `${x}: saiu ${c[x]} vezes` },
      svg('path', { d: `M${pt(R0, a - .085)}L${pt(212, a - .085)}L${pt(212, a + .085)}L${pt(R0, a + .085)}Z`, fill: 'transparent' }),
      svg('path', { d: `M${pt(R0, a - d)}L${pt(r, a - d)}A${r} ${r} 0 0 1 ${pt(r, a + d)}L${pt(R0, a + d)}A${R0} ${R0} 0 0 0 ${pt(R0, a - d)}Z`, fill: cor[cls(x)] }),
      svg('text', { x: 197 * Math.sin(a), y: -197 * Math.cos(a), 'font-size': 17, fill: cor[cls(x)] }, String(x)));
    g.onclick = g.onfocus = g.onpointerenter = () => ver(x);
    return g;
  });
  $('roda').replaceChildren(svg('svg', { viewBox: '-215 -215 430 430' }, ...fatias, svg('circle', { r: raio(esp), fill: 'none', stroke: 'var(--papel)', 'stroke-width': 3.5, 'pointer-events': 'none' }), svg('circle', { r: raio(esp), fill: 'none', stroke: 'var(--tinta)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4', 'pointer-events': 'none' }), t1, t2, t3));
  ver(c.indexOf(Math.max(...c)));
  const fora = c.flatMap((v, x) => Math.abs(v - esp) > 3.2 * dp ? [x] : []);
  $('roda-texto').textContent = fora.length ? `Fora do normal: ${fora.join(', ')}. Pode ser acaso, vale acompanhar com mais giros.` : `Em ${num(n)} giros, nenhum número saiu fora do normal.`;
}
function simples() {
  const n = total(), p = 18 / 37, margem = 2.64 * Math.sqrt(p * (1 - p) / n);   // 2,64: 95% para as seis juntas
  const obs = ['vermelho', 'preto', 'par', 'impar', 'baixo', 'alto'].map(l => [l, blocos.reduce((s, b) => s + b.filter(x => M.LADOS[l].has(x)).length, 0) / n]);
  const alc = Math.max(margem * 1.4, ...obs.map(([, o]) => Math.abs(o - p) * 1.15)), X = v => 100 + 100 * (v - p) / alc;
  $('simples').replaceChildren(...obs.map(([l, o]) => {
    const fora = Math.abs(o - p) > margem;
    const g = svg('svg', { viewBox: '0 0 200 22', preserveAspectRatio: 'none', role: 'img', 'aria-label': `${nomeLado(l)}: ${pct(100 * o)}, ${fora ? 'fora' : 'dentro'} da variação normal` },
      svg('rect', { x: X(p - margem), width: X(p + margem) - X(p - margem), y: 6, height: 10, fill: '#c3d2c8' }), svg('line', { x1: 100, x2: 100, y1: 2, y2: 20, stroke: 'var(--fraca)', 'vector-effect': 'non-scaling-stroke' }),
      svg('line', { x1: X(o), x2: X(o) + .001, y1: 11, y2: 11, stroke: l === 'vermelho' ? 'var(--vermelho)' : 'var(--tinta)', 'stroke-width': 13, 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }));
    const nome = nomeLado(l);
    return el('div', { className: 'sb', title: `Esperado: ${pct(100 * p)}. ${fora ? 'Fora' : 'Dentro'} da variação normal.` }, el('b', { textContent: nome[0].toUpperCase() + nome.slice(1) }), g, el('span', { textContent: pct(100 * o) + (fora ? ' !' : '') }));
  }));
}

// ---------- banca ----------
function banca(msg = '') {
  if (E.limiteFuturo && dia() >= E.limiteFuturo.de) { E.limite = E.limiteFuturo.valor; E.limiteFuturo = null; guardar(); }
  const s = E.dias[dia()] || 0, perda = Math.max(0, -s), out = [el('span', { className: 'num', textContent: reais(s) })];
  if (E.limite === null) out.push(el('p', { textContent: 'Defina um limite de perda para o painel avisar quando parar.' }));
  else if (parou()) out.push(el('p', { className: 'pare', textContent: `Pare por hoje. Você chegou ao limite de ${reais(E.limite)}. Tentar recuperar agora é o jeito mais comum de perder mais.` }));
  else out.push(el('p', { textContent: `Ainda pode perder hoje: ${reais(E.limite - perda)}.${perda >= .8 * E.limite ? ' Você está perto do limite.' : ''}` }));
  $('saldo').replaceChildren(...out); $('msg-banca').textContent = msg;
}
$('form-dia').onsubmit = e => {
  e.preventDefault(); const v = lerValor($('valor').value);
  if (!v) return banca('Escreva um valor, por exemplo: 10');
  E.dias[dia()] = Math.round(((E.dias[dia()] || 0) + Number(e.submitter?.value || -1) * v) * 100) / 100;
  $('valor').value = ''; guardar(); banca(); avisos();
};
$('form-limite').onsubmit = e => {
  e.preventDefault(); const v = lerValor($('limite').value);
  if (!v) return banca('Escreva o limite, por exemplo: 20');
  let msg = 'Limite guardado.';
  if (E.limite !== null && v > E.limite) { E.limiteFuturo = { valor: v, de: dia(1) }; msg = `O limite maior, de ${reais(v)}, vale a partir de amanhã.`; }
  else { E.limite = v; E.limiteFuturo = null; }
  $('limite').value = ''; guardar(); banca(msg); avisos();
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
E.seguidas = E.seguidas.filter(t => { try { M.lerRegra(t); return true; } catch { return false; } });
botaoNotificar(); banca(); carregar();
setInterval(() => { carregar(); banca($('msg-banca').textContent); avisos(); }, 60000);
