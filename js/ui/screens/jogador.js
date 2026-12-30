// Página do jogador. Abas: visão geral (forma torneio a torneio, números do ano, últimas séries, contrato e prêmios),
// estatísticas (do ano ou da carreira, com o percentil entre quem jogou 20 mapas ou mais no ano), atributos (com a
// média dos titulares da mesma função, evolução do OVR e idiomas) e carreira (títulos, prêmios, movimentações e
// mercado). Sem temporada: cabeçalho, atributos e o que ele jogou nas partidas salvas, com o botão de editar.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const JOG = { stat: "ano" };
const PL_POS = ["Campeão", "Vice", "Semifinal", "Quartas de final", "Fora do top 8"];
const PL_POSS = ["1º", "2º", "3º-4º", "5º-8º", "–"];
const plRating = r => r >= 1.1 ? "up" : r < 0.9 ? "down" : "";

// Torneios do jogador em ordem: o histórico guardado (st.pev) e, em saves antigos, o que o ano atual tem (st.yrEv).
// Cada item: [ano, semestre, id, nome, tier, equipe, mapas, rating, colocação, nome curto].
function plEvents(st, pid) {
  const l = st.pev && st.pev[pid] ? st.pev[pid].slice() : [];
  const have = new Set(l.map(x => x[2]));
  for (const ev of st.yrEv || []) { const x = ev.pl[pid]; if (x && !have.has(ev.id)) l.push([ev.y, ev.s, ev.id, ev.n, ev.t, x[2], x[0], x[1], x[3], ev.n]); }
  return l.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(-16);
}

// Forma torneio a torneio: uma coluna por evento, altura pelo rating, linha tracejada no 1,00.
function plForm(st, evs) {
  if (!evs.length) return K.empty("Ainda não jogou um torneio que tenha terminado. A forma aparece aqui, um torneio por coluna.");
  const lo = 0.6, hi = 1.5, H = 112, y = r => Math.round((Math.min(hi, Math.max(lo, r)) - lo) / (hi - lo) * H);
  const live = new Set(st.events.map(e => e.id));
  let prev = "";
  return `<div class="pl-form" style="--h:${H}px;--base:${y(1)}px">${evs.map(x => {
    const [yy, ss, id, name, , team, maps, r, pos, short] = x, sem = `${yy} · ${ss}º sem.`;
    const tip = `${name}: ${ST(team) ? ST(team).name : team}, ${maps} mapas, rating ${f2(r)}, ${PL_POS[pos].toLowerCase()}`;
    const head = sem !== prev ? sem : ""; prev = sem;
    const tag = live.has(id) ? "a" : "div";
    return `<${tag} class="pl-ev${pos === 0 ? " pl-champ" : ""}${head ? " pl-first" : ""}"${tag === "a" ? ` href="#/torneios/${esc(id)}"` : ""} title="${esc(tip)}">
      <span class="pl-sem">${esc(head)}</span><span class="pl-r ${plRating(r)}">${f2(r)}</span>
      <span class="pl-col"><i class="${plRating(r)}" style="height:${y(r)}px"></i></span>
      <span class="pl-pos">${PL_POSS[pos]}</span>${ST(team) ? K.team(team, { short: true, link: false }) : ""}<span class="pl-nm">${esc(short)}</span></${tag}>`;
  }).join("")}</div>`;
}

