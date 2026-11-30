# Desenho dos formatos: grupo em dupla eliminação, suíço e playoffs a 1360 e 400 px, nos dois temas; nomes longos não estouram.
import os
from _lib import run, page, fresh, check, ROOT
SHOTS = os.path.join(ROOT, ".superpowers", "shots"); os.makedirs(SHOTS, exist_ok=True)
SHOW = """id=>{const e=SS.st.events.find(x=>x.id===id); showSection('v-page'); const el=document.getElementById('v-page'); el.innerHTML='<h1>'+esc(e.name)+'</h1>'+renderLayout(CSFormats.layoutEvent(e,SS.st), e.id); wireBracket(el); return [e.kind, e.series.length]}"""
OVER = """()=>[...document.querySelectorAll('#v-page .m .t')].filter(t=>{const r=t.getBoundingClientRect(), b=t.closest('.m').getBoundingClientRect(); const s=t.querySelector('.s').getBoundingClientRect(); return s.right>b.right+0.5||r.right>b.right+0.5}).length"""
NM = """()=>[...document.querySelectorAll('#v-page .m .nm')].filter(n=>n.scrollWidth>n.clientWidth && getComputedStyle(n).textOverflow!=='ellipsis').length"""
async def main(p, base):
    pg = await page(p)
    await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(300)
    await pg.evaluate("()=>runWeeks('sem')"); await pg.wait_for_function("()=>!SS.busy", timeout=180000)
    ids = await pg.evaluate("()=>{const f=k=>SS.st.events.find(e=>e.kind===k&&e.status==='done').id; return [f('de16'), f('swiss16')]}")
    # força um nome longo num confronto
    await pg.evaluate("id=>{const e=SS.st.events.find(x=>x.id===id); const nip=Object.values(SS.st.db.teams).find(t=>t.name==='Ninjas in Pyjamas')||Object.values(SS.st.db.teams)[0]; nip.name='Ninjas in Pyjamas'; e.series[0].a=nip.id; e.rounds[0].list[0].a=nip.id}", ids[0])
    pg2 = pg
    for w in (1360, 400):
        await pg.set_viewport_size({"width": w, "height": 1000})
        for theme in ("dark", "light"):
            await pg2.evaluate(f"()=>setTheme('{theme}')")
            for eid in ids:
                k = await pg2.evaluate(SHOW, eid); await pg2.wait_for_timeout(200)
                check(await pg2.evaluate(OVER) == 0, f"{w}px {theme} {k[0]}: placar dentro da caixa")
                check(await pg2.evaluate(NM) == 0, f"{w}px {theme} {k[0]}: nomes longos cortados com reticências")
                paths = await pg2.evaluate("()=>[document.querySelectorAll('#v-page svg.links path').length, document.querySelectorAll('#v-page .m[data-next]').length]")
                check(paths[0] == paths[1], f"{w}px {theme} {k[0]}: um conector por ligação {paths}")
                check(await pg2.evaluate("()=>document.documentElement.scrollWidth<=innerWidth"), f"{w}px {theme} {k[0]}: página sem rolagem lateral")
                await pg2.screenshot(path=os.path.join(SHOTS, f"bracket-{k[0]}-{w}-{theme}.png"), full_page=True)
    check(not pg.errors, f"sem erros {pg.errors[:3]}")
    await pg.browser_.close()
run(main)
