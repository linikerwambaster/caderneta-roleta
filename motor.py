"""Motor do testador: entende a regra escrita, testa e calcula o resultado.

Giros sempre em ordem do mais antigo para o mais novo. Roleta de um zero.
"""
import math
import random
import re
import unicodedata
from dataclasses import dataclass

VERMELHOS = {1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36}
LADOS = {
    "vermelho": frozenset(VERMELHOS),
    "preto": frozenset(set(range(1, 37)) - VERMELHOS),
    "par": frozenset(range(2, 37, 2)),
    "impar": frozenset(range(1, 37, 2)),
    "baixo": frozenset(range(1, 19)),
    "alto": frozenset(range(19, 37)),
    "zero": frozenset({0}),
}
NOME = {"impar": "ímpar"}
FAMILIAS = {"cor": ("vermelho", "preto"), "paridade": ("par", "impar"), "altura": ("baixo", "alto")}
OPOSTO = {a: b for x, y in FAMILIAS.values() for a, b in ((x, y), (y, x))}
MAX_GALES = 6
MAX_SEQUENCIA = 15
GIROS_SIMULADOS = 1_000_000

EXEMPLOS = (
    "depois de 3 vermelhos, entrar no preto\n"
    "depois de 2 baixos, entrar no alto com 2 gales\n"
    "depois de vermelho preto vermelho, entrar no preto\n"
    "depois do número 17, entrar no par\n"
    "depois de 2 iguais de cor, inverter\n"
    "sempre no vermelho"
)


class RegraInvalida(ValueError):
    pass


@dataclass(frozen=True)
class Regra:
    condicao: tuple          # um conjunto de números por giro anterior
    alvo: str                # lado apostado, "inverter" ou "repetir"
    gales: int = 0
    familia: str = ""        # usada só em inverter/repetir
    iguais: int = 0
    descricao: str = ""


