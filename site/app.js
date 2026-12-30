import * as M from './motor.js?v=6';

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
let E = { regras: {}, seguidas: [REGRA_INICIAL], entrada: 10, limite: null, limiteFuturo: null, dias: {}, vivo: [], notificar: false, mesa: [], mesaHora: 0, provaMesa: {} };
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
  document.body.classList.toggle('ligado', mesaAtiva());
  if (mesaAtiva()) { $('situacao').textContent = `Ao vivo, ${num(conta(E.mesa))} giros da mesa.`; return; }
  const min = Math.round((Date.now() - atualizado) / 60000);
  const quando = min < 1 ? 'agora' : min < 60 ? `há ${min} min` : min < 1440 ? `há ${Math.floor(min / 60)} h` : `há ${Math.floor(min / 1440)} dia(s)`;
  $('situacao').textContent = `Histórico: ${num(total())} giros, ${quando}.` +
    (falhou ? ' Sem conexão agora.' : min > 60 ? ' A coleta está atrasada.' : '');
}

function desenhar() { cartela(); roda(); simples(); avisos(); if (testada) mostrarTeste(false); }

function cartela() {
  const linhas = [];
  for (let b = blocos.length - 1; b >= 0 && linhas.length < 24; b--) {
    if (b < blocos.length - 1) linhas.push(el('li', { className: 'falha', textContent: 'giros não lidos' }));
    for (let i = blocos[b].length - 1; i >= 0 && linhas.length < 24; i--) linhas.push(el('li', {}, el('span', { className: cls(blocos[b][i]), textContent: blocos[b][i] })));
  }
  $('cartela').replaceChildren(...linhas);
}

// ---------- robô ----------
const VIVO_VALE = 15 * 60000;
const MESA_VALE = 150 * 1000;
const mesaAtiva = () => E.mesa.length > 0 && Date.now() - E.mesaHora < MESA_VALE;
const conta = bs => bs.reduce((s, b) => s + b.length, 0);
let buscaHora = 0, temLeitor = false;
const vivoAtivo = () => E.vivo.length > 0 && Date.now() - E.vivoHora < VIVO_VALE;
// A prova usa a fonte com mais sinais depois da escolha da regra: a coleta ou a mesa ao vivo (somar contaria giro repetido).
function prova(r) {
  const a = M.testar(r, M.depoisDe(blocos, E.regras[r.descricao] ?? total())), b = M.testar(r, M.depoisDe(E.mesa, E.provaMesa[r.descricao] ?? conta(E.mesa)));
  return b.sinais > a.sinais ? b : a;
}
function registrar(d) {
  const nova = !Object.hasOwn(E.regras, d);
  if (nova) E.regras[d] = total();
  if (!Object.hasOwn(E.provaMesa, d)) E.provaMesa[d] = conta(E.mesa);
  guardar(); return nova;
}
addEventListener('message', e => {
  if (e.source !== window || e.data?.de !== 'leitor-da-mesa') return;
  const { mesa, busca } = e.data;
  temLeitor = true;
  buscaHora = Number(busca?.hora) || 0;
  const ok = mesa && Number.isFinite(mesa.hora) && Array.isArray(mesa.nums) && mesa.nums.length >= 6 && mesa.nums.length <= 60 && mesa.nums.every(n => Number.isInteger(n) && n >= 0 && n <= 36);
  if (ok && mesa.hora > E.mesaHora && Date.now() - mesa.hora < MESA_VALE) {
    E.mesa = M.emendar(E.mesa, mesa.nums).blocos; E.mesaHora = mesa.hora;
    while (conta(E.mesa) > 20000 && E.mesa.length > 1) { const n = E.mesa.shift().length; for (const d in E.provaMesa) E.provaMesa[d] = Math.max(0, E.provaMesa[d] - n); }
    guardar();
  }
  situacao(); avisos();
});
const comprovada = p => p.sinais >= 100 && M.faixa95(p.primeira, p.sinais)[0] > 50;
const textoProva = p => `${comprovada(p) ? 'Acima do empate até aqui.' : 'Sem vantagem comprovada.'} ` +
  (p.sinais ? `Nos giros novos, ${p.primeira} de ${p.sinais} de primeira (${pct(100 * p.primeira / p.sinais)}), e empata com 50%.` : 'A prova começa com os próximos giros da coleta.');
const PLURAL = { vermelho: 'vermelhos', preto: 'pretos', par: 'pares', impar: 'ímpares', baixo: 'baixos', alto: 'altos' };
let ultimoAviso = E.ultimoAviso || '';

