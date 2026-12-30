// Motor do testador. Mesmas contas do motor.py (o teste compara os dois).
// Giros sempre do mais antigo para o mais novo. Roleta de um zero.
export const VERMELHOS = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
export const RODA = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const conj = f => new Set([...Array(37).keys()].filter(f));
export const LADOS = {
  vermelho: conj(n => VERMELHOS.has(n)), preto: conj(n => n && !VERMELHOS.has(n)),
  par: conj(n => n && n % 2 === 0), impar: conj(n => n % 2 === 1),
  baixo: conj(n => n >= 1 && n <= 18), alto: conj(n => n >= 19), zero: conj(n => n === 0),
};
const FAMILIAS = { cor: ['vermelho', 'preto'], paridade: ['par', 'impar'], altura: ['baixo', 'alto'] };
const nome = l => l === 'impar' ? 'ímpar' : l;
const MAX_GALES = 6, MAX_SEQ = 15;
export class RegraInvalida extends Error {}
const erro = m => { throw new RegraInvalida(m); };

const PALAVRAS = {
  vermelho: 'vermelho', vermelhos: 'vermelho', vermelha: 'vermelho', preto: 'preto', pretos: 'preto', preta: 'preto',
  par: 'par', pares: 'par', impar: 'impar', impares: 'impar', baixo: 'baixo', baixos: 'baixo',
  alto: 'alto', altos: 'alto', zero: 'zero', zeros: 'zero',
};
const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
const tem = (o, k) => Object.hasOwn(o, k);
const validarN = n => { if (n < 1 || n > MAX_SEQ) erro(`A sequência precisa ter de 1 a ${MAX_SEQ} giros.`); };

export function lerRegra(texto) {
  let t = texto.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');
  t = t.replace(/[a-z]+/g, p => tem(NUMEROS, p) ? NUMEROS[p] : p);
  let gales = 0, m = t.match(/\b(\d+)\s*gales?\b/);
  if (m) { gales = +m[1]; t = t.slice(0, m.index) + ' ' + t.slice(m.index + m[0].length); }
  else if (/\bsem\s+gales?\b/.test(t)) t = t.replace(/\bsem\s+gales?\b/g, ' ');
  else if (/\bgales?\b/.test(t)) erro('Diga quantos gales, por exemplo: com 2 gales.');
  if (gales > MAX_GALES) erro(`O máximo é ${MAX_GALES} gales.`);
  const fim = gales ? `, com ${gales} gale${gales > 1 ? 's' : ''}` : ', sem gale';

  m = t.match(/\b(\d+)\s+(?:iguais|repetid[oa]s)\b/);
  if (m) {
    const n = +m[1];
    const acao = /\binvert\w*/.test(t) ? 'inverter' : /\brepetir\b/.test(t) ? 'repetir' : null;
    const fam = /\bcor(es)?\b/.test(t) ? 'cor' : /\b(par|pares|impar|impares)\b/.test(t) ? 'paridade'
      : /\b(alto|altos|baixo|baixos)\b/.test(t) ? 'altura' : null;
    if (!acao || !fam) erro('Diga o tipo e a ação, por exemplo: depois de 2 iguais de cor, inverter.');
    validarN(n);
    const tipo = { cor: 'de cor', paridade: 'de par/ímpar', altura: 'de alto/baixo' }[fam];
    return { condicao: [], alvo: acao, gales, familia: fam, iguais: n, descricao: `Depois de ${n} iguais ${tipo}, ${acao}${fim}` };
  }

  const corte = t.match(/\b(?:entrar|entra|entro|apostar|aposta|aposto|jogar|joga|jogo|entao)\b|->|=>/);
  let partes = corte ? [t.slice(0, corte.index), t.slice(corte.index + corte[0].length)] : [t];
  if (partes.length === 1 && /\bsempre\b/.test(t)) partes = ['sempre', t];
  if (partes.length === 2 && !/[a-z]/.test(partes[0])) {
    const q = partes[1].match(/\b(?:depois|apos|quando)\b/);
    if (q) partes = [partes[1].slice(q.index), partes[1].slice(0, q.index)];
  }
  if (partes.length !== 2) erro('Não achei a entrada. Escreva assim: depois de 3 vermelhos, entrar no preto.');
  const [antes, depois] = partes;
  const alvos = (depois.match(/[a-z]+/g) || []).filter(p => tem(PALAVRAS, p)).map(p => PALAVRAS[p]);
  if (alvos.length !== 1 || alvos[0] === 'zero' || /\d/.test(depois))
    erro('A entrada precisa ser uma só: vermelho, preto, par, ímpar, alto ou baixo.');
  const alvo = alvos[0], base = { alvo, gales, familia: '', iguais: 0 };
  if (/\bsempre\b/.test(antes) || /\bsempre\b/.test(depois))
    return { ...base, condicao: [], descricao: `Sempre no ${nome(alvo)}${fim}` };

  const condicao = [], nomes = [];
  let pendente = null, querNumero = false;
  const ajudaNumero = 'Para usar um número da roleta, escreva: depois do número 17, entrar no par.';
  for (const p of antes.match(/[a-z]+|\d+/g) || []) {
    if (p === 'numero' || p === 'numeros') querNumero = true;
    else if (/^\d+$/.test(p)) {
      if (querNumero) {
        if (+p > 36) erro('O número precisa ser de 0 a 36.');
        condicao.push(new Set([+p])); nomes.push(`número ${+p}`);
      } else if (pendente !== null) erro(ajudaNumero);
      else pendente = +p;
    } else if (tem(PALAVRAS, p)) {
      const lado = PALAVRAS[p], n = pendente ?? 1;
      validarN(n);
      for (let i = 0; i < n; i++) { condicao.push(LADOS[lado]); nomes.push(nome(lado)); }
      pendente = null; querNumero = false;
    }
  }
  if (pendente !== null) erro(ajudaNumero);
  if (!condicao.length) erro('Não entendi o gatilho. Escreva assim: depois de 3 vermelhos, entrar no preto.');
  validarN(condicao.length);
  const seq = nomes.length > 1 && new Set(nomes).size === 1 ? `${nomes.length} vezes seguidas ${nomes[0]}` : nomes.join(', ');
  return { ...base, condicao, descricao: `Depois de ${seq}, entrar no ${nome(alvo)}${fim}` };
}

