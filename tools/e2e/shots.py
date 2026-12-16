# Capturas das telas principais em 1360 e 400 px, nos dois temas, em docs/shots/.
import os
from _lib import run, page, fresh, timed, ROOT
OUT = os.path.join(ROOT, "docs", "shots"); os.makedirs(OUT, exist_ok=True)
async def main(p, base):
    pg = await page(p); await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(300)
    for i in range(8): await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    for i in range(4): await pg.evaluate("()=>document.querySelector('#sb-game').click()")
    await pg.evaluate("()=>{for(const id of ['fur','vit','spr','navi','mouz','pain']) MK.GM.setTeam(SS.st, SD(), id, 'Gustavo', true)}")
    ids = await pg.evaluate("()=>{const f=(k,t)=>SS.st.events.find(e=>e.kind===k&&e.status==='done'&&(!t||e.tier===t)).id; return [f('de16','t1'), f('swiss16')]}")
    pages = [("inicio", "/inicio"), ("torneio-grupos", f"/torneios/{ids[0]}?aba=grupos"), ("torneio-suico", f"/torneios/{ids[1]}?aba=grupos"), ("torneio-playoffs", f"/torneios/{ids[0]}?aba=playoffs"),
             ("calendario", "/calendario"), ("gestao", "/gestao/fur?aba=contratar"), ("mercado", "/mercado"), ("jogadores", "/jogadores"),
             ("jogador", "/jogador/zywoo"), ("equipe", "/equipe/vit"), ("noticias", "/noticias"), ("regras", "/regras")]
    for w in (1360, 400):
        await pg.set_viewport_size({"width": w, "height": 900})
        for theme in ("dark", "light"):
            await pg.evaluate(f"()=>setTheme('{theme}')")
            for name, path in pages:
                await timed(pg, path); await pg.wait_for_timeout(250)
                await pg.screenshot(path=os.path.join(OUT, f"{name}-{w}-{theme}.png"), full_page=w == 1360 and name != "jogadores")
    print("capturas em", OUT)
    await pg.browser_.close()
run(main)
