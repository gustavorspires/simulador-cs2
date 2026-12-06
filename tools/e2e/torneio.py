# Botão "Torneio": joga de uma vez todos os jogos do próximo torneio que acontecem nesta semana. Também confere o tier 4
# (Ascend) na tela do torneio, com as tabelas dos grupos.
from _lib import run, page, fresh, check, timed
async def main(p, base):
    pg = await page(p, 1280, 900)
    await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(300)
    await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    check(await pg.evaluate("()=>!!document.querySelector('#sb-event')"), "botão Torneio na barra")
    r = await pg.evaluate("""()=>{ ensureWeek(); peekNext(); const ev = LIVE.peek && LIVE.peek.ev, w = SS.st.week;
      document.querySelector('#sb-event').click(); return { ev, w }; }""")
    await pg.wait_for_timeout(1500)
    r2 = await pg.evaluate("""(ev)=>{ const e = SS.st.events.find(x=>x.id===ev); const pend = LIVE.peek ? LIVE.peek.ev : null;
      return { played: e.series.filter(c=>c.wk===SS.st.week).length, nextIsSame: pend === ev, week: SS.st.week, name: e.name }; }""", r["ev"])
    check(r2["played"] > 1 and not r2["nextIsSame"] and r2["week"] == r["w"], f"o torneio inteiro da semana foi jogado de uma vez e a semana continua ({r2})")
    for i in range(2):
        await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    ev = await pg.evaluate("()=>SS.st.events.find(e=>e.tier==='t4' && e.status==='done').id")
    await timed(pg, f"/torneios/{ev}"); await pg.wait_for_timeout(300)
    txt = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    secs = await pg.evaluate(f"()=>CSFormats.layoutEvent(SS.st.events.find(e=>e.id==='{ev}'), SS.st).sections.map(s=>s.title)")
    check("Belgrado" in txt and "Grupos" in txt and any(s.startswith("Grupo A") for s in secs) and "Playoffs" in secs, f"página do Ascend mostra sede, grupos e playoffs ({secs[:3]})")
    check(not pg.errors, f"sem erros ({pg.errors[:2]})")
    m = await page(p, 390, 844)
    await fresh(m, base, "#/inicio")
    await m.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await m.wait_for_timeout(300)
    b = await m.evaluate("""()=>['#sb-game','#sb-event','#sb-week','#sb-sem'].map(s=>{const el=document.querySelector(s); if(!el) return null; const r=el.getBoundingClientRect(); return {s, l:r.left, r:r.right, w:r.width}})""")
    vis = [x for x in b if x and x["w"] > 0]
    check(all(x["l"] >= 0 and x["r"] <= 390 for x in vis) and len(vis) == 4 and await m.evaluate("()=>document.documentElement.scrollWidth<=390"), f"barra cabe no celular ({vis})")
    await m.screenshot(path="/tmp/bar390.png")
run(main)
