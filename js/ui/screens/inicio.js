// Início: jogos da semana agrupados por torneio e fase, o que vem na semana seguinte, ranking e últimas matérias.
// Sem temporada: boas-vindas.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
// Cenário da temporada nova: "atual" (a base como está), "zero" (cenário fictício do começo, ver docs/CENARIO.md) ou
// "franquia" (ligas com vagas fixas e VPC, ver js/core/league.js).
const WEL = { cen: "atual" };
function welcome(el) {
  const zero = WEL.cen === "zero";
  el.innerHTML = `<div class="welcome"><h1>Comece uma temporada</h1>
    <div class="seg" id="t-cen" style="margin-bottom:12px">${[["atual", "Cenário atual"], ["zero", "Do zero"], ["franquia", "Franquia"]].map(([k, l]) => `<button type="button" data-cen="${k}" aria-pressed="${WEL.cen === k}">${l}</button>`).join("")}</div>
    ${zero ? `<p>O cenário começa pequeno: 40 organizações reais da época (NiP, M19, mTw, X3, g3nerationX...) com jogadores fictícios, Europa e Américas de igual para igual. As outras surgem perto do ano real: fnatic por volta de 2005, Natus Vincere em 2010, Astralis em 2016. O público e o dinheiro de cada região crescem com os resultados dela, as organizadoras de campeonatos nascem, crescem ou fecham conforme a conta fecha, e o tamanho do circuito acompanha. O jogo começa no CS 1.6 e passa por CS: Source, CS:GO e CS2 perto dos anos reais; o primeiro Major pode surgir do Source em diante.</p>`
    : WEL.cen === "franquia" ? `<p>O circuito vira franquia: 62 organizações com vaga fixa em 8 ligas regionais e mais 44 no VPC, a segunda divisão, que disputam a entrada nas ligas.</p>`
    : `<p>Você acompanha um circuito de 88 equipes por semestres de 26 semanas, com torneios de três tiers, RMRs e um Major no fim.</p>`}
    <p>Simule jogo a jogo ou semanas inteiras, veja as chaves de cada torneio e, se quiser, gerencie equipes no mercado.</p>
    <p>Tudo fica salvo neste navegador, e você leva o save para outro lugar com um arquivo.</p>
    <div class="row welcome-acts"><button type="button" class="btn primary" id="t-start">Começar temporada</button>
      <a class="btn" href="#/regras">Regras da temporada</a>
      <label class="btn" style="cursor:pointer">Carregar save<input type="file" id="home-load" accept=".cssim,.json" hidden></label></div>
    <details class="welcome-opts"><summary>Opções</summary><div class="row" style="align-items:flex-end;margin-top:10px">
      <label>Ano inicial<input type="number" id="t-year" value="${zero ? 2001 : 2027}" min="2000" max="2100" style="width:110px"></label>
      <label>Semente (opcional)<input type="text" id="t-seed" inputmode="numeric" placeholder="aleatória" style="width:150px"></label></div></details>
    <p class="mute small">${rgStartRules() ? `Regras personalizadas: ${esc(rgSummary(rgLoadDraft()))}.` : zero ? "Regras do começo: MR15, sem Major e a pool clássica. O calendário sai das organizadoras: no começo, ESA e MLG fazem um tier 1 cada, CTC e Pulse um tier 2." : "Regras padrão: MR12, calendário completo e Major com três fases suíças."}</p>
    <p class="mute small" id="home-msg"></p></div>`;
}
function startSeason() {
  const y = +$("#t-year").value || 2027, sd = $("#t-seed").value.replace(/\D/g, "");
  const raw = rgRawDraft(), bad = raw ? rgErrors(rgKeep(raw)) : [];
  if (bad.length) { toast(`O formato do ${bad.join(", ")} não fecha. Corrija nas regras antes de começar.`); go("regras"); return; }
  SS.st = S.newSeason(db, y, sd ? +sd : undefined, rgStartRules(), { cenario: WEL.cen });
  // A base já vem com as correções de OVR: a temporada nova nasce marcada para não receber o ajuste de novo.
  SS.st.ovrFix1 = true; SS.st.ovrFixB = Math.max(1, ...Object.values(CS_DATA.ovrFix || {}).map(f => f[2] || 1)); SS.st.ovrRepair1 = true;
  scheduleSave(); rerender();
}
// Jogos de uma semana: [{ e, phases: [{ label, games: [{ slot, c }] }] }], na ordem dos torneios.
function weekGames(st, w) {
  const out = [];
  for (const e of st.events) {
    if (CSRules.T(e).quiet) continue;   // VPC da franquia: em segundo plano, só na aba de torneios
    const phases = [];
    for (const r of e.rounds || []) {
      if (r.wk !== w) continue;
      for (const slot of r.list) {
        const label = CSFormats.phaseLabel(e, slot, r.label, r);
        let ph = phases.find(p => p.label === label); if (!ph) phases.push(ph = { label, games: [] });
        ph.games.push({ slot, c: slot.idx != null ? e.series[slot.idx] : null });
      }
    }
    if (phases.length || (e.phases || []).some(p => p.week === w)) out.push({ e, phases });
  }
  const rank = { major: 0, rmr: 1, t1: 2, t2: 3, t3: 4, t4: 4.5, league: 5, qual: 9 };
  return out.sort((a, b) => (rank[a.e.tier] ?? 6) - (rank[b.e.tier] ?? 6));
}
function gameRow(e, { slot, c }) {
  const st = SS.st, pk = LIVE.peek, busy = SS.busy || isSimBusy(), next = !busy && !c && pk && pk.ev === e.id && pk.a === slot.a && pk.b === slot.b;
  const w = c && c.w[0] !== c.w[1] ? (c.w[0] > c.w[1] ? 0 : 1) : -1;
  let elo = "";
  if (!c && vrsPts(st, slot.a) != null && vrsPts(st, slot.b) != null) elo = `${vrsPts(st, slot.a)} <span class="mute">VRS</span> ${vrsPts(st, slot.b)}`;   // pontos no ranking antes do jogo
  const sc = c ? `<span class="sc">${c.w[0]}<span class="mute">–</span>${c.w[1]}</span>` : `<span class="sc pend">MD${slot.bo}</span>`;
  const maps = c ? `<span class="g-maps">${c.maps.map(m => `${esc(mapById(m.m).name)} ${m.s[0]}–${m.s[1]}`).join(" · ")}</span>` : next ? `<span class="nextg">Próximo jogo</span><button type="button" class="btn sm primary" data-watch>Assistir ao vivo</button>` : "";
  return `<div class="g ${c ? "done" : "pend"}${next ? " next" : ""}"${c ? ` data-ser="${slot.idx}" data-ev="${esc(e.id)}" role="button" tabindex="0"` : ""}>
    <span class="ga ${w === 0 ? "w" : w === 1 ? "l" : ""}">${K.team(slot.a, { link: false })}</span>${sc}<span class="gb ${w === 1 ? "w" : w === 0 ? "l" : ""}">${K.team(slot.b, { link: false })}</span>
    <span class="gx"><span class="elo">${elo}</span>${maps}</span></div>`;
}
// Participantes de um torneio que ainda não sorteou os confrontos (siglas/escudos com link).
function teamChips(ids) { return `<div class="wk-teams">${ids.map(id => K.team(id, { short: true })).join("")}</div>`; }
// Desfalques já anunciados (visto negado na semana anterior ao evento).
function visaNotes(e) {
  const l = Object.entries(e.visa || {}).flatMap(([tid, v]) => v.map(m => ({ tid, ...m })));
  if (!l.length) return "";
  return `<ul class="wk-abs">${l.map(m => `<li>${K.team(m.tid)} sem ${K.player(m.pid)} (visto negado)${m.inn ? `: ${K.player(m.inn)} ${m.bench ? "sobe do banco" : "joga como stand-in"}` : ""}</li>`).join("")}</ul>`;
}
function waitText(e) {
  if (e.teams && e.teams.length) return `${e.teams.length} equipes${e.qslots ? ` · mais ${Math.max(0, (e.size || 0) - e.teams.length)} vagas pelos classificatórios` : ""}. Os confrontos aparecem quando a rodada começar.`;
  return e.block ? "As vagas saem dos classificatórios." : "Os participantes saem quando o torneio começar.";
}
function eventBlock({ e, phases }) {
  const wait = !phases.length;
  return `<div class="wk-ev"><div class="wk-h"><a href="#/torneios/${esc(e.id)}">${esc(e.name)}</a> ${K.tier(e.tier)}</div>
    ${wait ? `<p class="mute small wk-wait">${esc(waitText(e))}</p>${e.teams && e.teams.length ? teamChips(e.teams) : ""}${visaNotes(e)}`
      : phases.map(p => `<div class="wk-ph">${esc(p.label)}</div><div class="wk-gs">${p.games.map(g => gameRow(e, g)).join("")}</div>`).join("")}</div>`;
}
// Próxima semana: torneios principais que jogam na semana seguinte, com participantes e desfalques anunciados.
function nextWeek(st, w) {
  if (w >= SEMW) return "";
  const evs = st.events.filter(e => CSRules.T(e).listed && !CSRules.T(e).quiet && (e.phases || []).some(p => p.week === w + 1));
  if (!evs.length) return "";
  const rank = { major: 0, rmr: 1, t1: 2, t2: 3, t3: 4, t4: 4.5, league: 5 };
  evs.sort((a, b) => (rank[a.tier] ?? 6) - (rank[b.tier] ?? 6));
  const [d0, d1] = S.weekDates(st.year, st.sem, w + 1);
  return `<section class="wk-next"><div class="row sp"><h2>Semana que vem</h2><span class="mute small">Semana ${w + 1} · ${fmtDay(d0)} a ${fmtDay(d1)}</span></div>
    ${evs.map(e => {
      const starts = Math.min(...e.phases.map(p => p.week)) === w + 1;
      const info = [e.city, e.prize ? fmt$(e.prize) : "", starts ? "começa" : "continua"].filter(Boolean).join(" · ");
      return `<div class="wk-ev"><div class="wk-h"><a href="#/torneios/${esc(e.id)}">${esc(e.name)}</a> ${K.tier(e.tier)}<span class="mute small wk-info">${esc(info)}</span></div>
        ${starts ? `${e.teams && e.teams.length ? teamChips(e.teams) : `<p class="mute small wk-wait">${esc(waitText(e))}</p>`}${visaNotes(e)}` : ""}</div>`;
    }).join("")}</section>`;
}
// Franquia: tabela da liga ao lado dos jogos. Liga escolhida no seletor; senão a da equipe gerida; senão a do próximo
// jogo visível ou a do primeiro jogo de liga da semana. O VPC (quiet) fica de fora.
const HLG = { lg: null };
const ligaEvOf = (st, lg) => st.events.find(e => e.tier === "liga" && e.kind === "liga" && e.lg === lg);
function homeLg(st, groups) {
  const L = CSLeague.LEAGUES, ok = lg => !!(lg && L[lg] && st.fr.lg[lg]);
  if (ok(HLG.lg)) return HLG.lg;
  const mine = Object.keys((st.gm && st.gm.teams) || {}).map(id => st.events.find(e => e.tier === "liga" && e.kind === "liga" && e.teams.includes(id))).find(Boolean);
  if (mine) return mine.lg;
  const pk = LIVE.peek && st.events.find(e => e.id === LIVE.peek.ev);
  if (pk && pk.tier === "liga" && ok(pk.lg)) return pk.lg;
  const g = groups.find(x => x.e.tier === "liga" && ok(x.e.lg));
  return g ? g.e.lg : Object.keys(L).find(ok);
}
// Na semana da copa, dos playoffs, da Premier Cup ou do Major, a chave do evento no lugar da tabela (quando a chave já existe).
// Na semana 23, a tabela do Last Chance da liga.
function ligaSide(st, w, groups) {
  const L = CSLeague.LEAGUES, lg = homeLg(st, groups); if (!lg) return "";
  const ev = ligaEvOf(st, lg), plays = e => (e.phases || []).some(p => p.week === w);
  const cand = ev && plays(ev) ? [] : st.events.filter(e => plays(e) && ((e.tier === "liga" && e.lg === lg && e.kind !== "liga") || e.tier === "msi" || e.tier === "major"));
  const ko = cand.map(e => ({ e, secs: CSFormats.layoutEvent(e, st).sections.filter(s => s.tab === "playoffs") })).find(x => x.secs.length);
  const link = (e, t) => e ? `<a href="#/torneios/${esc(e.id)}">${esc(t)}</a>` : esc(t);
  const sel = `<select id="home-lg" aria-label="Liga da tabela">${Object.keys(L).filter(k => st.fr.lg[k]).map(k => `<option value="${esc(k)}" title="${esc(L[k].full)}"${k === lg ? " selected" : ""}>${esc(L[k].name)}</option>`).join("")}</select>`;
  const lc = !ko && cand.find(e => e.kind === "lc" && e.lg === lg && !e.cancelled), top = ko ? ko.e : lc;
  const body = ko ? renderLayout({ sections: ko.secs }, ko.e.id)
    : lc ? ligaTableHtml(CSFormats.ligaRows(lc, lc.teams.length ? null : CSLeague.lastChance(st, st.db, lg).teams, st), { compact: true, turno: false, lc: CSFormats.lcText(lc, st) })
    : ligaTableHtml(CSFormats.ligaRows(ev, st.fr.lg[lg].slots, st), { compact: true, legend: true, lc: CSFormats.lcText(ev || { tier: "liga", kind: "liga", lg }, st) });
  return `<div class="home-lg${lc ? " home-lc" : ""}" data-lg="${esc(lg)}"><div class="row sp"><h2 title="${esc(top ? top.name : L[lg].full)}">${top ? link(top, top.short || top.name) : link(ev, L[lg].name)}</h2>${sel}</div>${body}</div>`;
}
function rankSide(st) {
  const ids = S.rankBoard(st, SD()).slice(0, 20);
  return `<div class="rank-side"><div class="row sp"><h2>Ranking</h2><a href="#/ranking">Ranking completo</a></div>
    <table class="table compact"><thead><tr><th class="n">#</th><th>Equipe</th><th class="n">VRS</th><th class="n">Semana</th></tr></thead><tbody>${ids.map((id, i) => {
      const h = vrsHist(st, id), d = h.length >= 2 ? h[h.length - 1] - h[h.length - 2] : 0;
      return `<tr><td class="n">${i + 1}</td><td>${K.team(id)}</td><td class="n">${vrsPts(st, id)}</td><td class="n">${K.elo(d)}</td></tr>`; }).join("")}</tbody></table></div>`;
}
function newsSide(st) {
  const l = [...(st.press || [])].reverse().slice(0, 3);
  return `<div class="news-side"><div class="row sp"><h2>Notícias</h2><a href="#/noticias">Todas as notícias</a></div>${l.length ? l.map(a => pressCard(a, false)).join("") : K.empty("As matérias saem ao fim de cada bloco de torneios.")}</div>`;
}
function renderInicio(el) {
  showSection("v-page");
  const st = SS.st; if (!st) return welcome(el);
  if (!SS.busy && !isSimBusy()) autoStartWeek(st);   // abre a semana para mostrar os jogos a jogar
  const held = SS.hold != null && !LIVE.gen, w = held ? SS.hold : Math.min(st.week, SEMW), ended = st.week > SEMW && !LIVE.gen;
  const pre = st.week === 0 && !LIVE.gen && !held;   // semana 0: pré-temporada
  const first = pre ? st.events.filter(e => CSRules.T(e).listed && !CSRules.T(e).quiet && e.phases.some(p => p.week === 1)).map(e => e.name) : [];
  const [d0, d1] = S.weekDates(st.year, st.sem, w);
  const groups = weekGames(st, w), main = groups.filter(x => CSRules.T(x.e).listed), quals = groups.filter(x => !CSRules.T(x.e).listed);
  const nq = quals.reduce((a, x) => a + x.phases.reduce((b, p) => b + p.games.length, 0), 0);
  const nxt = pre || ended ? "" : nextWeek(st, w);
  const pend = st.gm && st.gm.inbox ? st.gm.inbox.filter(o => o.status === "pendente").length : 0;
  // Semana 0: equipe gerida com menos de 5 ninguém completa; o aviso fica no painel da pré-temporada.
  const short = pre && st.gm && st.gm.teams ? Object.keys(st.gm.teams).map(id => SD().teams[id]).filter(t => t && t.players.length < 5) : [];
  const shortHtml = short.map(t => `<p class="warn">${esc(CSMarket.GM.shortMsg(t, t.players.length))}</p>`).join("");
  el.innerHTML = `<div class="home-head"><h1>Temporada ${st.year} · ${st.sem}º semestre</h1>
      <p class="mute">${pre ? `Pré-temporada (semana 0) · ${fmtDay(d0)} a ${fmtDay(d1)}` : ended ? `Semestre encerrado. A janela de transferências está aberta: faça as mudanças na Gestão e use "Encerrar semestre" para ver o resumo e abrir o próximo.${pend ? ` ${pend} proposta${pend > 1 ? "s" : ""} em aberto.` : ""}` : `Semana ${w} de 26 · ${fmtDay(d0)} a ${fmtDay(d1)}${held ? " · encerrada" : ""}`}</p></div>
    <div class="home">
      <div class="home-main">${pre ? `<div class="panel pre-week"><h2>Semana 0: pré-temporada</h2>${shortHtml}<p>A rotina de fim de semestre já rodou: evolução, aposentadorias, base, contratos e o calendário novo. As contratações continuam liberadas nesta semana, para você ajustar o elenco na <a href="#/gestao">Gestão</a> e no <a href="#/mercado">Mercado</a>. As equipes da IA também fecham os buracos que a virada deixou.${pend ? ` ${pend} proposta${pend > 1 ? "s" : ""} em aberto.` : ""}</p><p class="mute">Avançar a semana começa o semestre${first.length ? `: na semana 1 tem ${esc(first.slice(0, 3).join(", "))}${first.length > 3 ? " e mais" : ""}` : ""}.</p></div>` : main.length ? main.map(eventBlock).join("") : K.empty(ended ? "Nenhum jogo: o semestre acabou." : "Nenhum torneio principal nesta semana.")}
        ${nxt}
        ${quals.length ? `<details class="wk-quals"${main.length || nxt ? "" : " open"}><summary>Classificatórios desta semana <span class="mute">${quals.length} chaves · ${nq} jogos</span></summary>${quals.map(eventBlock).join("")}</details>` : ""}
      </div>
      <aside class="home-side">${st.fr ? ligaSide(st, w, main) : ""}${rankSide(st)}${newsSide(st)}</aside>
    </div>
    <div class="row home-foot"><button type="button" class="btn sm" id="t-save">Baixar save</button><button type="button" class="btn sm" id="t-reset">Apagar temporada e começar outra</button></div>`;
}
const INI_CLICK1 = (ev => {
  const t = ev.target; if (!t.closest || !t.closest("#v-page")) return;
  if (t.closest("#t-start")) return startSeason();
  const cen = t.closest("[data-cen]"); if (cen) { WEL.cen = cen.dataset.cen; return rerender(); }
  if (t.closest("[data-watch]")) { if (SS.busy || isSimBusy()) return; stepGame(); scheduleSave(); if (LIVE.last) openSeries(LIVE.last.ev, LIVE.last.idx, true); return; }
  if (t.closest("#t-save")) return exportSave().catch(e => toast("Não foi possível exportar: " + e.message));
  const rs = t.closest("#t-reset");
  if (rs) { if (!rs.dataset.sure) { rs.dataset.sure = 1; rs.textContent = "Clique de novo para apagar a temporada"; return; } SS.st = null; cancelSaves(); PERSIST.off = false; store.remove(SKEY); LIVE.gen = null; LIVE.snap = null; LIVE.peek = null; rerender(); return; }
});
const INI_KEYDOWN2 = (ev => { if (ev.key !== "Enter" || !ev.target.matches || !ev.target.matches("#v-page [data-ser]")) return; openSeries(ev.target.dataset.ev, +ev.target.dataset.ser); });
// Linha de série (gameRow): clicar abre o box score. Usada aqui e na aba de jogos do torneio.
const seriesRowClick = ev => { const t = ev.target, g = t.closest && t.closest("#v-page [data-ser]"); if (g && !t.closest("a")) openSeries(g.dataset.ev, +g.dataset.ser); };
const INI_CHANGE3 = (async ev => {
  if (ev.target.id === "home-lg") { HLG.lg = ev.target.value; return rerender(); }
  if (ev.target.id !== "home-load") return; const f = ev.target.files && ev.target.files[0]; if (!f) return;
  try { const x = await readSaveFile(f); importSave(x); } catch (e) { const m = $("#home-msg"); if (m) m.textContent = e.message; }
});
defineView("/inicio", renderInicio, { title: "Início", section: "inicio", on: { click: [INI_CLICK1, seriesRowClick], change: INI_CHANGE3, keydown: INI_KEYDOWN2 } });
  Object.assign(window, { gameRow, WEL, HLG, SERIES_ROW_ON: { click: seriesRowClick, keydown: INI_KEYDOWN2 } });   // usados por outras telas
})();
