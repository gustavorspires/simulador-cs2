# Cenário franquia: tela das ligas com 8 tabelas, coeficiente e filas do Ascend. O Ascend roda em segundo plano:
# não aparece na tela inicial, só na aba de torneios.
from _lib import run, page, fresh, check, timed
async def main(p, base):
    pg = await page(p)
    await fresh(pg, base, "#/ligas")
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("Franquia" in t and "Ir para o início" in t, "sem temporada: a tela das ligas explica o cenário")
    await fresh(pg, base, "#/inicio")
    await pg.click("[data-cen='franquia']"); await pg.wait_for_timeout(150)
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='5';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(400)
    check(await pg.evaluate("()=>!!SS.st.fr"), "temporada da franquia criada")
    if await pg.evaluate("()=>SS.st.week===0"):
        await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    await pg.evaluate("()=>{SS.hold=null; navigate('/inicio')}"); await pg.wait_for_timeout(100)
    # Próximo jogo: cada clique muda a tela inicial ou fecha a semana; nunca para num jogo do Ascend.
    w0 = await pg.evaluate("()=>SS.st.week"); same, tips, clicks = 0, [], 0
    while clicks < 80:
        r = await pg.evaluate("""()=>{const v=()=>document.querySelector('#v-page').innerHTML, a=v(), w=SS.st.week, tip=(document.querySelector('#sb-event')||{}).title||'';
          document.querySelector('#sb-game').click(); return [a!==v(), SS.st.week!==w || SS.hold!=null, tip, LIVE.peek ? LIVE.peek.tier : null]}""")
        clicks += 1; tips.append(r[2])
        if not r[0] and not r[1]: same += 1
        if r[3] == "asc": same += 100
        if r[1]: break
    check(clicks < 80 and same == 0, f"Próximo jogo: cada clique muda a tela ou fecha a semana ({clicks} cliques, {same} sem mudança)")
    check(not any("Ascend" in x for x in tips), "dica do botão Torneio não cita o Ascend")
    asc = await pg.evaluate("()=>SS.st.events.filter(e=>e.tier==='asc').reduce((a,e)=>a+e.series.length,0)")
    check(asc > 0, f"o Ascend jogou a semana em segundo plano ({asc} séries)")
    await pg.evaluate("()=>{SS.hold=null; navigate('/inicio')}"); await pg.wait_for_timeout(100)
    for i in range(2):
        await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    check(await pg.evaluate("()=>!!document.querySelector('#app-nav a[href=\"#/ligas\"]')"), "menu Mundo tem Ligas")
    await pg.evaluate("()=>{SS.hold=null; navigate('/inicio')}"); await pg.wait_for_timeout(200)
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("Liga" in t, "tela inicial mostra os jogos das ligas")
    check("Ascend" not in t, "tela inicial não cita o Ascend")
    await pg.evaluate("()=>{SS.hold=2; navigate('/inicio')}"); await pg.wait_for_timeout(200)
    check("Ascend" not in await pg.evaluate("()=>document.querySelector('#v-page').innerText"), "semana já jogada também sem o Ascend")
    await pg.evaluate("()=>{SS.hold=null}")
    await timed(pg, "/ligas"); await pg.wait_for_timeout(150)
    n = await pg.evaluate("()=>document.querySelectorAll('#v-page .lg-liga table').length")
    check(n == 8, f"8 tabelas de liga ({n})")
    rows = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .lg-liga')].map(s=>s.querySelectorAll('tbody tr').length)")
    check(sum(rows) == 62, f"62 equipes nas ligas {rows}")
    head = await pg.evaluate("()=>document.querySelector('#v-page .lg-liga thead').innerText")
    check(all(x in head for x in ["J", "V", "D", "Pts", "Saldo", "Turno"]), f"colunas da tabela {head!r}")
    j = await pg.evaluate("()=>+document.querySelector('#v-page .lg-liga tbody tr td.j').innerText")
    check(j == 3, f"três rodadas jogadas ({j})")
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("Coeficiente" in t and "Vagas no Major" in t, "seção do coeficiente com as vagas do Major")
    sl = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .lg-coef tbody tr td.vg')].map(x=>+x.innerText)")
    check(sl == [6, 4, 3, 3, 2, 2, 2, 2], f"vagas do Major pela ordem do coeficiente {sl}")
    asc = await pg.evaluate("()=>document.querySelectorAll('#v-page .lg-asc').length")
    check(asc == 6, f"6 filas do Ascend ({asc})")
    await timed(pg, "/torneios"); await pg.wait_for_timeout(150)
    na = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .ev-row b')].filter(b=>b.innerText.startsWith('Ascend')).length")
    check(na == 6, f"aba de torneios lista os 6 Ascends ({na})")
    for path in ["/calendario", "/noticias", "/ligas"]:
        await timed(pg, path); await pg.wait_for_timeout(100)
    s0 = await pg.evaluate("()=>SS.st.year*2+SS.st.sem")
    for i in range(3):
        if await pg.evaluate("()=>SS.st.year*2+SS.st.sem") > s0: break
        await pg.evaluate("()=>simulate('semester')"); await pg.wait_for_function("()=>!SIM.busy", timeout=180000)
    await timed(pg, "/historico"); await pg.wait_for_timeout(150)
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("Campeões" in t and "Liga Europeia" in t, "Histórico lista os campeões do semestre")
    check("Ascend" not in t, "Histórico sem campeão do Ascend")
    check(not pg.errors, f"telas abrem sem erro {pg.errors[:3]}")
    await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='5';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(400)
    check(await pg.evaluate("()=>!document.querySelector('#app-nav a[href=\"#/ligas\"]')"), "cenário atual: menu sem Ligas")
    await pg.browser_.close()
run(main)
