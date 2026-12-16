# Cenário do zero: escolha no início, temporada nasce com 40 equipes fictícias e as orgs do começo, regras do começo,
# semanas simuladas no worker e telas principais abrindo sem erro.
from _lib import run, page, fresh, check, timed
async def main(p, base):
    pg = await page(p)
    await fresh(pg, base, "#/inicio")
    await pg.click("[data-cen='zero']"); await pg.wait_for_timeout(150)
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("40 equipes" in t and "MR15" in t, "início explica o cenário do zero e as regras do começo")
    check(await pg.evaluate("()=>document.querySelector('#t-year').value") == "2012", "ano padrão 2012")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='5';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(400)
    st = await pg.evaluate("()=>[SS.st.teams.length, SS.st.scene && SS.st.scene.mode, SS.st.year, SS.st.teams.some(id=>SD().teams[id].tag==='NIP')]")
    check(st == [40, "zero", 2012, True], f"temporada do zero criada {st}")
    for i in range(4):
        await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    ev = await pg.evaluate("()=>(SS.st.events.find(e=>e.tier==='t1'&&e.status==='done')||{}).id")
    check(ev is not None, "um tier 1 terminou")
    for path in [f"/torneios/{ev}", "/ranking", "/equipes", "/jogadores", "/calendario", "/regras", "/mercado"]:
        await timed(pg, path); await pg.wait_for_timeout(150)
    check(not pg.errors, f"telas abrem sem erro {pg.errors[:3]}")
    await pg.browser_.close()
run(main)