// Últimas séries do semestre (as de semestres anteriores não ficam guardadas).
function plSeries(st, pid, n) {
  const out = [];
  for (const e of st.events) (e.series || []).forEach((c, i) => {
    const side = c.ro[0].includes(pid) ? 0 : c.ro[1].includes(pid) ? 1 : -1;
    if (side >= 0 && c.w) out.push({ e, c, i, side });
  });
  out.sort((a, b) => b.c.wk - a.c.wk || b.i - a.i);
  if (!out.length) return K.empty("Nenhuma série neste semestre ainda.");
  return `<div class="scroll"><table class="table pl-series"><thead><tr><th>Sem.</th><th>Adversário</th><th>Resultado</th><th>Mapas</th><th>Torneio</th></tr></thead><tbody>${out.slice(0, n).map(({ e, c, i, side }) => {
    const opp = side ? c.a : c.b, won = c.w[side] > c.w[1 - side];
    const maps = c.maps.map(m => { const a = m.s[side], b = m.s[1 - side]; return `<span class="${a > b ? "" : "mute"}">${esc(mapName(m.m))} ${a}-${b}</span>`; }).join(" ");
    return `<tr><td class="mute">${c.wk}</td><td>${K.team(opp)}</td><td><button type="button" class="btn sm ${won ? "pl-w" : "pl-l"}" data-pl-series="${esc(e.id)}:${i}" title="Ver a série">${won ? "V" : "D"} ${c.w[side]}-${c.w[1 - side]}</button></td><td class="small">${maps}</td><td class="small"><a href="#/torneios/${esc(e.id)}">${esc(e.short || e.name)}</a> <span class="mute">${esc(c.stage || "")}</span></td></tr>`;
  }).join("")}</tbody></table></div>`;
}
const mapName = id => { const m = MAPS_ALL.find(x => x.id === id); return m ? m.name : id; };

// Números: soma do ano (pstats) ou da carreira no simulador (arquivo dos anos + ano atual).
function plStats(st, pid, mode) {
  if (mode === "carreira") { const c = simCareer(st, pid); if (!c.maps) return null; const s = E.blankStats(); const a = (st.career || {})[pid]; if (a && a.s) E.addStats(s, a.s); const y = st.pstats[pid]; if (y) E.addStats(s, y.s); return { s, maps: c.maps }; }
  const y = st.pstats[pid]; return y && y.maps ? { s: y.s, maps: y.maps } : null;
}
const PL_METRICS = [
  ["Rating 3.0", (d) => d.rating, f2, 1],
  ["Abates por round", (d) => d.kpr, f2, 1],
  ["Mortes por round", (d) => d.dpr, f2, -1],
  ["Dano por round (ADR)", (d) => d.adr, f1, 1],
  ["KAST", (d) => d.kast, x => f1(x) + "%", 1],
  ["Impacto", (d) => d.impact, f2, 1],
  ["Headshots", (d) => d.hsp, x => Math.round(x) + "%", 1],
  ["Primeiro abate por round", (d, s) => s.fk / Math.max(1, s.rp), f2, 1],
  ["Saldo de primeiros abates por round", (d, s) => (s.fk - s.fd) / Math.max(1, s.rp), x => (x > 0 ? "+" : "") + f2(x), 1],
  ["Clutches vencidos", (d, s) => s.ca ? s.cw / s.ca : 0, x => Math.round(x * 100) + "%", 1, s => `${s.cw} de ${s.ca}`],
  ["Rounds com 2 abates ou mais", (d, s) => (s.mk2 + s.mk3 + s.mk4 + s.mk5) / Math.max(1, s.rp), x => Math.round(x * 100) + "%", 1],
  ["Abates de AWP por round", (d, s) => s.awpk / Math.max(1, s.rp), f2, 1],
  ["Trocas por round", (d, s) => s.trades / Math.max(1, s.rp), f2, 1]
];
function plStatsTab(st, p) {
  const mine = plStats(st, p.id, JOG.stat);
  const seg = K.seg([["ano", `${st.year}`], ["carreira", "Carreira no simulador"]], JOG.stat, "data-plstat");
  if (!mine) return `<div class="pl-bar">${seg}</div>${K.empty(JOG.stat === "ano" ? "Ainda não jogou neste ano." : "Ainda não jogou no simulador.")}`;
  const d = E.derive(mine.s);
  // percentil: só no ano, contra quem jogou 20 mapas ou mais
  const pool = JOG.stat === "ano" ? Object.values(st.pstats).filter(x => x.maps >= 20).map(x => ({ d: E.derive(x.s), s: x.s })) : [];
  const rows = PL_METRICS.map(([label, fn, fmt, dir, extra]) => {
    const v = fn(d, mine.s);
    let pct = null;
    if (pool.length >= 20) { const vs = pool.map(x => fn(x.d, x.s)); pct = Math.round(100 * vs.filter(x => dir > 0 ? x < v : x > v).length / vs.length); }
    return `<tr><td>${label}</td><td class="n"><b>${fmt(v)}</b>${extra ? ` <span class="mute small">${extra(mine.s)}</span>` : ""}</td><td class="pl-pct">${pct == null ? "" : `<span class="meter" title="Melhor que ${pct}% de quem jogou 20 mapas ou mais"><i style="width:${pct}%"></i></span><span class="small mute">${pct}</span>`}</td></tr>`;
  }).join("");
  const evs = plEvents(st, p.id).slice().reverse();
  return `<div class="pl-bar">${seg}<span class="mute small">${mine.maps} mapas · ${mine.s.k} abates, ${mine.s.d} mortes${pool.length >= 20 ? ` · a barra é o percentil entre ${pool.length} jogadores com 20 mapas ou mais no ano` : ""}</span></div>
    <div class="scroll"><table class="table pl-stats"><tbody>${rows}</tbody></table></div>
    <h2 class="pl-h2">Por torneio</h2>
    ${evs.length ? `<div class="scroll"><table class="table"><thead><tr><th>Torneio</th><th>Equipe</th><th class="n">Mapas</th><th class="n">Rating</th><th>Colocação</th></tr></thead><tbody>${evs.map(x => `<tr><td>${esc(x[3])} <span class="mute small">${x[0]} · ${x[1]}º sem.</span></td><td class="tcell">${ST(x[5]) ? K.team(x[5]) : esc(x[5])}</td><td class="n">${x[6]}</td><td class="n"><b class="${ratingCls(x[7])}">${f2(x[7])}</b></td><td>${x[8] === 0 ? "<b>Campeão</b>" : PL_POS[x[8]]}</td></tr>`).join("")}</tbody></table></div>` : K.empty("Nenhum torneio terminado ainda.")}`;
}