function parou() { const s = E.dias[dia()] || 0; return E.limite !== null && -s >= E.limite; }

function girarCilindro(n) {
  const alvo = -M.RODA.indexOf(n) * 360 / 37;
  if (n === cilindro.n) return;
  let d = (alvo - cilindro.a) % 360; if (d > 0) d -= 360;
  cilindro = { n, a: cilindro.a + d };
  $('cilindro').querySelector('.giro').style.transform = `rotate(${cilindro.a}deg)`;
}
let cilindro = { n: null, a: 0 };

function avisos() {
  if (!blocos.length) return;
  const mesa = mesaAtiva(), manual = !mesa && vivoAtivo(), vivo = mesa || manual, base = mesa ? E.mesa.at(-1) : manual ? E.vivo : [];
  const r = M.lerRegra(E.seguidas[0]);
  registrar(r.descricao);
  const p = prova(r), { aberta } = vivo ? M.acompanhar(r, base) : { aberta: null }, pausa = parou();
  if (vivo) girarCilindro(base.at(-1));

  padroes(vivo ? base : []);

  // visor no meio do cilindro
  const visor = [];
  let cor = '';
  if (pausa) visor.push(el('b', { textContent: 'Avisos pausados' }), el('span', { textContent: 'Você chegou ao limite de perda de hoje.' }));
  else if (!vivo) visor.push(el('b', { textContent: 'Fora de sincronia' }), el('span', { textContent: temLeitor ? 'Abra a mesa para receber sinais.' : 'Falta a extensão que lê a mesa. Sem ela, toque nos últimos números abaixo.' }));
  else if (aberta) {
    cor = ['vermelho', 'preto'].includes(aberta.entrada) ? aberta.entrada : 'outro';
    visor.push(el('span', { textContent: 'Entrada no' }), el('strong', { textContent: nomeLado(aberta.entrada).toUpperCase() }),
      el('span', { textContent: `${reais(E.entrada * 2 ** aberta.passo)}${aberta.passo ? `, gale ${aberta.passo} de ${r.gales}` : ''}. Vale só para o próximo giro.` }));
  } else {
    const a = M.andamento(r, base), falta = a.total - a.feitos;
    const bola = a.lado === 'vermelho' ? 'v' : a.lado === 'preto' ? 'p' : 'c';
    const passos = el('div', { className: 'passos' }); passos.ariaHidden = 'true';
    for (let i = 0; i < a.total; i++) passos.append(el('i', { className: i < a.feitos ? bola : '' }));
    visor.push(passos, el('b', { textContent: falta === 1 ? 'Falta 1 giro' : `Faltam ${falta} giros` }), el('span', {
      textContent: a.lado ? `${a.feitos} ${a.feitos > 1 ? PLURAL[a.lado] + ' seguidos' : nomeLado(a.lado)}. O sinal sai com ${a.total}.`
        : r.iguais ? 'Saiu zero, a contagem recomeça.' : `${a.feitos} de ${a.total} do gatilho.` }));
  }
  const chaveVisor = visor.map(v => v.textContent).join('|') + cor;
  if ($('visor').dataset.chave !== chaveVisor) { $('visor').replaceChildren(...visor); $('visor').dataset.chave = chaveVisor; }
  $('palco').className = cor;

  $('fita').replaceChildren(...base.slice(-14).reverse().map(n => el('li', { className: cls(n), textContent: n })));
  $('desfazer').disabled = $('encerrar').disabled = !manual;
  $('sinal').classList.toggle('ao-vivo', mesa);
  $('dica').textContent = mesa ? 'Ligado na mesa. Cada giro entra sozinho.'
    : manual ? 'Seguindo os giros que você marca. Toque em cada número que sair.'
    : (!temLeitor ? '' : Date.now() - buscaHora < 60000 ? 'O leitor está na mesa, mas não achou os últimos números. ' : 'Leitor instalado: abra a mesa em outra janela para ligar o tempo real. ') + 'Para marcar à mão, toque nos últimos números da mesa, do mais antigo para o mais novo.';

  // placar
  const trechos = mesa ? M.depoisDe(E.mesa, E.provaMesa[r.descricao]) : manual ? [E.vivo] : [], x = M.testar(r, trechos), feitos = [];
  for (const b of trechos) for (const h of M.acompanhar(r, b).historico) feitos.push({ ...h, saiu: b[h.fim] });
  $('placar').replaceChildren(...[['Green', x.greens], ['Red', x.sinais - x.greens], ['Se tivesse apostado', reais(x.lucro * E.entrada)]]
    .map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b }))));
  $('prova').textContent = textoProva(p);
  $('sinais').replaceChildren(...(feitos.length ? feitos.slice(-5).reverse().map(h => el('li', {}, el('i', { className: cls(h.saiu), textContent: h.saiu }),
    el('span', { textContent: `Entrada no ${nomeLado(h.entrada)}${h.ganhou && h.passo ? `, no gale ${h.passo}` : ''}` }),
    el('b', { className: h.ganhou ? 'green' : 'red', textContent: h.ganhou ? 'GREEN' : 'RED' }))) : [el('li', { className: 'nada', textContent: vivo ? 'As entradas aparecem aqui com o resultado.' : 'O placar começa quando o robô estiver ligado na mesa.' })]));
  $('atual').textContent = r.descricao + '.';

  // notificação, uma vez por sinal
  const chave = aberta && !pausa ? `${r.descricao}|${mesa ? 'm' + conta(E.mesa) : 'v' + E.vivo.length + E.vivoHora}` : '';
  if (chave && chave !== ultimoAviso) {
    navigator.vibrate?.(120);
    notificar(`Entrada no ${nomeLado(aberta.entrada).toUpperCase()}`, textoProva(p));
    ultimoAviso = E.ultimoAviso = chave; guardar();
  }
}

