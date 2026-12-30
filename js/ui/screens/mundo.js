// Mundo: equipes, jogadores e as páginas de equipe e jogador; ranking, estatísticas, prêmios, histórico e notícias da temporada.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const REG_ORDER = ["Europa", "Américas", "Ásia"];
const PL = { q: "", region: "", sub: "", role: "", team: "", page: 1 };
const PL_PAGE = 50;
function worldTeams() { const W = SD(); return SS.st ? SS.st.teams.filter(id => W.teams[id]).map(id => W.teams[id]) : Object.values(W.teams).filter(t => t.active !== false); }
function renderEquipesNew(el) {
  showSection("v-page"); const st = SS.st, ts = worldTeams();
  const by = r => ts.filter(t => (t.home || regionOf(t)) === r || (!REG_ORDER.includes(t.home || regionOf(t)) && r === "Outras"));
  const regs = [...REG_ORDER, "Outras"].filter(r => by(r).length);
  const val = t => st ? vrsPts(st, t.id) : teamOvr(t);
  el.innerHTML = `<div class="page-h"><div class="row sp"><div><h1>Equipes</h1><p class="mute">${ts.length} equipes${st ? ` na temporada ${st.year}, ordenadas pelo VRS` : ", ordenadas pela força no simulador"}.</p></div><a class="btn" href="#/criar">Criar equipe</a></div></div>
    ${regs.map(r => `<section class="sec"><h2>${esc(r === "Ásia" ? "Ásia-Pacífico" : r)} <span class="mute small">${by(r).length}</span></h2><div class="crest-grid">${by(r).sort((a, b) => val(b) - val(a)).map(t => `<a class="crest-card" href="#/equipe/${esc(t.id)}">${K.team(t.id, { link: false, short: true })}<span class="nm">${esc(t.name)}</span><span class="mute small">${st ? `ELO ${st.elo[t.id]}` : `OVR ${teamOvr(t)}`}</span></a>`).join("")}</div></section>`).join("")}
    <div class="sec">${crestPanel()}</div>`;
  bindCrests(el, () => rerender());
}
function renderJogadoresNew(el) {
  showSection("v-page"); const W = SD(), team = {};
  for (const t of Object.values(W.teams)) { for (const id of t.players) team[id] = t.id; for (const id of t.bench || []) team[id] = t.id; }
  const q = PL.q.trim().toLowerCase();
  const list = Object.values(W.players).filter(p => !p.retired && (!q || p.nick.toLowerCase().includes(q)) && (!PL.role || p.role === PL.role) && (!PL.team || team[p.id] === PL.team)
    && (!PL.region || PL.sub || (W.teams[team[p.id]] ? (W.teams[team[p.id]].home || regionOf(W.teams[team[p.id]])) === PL.region : CSMarket.bigOf(p.country) === PL.region)) && (!PL.sub || CSMarket.subOf(p.country) === PL.sub)).sort((a, b) => E.ovr(b) - E.ovr(a));
  const pages = Math.max(1, Math.ceil(list.length / PL_PAGE)); PL.page = Math.min(Math.max(1, PL.page), pages);
  const teams = worldTeams().sort((a, b) => a.name.localeCompare(b.name));
  el.innerHTML = `<div class="page-h"><h1>Jogadores</h1><p class="mute">${list.length} jogadores, do maior OVR para o menor.</p></div>
    <div class="row pl-filters"><label>Buscar<input id="pl-q" value="${esc(PL.q)}" placeholder="nick" autocomplete="off"></label>
      <label>Região<select id="pl-region"><option value="">todas</option>${REG_ORDER.map(r => `<option ${r === PL.region ? "selected" : ""}>${r}</option>`).join("")}</select></label>
      <label>Sub-região<select id="pl-sub"><option value="">todas</option>${CSMarket.subsOf(PL.region).map(r => `<option ${r === PL.sub ? "selected" : ""}>${esc(r)}</option>`).join("")}</select></label>
      <label>Função<select id="pl-role"><option value="">todas</option>${["AWPer", "Entry", "Rifler", "Lurker", "Suporte"].map(r => `<option ${r === PL.role ? "selected" : ""}>${r}</option>`).join("")}</select></label>
      <label>Equipe<select id="pl-team"><option value="">todas</option>${teams.map(t => `<option value="${esc(t.id)}" ${t.id === PL.team ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</select></label></div>
    <div class="scroll"><table class="table pl-table"><thead><tr><th>Jogador</th><th>Equipe</th><th>Função</th><th class="n">Idade</th><th class="n">OVR</th><th>Potencial</th></tr></thead><tbody>${list.slice((PL.page - 1) * PL_PAGE, PL.page * PL_PAGE).map(p => `<tr><td>${ccChip(p.country)} ${K.player(p.id)}${p.igl ? ' <span class="chip">IGL</span>' : ""}</td><td>${team[p.id] ? K.team(team[p.id]) : '<span class="mute">livre</span>'}</td><td>${esc(p.role)}</td><td class="n">${ageOf(p) ?? ""}</td><td class="n"><b>${E.ovr(p)}</b></td><td>${starsHtml(p)}</td></tr>`).join("") || `<tr><td colspan="6" class="mute">Ninguém com esse filtro.</td></tr>`}</tbody></table></div>
    ${K.pager(PL.page, pages, "data-pl-page")}`;
}
let PL_T = null;
const MUN_INPUT1 = (ev => { if (ev.target.id !== "pl-q") return; clearTimeout(PL_T); PL_T = setTimeout(() => { PL.q = ev.target.value; PL.page = 1; rerender(); const i = $("#pl-q"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200); });
const MUN_CHANGE2 = (ev => { const m = { "pl-region": "region", "pl-sub": "sub", "pl-role": "role", "pl-team": "team" }[ev.target.id]; if (!m) return; PL[m] = ev.target.value; if (m === "region") PL.sub = ""; PL.page = 1; rerender(); });
const MUN_CLICK3 = (ev => { const b = ev.target.closest && ev.target.closest("[data-pl-page]"); if (!b || b.disabled) return; PL.page = +b.dataset.plPage; rerender(); window.scrollTo(0, 0); });
// Página de equipe fora de temporada: elenco e mapas do banco.
function renderEquipeBase(el, id) {
  showSection("v-page"); const t = Tm(id);
  if (!t) { el.innerHTML = `<h1>Equipe não encontrada</h1>${K.empty("Essa equipe não existe no banco.", '<a class="btn" href="#/equipes">Ver equipes</a>')}`; return; }
  el.innerHTML = `<div class="page-h"><a class="crumb" href="#/equipes">Equipes</a><div class="team-head"><label class="crest-up" title="${crestOf(t) ? "Trocar o escudo" : "Enviar o escudo"}">${badge(t, "lg")}<input type="file" accept="image/*" id="tm-crest" hidden></label><div><h1>${esc(t.name)}</h1><p class="mute">${esc(vrsLabel(t))} · OVR ${teamOvr(t)}</p></div></div></div>
    <section class="sec"><h2>Elenco</h2><div class="scroll"><table class="table"><thead><tr><th>Jogador</th><th>Função</th><th class="n">Idade</th><th class="n">OVR</th><th>Potencial</th></tr></thead><tbody>${t.players.map(P).filter(Boolean).map(p => `<tr><td>${ccChip(p.country)} ${K.player(p.id)}${p.igl ? ' <span class="chip">IGL</span>' : ""}</td><td>${esc(p.role)}</td><td class="n">${ageOf(p) ?? ""}</td><td class="n"><b>${E.ovr(p)}</b></td><td>${starsHtml(p)}</td></tr>`).join("")}</tbody></table></div></section>
    <section class="sec"><h2>Mapas</h2>${mapPool(t)}</section>
    <div class="row sec"><a class="btn" href="#/criar" data-edit-team="${esc(t.id)}">Editar</a><button type="button" class="btn" data-use-a="${esc(t.id)}">Usar como A na partida</button><button type="button" class="btn" data-use-b="${esc(t.id)}">Usar como B na partida</button></div>`;
}
const MUN_CLICK4 = (ev => {
  const t = ev.target; if (!t.closest || !t.closest("#v-page")) return;
  const e1 = t.closest("[data-edit-team]"); if (e1) { C.team = e1.dataset.editTeam; return; }
  const u = t.closest("[data-use-a],[data-use-b]"); if (u) { const id = u.dataset.useA || u.dataset.useB; if (!playable(Tm(id))) return toast("Elenco incompleto."); M[u.dataset.useA ? "a" : "b"] = id; M.stage = "setup"; navigate("/partida"); }
});
const MUN_CHANGE5 = (async ev => {
  if (ev.target.id !== "tm-crest" || !ev.target.closest("#v-page")) return; const f = ev.target.files && ev.target.files[0]; if (!f) return;
  const t = Tm(currentRoute().params.id); if (!t) return;
  try { setCrest(t, await readCrest(f)); toast(`Escudo da ${t.name} salvo.`); rerender(); } catch (e) { toast(e.message); }
});
// Telas da temporada que mantêm o conteúdo de antes, já no visual novo.
function seasonPage(title, fn, note) {
  return el => { showSection("v-page"); if (!SS.st) { el.innerHTML = `<h1>${esc(title)}</h1>${K.empty("Comece uma temporada para ver esta tela.", '<a class="btn primary" href="#/inicio">Ir para o início</a>')}`; return; }
    el.innerHTML = `<div class="page-h"><h1>${esc(title)}</h1>${note ? `<p class="mute">${note}</p>` : ""}</div><div class="legacy">${fn(SS.st)}</div>`; };
}
const MUN_CLICK6 = (ev => {
  const t = ev.target; if (!t.closest || !t.closest("#v-page .legacy")) return;
  const b = t.closest("button"); if (!b) return;
  const grp = b.closest("#t-region, #t-rkmode, #aw-y, #t-mf");
  if (grp && grp.id === "t-region") { SS.region = b.dataset.v; return rerender(); }
  if (grp && grp.id === "t-rkmode") { SS.rkMode = b.dataset.v; return rerender(); }
  if (grp && grp.id === "aw-y") { AWS.y = +b.dataset.y; return rerender(); }
  if (b.dataset.ev) return navigate("/torneios/" + b.dataset.ev);
});
const MUN_CHANGE7 = (ev => { if (ev.target.id === "t-minmaps" && ev.target.closest("#v-page")) { SS.minMaps = Math.max(1, +ev.target.value || 1); rerender(); } });
// Eventos por tela: lista de jogadores (busca, filtros, páginas), equipe (editar, usar na partida, escudo) e as telas
// da temporada com conteúdo antigo (região, ranking, ano dos prêmios, mínimo de mapas).
const MUN_LEGACY = { click: MUN_CLICK6, change: MUN_CHANGE7 };
defineView("/equipes", renderEquipesNew, { title: "Equipes", section: "mundo" });
defineView("/jogadores", renderJogadoresNew, { title: "Jogadores", section: "mundo", on: { input: MUN_INPUT1, change: MUN_CHANGE2, click: MUN_CLICK3 } });
defineView("/equipe/:id", (el, p) => { if (SS.st) seasonView({ team: p.id, teamTab: p.aba || "visao" })(el, p); else renderEquipeBase(el, p.id); }, { title: "Equipe", section: "mundo",
  on: { click: [MUN_CLICK4, MUN_CLICK6], change: [MUN_CHANGE5, MUN_CHANGE7] } });
defineView("/ranking", seasonPage("Ranking", st => seasonRanking(st)), { title: "Ranking", section: "mundo", on: MUN_LEGACY });
defineView("/estatisticas", seasonPage("Estatísticas", st => seasonStats(st)), { title: "Estatísticas", section: "mundo", on: MUN_LEGACY });
defineView("/premios", seasonPage("Prêmios", st => seasonAwards(st)), { title: "Prêmios", section: "mundo", on: MUN_LEGACY });
defineView("/historico", seasonPage("Histórico", st => seasonHistory(st)), { title: "Histórico", section: "mundo", on: MUN_LEGACY });
defineView("/noticias", seasonPage("Notícias", st => seasonNews(st)), { title: "Notícias", section: "mundo", on: MUN_LEGACY });
})();
