// Mercado: movimentações da liga em letra de leitura, com filtros por tipo, região e equipe, e o resumo da última janela.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const MK_TIPOS = [["all", "Todos"], ["deals", "Contratações"], ["gm", "Gestão"], ["talks", "Negociações"], ["ct", "Contratos"], ["out", "Saídas"], ["teams", "Equipes"], ["evol", "Evolução"]];
const MK_PAGE = 50;
function mkSummary(st, W) {
  const py = st.sem === 1 ? st.year - 1 : st.year, ps = st.sem === 1 ? 2 : 1;
  const f = ((st.mkt && st.mkt.feed) || []).filter(x => (x.y === py && x.s === ps && x.w >= SEMW) || (x.y === st.year && x.s === st.sem && x.w <= 1));
  const buys = f.filter(x => x.k === "contrata" && x.fee > 0 && x.teams).sort((a, b) => b.fee - a.fee), fas = f.filter(x => x.k === "livre");
  if (!buys.length && !fas.length) return "";
  return `<section class="mk-sum"><h2>Última janela</h2><div class="kpis"><div class="kpi"><div class="v">${buys.length}</div><div class="l">compras</div></div><div class="kpi"><div class="v">${fas.length}</div><div class="l">agentes livres</div></div>${buys[0] ? `<div class="kpi"><div class="v">${fmt$(buys[0].fee)}</div><div class="l">maior compra</div></div>` : ""}</div>
    ${buys.length ? `<ol class="mk-top">${buys.slice(0, 5).map(x => `<li>${x.pid ? K.player(x.pid) : ""} ${x.teams[1] ? K.team(x.teams[1], { short: true }) + " → " : ""}${K.team(x.teams[0])} <b>${fmt$(x.fee)}</b></li>`).join("")}</ol>` : ""}</section>`;
}
function renderMercado(el, q) {
  showSection("v-page"); const st = SS.st;
  if (!st) { el.innerHTML = `<h1>Mercado</h1>${K.empty("Comece uma temporada para acompanhar o mercado.", '<a class="btn primary" href="#/inicio">Ir para o início</a>')}`; return; }
  const W = SD(), tipo = MGROUP[q.tipo] !== undefined ? q.tipo : "all", grp = MGROUP[tipo], reg = q.regiao || "", team = q.equipe || "";
  const all = ((st.mkt && st.mkt.feed) || []).slice().reverse();
  const items = all.filter(x => (!grp || grp.includes(x.k)) && (!team || (x.teams || []).includes(team)) && (!reg || (x.teams || []).some(t => W.teams[t] && (W.teams[t].home || W.teams[t].region) === reg)));
  const pages = Math.max(1, Math.ceil(items.length / MK_PAGE)), pg = Math.min(Math.max(1, +q.p || 1), pages);
  const qs = o => { const p = new URLSearchParams({ tipo, regiao: reg, equipe: team, ...o }); for (const [k, v] of [...p]) if (!v || (k === "tipo" && v === "all") || (k === "p" && v === "1")) p.delete(k); const s = p.toString(); return "/mercado" + (s ? "?" + s : ""); };
  const teams = st.teams.filter(id => W.teams[id]).sort((a, b) => W.teams[a].name.localeCompare(W.teams[b].name));
  el.innerHTML = `<div class="page-h"><h1>Mercado</h1><p class="mute">Contratações, contratos, saídas e mudanças das equipes na temporada.</p></div>
    ${mkSummary(st, W)}
    <div class="mk-filters">${K.seg(MK_TIPOS, tipo, "data-mk-tipo")}
      <div class="row"><label>Região<select id="mk-reg"><option value="">todas</option>${S.REGIONS.map(r => `<option ${r === reg ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></label>
      <label>Equipe<select id="mk-team"><option value="">todas</option>${teams.map(id => `<option value="${esc(id)}" ${id === team ? "selected" : ""}>${esc(W.teams[id].name)}</option>`).join("")}</select></label></div></div>
    <p class="mute small">${items.length} movimentaç${items.length === 1 ? "ão" : "ões"}</p>
    <div class="mk-feed">${items.slice((pg - 1) * MK_PAGE, pg * MK_PAGE).map(x => { const [l] = MKIND[x.k] || [x.k]; const ts = x.teams || [];
      const move = x.k === "contrata" && ts[1] ? `${K.team(ts[1], { short: true })}<span class="arrow" aria-label="para">›</span>${K.team(ts[0])}` : ts[0] ? K.team(ts[0]) : "";
      return `<div class="mk-row"><span class="mk-when">${x.y} · ${x.s}º sem · sem. ${x.w}</span><span class="chip">${esc(l)}</span><span class="mk-move">${move}</span><span class="mk-txt">${esc(x.txt)}</span>${x.fee ? `<span class="mk-fee">${fmt$(x.fee)}</span>` : '<span class="mk-fee"></span>'}</div>`; }).join("") || K.empty("Nada com esse filtro.")}</div>
    ${K.pager(pg, pages, "data-mk-page")}
    <div class="legacy sec">${youthPanel(st, W)}</div>`;
  el.dataset.mkBase = JSON.stringify({ tipo, regiao: reg, equipe: team });
}
const MER_CLICK1 = (ev => {
  const t = ev.target; if (!t.closest || currentRoute().path !== "/mercado" || !t.closest("#v-page")) return;
  const q = currentRoute().params, go2 = o => { const p = new URLSearchParams({ tipo: q.tipo || "", regiao: q.regiao || "", equipe: q.equipe || "", ...o }); for (const [k, v] of [...p]) if (!v || (k === "tipo" && v === "all") || (k === "p" && v === "1")) p.delete(k); const s = p.toString(); navigate("/mercado" + (s ? "?" + s : "")); };
  const tp = t.closest("[data-mk-tipo]"); if (tp) return go2({ tipo: tp.dataset.mkTipo, p: "" });
  const pg = t.closest("[data-mk-page]"); if (pg && !pg.disabled) return go2({ p: pg.dataset.mkPage });
});
const MER_CHANGE2 = (ev => {
  if (currentRoute().path !== "/mercado") return; const q = currentRoute().params;
  if (ev.target.id !== "mk-reg" && ev.target.id !== "mk-team") return;
  const p = new URLSearchParams({ tipo: q.tipo || "", regiao: ev.target.id === "mk-reg" ? ev.target.value : q.regiao || "", equipe: ev.target.id === "mk-team" ? ev.target.value : q.equipe || "" });
  for (const [k, v] of [...p]) if (!v || (k === "tipo" && v === "all")) p.delete(k); const s = p.toString(); navigate("/mercado" + (s ? "?" + s : ""));
});
defineView("/mercado", renderMercado, { title: "Mercado", section: "mercado", on: { click: MER_CLICK1, change: MER_CHANGE2 } });
})();
