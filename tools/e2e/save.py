# Save: nenhum clique trava mais de 100 ms; o save no meio da semana volta no mesmo jogo; save antigo abre.
import os
from _lib import run, page, fresh, ready, check, ROOT
FIX = os.path.join(ROOT, "tests", "fixtures", "season-z1p5.txt")
async def main(p, base):
    pg = await page(p)
    await fresh(pg, base, "#temporada")
    await pg.evaluate("()=>document.querySelector('#t-start').click()"); await pg.wait_for_timeout(300)
    await pg.evaluate("()=>document.querySelector('#sb-sem').click()")
    await pg.wait_for_function("()=>!document.querySelector('#sb-prog') && document.querySelector('#sb-end')", timeout=120000)
    await pg.evaluate("()=>document.querySelector('#sb-end').click()"); await pg.wait_for_timeout(100)
    asked = await pg.evaluate("()=>({ask:!!document.querySelector('#sb-ask'), w:SS.st.week, busy:SS.busy})")
    check(asked["ask"] and asked["w"] == 27 and not asked["busy"], "o primeiro clique em 'Encerrar semestre' só pede confirmação")
    await pg.evaluate("()=>document.querySelector('#sb-cancel').click()"); await pg.wait_for_timeout(50)
    check(await pg.evaluate("()=>!!document.querySelector('#sb-end') && SS.st.week===27"), "cancelar volta ao botão sem encerrar")
    await pg.evaluate("()=>document.querySelector('#sb-end').click()"); await pg.wait_for_timeout(50)
    ms = await pg.evaluate("()=>{const t=performance.now(); document.querySelector('#sb-end-ok').click(); return performance.now()-t}")
    check(ms < 100, f"'Encerrar semestre' abaixo de 100 ms ({ms:.0f} ms)")
    await pg.wait_for_function("()=>!SS.busy && document.querySelector('#sb-game')", timeout=120000)
    worst = 0
    for i in range(5):
        ms = await pg.evaluate("()=>{const t=performance.now(); document.querySelector('#sb-game').click(); return performance.now()-t}")
        worst = max(worst, ms); await pg.wait_for_timeout(50)
        await pg.wait_for_function("()=>!SS.busy && !isSimBusy() && document.querySelector('#sb-game')", timeout=120000)   # semana 0 roda no worker
    check(worst < 100, f"cliques em 'Próximo jogo' abaixo de 100 ms (pior {worst:.0f} ms)")
    await pg.evaluate("()=>typeof flushSave==='function' ? flushSave() : (typeof saveSeason==='function' && saveSeason())")
    head = await pg.evaluate("()=>localStorage.getItem('cssim-season-v1').slice(0,5)")
    title = await pg.evaluate("()=>document.querySelector('#v-temporada h1, #view h1').textContent")
    await pg.reload(); await ready(pg); await pg.wait_for_timeout(300)
    head2 = await pg.evaluate("()=>localStorage.getItem('cssim-season-v1').slice(0,5)")
    check(head.startswith("Z1P") and head == head2, f"cursor do meio da semana preservado ({head} → {head2})")
    if not os.path.exists(FIX):   # primeira execução: grava o save no formato atual como fixture
        open(FIX, "w").write(await pg.evaluate("()=>localStorage.getItem('cssim-season-v1')"))
    old = open(FIX).read()
    await pg.evaluate("v=>localStorage.setItem('cssim-season-v1', v)", old); await pg.reload(); await ready(pg); await pg.wait_for_timeout(300)
    t = await pg.evaluate("()=>document.body.innerText")
    check("Temporada 2027" in t, "save da versão anterior abre")
    check(not pg.errors, f"sem erros no console {pg.errors[:3]}")
    await pg.browser_.close()
run(main)