function sinal(r, g, i, n) {
  if (r.iguais) {
    const [a, b] = FAMILIAS[r.familia];
    for (const [lado, outro] of [[a, b], [b, a]]) {
      let ok = true;
      for (let j = i - n; j < i; j++) if (!LADOS[lado].has(g[j])) { ok = false; break; }
      if (ok) return LADOS[r.alvo === 'inverter' ? outro : lado];
    }
    return null;
  }
  for (let k = 0; k < n; k++) if (!r.condicao[k].has(g[i - n + k])) return null;
  return LADOS[r.alvo];
}

/** Cada bloco é uma sequência contínua: a regra nunca atravessa dois blocos. */
export function testar(r, blocos) {
  const x = { giros: 0, sinais: 0, primeira: 0, greens: 0, apostado: 0, lucro: 0, piorQueda: 0 };
  let pico = 0;
  const n = r.iguais || r.condicao.length;
  for (const g of blocos) {
    x.giros += g.length;
    let i = n;
    while (i < g.length) {
      const alvo = sinal(r, g, i, n);
      if (!alvo) { i++; continue; }
      let valor = 1, apostado = 0, lucro = 0, ganhou = false, passo = 0;
      for (; passo <= r.gales && i + passo < g.length; passo++) {
        apostado += valor;
        if (alvo.has(g[i + passo])) { lucro += valor; ganhou = true; break; }
        lucro -= valor; valor *= 2;
      }
      if (!ganhou && i + r.gales >= g.length) break;   // acabou no meio do gale: não conta
      x.sinais++; x.apostado += apostado; x.lucro += lucro;
      if (ganhou) { x.greens++; if (!passo) x.primeira++; }
      pico = Math.max(pico, x.lucro);
      x.piorQueda = Math.max(x.piorQueda, pico - x.lucro);
      i += ganhou ? passo + 1 : r.gales + 1;
    }
  }
  return x;
}

let simulados = null;
export function girosSimulados(k = 1_000_000) {
  if (simulados) return simulados;
  let a = 2026;                                        // mulberry32: sempre a mesma sequência
  simulados = new Uint8Array(k);
  for (let i = 0; i < k; i++) {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    simulados[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296 * 37;
  }
  return simulados;
}

export function faixa95(ok, n) {
  if (!n) return [0, 100];
  const z = 1.96, p = ok / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d;
  const h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [100 * (c - h), 100 * (c + h)];
}

export function lerBlocos(texto) {
  return texto.split('\n').filter(l => l.trim()).map(l => l.trim().split(/\s+/).map(v => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 36) throw new Error('arquivo de giros inválido');
    return n;
  }));
}

