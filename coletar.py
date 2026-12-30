"""Lê a página pública do Roulette Terminal e guarda os giros novos da Auto Roulette da Pragmatic.

Roda no GitHub a cada 10 minutos. A página mostra só os 10 últimos giros, então
uma leitura que não emenda com a anterior vira uma linha separada em giros.txt.
"""
import html
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import motor

URL = "https://rouletteterminal.com/"
DADOS = Path(__file__).resolve().parent / "site" / "dados"


def extrair(pagina):
    t = re.sub(r"<(script|style)\b.*?</\1>", " ", pagina, flags=re.S | re.I)
    t = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", t)).split())
    m = re.search(r"Pragmatic Play Auto Roulette ((?:\d{1,2} ){10})[\d,]+ spins in 24 h", t, re.I)
    if not m:
        raise ValueError("a página mudou e não achei mais a mesa")
    nums = [int(x) for x in m.group(1).split()]
    if any(n > 36 for n in nums):
        raise ValueError("a página trouxe número inválido")
    return nums


def guardar(nums, dados=DADOS, agora=None):
    """Devolve quantos giros novos entraram."""
    arq = dados / "giros.txt"
    blocos = motor.ler_blocos(arq.read_text(encoding="utf-8")) if arq.exists() else []
    blocos, novos, *_ = motor.juntar_painel(blocos, nums)
    if novos:
        arq.write_text("\n".join(" ".join(map(str, b)) for b in blocos) + "\n", encoding="utf-8", newline="\n")
        agora = agora or datetime.now(timezone.utc)
        (dados / "leitura.json").write_text(
            json.dumps({"atualizado": agora.isoformat(timespec="seconds")}) + "\n", encoding="utf-8", newline="\n")
    return novos


if __name__ == "__main__":
    req = urllib.request.Request(URL, headers={"User-Agent": "painel-roleta/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            nums = extrair(r.read().decode("utf-8", "replace"))
    except (OSError, ValueError) as erro:
        sys.exit(f"Não consegui ler: {erro}")
    print("Giros novos:", guardar(nums))
