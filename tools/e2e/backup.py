# Backup automático antes da virada: aparece em Dados e save e restaura o fim do semestre.
from _lib import run, page, fresh, ready, check
async def main(p, base):
    pg = await page(p)
    await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(300)
    await pg.evaluate("()=>document.querySelector('#sb-sem').click()")
    await pg.wait_for_function("()=>!SS.busy && document.querySelector('#sb-end')", timeout=180000)
    await pg.evaluate("()=>document.querySelector('#sb-end').click()"); await pg.wait_for_timeout(50)
    await pg.evaluate("()=>document.querySelector('#sb-end-ok').click()")
    await pg.wait_for_function("()=>!SS.busy && SS.st.sem===2", timeout=180000)
    # o backup grava em segundo plano (a virada não espera por ele)
    for _ in range(300):
        if await pg.evaluate("()=>listBackups().then(l=>l.length)"): break
        await pg.wait_for_timeout(200)
    n = await pg.evaluate("()=>listBackups().then(l=>l.length)")
    check(n == 1, f"um backup guardado antes da virada ({n})")
    await pg.evaluate("()=>{location.hash='#/dados'}"); await pg.wait_for_timeout(800)
    txt = await pg.evaluate("()=>document.querySelector('#bk-list').innerText")
    check("1º sem" in txt and "Antes de encerrar" in txt, "backup listado em Dados e save")
    await pg.evaluate("()=>document.querySelector('[data-bk-rs]').click()"); await pg.wait_for_timeout(100)
    await pg.evaluate("()=>document.querySelector('#bk-msg [data-bk-rs]').click()")
    await pg.wait_for_timeout(2500); await ready(pg); await pg.wait_for_timeout(500)
    st = await pg.evaluate("()=>({s:SS.st.sem,w:SS.st.week})")
    check(st["s"] == 1 and st["w"] == 27, f"restaurar volta para a janela do 1º semestre ({st})")
    check(not pg.errors, f"sem erros {pg.errors[:3]}")
    await pg.browser_.close()
run(main)