export function depoisDe(blocos, pos) {
  const out = []; let visto = 0;
  for (const b of blocos) {
    const corte = Math.min(Math.max(pos - visto, 0), b.length);
    if (corte < b.length) out.push(b.slice(corte));
    visto += b.length;
  }
  return out;
}

const nomeDo = alvo => Object.keys(LADOS).find(k => LADOS[k] === alvo);

/** Segue a regra num bloco: entradas já resolvidas e a que está aberta para o próximo giro. */
export function acompanhar(r, g) {
  const n = r.iguais || r.condicao.length, historico = [];
  let i = n;
  while (i <= g.length) {
    const alvo = sinal(r, g, i, n);
    if (!alvo) { i++; continue; }
    let passo = 0, ganhou = false;
    while (passo <= r.gales && i + passo < g.length) {
      if (alvo.has(g[i + passo])) { ganhou = true; break; }
      passo++;
    }
    if (!ganhou && passo <= r.gales) return { historico, aberta: { entrada: nomeDo(alvo), passo } };
    historico.push({ entrada: nomeDo(alvo), ganhou, passo, fim: i + Math.min(passo, r.gales) });
    i += ganhou ? passo + 1 : r.gales + 1;
  }
  return { historico, aberta: null };
}

/** Quanto do gatilho já saiu no fim do bloco (só faz sentido sem entrada aberta). */
export function andamento(r, g) {
  if (r.iguais) {
    const lado = FAMILIAS[r.familia].find(l => LADOS[l].has(g.at(-1))) || null;
    let feitos = 0;
    while (lado && feitos < g.length && LADOS[lado].has(g.at(-1 - feitos))) feitos++;
    return { feitos, total: r.iguais, lado };
  }
  const n = r.condicao.length;
  for (let k = Math.min(n - 1, g.length); k > 0; k--)
    if (r.condicao.slice(0, k).every((c, j) => c.has(g[g.length - k + j]))) return { feitos: k, total: n, lado: null };
  return { feitos: 0, total: n, lado: null };
}

/** Junta a fileira da mesa (mais novo primeiro) aos blocos. Se perdeu giros no meio, abre outro bloco. */
export function emendar(blocos, fileira) {
  const novo = [...fileira].reverse(), b = blocos.at(-1) || [];
  for (let k = 0; k <= novo.length - 4; k++) {
    const n = Math.min(novo.length - k, b.length);
    if (n >= 4 && novo.slice(novo.length - k - n, novo.length - k).every((v, i) => v === b[b.length - n + i]))
      return { blocos: k ? [...blocos.slice(0, -1), [...b, ...novo.slice(novo.length - k)]] : blocos, novos: k };
  }
  return { blocos: [...blocos, novo], novos: novo.length };
}

/** Os primeiros `pos` giros. O resto fica com depoisDe. */
export function ate(blocos, pos) {
  const out = []; let falta = pos;
  for (const b of blocos) { if (falta <= 0) break; out.push(b.slice(0, falta)); falta -= b.length; }
  return out;
}

/** Desenho das últimas `n` cores: A é a cor do último giro e B é a outra, então vale com as cores trocadas. Zero quebra o desenho. */
export function desenho(g, i, n) {
  if (i < n) return null;
  let k = '';
  for (let j = i - n; j < i; j++) { if (!g[j]) return null; k += VERMELHOS.has(g[j]) === VERMELHOS.has(g[i - 1]) ? 'A' : 'B'; }
  return k;
}

/** Para cada desenho de 1 a 5 cores: quantas vezes saiu e se a cor seguinte repetiu ou mudou. */
export function padroes(blocos) {
  const out = {};
  for (let n = 1; n <= 5; n++) for (let k = 0; k < 2 ** (n - 1); k++)
    out[[...k.toString(2).padStart(n - 1, '0')].slice(0, n - 1).map(c => c === '1' ? 'B' : 'A').join('') + 'A'] = { n: 0, repete: 0, muda: 0 };
  for (const g of blocos) for (let i = 1; i < g.length; i++) for (let n = 1; n <= 5; n++) {
    const k = desenho(g, i, n); if (!k) break;
    out[k].n++;
    if (g[i]) out[k][VERMELHOS.has(g[i]) === VERMELHOS.has(g[i - 1]) ? 'repete' : 'muda']++;
  }
  return out;
}
