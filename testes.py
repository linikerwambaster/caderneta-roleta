"""Confere se o painel (motor.js) faz as mesmas contas do motor.py e se a coleta guarda certo."""
import json, random, subprocess, tempfile, unittest
from pathlib import Path
import coletar, motor

AQUI = Path(__file__).resolve().parent
LADOS = ["vermelho", "preto", "par", "ímpar", "baixo", "alto"]
RUINS = ["", "oi", "depois de 3 vermelhos", "depois de 17, entrar no par", "depois de 3 pretos, entrar no zero",
         "depois de 99 pretos, entrar no par", "depois de 2 pretos, entrar no par com 9 gales", "sempre",
         "depois do número 40, entrar no par", "depois de 2 pretos, entrar no par ou alto", "constructor"]
JS = """
import * as m from './site/motor.js';
let t='';for await(const c of process.stdin)t+=c;const e=JSON.parse(t);
console.log(JSON.stringify(e.regras.map(r=>{try{const g=m.lerRegra(r),x=m.testar(g,e.blocos),y=m.testar(g,m.depoisDe(e.blocos,e.pos));
return [g.descricao,...[x,y].flatMap(v=>[v.giros,v.sinais,v.primeira,v.greens,v.apostado,v.lucro,v.piorQueda])]}
catch(z){if(!(z instanceof m.RegraInvalida))throw z;return z.message}})));
"""


