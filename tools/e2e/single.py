# Arquivo único (dist/simulador.html) aberto do disco: começa temporada, simula uma semana sem worker, abre as telas principais.
import os, subprocess
from _lib import run, page, check, ROOT
async def main(p, base):
    subprocess.run(["node", os.path.join(ROOT, "tools", "build-single.js")], check=True, capture_output=True)
    pg = await page(p); url = "file://" + os.path.join(ROOT, "dist", "simulador.html")
    await pg.goto(url + "#/inicio"); await pg.wait_for_function("()=>window.__cs!==undefined", timeout=15000)
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(300)
    await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    check(await pg.evaluate("()=>SS.st.week") == 2, "simula uma semana sem worker")
    for r in ("/torneios", "/calendario", "/gestao", "/mercado", "/jogadores"):
        await pg.evaluate(f"()=>navigate('{r}')"); await pg.wait_for_timeout(100)
    check(not pg.errors, f"sem erros {pg.errors[:3]}")
    await pg.browser_.close()
run(main)
