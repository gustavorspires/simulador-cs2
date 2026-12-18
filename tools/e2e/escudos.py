import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _lib import run, page, fresh, check, timed
async def main(p, base):
    pg = await page(p, 1280, 900)
    await fresh(pg, base, "#/equipes"); await pg.wait_for_timeout(800)
    st = await pg.evaluate("""()=>{const im=[...document.querySelectorAll('#v-page img')]; return {n: im.length, ok: im.filter(i=>i.complete&&i.naturalWidth>0).length, bad: im.filter(i=>!(i.complete&&i.naturalWidth>0)).map(i=>i.src).slice(0,5)}}""")
    check(st["n"] >= 80 and st["ok"] == st["n"], f"escudos carregados {st}")
    await pg.screenshot(path="/tmp/eq_a.png")
    await pg.evaluate("()=>document.querySelector('#theme-btn').click()"); await pg.wait_for_timeout(400)
    await pg.screenshot(path="/tmp/eq_b.png")
    # Escudo enviado para uma equipe não passa para a organização que fica com o elenco (o id da equipe é o mesmo).
    await pg.evaluate("()=>navigate('/inicio')"); await pg.wait_for_timeout(100)
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(500)
    r = await pg.evaluate("""()=>{const st=SS.st, db=st.db, t=db.teams['fur'], ctx={news:()=>{}}, img='data:image/png;base64,iVBORw0KGgo=';
      setCrest(t, img); const a=crestOf(t)===img; MK.goOrgless(st,db,t,ctx,'teste'); const b=crestOf(t);
      MK.takeOver(st,db,t,Object.fromEntries(st.teams.map(id=>[id,0.5])),ctx,'orgless'); const c=crestOf(t); setCrest(db.teams['fur'], null);
      return [a, b, t.tag, c];}""")
    check(r[0] and r[1] is None and r[3] != None and "data:" not in (r[3] or "") and r[2] in (r[3] or ""), f"escudo enviado fica com a sigla antiga: sem organização sem escudo, a nova com o dela {r}")
    check(not pg.errors, f"sem erros {pg.errors[:2]}")
    if not os.path.exists(os.path.join(os.path.dirname(__file__), "../../dist/simulador.html")): return
    s1 = await page(p, 1280, 900)
    await s1.goto("file://" + os.path.abspath(os.path.join(os.path.dirname(__file__), "../../dist/simulador.html")) + "#/equipes"); await s1.wait_for_timeout(1500)
    st = await s1.evaluate("""()=>{const im=[...document.querySelectorAll('img')]; return {n: im.length, ok: im.filter(i=>i.complete&&i.naturalWidth>0).length}}""")
    check(st["n"] >= 80 and st["ok"] == st["n"], f"arquivo único com escudos {st}")
run(main)