async function notificar(titulo, corpo) {
  if (!E.notificar || !('Notification' in window) || Notification.permission !== 'granted') return;
  try { (await navigator.serviceWorker.ready).showNotification(titulo, { body: corpo, tag: 'sinal', renotify: true, lang: 'pt-BR', icon: 'icone-192.png' }); } catch { /* o aviso na tela continua */ }
}
function botaoNotificar() {
  const ligado = E.notificar && 'Notification' in window && Notification.permission === 'granted';
  $('notificar').textContent = ligado ? 'Desligar avisos' : 'Ligar avisos';
  return ligado;
}
$('notificar').onclick = async () => {
  if (botaoNotificar()) E.notificar = false;
  else {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) { $('notificar').textContent = 'Sem suporte aqui'; return; }
    if (await Notification.requestPermission() !== 'granted') { $('notificar').textContent = 'Bloqueado'; return; }
    E.notificar = true;
    notificar('Avisos ligados', 'O sinal chega aqui enquanto o aplicativo estiver aberto.');
  }
  guardar(); botaoNotificar();
};

for (let n = 0; n <= 36; n++) {
  const b = el('button', { type: 'button', className: cls(n), textContent: n });
  if (n) { b.style.setProperty('--l', 3 - (n - 1) % 3); b.style.setProperty('--k', Math.ceil(n / 3) + 1); }
  b.onclick = () => { E.vivo = [...(vivoAtivo() ? E.vivo : []), n].slice(-200); E.vivoHora = Date.now(); guardar(); avisos();
    b.classList.remove('tocou'); void b.offsetWidth; b.classList.add('tocou'); };
  $('pano').append(b);
}
$('desfazer').onclick = () => { E.vivo = E.vivo.slice(0, -1); guardar(); avisos(); };
$('encerrar').onclick = () => { E.vivo = []; guardar(); avisos(); };

// ---------- telas e instalação ----------
const TELAS = ['sinal', 'giros', 'padroes', 'regras', 'banca'];
function tela() {
  const t = TELAS.includes(location.hash.slice(2)) ? location.hash.slice(2) : 'sinal';
  for (const x of TELAS) $(x).hidden = x !== t;
  for (const a of document.querySelectorAll('nav a')) a.hash === '#/' + t ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  scrollTo(0, 0);
}
addEventListener('hashchange', tela);
let convite = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); convite = e; $('instalar').hidden = false; });
$('instalar').onclick = async () => { await convite?.prompt(); $('instalar').hidden = true; };

