# Cenário franquia: telas das academias (equipe, gestão, jogador, mercado, ligas e copa), a 1360 e 400 px.
from _lib import run, page, fresh, check, timed

TXT = "()=>document.querySelector('#v-page:not([hidden]), #v-temporada:not([hidden])').innerText"
WIDE = "()=>document.documentElement.scrollWidth<=window.innerWidth+1"

async def go(pg, path):
    await pg.evaluate("p=>navigate(p)", path); await pg.wait_for_timeout(150)

async def main(p, base):
    pg = await page(p)
    await fresh(pg, base, "#/inicio")
    await pg.click("[data-cen='franquia']"); await pg.wait_for_timeout(150)
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='5';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(400)
    if await pg.evaluate("()=>SS.st.week===0"):
        await pg.evaluate("()=>document.querySelector('#sb-week').click()"); await pg.wait_for_function("()=>!SS.busy", timeout=60000)
    org, vpc = await pg.evaluate("""()=>{const ts=SS.st.teams.map(id=>SD().teams[id]); return [ts.find(t=>t.slot&&t.acad).id, ts.find(t=>!t.slot&&!t.acad&&t.players.length).id]}""")
    await go(pg, f"/equipe/{org}?aba=academia")
    n = await pg.evaluate("()=>document.querySelectorAll('#v-temporada [data-ac-row]').length")
    head = await pg.evaluate("()=>document.querySelector('#v-temporada .ac-panel thead').innerText.toUpperCase()")
    check(n == 5 and all(x in head for x in ("FUNÇÃO", "IDADE", "OVR", "POTENCIAL")), f"aba Academia com 5 jovens ({org}, {n})")
    check(await pg.evaluate("()=>!!document.querySelector('#v-temporada .ac-panel .stars') && !document.querySelector('#v-temporada [data-ac-up],#v-temporada [data-ac-rel]')"), "potencial em estrelas e, sem gestão, nenhum botão")
    await go(pg, f"/equipe/{org}~ac")
    check(await pg.evaluate("()=>document.querySelectorAll('#v-temporada [data-ac-row]').length===5"), "o link da academia abre a aba da org")
    await go(pg, f"/equipe/{vpc}")
    check(await pg.evaluate("()=>!document.querySelector('[data-tmtab=\"academia\"]')"), f"equipe do VPC sem a aba ({vpc})")

    # Equipe gerida na janela do 2º semestre (semana 27).
    await pg.evaluate("id=>{gmPrep(); CSMarket.GM.setTeam(SS.st, SD(), id, 'e2e', true); let n=0; while(!(SS.st.sem===2 && SS.st.week===27) && n++<80) finishWeek(); SS.hold=null; scheduleSave()}", org)
    check(await pg.evaluate("()=>SS.st.sem===2 && CSMarket.GM.inWindow(SS.st)"), "janela do 2º semestre")
    await go(pg, f"/gestao/{org}?aba=academia")
    ages = await pg.evaluate("()=>[...document.querySelectorAll('#v-page [data-ac-row]')].map(r=>[r.dataset.acRow, +r.cells[2].innerText, !!r.querySelector('[data-ac-up]')])")
    check(len(ages) == 5 and all(up == (a >= 16) for _, a, up in ages), f"Subir só em quem tem 16 ou mais {[(a, u) for _, a, u in ages]}")
    ups = [i for i, _, up in ages if up]
    check(ups, "há jovem de 16 ou mais para subir")
    # Com o banco cheio a subida pode ser recusada: libera o banco antes.
    await pg.evaluate("id=>{const t=SD().teams[id]; for(const x of [...(t.bench||[])]) CSMarket.GM.release(SS.st, SD(), id, x, {news(){},provisional(){}}); t.budget=Math.max(t.budget||0, 5e7)}", org)
    await go(pg, f"/equipe/{org}?aba=academia")
    pid = ups[0]
    await pg.click(f"#v-temporada [data-ac-up='{pid}']"); await pg.wait_for_timeout(300)
    r = await pg.evaluate("([t,p])=>{const x=SD().teams[t]; return [x.players.includes(p)||(x.bench||[]).includes(p), x.acad.ids.includes(p), document.querySelectorAll('#v-temporada [data-ac-row]').length]}", [org, pid])
    check(r == [True, False, 5], f"subir leva o jovem ao time e a academia continua com 5 {r}")
    rel = await pg.evaluate("()=>document.querySelector('#v-temporada [data-ac-rel]').dataset.acRel")
    await pg.click(f"#v-temporada [data-ac-rel='{rel}']"); await pg.click(f"#v-temporada [data-ac-rel='{rel}']"); await pg.wait_for_timeout(300)
    check(await pg.evaluate("([t,p])=>!SD().teams[t].acad.ids.includes(p) && !!SD().players[p].yl", [org, rel]), "dispensar manda para a lista (com confirmação)")
    inn = await pg.evaluate("()=>{const s=document.querySelector('#v-temporada #ac-pull-in'); if(!s) return null; const o=[...s.options].find(o=>CSAcademy.importsOk(SD(), SD().teams[SS.team], [o.value])); if(!o) return null; s.value=o.value; return o.value}")
    check(inn, "lista para puxar")
    out = await pg.evaluate("p=>{const s=document.querySelector('#v-temporada #ac-pull-out'), t=SD().teams[SS.team]; const o=[...s.options].find(o=>CSAcademy.importsOk(SD(), t, [...t.acad.ids.filter(x=>x!==o.value), p])); s.value=o.value; return o.value}", inn)
    await pg.click("#v-temporada [data-ac-pull]"); await pg.wait_for_timeout(300)
    check(await pg.evaluate("([t,a,b])=>SD().teams[t].acad.ids.includes(a) && !SD().teams[t].acad.ids.includes(b)", [org, inn, out]), "puxar da lista troca o jovem")

    kid = await pg.evaluate("t=>SD().teams[t].acad.ids[0]", org)
    await go(pg, f"/jogador/{kid}")
    check(await pg.evaluate("t=>{const e=document.querySelector('.pl-team'); return e.innerText.includes('Academia') && !!e.querySelector(`a[href=\"#/equipe/${t}?aba=academia\"]`)}", org), "jogador de academia: selo com link para a org")
    free = await pg.evaluate("()=>Object.values(SD().players).find(p=>p.yl&&!p.team&&!p.acad&&!p.ret).id")
    await go(pg, f"/jogador/{free}")
    check("Sem academia" in await pg.evaluate("()=>document.querySelector('.pl-team').innerText"), "jovem da lista: selo Sem academia")

    await go(pg, "/mercado")
    reg = await pg.evaluate("()=>{const s=document.querySelector('#mk-jreg'); return s.options[1].value}")
    await pg.select_option("#mk-jreg", reg); await pg.wait_for_timeout(200)
    rs = await pg.evaluate("()=>[...document.querySelectorAll('.mk-youth tbody tr')].map(r=>r.dataset.reg)")
    check(rs and set(rs) == {reg}, f"painel Jovens sem academia filtra por região ({reg}, {len(rs)})")

    await go(pg, f"/gestao/{org}?aba=contratar")
    await pg.evaluate("()=>{document.querySelector('.gm-market details').open=true}")
    await pg.select_option("#gmf-status", "semacad"); await pg.click("#gmf-go"); await pg.wait_for_timeout(300)
    ids = await pg.evaluate("()=>[...document.querySelectorAll('.gm-res tbody a.player')].map(a=>a.dataset.player)")
    check(ids and await pg.evaluate("l=>l.every(i=>{const p=SD().players[i]; return p.yl&&!p.team&&!p.acad})", ids), f"Contratar: só jovens da lista ({len(ids)})")

    await go(pg, "/ligas")
    a = await pg.evaluate("()=>{const d=[...document.querySelectorAll('.lg-liga .lg-acad')]; return [d.length, d.filter(x=>x.open && x.querySelector('table tbody tr')).length, Object.keys(SS.st.fr.acl.lg).length, d.every(x=>x.textContent.includes('Academy'))]}")
    check(a[0] == a[2] and a[1] == a[2] and a[3], f"liga de academia aberta dentro de cada liga {a}")
    c = await pg.evaluate("()=>{const t=Object.values(SS.st.db.teams).find(t=>t.acad && crestOf(t)); if(!t) return null; const v=CSAcademy.team(SS.st.db, t.acad.id); return [crestOf(v)===crestOf(t), !!crestOf(t)]}")
    check(c is None or all(c), f"academia usa o escudo da org dona {c}")

    cup = await pg.evaluate("()=>{const e=SS.st.events.find(e=>e.teams.length && e.teams.every(x=>x.endsWith('~ac'))); return e && e.id}")
    check(cup, "copa das academias nos torneios")
    await go(pg, "/torneios")
    check(await pg.evaluate("c=>!!document.querySelector(`a[href=\"#/torneios/${c}\"]`)", cup), "a copa aparece na lista de torneios")
    await go(pg, f"/torneios/{cup}")
    check("Academy" in await pg.evaluate(TXT), "nomes <org> Academy na copa")

    await pg.evaluate("p=>{delete SD().players[p]}", kid)
    await go(pg, f"/jogador/{kid}")
    check("Jogador não encontrado" in await pg.evaluate(TXT), "jogador apagado: Jogador não encontrado")
    await go(pg, "/mercado")
    check("Mercado" in await pg.evaluate(TXT), "o feed não quebra")

    await pg.set_viewport_size({"width": 400, "height": 900})
    for path in (f"/equipe/{org}?aba=academia", f"/gestao/{org}?aba=academia", "/mercado", "/ligas", f"/jogador/{free}"):
        await go(pg, path)
        check(await pg.evaluate(WIDE), f"400 px sem rolagem lateral: {path}")
    check(not pg.errors, f"sem erros no console {pg.errors[:3]}")

run(main)
