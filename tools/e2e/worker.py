# Worker no navegador: não trava a tela, bloqueia os controles enquanto roda e termina o semestre, inclusive retomando no meio da semana.
# A igualdade de resultados é provada no Node (tools/simrun.test.js): no Chrome o motor já variava entre execuções no master.
from _lib import run, page, fresh, check
START = """()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"""
async def main(p, base):
    pg = await page(p)
    for cursor in (0, 3):
        await fresh(pg, base, "#temporada")
        await pg.evaluate(START); await pg.wait_for_timeout(300)
        for i in range(cursor): await pg.evaluate("()=>document.querySelector('#sb-game').click()")
        await pg.evaluate("""()=>{window.__gaps=[];let last=performance.now();const f=t=>{if(SS.busy){window.__gaps.push(t-last);last=t;requestAnimationFrame(f)}};requestAnimationFrame(t=>{last=t;requestAnimationFrame(f)})}""")
        await pg.evaluate("()=>document.querySelector('#sb-sem').click()"); await pg.wait_for_timeout(50)
        busy = await pg.evaluate("()=>[isSimBusy(), !!document.querySelector('#sb-game'), simulate('week')]")
        check(busy[0] and not busy[1], f"cursor {cursor}: durante o worker isSimBusy() e sem 'Próximo jogo'")
        await pg.wait_for_function("()=>!SS.busy", timeout=180000)
        gaps = await pg.evaluate("()=>window.__gaps"); gap = max(gaps[1:-1] or [0])
        check(gap < 100, f"cursor {cursor}: tela sem travar durante o worker (maior intervalo {gap:.0f} ms)")
        st = await pg.evaluate("()=>[SS.st.week, SS.st.events.filter(e=>e.status!=='done').length, !!LIVE.gen, SIM.broken]")
        check(st[0] == 27 and st[1] == 0 and not st[2] and not st[3], f"cursor {cursor}: semestre completo pelo worker {st}")
    check(not pg.errors, f"sem erros no console {pg.errors[:3]}")
    await pg.browser_.close()
run(main)