// Atributos com a média dos titulares da mesma função (o traço na barra).
function plAttrs(p, W) {
  const peers = Object.values(W.players).filter(q => q.team && !q.bench && !q.ret && q.role === p.role);
  const avg = k => peers.length ? peers.reduce((s, q) => s + q.attrs[k], 0) / peers.length : null;
  return `<div class="pl-attrs">${E.ATTR_GROUPS.map(g => `<section><h3>${g.name} <span class="mute">${grp(p, g.id)}</span></h3>${g.attrs.map(([k, l]) => {
    const v = p.attrs[k], a = avg(k);
    return `<div class="pl-attr"><span>${l}</span><b class="${v >= 85 ? "good" : v < 60 ? "bad" : ""}">${v}</b><span class="track"><i style="width:${v}%"></i>${a == null ? "" : `<em style="left:${a.toFixed(1)}%" title="Média dos titulares que jogam de ${esc(p.role)}: ${Math.round(a)}"></em>`}</span></div>`;
  }).join("")}</section>`).join("")}</div>
  <p class="note">O traço em cada barra é a média dos ${peers.length} titulares que jogam de ${esc(p.role)}.</p>`;
}
// Evolução do OVR: um ponto por fim de semestre.
function plOvrChart(p) {
  const h = (p.dev && p.dev.hist) || [];
  const pts = [...h.map(x => ({ o: x.o, l: x.start ? "início" : `${x.y}·${x.s}º` })), { o: E.ovr(p), l: "agora" }];
  if (pts.length < 2) return "";
  const lo = Math.min(...pts.map(x => x.o)) - 2, hi = Math.max(...pts.map(x => x.o)) + 2, W = 560, H = 140, px = i => 30 + i * (W - 60) / (pts.length - 1), py = o => 16 + (hi - o) / (hi - lo) * (H - 44);
  return `<svg class="pl-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução do OVR: ${pts.map(x => `${x.l} ${x.o}`).join(", ")}">
    <polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${pts.map((x, i) => `${px(i).toFixed(1)},${py(x.o).toFixed(1)}`).join(" ")}"/>
    ${pts.map((x, i) => `<circle cx="${px(i).toFixed(1)}" cy="${py(x.o).toFixed(1)}" r="3.5" fill="var(--accent)"/><text x="${px(i).toFixed(1)}" y="${(py(x.o) - 9).toFixed(1)}" text-anchor="middle" class="v">${x.o}</text><text x="${px(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="l">${esc(x.l)}</text>`).join("")}</svg>`;
}
function plPhase(p) { const age = ageOf(p); return p.ret ? "Aposentado" : age <= 21 ? "Em formação: cresce rápido" : age <= 26 ? "Em crescimento" : age <= 28 ? "No auge" : age <= 31 ? "Começando a cair: a mira perde primeiro" : "Em declínio"; }
function plLangs(p) {
  const L = CSChem.langs(p), n = CSChem.native(p.country);
  return `<p class="pl-langs">${Object.entries(L).sort((a, b) => b[1] - a[1]).map(([l, v]) => `<span>${esc(CSChem.langName(l))} <b>${Math.round(v)}</b>${l === n ? ' <span class="mute small">nativo</span>' : ""}</span>`).join("")}</p>`;
}