def _limpar(texto):
    t = unicodedata.normalize("NFD", texto.lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


_PALAVRAS = {
    "vermelho": "vermelho", "vermelhos": "vermelho", "vermelha": "vermelho",
    "preto": "preto", "pretos": "preto", "preta": "preto",
    "par": "par", "pares": "par", "impar": "impar", "impares": "impar",
    "baixo": "baixo", "baixos": "baixo", "alto": "alto", "altos": "alto",
    "zero": "zero", "zeros": "zero",
}
_NUMEROS = {"um": "1", "uma": "1", "dois": "2", "duas": "2", "tres": "3", "quatro": "4",
            "cinco": "5", "seis": "6", "sete": "7", "oito": "8", "nove": "9", "dez": "10"}


def ler_regra(texto):
    t = _limpar(texto)
    t = re.sub(r"[a-z]+", lambda m: _NUMEROS.get(m.group(), m.group()), t)

    gales = 0
    m = re.search(r"\b(\d+)\s*gales?\b", t)
    if m:
        gales = int(m.group(1))
        t = t[:m.start()] + " " + t[m.end():]
    elif re.search(r"\bsem\s+gales?\b", t):
        t = re.sub(r"\bsem\s+gales?\b", " ", t)
    elif re.search(r"\bgales?\b", t):
        raise RegraInvalida("Diga quantos gales, por exemplo: com 2 gales.")
    if gales > MAX_GALES:
        raise RegraInvalida(f"O máximo é {MAX_GALES} gales.")
    fim = f", com {gales} gale{'s' if gales > 1 else ''}" if gales else ", sem gale"

    # depois de N iguais de cor, inverter / repetir
    m = re.search(r"\b(\d+)\s+(?:iguais|repetid[oa]s)\b", t)
    if m:
        n = int(m.group(1))
        acao = "inverter" if re.search(r"\binvert\w*", t) else "repetir" if re.search(r"\brepetir\b", t) else None
        fam = ("cor" if re.search(r"\bcor(es)?\b", t) else
               "paridade" if re.search(r"\b(par|pares|impar|impares)\b", t) else
               "altura" if re.search(r"\b(alto|altos|baixo|baixos)\b", t) else None)
        if not acao or not fam:
            raise RegraInvalida("Diga o tipo e a ação, por exemplo: depois de 2 iguais de cor, inverter.")
        _validar_n(n)
        tipo = {"cor": "de cor", "paridade": "de par/ímpar", "altura": "de alto/baixo"}[fam]
        return Regra((), acao, gales, fam, n, f"Depois de {n} iguais {tipo}, {acao}{fim}")

    partes = re.split(r"\b(?:entrar|entra|entro|apostar|aposta|aposto|jogar|joga|jogo|entao)\b|->|=>", t, maxsplit=1)
    if len(partes) == 1 and re.search(r"\bsempre\b", t):
        partes = ["sempre", t]
    if len(partes) == 2 and not re.search(r"[a-z]", partes[0]):
        # ordem trocada: "entrar no preto depois de 3 vermelhos"
        m = re.search(r"\b(?:depois|apos|quando)\b", partes[1])
        if m:
            partes = [partes[1][m.start():], partes[1][:m.start()]]
    if len(partes) != 2:
        raise RegraInvalida("Não achei a entrada. Escreva assim: depois de 3 vermelhos, entrar no preto.")
    antes, depois = partes

    alvos = [_PALAVRAS[p] for p in re.findall(r"[a-z]+", depois) if p in _PALAVRAS]
    if len(alvos) != 1 or alvos[0] == "zero" or re.search(r"\d", depois):
        raise RegraInvalida("A entrada precisa ser uma só: vermelho, preto, par, ímpar, alto ou baixo.")
    alvo = alvos[0]
    nome_alvo = NOME.get(alvo, alvo)

    if re.search(r"\bsempre\b", antes) or re.search(r"\bsempre\b", depois):
        return Regra((), alvo, gales, descricao=f"Sempre no {nome_alvo}{fim}")

    condicao, nomes, pendente, quer_numero = [], [], None, False
    for p in re.findall(r"[a-z]+|\d+", antes):
        if p in ("numero", "numeros"):
            quer_numero = True
        elif p.isdigit():
            if quer_numero:
                n = int(p)
                if n > 36:
                    raise RegraInvalida("O número precisa ser de 0 a 36.")
                condicao.append(frozenset({n}))
                nomes.append(f"número {n}")
            elif pendente is not None:
                raise RegraInvalida("Para usar um número da roleta, escreva: depois do número 17, entrar no par.")
            else:
                pendente = int(p)
        elif p in _PALAVRAS:
            lado = _PALAVRAS[p]
            n = pendente if pendente is not None else 1
            _validar_n(n)
            condicao += [LADOS[lado]] * n
            nomes += [NOME.get(lado, lado)] * n
            pendente, quer_numero = None, False
    if pendente is not None:
        raise RegraInvalida("Para usar um número da roleta, escreva: depois do número 17, entrar no par.")
    if not condicao:
        raise RegraInvalida("Não entendi o gatilho. Escreva assim: depois de 3 vermelhos, entrar no preto.")
    _validar_n(len(condicao))
    if len(set(nomes)) == 1 and len(nomes) > 1:
        seq = f"{len(nomes)} vezes seguidas {nomes[0]}"
    else:
        seq = ", ".join(nomes)
    return Regra(tuple(condicao), alvo, gales, descricao=f"Depois de {seq}, entrar no {nome_alvo}{fim}")


def _validar_n(n):
    if not 1 <= n <= MAX_SEQUENCIA:
        raise RegraInvalida(f"A sequência precisa ter de 1 a {MAX_SEQUENCIA} giros.")


@dataclass
class Resultado:
    giros: int = 0
    sinais: int = 0
    primeira: int = 0        # acertos já na primeira entrada
    greens: int = 0          # acertos contando os gales
    apostado: int = 0        # em unidades de entrada
    lucro: int = 0
    pior_queda: int = 0

    def pct(self, valor):
        return 100 * valor / self.sinais if self.sinais else 0.0


def testar(regra, blocos):
    """Cada bloco é uma sequência contínua de giros. Uma regra nunca cruza dois blocos."""
    r = Resultado()
    pico = 0
    for giros in blocos:
        r.giros += len(giros)
        n = regra.iguais or len(regra.condicao)
        i = n
        while i < len(giros):
            alvo = _sinal(regra, giros, i, n)
            if alvo is None:
                i += 1
                continue
            valor, apostado, lucro, ganhou, passo = 1, 0, 0, False, 0
            for passo in range(regra.gales + 1):
                if i + passo >= len(giros):
                    break
                apostado += valor
                if giros[i + passo] in alvo:
                    lucro += valor
                    ganhou = True
                    break
                lucro -= valor
                valor *= 2
            else:
                passo = regra.gales
            if not ganhou and i + regra.gales >= len(giros):
                break            # os giros acabaram no meio do gale: não conta
            r.sinais += 1
            r.primeira += ganhou and passo == 0
            r.greens += ganhou
            r.apostado += apostado
            r.lucro += lucro
            pico = max(pico, r.lucro)
            r.pior_queda = max(r.pior_queda, pico - r.lucro)
            i += passo + 1
    return r


def _sinal(regra, giros, i, n):
    if regra.iguais:
        for lado in FAMILIAS[regra.familia]:
            nums = LADOS[lado]
            if all(giros[j] in nums for j in range(i - n, i)):
                return LADOS[OPOSTO[lado]] if regra.alvo == "inverter" else nums
        return None
    for k, nums in enumerate(regra.condicao):
        if giros[i - n + k] not in nums:
            return None
    return LADOS[regra.alvo]


_simulados = None


def giros_simulados():
    global _simulados
    if _simulados is None:
        _simulados = random.Random(2026).choices(range(37), k=GIROS_SIMULADOS)
    return _simulados


def faixa95(acertos, n):
    """Faixa em que o acerto verdadeiro deve estar (Wilson, 95%), em %."""
    if not n:
        return 0.0, 100.0
    z = 1.96
    p = acertos / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return 100 * (c - h), 100 * (c + h)


def dividir(blocos):
    """Metade antiga e metade nova dos giros, para ver se o resultado se repete."""
    meio = sum(map(len, blocos)) // 2
    antiga, visto = [], 0
    for b in blocos:
        corte = min(max(meio - visto, 0), len(b))
        if corte:
            antiga.append(b[:corte])
        visto += len(b)
    return antiga, depois_de(blocos, meio)


def ler_blocos(texto):
    """Uma linha por bloco contínuo de giros."""
    blocos = []
    for linha in texto.splitlines():
        if linha.strip():
            b = [int(x) for x in linha.split()]
            if any(not 0 <= n <= 36 for n in b):
                raise ValueError("há número fora de 0 a 36 no arquivo de giros")
            blocos.append(b)
    return blocos


def juntar_painel(blocos, painel):
    """Junta giros vindos com o mais novo primeiro.

    Devolve (blocos, quantos novos, emendou, inicio, desloca). Se o painel preencheu buracos
    antigos, os giros guardados depois da posição "inicio" andaram até "desloca" posições.
    """
    novos = painel[::-1]
    antes = sum(map(len, blocos))
    # leitura atrasada: tudo já está guardado, mesmo que no meio de um bloco
    m = len(novos)
    if m >= 6 and any(b[p:p + m] == novos for b in blocos[-300:] for p in range(len(b) - m + 1)):
        return blocos, 0, True, antes, 0
    resto, fim = list(blocos), None
    # blocos guardados que estão inteiros dentro do painel: o painel os substitui
    while resto and len(resto[-1]) >= 3:
        b = resto[-1]
        limite = (len(novos) if fim is None else fim) - len(b)
        p = next((p for p in range(limite, 0, -1) if novos[p:p + len(b)] == b), None)
        if p is None:
            break
        if fim is None:
            ultimo_visto = p + len(b)
        fim = p
        resto.pop()
    base = sum(map(len, resto))
    k = 0
    if resto:
        ult = resto[-1]
        teto = min(len(ult), len(novos) if fim is None else fim)
        k = next((k for k in range(teto, 2, -1) if ult[-k:] == novos[:k]), 0)
    if k:
        saida = resto[:-1] + [resto[-1] + novos[k:]]
    else:
        saida = resto + [novos]
    total = sum(map(len, saida))
    desloca = 0 if fim is None else base - k + ultimo_visto - antes
    return saida, total - antes, bool(k) or fim is not None, base, desloca


def depois_de(blocos, posicao):
    """Só os giros guardados depois da posição dada."""
    saida, visto = [], 0
    for b in blocos:
        corte = min(max(posicao - visto, 0), len(b))
        if b[corte:]:
            saida.append(b[corte:])
        visto += len(b)
    return saida
