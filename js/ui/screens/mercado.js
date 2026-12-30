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
let MK_JREG = "", MK_JSUB = "";
// Jovens sem academia: a lista toda (sem equipe e sem academia), com filtro de região.
function mkYouth(st, W) {
  if (!CSAcademy.on(st)) return "";
  const all = Object.values(W.players).filter(p => p.yl && !p.acad && !p.team && !p.ret);
  const regs = [...new Set(all.map(p => p.yl.reg))].sort();
  if (MK_JREG && !regs.includes(MK_JREG)) MK_JREG = "";
  const subs = CSMarket.subsOf(MK_JREG);
  if (MK_JSUB && !subs.includes(MK_JSUB)) MK_JSUB = "";
  const list = all.filter(p => (!MK_JREG || p.yl.reg === MK_JREG) && (!MK_JSUB || CSMarket.subOf(p.country) === MK_JSUB)).sort((a, b) => (b.pa || 0) - (a.pa || 0) || E.ovr(b) - E.ovr(a));
  const rows = list.slice(0, 30).map(p => `<tr data-reg="${esc(p.yl.reg)}"><td>${ccChip(p.country)} ${K.player(p.id)} <span class="mute small">${esc(p.role)}</span></td><td>${esc(p.yl.reg)}</td><td class="n">${ageOf(p)}</td><td class="n ovr">${E.ovr(p)}</td><td>${starsHtml(p)}</td></tr>`).join("");
  return `<section class="sec mk-youth"><h2>Jovens sem academia</h2><div class="row"><label>Região<select id="mk-jreg"><option value="">todas</option>${regs.map(r => `<option ${r === MK_JREG ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></label><label>Sub-região<select id="mk-jsub"><option value="">todas</option>${subs.map(r => `<option ${r === MK_JSUB ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></label><span class="mute small">${list.length} jove${list.length === 1 ? "m" : "ns"}${list.length > 30 ? ", os 30 de maior potencial" : ""}</span></div>
    <div class="scroll"><table class="table compact"><thead><tr><th>Jogador</th><th>Região</th><th class="n">Idade</th><th class="n">OVR</th><th>Potencial</th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="mute">Ninguém na lista.</td></tr>'}</tbody></table></div></section>`;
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
    ${mkYouth(st, W)}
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
  if (currentRoute().path !== "/mercado") return;
  if (ev.target.id === "mk-jreg") { MK_JREG = ev.target.value; MK_JSUB = ""; return rerender(); }
  if (ev.target.id === "mk-jsub") { MK_JSUB = ev.target.value; return rerender(); }
  const q = currentRoute().params;
  if (ev.target.id !== "mk-reg" && ev.target.id !== "mk-team") return;
  const p = new URLSearchParams({ tipo: q.tipo || "", regiao: ev.target.id === "mk-reg" ? ev.target.value : q.regiao || "", equipe: ev.target.id === "mk-team" ? ev.target.value : q.equipe || "" });
  for (const [k, v] of [...p]) if (!v || (k === "tipo" && v === "all")) p.delete(k); const s = p.toString(); navigate("/mercado" + (s ? "?" + s : ""));
});
defineView("/mercado", renderMercado, { title: "Mercado", section: "mercado", on: { click: MER_CLICK1, change: MER_CHANGE2 } });
})();