// Lateral da visão geral: contrato e prêmios.
function plSide(st, W, p) {
  const t = p.team && W.teams[p.team], pct = mPct(st);
  const talk = p.ct && p.ct.talk === "out" ? "não será renovado" : p.ct && p.ct.talk === "refused" ? "recusou renovar" : p.ct && p.ct.end === MK.si(st) ? "último semestre" : "";
  const row = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
  const c = simCareer(st, p.id), h = (st.honors || {})[p.id] || [];
  const mvp = h.filter(x => x.k === "mvp").length, evp = h.filter(x => x.k === "evp").length, top = h.filter(x => x.k === "top").sort((a, b) => a.r - b.r)[0];
  return `<aside class="pl-side">
    <h2 class="pl-h2">Contrato</h2>
    <dl class="pl-dl">${row("Valor de mercado", fmt$(MK.value(st, W, p, pct)))}${row("Salário por semestre", p.ct ? fmt$(p.ct.sal) : "—")}${row("Contrato até", p.ct ? `${semName(p.ct.end)}${talk ? ` <span class="mute small">${talk}</span>` : ""}` : "—")}${row("Multa rescisória", p.ct ? fmt$(MK.clause(st, p)) : "—")}${t ? row("Moral", moraleHtml(p)) : ""}</dl>
    <p class="note">A multa é semestres restantes × salário × 10 e pode ser paga sem negociar.</p>
    <h2 class="pl-h2">Conquistas</h2>
    <dl class="pl-dl">${row("Títulos", `${c.titles}${c.majors ? ` <span class="mute small">${c.majors} Major${c.majors > 1 ? "s" : ""}</span>` : ""}`)}${row("MVP e EVP", `${mvp} e ${evp}`)}${row("Melhor Top 20", top ? `${top.r}º em ${top.y}` : "—")}</dl>
    <p><a href="#/comparar?a=${esc(p.id)}">Comparar com outro jogador</a></p>
  </aside>`;
}

