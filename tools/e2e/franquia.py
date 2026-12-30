# Cenário franquia (pirâmide): tela das ligas com 7 tabelas, coeficiente, o VPC de cada liga (a segunda divisão, antigo
# Ascend) e a fila de orgs em espera. O VPC
# roda em segundo plano: não aparece na tela inicial, só na aba de torneios e na tela das ligas.
import os, re
from _lib import run, page, fresh, check, timed
COEF = """()=>{const t=document.querySelector('#v-page table.coef'); if(!t) return null; const rows=[...t.querySelectorAll('tbody tr')], tb=CSLeague.coefTable(SS.st);
  return {n:rows.length, order:rows.map(r=>r.dataset.lg).join(), want:tb.map(x=>x.lg).join(), head:[...t.querySelectorAll('thead th')].map(h=>h.textContent),
    vg:rows.reduce((a,r)=>a+(+r.querySelector('td.vg').textContent),0), slots:Object.values(CSLeague.majorSlots(SS.st)).reduce((a,b)=>a+b,0),
    sems:rows.map(r=>[...r.querySelectorAll('td.sem')].map(c=>c.textContent)), mine:[...t.querySelectorAll('tbody tr.mine')].map(r=>r.dataset.lg)}}"""
async def coef(pg):
    await timed(pg, "/ranking"); await pg.wait_for_timeout(100)
    await pg.click("#t-rkmode [data-v='coef']"); await pg.wait_for_timeout(150)
    return await pg.evaluate(COEF)
# Nenhuma tela do cenário franquia fala em Ascend ou MSI (task 18: VPC e Valve Premier Cup).
OLD = re.compile(r"Ascend|\bMSI\b|Liga Europeia|Liga Brasileira")
async def no_old(pg, where):
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    m = OLD.search(t)
    check(not m, f"{where}: sem Ascend nem MSI ({m and t[max(0, m.start() - 60):m.end() + 60]!r})")
