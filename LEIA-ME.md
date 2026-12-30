# Caderneta da Auto Roulette
Painel que junta giros reais, testa regras e avisa quando uma regra escolhida bate. Não prevê o próximo giro.

- `site/`: o painel (página, contas em `motor.js` e giros em `dados/`)
- `coletar.py` e `motor.py`: leem a página pública do Roulette Terminal e guardam os giros novos
- `.github/workflows/painel.yml`: roda a coleta e publica o painel
- `testes.py`: `python testes.py` (precisa de Node)

Para funcionar no GitHub: Settings, Pages, Source: **GitHub Actions**.
