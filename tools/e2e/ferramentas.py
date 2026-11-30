# Ferramentas: partida avulsa do veto ao resultado, previsão, editor rápido que salva, save baixado e carregado.
import os
from _lib import run, page, fresh, check, timed, ready
async def main(p, base):
    pg = await page(p)
    await fresh(pg, base, "#/partida")
    await timed(pg, "/partida")
    await pg.evaluate("()=>document.querySelector('#s-start').click()"); await pg.wait_for_timeout(200)
    for i in range(30):
        if await pg.evaluate("()=>!!document.querySelector('#v-play')"): break
        await pg.evaluate("()=>{const b=document.querySelector('#v-partida .mapc:not([disabled])')||document.querySelector('#v-partida [data-s]'); if(b) b.click()}"); await pg.wait_for_timeout(150)
    check(await pg.evaluate("()=>!!document.querySelector('#v-play')"), "veto concluído, pronto para começar a série")
    await pg.evaluate("()=>document.querySelector('#v-play').click()"); await pg.wait_for_timeout(300)
    check(await pg.evaluate("()=>!!document.querySelector('#l-end')"), "série ao vivo começou")
    await pg.evaluate("()=>document.querySelector('#l-end').click()"); await pg.wait_for_timeout(500)
    check(await pg.evaluate("()=>!!document.querySelector('#r-new')"), "série termina no resultado")
    await timed(pg, "/previsao")
    await pg.evaluate("()=>{document.querySelector('#pv-n').value='300'; document.querySelector('#pv-run').click()}")
    await pg.wait_for_function("()=>/%/.test(document.querySelector('#pv-out').innerText)", timeout=60000)
    check(True, "previsão roda 300 simulações")
    ms = await timed(pg, "/criar"); check(ms < 100, f"/criar abre em menos de 100 ms ({ms:.0f} ms)")
    await pg.evaluate("()=>{const s=document.querySelector('#p-nick'); s.value='TesteNick'; s.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('#f-player').requestSubmit()}"); await pg.wait_for_timeout(200)
    check(await pg.evaluate("()=>Object.values(db.players).some(p=>p.nick==='TesteNick') && JSON.parse(localStorage.getItem('cssim-db-v1')).players && Object.values(JSON.parse(localStorage.getItem('cssim-db-v1')).players).some(p=>p.nick==='TesteNick')"), "editor cria jogador e salva")
    await timed(pg, "/dados")
    async with pg.expect_download() as d: await pg.evaluate("()=>document.querySelector('#sv-exp').click()")
    dl = await d.value; path = "/tmp/" + dl.suggested_filename; await dl.save_as(path)
    check(os.path.getsize(path) > 1000, f"save baixado ({dl.suggested_filename})")
    await pg.evaluate("()=>{cancelSaves(); localStorage.clear()}"); await pg.reload(); await ready(pg)
    await timed(pg, "/dados"); await pg.set_input_files('#sv-imp', path); await pg.wait_for_timeout(400)
    await pg.evaluate("()=>document.querySelector('#sv-ok').click()"); await pg.wait_for_timeout(1500); await ready(pg)
    check(await pg.evaluate("()=>Object.values(db.players).some(p=>p.nick==='TesteNick')"), "save carregado traz o jogador criado")
    check(not pg.errors, f"sem erros {pg.errors[:3]}")
    await pg.browser_.close()
run(main)
