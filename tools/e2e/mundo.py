# Mercado e Mundo: rotas rápidas, jogadores paginados com busca, feed do mercado legível, páginas de equipe e jogador com e sem temporada.
from _lib import run, page, fresh, check, timed
ROUTES = ["/mercado", "/equipes", "/jogadores", "/ranking", "/estatisticas", "/premios", "/historico", "/noticias"]
async def main(p, base):
    pg = await page(p)
    await fresh(pg, base, "#/inicio")
    # sem temporada
    for r in ("/equipes", "/jogadores"):
        ms = await timed(pg, r); check(ms < 100, f"sem temporada {r} em menos de 100 ms ({ms:.0f} ms)")
    await timed(pg, "/equipe/fur")
    check("KSCERATO" in await pg.evaluate("()=>document.querySelector('#view').innerText"), "sem temporada: página da equipe mostra o elenco")
    await timed(pg, "/jogador/kscerato")
    check("KSCERATO" in await pg.evaluate("()=>document.querySelector('#view').innerText"), "sem temporada: página do jogador abre")
    await pg.evaluate("()=>navigate('/inicio')"); await pg.wait_for_timeout(100)
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(300)
    await pg.evaluate("()=>document.querySelector('#sb-sem').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=180000)
    await pg.evaluate("()=>document.querySelector('#sb-end').click()"); await pg.wait_for_timeout(50); await pg.evaluate("()=>document.querySelector('#sb-end-ok').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=180000)
    for r in ROUTES:
        ms = await timed(pg, r); txt = await pg.evaluate("()=>document.querySelector('#v-page').innerText.length")
        check(ms < 100 and txt > 50 and not pg.errors, f"{r} abre em menos de 100 ms ({ms:.0f} ms)")
    await timed(pg, "/jogadores")
    n = await pg.evaluate("()=>document.querySelectorAll('#v-page .pl-table tbody tr').length")
    check(0 < n <= 50, f"/jogadores com no máximo 50 linhas ({n})")
    await pg.evaluate("()=>{const i=document.querySelector('#pl-q'); i.value='nilo'; i.dispatchEvent(new Event('input',{bubbles:true}))}"); await pg.wait_for_timeout(350)
    check("nilo" in await pg.evaluate("()=>document.querySelector('#v-page .pl-table').innerText"), "busca 'nilo' acha o jogador")
    await timed(pg, "/mercado")
    fs = await pg.evaluate("()=>{const r=document.querySelector('#v-page .mk-row'); return r?parseFloat(getComputedStyle(r).fontSize):0}")
    check(fs >= 15, f"feed do mercado com letra de pelo menos 15 px ({fs})")
    await timed(pg, "/mercado?tipo=deals")
    k = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .mk-row .chip')].map(c=>c.innerText)")
    check(len(k) > 0 and all(x in ("Contratação", "Livre") for x in k), f"filtro de tipo funciona ({set(k)})")
    await timed(pg, "/equipe/fur")
    check(await pg.evaluate("()=>!!document.querySelector('#view #tm-crest')"), "com temporada: página da equipe permite enviar escudo")
    await timed(pg, "/jogador/kscerato")
    check("KSCERATO" in await pg.evaluate("()=>document.querySelector('#view').innerText"), "com temporada: página do jogador abre")
    check(not pg.errors, f"sem erros {pg.errors[:3]}")
    await pg.browser_.close()
run(main)