async def main(p, base):
    pg = await page(p)
    await fresh(pg, base, "#/ligas")
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("Franquia" in t and "Ir para o início" in t, "sem temporada: a tela das ligas explica o cenário")
    await fresh(pg, base, "#/inicio")
    await pg.click("[data-cen='franquia']"); await pg.wait_for_timeout(150)
    check(await pg.evaluate("()=>!document.querySelector('[data-lbo]') && !/MD3/.test(document.querySelector('#v-page').innerText)"), "boas-vindas da franquia sem opção MD3/MD1 (a liga é MD1)")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='5';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(400)
    check(await pg.evaluate("()=>!!SS.st.fr"), "temporada da franquia criada")
    # Task 23: a franquia começa na semana 0; equipe sem elenco na base aparece vazia até a semana 0 passar.
    emp = await pg.evaluate("()=>SS.st.week===0 ? SS.st.teams.find(id=>SD().teams[id].slot && !SD().teams[id].players.length) : null")
    check(emp, f"semana 0 com uma franquia vazia ({emp})")
    if emp:
        await timed(pg, f"/equipe/{emp}"); await pg.wait_for_timeout(100)
        await pg.click("[data-tmtab='elenco']"); await pg.wait_for_timeout(150)
        t = await pg.evaluate("()=>document.querySelector('#v-temporada').innerText")
        check("Sem elenco" in t and "0 jogadores" in t, f"equipe vazia na semana 0 aparece sem elenco ({emp})")
        await pg.evaluate("()=>{SS.teamTab='visao'}")
    if await pg.evaluate("()=>SS.st.week===0"):
        await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    await pg.evaluate("()=>{SS.hold=null; navigate('/inicio')}"); await pg.wait_for_timeout(100)
    # Próximo jogo: cada clique muda a tela inicial ou fecha a semana; nunca para num jogo do Ascend.
    w0 = await pg.evaluate("()=>SS.st.week"); same, tips, clicks = 0, [], 0
    watched = None
    while clicks < 80:
        # Último jogo visível da semana: assiste ao vivo (depois dele, só o Ascend em segundo plano).
        # Semana 1 só tem rodadas das ligas (1 ou 2 por liga): cada rodada joga metade das equipes em séries.
        if await pg.evaluate("""()=>{const L=SS.st.events.filter(e=>e.kind==='liga'&&e.tier==='liga'), tot=L.reduce((a,e)=>a+Math.floor(e.teams.length/2)*e.phases.filter(p=>p.week===1).length,0),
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
    check(watched and watched[1] == watched[0]["ev"] and watched[2:4] == [watched[0]["a"], watched[0]["b"]] and watched[4].startswith(watched[0]["name"]) and "VPC" not in watched[4],
          f"Assistir ao vivo no último jogo visível abre esse jogo {watched and watched[4]}")
    check(watched[5], f"depois dele a semana fecha com o Ascend em segundo plano {watched}")
    await pg.wait_for_timeout(200)
    check(clicks < 80 and same == 0, f"Próximo jogo: cada clique muda a tela ou fecha a semana ({clicks} cliques, {same} sem mudança)")
    check(not any("VPC" in x or "Ascend" in x for x in tips), "dica do botão Torneio não cita o VPC")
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
    # Task 23: o jogador designado aparece no elenco da equipe.
    dpt = await pg.evaluate("()=>SS.st.teams.find(id=>SD().teams[id].players.some(p=>SD().players[p].ct&&SD().players[p].ct.dp))")
    check(dpt, f"alguma franquia tem designado ({dpt})")
    await timed(pg, f"/equipe/{dpt}"); await pg.wait_for_timeout(100)
    await pg.click("[data-tmtab='elenco']"); await pg.wait_for_timeout(150)
    check("Designado" in await pg.evaluate("()=>document.querySelector('#v-temporada').innerText"), f"elenco mostra o Designado ({dpt})")
    # Espaço no teto (com o teto embaixo) e salário máximo sem ser designado, na página da equipe e na gestão.
    await pg.click("[data-tmtab='mercado']"); await pg.wait_for_timeout(150)
    t = await pg.evaluate("()=>document.querySelector('#v-temporada').innerText")
    check(("espaço no teto" in t or "acima do teto" in t) and "teto de" in t and "salário máximo sem ser designado" in t, f"página da equipe mostra espaço no teto, teto e salário máximo ({dpt})")
    g = await pg.evaluate("""(id)=>{const t=SD().teams[id], k=K.cap(SS.st, SD(), t), cap=CSLeague.capOf(SS.st, t.lg, t);
      return [k.length, k[0][1].includes('teto de'), cap - CSLeague.capLoad(SS.st, SD(), t), k[1][0] === fmt$(CSLeague.maxSal(SS.st, t)), CSLeague.maxSal(SS.st, t) === Math.round(0.3 * cap)]}""", dpt)
    check(g[0] == 2 and g[1] and g[3] and g[4], f"gestão: espaço no teto com o teto embaixo e máximo de 30% do teto {g}")
    await pg.evaluate("()=>{SS.teamTab='visao'}")
    await pg.evaluate("()=>{SS.hold=null; navigate('/inicio')}"); await pg.wait_for_timeout(200)
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("Liga" in t, "tela inicial mostra os jogos das ligas")
    check("VPC" not in t and "Ascend" not in t, "tela inicial não cita o VPC")
    await no_old(pg, "#/inicio")
    if os.environ.get("NOMES_SHOT"): await pg.screenshot(path=os.path.join(os.environ["NOMES_SHOT"], "nomes-inicio.png"), full_page=True)
    await pg.evaluate("()=>{SS.hold=2; navigate('/inicio')}"); await pg.wait_for_timeout(200)
    check("VPC" not in await pg.evaluate("()=>document.querySelector('#v-page').innerText"), "semana já jogada também sem o VPC")
    await pg.evaluate("()=>{SS.hold=null}")
    # Tela inicial: a tabela da liga dos jogos ao lado deles, na ordem de ligaTable, com seletor das 7 ligas.
    await pg.evaluate("()=>{SS.hold=null; navigate('/inicio')}"); await pg.wait_for_timeout(200)
    h = await pg.evaluate("""()=>{const b=document.querySelector('#v-page .home-lg'); if(!b) return null;
      const lg=b.dataset.lg, e=SS.st.events.find(x=>x.kind==='liga'&&x.tier==='liga'&&x.lg===lg), shown=[...document.querySelectorAll('#v-page .home-main .wk-h a')].map(a=>a.textContent);
      return {lg, ids:[...b.querySelectorAll('tbody tr')].map(r=>r.dataset.id), want:CSSeason.ligaTable(e,'total'), head:b.querySelector('thead').innerText, shown, name:CSLeague.LEAGUES[lg].name,
        opts:[...b.querySelectorAll('#home-lg option')].map(o=>o.textContent)}}""")
    check(h and h["ids"] == h["want"], f"tela inicial: tabela da liga na ordem de ligaTable {h and h['lg']}")
    check(h and any(x.startswith(h["name"]) for x in h["shown"]), f"a tabela é da liga de um dos jogos mostrados {h and h['name']}")
    # Franquia é MD1 (vale a vitória): V, D e Rounds no lugar de Pts e do saldo de mapas, com a legenda.
    check(h and all(x in h["head"] for x in ["#", "Equipe", "J", "V", "D", "Rounds"]) and not any(x in h["head"] for x in ["Turno", "Pts", "Saldo"]), f"tabela compacta em MD1 {h and h['head']!r}")
    check(await pg.evaluate("()=>(document.querySelector('#v-page .home-lg .lg-pts')||{}).innerText==='MD1: vale a vitória.'"), "tabela compacta com a legenda do MD1")
    check(h and len(h["opts"]) == 7 and h["opts"] == ["EPL", "VLCS", "SPL", "NMCS", "CBCS", "CSPL", "PPL"], f"seletor com as siglas das 7 ligas e sem o VPC {h and h['opts']}")
    ttl = await pg.evaluate("()=>[...document.querySelectorAll('#home-lg option')].map(o=>o.title)")
    check(ttl[0] == "European Premier League" and all(ttl), f"seletor: nome completo no title {ttl}")
    other = await pg.evaluate("""l=>{const s=document.querySelector('#home-lg'), o=[...s.options].map(x=>x.value).find(v=>v!==l); s.value=o; s.dispatchEvent(new Event('change',{bubbles:true})); return o}""", h["lg"])
    await pg.wait_for_timeout(150)
    h2 = await pg.evaluate("""()=>{const b=document.querySelector('#v-page .home-lg'), e=SS.st.events.find(x=>x.kind==='liga'&&x.tier==='liga'&&x.lg===b.dataset.lg);
      return [b.dataset.lg, [...b.querySelectorAll('tbody tr')].map(r=>r.dataset.id).join()===CSSeason.ligaTable(e,'total').join()]}""")
    check(h2 == [other, True], f"o seletor troca a liga {h2} {other}")
    # Gestor: a tabela é a da liga da equipe gerida.
    g = await pg.evaluate("""()=>{const e=SS.st.events.find(x=>x.kind==='liga'&&x.tier==='liga'&&x.lg==='sa'), id=e.teams[0]; SS.st.gm=SS.st.gm||{}; const old=SS.st.gm.teams; SS.st.gm.teams={[id]:{who:'Teste'}};
      HLG.lg=null; navigate('/inicio'); const lg=document.querySelector('#v-page .home-lg').dataset.lg; SS.st.gm.teams=old; HLG.lg=null; return lg}""")
    check(g == "sa", f"modo gestor: tabela da liga da equipe gerida ({g})")
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("VPC" not in t, "tela inicial com a tabela não cita o VPC")
    # Página do evento de liga em Torneios: classificação com 10 linhas e as rodadas.
    ev = await pg.evaluate("()=>SS.st.events.find(x=>x.kind==='liga'&&x.tier==='liga'&&x.lg==='eu').id")
    await timed(pg, f"/torneios/{ev}?aba=grupos"); await pg.wait_for_timeout(150)
    tb = await pg.evaluate("""id=>{const e=SS.st.events.find(x=>x.id===id), s=document.querySelector('#v-page .fmt-liga'); if(!s) return null;
      return {ids:[...s.querySelectorAll('tbody tr')].map(r=>r.dataset.id), want:CSSeason.ligaTable(e,'total'), head:s.querySelector('thead').innerText,
        po:s.querySelectorAll('tbody tr.lg-po').length, rounds:[...document.querySelectorAll('#v-page .fmt-list h3')].map(x=>x.textContent), tab:document.querySelector('#v-page [data-evtab][aria-selected=true]').textContent}}""", ev)
    check(tb and len(tb["ids"]) == 10 and tb["ids"] == tb["want"], f"evento de liga: tabela com 10 linhas na ordem de ligaTable {tb and len(tb['ids'])}")
    check(tb and all(x in tb["head"] for x in ["#", "Equipe", "J", "V", "D", "Rounds", "Turno"]) and "Pts" not in tb["head"], f"colunas da tabela do evento {tb and tb['head']!r}")
    check(tb and tb["po"] == 4, f"4 linhas destacadas para os playoffs {tb and tb['po']}")
    check(tb and len(tb["rounds"]) == 36 and tb["rounds"][0] == "Rodada 1", f"rodadas abaixo da tabela {tb and tb['rounds'][:3]}")
    check(tb and tb["tab"] == "Tabela", f"aba da fase se chama Tabela {tb and tb['tab']}")
    await timed(pg, f"/torneios/{ev}"); await pg.wait_for_timeout(150)
    check(await pg.evaluate("()=>document.querySelectorAll('#v-page .ev-body tbody tr[data-id]').length") == 10, "visão geral do evento de liga mostra a classificação")
    await timed(pg, "/ligas"); await pg.wait_for_timeout(150)
    n = await pg.evaluate("()=>document.querySelectorAll('#v-page .lg-liga > .scroll table, #v-page .lg-liga > table').length")
    check(n == 7, f"7 tabelas de liga ({n})")
    rows = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .lg-liga')].map(s=>[...s.querySelectorAll('tbody tr')].filter(r=>!r.closest('.lg-acad')).length)")
    check(sum(rows) == 58, f"58 equipes nas ligas {rows}")
    head = await pg.evaluate("()=>document.querySelector('#v-page .lg-liga thead').innerText")
    check(all(x in head for x in ["J", "V", "D", "Rounds", "Turno"]) and "Pts" not in head and "Saldo" not in head, f"colunas da tabela em MD1 {head!r}")
    reg = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .lg-liga .lg-pts')].map(p=>p.innerText)")
    check(len(reg) == 7 and all(x == "MD1: vale a vitória." for x in reg), f"legenda do MD1 nas 7 tabelas ({reg[:1]})")
    check(await pg.evaluate("()=>SS.st.fr.bo===1 && SS.st.events.filter(e=>e.kind==='liga').every(e=>e.series.every(c=>Math.max(...c.w)===1))"), "franquia nasce em MD1: liga e VPC só com séries MD1")
    j = await pg.evaluate("""()=>{const s=document.querySelector('#v-page .lg-liga'), e=SS.st.events.find(x=>x.kind==='liga'&&x.tier==='liga'&&x.lg===s.dataset.lg);
      return [+s.querySelector('tbody tr td.j').innerText, e.phases.filter(p=>p.week<SS.st.week).length, SS.st.week]}""")
    check(j[0] == j[1] and j[0] >= 3, f"rodadas das três semanas jogadas (1 ou 2 por semana) {j}")
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("Coeficiente" in t and "Vagas no Major" in t, "seção do coeficiente com as vagas do Major")
    sl = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .lg-coef tbody tr td.vg')].map(x=>+x.innerText)")
    check(sl == [6, 4, 4, 3, 3, 2, 2], f"vagas do Major pela ordem do coeficiente {sl}")
    asc = await pg.evaluate("()=>document.querySelectorAll('#v-page .lg-asc').length")
    check(asc == 7, f"7 VPCs, um por liga ({asc})")
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check(all(x in t for x in ["EPL", "European Premier League", "VPC Europe", "VPC South America", "VPC Russia", "Valve Premier Cup"]) and "VPC LatAm" not in t, "tela das ligas com siglas, nome completo e VPC")
    wt = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .lg-asc .lg-wait')].map(p=>p.innerText)")
    check(len(wt) == 7 and all(x.startswith("Em espera: ") for x in wt) and any("RED Canids" in x for x in wt), f"fila de cada liga em espera ({wt[:1]})")
    await no_old(pg, "#/ligas")
    if os.environ.get("NOMES_SHOT"): await pg.screenshot(path=os.path.join(os.environ["NOMES_SHOT"], "nomes-ligas.png"), full_page=True)
    await timed(pg, "/torneios"); await pg.wait_for_timeout(150)
    na = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .ev-row b')].filter(b=>b.innerText.startsWith('VPC ')).length")
    check(na == 7, f"aba de torneios lista os 7 VPCs ({na})")
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check(all(x in t for x in ["EPL Cup", "Kubok VLCS", "NMCS-cupen", "Copa CBCS", "EPL Finals", "Valve Premier Cup Seoul", "Valve Major Cologne"]), "torneios com os nomes novos")
    await no_old(pg, "#/torneios")
    cup = await pg.evaluate("()=>SS.st.events.find(e=>e.kind==='copa'&&e.lg==='eu').id")
    await timed(pg, f"/torneios/{cup}"); await pg.wait_for_timeout(100)
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("EPL Studio" in t and "Berlin" in t, "copa do turno: estúdio LAN em Berlin")
    for path in ["/calendario", "/noticias", "/ligas"]:
        await timed(pg, path); await pg.wait_for_timeout(100)
    # Ranking > Coeficiente, antes do primeiro MSI e Major.
    r = await coef(pg)
    check(r and r["n"] == 7 and r["order"] == r["want"], f"ranking: coeficiente com 7 ligas na ordem de coefTable {r and r['order']}")
    check(r["vg"] == r["slots"] == 24, f"vagas no Major somam o total {r['vg']}")
    check("Semente" in r["head"] and all(c == [""] for c in r["sems"]), f"semestre sem dado fica vazio, com a semente {r['head']}")
    check(r["mine"] == [], "sem equipe gerida: nenhuma linha em destaque")
    await no_old(pg, "#/ranking (coeficiente)")
    # Celular (390px): liga, coeficiente e vagas continuam visíveis; o resto some.
    await pg.set_viewport_size({"width": 390, "height": 844}); await pg.wait_for_timeout(150)
    m = await pg.evaluate("""()=>[...document.querySelectorAll('#v-page table.coef thead th')].map(h=>{const r=h.getBoundingClientRect(); return [h.textContent, r.width>0 && r.left>=0 && r.right<=innerWidth]})""")
    check([x for x, v in m if v] == ["#", "Liga", "Coeficiente", "Vagas no Major"], f"390px: colunas visíveis {m}")
    if os.environ.get("COEF_SHOT"): await pg.screenshot(path=os.environ["COEF_SHOT"])
    await pg.set_viewport_size({"width": 1360, "height": 1000})
    # Semana da copa do turno: a chave da copa no lugar da tabela.
    while await pg.evaluate("()=>SS.st.week<10"):
        await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    await pg.evaluate("()=>{SS.hold=null; navigate('/inicio')}"); await pg.wait_for_timeout(200)
    c = await pg.evaluate("""()=>{const b=document.querySelector('#v-page .home-lg'); return b && [SS.st.week, b.dataset.lg, !!b.querySelector('.fmt-bracket'), (b.querySelector("h2")||{}).innerText, CSLeague.CUP_NAME[b.dataset.lg]]}""")
    check(c and c[0] == 10 and c[2] and c[3] == c[4], f"semana da copa: a chave da copa da liga {c}")
    check("VPC" not in await pg.evaluate("()=>document.querySelector('#v-page').innerText"), "semana da copa sem o VPC")
    await no_old(pg, "#/inicio na semana da copa")
    # Task 25: semana 23, o Last Chance da liga na tela inicial; depois dela, em Torneios, na página do evento e nas ligas.
    while await pg.evaluate("()=>SS.st.week<23"):
        await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    await pg.evaluate("()=>{SS.hold=null; HLG.lg='eu'; navigate('/inicio')}"); await pg.wait_for_timeout(200)
    c = await pg.evaluate("""()=>{const b=document.querySelector('#v-page .home-lg'); return b && [SS.st.week, b.dataset.lg, (b.querySelector('h2')||{}).innerText, b.querySelectorAll('tbody tr').length, (b.querySelector('.lg-lc-leg')||{}).innerText, CSFormats.lcText(SS.st.events.find(e=>e.kind==='lc'&&e.lg==='eu'), SS.st)]}""")
    check(c and c[0] == 23 and c[2] == "EPL Last Chance" and c[3] == 4 and c[4] == c[5] and "Major" in c[4], f"semana 23: tabela do Last Chance na tela inicial {c}")
    await pg.evaluate("()=>{HLG.lg=null; document.querySelector('#sb-week').click()}"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    await timed(pg, "/torneios"); await pg.wait_for_timeout(150)
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check(all(f"{x} Last Chance" in t for x in ["EPL", "VLCS", "SPL", "NMCS", "CBCS", "CSPL", "PPL"]) and "LLCS" not in t, "torneios lista os 7 Last Chance")
    lc = await pg.evaluate("()=>SS.st.events.find(e=>e.kind==='lc'&&e.lg==='eu').id")
    await timed(pg, f"/torneios/{lc}?aba=grupos"); await pg.wait_for_timeout(150)
    tb = await pg.evaluate("""id=>{const e=SS.st.events.find(x=>x.id===id), s=document.querySelector('#v-page .fmt-liga'); if(!s) return null;
      return {ids:[...s.querySelectorAll('tbody tr')].map(r=>r.dataset.id), want:CSSeason.ligaTable(e,'total'), q:[...s.querySelectorAll('tbody tr .chip.major')].length, head:s.querySelector('thead').innerText,
        want_q:CSLeague.lcSplit(CSLeague.majorSlots(SS.st).eu).q, n:e.series.length, games:document.querySelectorAll('#v-page .fmt-list .m').length}}""", lc)
    check(tb and len(tb["ids"]) == 4 and tb["ids"] == tb["want"] and tb["q"] == tb["want_q"] and tb["n"] == 6 and tb["games"] == 6 and "Pts" in tb["head"], f"página do Last Chance: tabela de 4, as vagas e 6 séries MD3 {tb}")
    await timed(pg, f"/torneios/{lc}"); await pg.wait_for_timeout(100)
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("EPL Studio" in t and "Classificadas" in t, "Last Chance: estúdio LAN e classificadas na visão geral")
    await timed(pg, "/ligas"); await pg.wait_for_timeout(150)
    lgd = await pg.evaluate("()=>[...document.querySelectorAll('#v-page .lg-liga .lg-lc-leg')].map(p=>p.innerText)")
    check(len(lgd) == 7 and all("o Last Chance por" in x for x in lgd) and await pg.evaluate("()=>document.querySelectorAll('#v-page .lg-liga .chip.lg-lc').length") == 28, f"ligas: legenda e chip do Last Chance ({lgd[:1]})")
    await timed(pg, "/calendario"); await pg.wait_for_timeout(100)
    check(await pg.evaluate("()=>[...document.querySelectorAll('#v-page .cal-bar .nm')].filter(x=>/Last Chance$/.test(x.textContent)).length") == 7, "calendário: os 7 Last Chance")
    # Task 26: playoff de acesso na semana 26, depois do Major. Aparece em Torneios, na página do evento, na tela das ligas
    # e no noticiário da tela inicial.
    while await pg.evaluate("()=>SS.st.week<=26"):
        await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=120000)
    await timed(pg, "/torneios"); await pg.wait_for_timeout(150)
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check(all(f"{x} Promotion" in t for x in ["EPL", "VLCS", "SPL", "NMCS", "CBCS", "CSPL", "PPL"]), "torneios lista os 7 playoffs de acesso")
    pr = await pg.evaluate("()=>{const e=SS.st.events.find(e=>e.kind==='promo'&&!e.cancelled&&e.series.length); return e&&{id:e.id, names:e.teams.map(id=>SD().teams[id].name), w:e.series[0].w, bo:e.series[0].bo}}")
    check(pr and pr["bo"] == 5 and max(pr["w"]) == 3, f"playoff de acesso em MD5 {pr}")
    await timed(pg, f"/torneios/{pr['id']}"); await pg.wait_for_timeout(150)
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check(all(n in t for n in pr["names"]) and "Studio" in t, f"página do playoff de acesso: os dois times e o estúdio ({pr['names']})")
    await timed(pg, f"/torneios/{pr['id']}?aba=playoffs"); await pg.wait_for_timeout(150)
    check(await pg.evaluate("()=>document.querySelectorAll('#v-page .m.done').length") == 1, "página do playoff de acesso: a série jogada")
    await timed(pg, "/ligas"); await pg.wait_for_timeout(150)
    lp = await pg.evaluate("()=>[document.querySelectorAll('#v-page .lg-liga .lg-promo').length, document.querySelectorAll('#v-page .lg-liga .chip.lg-pr').length, document.querySelectorAll('#v-page .lg-asc .chip.lg-pr').length, (document.querySelector('#v-page .lg-liga .lg-pr-leg')||{}).innerText]")
    check(lp[0] == 7 and lp[1] >= 1 and lp[2] >= 1 and "playoff de acesso" in (lp[3] or ""), f"ligas: playoff de acesso na tabela da liga e no VPC {lp}")
    await timed(pg, "/inicio"); await pg.wait_for_timeout(150)
    check("Promotion" in await pg.evaluate("()=>document.querySelector('#v-page').innerText"), "tela inicial: notícia do playoff de acesso")
    await timed(pg, "/calendario"); await pg.wait_for_timeout(100)
    check(await pg.evaluate("()=>[...document.querySelectorAll('#v-page .cal-bar .nm')].filter(x=>/Promotion$/.test(x.textContent)).length") == 7, "calendário: os 7 playoffs de acesso")
    s0 = await pg.evaluate("()=>SS.st.year*2+SS.st.sem")
    for i in range(3):
        if await pg.evaluate("()=>SS.st.year*2+SS.st.sem") > s0: break
        await pg.evaluate("()=>simulate('semester')"); await pg.wait_for_function("()=>!SIM.busy", timeout=180000)
    r = await coef(pg)
    check(r["order"] == r["want"] and r["vg"] == r["slots"] == 24, "coeficiente depois do semestre: ordem e vagas")
    check(all(len(c) == 2 and c[0] != "" for c in r["sems"]), f"o semestre com MSI e Major tem valor {r['sems']}")
    await pg.evaluate("()=>{SS.st.gm=SS.st.gm||{}; window.__gm=SS.st.gm.teams; const e=SS.st.events.find(x=>x.kind==='liga'&&x.tier==='liga'&&x.lg==='sa'); SS.st.gm.teams={[e.teams[0]]:{who:'Teste'}}}")
    r = await coef(pg)
    check(r["mine"] == ["sa"], f"liga da equipe gerida em destaque {r['mine']}")
    await pg.evaluate("()=>{SS.st.gm.teams=window.__gm}")
    await timed(pg, "/historico"); await pg.wait_for_timeout(150)
    t = await pg.evaluate("()=>document.querySelector('#v-page').innerText")
    check("Campeões" in t and "EPL" in t, "Histórico lista os campeões do semestre")
    check("VPC" not in t, "Histórico sem campeão do VPC")
    tm = await pg.evaluate("()=>Object.keys(SS.st.titles).find(id=>SS.st.titles[id].some(t=>t.tier==='asc'))")
    check(tm, f"uma equipe ganhou um VPC ({tm})")
    await timed(pg, f"/equipe/{tm}"); await pg.wait_for_timeout(100)
    await pg.click("[data-tmtab='historia']"); await pg.wait_for_timeout(150)
    t = await pg.evaluate("()=>document.querySelector('#v-temporada').innerText")
    name = await pg.evaluate("id=>SD().teams[id].name", tm)
    check(name in t and "VPC" not in t, f"página da equipe (história): sem título do VPC {[l for l in t.splitlines() if 'VPC' in l][:3]}")
    # Banco de 1 vaga: o gestor põe um titular à venda e a tela de regras trava as reservas em 1.
    gid = await pg.evaluate("()=>{SS.hold=null; SS.st.gm=SS.st.gm||{}; SS.st.gm.teams=SS.st.gm.teams||{}; const id=SS.st.teams.find(id=>SD().teams[id].slot && SD().teams[id].players.length===5); CSMarket.GM.setTeam(SS.st, SD(), id, 'Teste', true); return id}")
    await timed(pg, f"/gestao/{gid}"); await pg.wait_for_timeout(150)
    pid = await pg.evaluate("id=>SD().teams[id].players[0]", gid)
    await pg.click(f"#v-page tr[data-gm-player='{pid}'] td.n"); await pg.wait_for_timeout(150)
    check(await pg.evaluate("()=>(document.querySelector('[data-gm-sell]')||{}).textContent") == "Pôr à venda", "painel do titular tem Pôr à venda")
    await pg.click("[data-gm-sell]"); await pg.wait_for_timeout(200)
    row = await pg.evaluate("p=>document.querySelector(`#v-page tr[data-gm-player='${p}']`).innerText", pid)
    check("à venda" in row, f"linha do elenco com o selo à venda {row!r}")
    check("máx. 1)" in await pg.evaluate("()=>document.querySelector('#v-page').innerText"), "gestão mostra o banco máximo 1")
    await timed(pg, "/regras"); await pg.click("[data-rg-tab='mundo']"); await pg.wait_for_timeout(150)
    rv = await pg.evaluate("""()=>{const r=[...document.querySelectorAll('#v-page .rg-row')].find(r=>r.querySelector('.rg-lab b').textContent==='Reservas por equipe');
      return r && [...r.querySelectorAll('button')].map(b=>[b.textContent, b.disabled])}""")
    check(rv == [["1 (franquia)", True]], f"regras: reservas por equipe em 1 e desabilitado {rv}")
    await pg.evaluate("id=>CSMarket.GM.setTeam(SS.st, SD(), id, null, false)", gid)
    await timed(pg, "/recordes"); await pg.wait_for_timeout(100)
    check(not pg.errors, f"telas abrem sem erro {pg.errors[:3]}")
    await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='5';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(400)
    check(await pg.evaluate("()=>!document.querySelector('#app-nav a[href=\"#/ligas\"]')"), "cenário atual: menu sem Ligas")
    await pg.evaluate("()=>{SS.hold=null; navigate('/inicio')}"); await pg.wait_for_timeout(150)
    check(await pg.evaluate("()=>!document.querySelector('#v-page .home-lg')"), "cenário atual: tela inicial sem tabela de liga")
    await timed(pg, "/ranking"); await pg.evaluate("()=>{SS.rkMode='coef'; route()}"); await pg.wait_for_timeout(150)
    v = await pg.evaluate("()=>[[...document.querySelectorAll('#t-rkmode [data-v]')].map(b=>b.dataset.v), !!document.querySelector('#v-page table.coef'), document.querySelector('#v-page table.rk thead').innerText]")
    check(v[0] == ["elo", "hltv"] and not v[1] and "VRS" in v[2], f"cenário atual: sem o modo Coeficiente, cai no VRS {v[0]}")
    await pg.browser_.close()
run(main)