function plCareer(st, W, p) {
  const c = simCareer(st, p.id), h = (st.honors || {})[p.id] || [];
  const kpi = (v, l) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const ev = h.filter(x => x.k === "mvp" || x.k === "evp").slice().reverse();
  const yearly = [...h.filter(x => x.k === "rev").map(x => `Revelação de ${x.y}`), ...h.filter(x => x.k === "top").sort((a, b) => b.y - a.y).map(x => `${x.r}º no Top 20 de ${x.y}`), ...h.filter(x => x.k === "toy").sort((a, b) => b.y - a.y).map(x => `Time do ano ${x.y} (${x.slot})`)];
  const hist = [...(p.hist || [])].reverse();
  const tn = id => ST(id) ? K.team(id) : esc(id || "");
  const feed = st.mkt ? st.mkt.feed.filter(x => x.pid === p.id || (x.pids || []).includes(p.id)).slice(-25).reverse() : [];
  return `<div class="kpis">${kpi(c.maps, "mapas no simulador")}${kpi(c.d ? f2(c.d.rating) : "—", "rating")}${kpi(c.titles, "títulos")}${kpi(c.t1, "tier 1")}${kpi(c.majors, "Majors")}${kpi(c.mvps, "MVPs")}</div>
    <h2 class="pl-h2">Prêmios</h2>
    ${yearly.length ? `<p>${yearly.map(esc).join(" · ")}</p>` : ""}
    ${ev.length ? `<div class="pl-chips">${ev.map(x => `<span class="chip${x.k === "mvp" ? " major" : ""}">${x.k === "mvp" ? "MVP" : "EVP"} · ${esc(x.ev)}</span>`).join("")}</div>` : yearly.length ? "" : K.empty("Nenhum prêmio ainda.")}
    <h2 class="pl-h2">Movimentações</h2>
    ${hist.length ? `<div class="scroll"><table class="table"><tbody>${hist.map(x => `<tr><td class="mute small">${x.y} · ${x.s}º sem. · semana ${x.w}</td><td>${HIST_K[x.k] || esc(x.k)}</td><td>${x.from && x.to && x.from !== x.to ? `${tn(x.from)} <span class="mute">para</span> ${tn(x.to)}` : x.to ? tn(x.to) : x.from ? tn(x.from) : ""}</td><td class="n">${x.fee ? fmt$(x.fee) : ""}</td></tr>`).join("")}</tbody></table></div>` : K.empty("Nenhuma movimentação desde o começo da temporada.")}
    <h2 class="pl-h2">No mercado</h2>
    ${feed.length ? `<div class="feed">${feedRows(feed)}</div>` : K.empty("Ninguém sondou este jogador ainda.")}`;
}

function plHero(p, W, st) {
  const t = p.team && W.teams[p.team];
  const crest = t && typeof crestOf === "function" && crestOf(t);
  const mark = crest ? `<img class="pl-crest" src="${esc(crest)}" alt="${esc(t.name)}">` : t ? `<span class="pl-crest tag" style="background:${esc(t.color)};color:${K.inkOn(t.color)}">${esc(t.tag)}</span>` : `<span class="pl-crest tag none">${p.ret ? "APO" : SS.st && p.acad ? "ACAD" : "LIVRE"}</span>`;
  const ac = SS.st && p.acad && W.teams[p.acad];
  const sit = p.ret ? `Aposentado em ${p.ret.y}, aos ${p.ret.age} anos` : !t ? "Agente livre" : p.bench ? "no banco" : "titular";
  return `<div class="page-h pl-head"><a class="crumb" href="#/jogadores">Jogadores</a>
    <div class="pl-top">
      ${mark}
      <div class="pl-who"><h1 class="pl-nick">${esc(p.nick)}</h1>
        <p class="pl-bio">${bioLine(p)} · ${roleChip(p)}${p.style ? ` <span class="mute">estilo ${esc(p.style.toLowerCase())}</span>` : ""}</p>
        <p class="pl-team">${ac ? `<span class="chip">Academia</span> <a href="#/equipe/${encodeURIComponent(ac.id)}?aba=academia">${esc(ac.name)}</a>` : p.yl && !t && !p.ret ? '<span class="chip">Sem academia</span>' : t ? `${K.team(t.id)} <span class="mute">${sit}</span>` : `<span class="mute">${esc(sit)}</span>`}${p.gen ? ` <span class="mute">· jovem fictício da geração de ${p.gen.y}</span>` : ""}</p></div>
      <div class="pl-ovr" title="Habilidade atual (OVR) e potencial"><b>${E.ovr(p)}</b><span>OVR</span>${starsHtml(p)}</div>
    </div></div>`;
}

