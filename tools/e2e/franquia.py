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
    watched = None
    while clicks < 80:
        # Último jogo visível da semana: assiste ao vivo (depois dele, só o Ascend em segundo plano).
        # Semana 1 só tem a 1ª rodada das ligas: cada liga joga metade das equipes em séries.
        if await pg.evaluate("""()=>{const L=SS.st.events.filter(e=>e.kind==='liga'&&e.tier==='liga'), tot=L.reduce((a,e)=>a+Math.floor(e.teams.length/2),0),
            done=L.reduce((a,e)=>a+e.series.filter(c=>c.wk===1).length,0); return done===tot-1 && !!document.querySelector('#v-page [data-watch]')}"""):
            watched = await pg.evaluate("""()=>{const pk={ev:LIVE.peek.ev,a:LIVE.peek.a,b:LIVE.peek.b,name:LIVE.peek.name}; document.querySelector('#v-page [data-watch]').click();
              const e=SS.st.events.find(x=>x.id===LIVE.last.ev), c=e.series[LIVE.last.idx]; return [pk, e.id, c.a, c.b, M.back.stage, SS.st.week!==1 || SS.hold!=null]}""")
            clicks += 1
            break
        r = await pg.evaluate("""()=>{const v=()=>document.querySelector('#v-page').innerHTML, a=v(), w=SS.st.week, tip=(document.querySelector('#sb-event')||{}).title||'';
          document.querySelector('#sb-game').click(); return [a!==v(), SS.st.week!==w || SS.hold!=null, tip, LIVE.peek ? LIVE.peek.tier : null]}""")
        clicks += 1; tips.append(r[2])
        if not r[0] and not r[1]: same += 1
        if r[3] == "asc": same += 100
        if r[1]: break
    check(watched and watched[1] == watched[0]["ev"] and watched[2:4] == [watched[0]["a"], watched[0]["b"]] and watched[4].startswith(watched[0]["name"]) and "Ascend" not in watched[4],
          f"Assistir ao vivo no último jogo visível abre esse jogo {watched and watched[4]}")
    check(watched[5], f"depois dele a semana fecha com o Ascend em segundo plano {watched}")
    await pg.wait_for_timeout(200)
    check(clicks < 80 and same == 0, f"Próximo jogo: cada clique muda a tela ou fecha a semana ({clicks} cliques, {same} sem mudança)")
    check(not any("Ascend" in x for x in tips), "dica do botão Torneio não cita o Ascend")
    asc = await pg.evaluate("()=>SS.st.events.filter(e=>e.tier==='asc').reduce((a,e)=>a+e.series.length,0)")
    check(asc > 0, f"o Ascend jogou a semana em segundo plano ({asc} séries)")
    # Semana 2 com o Ascend antes das ligas na fila de jogos: o 1º clique joga o Ascend em silêncio e um jogo da liga.
    # Recarregar no meio da semana volta ao mesmo próximo jogo.
    await pg.evaluate("()=>{if(M.live&&M.live.timer)clearTimeout(M.live.timer); M.live=null; const q=SS.st.events.filter(e=>e.tier==='asc'); SS.st.events=[...q, ...SS.st.events.filter(e=>e.tier!=='asc')]; SS.hold=null; navigate('/inicio')}")
    await pg.wait_for_timeout(150)
    pre = await pg.evaluate("()=>[SS.st.week, LIVE.peek && LIVE.peek.tier]")
    check(pre[1] == "asc", f"semana 2 começa por um jogo do Ascend {pre}")
    k = await pg.evaluate("""()=>{const n0=SS.st.events.filter(e=>e.tier==='asc').reduce((a,e)=>a+e.series.length,0); document.querySelector('#sb-game').click();
      const n1=SS.st.events.filter(e=>e.tier==='asc').reduce((a,e)=>a+e.series.length,0); flushSave();
      return [n1-n0, LIVE.cursor, LIVE.peek && [LIVE.peek.ev, LIVE.peek.a, LIVE.peek.b, LIVE.peek.tier], LIVE.last && SS.st.events.find(e=>e.id===LIVE.last.ev).tier]}""")
    check(k[0] > 0 and k[2] and k[2][3] == "liga" and k[3] == "liga", f"um clique joga o Ascend em silêncio e para na liga {k}")
    await pg.reload(); await pg.wait_for_function("()=>window.__cs !== undefined", timeout=15000); await pg.wait_for_timeout(300)
    k2 = await pg.evaluate("()=>[LIVE.cursor, LIVE.peek && [LIVE.peek.ev, LIVE.peek.a, LIVE.peek.b, LIVE.peek.tier]]")
    check(k2 == [k[1], k[2]], f"recarregar no meio da semana volta ao mesmo jogo {k2}")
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
    tm = await pg.evaluate("()=>Object.keys(SS.st.titles).find(id=>SS.st.titles[id].some(t=>t.tier==='asc'))")
    check(tm, f"uma equipe ganhou um Ascend ({tm})")
    await timed(pg, f"/equipe/{tm}"); await pg.wait_for_timeout(100)
    await pg.click("[data-tmtab='historia']"); await pg.wait_for_timeout(150)
    t = await pg.evaluate("()=>document.querySelector('#v-temporada').innerText")
    name = await pg.evaluate("id=>SD().teams[id].name", tm)
    check(name in t and "Ascend" not in t, f"página da equipe (história): sem título do Ascend {[l for l in t.splitlines() if 'Ascend' in l][:3]}")
    await timed(pg, "/recordes"); await pg.wait_for_timeout(100)
    check(not pg.errors, f"telas abrem sem erro {pg.errors[:3]}")
    await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='5';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(400)
    check(await pg.evaluate("()=>!document.querySelector('#app-nav a[href=\"#/ligas\"]')"), "cenário atual: menu sem Ligas")
    await pg.browser_.close()
run(main)
