# Semana 0 (pré-temporada): depois de encerrar o semestre, as telas abrem sem erro, a barra mostra a semana 0 e avançar leva à semana 1.
from _lib import run, page, fresh, check
from varredura import FIND

async def main(p, base):
    pg = await page(p); await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(500)
    await pg.evaluate("()=>{const W=SD();for(let i=0;i<27;i++)CSSeason.advanceWeek(SS.st,W);MK.GM.setTeam(SS.st, W, 'fur', 'Gustavo', true);SS.hold=null;LIVE.gen=null;LIVE.peek=null}")
    check(await pg.evaluate("()=>SS.st.week") == 0, "depois da virada, semana 0")
    for w in (390, 1360):
        await pg.set_viewport_size({"width": w, "height": 900})
        for r in ["/inicio", "/calendario", "/torneios", "/ranking", "/gestao/fur", "/mercado", "/equipe/fur", "/noticias"]:
            await pg.evaluate(f"()=>navigate('{r}')"); await pg.wait_for_timeout(250)
            f = await pg.evaluate(FIND, w)
            check(not f["wide"] and not f["leak"], f"{w}px {r} sem vazamento {f}")
    await pg.evaluate("()=>navigate('/inicio')"); await pg.wait_for_timeout(200)
    txt = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("Semana 0" in txt or "semana 0" in txt, "início explica a semana 0")
    btn = await pg.evaluate("()=>{const b=document.querySelector('#sb-week'); return b && b.innerText}")
    check(btn, f"barra tem o botão de avançar ({btn})")
    check(not await pg.evaluate("()=>!!LIVE.gen"), "semana 0 não abre rodada ao vivo")
    await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy && !isSimBusy()", timeout=60000)
    check(await pg.evaluate("()=>SS.st.week") == 1, "avançar leva à semana 1")
    check(not pg.errors, f"sem erros {pg.errors[:3]}")
run(main)