class Painel(unittest.TestCase):
    def test_js_igual_python(self):
        r = random.Random(9)
        blocos = [r.choices(range(37), k=k) for k in (900, 10, 10, 3, 200, 1)]
        regras = [f"depois de {n} {l}, entrar no {a} com {g} gales" for n in (1, 2, 4) for l in LADOS for a in LADOS for g in (0, 1, 3)]
        regras += [f"depois de {n} iguais de {f}, {a}" for n in (1, 2, 3) for f in ("cor", "par/ímpar", "alto/baixo") for a in ("inverter", "repetir com 2 gales")]
        regras += ["sempre no vermelho com 2 gales", "entrar no preto depois de três vermelhos", "depois do número 17, entrar no par",
                   "depois do zero, entrar no alto", "quando sair vermelho preto vermelho eu jogo no preto", *RUINS]
        esperado = []
        for t in regras:
            try:
                g = motor.ler_regra(t)
                linha = [g.descricao]
                for b in (blocos, motor.depois_de(blocos, 700)):
                    x = motor.testar(g, b)
                    linha += [x.giros, x.sinais, x.primeira, x.greens, x.apostado, x.lucro, x.pior_queda]
                esperado.append(linha)
            except motor.RegraInvalida as e:
                esperado.append(str(e))
        saida = subprocess.run(["node", "--input-type=module", "-e", JS], cwd=AQUI, capture_output=True, check=True, encoding="utf-8",
                               input=json.dumps({"regras": regras, "blocos": blocos, "pos": 700})).stdout
        self.assertEqual(json.loads(saida), esperado)

    def test_avisos_batem_com_o_teste(self):
        """Seguir a regra giro a giro precisa dar as mesmas entradas que o testador."""
        js = """import*as m from './site/motor.js';import a from 'node:assert';
        const g=[...m.girosSimulados().slice(0,1500)];
        for(const t of ['depois de 2 baixos, entrar no alto com 2 gales','depois de 2 iguais de cor, inverter','sempre no par com 1 gale']){
          const r=m.lerRegra(t),x=m.testar(r,[g]),h=m.acompanhar(r,g).historico;
          a.equal(h.length,x.sinais);a.equal(h.filter(e=>e.ganhou).length,x.greens);a.equal(h.filter(e=>e.ganhou&&!e.passo).length,x.primeira);
          for(const e of h.slice(0,150)){const v=m.acompanhar(r,g.slice(0,e.fim)).aberta;a.deepEqual(v,{entrada:e.entrada,passo:Math.min(e.passo,r.gales)})}
        }
        const v=m.lerRegra('depois de 2 vermelhos, entrar no preto com 1 gale');
        a.equal(m.acompanhar(v,[2,1]).aberta,null);a.deepEqual(m.acompanhar(v,[2,1,3]).aberta,{entrada:'preto',passo:0});
        a.deepEqual(m.acompanhar(v,[1,3,5]).aberta,{entrada:'preto',passo:1});a.equal(m.acompanhar(v,[1,3,2]).aberta,null);
        const c=m.lerRegra('depois de 3 iguais de cor, inverter'),k=m.lerRegra('depois de vermelho preto vermelho, entrar no preto');
        a.deepEqual(m.andamento(c,[1,2,4]),{feitos:2,total:3,lado:'preto'});a.deepEqual(m.andamento(c,[2,0]),{feitos:0,total:3,lado:null});
        a.equal(m.andamento(k,[4,1,2]).feitos,2);a.equal(m.andamento(k,[1,2,3,3]).feitos,1);a.equal(m.andamento(k,[2]).feitos,0);
        let bl=[];const z=g.slice(0,300);for(let i=10;i<=60;i++)bl=m.emendar(bl,z.slice(i-10,i).reverse()).blocos;a.deepEqual(bl,[z.slice(0,60)]);
        bl=m.emendar(bl,z.slice(53,63).reverse()).blocos;a.deepEqual(bl,[z.slice(0,63)]);a.equal(m.emendar(bl,z.slice(53,63).reverse()).novos,0);
        bl=m.emendar(bl,z.slice(90,100).reverse()).blocos;a.deepEqual(bl,[z.slice(0,63),z.slice(90,100)]);
        const mil=[...m.girosSimulados().slice(0,4000)],bs=[mil.slice(0,2500),mil.slice(2500,2503),mil.slice(2503)],pd=m.padroes(bs);a.equal(Object.keys(pd).length,31);
        for(const [d,x] of Object.entries(pd)){const q=(u,o,alvo)=>m.testar(m.lerRegra('depois de '+[...d].map(c=>c==='A'?u:o).join(' ')+', entrar no '+alvo),bs);
          const v=q('vermelho','preto','vermelho'),p=q('preto','vermelho','preto'),v2=q('vermelho','preto','preto'),p2=q('preto','vermelho','vermelho');
          a.deepEqual(x,{n:v.sinais+p.sinais,repete:v.primeira+p.primeira,muda:v2.primeira+p2.primeira},d)}
        a.deepEqual([...m.ate(bs,2502),...m.depoisDe(bs,2502)].flat(),mil);a.equal(m.desenho([1,2,1,2,2,0],6,1),null);a.equal(m.desenho([2,1,2,4,3],5,5),'BABBA');
        for(let i=3;i<400;i++){const b=g.slice(0,i);if(!m.acompanhar(c,b).aberta)a.ok(m.andamento(c,b).feitos<3)}"""
        p = subprocess.run(["node", "--input-type=module", "-e", js], cwd=AQUI, capture_output=True, encoding="utf-8")
        self.assertEqual(p.returncode, 0, p.stderr)

    def test_simulacao_justa(self):
        js = "import*as m from './site/motor.js';const g=m.girosSimulados(),c=Array(37).fill(0);for(const n of g)c[n]++;console.log(JSON.stringify(c))"
        c = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], cwd=AQUI, capture_output=True, check=True, text=True).stdout)
        e = 1_000_000 / 37
        self.assertLess(sum((x - e) ** 2 / e for x in c), 68)      # qui-quadrado, 36 graus, 0,1%

    def test_guardar(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d); a = random.Random(1).choices(range(37), k=40)
            self.assertEqual(coletar.guardar(a[:10][::-1], d), 10)
            self.assertEqual(coletar.guardar(a[:10][::-1], d), 0)
            self.assertEqual(coletar.guardar(a[5:15][::-1], d), 5)
            self.assertEqual(coletar.guardar(a[25:35][::-1], d), 10)
            self.assertEqual(motor.ler_blocos((d / "giros.txt").read_text()), [a[:15], a[25:35]])
            self.assertIn("atualizado", json.loads((d / "leitura.json").read_text()))

    def test_extrair(self):
        nums = [17, 35, 29, 25, 4, 35, 12, 10, 30, 22]
        p = ("<b>Pragmatic Play</b> VIP Auto Roulette " + "1 " * 10 + "9 spins in 24 h <b>PRAGMATIC PLAY</b><i>Auto Roulette</i>"
             + "".join(f"<s>{n}</s>" for n in nums) + "2,238 spins in 24 h")
        self.assertEqual(coletar.extrair(p), nums)
        for ruim in ("", p.replace(">17<", ">47<")):
            with self.assertRaises(ValueError):
                coletar.extrair(ruim)


if __name__ == "__main__":
    unittest.main()