// ---------- padrões ----------
// O palpite de cada padrão foi escolhido nos primeiros 557 giros e não muda mais. Só os giros de depois contam como prova.
const PADROES_DESDE = 557, PADROES_MIN = 100, PADROES_MESA = '#padroes';
const bolinhas = (ks, texto) => el('span', { className: 'cores', role: 'img', ariaLabel: texto }, ...ks.map(c => el('i', { className: c })));
const NOME_COR = { v: 'vermelho', p: 'preto', z: 'zero' };
function padroes(base) {
  if (!Object.hasOwn(E.provaMesa, PADROES_MESA)) { E.provaMesa[PADROES_MESA] = conta(E.mesa); guardar(); }
  const daColeta = M.depoisDe(blocos, PADROES_DESDE), daMesa = M.depoisDe(E.mesa, E.provaMesa[PADROES_MESA]);
  const novos = conta(daMesa) > conta(daColeta) ? daMesa : daColeta;
  const antes = M.padroes(M.ate(blocos, PADROES_DESDE)), depois = M.padroes(novos);
  const agora = [1, 2, 3, 4, 5].map(n => M.desenho(base, base.length, n)).filter(Boolean);
  const lista = Object.entries(antes).map(([k, a]) => {
    const palpite = a.repete >= a.muda ? 'repete' : 'muda', d = depois[k], ok = d[palpite];
    return { k, palpite, a, taxa: a.n ? a[palpite] / a.n : 0, n: d.n, ok, falta: Math.max(0, PADROES_MIN - d.n),
      firme: d.n >= PADROES_MIN && ok / d.n > .5 + 3.15 * Math.sqrt(.25 / d.n) };   // 3,15: 95% para os 31 juntos
  }).sort((x, y) => y.taxa - x.taxa);
  const firmes = lista.filter(x => x.firme).length, prontos = lista.filter(x => !x.falta).length;
  $('padroes-resumo').textContent = firmes ? `${firmes} de 31 padrões continua acima da sorte nos giros novos. Junte mais giros antes de confiar.`
    : prontos ? `${prontos} de 31 padrões já têm ${PADROES_MIN} casos novos, e nenhum ficou acima da sorte.` : 'Nenhum padrão provou nada ainda.';
  $('padroes-giros').textContent = `${num(conta(novos))} giros novos contados.`;
  const cores = base.slice(-5).map(cls);
  $('padroes-agora').replaceChildren(...(cores.length ? [bolinhas(cores, cores.map(c => NOME_COR[c]).join(', ')), el('span', { textContent: agora.length ? 'Os padrões marcados na lista são os que estão na mesa agora.' : 'Saiu zero, os desenhos recomeçam.' })]
    : [el('span', { textContent: 'Abra a mesa para ver quais padrões estão acontecendo.' })]));
  $('padroes-lista').replaceChildren(...lista.map(x => {
    const ks = [...x.k].map(c => c === 'A' ? 'v' : 'p'), fim = x.palpite === 'repete' ? 'v' : 'p';
    return el('li', { className: agora.includes(x.k) ? 'agora' : '' },
      el('div', { className: 'des' }, bolinhas(ks, 'Depois de ' + ks.map(c => NOME_COR[c]).join(', ')), el('span', { className: 'seta', textContent: '→', ariaHidden: 'true' }), bolinhas([fim], 'vem ' + NOME_COR[fim])),
      el('div', { className: 'val' }, el('small', { textContent: 'Antes' }), el('b', { textContent: Math.round(100 * x.taxa) + '%' }), el('small', { textContent: `${x.a[x.palpite]} de ${x.a.n}` })),
      el('div', { className: 'val' }, el('small', { textContent: 'Novos' }), el('b', { textContent: x.falta ? `${x.ok} de ${x.n}` : pct(100 * x.ok / x.n) }), el('small', { textContent: x.falta ? 'acertos' : `${x.ok} de ${x.n}` })),
      el('span', { className: 'sit' + (x.firme ? ' firme' : ''), textContent: x.falta ? `Faltam ${x.falta} casos` : x.firme ? 'Acima da sorte' : 'Igual à sorte' }));
  }));
}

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
  const novata = registrar(r.descricao);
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
  b.onclick = () => { E.seguidas = [texto]; guardar(); mostrarTeste(false); avisos(); location.hash = '/sinal'; };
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
const fatia = (a, d, r0, r1) => { const pt = (r, x) => `${(r * Math.sin(x)).toFixed(2)} ${(-r * Math.cos(x)).toFixed(2)}`; return `M${pt(r0, a - d)}L${pt(r1, a - d)}A${r1} ${r1} 0 0 1 ${pt(r1, a + d)}L${pt(r0, a + d)}A${r0} ${r0} 0 0 0 ${pt(r0, a - d)}Z`; };
const COR = { v: 'var(--vermelho)', z: 'var(--verde)', p: 'var(--preto)' };
function montarCilindro() {
  const giro = svg('g', { class: 'giro' }, svg('circle', { r: 211, fill: 'var(--marfim)' }), ...M.RODA.map((x, i) => {
    const g = i * 360 / 37;
    return svg('g', { transform: `rotate(${g})` }, svg('path', { d: fatia(0, Math.PI / 37 - .005, 152, 208), fill: COR[cls(x)] }), svg('text', { y: -184 }, String(x)));
  }));
  $('cilindro').replaceChildren(svg('svg', { viewBox: '-215 -222 430 322', 'aria-hidden': 'true' }, giro, svg('circle', { r: 152, fill: 'var(--marfim)' }), svg('circle', { r: 149, class: 'miolo' }), svg('circle', { r: 143, class: 'halo' }),
    svg('path', { d: 'M-11 -222h22l-11 20z', fill: 'var(--giz)', stroke: 'var(--preto)', 'stroke-width': 1.5 })));
}
function roda() {
  const c = Array(37).fill(0), n = total();
  for (const b of blocos) for (const x of b) c[x]++;
  const esp = n / 37, dp = Math.sqrt(n * (1 / 37) * (36 / 37)), R0 = 78, RM = 178;
  const raio = v => R0 + (RM - R0) * v / Math.max(...c, esp * 1.5), pt = (r, a) => `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
  const t1 = svg('text', { y: -12, 'font-size': 58 }), t2 = svg('text', { y: 30, 'font-size': 19, fill: 'var(--fraco)' }), t3 = svg('text', { y: 50, 'font-size': 16, fill: 'var(--fraco)' });
  const ver = x => { t1.textContent = x; t2.textContent = `saiu ${c[x]} vezes`; t3.textContent = `esperado ${esp.toFixed(1).replace('.', ',')}`; };
  const fatias = M.RODA.map((x, i) => {
    const a = i * 2 * Math.PI / 37, d = Math.PI / 37 - .012, r = raio(c[x]);
    const g = svg('g', { class: 'fatia', tabindex: 0, role: 'button', 'aria-label': `${x}: saiu ${c[x]} vezes` },
      svg('path', { d: `M${pt(R0, a - .085)}L${pt(212, a - .085)}L${pt(212, a + .085)}L${pt(R0, a + .085)}Z`, fill: 'transparent' }),
      svg('path', { d: `M${pt(R0, a - d)}L${pt(r, a - d)}A${r} ${r} 0 0 1 ${pt(r, a + d)}L${pt(R0, a + d)}A${R0} ${R0} 0 0 0 ${pt(R0, a - d)}Z`, fill: COR[cls(x)], stroke: 'var(--marfim)', 'stroke-width': .8 }),
      svg('text', { x: 197 * Math.sin(a), y: -197 * Math.cos(a), 'font-size': 18 }, String(x)));
    g.onclick = g.onfocus = g.onpointerenter = () => ver(x);
    return g;
  });
  $('roda').replaceChildren(svg('svg', { viewBox: '-215 -215 430 430' }, ...fatias, svg('circle', { r: raio(esp), fill: 'none', stroke: 'var(--fundo)', 'stroke-width': 4, 'pointer-events': 'none' }), svg('circle', { r: raio(esp), fill: 'none', stroke: 'var(--giz)', 'stroke-width': 1.8, 'stroke-dasharray': '4 4', 'pointer-events': 'none' }), t1, t2, t3));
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
      svg('rect', { x: X(p - margem), width: X(p + margem) - X(p - margem), y: 6, height: 10, fill: 'var(--risco)' }), svg('line', { x1: 100, x2: 100, y1: 2, y2: 20, stroke: 'var(--marfim)', 'vector-effect': 'non-scaling-stroke' }),
      svg('line', { x1: X(o), x2: X(o) + .001, y1: 11, y2: 11, stroke: 'var(--giz)', 'stroke-width': 13, 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke' }));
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

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
// Saiu versão nova com a janela aberta: recarrega uma vez, sem perder o que está salvo.
async function versaoNova() {
  try {
    const v = /app\.js\?v=(\d+)/.exec(await (await fetch('./', { cache: 'no-cache' })).text())?.[1];
    if (v && !import.meta.url.endsWith('?v=' + v) && sessionStorage.getItem('versao') !== v) { sessionStorage.setItem('versao', v); location.reload(); }
  } catch { /* sem internet: tenta de novo depois */ }
}
versaoNova(); setInterval(versaoNova, 120000);
E.seguidas = E.seguidas.filter(t => { try { M.lerRegra(t); return true; } catch { return false; } }).slice(-1);
if (!E.seguidas.length) E.seguidas = [REGRA_INICIAL];
tela(); montarCilindro();
botaoNotificar(); banca(); carregar();
postMessage({ de: 'caderneta' }, location.origin);
setInterval(() => { situacao(); avisos(); }, 15000);
setInterval(() => { carregar(); banca($('msg-banca').textContent); avisos(); }, 60000);
