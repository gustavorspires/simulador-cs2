# Varredura de todas as telas em 390 px e 1360 px: erros no console, página mais larga que a tela e texto vazado
# (undefined, NaN, [[t:...]]). Não é um teste de aprovação; imprime o que achou. Uso: python3 tools/e2e/varredura.py
import json, sys
from _lib import run, page, fresh, timed

FIND = r"""(w)=>{
  const out = {wide: [], leak: []};
  const vw = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > vw + 1) {
    // elementos que passam da borda e não estão dentro de uma área com rolagem própria
    for (const el of document.querySelectorAll('body *')) {
      const r = el.getBoundingClientRect(); if (!r.width || r.right <= vw + 1) continue;
      let p = el.parentElement, scrolls = false;
      while (p && p !== document.body) { const s = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(s.overflowX)) { scrolls = true; break; } p = p.parentElement; }
      if (scrolls) continue;
      const tag = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
      out.wide.push(`${tag} (${Math.round(r.right)} px de ${vw}): ${(el.innerText || '').trim().slice(0, 50).replace(/\s+/g, ' ')}`);
      if (out.wide.length >= 4) break;
    }
    out.sw = document.documentElement.scrollWidth;
  }
  const txt = document.body.innerText;
  for (const re of [/\bundefined\b/, /\bNaN\b/, /\[\[[tp]:/, /\bnull\b/, /Infinity/, /\[object Object\]/]) { const m = re.exec(txt); if (m) out.leak.push(txt.slice(Math.max(0, m.index - 60), m.index + 40).replace(/\s+/g, ' ')); }
  // decimal com ponto (0.91, 69.7); milhar tem três dígitos depois do ponto e não entra
  const dm = /(^|[^\d.,$])(\d{1,3}\.\d{1,2})(?![\d.])/.exec(txt.replace(/Rating [23]\.0/g, '')); if (dm) out.leak.push('decimal com ponto: ' + txt.slice(Math.max(0, dm.index - 40), dm.index + 30).replace(/\s+/g, ' '));
  return out;
}"""

async def main(p, base):
    pg = await page(p); await fresh(pg, base, "#/inicio")
    await pg.evaluate("()=>{document.querySelector('#t-seed').value='4242';document.querySelector('#t-start').click()}"); await pg.wait_for_timeout(500)
    # um semestre inteiro, a virada e oito semanas do seguinte
    await pg.evaluate("()=>{const S=CSSeason,W=SD();for(let i=0;i<27+8;i++)S.advanceWeek(SS.st,W);}")
    await pg.evaluate("()=>{MK.GM.setTeam(SS.st, SD(), 'fur', 'Gustavo', true)}")
    info = await pg.evaluate("""()=>{const st=SS.st,W=SD();
      const evs=[]; const kinds=new Set(); for(const e of st.events){const k=e.tier+'|'+e.kind+'|'+e.status; if(kinds.has(k))continue; kinds.add(k); evs.push(e.id);}
      const team=S.rankList(st,W)[0], pl=W.teams[team].players[0];
      const old=Object.values(W.players).find(p=>p.ret)||null;
      return {evs, team, pl, ret: old&&old.id, small: S.rankList(st,W).slice(-1)[0]}}""")
    routes = ["/inicio", "/calendario", "/torneios", "/ranking", "/ranking?modo=cstv", "/equipes", "/jogadores", "/estatisticas", "/partidas", "/noticias", "/historico",
              "/premios", "/recordes", "/mercado", "/comparar", "/copa", "/previsao", "/dados", "/criar", "/gestao", "/gestao/fur?aba=elenco", "/gestao/fur?aba=propostas",
              "/gestao/fur?aba=contratar", "/gestao/fur?aba=registro", f"/equipe/{info['team']}", f"/equipe/{info['small']}", f"/jogador/{info['pl']}"]
    if info["ret"]: routes.append(f"/jogador/{info['ret']}")
    for ev in info["evs"]:
        tabs = await pg.evaluate("id=>{const e=SS.st.events.find(x=>x.id===id);return evTabs(e,CSFormats.layoutEvent(e,SS.st)).map(t=>t[0])}", ev)
        for t in tabs: routes.append(f"/torneios/{ev}?aba={t}")
    # uma partida com detalhes
    sid = await pg.evaluate("()=>{const e=SS.st.events.find(e=>e.series&&e.series.length&&e.status==='done');return e?e.id:null}")
    report = {}
    for w in (390, 1360):
        await pg.set_viewport_size({"width": w, "height": 860})
        for path in routes:
            pg.errors.clear()
            try:
                await timed(pg, path); await pg.wait_for_timeout(120)
                r = await pg.evaluate(FIND, w)
            except Exception as e:
                r = {"wide": [], "leak": [], "exc": str(e)[:200]}
            errs = list(dict.fromkeys(pg.errors))[:3]
            if r.get("wide") or r.get("leak") or errs or r.get("exc"):
                report.setdefault(path, {})[w] = {**r, "errors": errs}
    # detalhe de série (aba da série e de cada mapa)
    for w in (390, 1360):
        await pg.set_viewport_size({"width": w, "height": 860})
        for k in range(2):
            pg.errors.clear()
            n = await pg.evaluate("k=>{const e=SS.st.events.filter(e=>e.series&&e.series.length&&e.status==='done')[k];openSeries(e.id,e.series.length-1,false);return M.series.maps.length}", k)
            for tab in range(n + 1):
                await pg.evaluate("t=>{M.tab=t;renderResult()}", tab); await pg.wait_for_timeout(100)
                r = await pg.evaluate(FIND, w); errs = list(dict.fromkeys(pg.errors))[:3]
                if r.get("wide") or r.get("leak") or errs: report.setdefault(f"série {k} aba {tab}", {})[w] = {**r, "errors": errs}
    for path, by in report.items():
        print(f"\n{path}")
        for w, r in by.items():
            if r.get("exc"): print(f"  [{w}] exceção: {r['exc']}")
            for e in r["errors"]: print(f"  [{w}] erro: {e[:200]}")
            if r["wide"]: print(f"  [{w}] página com {r.get('sw')} px de largura:"); [print("      " + x) for x in r["wide"]]
            for l in r["leak"]: print(f"  [{w}] texto vazado: …{l}…")
    print(f"\n{len(routes)} rotas em 2 larguras; {len(report)} com algum problema")
    await pg.browser_.close()
if __name__ == "__main__":
    run(main)
