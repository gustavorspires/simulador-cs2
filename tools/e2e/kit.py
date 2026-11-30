# Kit: dois temas com as cores da spec, nada estoura a 400 px, nenhuma letra abaixo de 13 px; tema lembrado.
import os
from _lib import run, page, check, ROOT
SHOTS = os.path.join(ROOT, ".superpowers", "shots"); os.makedirs(SHOTS, exist_ok=True)
OVER = """()=>[...document.querySelectorAll('body *')].filter(e=>!e.closest('.scroll')&&!e.closest('.drawer')&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow!=='hidden'&&getComputedStyle(e).textOverflow!=='ellipsis').map(e=>e.className||e.tagName).slice(0,5)"""
SMALL = """()=>[...document.querySelectorAll('body *')].filter(e=>e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<13).map(e=>e.className||e.tagName).slice(0,5)"""
async def main(p, base):
    for w in (1360, 400):
        pg = await page(p, width=w)
        for theme, bg in (("dark", "rgb(27, 33, 42)"), ("light", "rgb(255, 255, 255)")):
            await pg.goto(base + "tools/e2e/kit.html"); await pg.evaluate(f"()=>setTheme('{theme}')"); await pg.wait_for_timeout(200)
            got = await pg.evaluate("()=>getComputedStyle(document.body).backgroundColor")
            check(got == bg, f"{w}px {theme}: fundo {got}")
            over = await pg.evaluate(OVER); check(not over, f"{w}px {theme}: nada estoura fora de .scroll {over}")
            small = await pg.evaluate(SMALL); check(not small, f"{w}px {theme}: nenhum texto abaixo de 13 px {small}")
            await pg.screenshot(path=os.path.join(SHOTS, f"kit-{w}-{theme}.png"), full_page=True)
        await pg.reload(); await pg.wait_for_timeout(100)
        check(await pg.evaluate("()=>getTheme()") == "light" and await pg.evaluate("()=>localStorage.getItem('cssim-theme')") == "light", f"{w}px: tema lembrado após recarregar")
        check(not pg.errors, f"sem erros {pg.errors[:3]}")
        await pg.browser_.close()
run(main)