function renderJogador(el, params) {
  showSection("v-page");
  const W = SD(), st = SS.st, p = W.players[params.id];
  if (!p) { el.innerHTML = `<div class="page-h"><a class="crumb" href="#/jogadores">Jogadores</a><h1>Jogador não encontrado</h1></div>${K.empty("Ele pode ter sido apagado no editor.", '<a class="btn" href="#/jogadores">Ver todos os jogadores</a>')}`; return; }
  if (!st) {
    const car = typeof careerOf === "function" ? careerOf(p.id) : null;
    el.innerHTML = `${plHero(p, W, null)}<div class="pl-bar"><button type="button" class="btn" data-pl-edit="${esc(p.id)}">Editar jogador</button><span class="mute small">Comece uma temporada para ver forma, estatísticas e contrato.</span></div>
      <h2 class="pl-h2">Atributos</h2>${plAttrs(p, W)}
      <h2 class="pl-h2">Nas partidas salvas</h2>${car ? `<p>${car.maps} mapas · ${car.s.k}–${car.s.d} · ADR ${f1(car.d.adr)} · KAST ${f1(car.d.kast)}% · rating <b class="${ratingCls(car.d.rating)}">${f2(car.d.rating)}</b></p>` : K.empty("Ainda não jogou nas partidas salvas no histórico.")}`;
    return;
  }
  const tabs = [["visao", "Visão geral"], ["stats", "Estatísticas"], ["atributos", "Atributos"], ["carreira", "Carreira"]];
  const aba = tabs.some(x => x[0] === params.aba) ? params.aba : "visao";
  let body = "";
  if (aba === "visao") {
    const y = st.pstats[p.id], d = y && y.maps ? E.derive(y.s) : null;
    const kpi = (v, l) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;
    body = `<div class="pl-grid"><div class="pl-main">
      <h2 class="pl-h2">Forma por torneio</h2>${plForm(st, plEvents(st, p.id))}
      <h2 class="pl-h2">Em ${st.year}</h2>${d ? `<div class="kpis">${kpi(`<span class="${ratingCls(d.rating)}">${f2(d.rating)}</span>`, "rating 3.0")}${kpi(y.maps, "mapas")}${kpi(`${d.diff > 0 ? "+" : ""}${d.diff}`, "saldo de abates")}${kpi(f1(d.adr), "ADR")}${kpi(f1(d.kast) + "%", "KAST")}${kpi(Math.round(d.hsp) + "%", "headshots")}</div>` : K.empty("Ainda não jogou neste ano.")}
      <h2 class="pl-h2">Últimas séries</h2>${plSeries(st, p.id, 8)}
    </div>${plSide(st, W, p)}</div>`;
  } else if (aba === "stats") body = plStatsTab(st, p);
  else if (aba === "atributos") body = `${plAttrs(p, W)}<h2 class="pl-h2">Evolução <span class="mute small">${esc(plPhase(p))}</span></h2>${plOvrChart(p) || '<p class="mute">O OVR muda no fim de cada semestre: jovens crescem rápido em direção ao potencial, o crescimento para perto dos 27 ou 28 anos e depois a mira começa a cair.</p>'}<p class="note">O potencial em estrelas é uma estimativa: nem todo mundo chega lá, e alguns passam um pouco.</p><h2 class="pl-h2">Idiomas</h2>${plLangs(p)}`;
  else body = plCareer(st, W, p);
  el.innerHTML = `${plHero(p, W, st)}${K.tabs(tabs, aba, "data-pltab")}${body}`;
  const f = el.querySelector(".pl-form"); if (f) f.scrollLeft = f.scrollWidth;   // os torneios mais recentes à vista
}
const JOGO_CLICK1 = (ev => {
  const t = ev.target; if (!t.closest || !t.closest("#v-page")) return;
  const tb = t.closest("[data-pltab]"); if (tb) { const id = currentRoute().params.id; return navigate(`/jogador/${encodeURIComponent(id)}${tb.dataset.pltab === "visao" ? "" : "?aba=" + tb.dataset.pltab}`); }
  const sg = t.closest("[data-plstat]"); if (sg) { JOG.stat = sg.dataset.plstat; return rerender(); }
  const se = t.closest("[data-pl-series]"); if (se) { const [id, i] = se.dataset.plSeries.split(":"); return openSeries(id, +i); }
  const ed = t.closest("[data-pl-edit]"); if (ed) { C.player = ed.dataset.plEdit; go("criar"); }
});
defineView("/jogador/:id", renderJogador, { title: "Jogador", section: "mundo", on: { click: JOGO_CLICK1 } });
})();
