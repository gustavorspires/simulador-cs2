# Jogos já vistos não podem mudar: a tela joga parte da semana com "Próximo jogo", o worker termina a semana
# refazendo esses jogos a partir do começo dela, e os placares precisam sair iguais (veto com sorteio dentro da
# ordenação fazia a mesma série sair diferente conforme o navegador otimizava o código).
from _lib import run, page, fresh, check
async def main(p, base):
    pg = await page(p, 1280, 900)
    await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(300)
    for w in range(3):
        r = await pg.evaluate("""async()=>{ for (let i=0;i<5;i++) stepGame(); const seen = playedKeys(SS.st); await simulate("week");
          const got = new Set(playedKeys(SS.st)); return { seen: seen.length, lost: seen.filter(k=>!got.has(k)).length, mm: !!SIM.mismatch, worker: !!SIM.worker }; }""")
        check(r["lost"] == 0 and not r["mm"] and r["worker"], f"semana {w + 1}: jogos vistos iguais depois do worker ({r})")
    v = await pg.evaluate("""()=>{ const tm=[{a:83,b:81,c:72,d:78,e:81,f:76,g:88},{a:79,b:76,c:88,d:82,e:74,f:80,g:86}], pool=Object.keys(tm[0]), s=new Set();
      for (let i=0;i<5000;i++) s.add(CSEngine.autoVeto([{maps:tm[0]},{maps:tm[1]}],3,CSEngine.rngFrom(12345),pool).map(x=>x.map).join()); return s.size; }""")
    check(v == 1, f"o mesmo veto repetido 5000 vezes dá sempre o mesmo resultado ({v} resultados)")
run(main)
