# Calendário: grade de 26 semanas com uma linha por tipo, cada torneio uma vez, clique abre o torneio, semana atual marcada.
from _lib import run, page, fresh, check, timed
async def main(p, base):
    pg = await page(p)
    await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(300)
    for i in range(4):
        await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    ms = await timed(pg, "/calendario")
    check(ms < 100, f"calendário abre em menos de 100 ms ({ms:.0f} ms)")
    rows = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .cal-row:not(.cal-head) .cal-lab')].map(x=>x.innerText.trim())")
    check(rows == ["Tier 1", "Tier 2", "Tier 3", "Tier 4", "RMR", "Major"], f"6 linhas {rows}")
    c = await pg.evaluate("()=>{const ids=[...document.querySelectorAll('#v-page .cal-bar')].map(b=>b.dataset.ev); const want=SS.st.events.filter(e=>e.tier!=='qual').map(e=>e.id); return [ids.length, want.length, want.every(id=>ids.filter(x=>x===id).length===1)]}")
    check(c[0] == c[1] and c[2], f"cada torneio aparece uma vez ({c[0]} barras)")
    cur = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .cal-now')].map(x=>x.dataset.week)")
    check(len(cur) > 0 and all(w == "5" for w in cur), f"semana atual marcada {cur[:2]}")
    eid = await pg.evaluate("()=>{const b=document.querySelector('#v-page .cal-bar'); b.click(); return b.dataset.ev}"); await pg.wait_for_timeout(200)
    check(await pg.evaluate("()=>currentRoute().path") == f"/torneios/{eid}", "clicar na barra abre o torneio")
    await pg.set_viewport_size({"width": 400, "height": 900}); await timed(pg, "/calendario"); await pg.wait_for_timeout(100)
    s = await pg.evaluate("()=>[document.documentElement.scrollWidth<=innerWidth, document.querySelector('#v-page .scroll').scrollWidth>document.querySelector('#v-page .scroll').clientWidth]")
    check(s[0] and s[1], f"400 px: grade rola dentro de .scroll e a página não rola de lado {s}")
    check(not pg.errors, f"sem erros {pg.errors[:3]}")
    await pg.browser_.close()
run(main)
