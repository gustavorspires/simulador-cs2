// Sede: estúdio ou pavilhão da primeira fase e arena dos playoffs, na mesma cidade (eventos antigos não têm).
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
function venueLine(e) {
  const v = e.venue; if (!v) return "";
  const where = x => `${esc(x.name)}${x.name.includes(x.city) ? "" : `, ${esc(x.city)}`} ${flagOf(x.cc)}`;
  const cap = x => x.cap >= 2000 ? ` (${Math.round(x.cap / 1000)} mil lugares)` : "";
  if (v.g.name === v.p.name) return `<p class="mute small">Sede: ${where(v.p)}${cap(v.p)}${v.p.studio ? ", sem público" : ""}</p>`;
  return `<p class="mute small">Primeira fase: ${where(v.g)} · Playoffs: ${where(v.p)}${cap(v.p)}</p>`;
}
// Torneios: lista do semestre por bloco e página de cada torneio no formato real.
const TIER_F = [["", "Todos"], ["t1", "Tier 1"], ["t2", "Tier 2"], ["t3", "Tier 3"], ["t4", "Tier 4"], ["mj", "RMR e Major"]];
const evStatus = e => e.status === "done" ? "encerrado" : e.status === "live" ? "em andamento" : "a jogar";
function weeksTxt(e) { const ws = (e.phases || []).map(p => p.week).filter(Boolean); if (!ws.length) return ""; const a = Math.min(...ws), b = Math.max(...ws); return a === b ? `semana ${a}` : `semanas ${a} a ${b}`; }
function noSeason(el) { el.innerHTML = `<h1>Torneios</h1>${K.empty("Comece uma temporada para ver os torneios.", '<a class="btn primary" href="#/inicio">Ir para o início</a>')}`; }
function renderTorneios(el, q) {
  showSection("v-page"); const st = SS.st; if (!st) return noSeason(el);
  const f = q.tier || "", TT = CSRules.T, keep = e => TT(e).listed && (!f || (f === "mj" ? TT(e).group === "RMR e Major" : e.tier === f));
  const evs = st.events.filter(keep), blocks = new Map();
  for (const e of evs) { const k = e.block ? `Bloco ${e.block}` : TT(e).group === "bloco" ? "Outros" : TT(e).group; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(e); }
  el.innerHTML = `<div class="page-h"><h1>Torneios</h1><p class="mute">Temporada ${st.year} · ${st.sem}º semestre</p></div>
    ${K.seg(TIER_F, f, "data-tierf")}
    ${[...blocks].map(([k, l]) => `<section class="blk"><h2>${esc(k)}</h2><div class="ev-list">${l.sort((a, b) => TT(b).rank - TT(a).rank).map(e => `<a class="ev-row" href="#/torneios/${esc(e.id)}">
      <span class="ev-tier">${K.tier(e.tier)}</span><span class="ev-name"><b>${esc(e.name)}</b><span class="mute">${esc(e.city)} · ${weeksTxt(e)}</span></span>
      <span class="ev-st ${e.status}">${evStatus(e)}</span><span class="ev-win">${e.winner ? K.team(e.winner, { link: false }) : ""}</span></a>`).join("")}</div></section>`).join("") || K.empty("Nenhum torneio com esse filtro.")}`;
}
// Nome da aba das fases pela receita: várias fases, suíço, tabela (grupo único) ou grupos.
function evStageTab(e) {
  const S0 = (e.fmt && e.fmt.stages) || [], s = S0[0];
  return S0.length > 1 ? "Fases" : !s ? "Jogos" : s.type === "liga" ? "Tabela" : s.type === "suico" ? "Suíço" : s.type === "pontos" && s.g === s.n ? "Tabela" : "Grupos";
}
function evTabs(e, L) {
  const t = [["visao", "Visão geral"]];
  if (L.sections.some(s => s.tab === "grupos")) t.push(["grupos", evStageTab(e)]);
  if (L.sections.some(s => s.tab === "playoffs")) t.push(["playoffs", CSRules.T(e).koLabel]);
  if (e.series.length) t.push(["jogos", "Jogos"]);
  if (Object.keys(e.pstats || {}).length) t.push(["stats", "Estatísticas"]);
  return t;
}
function evOverview(st, e) {
  const parent = e.parent && st.events.find(x => x.id === e.parent), kids = st.events.filter(x => x.parent === e.id);
  const champ = e.winner ? `<div class="ev-champ"><div class="ev-champ-crest">${K.team(e.winner, { short: true })}</div><div><div class="mute small">Campeã</div><div class="ev-champ-name">${K.team(e.winner)}</div>
      ${e.mvp ? `<div>MVP ${e.mvp.pid ? K.player(e.mvp.pid) : esc(e.mvp.nick)} <span class="mute">rating ${f2(e.mvp.rating)}</span></div>` : ""}
      ${e.evps && e.evps.length ? `<div class="mute">EVPs: ${e.evps.map(x => K.player(x.pid)).join(", ")}</div>` : ""}</div></div>` : "";
  const qual = e.qualified && e.qualified.length ? `<p>${CSRules.T(e).feeder || e.kind === "lc" ? "Classificadas" : "Vieram dos classificatórios"}: ${e.qualified.map(id => K.team(id)).join(" ")}</p>` : "";
  const parts = (e.order || e.teams || []);
  return `${champ}
    <section class="sec"><h2>Formato</h2><p class="lead-p">${esc(evFormatTxt(e))}</p>${parent ? `<p>Dá vaga para <a href="#/torneios/${esc(parent.id)}">${esc(parent.name)}</a>.</p>` : ""}${qual}</section>
    ${kids.length ? `<section class="sec"><h2>Classificatórios</h2><div class="ev-list">${kids.map(x => `<a class="ev-row" href="#/torneios/${esc(x.id)}"><span class="ev-tier">${K.tier("qual")}</span><span class="ev-name"><b>${esc(REGN(x.region || ""))}</b><span class="mute">${x.slots} ${x.slots > 1 ? "vagas" : "vaga"} · ${x.teams.length} equipes</span></span><span class="ev-st ${x.status}">${evStatus(x)}</span><span class="ev-win">${(x.qualified || []).map(id => K.team(id, { link: false, short: true })).join(" ")}</span></a>`).join("")}</div></section>` : ""}
    ${e.kind === "liga" || (e.kind === "lc" && e.liga) ? `<section class="sec"><h2>Classificação</h2>${ligaTableHtml(CSFormats.ligaRows(e, null, st), { legend: e.tier === "liga" && e.kind === "liga", turno: e.kind === "liga", lc: CSFormats.lcText(e, st) })}</section>` : `<section class="sec"><h2>Participantes</h2>${parts.length ? `<div class="scroll"><table class="table"><thead><tr><th>Equipe</th><th class="n">VRS atual</th><th>Colocação</th></tr></thead><tbody>${parts.map(id => `<tr><td>${K.team(id)}</td><td class="n">${vrsPts(st, id) ?? ""}</td><td>${esc((e.place || {})[id] || "")}</td></tr>`).join("")}</tbody></table></div>` : K.empty("Os participantes saem quando os convites forem enviados.")}
      ${e.declined && e.declined.length ? `<p class="mute small">Recusaram o convite: ${e.declined.map(d => `${esc(ST(d.id) ? ST(d.id).name : d.id)} (${esc(d.why)})`).join(", ")}.</p>` : ""}</section>`}`;
}
// Texto do formato: o de sempre para a grade padrão; o da receita para formatos escolhidos nas regras.
function evFormatTxt(e) {
  const custom = e.fmt && (e.kind === "custom" || (CSRules.isMajor(e) && JSON.stringify(e.fmt) !== JSON.stringify(CSRules.MAJOR_DEFAULT)));
  const mr = SS.st && SS.st.rules && SS.st.rules.match && SS.st.rules.match.half !== 12 ? ` Mapas em ${CSRules.mrLabel(SS.st.rules)}.` : "";
  return (custom ? CSRules.describe(e.fmt) : FORMAT_TXT[e.kind] || "") + mr;
}
function evGames(st, e) {
  const by = new Map(); e.series.forEach((c, i) => { if (!by.has(c.stage)) by.set(c.stage, []); by.get(c.stage).push(i); });
  return [...by].map(([stg, idx]) => `<div class="wk-ph">${esc(stg)}</div><div class="wk-gs">${idx.map(i => { const c = e.series[i]; return gameRow(e, { slot: { a: c.a, b: c.b, bo: c.bo, idx: i }, c }); }).join("")}</div>`).join("");
}
function evStats(e) {
  const top = Object.entries(e.pstats || {}).map(([pid, p]) => ({ pid, ...p, d: E.derive(p.s) })).filter(p => p.maps >= 3).sort((a, b) => b.d.rating - a.d.rating).slice(0, 20);
  if (!top.length) return K.empty("As estatísticas aparecem a partir de 3 mapas jogados.");
  return `<div class="scroll"><table class="table"><thead><tr><th>Jogador</th><th>Equipe</th><th class="n">Mapas</th><th class="n">K–D</th><th class="n">ADR</th><th class="n">Rating</th></tr></thead><tbody>${top.map(p => `<tr><td>${K.player(p.pid)}${e.mvp && e.mvp.pid === p.pid ? ' <span class="chip major">MVP</span>' : (e.evps || []).some(x => x.pid === p.pid) ? ' <span class="chip">EVP</span>' : ""}</td><td>${K.team(p.team, { short: true })}</td><td class="n">${p.maps}</td><td class="n">${p.s.k}–${p.s.d}</td><td class="n">${f1(p.d.adr)}</td><td class="n"><b>${f2(p.d.rating)}</b></td></tr>`).join("")}</tbody></table></div>`;
}
function renderTorneio(el, q) {
  showSection("v-page"); const st = SS.st; if (!st) return noSeason(el);
  const e = st.events.find(x => x.id === q.id); if (!e) { el.innerHTML = `<h1>Torneio não encontrado</h1>${K.empty("Esse torneio não existe nesta temporada.", '<a class="btn" href="#/torneios">Ver torneios</a>')}`; return; }
  const L = CSFormats.layoutEvent(e, st), tabs = evTabs(e, L), aba = tabs.some(t => t[0] === q.aba) ? q.aba : "visao";
  const secs = aba === "grupos" || aba === "playoffs" ? L.sections.filter(s => s.tab === aba) : [];
  el.innerHTML = `<div class="page-h"><a class="crumb" href="#/torneios">Torneios</a><h1>${esc(e.name)}</h1>
      <p class="mute">${K.tier(e.tier)} ${[e.org, e.city, weeksTxt(e), e.prize ? fmt$(e.prize) : "", evStatus(e)].filter(Boolean).map(esc).join(" · ")}</p>${venueLine(e)}</div>
    ${K.tabs(tabs, aba, "data-evtab")}
    <div class="ev-body">${aba === "visao" ? evOverview(st, e) : aba === "jogos" ? evGames(st, e) : aba === "stats" ? evStats(e) : renderLayout({ sections: secs }, e.id)}</div>`;
  wireBracket(el);
}
const TOR_CLICK1 = (ev => {
  const t = ev.target; if (!t.closest || !t.closest("#v-page")) return;
  const tf = t.closest("[data-tierf]"); if (tf) return navigate("/torneios" + (tf.dataset.tierf ? "?tier=" + tf.dataset.tierf : ""));
  const tb = t.closest("[data-evtab]"); if (tb) { const r = currentRoute(); return navigate(`/torneios/${encodeURIComponent(r.params.id)}${tb.dataset.evtab === "visao" ? "" : "?aba=" + tb.dataset.evtab}`); }
});
defineView("/torneios", renderTorneios, { title: "Torneios", section: "torneios", on: { click: TOR_CLICK1 } });
defineView("/torneios/:id", renderTorneio, { title: "Torneio", section: "torneios", on: { click: [TOR_CLICK1, SERIES_ROW_ON.click], keydown: SERIES_ROW_ON.keydown } });
  Object.assign(window, { evStatus, evTabs });   // usados por outras telas
})();
