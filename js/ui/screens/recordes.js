// Comparador de jogadores e Recordes / hall da fama.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const ATTR_LABEL = [["aim", "Mira"], ["reflexes", "Reflexo"], ["spray", "Spray"], ["hs", "Headshot"], ["awp", "AWP"], ["entry", "Entrada"], ["positioning", "Posicionamento"], ["gamesense", "Leitura de jogo"], ["utility", "Utilitária"], ["teamwork", "Trabalho em equipe"], ["clutch", "Clutch"], ["consistency", "Consistência"], ["composure", "Frieza"], ["leadership", "Liderança"], ["aggression", "Agressividade"]];
const r2 = x => x == null ? "—" : x.toFixed(2).replace(".", ",");
function simCareer(st, pid) {
  const c = (st.career || {})[pid] || {}, y = (st.pstats || {})[pid];
  const s = E.blankStats(); if (c.s) E.addStats(s, c.s); if (y) E.addStats(s, y.s);
  const maps = (c.maps || 0) + (y ? y.maps : 0);
  return { maps, d: maps ? E.derive(s) : null, titles: c.titles || 0, t1: c.t1 || 0, majors: c.majors || 0, mvps: c.mvps || 0, majorMvps: c.majorMvps || 0, top20: c.top20 || [] };
}
// ---------- Comparador ----------
function renderComparar(el, q) {
  showSection("v-page");
  const W = SD(), st = SS.st, P = W.players;
  const all = Object.values(P).filter(p => !p.ret).sort((a, b) => E.ovr(b) - E.ovr(a));
  const a = P[q.a], b = P[q.b];
  const pick = (k, cur) => `<label>${k === "a" ? "Jogador 1" : "Jogador 2"}<input list="cmp-list" id="cmp-${k}" value="${cur ? esc(cur.nick) : ""}" placeholder="nick"></label>`;
  let body = K.empty("Escolha dois jogadores para comparar.");
  if (a && b) {
    const row = (label, va, vb, num, fmt = x => x) => { const better = num && va !== vb && va != null && vb != null ? (va > vb ? 0 : 1) : -1; return `<tr><td class="mute">${label}</td><td class="n ${better === 0 ? "good" : ""}">${fmt(va)}</td><td class="n ${better === 1 ? "good" : ""}">${fmt(vb)}</td></tr>`; };
    const ca = st ? simCareer(st, a.id) : null, cb = st ? simCareer(st, b.id) : null;
    const ya = st && st.pstats[a.id] ? E.derive(st.pstats[a.id].s) : null, yb = st && st.pstats[b.id] ? E.derive(st.pstats[b.id].s) : null;
    const team = p => p.team && W.teams[p.team] ? K.team(p.team) : '<span class="mute">sem equipe</span>';
    const hist = p => ((p.dev && p.dev.hist) || []).map(h => h.o).join(" → ") || String(E.ovr(p));
    body = `<div class="scroll"><table class="table cmp sticky1"><thead><tr><th></th><th class="n">${K.player(a.id)}</th><th class="n">${K.player(b.id)}</th></tr></thead><tbody>
      <tr><td class="mute">Equipe</td><td class="n">${team(a)}</td><td class="n">${team(b)}</td></tr>
      <tr><td class="mute">Função e estilo</td><td class="n">${esc(a.role)}${a.igl ? " · IGL" : ""}<div class="mute small">${esc(a.style || "")}</div></td><td class="n">${esc(b.role)}${b.igl ? " · IGL" : ""}<div class="mute small">${esc(b.style || "")}</div></td></tr>
      ${row("Idade", ageOf(a), ageOf(b), false)}
      ${row("OVR", E.ovr(a), E.ovr(b), true)}
      <tr><td class="mute">Potencial</td><td class="n">${starsHtml(a)}</td><td class="n">${starsHtml(b)}</td></tr>
      <tr><td class="mute">Moral</td><td class="n">${moraleHtml(a)}</td><td class="n">${moraleHtml(b)}</td></tr>
      <tr><td class="mute">OVR por semestre</td><td class="n small">${hist(a)}</td><td class="n small">${hist(b)}</td></tr>
      <tr><th colspan="3">Atributos</th></tr>
      ${ATTR_LABEL.map(([k, l]) => row(l, a.attrs[k], b.attrs[k], true)).join("")}
      ${st ? `<tr><th colspan="3">No ano</th></tr>
      ${row("Mapas", st.pstats[a.id] ? st.pstats[a.id].maps : 0, st.pstats[b.id] ? st.pstats[b.id].maps : 0, true)}
      ${row("Rating", ya && ya.rating, yb && yb.rating, true, r2)}
      ${row("ADR", ya && Math.round(ya.adr * 10) / 10, yb && Math.round(yb.adr * 10) / 10, true, x => x == null ? "—" : String(x).replace(".", ","))}
      ${row("KAST", ya && Math.round(ya.kast * 10) / 10, yb && Math.round(yb.kast * 10) / 10, true, x => x == null ? "—" : String(x).replace(".", ",") + "%")}
      <tr><th colspan="3">Carreira no simulador</th></tr>
      ${row("Mapas", ca.maps, cb.maps, true)}
      ${row("Rating", ca.d && ca.d.rating, cb.d && cb.d.rating, true, r2)}
      ${row("Títulos", ca.titles, cb.titles, true)}
      ${row("Tier 1", ca.t1, cb.t1, true)}
      ${row("Majors", ca.majors, cb.majors, true)}
      ${row("MVPs", ca.mvps, cb.mvps, true)}
      ${row("Top 20 do ano", ca.top20.length, cb.top20.length, true)}` : ""}
    </tbody></table></div>`;
  }
  el.innerHTML = `<div class="page-h"><h1>Comparar jogadores</h1></div>
    <form class="row cmp-pick" onsubmit="return false">${pick("a", a)}${pick("b", b)}<button type="button" class="btn primary" id="cmp-go">Comparar</button></form>
    <datalist id="cmp-list">${all.map(p => `<option value="${esc(p.nick)}">`).join("")}</datalist>${body}`;
}
const REC_CLICK1 = (ev => {
  if (!ev.target.closest || !ev.target.closest("#cmp-go")) return;
  const P = SD().players, find = s => { const n = ($("#cmp-" + s).value || "").trim().toLowerCase(); return Object.values(P).filter(p => p.nick.toLowerCase() === n).sort((x, y) => (x.ret ? 1 : 0) - (y.ret ? 1 : 0))[0]; };
  const a = find("a"), b = find("b");
  if (!a || !b) return toast("Não achei um dos jogadores. Escolha pela lista.");
  navigate(`/comparar?a=${encodeURIComponent(a.id)}&b=${encodeURIComponent(b.id)}`);
});
// ---------- Recordes e hall da fama ----------
// Quem disputa a vaga na rotação (votação na virada) e o resultado da última votação.
function mapVoteNote(st, mp) {
  const W = SD(), mapN = id => (mapById(id) || { name: id }).name, out = [];
  if (mp.cands && mp.cands.length > 1) out.push(`Na virada, as equipes votam o mapa que entra: <b>${esc(mapN(mp.cands[0]))}</b> ou <b>${esc(mapN(mp.cands[1]))}</b>. O voto da campeã do Major vale dois.`);
  const v = (st.mapVotes || [])[st.mapVotes ? st.mapVotes.length - 1 : -1];
  if (v) {
    const lose = v.cands.find(m => m !== v.win);
    out.push(`Última votação (${v.y} · ${v.s}º sem.): ${esc(mapN(v.win))} ${v.votes[v.win]} × ${v.votes[lose]} ${esc(mapN(lose))}${v.major && W.teams[v.major] ? `. ${K.team(v.major)}, campeã do Major, votou na ${esc(mapN(v.by[v.major]))}` : ""}.`);
  }
  return out.length ? `<p class="mute small" style="margin:10px 0 0">${out.join("<br>")}</p>` : "";
}
function renderRecordes(el) {
  showSection("v-page");
  const st = SS.st;
  if (!st) { el.innerHTML = `<h1>Recordes</h1>${K.empty("Comece uma temporada para ver os recordes.", '<a class="btn primary" href="#/inicio">Ir para o início</a>')}`; return; }
  const W = SD(), R = st.records || {}, mapN = id => (mapById(id) || { name: id }).name, when = x => `${x.y} · ${x.s}º sem.`;
  const rec = [];
  if (R.mapRating) rec.push(["Maior rating num mapa", `<b>${r2(R.mapRating.r)}</b> · ${K.player(R.mapRating.pid)} (${tname(R.mapRating.team)}) na ${esc(mapN(R.mapRating.map))} contra a ${tname(R.mapRating.opp)}`, `${esc(R.mapRating.ev)} · ${when(R.mapRating)}`]);
  if (R.mapKills) rec.push(["Mais abates num mapa", `<b>${R.mapKills.k}</b> (${R.mapKills.k}-${R.mapKills.d}) · ${K.player(R.mapKills.pid)} na ${esc(mapN(R.mapKills.map))}`, `${esc(R.mapKills.ev)} · ${when(R.mapKills)}`]);
  if (R.streak) rec.push(["Maior sequência de séries invicta", `<b>${R.streak.n}</b> · ${K.team(R.streak.team)}`, when(R.streak)]);
  if (R.upset) rec.push(["Maior zebra", `<b>${R.upset.gap}</b> pontos de diferença na força em jogo · ${K.team(R.upset.win)} sobre ${K.team(R.upset.lose)}`, `${esc(R.upset.ev)} · ${when(R.upset)}`]);
  const C = Object.entries(st.career || {}).filter(([pid]) => W.players[pid]);
  const top = (f, n = 10) => C.map(([pid, c]) => ({ pid, v: f(c) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, n);
  const list = (title, rows, fmt = v => v) => `<div class="panel"><h3 style="margin-bottom:6px">${title}</h3>${rows.length ? `<table class="table"><tbody>${rows.map((x, i) => `<tr><td class="n mute">${i + 1}</td><td>${K.player(x.pid)}${W.players[x.pid].ret ? ' <span class="mute small">aposentado</span>' : ""}</td><td class="n"><b>${fmt(x.v)}</b></td></tr>`).join("")}</tbody></table>` : '<p class="mute small">Ainda ninguém.</p>'}</div>`;
  const teamTitles = st.teams.concat(Object.keys(st.titles || {})).filter((x, i, a) => a.indexOf(x) === i).map(id => ({ id, n: (st.titles[id] || []).filter(t => !CSRules.T(t.tier).quiet).length, mj: (st.titles[id] || []).filter(t => CSRules.isMajor(t.tier)).length })).filter(x => x.n).sort((a, b) => b.mj - a.mj || b.n - a.n).slice(0, 10);
  const hof = [...(st.hof || [])].sort((a, b) => b.score - a.score);
  const mp = S.mapPlays(st); let mpTot = mp.rows.reduce((x, r) => x + r.n, 0); if (!mpTot) mp.out = null; const mpMax = Math.max(1, ...mp.rows.map(r => r.n));
  const mapsSec = `<section class="sec" id="mapas-semestre"><h2>Mapas do semestre</h2><p class="mute small" style="margin:0 0 10px">${st.year} · ${st.sem}º semestre, ${mpTot ? `${mpTot} mapas jogados. Na virada sai da rotação o menos jogado.` : "Nenhum mapa registrado neste semestre ainda. Se a virada chegar assim, o mapa que sai é sorteado."}</p>
    <table class="table mp-tbl"><tbody>${mp.rows.map(r => `<tr><td>${esc(mapN(r.id))}${r.id === mp.out ? ' <span class="mute small mp-out">sai na virada se continuar assim</span>' : ""}</td><td class="mp-bar"><div class="bar"><i style="width:${Math.round(r.n / mpMax * 100)}%;background:${r.id === mp.out ? "var(--bad)" : "var(--ct)"}"></i></div></td><td class="n"><b>${r.n}</b></td><td class="n mute small">${mpTot ? Math.round(r.n / mpTot * 100) : 0}%</td></tr>`).join("")}</tbody></table>${mapVoteNote(st, mp)}</section>`;
  el.innerHTML = `<div class="page-h"><h1>Recordes e hall da fama</h1><p class="mute">Desde o começo da temporada no simulador.</p></div>
    <section class="sec"><h2>Recordes</h2>${rec.length ? `<table class="table rec-tbl"><tbody>${rec.map(r => `<tr><td class="mute">${r[0]}</td><td>${r[1]}</td><td class="mute small">${r[2]}</td></tr>`).join("")}</tbody></table>` : K.empty("Os recordes aparecem depois dos primeiros jogos.")}</section>
    ${mapsSec}
    <section class="sec"><h2>Hall da fama</h2>${hof.length ? `<div class="scroll"><table class="table"><thead><tr><th>Jogador</th><th>Aposentou</th><th class="n">Majors</th><th class="n">Títulos</th><th class="n">MVPs</th><th class="n">Top 20</th></tr></thead><tbody>${hof.map(h => `<tr><td>${ccChip(h.country)} ${K.player(h.pid)}</td><td class="small">${h.y} · ${h.s}º sem., aos ${h.age}</td><td class="n">${h.majors}</td><td class="n">${h.titles}</td><td class="n">${h.mvps}</td><td class="n">${h.top20}</td></tr>`).join("")}</tbody></table></div>` : K.empty("Ninguém ainda. Entra quem se aposenta com uma carreira de destaque: Majors, títulos de tier 1, MVPs, presença no top 20 do ano e OVR de elite.")}</section>
    <section class="sec"><h2>Mais vitoriosos</h2><div class="grid2">
      ${list("Majors", top(c => c.majors))}${list("Títulos", top(c => c.titles))}${list("MVPs", top(c => c.mvps))}
      ${list("Rating na carreira (100+ mapas)", C.map(([pid]) => ({ pid, c: simCareer(st, pid) })).filter(x => x.c.maps >= 100).map(x => ({ pid: x.pid, v: x.c.d.rating })).sort((a, b) => b.v - a.v).slice(0, 10), r2)}
      <div class="panel"><h3 style="margin-bottom:6px">Equipes com mais títulos</h3>${teamTitles.length ? `<table class="table"><tbody>${teamTitles.map((x, i) => `<tr><td class="n mute">${i + 1}</td><td>${K.team(x.id)}</td><td class="n"><b>${x.n}</b></td><td class="mute small">${x.mj ? `${x.mj} Major${x.mj > 1 ? "s" : ""}` : ""}</td></tr>`).join("")}</tbody></table>` : '<p class="mute small">Ainda ninguém.</p>'}</div>
    </div></section>`;
}
defineView("/comparar", renderComparar, { title: "Comparar jogadores", section: "mundo", on: { click: REC_CLICK1 } });
defineView("/recordes", renderRecordes, { title: "Recordes", section: "mundo" });
  Object.assign(window, { simCareer });   // usados por outras telas
})();
