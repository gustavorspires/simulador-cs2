// Interface da temporada: rodada, calendário, ranking, mercado, prêmios, gestão e notícias.
// ================= TEMPORADA =================
const S = CSSeason, MK = CSMarket;
MK.setCountries(CS_DATA.countries);
// Mundo da temporada (elencos, contratos e dinheiro mudam com o mercado); fora da temporada vale a base global.
const SD = () => (SS.st && SS.st.db) || db;
const ST = id => (SS.st && SS.st.db && SS.st.db.teams[id]) || Tm(id);
const SP = id => (SS.st && SS.st.db && SS.st.db.players[id]) || P(id);
const SS = { gmTeam: null, gmF: { status: "livre" }, gmOpen: null, gmMsg: null, gmSure: null, player: null, playerBack: null, mf: "all", mq: "", st: null, tab: "rodada", rEv: null, rIdx: {}, event: null, team: null, teamBack: null, hold: null, region: "Todas", busy: false, minMaps: 15, seed: "" };
// Semana em andamento: guardamos o estado do começo da semana e quantos jogos já foram jogados; ao recarregar, a semana é reproduzida até ali.
const LIVE = { gen: null, snap: null, cursor: 0, peek: null, lastRound: null, roundSeen: false, last: null };
// Salvamento comprimido (o localStorage tem limite de uns 5 MB por site; a temporada passava disso no fim do semestre).
// Durante a semana, o estado do começo dela não muda: a versão comprimida é reaproveitada e só o cursor muda.
const SKEY = "cssim-season-v1", ZC = { snap: null, z: null };
const packSnap = snap => { if (ZC.snap !== snap) { ZC.snap = snap; ZC.z = CSLZ.pack(snap); } return ZC.z; };
const saveSeason = () => {
  if (!SS.st) return;
  try {
    const raw = LIVE.gen ? `Z1P${LIVE.cursor}:${packSnap(LIVE.snap)}` : `Z1:${CSLZ.pack(JSON.stringify(SS.st))}`;
    localStorage.setItem(SKEY, raw);
  } catch (e) { toast("Não foi possível salvar a temporada neste navegador (sem espaço ou armazenamento bloqueado)."); }
};
function loadStored() {
  const raw = localStorage.getItem(SKEY);
  if (!raw) return null;
  if (raw.startsWith("Z1:")) return JSON.parse(CSLZ.unpack(raw.slice(3)));
  if (raw.startsWith("Z1P")) { const i = raw.indexOf(":"); return { v: 3, pending: { cursor: +raw.slice(3, i), snap: CSLZ.unpack(raw.slice(i + 1)) } }; }
  return JSON.parse(raw);   // formato antigo, sem compressão
}
function pull() { const r = LIVE.gen.next(); if (r.done) { LIVE.gen = null; LIVE.peek = null; LIVE.snap = null; SS.hold = r.value && r.value.semesterEnded ? null : SS.st.week - 1; if (r.value && r.value.semesterEnded) { SS.tab = "hist"; const m = r.value.semesterEnded.major; toast(`Semestre encerrado. Campeão do Major: ${m && ST(m) ? ST(m).name : "—"}.`); } } return r; }
function ensureWeek() { if (!LIVE.gen) { LIVE.snap = JSON.stringify(SS.st); LIVE.gen = S.weekGen(SS.st, SD()); LIVE.cursor = 0; LIVE.peek = null; LIVE.lastRound = null; } }
function peekNext() { // avança sem efeito até o próximo jogo (ou até a semana fechar)
  while (LIVE.gen) {
    const r = pull(); if (r.done) return;
    const v = r.value;
    if (v.type === "pending") { LIVE.peek = v; return; }
    if (v.type === "round") { LIVE.lastRound = v.label; LIVE.roundSeen = true; }
  }
}
function stepGame() { // joga exatamente um jogo; atravessa semanas sem jogos, mas para no fim do semestre
  SS.hold = null;
  for (let guard = 0; guard < 30; guard++) {
    if (!LIVE.gen) { if (SS.st.week > 26) return false; ensureWeek(); }
    if (!LIVE.peek) peekNext();
    if (LIVE.peek) {
      const r = pull();
      if (!r.done && r.value.type === "played") { LIVE.cursor++; LIVE.last = { ev: r.value.ev, idx: r.value.idx }; }
      LIVE.peek = null; peekNext();
      return true;
    }
  }
  return false;
}
function finishWeek() { if (!LIVE.gen) { if (SS.st.week > 26) { ensureWeek(); while (LIVE.gen) pull(); return; } ensureWeek(); } while (LIVE.gen) { if (LIVE.peek) { const r = pull(); if (!r.done && r.value.type === "played") LIVE.cursor++; LIVE.peek = null; } peekNext(); } }
{ // carregar
  let stored = null; try { stored = loadStored(); } catch (e) { console.error(e); stored = null; }
  if (stored && stored.v !== 3) { try { localStorage.removeItem("cssim-season-v1"); } catch (e) { } setTimeout(() => toast("A temporada salva era de uma versão antiga do formato e foi apagada."), 800); }
  else if (stored && stored.pending) {
    try {
      SS.st = JSON.parse(stored.pending.snap); S.ensureWorld(SS.st, db); applyOvrFix(SS.st); repairDoubleFix(SS.st); applyHome(SS.st); LIVE.snap = JSON.stringify(SS.st); LIVE.gen = S.weekGen(SS.st, SD());
      let n = 0; while (LIVE.gen && n < stored.pending.cursor) { const r = pull(); if (!r.done && r.value.type === "played") n++; }
      LIVE.cursor = n; peekNext();
    } catch (e) { SS.st = null; LIVE.gen = null; }
  } else if (stored && stored.v === 3) SS.st = stored;
  if (SS.st) { try { S.ensureWorld(SS.st, db); applyOvrFix(SS.st); repairDoubleFix(SS.st); applyHome(SS.st); } catch (e) { console.error(e); } }
  if (SS.st && SS.st._repaired) { delete SS.st._repaired; if (LIVE.gen && LIVE.snap) { const o = JSON.parse(LIVE.snap); delete o._repaired; LIVE.snap = JSON.stringify(o); } saveSeason(); }
}
function openSeries(evId, idx, live) {
  const st = SS.st, e = st.events.find(x => x.id === evId), c = e && e.series[idx]; if (!c) return;
  const res = S.rebuildSeries(st, SD(), c);
  if (!res) return toast("Uma das equipes não existe mais.");
  res.date = new Date().toISOString();
  M.series = res; M.tab = 0; M.side = "both"; M.round = null;
  M.back = { event: SS.event, stage: `${e.name} · ${c.stage}`, warn: !res.matchesStored, elo: c.stk ? { el: c.el, stk: c.stk, ed: c.ed, sw: c.sw, tier: S.TIERS[e.tier].label, k: S.TIERS[e.tier].k } : null };
  if (live) { M.live = { mi: 0, ri: 0, ei: 0, speed: M.live?.speed || 1, paused: false, timer: null }; M.stage = "live"; go("partida"); setTimeout(tickLive, 60); }
  else { M.stage = "result"; go("partida"); }
}
const fmtDay = d => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" }).replace(".", "");
const tierChip = t => `<span class="role" style="background:${S.TIERS[t].color}22;color:${S.TIERS[t].color}">${S.TIERS[t].label}</span>`;
const tname = id => ST(id) ? esc(ST(id).name) : esc(id);
const tbadge = id => ST(id) ? miniBadge(ST(id)) : "";
const tlink = id => ST(id) ? `<a class="tl" href="#" data-team="${esc(id)}">${esc(ST(id).name)}</a>` : esc(id);
document.addEventListener("click", ev => {
  const a = ev.target.closest && ev.target.closest("[data-team]"); if (!a || !a.closest("#v-temporada")) return;
  ev.preventDefault(); ev.stopPropagation();
  if (!SS.team) SS.teamBack = SS.event; SS.player = null; SS.team = a.dataset.team; renderTemporada(); window.scrollTo({ top: 0 });
}, true);
document.addEventListener("click", ev => {
  const a = ev.target.closest && ev.target.closest("[data-player]"); if (!a || !a.closest("#v-temporada")) return;
  ev.preventDefault(); ev.stopPropagation();
  if (!SS.player) SS.playerBack = { team: SS.team, event: SS.event }; SS.player = a.dataset.player; renderTemporada(); window.scrollTo({ top: 0 });
}, true);
const plink = id => { const p = SP(id); return p ? `<a class="tl" href="#" data-player="${esc(id)}">${esc(p.nick)}</a>` : esc(id); };
// Correção de OVR também numa temporada em andamento: soma a diferença (o que o jogador já evoluiu continua valendo).
// Região de casa: temporadas antigas não tinham. Usa a região original da organização (base global); quem tinha
// mudado de região volta para a de origem e passa a se regularizar pelo mercado.
function applyHome(st) {
  if (!st.db || st.homeFix) return;
  const G = db;
  for (const [id, t] of Object.entries(st.db.teams)) { if (t.home) continue; t.home = (G.teams[id] && G.teams[id].region) || t.region; t.region = t.home; }
  st.homeFix = true;
}
// Reparo: temporadas criadas depois da correção de OVR receberam o ajuste duas vezes ao recarregar (Senzu foi a 99).
// Quem está bem acima do nível corrigido perde a segunda dose; a evolução de depois fica.
function repairDoubleFix(st) {
  if (!st.db || st.ovrRepair1) return;
  const src = {};
  for (const t of CS_DATA.teams) for (const p of t.players) src[p[0]] = p;
  for (const p of CS_DATA.freeAgents || []) if (!src[p[0]]) src[p[0]] = p;
  const gByNick = {}; for (const p of Object.values(db.players)) gByNick[p.nick] = p;
  let n = 0;
  for (const p of Object.values(st.db.players)) {
    const f = (CS_DATA.ovrFix || {})[p.nick], d = src[p.nick];
    if (!f || !d || p.ret) continue;
    const [, role, igl, , ov] = d;
    const oNew = E.ovr({ attrs: E.genAttrs(f[1], role, igl, p.nick, ov), role, igl }), oOld = E.ovr({ attrs: E.genAttrs(f[0], role, igl, p.nick, ov), role, igl });
    const delta = oNew - oOld;
    if (delta < 5 || E.ovr(p) < oNew + delta * 0.6) continue;   // só quem claramente levou duas doses (evolução natural não chega a isso)
    const before = E.ovr(p), target = Math.max(oNew, before - delta);   // o teto de 99 nos atributos pode ter engolido parte da dose dupla
    for (const k of Object.keys(p.attrs)) if (k !== "leadership" && k !== "aggression") p.attrs[k] = Math.max(20, p.attrs[k] - delta);
    for (let g2 = 0; g2 < 15 && E.ovr(p) < target; g2++) for (const k of Object.keys(p.attrs)) if (k !== "leadership" && k !== "aggression") p.attrs[k] = Math.min(99, p.attrs[k] + 1);
    const g = gByNick[p.nick];
    p.pa = Math.max(E.ovr(p), g && g.pa ? g.pa : 0);
    if (p.dev && p.dev.ceil != null) p.dev.ceil = Math.max(E.ovr(p), p.dev.ceil - delta);
    n++;
  }
  st.ovrRepair1 = true;
  if (n) st._repaired = n;
  if (n) setTimeout(() => toast(`Corrigido um bug: ${n} jogadores tinham recebido o ajuste de OVR duas vezes nesta temporada.`), 900);
}
function applyOvrFix(st) {
  // Lotes de correção: 1 (43 jogadores) e 2 (nilo). Temporadas antigas marcavam o lote 1 com ovrFix1.
  const done = st.ovrFixB || (st.ovrFix1 ? 1 : 0), last = Math.max(1, ...Object.values(CS_DATA.ovrFix || {}).map(f => f[2] || 1));
  if (!st.db || done >= last) return;
  const src = {};
  for (const t of CS_DATA.teams) for (const p of t.players) src[p[0]] = p;
  for (const p of CS_DATA.freeAgents || []) if (!src[p[0]]) src[p[0]] = p;
  for (const p of Object.values(st.db.players)) {
    const f = (CS_DATA.ovrFix || {})[p.nick], d = src[p.nick];
    if (!f || !d || p.ret || (f[2] || 1) <= done) continue;
    const [, role, igl, , ov] = d;
    const oNew = E.ovr({ attrs: E.genAttrs(f[1], role, igl, p.nick, ov), role, igl }), oOld = E.ovr({ attrs: E.genAttrs(f[0], role, igl, p.nick, ov), role, igl });
    const delta = oNew - oOld;
    if (delta <= 0) continue;
    if (E.ovr(p) >= oNew - 2) continue;   // já está no nível corrigido (ou passou dele): não soma de novo
    for (const k of Object.keys(p.attrs)) if (k !== "leadership" && k !== "aggression") p.attrs[k] = Math.min(99, p.attrs[k] + delta);
    p.pa = Math.max(p.pa || 0, E.ovr(p), p.born ? calcPA(p) : 0);
    if (p.dev && p.dev.ceil != null) p.dev.ceil = Math.max(p.dev.ceil + delta, p.pa - 4.5);
  }
  st.ovrFix1 = true; st.ovrFixB = last;
}
function eventWeeks(e) { const ws = e.phases.map(p => p.week); return [Math.min(...ws), Math.max(...ws)]; }
function eventDates(st, e) { const [a, b] = eventWeeks(e); return `${fmtDay(S.weekDates(st.year, st.sem, a)[0])} a ${fmtDay(S.weekDates(st.year, st.sem, b)[1])}`; }
const REGN = r => r === "Ásia" ? "Ásia-Pacífico" : r;
const FORMAT_TXT = {
  qual: "Classificatório regional online.",
  league: "Liga online da Arena (Nexus) para quem está fora da elite da região (ficam de fora as 8 melhores das Américas, as 3 melhores da Ásia e as 13 melhores da Europa). São duas por semestre, nas semanas 2 a 8 e 11 a 17, em paralelo com os outros torneios. Todos contra todos em MD2: cada equipe escolhe um mapa, e cada mapa vencido vale 1 ponto. Várias rodadas por semana. Américas e Ásia têm conferência única de 12 (11 rodadas); a Europa divide 32 equipes em duas conferências de 16 (15 rodadas). Os 4 melhores de cada conferência vão aos playoffs (MD3, final MD5). Campeão e vice ganham vaga no Arena Challenger seguinte (II ou IV).",
  gsl16: "4 grupos de 4 no formato GSL (MD3, dupla eliminação dentro do grupo). Os 2 primeiros de cada grupo vão para playoffs de 8 em eliminação simples (MD3, final MD5).",
  de16: "2 grupos de 8 em eliminação dupla, como no IEM (tudo em MD3), com as equipes sorteadas por potes de ELO. O vencedor da final da chave superior vai direto à semifinal; o vice da superior e o vencedor da inferior vão às quartas. Playoffs de 6: quartas 2º A x 3º B e 2º B x 3º A, semifinais contra os primeiros de grupo (MD3) e final MD5.",
  gsl8: "2 grupos de 4 no formato GSL (MD3), sorteados por potes de ELO. Os 2 primeiros de cada grupo vão para semifinais (MD3) e final (MD5).",
  swiss16: "Sistema suíço de 16 equipes: 3 vitórias classificam, 3 derrotas eliminam; MD1, com MD3 nos jogos que valem classificação ou eliminação. Playoffs de 8 em eliminação simples (MD3; a final é MD5 no tier 1 e no tier 2).",
  se8: "Eliminação simples entre 8 equipes que estão na borda das vagas do Major (MD3). Vale ELO, não vaga.",
  major: "32 equipes, regras da Valve. Stage 3 (8 convites) e Stage 2 (8 convites) pelo ranking regional no corte da semana 21. As vagas de cada região começam em 5 para a Europa, 2 para as Américas e 1 para a Ásia, e depois seguem o Major anterior: o Stage 3 de cada região é o número de equipes dela nos playoffs, e o Stage 2, o número das que passaram do Stage 2. O Stage 1 (16 equipes) vem dos RMRs da semana 22: Europa 6, Américas 6, Ásia 4. Três fases suíças de 16 equipes em MD3 e playoffs de 8 (MD3, final MD5). Sede em rodízio: Europa (Nexus), América do Norte (MLG), América do Sul (CSL) e Ásia/Oceania (Vertex).",
};

function renderTemporada() {
  const el = $("#v-temporada");
  const st = SS.st;
  if (!st) {
    el.innerHTML = `<div style="margin-bottom:16px"><h1>Temporada</h1><p class="mute" style="margin:6px 0 0">Um circuito fechado de 88 equipes (48 na Europa, 24 nas Américas e 16 na Ásia-Pacífico, com 8 organizações novas): torneios tier 1, 2 e 3 em blocos, RMRs e um Major a cada semestre. O ranking é por ELO.</p></div>
    <div class="panel" style="display:grid;gap:14px;max-width:720px">
      <h2>Como funciona</h2>
      <p style="margin:0">Cada semestre tem 26 semanas. Das semanas 1 a 21 são 7 blocos de 3 semanas, cada um com um torneio tier 1, um tier 2 e um tier 3 ao mesmo tempo: na 1ª semana, classificatórios online em cascata (quem cai no de tier 1 tenta o de tier 2, e quem cai no de tier 2 tenta o de tier 3); na 2ª e na 3ª, grupos ou suíço e playoffs. Tier 1: 12 convidadas pelo ranking e 4 classificadas (2 Europa, 1 Américas, 1 Ásia). Tier 2: as 8 melhores fora do tier 1 e 8 classificadas (4, 2 e 2). Tier 3: 16 classificadas (8, 4 e 4). Semana 22: RMRs; semanas 23 a 26: Major. Organizadoras: Nexus, ESA, CSL, Vertex (com CORTEX e CTC) e MLG. Jogar semanas seguidas cansa e tira um pouco da força.</p>
      <p style="margin:0">Durante a temporada o mercado roda sozinho: as equipes têm caixa, folha salarial e contratos, contratam e vendem jogadores, mandam gente para o banco (até 3), renovam ou deixam contratos acabarem, e veteranos se aposentam. As mudanças valem só dentro da temporada; as abas Equipes e Jogadores continuam com a base original.</p>
      <div class="row" style="align-items:flex-end"><label>Ano inicial<input type="number" id="t-year" value="2027" min="2000" max="2100" style="width:110px"></label><label>Seed (opcional)<input type="text" id="t-seed" inputmode="numeric" placeholder="aleatória" style="width:140px"></label><button class="btn go" id="t-start">Começar temporada</button></div>
    </div>`;
    el.querySelector("#t-start").onclick = () => {
      const y = +el.querySelector("#t-year").value || 2027, sd = el.querySelector("#t-seed").value.replace(/\D/g, "");
      SS.st = S.newSeason(db, y, sd ? +sd : undefined);
      // A base já vem com as correções de OVR: a temporada nova nasce marcada para não receber o ajuste de novo.
      SS.st.ovrFix1 = true; SS.st.ovrFixB = Math.max(1, ...Object.values(CS_DATA.ovrFix || {}).map(f => f[2] || 1)); SS.st.ovrRepair1 = true;
      saveSeason(); renderTemporada();
    };
    return;
  }
  if (SS.player) return renderJogadorTemp();
  if (SS.team) return renderEquipeTemp();
  if (SS.event) return renderEvento();
  if (SS.tab === "rodada" && !SS.busy) autoStartWeek(st);
  const ended = st.week > 26 && !LIVE.gen;
  const [d0, d1] = S.weekDates(st.year, st.sem, Math.min(st.week, 26));
  const curAll = st.events.filter(e => e.phases.some(p => p.week === st.week)), nQ = curAll.filter(e => e.tier === "qual").length;
  const curEvents = curAll.filter(e => e.tier !== "qual");
  el.innerHTML = `<div class="row sp" style="margin-bottom:14px;align-items:flex-end"><div><h1>Temporada ${st.year} · ${st.sem}º semestre</h1>
      <p class="mute" style="margin:6px 0 0">${ended ? `Semestre encerrado: janela de transferências aberta para as equipes geridas.${(() => { const n = ((st.gm && st.gm.inbox) || []).filter(o => o.status === "pendente").length; return n ? ` <b style="color:var(--t)">${n} ${n > 1 ? "propostas" : "proposta"} da IA esperando resposta na aba Gestão.</b>` : ""; })()} Avance para ver o resumo e abrir o próximo.` : `Próxima: semana ${st.week} de 26 · ${fmtDay(d0)} a ${fmtDay(d1)}${curAll.length ? " · " + curEvents.map(e => esc(e.short || e.name)).join(", ") + (nQ ? ` + ${nQ} classificatórios` : "") : " · sem jogos"}`}</p></div>
    <div class="row acts">${SS.busy ? `<span class="mute" id="t-prog">Simulando…</span>` : ended ? `<button class="btn go" id="t-w1">Encerrar semestre</button>` : `<button class="btn ctb" id="t-g1">Próximo jogo</button><button class="btn" id="t-r1">Próxima rodada</button><button class="btn" id="t-w1">Terminar a semana</button><button class="btn" id="t-next">Até o fim do próximo torneio</button><button class="btn go" id="t-sem">Até o fim do semestre</button>`}</div></div>
  ${SS.tab === "rodada" ? "" : livePanel(st)}
  <div class="tabs" id="t-tabs">${[["rodada", "Rodada"], ["calendario", "Calendário"], ["ranking", "Ranking ELO"], ["stats", "Estatísticas"], ["mercado", "Mercado"], ["premios", "Prêmios"], ["gestao", "Gestão"], ["news", "Notícias"], ["hist", "Histórico"]].map(([k, l]) => `<button type="button" data-t="${k}" class="${SS.tab === k ? "on" : ""}">${l}</button>`).join("")}</div>
  <div id="t-body">${({ rodada: st => seasonRound(st) + pressFeed(st, 3), calendario: seasonCalendar, ranking: seasonRanking, stats: seasonStats, mercado: seasonMarket, premios: seasonAwards, gestao: seasonManager, news: seasonNews, hist: seasonHistory })[SS.tab](st)}</div>
  <div class="row" style="margin-top:20px"><button class="btn sm" id="t-save">Baixar save</button><button class="btn sm" id="t-reset">Apagar temporada e começar outra</button></div>`;
  el.querySelector("#t-tabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; SS.tab = b.dataset.t; renderTemporada(); };
  { const pa = el.querySelector("#pr-all"); if (pa) pa.onclick = () => { SS.tab = "news"; renderTemporada(); }; }
  el.querySelectorAll("[data-ev]").forEach(b => b.onclick = () => { SS.event = b.dataset.ev; renderTemporada(); window.scrollTo({ top: 0 }); });
  const rg = el.querySelector("#t-region"); if (rg) rg.onclick = e => { const b = e.target.closest("button"); if (!b) return; SS.region = b.dataset.v; renderTemporada(); };
  const mf = el.querySelector("#t-mf"); if (mf) mf.onclick = e => { const b = e.target.closest("button"); if (!b) return; SS.mf = b.dataset.v; renderTemporada(); };
  const mq = el.querySelector("#t-mq"); if (mq) mq.onchange = e => { SS.mq = e.target.value; renderTemporada(); };
  const ay = el.querySelector("#aw-y"); if (ay) ay.onclick = e => { const b = e.target.closest("button"); if (!b) return; AWS.y = +b.dataset.y; renderTemporada(); };
  if (SS.tab === "gestao") bindManager(el);
  const mm = el.querySelector("#t-minmaps"); if (mm) mm.onchange = e => { SS.minMaps = Math.max(1, +e.target.value || 1); renderTemporada(); };
  el.querySelector("#t-save").onclick = () => exportSave().catch(e => toast("Não foi possível exportar: " + e.message));
  el.querySelector("#t-reset").onclick = function () { if (!this.dataset.sure) { this.dataset.sure = 1; this.textContent = "Clique de novo para apagar a temporada"; return; } SS.st = null; try { localStorage.removeItem("cssim-season-v1"); } catch (e) { } SS.event = null; renderTemporada(); };
  el.querySelectorAll("[data-rev]").forEach(b => b.onclick = () => { SS.rEv = b.dataset.rev; renderTemporada(); });
  el.querySelectorAll("[data-rnav]").forEach(b => b.onclick = () => { const [ev, i] = b.dataset.rnav.split("|"); SS.rIdx[ev] = +i; renderTemporada(); });
  el.querySelectorAll("[data-mser]").forEach(b => b.onclick = () => { const [ev, i] = b.dataset.mser.split("|"); openSeries(ev, +i, false); });
  el.querySelectorAll("[data-wser]").forEach(b => b.onclick = () => { const [ev, i] = b.dataset.wser.split("|"); openSeries(ev, +i, false); });
  const wl = el.querySelector("#t-watch"); if (wl) wl.onclick = () => { stepGame(); saveSeason(); if (LIVE.last) openSeries(LIVE.last.ev, LIVE.last.idx, true); };
  if (!SS.busy) {
    el.querySelector("#t-w1").onclick = () => runWeeks(1);
    const g1 = el.querySelector("#t-g1"); if (g1) g1.onclick = () => { stepGame(); saveSeason(); renderTemporada(); };
    const r1 = el.querySelector("#t-r1"); if (r1) r1.onclick = () => { LIVE.roundSeen = false; let n = 0; do { if (!stepGame()) break; n++; } while (!LIVE.roundSeen && LIVE.gen && n < 200); saveSeason(); renderTemporada(); };
    const nx = el.querySelector("#t-next"); if (nx) nx.onclick = () => runWeeks("event");
    const sm = el.querySelector("#t-sem"); if (sm) sm.onclick = () => runWeeks("sem");
  }
}
function runWeeks(mode) {
  const st = SS.st; SS.hold = null; SS.busy = true; renderTemporada();
  const doneBefore = st.events.filter(e => e.status === "done" && e.tier !== "qual").length;
  const doneIds = new Set(st.events.filter(e => e.status === "done").map(e => e.id));
  const semBefore = st.sem, yearBefore = st.year;
  const step = () => {
    finishWeek();
    const prog = $("#t-prog"); if (prog) prog.textContent = `Simulando semana ${Math.min(SS.st.week, 26)}…`;
    const doneNow = SS.st.events.filter(e => e.status === "done" && e.tier !== "qual").length;
    const semChanged = SS.st.sem !== semBefore || SS.st.year !== yearBefore;
    const stop = mode === 1 || semChanged || SS.st.week > 26 || (mode === "event" && doneNow > doneBefore);
    if (stop) {
      SS.busy = false;
      const fresh = SS.st.events.filter(e => e.status === "done" && e.tier !== "qual" && !doneIds.has(e.id));
      if (mode === "event" && fresh.length && !semChanged) { const f = fresh.sort((a, b) => b.prize - a.prize)[0]; SS.rEv = f.id; delete SS.rIdx[f.id]; SS.tab = "rodada"; }
      saveSeason(); renderTemporada();
    } else setTimeout(step, 0);
  };
  setTimeout(step, 30);
}
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest("[data-wmore]"); if (!b) return;
  const w = b.previousElementSibling; if (w) { w.classList.toggle("open"); b.textContent = w.classList.contains("open") ? "Mostrar menos" : `Ver todos os ${w.children.length} jogos`; }
});
function livePanel(st) {
  const wk = LIVE.gen ? st.week : st.week - 1;
  const played = [];
  for (const e of st.events) e.series.forEach((c, i) => { if (c.wk === wk) played.push({ e, c, i }); });
  if (!LIVE.gen && !played.length) return "";
  const pk = LIVE.peek;
  const card = ({ e, c, i }) => `<button type="button" class="btn sm wcard" data-wser="${e.id}|${i}" style="display:flex;gap:8px;align-items:center;text-align:left">${tbadge(c.a)} <b class="nw">${c.w[0]}–${c.w[1]}</b> ${tbadge(c.b)} <span class="mute small">${esc(e.short || e.name)} · ${esc(c.stage)}</span></button>`;
  return `<div class="panel" style="margin-bottom:12px;display:grid;gap:10px">
    ${pk ? `<div class="row sp"><div class="row" style="gap:10px"><span class="mute small">Próximo jogo</span>${tierChip(pk.tier)}<b>${esc(pk.name)}</b><span class="mute small">${esc(pk.stage)} · MD${pk.bo}</span></div>
      <div class="row" style="gap:10px">${tbadge(pk.a)} <b>${tname(pk.a)}</b> <span class="mute">x</span> <b>${tname(pk.b)}</b> ${tbadge(pk.b)} <span class="mute small">ELO ${st.elo[pk.a]} x ${st.elo[pk.b]}</span><button class="btn sm go" id="t-watch">Assistir ao vivo</button></div></div>` : `<div class="mute small">${LIVE.gen ? "Semana em andamento." : `Semana ${wk} encerrada.`}</div>`}
    ${LIVE.lastRound ? `<div class="small" style="color:var(--good)">${esc(LIVE.lastRound)}</div>` : ""}
    ${played.length ? `<div class="mute small">Jogos da semana ${wk} (${played.length}), do mais recente:</div><div class="row wcards" style="gap:6px">${played.slice(-12).reverse().map(card).join("")}</div>${Math.min(12, played.length) > 4 ? `<button type="button" class="btn sm wmore" data-wmore>Ver todos os ${Math.min(12, played.length)} jogos</button>` : ""}` : ""}
  </div>`;
}
// ---------- Painel da rodada ----------
function weekHasGames(st, w) { return st.events.some(e => e.phases.some(p => p.week === w)); }
function autoStartWeek(st) { if (SS.hold == null && !LIVE.gen && st.week <= 26 && weekHasGames(st, st.week)) { ensureWeek(); peekNext(); saveSeason(); } }
function teamSpan(id, cls, right) { const n = `<span class="nm ${cls || ""}">${tlink(id)}</span>`; return right ? `${n}${tbadge(id)}` : `${tbadge(id)}${n}`; }
function matchRow(e, slot) {
  const c = slot.idx != null ? e.series[slot.idx] : null;
  const pk = LIVE.peek, isNext = !c && pk && pk.ev === e.id && pk.a === slot.a && pk.b === slot.b;
  const wa = c && c.w[0] > c.w[1], draw = c && c.w[0] === c.w[1];
  const ca = c && !draw ? (wa ? "w" : "l") : "", cb = c && !draw ? (!wa ? "w" : "l") : "";
  // ELO: antes do jogo, quanto cada lado ganha (vitória) ou perde (derrota); depois, quanto mudou de fato.
  const sg = v => (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(v);
  const tg = id => ST(id) ? esc(ST(id).tag) : "?";
  let eloTxt = "";
  if (c && c.ed) eloTxt = `ELO <span class="${c.ed[0] >= 0 ? "good" : "bad"}">${tg(slot.a)} ${sg(c.ed[0])}</span> · <span class="${c.ed[1] >= 0 ? "good" : "bad"}">${tg(slot.b)} ${sg(c.ed[1])}</span>`;
  else if (!c && SS.st.elo[slot.a] != null && SS.st.elo[slot.b] != null) { const k = S.stakes(SS.st, e, slot.a, slot.b, slot.bo); eloTxt = `ELO ${SS.st.elo[slot.a]} <span class="small">(<span class="good">${sg(k[0][0])}</span>/<span class="bad">${sg(k[0][1])}</span>)</span> x ${SS.st.elo[slot.b]} <span class="small">(<span class="good">${sg(k[1][0])}</span>/<span class="bad">${sg(k[1][1])}</span>)</span>`; }
  if (eloTxt) eloTxt = `<span style="display:inline-block">${eloTxt}</span>`;
  const extra = `${slot.t ? slot.t : ""}${slot.g != null ? `${slot.t ? " · " : ""}${e.tier === "league" ? "Conferência " : "Grupo "}${"ABCD"[slot.g]}` : ""}`;
  const sub = c ? c.maps.map(m => `${mapById(m.m).name} ${m.s[0]}–${m.s[1]}`).join(" · ") + (draw ? ' · <span style="color:var(--t)">empate</span>' : "") + (eloTxt ? `<br>${eloTxt}` : "")
    : isNext ? `<span style="color:var(--t)">próximo jogo</span>${extra ? " · " + extra : ""} · ${eloTxt} <button class="btn sm go" id="t-watch" style="min-height:28px;padding:2px 10px">Assistir ao vivo</button>`
      : `${extra ? extra + " · " : ""}${eloTxt}`;
  return `<div class="mt ${isNext ? "next" : ""} ${c ? "click" : ""}" ${c ? `data-mser="${e.id}|${slot.idx}" role="button" tabindex="0"` : ""}>
    <div class="match"><span class="h">${teamSpan(slot.a, ca, true)}</span><span class="sc ${c ? "" : "pend"}">${c ? `${c.w[0]}–${c.w[1]}` : `MD${slot.bo}`}</span><span>${teamSpan(slot.b, cb)}</span></div>
    <div class="sub">${sub}</div></div>`;
}
function liveSwiss(e, rd) { // Swiss da fase a que a rodada pertence (inclui fases do Major)
  if (e.kind !== "major") return e.swiss ? { sw: e.swiss, order: S.swissStandings(e), seedOwner: e } : null;
  const n = +((rd && rd.label.match(/Fase (\d)/)) || [0, 0])[1] || (e.stages ? e.stages.length : 0);
  const stg = e.stages && e.stages[n - 1]; if (!stg) return null;
  if (stg.rec) return { sw: { rec: stg.rec }, order: stg.order, label: `Fase ${n}` };
  if (e.liveStage && e.liveStage.swiss) return { sw: e.liveStage.swiss, order: S.swissStandings(e.liveStage), label: `Fase ${n}` };
  return null;
}
function leagueTables(st, e, full) {
  if (!e.conf) return `<p class="mute" style="margin:0">A tabela aparece quando a liga começar.</p>`;
  const T = e.table, two = e.conf.length > 1, done = e.status === "done";
  const nRounds = e.rr ? e.rr.next : 0;
  return e.conf.map((_, ci) => {
    const order = S.leagueStandings(st, e, ci);
    return `${two ? `<div class="grp-title">Conferência ${"AB"[ci]}</div>` : ""}<table class="tb"><thead><tr><th>#</th><th>Equipe</th><th class="n" title="Jogos">J</th><th class="n" title="Vitórias 2–0">V</th><th class="n" title="Empates 1–1">E</th><th class="n" title="Derrotas 0–2">D</th><th class="n" title="Saldo de mapas">SM</th><th class="n" title="Pontos = mapas vencidos">Pts</th>${full ? '<th>Colocação</th>' : '<th class="n">ELO</th>'}</tr></thead><tbody>${order.map((id, i) => {
      const r = T[id], sm = r.mw - r.ml;
      return `<tr class="${i < 4 ? "z-q" : ""}"><td class="pos">${i + 1}</td><td>${tbadge(id)} ${tlink(id)}</td><td class="n">${r.j}</td><td class="n">${r.w}</td><td class="n">${r.d}</td><td class="n">${r.l}</td><td class="n">${sm > 0 ? "+" : ""}${sm}</td><td class="n"><b>${r.mw}</b></td>${full ? `<td class="small">${e.place[id] || ""}</td>` : `<td class="n small mute">${st.elo[id]}</td>`}</tr>`;
    }).join("")}</tbody></table>`;
  }).join("") + `<div class="legend"><span style="--c:var(--ct)">Playoffs (${two ? "top 4 de cada conferência, cruzados" : "top 4"})</span><span style="--c:transparent">MD2: cada mapa vencido vale 1 ponto. Desempate: saldo de mapas, vitórias, ELO.${done ? "" : ` ${nRounds} de ${e.rr.total} rodadas jogadas.`}</span></div>`;
}
function phaseTable(st, e, rd) {
  if (e.tier === "league" && !(rd && rd.ko)) return `<div class="panel scroll"><div class="card-h"><h3>Classificação</h3><span class="mute small">Todos contra todos · MD2${e.excluded ? ` · ${e.excluded.length} melhores da região fora` : ""}</span></div>${leagueTables(st, e, false)}</div>`;
  if (rd && rd.ko || (!rd && e.bracket)) {
    const ko = (e.rounds || []).filter(r => r.ko);
    return `<div class="panel"><div class="card-h"><h3>Chaveamento</h3><span class="mute small">${esc(e.name)}</span></div>${ko.map(r => `<div class="grp-title">${esc(r.label.split(" · ").pop())}</div>${r.list.map(sl => { const c = sl.idx != null ? e.series[sl.idx] : null; const wa = c && c.w[0] > c.w[1];
      return `<div class="tie"><span class="a ${c && wa ? "w" : ""}">${tlink(sl.a)} ${tbadge(sl.a)}</span><b class="n">${c ? `${c.w[0]}–${c.w[1]}` : "x"}</b><span class="${c && !wa ? "w" : ""}">${tbadge(sl.b)} ${tlink(sl.b)}</span></div>`; }).join("")}`).join("")}
      ${e.winner ? `<p style="margin:10px 0 0">Campeã: ${tbadge(e.winner)} <b>${tname(e.winner)}</b>${e.mvp ? ` · MVP ${esc(e.mvp.nick)}` : ""}</p>` : ""}</div>`;
  }
  if (e.kind === "gsl16" || e.kind === "gsl8" || e.kind === "de16") {
    const G = e.groups || [];
    const tables = G.map((g, gi) => {
      const rec = {}; g.seeds.forEach(id => rec[id] = [0, 0]);
      (e.rounds || []).forEach(r => r.list.forEach(sl => { if (sl.g === gi && sl.idx != null) { const c = e.series[sl.idx]; const wa = c.w[0] > c.w[1]; rec[wa ? sl.a : sl.b][0]++; rec[wa ? sl.b : sl.a][1]++; } }));
      const order = g.order.length ? g.order : [...g.seeds].sort((x, y) => (rec[y][0] - rec[y][1]) - (rec[x][0] - rec[x][1]) || g.seeds.indexOf(x) - g.seeds.indexOf(y));
      const done = g.order.length, adv = g.adv || 2;
      return `<div class="grp-title">Grupo ${g.name}</div><table class="tb"><thead><tr><th>#</th><th>Equipe</th><th class="n">V</th><th class="n">D</th></tr></thead><tbody>${order.map((id, i) => `<tr class="${done ? (i < adv ? "z-up" : "z-down") : (i < adv ? "z-qx" : "")}"><td class="pos">${i + 1}</td><td>${tbadge(id)} ${tlink(id)}</td><td class="n">${rec[id][0]}</td><td class="n">${rec[id][1]}</td></tr>`).join("")}</tbody></table>`;
    }).join("");
    return `<div class="panel"><div class="card-h"><h3>Fase de grupos</h3><span class="mute small">${G[0] && G[0].de ? "Eliminação dupla: 1º vai à semifinal, 2º e 3º às quartas" : "GSL, 2 classificam por grupo"}</span></div>${tables || '<p class="mute">Os grupos são sorteados quando o torneio começa.</p>'}
      <div class="legend"><span style="--c:var(--good)">Classificada</span><span class="lg-qx">Na zona de classificação</span><span style="--c:var(--bad)">Eliminada</span></div></div>`;
  }
  const L = liveSwiss(e, rd);
  if (!L) return `<div class="panel"><p class="mute" style="margin:0">A tabela aparece quando a fase começar.</p></div>`;
  const isLeague = e.tier === "league";
  const maps = {};
  if (isLeague) e.series.forEach(c => { if (!c.stage.startsWith("Fase de liga")) return; const d = c.w[0] - c.w[1]; maps[c.a] = (maps[c.a] || 0) + d; maps[c.b] = (maps[c.b] || 0) - d; });
  const rows = L.order.map((id, i) => {
    const [w, l] = L.sw.rec[id];
    let z = "";
    if (isLeague) z = i < 8 ? "z-q" : "";
    else z = w >= 3 ? "z-up" : l >= 3 ? "z-down" : (i < 8 ? "z-qx" : "");
    return `<tr class="${z}"><td class="pos">${i + 1}</td><td>${tbadge(id)} ${tlink(id)}</td><td class="n">${w}</td><td class="n">${l}</td>${isLeague ? `<td class="n">${(maps[id] || 0) > 0 ? "+" : ""}${maps[id] || 0}</td>` : ""}<td class="n small mute">${st.elo[id]}</td></tr>`;
  }).join("");
  const legend = isLeague ? `<span style="--c:var(--ct)">Playoffs (top 8)</span>` : `<span style="--c:var(--good)">Classificada (3 vitórias)</span><span class="lg-qx">Na zona de classificação</span><span style="--c:var(--bad)">Eliminada (3 derrotas)</span>`;
  return `<div class="panel scroll"><div class="card-h"><h3>${isLeague ? "Fase de liga" : L.label || "Fase suíça"}</h3><span class="mute small">${isLeague ? `5 rodadas MD3 · ${e.excluded ? e.excluded.length + " melhores da região fora" : ""}` : "3 vitórias classificam, 3 derrotas eliminam"}</span></div>
    <table class="tb"><thead><tr><th>#</th><th>Equipe</th><th class="n">V</th><th class="n">D</th>${isLeague ? '<th class="n">Mapas</th>' : ""}<th class="n">ELO</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="legend">${legend}</div></div>`;
}
function seasonRound(st) {
  const held = SS.hold != null && !LIVE.gen;
  const w = held ? SS.hold : st.week;
  let evs = st.events.filter(e => e.phases.some(p => p.week === w));
  let label = held ? `Semana ${w} (encerrada)` : `Semana ${w}`;
  if (!held && (!evs.length || w > 26)) { evs = st.events.filter(e => e.series.some(c => c.wk === w - 1)); label = `Semana ${w - 1} (encerrada)`; }
  const nextEv = st.events.filter(e => e.status !== "done" && Math.min(...e.phases.map(p => p.week)) > (w > 26 ? 99 : w)).sort((a, b) => Math.min(...a.phases.map(p => p.week)) - Math.min(...b.phases.map(p => p.week)))[0];
  const banner = `<div class="next-date"><div><span class="nd-when">${w > 26 ? "Semestre encerrado" : label}</span> <span class="mute small">${w <= 26 ? (() => { const [a, b] = S.weekDates(st.year, st.sem, w); return `${fmtDay(a)} a ${fmtDay(b)}`; })() : ""}</span></div>
    <div class="small">${held && st.week <= 26 ? `<span class="mute">"Próximo jogo" abre a semana ${st.week}.</span> ` : ""}${nextEv ? `Próximo torneio: ${tierChip(nextEv.tier)} <b>${esc(nextEv.name)}</b> na semana ${Math.min(...nextEv.phases.map(p => p.week))}${nextEv.status === "invited" ? " · convites enviados" : ""}` : ""}</div></div>`;
  if (!evs.length) return banner + `<div class="panel"><p class="mute" style="margin:0">Semana sem jogos. Use "Próximo jogo" para ir direto à próxima partida.</p></div>`;
  const e = evs.find(x => x.id === SS.rEv) || (LIVE.peek && evs.find(x => x.id === LIVE.peek.ev)) || evs[0];
  SS.rEv = e.id; // fica no torneio escolhido até o usuário trocar ou ele sair da semana
  const pills = evs.length > 1 ? `<div class="pills">${evs.map(x => `<button type="button" class="pill ${x.id === e.id ? "on" : ""}" data-rev="${x.id}">${esc(x.short || x.name)}${LIVE.peek && LIVE.peek.ev === x.id ? '<span class="dot"></span>' : ""}</button>`).join("")}</div>` : "";
  const rounds = e.rounds || [];
  let idx = SS.rIdx[e.id]; if (idx == null || idx >= rounds.length) idx = rounds.length - 1;
  const rd = rounds[idx];
  const roundCard = rd ? `<div class="panel"><div class="round-nav"><button class="btn sm" ${idx > 0 ? `data-rnav="${e.id}|${idx - 1}"` : "disabled"} aria-label="Rodada anterior">‹</button><h3>${esc(rd.label)}</h3><button class="btn sm" ${idx < rounds.length - 1 ? `data-rnav="${e.id}|${idx + 1}"` : "disabled"} aria-label="Próxima rodada">›</button></div>
      <div class="mute small" style="text-align:center;margin-bottom:6px">${tierChip(e.tier)} ${esc(e.name)} · ${esc(e.city)}${rd.wk ? ` · semana ${rd.wk}` : ""} · ${rd.list.filter(x => x.idx != null).length}/${rd.list.length} jogos</div>
      ${rd.list.map(sl => matchRow(e, sl)).join("")}${rd.bye ? `<div class="mt"><div class="sub">Folga nesta rodada: ${tname(rd.bye)} (conta como vitória)</div></div>` : ""}
      <div class="row" style="margin-top:10px;justify-content:center"><button class="btn sm" data-ev="${e.id}">Página do torneio</button></div></div>`
    : `<div class="panel"><h3>${esc(e.name)}</h3><p class="mute">Os confrontos aparecem quando a rodada começar.${e.teams.length ? ` ${e.teams.length} equipes ${e.tier === "league" ? "na liga" : "convidadas"}.` : ""}</p><button class="btn sm" data-ev="${e.id}">Página do torneio</button></div>`;
  const other = LIVE.peek && LIVE.peek.ev !== e.id ? st.events.find(x => x.id === LIVE.peek.ev) : null;
  const champ = e.status === "done" && e.qualified && !e.winner ? `<div class="champ"><div><div class="k">Classificadas · ${esc(e.name)}</div><div class="row" style="gap:10px;margin-top:6px;font-size:18px;font-weight:700">${e.qualified.map(id => `<span>${tbadge(id)} ${tlink(id)}</span>`).join("")}</div><div class="small" style="margin-top:4px">${e.rmr ? "Vão para a fase 1 do Major." : (() => { const p = st.events.find(x => x.id === e.parent); return p ? `Vão para ${esc(p.name)}.` : ""; })()}</div></div>
      <div class="row" style="gap:8px">${other ? `<button type="button" class="btn sm" data-rev="${other.id}">Ver ${esc(other.short || other.name)} (próximo jogo)</button>` : ""}<button class="btn sm" data-ev="${e.id}">Página do torneio</button></div></div>` : e.status === "done" && e.winner ? `<div class="champ"><div class="row" style="gap:14px">${badge(ST(e.winner) || { tag: "?", color: "#888" }, "lg")}<div><div class="k">Campeã · ${esc(e.name)}</div><div class="ct">${tlink(e.winner)}</div>
      <div class="small">${e.order && e.order[1] ? `Vice: ${tlink(e.order[1])}` : ""}${e.mvp ? ` · MVP <b>${esc(e.mvp.nick)}</b> (${f2(e.mvp.rating)})` : ""} · ${fmt$(Math.round(e.prize * 0.4))} em prêmio</div></div></div>
      <div class="row" style="gap:8px">${other ? `<button type="button" class="btn sm" data-rev="${other.id}">Ver ${esc(other.short || other.name)} (próximo jogo)</button>` : ""}<button class="btn sm" data-ev="${e.id}">Página do torneio</button></div></div>` : "";
  return banner + pills + champ + `<div class="two rdf">${phaseTable(st, e, rd)}${roundCard}</div>`;
}
function seasonCalendar(st) {
  const rows = [];
  for (let w = 1; w <= 26; w++) {
    const [a, b] = S.weekDates(st.year, st.sem, w);
    const inv = e => e.tier !== "league" && e.tier !== "qual" && (e.inviteWeek ? e.inviteWeek === w : Math.min(...e.phases.map(p => p.week)) - 1 === w);
    const all = st.events.filter(e => e.phases.some(p => p.week === w) || inv(e));
    // Classificatórios do calendário em blocos ficam agrupados numa linha que abre.
    const bq = all.filter(e => e.tier === "qual" && e.block), evs = all.filter(e => !(e.tier === "qual" && e.block));
    const items = evs.map(e => {
      const phases = e.phases.filter(p => p.week === w).map(p => ({ qualifier: "chave", rmrClose: "", leagueRR: e.rr ? `rodadas ${e.rr.per[w] ? "(" + e.rr.per[w] + ")" : ""}` : "rodadas", leagueRound: "rodada", leaguePlayoffs: "playoffs", gslGroups: e.rmr ? "grupos" : "grupos + playoffs", swiss: e.rmr || e.block ? "suíço" : "suíço + playoffs", deGroups: "grupos (eliminação dupla)", playoffs6: "playoffs", playoffs8: e.kind === "major" || e.block ? "playoffs" : "", playoffs4: "", majorStage: `fase ${p.stage}` })[p.run]).filter(Boolean);
      const label = inv(e) ? (e.tier === "major" ? "corte do ranking e convites diretos" : "convites") : phases.join(", ");
      const result = e.status === "done" && eventWeeks(e)[1] === w ? (e.winner ? ` · <b>${tname(e.winner)}</b> campeã` : e.qualified ? ` · ${e.qualified.map(id => ST(id) ? esc(ST(id).tag) : id).join(", ")}` : "") : "";
      return `<button type="button" class="btn sm" data-ev="${e.id}" style="text-align:left;min-height:38px">${tierChip(e.tier)} ${esc(e.name)} <span class="mute small">${esc(e.city)}${label ? " · " + label : ""}</span>${result}</button>`;
    });
    if (bq.length) {
      const done = bq.filter(e => e.status === "done").length;
      items.unshift(`<details style="width:100%"><summary class="small" style="cursor:pointer">${tierChip("qual")} <b>${bq.length} classificatórios</b> do bloco ${bq[0].block} <span class="mute">online, em cascata · ${done ? `${done} encerrados` : "tier 1, depois tier 2, depois tier 3"}</span></summary><div class="row" style="gap:6px;margin-top:6px">${bq.map(e => `<button type="button" class="btn sm" data-ev="${e.id}" style="text-align:left">${esc(e.name)}${e.qualified ? ` · <span class="small">${e.qualified.map(id => ST(id) ? esc(ST(id).tag) : id).join(", ")}</span>` : ""}</button>`).join("")}</div></details>`);
    }
    const cur = w === st.week;
    rows.push(`<tr style="${cur ? "background:#1e222a" : ""}"><td class="n" style="vertical-align:top"><b>${w}</b></td><td class="small mute" style="vertical-align:top">${fmtDay(a)} a ${fmtDay(b)}</td><td><div class="row" style="gap:6px">${items.join("") || `<span class="mute small">${w === 1 ? "Pré-temporada" : "Semana livre"}</span>`}${cur ? ' <span class="role" style="background:#3a2f17;color:var(--t)">próxima</span>' : ""}</div></td></tr>`);
  }
  return `<div class="panel scroll"><table class="cal"><thead><tr><th class="n">Sem.</th><th>Datas</th><th>Competições</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}
function spark(arr) {
  if (!arr || arr.length < 2) return "";
  const lo = Math.min(...arr), hi = Math.max(...arr), W = 90, H = 24, r = hi - lo || 1;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline fill="none" stroke="var(--ct)" stroke-width="1.5" points="${arr.map((v, i) => `${(i / (arr.length - 1) * (W - 2) + 1).toFixed(1)},${(H - 2 - (v - lo) / r * (H - 4)).toFixed(1)}`).join(" ")}"/></svg>`;
}
function seasonRanking(st) {
  const reg = SS.region === "Todas" ? null : SS.region;
  const list = S.rankList(st, SD(), reg);
  const Q = st.majorQuota || S.DEFAULT_QUOTA, LC = { "Europa": S.RMR["Europa"].size, "Américas": S.RMR["Américas"].size, "Ásia": S.RMR["Ásia"].size };
  const regPos = {}; for (const r of S.REGIONS) S.rankList(st, SD(), r).forEach((id, i) => regPos[id] = i);
  const leagueTeams = new Set(st.events.filter(e => e.tier === "league").flatMap(e => e.teams));
  const inLeague = id => leagueTeams.size ? leagueTeams.has(id) : false;
  const blocks = st.events.some(e => e.block), D = blocks ? S.majorDirect(st, SD()) : null;
  const rmrPos = {}; if (D) for (const r of S.REGIONS) S.rankList(st, SD(), r).filter(id => !D.all.has(id)).forEach((id, i) => rmrPos[id] = i);
  const zone = id => { const r = S.regionOf(ST(id)), i = regPos[id]; if (D) return D.all.has(id) ? "z-up" : rmrPos[id] < LC[r] ? "z-po" : ""; return i < Q[r] ? "z-up" : i < Q[r] + LC[r] ? "z-po" : ""; };
  const MS = st.majorSlots || { s3: { "Europa": 5, "Américas": 2, "Ásia": 1 }, s2: { "Europa": 5, "Américas": 2, "Ásia": 1 } };
  return `<div class="panel row" style="margin-bottom:12px"><label>Região${seg("t-region", SS.region, [["Todas", "Global"], ["Américas", "Américas"], ["Ásia", "Ásia e Oceania"], ["Europa", "Europa"]])}</label>
    <p class="note" style="margin:0;flex:1;min-width:220px">ELO atualizado a cada série, com peso maior em torneios maiores. Começa em 1.350 a 1.800 conforme os pontos da Valve e volta 10% para 1.500 entre semestres.</p></div>
  <div class="panel scroll"><table class="tb rk"><thead><tr><th class="n">#</th><th>Equipe</th><th>Região</th><th class="n">ELO</th><th class="n">Semana</th><th>Evolução</th><th class="n">Desgaste</th><th class="n">Títulos no ano</th><th class="n">Prêmios</th></tr></thead><tbody>${list.map((id, i) => {
    const h = st.eloHist[id] || [], d = h.length > 1 ? h[h.length - 1] - h[h.length - 2] : 0;
    const titles = (st.titles[id] || []).filter(t => t.y === st.year).length;
    return `<tr class="${zone(id)}"><td class="pos">${i + 1}</td><td>${tbadge(id)} ${tlink(id)}${inLeague(id) ? ' <span class="mute small">liga</span>' : ""}</td><td class="small">${esc(S.regionOf(ST(id)))} ${regPos[id] + 1}º</td><td class="n"><b>${st.elo[id]}</b></td><td class="n ${d > 0 ? "good" : d < 0 ? "bad" : "mute"}">${d > 0 ? "+" : ""}${d}</td><td>${spark(h)}</td><td class="n">${"●".repeat(Math.round(st.fatigue[id] || 0)) || '<span class="mute">—</span>'}</td><td class="n">${titles || ""}</td><td class="n small">${fmt$(st.earnings[id] || 0)}</td></tr>`;
  }).join("")}</tbody></table><div class="legend">${D ? `<span style="--c:var(--good)">Vaga direta no Major pelo ranking atual: Stage 3 com Europa ${MS.s3["Europa"]}, Américas ${MS.s3["Américas"]} e Ásia ${MS.s3["Ásia"]}; Stage 2 com ${MS.s2["Europa"]}, ${MS.s2["Américas"]} e ${MS.s2["Ásia"]} (conforme o Major anterior)</span><span style="--c:var(--t)">Convite para o RMR da região (Stage 1: Europa 6, Américas 6, Ásia 4)</span>` : `<span style="--c:var(--good)">Vaga direta no Major (fases 2 e 3) pelo ranking atual: Europa ${Q["Europa"]}, Américas ${Q["Américas"]}, Ásia ${Q["Ásia"]}, conforme o Major anterior</span><span style="--c:var(--t)">Convite para o RMR da região (vagas da fase 1)</span><span style="--c:transparent">"liga": disputa a liga regional</span>`}</div></div>`;
}
function seasonStats(st) {
  const list = S.topPlayers(st, SS.minMaps).slice(0, 40);
  const titles = st.events.filter(e => e.status === "done" && e.winner);
  return `<div class="livegrid" style="margin-top:0"><div class="panel scroll"><div class="row sp" style="margin-bottom:8px"><h3>Melhores jogadores de ${st.year}</h3><label class="chk" style="font-size:14px">Mínimo de mapas <input type="number" id="t-minmaps" value="${SS.minMaps}" min="1" style="width:80px;min-height:36px"></label></div>
    <table class="stt"><thead><tr><th class="n">#</th><th>Jogador</th><th>Equipe</th><th class="n">Mapas</th><th class="n">K–D</th><th class="n">ADR</th><th class="n">KAST</th><th class="n">Rating</th></tr></thead><tbody>${list.map((p, i) => `<tr><td class="n">${i + 1}</td><td><b>${plink(p.pid)}</b></td><td>${ST(p.team) ? esc(ST(p.team).tag) : ""}</td><td class="n">${p.maps}</td><td class="n">${p.s.k}–${p.s.d}</td><td class="n">${f1(p.d.adr)}</td><td class="n">${f1(p.d.kast)}%</td><td class="n rt ${ratingCls(p.d.rating)}">${f2(p.d.rating)}</td></tr>`).join("") || '<tr><td colspan="8" class="mute">Ninguém com mapas suficientes ainda.</td></tr>'}</tbody></table></div>
    <div class="panel scroll"><h3 style="margin-bottom:8px">Campeões do semestre</h3><table><tbody>${titles.map(e => `<tr><td>${tierChip(e.tier)}</td><td><button class="btn sm" data-ev="${e.id}">${esc(e.name)}</button></td><td>${tbadge(e.winner)} ${tname(e.winner)}</td><td class="small mute">${e.mvp ? "MVP " + esc(e.mvp.nick) : ""}</td></tr>`).join("") || '<tr><td class="mute">Nenhum torneio terminou ainda.</td></tr>'}</tbody></table></div></div>`;
}
// ---------- Modo gestor ----------
const GM = MK.GM;
// Ações só entre semanas: o replay da semana parte do estado do começo dela. Se a semana foi só preparada (nenhum jogo
// disputado), ela é descartada e volta ao começo antes da ação.
const gmIdle = () => !LIVE.gen || LIVE.cursor === 0;
function gmPrep() { if (LIVE.gen && LIVE.cursor === 0 && LIVE.snap) { SS.st = JSON.parse(LIVE.snap); LIVE.gen = null; LIVE.peek = null; LIVE.snap = null; LIVE.lastRound = null; } }
const ROLES_G = ["Rifler", "Entry", "Lurker", "AWPer", "Suporte"];
function seasonManager(st) {
  const W = SD(), teams = st.gm && st.gm.teams ? Object.entries(st.gm.teams) : [];
  if (SS.gmTeam && !(st.gm && st.gm.teams[SS.gmTeam])) SS.gmTeam = null;
  if (!SS.gmTeam && teams.length) SS.gmTeam = teams[0][0];
  const idle = gmIdle(), win = GM.inWindow(st);
  const all = st.teams.filter(id => W.teams[id]).sort((a, b) => W.teams[a].name.localeCompare(W.teams[b].name));
  const head = `<div class="panel" style="margin-bottom:12px"><div class="row sp"><h2>Equipes geridas</h2><span class="small ${win ? "good" : "mute"}">${win ? "Janela de transferências aberta: dá para comprar e pagar multa até avançar para o próximo semestre." : "Durante o semestre: só livres e banco. Compras na janela (depois do Major)."}</span></div>
    ${!idle ? `<p class="small" style="color:var(--t)">Há uma semana em andamento. Termine a semana para agir (as ações só valem entre semanas).</p>` : ""}
    ${SS.gmMsg ? `<p class="small" style="margin:8px 0;padding:8px 10px;border-radius:8px;background:var(--line)">${esc(SS.gmMsg)}</p>` : ""}
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">${teams.map(([id, g]) => `<span class="row" style="gap:4px"><button type="button" class="btn sm ${SS.gmTeam === id ? "go" : ""}" data-gmsel="${id}">${tbadge(id)} ${esc(W.teams[id] ? W.teams[id].name : id)} <span class="mute small">· ${esc(g.who)}</span>${(() => { const n = ((st.gm && st.gm.inbox) || []).filter(o => o.to === id && o.status === "pendente").length; return n ? ` <span class="role" style="background:#3a2f17;color:var(--t)">${n} ${n > 1 ? "propostas" : "proposta"}</span>` : ""; })()}</button><button type="button" class="btn sm" data-gmdel="${id}" title="Devolver à IA">✕</button></span>`).join("") || '<span class="mute small">Nenhuma equipe gerida ainda. A IA cuida de todas.</span>'}</div>
    <div class="row" style="gap:8px;margin-top:10px;align-items:flex-end;flex-wrap:wrap"><label>Equipe<select id="gm-add-t">${all.filter(id => !(st.gm && st.gm.teams[id])).map(id => `<option value="${id}">${esc(W.teams[id].name)}</option>`).join("")}</select></label><label>Gestor (Discord)<input id="gm-add-w" placeholder="nome no Discord" style="width:160px"></label><button type="button" class="btn" id="gm-add" ${idle ? "" : "disabled"}>Passar para gestor</button></div>
    <p class="note">Equipe gerida: a IA não contrata, não vende, não renova, não manda para o banco e não dá disband. Outras equipes da IA não compram jogadores dela. Se faltar titular no começo de uma semana, o sistema sobe alguém do banco ou faz uma contratação de emergência de um livre por 1 semestre.</p></div>`;
  if (!SS.gmTeam) return head;
  const t = W.teams[SS.gmTeam], id = SS.gmTeam, Sx = MK.si(st);
  const pay = MK.payroll(W, t), rank = S.rankList(st, W).indexOf(id) + 1;
  const row = (pid, starter) => { const p = W.players[pid]; if (!p) return ""; const left = p.ct ? p.ct.end - Sx + 1 : 0, canRenew = p.ct && p.ct.end - Sx <= 1;
    const swapSel = !starter ? `<select data-gmswapto="${pid}"><option value="">${t.players.length < 5 ? "subir para os titulares" : "no lugar de…"}</option>${t.players.map(x => `<option value="${x}">${esc(W.players[x].nick)}</option>`).join("")}</select>` : "";
    const sure = SS.gmSure === pid;
    return `<tr><td>${ccChip(p.country)} ${plink(p.id)}${p.igl ? ' <span class="role">IGL</span>' : ""}${starter ? "" : ' <span class="mute small">banco</span>'}</td><td class="small">${esc(p.role)}</td><td class="n">${E.ovr(p)}</td><td class="n">${ageOf(p)}</td><td class="n small">${p.ct ? fmt$(p.ct.sal) : "—"}</td><td class="small ${left <= 1 ? "bad" : ""}">${p.ct ? `${MK.semLabel(p.ct.end)} (${left} sem.)` : "—"}</td>
      <td class="small"><div class="row" style="gap:4px;flex-wrap:wrap">${starter ? `<button type="button" class="btn sm" data-gmbench="${pid}" ${idle ? "" : "disabled"}>Banco</button>` : `${swapSel}<button type="button" class="btn sm" data-gmup="${pid}" ${idle ? "" : "disabled"}>Subir</button>`}
      ${canRenew ? `<input type="number" data-gmrsal="${pid}" value="${p.ct.sal}" step="500" style="width:110px" title="Salário por semestre"><input type="number" data-gmrlen="${pid}" value="2" min="1" max="10" style="width:52px" title="Semestres"><button type="button" class="btn sm" data-gmrenew="${pid}" ${idle ? "" : "disabled"}>Renovar</button>` : ""}
      <button type="button" class="btn sm" data-gmrel="${pid}" ${idle ? "" : "disabled"}>${sure ? "Confirmar dispensa" : "Dispensar"}</button></div></td></tr>`; };
  const F = SS.gmF;
  const res = GM.filter(st, W, id, F);
  const opt = (v, l, cur) => `<option value="${v}" ${String(cur ?? "") === String(v) ? "selected" : ""}>${l}</option>`;
  const resRows = res.map(x => { const open = SS.gmOpen === x.pid;
    return `<tr><td>${ccChip(x.country)} ${plink(x.pid)}${x.igl ? ' <span class="role">IGL</span>' : ""}</td><td class="small">${x.team ? `${tbadge(x.team)}${x.bench ? " banco" : ""}` : '<span class="mute">livre</span>'}</td><td class="small">${esc(x.role)}</td><td class="n">${x.age}</td><td class="n">${x.ovr}</td><td class="n">${x.pa}</td><td class="n small">${fmt$(x.sal)}</td><td class="n small">${x.team ? fmt$(x.fee) : "—"}</td><td class="n small">${x.clause ? fmt$(x.clause) : "—"}</td><td class="small">${x.chanceLabel}</td>
      <td class="small">${x.blocked ? `<span class="mute">${esc(x.blocked)}</span>` : `<button type="button" class="btn sm" data-gmopen="${x.pid}" ${idle ? "" : "disabled"}>${open ? "Fechar" : "Propor"}</button>`}</td></tr>
      ${open && !x.blocked ? `<tr><td colspan="11"><div class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><label>Salário por semestre<input type="number" id="gm-o-sal" value="${x.sal}" step="500" style="width:120px"></label><label>Semestres<input type="number" id="gm-o-len" value="2" min="1" max="10" style="width:70px"></label>${x.team ? `<label>Transferência<input type="number" id="gm-o-fee" value="${x.fee}" step="1000" style="width:130px"></label>` : ""}<button type="button" class="btn go" data-gmsend="${x.pid}">Enviar proposta</button>${x.team && x.clause ? `<button type="button" class="btn" data-gmclause="${x.pid}">Pagar multa (${fmt$(x.clause)})</button>` : ""}<span class="small mute">Caixa: ${fmt$(t.budget || 0)}. O jogador decide pelo salário, pelo nível da equipe e por mudar de região ou de idioma; o clube vende se a oferta chegar ao que ele pede.</span></div></td></tr>` : ""}`; }).join("");
  const others = teams.filter(([x]) => x !== id);
  const log = (st.mkt.feed || []).filter(x => (x.teams || []).includes(id) && x.k === "gestor").slice(-12).reverse();
  return head + `<div class="panel" style="margin-bottom:12px"><div class="row sp"><h2>${tbadge(id)} ${esc(t.name)}</h2><span class="small mute">gestor: ${esc(st.gm.teams[id].who)}</span></div>
    <div class="kpis" style="margin-top:8px">${[[fmt$(t.budget || 0), "caixa"], [fmt$(pay), "folha por semestre"], [`${rank}º`, "ranking global"], [Math.round(CSChem.chem(W, t)), "entrosamento"], [`${t.players.length}+${(t.bench || []).length}`, `titulares + banco (máx. ${MK.BENCH_MAX})`], [esc(t.home || t.region), "região (trava: até 2 de fora)"]].map(([v, l]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`).join("")}</div>
    <div class="scroll" style="margin-top:10px"><table class="tw"><thead><tr><th>Jogador</th><th>Função</th><th class="n">OVR</th><th class="n">Idade</th><th class="n">Salário</th><th>Contrato até</th><th>Ações</th></tr></thead><tbody>${t.players.map(x => row(x, true)).join("")}${(t.bench || []).map(x => row(x, false)).join("")}</tbody></table></div>
    <p class="note">Renovação abre no último ano de contrato. Contrato que acaba sem renovação: o jogador sai livre na virada do semestre. Dispensar custa 30% do salário que falta pagar.</p></div>
  ${(() => { const inbox = ((st.gm && st.gm.inbox) || []).filter(o => o.to === id).slice().reverse(); if (!inbox.length) return "";
    const pend = inbox.filter(o => o.status === "pendente"), old = inbox.filter(o => o.status !== "pendente").slice(0, 10);
    return `<div class="panel" style="margin-bottom:12px"><div class="row sp"><h2>Propostas recebidas</h2><span class="small mute">${pend.length ? `${pend.length} em aberto até a virada do semestre` : "nenhuma em aberto"}</span></div>
      ${pend.length ? `<div class="scroll" style="margin-top:8px"><table class="tw"><thead><tr><th>De</th><th>Jogador</th><th class="n">Oferta</th><th class="n">Multa</th><th>Interesse do jogador</th><th>Resposta</th></tr></thead><tbody>${pend.map(o => { const p = W.players[o.pid]; return `<tr><td>${tbadge(o.from)} ${esc(W.teams[o.from].name)}</td><td>${plink(o.pid)} <span class="mute small">${p ? esc(p.role) + " · " + E.ovr(p) : ""}</span></td><td class="n"><b>${fmt$(o.fee)}</b></td><td class="n small">${p && p.ct ? fmt$(MK.clause(st, p)) : "—"}</td><td class="small">${esc(o.interest)}</td>
        <td><div class="row" style="gap:4px;flex-wrap:wrap"><button type="button" class="btn sm go" data-gmacc="${o.id}" ${idle ? "" : "disabled"}>Aceitar</button><button type="button" class="btn sm" data-gmrej="${o.id}" ${idle ? "" : "disabled"}>Recusar</button><input type="number" data-gmcv="${o.id}" value="${Math.round(o.fee * 1.25)}" step="10000" style="width:120px"><button type="button" class="btn sm" data-gmctr="${o.id}" ${idle ? "" : "disabled"}>Contraproposta</button></div></td></tr>`; }).join("")}</tbody></table></div>` : ""}
      ${old.length ? `<details style="margin-top:8px"><summary class="small" style="cursor:pointer">Anteriores (${old.length})</summary>${old.map(o => `<p class="small" style="margin:4px 0"><span class="mute">${o.y} · ${o.s}º sem.</span> ${esc(W.teams[o.from] ? W.teams[o.from].name : o.from)} · ${esc(o.nick)} · ${fmt$(o.fee)}${o.kind === "multa" ? " (multa)" : ""} · <b>${esc(o.status)}</b></p>`).join("")}</details>` : ""}
      <p class="note">As propostas chegam quando a janela abre, no fim do Major. Equipes da IA vão atrás de quem melhora o time delas, respeitando a trava de região e o perfil de contratação. Aceitar fecha o acordo entre os clubes, mas o jogador ainda decide se vai. Na contraproposta, a equipe aceita se o valor couber no que ela está disposta a pagar; se não couber, desiste. O que ficar sem resposta expira na virada do semestre. Uma equipe rica pode pagar a multa rescisória direto, sem negociar, quando ela é barata para o nível do jogador. Renovar o contrato aumenta a multa.</p></div>`; })()}
  <div class="panel" style="margin-bottom:12px"><h2>Mercado</h2>
    <div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end;margin-top:8px">
      <label>Nome<input id="gmf-q" value="${esc(F.q || "")}" style="width:120px"></label>
      <label>Situação<select id="gmf-status">${opt("", "todos", F.status)}${opt("livre", "livres", F.status)}${opt("contratado", "com contrato", F.status)}</select></label>
      <label>Função<select id="gmf-role">${opt("", "todas", F.role)}${ROLES_G.map(r => opt(r, r, F.role)).join("")}</select></label>
      <label>IGL<select id="gmf-igl">${opt("", "tanto faz", F.igl ? "1" : "")}${opt("1", "só IGL", F.igl ? "1" : "")}</select></label>
      <label>Região<select id="gmf-region">${opt("", "todas", F.region)}${S.REGIONS.map(r => opt(r, r, F.region)).join("")}</select></label>
      <label>País<input id="gmf-country" value="${esc(F.country || "")}" placeholder="BR" style="width:56px"></label>
      <label>Idade<span class="row" style="gap:4px"><input type="number" id="gmf-amin" value="${F.ageMin || ""}" style="width:56px"><input type="number" id="gmf-amax" value="${F.ageMax || ""}" style="width:56px"></span></label>
      <label>OVR mín.<input type="number" id="gmf-ovr" value="${F.ovrMin || ""}" style="width:64px"></label>
      <label>Potencial mín.<input type="number" id="gmf-pot" value="${F.potMin || ""}" style="width:64px"></label>
      <label>Transferência máx.<input type="number" id="gmf-fee" value="${F.feeMax || ""}" step="10000" style="width:120px"></label>
      <button type="button" class="btn go" id="gmf-go">Filtrar</button></div>
    <div class="scroll" style="margin-top:10px"><table class="tw"><thead><tr><th>Jogador</th><th>Equipe</th><th>Função</th><th class="n">Idade</th><th class="n">OVR</th><th class="n">Pot.</th><th class="n">Pede (sem.)</th><th class="n">Transferência</th><th class="n">Multa</th><th>Chance</th><th></th></tr></thead><tbody>${resRows || '<tr><td colspan="11" class="mute">Ninguém nesse filtro.</td></tr>'}</tbody></table></div>
    <p class="note">Mostra até 60 jogadores, do maior OVR para o menor. "Pede" é o salário que o jogador espera nesta equipe; "Transferência" é o que o clube pede (o dobro se ele chegou há menos de 2 semestres); "Chance" é a estimativa de o jogador topar com esse salário. Quem recusa só aceita conversar de novo na semana seguinte. Contratado entra como titular se houver vaga (respeitando a trava de região) ou vai para o banco.</p></div>
  ${others.length ? `<div class="panel" style="margin-bottom:12px"><h3>Transferência entre equipes geridas</h3><div class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:8px"><label>Jogador da ${esc(t.name)}<select id="gmt-p">${[...t.players, ...(t.bench || [])].map(x => `<option value="${x}">${esc(W.players[x].nick)}</option>`).join("")}</select></label><label>Para<select id="gmt-to">${others.map(([x]) => `<option value="${x}">${esc(W.teams[x].name)}</option>`).join("")}</select></label><label>Valor<input type="number" id="gmt-fee" value="0" step="10000" style="width:120px"></label><label>Salário<input type="number" id="gmt-sal" value="" placeholder="automático" style="width:110px"></label><label>Semestres<input type="number" id="gmt-len" value="2" min="1" max="10" style="width:60px"></label><button type="button" class="btn" id="gmt-go" ${idle && win ? "" : "disabled"}>Transferir</button></div><p class="note">Acerto feito entre os gestores (no Discord). Só na janela entre semestres.</p></div>` : ""}
  <div class="panel"><h3 style="margin-bottom:8px">Ações da gestão</h3>${log.length ? log.map(x => `<p class="small" style="margin:4px 0"><span class="mute">${x.y} · ${x.s}º sem · sem. ${x.w}</span> ${esc(x.txt)}</p>`).join("") : '<p class="mute small">Nada ainda.</p>'}</div>`;
}
function bindManager(el) {
  const id = SS.gmTeam;
  // Toda ação passa por aqui: descarta a semana só preparada e usa o estado atual.
  const act = f => { if (!gmIdle()) return; gmPrep(); done(f(SS.st, SD())); };
  const ctx = { news: (s, w, txt, k) => { s.news.push({ y: s.year, s: s.sem, w, text: txt, kind: k || "info" }); }, provisional: (s, x, n) => { s.prov = s.prov || {}; s.prov[x] = Math.min(16, Math.max(s.prov[x] || 0, n)); } };
  const done = r => { SS.gmMsg = r.msg; SS.gmSure = null; if (r.ok) SS.gmOpen = null; saveSeason(); renderTemporada(); };
  const q = s => el.querySelector(s), num = s => { const v = q(s) && q(s).value; return v === "" || v == null ? undefined : +v; };
  el.querySelectorAll("[data-gmsel]").forEach(b => b.onclick = () => { SS.gmTeam = b.dataset.gmsel; SS.gmOpen = null; SS.gmMsg = null; renderTemporada(); });
  el.querySelectorAll("[data-gmdel]").forEach(b => b.onclick = () => act((st, W) => { GM.setTeam(st, W, b.dataset.gmdel, null, false); return { ok: true, msg: `${W.teams[b.dataset.gmdel].name} volta para a IA.` }; }));
  const add = q("#gm-add"); if (add) add.onclick = () => { const tid = q("#gm-add-t").value, who = q("#gm-add-w").value.trim() || "Gestor"; if (!tid) return; act((st, W) => { GM.setTeam(st, W, tid, who, true); SS.gmTeam = tid; return { ok: true, msg: `${W.teams[tid].name} agora é gerida por ${who}.` }; }); };
  if (!id || !gmIdle()) { const fg = q("#gmf-go"); if (fg) fg.onclick = () => readFilter(); return; }
  function readFilter() {
    SS.gmF = { q: q("#gmf-q").value.trim() || undefined, status: q("#gmf-status").value || undefined, role: q("#gmf-role").value || undefined, igl: q("#gmf-igl").value === "1" || undefined, region: q("#gmf-region").value || undefined, country: q("#gmf-country").value.trim() || undefined,
      ageMin: num("#gmf-amin"), ageMax: num("#gmf-amax"), ovrMin: num("#gmf-ovr"), potMin: num("#gmf-pot"), feeMax: num("#gmf-fee") };
    SS.gmOpen = null; renderTemporada();
  }
  q("#gmf-go").onclick = readFilter;
  el.querySelectorAll("[data-gmbench]").forEach(b => b.onclick = () => act((st, W) => GM.swap(st, W, id, b.dataset.gmbench, null, ctx)));
  el.querySelectorAll("[data-gmup]").forEach(b => b.onclick = () => { const pid = b.dataset.gmup, sel = el.querySelector(`[data-gmswapto="${pid}"]`), out = sel && sel.value || null; act((st, W) => GM.swap(st, W, id, out, pid, ctx)); });
  el.querySelectorAll("[data-gmrenew]").forEach(b => b.onclick = () => { const pid = b.dataset.gmrenew, o = { sal: +el.querySelector(`[data-gmrsal="${pid}"]`).value, len: +el.querySelector(`[data-gmrlen="${pid}"]`).value }; act((st, W) => GM.renew(st, W, id, pid, o, ctx)); });
  el.querySelectorAll("[data-gmrel]").forEach(b => b.onclick = () => { const pid = b.dataset.gmrel; if (SS.gmSure !== pid) { SS.gmSure = pid; renderTemporada(); return; } act((st, W) => GM.release(st, W, id, pid, ctx)); });
  el.querySelectorAll("[data-gmopen]").forEach(b => b.onclick = () => { SS.gmOpen = SS.gmOpen === b.dataset.gmopen ? null : b.dataset.gmopen; renderTemporada(); });
  el.querySelectorAll("[data-gmsend]").forEach(b => b.onclick = () => { const o = { sal: num("#gm-o-sal"), len: num("#gm-o-len"), fee: num("#gm-o-fee") }; act((st, W) => GM.offer(st, W, id, b.dataset.gmsend, o, ctx)); });
  el.querySelectorAll("[data-gmclause]").forEach(b => b.onclick = () => { const o = { sal: num("#gm-o-sal"), len: num("#gm-o-len"), clause: true }; act((st, W) => GM.offer(st, W, id, b.dataset.gmclause, o, ctx)); });
  el.querySelectorAll("[data-gmacc]").forEach(b => b.onclick = () => act((st, W) => GM.respond(st, W, b.dataset.gmacc, "aceitar", null, ctx)));
  el.querySelectorAll("[data-gmrej]").forEach(b => b.onclick = () => act((st, W) => GM.respond(st, W, b.dataset.gmrej, "recusar", null, ctx)));
  el.querySelectorAll("[data-gmctr]").forEach(b => b.onclick = () => { const v = +el.querySelector(`[data-gmcv="${b.dataset.gmctr}"]`).value; act((st, W) => GM.respond(st, W, b.dataset.gmctr, "contra", v, ctx)); });
  const tg = q("#gmt-go"); if (tg) tg.onclick = () => { const to = q("#gmt-to").value, pid = q("#gmt-p").value, fee = num("#gmt-fee") || 0, sal = num("#gmt-sal"), len = num("#gmt-len") || 2; act((st, W) => GM.transfer(st, W, id, to, pid, fee, sal, len, ctx)); };
}

// ---------- Prêmios ----------
const AWS = { y: null };
const evpLine = e => (e.evps && e.evps.length ? `EVPs: ${e.evps.map(x => plink(x.pid)).join(", ")}` : "");
function honorChips(st, pid, y) {
  const h = ((st.honors || {})[pid] || []).filter(x => y == null || x.y === y);
  const m = h.filter(x => x.k === "mvp").length, v = h.filter(x => x.k === "evp").length;
  return `<span class="hc">${m ? `<span class="role" style="color:var(--t)">${m} MVP</span>` : ""}${v ? ` <span class="role">${v} EVP</span>` : ""}</span>`;
}
function seasonAwards(st) {
  const W = SD(), years = Object.keys(st.top20 || {}).map(Number).sort((a, b) => b - a);
  const y = AWS.y && (AWS.y === st.year || years.includes(AWS.y)) ? AWS.y : st.year;
  const live = y === st.year;
  const list = live ? CSAwards.yearScores(st, W).slice(0, 20).map((x, i) => ({ ...x, rank: i + 1 })) : st.top20[y];
  const p1 = n => (+n).toFixed(1);
  const rows = list.map(x => `<tr${x.rank <= 3 ? ' style="font-weight:600"' : ""}><td class="pos">${x.rank}</td><td>${x.country ? ccChip(x.country) + " " : ""}<b>${plink(x.pid)}</b> ${honorChips(st, x.pid, y)}</td><td>${ST(x.team) ? tbadge(x.team) : '<span class="mute">—</span>'}</td><td class="n x">${x.maps}</td><td class="n rt ${ratingCls(x.rating)}">${f2(x.rating)}</td><td class="n x">${x.big != null ? f2(x.big) : "—"}</td><td class="n x">${p1(x.pts.rating)}</td><td class="n x">${p1(x.pts.big)}</td><td class="n x">${p1(x.pts.res)}</td><td class="n x">${p1(x.pts.awd)}</td><td class="n x">${x.pts.cons > 0 ? "+" : ""}${p1(x.pts.cons)}</td><td class="n"><b>${p1(x.total)}</b></td></tr>`).join("");
  // MVPs e EVPs do ano, por torneio (a partir das honrarias)
  const byEv = {};
  for (const [pid, hs] of Object.entries(st.honors || {})) for (const h of hs) if (h.y === y && (h.k === "mvp" || h.k === "evp")) {
    const k = h.eid || `${h.s}|${h.ev}`; const g = byEv[k] = byEv[k] || { ev: h.ev, tier: h.tier, s: h.s, eid: h.eid || "", mvp: null, evp: [] };
    if (h.k === "mvp") g.mvp = { pid, team: h.team }; else g.evp.push({ pid, team: h.team });
  }
  const TO = { major: 0, t1: 1, t2: 2, league: 3, t3: 4 };
  const evs = Object.values(byEv).sort((a, b) => b.s - a.s || (TO[a.tier] - TO[b.tier]) || (b.eid > a.eid ? 1 : -1));
  const evRow = g => `<tr><td>${tierChip(g.tier)}</td><td class="small">${esc(g.ev)} <span class="mute">${g.s}º sem.</span></td><td>${g.mvp ? `<span class="small mute">MVP</span> <b>${nm(g.mvp)}</b>` : ""}</td><td class="small">${g.evp.length ? `<span class="mute">EVPs</span> ${g.evp.map(nm).join(", ")}` : ""}</td></tr>`;
  const nm = p => plink(p.pid) + (ST(p.team) ? ` <span class="mute small">${esc(ST(p.team).tag)}</span>` : "");
  return `<div class="panel" style="margin-bottom:12px"><div class="row sp"><h2>Top 20 de ${y}${live ? ' <span class="role">parcial</span>' : ""}</h2>
    <div class="seg" id="aw-y">${[st.year, ...years.filter(x => x !== st.year)].map(v => `<button type="button" data-y="${v}" class="${v === y ? "on" : ""}">${v}</button>`).join("")}</div></div>
    <div class="scroll" style="margin-top:8px"><table class="tb aw"><thead><tr><th class="n">#</th><th>Jogador</th><th>Equipe</th><th class="n x">Mapas</th><th class="n">Rating</th><th class="n x" title="Rating contra equipes do top 20 do ranking">vs top 20</th><th class="n x">Rating</th><th class="n x">Grandes jogos</th><th class="n x">Títulos</th><th class="n x">Prêmios</th><th class="n x">Constância</th><th class="n">Pontos</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="12" class="mute">Ninguém tem mapas suficientes no ano ainda (mínimo 30).</td></tr>'}</tbody></table></div>
    <p class="note">${live ? `A lista sai de verdade no fim do 2º semestre; até lá é a classificação parcial. ` : ""}Pontos: <b>rating</b> do ano com peso pelo tier de cada torneio, com desconto para quem jogou pouco no alto nível (até 60); <b>grandes jogos</b> é o rating contra equipes do top 20 do ranking (até 30); <b>títulos</b> soma as colocações da equipe pesadas pelo tier, para quem jogou a maior parte dos mapas (até 32); <b>prêmios</b> vale 12 por MVP de Major, 7 de tier 1, 3 de tier 2 e 40% disso por EVP; <b>constância</b> dá +1,2 por torneio de tier 2 ou maior com rating 1,15+, +0,6 com 1,08+ e −1 abaixo de 0,95. Quem jogou menos de 70 mapas perde parte dos pontos.</p></div>
  ${(() => { const toy = live ? CSAwards.teamOfYear(st, W) : (st.toy || {})[y]; if (!toy || !Object.keys(toy).length) return "";
    return `<div class="panel" style="margin-bottom:12px"><div class="row sp"><h2>Time do ano de ${y}${live ? ' <span class="role">parcial</span>' : ""}</h2></div>
      <div class="row" style="gap:10px;flex-wrap:wrap;margin-top:10px">${CSAwards.TOY.map(([k, lb]) => { const x = toy[k]; return `<div class="kpi" style="min-width:150px;flex:1"><div class="l" style="margin-bottom:4px">Melhor ${lb}</div>${x ? `<div class="v" style="font-size:20px">${plink(x.pid)}</div><div class="l">${ST(x.team) ? esc(ST(x.team).tag) + " · " : ""}${esc(x.role || "")} · rating ${f2(x.rating)} em ${x.maps} mapas</div>` : '<div class="l">—</div>'}</div>`; }).join("")}</div>
      <p class="note">O IGL é escolhido entre os IGLs, com os resultados da equipe pesando mais que o rating (títulos 1,6×, rating e grandes jogos 0,4×, prêmios 0,5×). AWPer, Entry e Lurker usam a pontuação do Top 20 dentro da função. O Rifler é o melhor que sobrou: rifler ou suporte de ofício, ou um entry ou lurker que foi muito bem mas não venceu a própria categoria. Ninguém ganha duas vagas.</p></div>`; })()}
  <div class="panel scroll"><h3 style="margin-bottom:8px">MVPs e EVPs de ${y}</h3><table class="tw"><tbody>${evs.filter(g => TO[g.tier] <= 2).map(evRow).join("") || '<tr><td class="mute">Nenhum Major, tier 1 ou tier 2 terminou ainda neste ano.</td></tr>'}</tbody></table>
    ${evs.some(g => TO[g.tier] > 2) ? `<details style="margin-top:10px"><summary class="small" style="cursor:pointer">Ligas regionais e copas tier 3 (${evs.filter(g => TO[g.tier] > 2).length})</summary><table class="tw"><tbody>${evs.filter(g => TO[g.tier] > 2).map(evRow).join("")}</tbody></table></details>` : ""}
    <p class="note">MVP: quase sempre o melhor da campeã, às vezes do vice, raramente de quem caiu antes. EVPs são os outros destaques de quem chegou aos playoffs: 5 no Major, 4 no tier 1, 3 no tier 2 e 2 nas ligas e copas tier 3. O rating dos playoffs pesa 40% na escolha.</p></div>`;
}
// ---------- Imprensa ----------
const pressTxt = s => esc(s).replace(/\[\[t:([^\]]+)\]\]/g, (m, id) => tlink(id)).replace(/\[\[p:([^\]]+)\]\]/g, (m, id) => plink(id));
function pressCard(a, open) {
  const t = a.crest && ST(a.crest);
  return `<div class="article"><div class="row" style="gap:14px;align-items:flex-start">${t ? `<div style="flex:none">${badge(t)}</div>` : ""}<div style="flex:1;min-width:0">
    <div class="meta">${esc(a.tag || "")} · ${a.y} · ${a.s}º semestre · semana ${a.w}</div><h3>${esc(a.title)}</h3><p class="lead">${pressTxt(a.lead)}</p>
    ${a.body && a.body.length ? `<details${open ? " open" : ""}><summary class="small mute" style="cursor:pointer;margin-top:6px">Ler matéria</summary><div class="body">${a.body.map(p => `<p>${pressTxt(p)}</p>`).join("")}</div></details>` : ""}</div></div></div>`;
}
function pressFeed(st, n) {
  const l = [...(st.press || [])].reverse().slice(0, n);
  if (!l.length) return "";
  return `<div class="panel" style="margin-bottom:14px"><div class="row sp"><h2>Últimas notícias</h2><button class="btn sm" id="pr-all">Ver todas</button></div>${l.map((a, i) => pressCard(a, false)).join("")}</div>`;
}
function seasonNews(st) {
  const arts = [...(st.press || [])].reverse();
  const head = arts.length ? `<div class="panel" style="margin-bottom:14px">${arts.map(a => pressCard(a, false)).join("")}</div>` : `<div class="panel" style="margin-bottom:14px"><p class="mute" style="margin:0">As matérias aparecem aqui ao fim de cada bloco de torneios, dos RMRs e do Major, e no começo de cada semestre, com o resumo da janela.</p></div>`;
  return head + `<details class="panel"><summary style="cursor:pointer"><b>Plantão</b> <span class="mute small">notas curtas de cada semana</span></summary>${seasonTicker(st)}</details>`;
}
function seasonTicker(st) {
  const items = [...st.news].reverse().slice(0, 150);
  const col = { transfer: "var(--t)", title: "var(--good)", major: "var(--t)", upset: "var(--live)", decline: "var(--mute)", rank: "var(--ct)", info: "var(--mute)" };
  return `<div style="margin-top:10px"><div class="feed" style="max-height:none">${items.map(n => `<div><span class="small" style="color:${col[n.kind] || "var(--mute)"};min-width:110px">${n.y} · ${n.s}º sem · sem. ${n.w}</span><span>${esc(n.text)}</span></div>`).join("")}</div></div>`;
}
function seasonHistory(st) {
  if (!st.history.length) return '<div class="panel"><p class="mute" style="margin:0">O resumo de cada semestre aparece aqui quando ele termina.</p></div>';
  return [...st.history].reverse().map(h => `<div class="panel" style="margin-bottom:14px"><div class="row sp"><h2>${h.y} · ${h.s}º semestre</h2>${h.major ? `<span>Major: ${tbadge(h.major)} <b>${tname(h.major)}</b></span>` : ""}</div>
    <div class="grid2" style="margin-top:10px"><div class="scroll"><h3 style="margin-bottom:6px">Campeões</h3><table><tbody>${h.champions.map(c => `<tr><td>${tierChip(c.tier)}</td><td class="small">${esc(c.name)}</td><td>${tname(c.winner)}</td><td class="small mute">${c.mvp ? "MVP " + esc(c.mvp) : ""}</td></tr>`).join("")}</tbody></table></div>
    <div class="scroll"><h3 style="margin-bottom:6px">Ranking final e destaques</h3><table><tbody>${h.ranking.slice(0, 10).map((r, i) => `<tr><td class="n">${i + 1}</td><td>${tname(r.id)}</td><td class="n">${r.elo}</td><td class="small">${h.top[i] ? `${esc(h.top[i].nick)} <span class="mute">${h.top[i].rating}</span>` : ""}</td></tr>`).join("")}</tbody></table><p class="note">Última coluna: top 10 jogadores por rating no ano até o fim do semestre (mínimo 20 mapas).</p></div></div>${h.top20 && h.top20.length ? `<p style="margin:10px 0 0"><b>Top 20 do ano:</b> ${h.top20.slice(0, 10).map(x => `${x.rank}. ${plink(x.pid)}`).join(" · ")}…</p>` : ""}</div>`).join("");
}

// ---------- Página de torneio ----------
function seriesCard(e, i) {
  const c = e.series[i]; if (!c) return "";
  const wA = c.w[0] > c.w[1], dr = c.w[0] === c.w[1];
  return `<button type="button" class="btn sm" data-ser="${i}" style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;text-align:left;min-width:190px">
    <span style="${wA || dr ? "font-weight:700" : "opacity:.7"}">${ST(c.a) ? esc(ST(c.a).tag) : c.a}</span><span class="n">${c.w[0]}</span>
    <span style="${!wA || dr ? "font-weight:700" : "opacity:.7"}">${ST(c.b) ? esc(ST(c.b).tag) : c.b}</span><span class="n">${c.w[1]}</span>
    <span class="mute small" style="grid-column:1/3">${c.maps.map(m => `${mapById(m.m).name} ${m.s[0]}–${m.s[1]}`).join(", ")}</span></button>`;
}
function swissTable(rec, order, adv, elim, fixed) {
  return `<table><thead><tr><th class="n">#</th><th>Equipe</th><th class="n">V–D</th><th>Situação</th></tr></thead><tbody>${order.map((id, i) => {
    const [w, l] = rec[id]; const stt = fixed ? (i < 8 ? '<span class="good">Playoffs</span>' : '<span class="mute">Fora</span>') : w >= adv ? '<span class="good">Classificada</span>' : l >= elim ? '<span class="bad">Eliminada</span>' : "";
    return `<tr><td class="n">${i + 1}</td><td>${tbadge(id)} ${tname(id)}</td><td class="n">${w}–${l}</td><td class="small">${stt}</td></tr>`;
  }).join("")}</tbody></table>`;
}
function renderEvento() {
  const el = $("#v-temporada"), st = SS.st, e = st.events.find(x => x.id === SS.event);
  if (!e) { SS.event = null; return renderTemporada(); }
  const sections = [];
  if (e.groups) sections.push(`<h3 style="margin:16px 0 8px">Grupos</h3><div class="cards">${e.groups.map(g => `<div class="panel" style="padding:12px"><h3 style="margin-bottom:6px">Grupo ${g.name}</h3><table><tbody>${(g.order.length ? g.order : g.seeds).map((id, i) => `<tr><td class="n">${i + 1}</td><td>${tbadge(id)} ${tname(id)}</td><td class="small">${!g.order.length ? '<span class="mute">em disputa</span>' : g.de ? (i === 0 ? '<span class="good">semifinal</span>' : i < 3 ? '<span class="good">quartas</span>' : '<span class="mute">fora</span>') : i < 2 ? '<span class="good">avança</span>' : '<span class="mute">fora</span>'}</td></tr>`).join("")}</tbody></table></div>`).join("")}</div>`);
  if (e.tier === "league" && e.conf) sections.push(`<h3 style="margin:16px 0 8px">Classificação</h3><div class="panel scroll">${leagueTables(st, e, true)}</div>`);
  if (e.swiss) sections.push(`<h3 style="margin:16px 0 8px">${e.tier === "league" ? "Fase de liga" : "Fase suíça"}</h3><div class="panel scroll">${swissTable(e.swiss.rec, S.swissStandings(e), 3, 3, e.tier === "league")}</div>`);
  if (e.stages) for (const s of e.stages) { const live = !s.rec && e.liveStage && e.liveStage.swiss; const rec = s.rec || (live ? e.liveStage.swiss.rec : null); if (!rec) continue; sections.push(`<h3 style="margin:16px 0 8px">Fase ${s.n}${live ? " (em andamento)" : ""}</h3><div class="panel scroll">${swissTable(rec, live ? S.swissStandings(e.liveStage) : s.order, 3, 3, false)}</div>`); }
  if (e.bracket) sections.push(`<h3 style="margin:16px 0 8px">Playoffs</h3><div class="scroll"><div class="row" style="align-items:center;gap:18px;flex-wrap:nowrap">${e.bracket.map(r => `<div class="bkcol" style="display:grid;gap:10px"><div class="mute small">${r.name}</div>${r.matches.map(i => seriesCard(e, i)).join("")}</div>`).join("")}</div></div>`);
  const top = Object.entries(e.pstats).map(([pid, p]) => ({ pid, ...p, d: E.derive(p.s) })).filter(p => p.maps >= 3).sort((a, b) => b.d.rating - a.d.rating).slice(0, 8);
  const byStage = {};
  e.series.forEach((c, i) => (byStage[c.stage] = byStage[c.stage] || []).push(i));
  el.innerHTML = `<div class="row sp" style="margin-bottom:12px"><button class="btn" id="ev-back">Voltar ao calendário</button></div>
  <div class="panel"><div class="row sp"><div><div class="row" style="gap:8px">${tierChip(e.tier)}<span class="mute small">${e.org ? `${esc(e.org)} · ` : ""}${e.block ? `bloco ${e.block} · ` : ""}${e.host ? `${esc(e.host)} · ` : ""}${esc(e.city)} · ${eventDates(st, e)} · ${fmt$(e.prize)}</span></div><h1 style="margin-top:6px">${esc(e.name)}</h1></div>
    ${e.winner ? `<div class="mvp">${badge(ST(e.winner) || { tag: "?", color: "#888" }, "lg")}<div><div class="mute small">Campeã</div><div class="cond" style="font-size:28px;font-weight:700">${tlink(e.winner)}</div>${e.mvp ? `<div class="small">MVP <b>${e.mvp.pid ? plink(e.mvp.pid) : esc(e.mvp.nick)}</b> · rating ${f2(e.mvp.rating)}</div>` : ""}${evpLine(e) ? `<div class="small" style="margin-top:2px">${evpLine(e)}</div>` : ""}</div></div>` : e.qualified ? `<div><div class="mute small">${e.rmr ? "Classificadas para a fase 1 do Major" : "Classificadas"}</div><div class="row" style="gap:8px;margin-top:6px">${e.qualified.map(id => `${tbadge(id)} ${tlink(id)}`).join(" · ")}</div></div>` : `<span class="role">${e.status === "upcoming" ? "A disputar" : e.status === "invited" ? "Convites enviados" : "Em andamento"}</span>`}</div>
    <p class="mute" style="margin:10px 0 0">${e.parent ? (() => { const p = st.events.find(x => x.id === e.parent); if (e.block) return `Classificatório online de ${esc(REGN(e.region))} para ${p ? esc(p.name) : "o torneio"}: ${e.slots} ${e.slots > 1 ? "vagas" : "vaga"}, até ${e.size} equipes. Roda em cascata na semana do bloco: primeiro o de tier 1 (convidadas do tier 2 podem tentar; se passarem, a vaga delas no tier 2 vai para o próximo do ranking), depois o de tier 2 e por fim o de tier 3, só com quem não joga nenhum torneio maior no bloco. Eliminação simples em MD1, com MD3 na rodada que vale a vaga; as melhores seeds ganham bye.`;
      return `Qualifier online de ${esc(REGN(e.region))} para ${p ? esc(p.name) : "o torneio"}: ${e.slots} ${e.slots > 1 ? "vagas" : "vaga"}. Inscrição aberta a todas as equipes da região que não foram convidadas nem têm torneio presencial naquela semana${p && p.tier === "t2" ? " (o top 12 global não joga qualifier de tier 2)" : ""}, até ${e.size} equipes; as melhores seeds ganham bye. Eliminação simples em MD1, com MD3 na rodada que vale a vaga.`; })() : e.rmr ? `Classificatório regional do Major. Convida as ${e.size} melhores da região que não receberam vaga direta; ${e.slots} vão para a fase 1. ${e.kind === "gsl8" ? "Dois grupos GSL de 4 (MD3): as 2 primeiras de cada grupo se classificam." : "Suíço de 16 (MD1, com MD3 nos jogos de classificação ou eliminação). Das 8 que chegam a 3 vitórias, as ${e.slots - 1} primeiras da classificação se classificam direto; a última vaga sai de uma escada em MD3: ${e.slots + 1}º x ${e.slots + 2}º, e quem vence enfrenta o ${e.slots}º."}` : e.tier === "league" ? FORMAT_TXT.league : e.tier === "t3" ? `Copa online da Vertex para equipes de ${esc(REGN(e.region))} fora da elite da região (ficam de fora as ${({ "Europa": 12, "Américas": 5, "Ásia": 4 })[e.region]} melhores). ${e.size} equipes por ranking, tudo numa semana: ${e.kind === "gsl8" ? "dois grupos GSL de 4 em MD3 e playoffs de 4" : "suíço de 16 (3 vitórias avança) e playoffs de 8"}. Vale menos ELO e prêmio que o tier 2, mas dá jogos contra equipes do mesmo nível.` : FORMAT_TXT[e.kind]}</p></div>
  ${sections.join("")}
  <div class="livegrid">
    <div class="panel scroll"><h3 style="margin-bottom:8px">Participantes</h3>${e.teams.length ? `<table><thead><tr><th>Equipe</th><th class="n">ELO atual</th><th>Colocação</th></tr></thead><tbody>${(e.order || e.teams).map(id => `<tr><td>${tbadge(id)} ${tlink(id)}</td><td class="n">${st.elo[id] ?? ""}</td><td class="small">${e.place[id] || ""}</td></tr>`).join("")}</tbody></table>` : '<p class="mute" style="margin:0">Os convites saem na semana do torneio, pelo ranking ELO.</p>'}
      ${e.excluded && e.excluded.length ? `<p class="small mute" style="margin:10px 0 0">Fora da liga por estarem entre as melhores da região: ${e.excluded.map(id => tname(id)).join(", ")}.</p>` : ""}
      ${e.qslots ? `<p class="small mute" style="margin:10px 0 0">${e.invSize} vagas por convite e ${e.size - e.invSize} por qualifier regional (Europa ${e.qslots["Europa"]}, Américas ${e.qslots["Américas"]}, Ásia ${e.qslots["Ásia"]}).${e.qualified && e.qualified.length ? ` Vieram do qualifier: ${e.qualified.map(id => tlink(id)).join(", ")}.` : ""} ${st.events.filter(x => x.parent === e.id).map(x => `<button class="btn sm" data-ev="${x.id}" style="min-height:28px">${esc(x.short)}</button>`).join(" ")}</p>` : ""}
      ${e.guaranteed && e.guaranteed.length ? `<p class="small mute" style="margin:10px 0 0">Vagas garantidas por campanha nas ligas regionais: ${e.guaranteed.map(id => tname(id)).join(", ")}.</p>` : ""}
      ${e.declined.length ? `<h3 style="margin:14px 0 6px">Recusaram</h3><ul style="margin:0;padding-left:18px">${e.declined.map(d => `<li>${tname(d.id)} <span class="mute small">(${esc(d.why)})</span></li>`).join("")}</ul>` : ""}</div>
    <div class="panel scroll"><h3 style="margin-bottom:8px">Destaques (3+ mapas)</h3><table><thead><tr><th>Jogador</th><th class="n">Mapas</th><th class="n">ADR</th><th class="n">Rating</th></tr></thead><tbody>${top.map(p => `<tr><td><b>${plink(p.pid)}</b>${e.mvp && e.mvp.pid === p.pid ? ' <span class="role" style="color:var(--t)">MVP</span>' : (e.evps || []).some(x => x.pid === p.pid) ? ' <span class="role">EVP</span>' : ""} <span class="mute small">${ST(p.team) ? esc(ST(p.team).tag) : ""}</span></td><td class="n">${p.maps}</td><td class="n">${f1(p.d.adr)}</td><td class="n rt ${ratingCls(p.d.rating)}">${f2(p.d.rating)}</td></tr>`).join("") || '<tr><td colspan="4" class="mute">Sem jogos ainda.</td></tr>'}</tbody></table></div></div>
  ${e.series.length ? `<details style="margin-top:16px" ${e.tier === "league" ? "" : "open"}><summary class="cond" style="font-size:20px;cursor:pointer">Todas as séries (${e.series.length})</summary>${Object.entries(byStage).map(([stg, idx]) => `<h3 style="margin:14px 0 8px" class="small">${esc(stg)}</h3><div class="row" style="gap:8px">${idx.map(i => seriesCard(e, i)).join("")}</div>`).join("")}</details>` : ""}`;
  el.querySelector("#ev-back").onclick = () => { SS.event = null; renderTemporada(); };
  el.querySelectorAll("[data-ev]").forEach(b => b.onclick = () => { SS.event = b.dataset.ev; renderTemporada(); });
  el.querySelectorAll("[data-ser]").forEach(b => b.onclick = () => openSeries(e.id, +b.dataset.ser, false));
}

// ---------- Página da equipe ----------
function eloChart(h) {
  if (!h || h.length < 2) return '<p class="mute small" style="margin:0">O gráfico aparece depois da primeira semana.</p>';
  const W = 560, H = 140, P = 26, lo = Math.min(...h) - 10, hi = Math.max(...h) + 10;
  const x = i => P + i / (h.length - 1) * (W - P - 8), y = v => H - 18 - (v - lo) / (hi - lo) * (H - 30);
  const ticks = [lo + 10, Math.round((lo + hi) / 2), hi - 10];
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="ELO por semana">
    ${ticks.map(t => `<line x1="${P}" x2="${W - 8}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${P - 4}" y="${y(t) + 4}" text-anchor="end" font-size="10" fill="var(--mute)">${Math.round(t)}</text>`).join("")}
    <polyline fill="none" stroke="var(--ct)" stroke-width="2" points="${h.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"/>
    <circle cx="${x(h.length - 1)}" cy="${y(h[h.length - 1])}" r="4" fill="var(--ct)"/>
    <text x="${P}" y="${H - 2}" font-size="10" fill="var(--mute)">início do semestre</text><text x="${W - 8}" y="${H - 2}" font-size="10" fill="var(--mute)" text-anchor="end">semana ${h.length - 1}</text></svg>`;
}
function renderEquipeTemp() {
  const el = $("#v-temporada"), st = SS.st, id = SS.team, t = ST(id);
  if (!t) { SS.team = null; return renderTemporada(); }
  const gl = S.rankList(st, SD()).indexOf(id) + 1, reg = S.regionOf(t), rl = S.rankList(st, SD(), reg).indexOf(id) + 1;
  const h = st.eloHist[id] || [], d0 = h.length ? st.elo[id] - h[0] : 0;
  const titles = st.titles[id] || [];
  // séries do semestre
  const ser = [];
  st.events.forEach(e => e.series.forEach((c, i) => { if (c.a === id || c.b === id) ser.push({ e, c, i }); }));
  ser.sort((x, y) => (y.c.wk - x.c.wk) || (st.events.indexOf(y.e) - st.events.indexOf(x.e)) || y.i - x.i);
  let sw = 0, sd = 0, sl = 0, mw = 0, ml = 0;
  ser.forEach(({ c }) => { const me = c.a === id ? 0 : 1, a = c.w[me], b = c.w[1 - me]; mw += a; ml += b; a > b ? sw++ : a < b ? sl++ : sd++; });
  // campanha
  const camp = st.events.filter(e => e.teams.includes(id) || (e.excluded || []).includes(id) || e.declined.some(x => x.id === id));
  const campRow = e => {
    const [w0] = eventWeeks(e);
    let stt;
    if (e.declined.some(x => x.id === id)) stt = `<span class="mute">recusou (${esc(e.declined.find(x => x.id === id).why)})</span>`;
    else if ((e.excluded || []).includes(id)) stt = `<span class="mute">fora (elite da região)</span>`;
    else if (e.status === "done") stt = e.winner === id ? `<b style="color:var(--t)">Campeã</b>` : esc(e.place[id] || "");
    else if (e.tier === "league" && e.table && e.table[id]) { const ci = e.conf.findIndex(c => c.includes(id)); const pos = S.leagueStandings(st, e, ci).indexOf(id) + 1; stt = `em disputa · ${pos}º${e.conf.length > 1 ? " na conf. " + "AB"[ci] : ""} · ${e.table[id].mw} pts`; }
    else stt = e.status === "live" ? "em disputa" : `convidada · semana ${w0}`;
    return `<tr><td class="n small">${w0}</td><td>${tierChip(e.tier)}</td><td><button class="btn sm" data-ev="${e.id}" style="min-height:30px">${esc(e.name)}</button></td><td class="small">${stt}</td></tr>`;
  };
  const recent = ser.slice(0, 14).map(({ e, c, i }) => {
    const me = c.a === id ? 0 : 1, op = me ? c.a : c.b, a = c.w[me], b = c.w[1 - me];
    const res = a > b ? '<b class="good">V</b>' : a < b ? '<b class="bad">D</b>' : '<b style="color:var(--t)">E</b>';
    return `<tr class="click" data-mser="${e.id}|${i}" style="cursor:pointer"><td class="n small mute">${c.wk}</td><td>${res}</td><td class="n"><b>${a}–${b}</b></td><td>${tbadge(op)} ${tlink(op)}</td><td class="small mute">${esc(e.short || e.name)} · ${esc(c.stage)}</td><td class="small mute">${c.maps.map(m => `${mapById(m.m).name} ${m.s[me]}–${m.s[1 - me]}`).join(", ")}</td></tr>`;
  }).join("");
  const roster = t.players.map(pid => SP(pid)).filter(Boolean).map(p => {
    const ps = st.pstats[p.id], dd = ps && ps.team === id && ps.maps ? E.derive(ps.s) : null;
    return `<tr><td>${ccChip(p.country)} <b>${plink(p.id)}</b> <span class="mute small">${ageOf(p) ?? ""}</span></td><td>${roleChip(p)}</td><td class="n ovr">${E.ovr(p)} ${starsHtml(p)}</td><td class="n">${dd ? ps.maps : "—"}</td><td class="n">${dd ? `${ps.s.k}–${ps.s.d}` : "—"}</td><td class="n">${dd ? f1(dd.adr) : "—"}</td><td class="n">${dd ? f1(dd.kast) + "%" : "—"}</td><td class="n rt ${dd ? ratingCls(dd.rating) : ""}">${dd ? f2(dd.rating) : "—"}</td></tr>`;
  }).join("");
  const kpi = (v, l) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  el.innerHTML = `<div class="row sp" style="margin-bottom:12px"><button class="btn" id="tm-back">${SS.teamBack ? "Voltar ao torneio" : "Voltar à temporada"}</button><span class="mute small">Temporada ${st.year} · ${st.sem}º semestre · semana ${Math.min(st.week, 26)}</span></div>
  <div class="panel"><div class="row" style="gap:16px"><label style="cursor:pointer" title="${crestOf(t) ? "Trocar o escudo" : "Enviar o escudo"}">${badge(t, "lg")}<input type="file" accept="image/*" id="tm-crest" style="display:none"></label><div><h1>${esc(t.name)}</h1><div class="mute small" style="margin-top:4px">${esc(reg)} · ${t.players.length} jogadores${titles.length ? ` · ${titles.length} título${titles.length > 1 ? "s" : ""} na temporada` : ""}</div></div></div>
    <div class="kpis">${kpi(st.elo[id], `ELO (${d0 >= 0 ? "+" : ""}${d0} no semestre)`)}${kpi(gl + "º", "ranking global")}${kpi(rl + "º", "ranking " + esc(reg))}${kpi(`${sw}-${sd ? sd + "-" : ""}${sl}`, `séries (V-${sd ? "E-" : ""}D)`)}${kpi(`${mw}-${ml}`, "mapas")}${kpi(fmt$(st.earnings[id] || 0), "prêmios no ano")}${kpi("●".repeat(Math.round(st.fatigue[id] || 0)) || "0", "desgaste")}${kpi(Math.round(CSChem.chem(SD(), t)), "entrosamento")}</div></div>
  ${chemPanel(st, id)}
  <div class="livegrid">
    <div class="panel"><h3 style="margin-bottom:8px">ELO no semestre</h3>${eloChart(h)}
      ${titles.length ? `<h3 style="margin:14px 0 6px">Títulos</h3><ul style="margin:0;padding-left:18px">${titles.map(x => `<li>${esc(x.name)} <span class="mute small">${x.y} · ${x.s}º sem.</span></li>`).join("")}</ul>` : ""}</div>
    <div class="panel scroll"><h3 style="margin-bottom:8px">Elenco e números no ano</h3><table><thead><tr><th>Jogador</th><th>Função</th><th class="n">OVR</th><th class="n">Mapas</th><th class="n">K–D</th><th class="n">ADR</th><th class="n">KAST</th><th class="n">Rating</th></tr></thead><tbody>${roster}</tbody></table></div></div>
  ${teamMoney(st, id)}
  ${searchPanel(st, id)}
  <div class="panel scroll" style="margin-top:12px"><h3 style="margin-bottom:8px">Campanha no semestre</h3><table><thead><tr><th class="n">Sem.</th><th></th><th>Torneio</th><th>Situação</th></tr></thead><tbody>${camp.map(campRow).join("") || '<tr><td colspan="4" class="mute">Sem torneios ainda.</td></tr>'}</tbody></table></div>
  <div class="panel scroll" style="margin-top:12px"><h3 style="margin-bottom:8px">Últimas séries</h3><table><thead><tr><th class="n">Sem.</th><th></th><th class="n">Placar</th><th>Adversário</th><th>Torneio</th><th>Mapas</th></tr></thead><tbody>${recent || '<tr><td colspan="6" class="mute">Nenhuma série no semestre.</td></tr>'}</tbody></table></div>`;
  const tf = el.querySelector("#tm-feed"); if (tf) tf.onclick = () => { SS.team = null; SS.teamBack = null; SS.tab = "mercado"; SS.mq = id; SS.mf = "all"; renderTemporada(); };
  el.querySelector("#tm-back").onclick = () => { SS.team = null; SS.event = SS.teamBack; SS.teamBack = null; renderTemporada(); };
  const crIn = el.querySelector("#tm-crest"); if (crIn) crIn.onchange = async () => { const f = crIn.files && crIn.files[0]; if (!f) return; try { setCrest(t, await readCrest(f)); toast(`Escudo da ${t.name} salvo.`); renderTemporada(); } catch (e) { toast(e.message); } };
  el.querySelectorAll("[data-ev]").forEach(b => b.onclick = () => { SS.team = null; SS.teamBack = null; SS.event = b.dataset.ev; renderTemporada(); window.scrollTo({ top: 0 }); });
  el.querySelectorAll("[data-mser]").forEach(b => b.onclick = () => { const [ev, i] = b.dataset.mser.split("|"); openSeries(ev, +i, false); });
}

// ---------- Mercado ----------
const semName = i => `${Math.floor(i / 2)} · ${i % 2 + 1}º sem.`;
const MKIND = { gestor: ["Gestão", "var(--ct)"], contrata: ["Contratação", "var(--good)"], livre: ["Livre", "var(--good)"], sonda: ["Sondagem", "var(--mute)"], busca: ["Busca sem acordo", "var(--mute)"], igl: ["Assumiu a call", "var(--t)"], proposta: ["Proposta", "var(--t)"], recusa: ["Recusa", "var(--mute)"], fracasso: ["Sem acordo", "var(--bad)"],
  renova: ["Renovação", "var(--ct)"], fim: ["Fim de contrato", "var(--t)"], dispensa: ["Dispensa", "var(--bad)"], banco: ["Banco", "var(--mute)"], aposenta: ["Aposentadoria", "var(--live)"],
  disband: ["Disband", "var(--live)"], fecha: ["Saiu do CS", "var(--bad)"], nova: ["Equipe nova", "var(--good)"], reset: ["Ranking zerado", "var(--live)"], regiao: ["Mudou de região", "var(--ct)"], evolucao: ["Evolução", "var(--good)"], geracao: ["Nova geração", "var(--ct)"], saida: ["Fim de contrato", "var(--t)"], pressao: ["Pressão", "var(--live)"], aposta: ["Aposta", "var(--ct)"], info: ["Mercado", "var(--mute)"] };
const MGROUP = { all: null, gm: ["gestor"], deals: ["contrata", "livre"], talks: ["busca", "sonda", "proposta", "recusa", "fracasso"], ct: ["renova", "fim", "saida"], out: ["dispensa", "banco", "aposenta"], teams: ["disband", "fecha", "nova", "reset", "regiao", "pressao"], evol: ["evolucao", "aposenta", "geracao", "aposta"] };
const kindChip = k => { const [l, c] = MKIND[k] || [k, "var(--mute)"]; return `<span class="role" style="background:color-mix(in srgb, ${c} 18%, transparent);color:${c}">${l}</span>`; };
const mPct = st => MK.rankPct(st, SD(), { rankList: S.rankList });
function feedRows(items) {
  return items.map(x => `<div><span class="small mute" style="min-width:120px">${x.y} · ${x.s}º sem · sem. ${x.w}</span><span>${kindChip(x.k)} ${esc(x.txt)}${x.pid && SP(x.pid) ? ` <a class="tl small" href="#" data-player="${esc(x.pid)}">ver jogador</a>` : ""}</span></div>`).join("");
}
function seasonMarket(st) {
  if (!st.mkt) return '<div class="panel"><p class="mute" style="margin:0">Esta temporada começou antes do mercado existir.</p></div>';
  const W = SD(), pct = mPct(st);
  const grp = MGROUP[SS.mf];
  let items = st.mkt.feed.filter(x => (!grp || grp.includes(x.k)) && (!SS.mq || (x.teams || []).includes(SS.mq)));
  items = items.slice(-300).reverse();
  const cur = st.mkt.feed.filter(x => x.y === st.year && x.s === st.sem);
  const deals = cur.filter(x => x.fee).sort((a, b) => b.fee - a.fee).slice(0, 10);
  const fas = Object.values(W.players).filter(p => !p.team && !p.ret).map(p => ({ p, v: MK.value(st, W, p, pct) })).sort((a, b) => b.v - a.v).slice(0, 14);
  const rich = st.teams.map(id => W.teams[id]).filter(Boolean).sort((a, b) => b.budget - a.budget);
  const nDeals = cur.filter(x => x.k === "contrata" || x.k === "livre").length;
  const teamsSel = st.teams.map(id => W.teams[id]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="panel row" style="margin-bottom:12px;align-items:flex-end"><label>Mostrar${seg("t-mf", SS.mf, [["all", "Tudo"], ["deals", "Contratações"], ["talks", "Buscas sem acordo"], ["gm", "Gestão"], ["ct", "Contratos"], ["out", "Saídas"], ["teams", "Equipes"], ["evol", "Evolução e base"]])}</label>
    <label>Equipe<select id="t-mq"><option value="">Todas</option>${teamsSel.map(t => `<option value="${esc(t.id)}" ${SS.mq === t.id ? "selected" : ""}>${esc(t.name)}</option>`).join("")}</select></label>
    <p class="note" style="margin:0;flex-basis:100%">${nDeals} contratações neste semestre. Cada equipe filtra o mercado pelo que precisa, monta uma lista e testa de 3 a 6 nomes (a busca completa fica na página da equipe). Jogador com menos de 2 semestres no clube só sai com proposta irrecusável ou se estiver jogando muito mal. Três titulares novos zeram o ELO em 1.350.</p></div>
  <div class="livegrid" style="margin-top:0"><div class="panel"><div class="feed" style="max-height:none">${feedRows(items) || '<p class="mute">Nada por aqui ainda.</p>'}</div></div>
  <div style="display:grid;gap:12px;align-content:start">
    <div class="panel scroll"><h3 style="margin-bottom:8px">Maiores transferências do semestre</h3><table class="tw"><tbody>${deals.map(x => `<tr><td class="n"><b>${fmt$(x.fee)}</b></td><td>${x.pid ? plink(x.pid) : ""}</td><td class="small">${(x.teams || []).slice(1).map(tname).join("")} → ${tname((x.teams || [])[0])}</td></tr>`).join("") || '<tr><td class="mute">Nenhuma venda ainda.</td></tr>'}</tbody></table></div>
    ${youthPanel(st, W)}
    <div class="panel scroll"><h3 style="margin-bottom:8px">Agentes livres mais valiosos</h3><table><thead><tr><th>Jogador</th><th class="n">Idade</th><th class="n">OVR</th><th class="n">Valor</th></tr></thead><tbody>${fas.map(({ p, v }) => `<tr><td>${ccChip(p.country)} ${plink(p.id)} <span class="mute small">${esc(p.role)}${p.igl ? " · IGL" : ""}</span></td><td class="n">${ageOf(p) ?? ""}</td><td class="n ovr">${E.ovr(p)}</td><td class="n small">${fmt$(v)}</td></tr>`).join("")}</tbody></table></div>
    <div class="panel scroll"><h3 style="margin-bottom:8px">Maiores orçamentos</h3><table><thead><tr><th>Equipe</th><th class="n">Caixa</th><th class="n">Folha/sem.</th></tr></thead><tbody>${rich.slice(0, 10).map(t => `<tr><td>${tbadge(t.id)} ${tlink(t.id)}</td><td class="n">${fmt$(t.budget)}</td><td class="n small mute">${fmt$(MK.payroll(W, t))}</td></tr>`).join("")}</tbody></table>
      <p class="note">Entram patrocínio (conforme o ranking), ${Math.round(MK.ORG_PRIZE_SHARE * 100)}% das premiações, stickers do Major e vendas. Saem salários, custos fixos e compras.</p></div>
  </div></div>`;
}
// Entrosamento: idioma da equipe, comunicação, tempo junto e crise.
function chemPanel(st, id) {
  const W = SD(), t = ST(id), C = CSChem;
  if (!t || !t.players.length) return "";
  const l = C.teamLang(W, t), cm = C.comm(W, t), f = C.fam(W, t), ch = C.chem(W, t), cap = 35 + 0.65 * cm;
  const bar = (v, c) => `<span style="display:inline-block;width:70px;height:6px;border-radius:3px;background:var(--line);vertical-align:middle"><span style="display:block;height:6px;border-radius:3px;width:${Math.max(2, Math.min(100, v))}%;background:${c}"></span></span>`;
  const rows = t.players.map(pid => W.players[pid]).filter(Boolean).map(p => { const v = C.prof(p, l), n = C.native(p.country);
    const others = t.players.filter(x => x !== p.id), pm = others.map(o => (t.pairs || {})[p.id < o ? p.id + "|" + o : o + "|" + p.id] || 0), avg = pm.reduce((a, b) => a + b, 0) / Math.max(1, pm.length);
    return `<tr><td>${ccChip(p.country)} ${plink(p.id)}${p.igl ? ' <span class="role">IGL</span>' : ""}</td><td class="small">${esc(C.langName(n))}</td><td>${bar(v, v >= 80 ? "var(--good)" : v >= 55 ? "var(--t)" : "var(--bad)")} <span class="small">${Math.round(v)}</span></td><td class="n small">${Math.round(avg)}</td></tr>`; }).join("");
  return `<div class="panel" style="margin-top:12px"><div class="row sp"><h3>Entrosamento</h3><span class="small">${Math.round(ch)} de 100</span></div>
    <div class="kpis">${[[C.langName(l), "idioma da equipe"], [Math.round(cm), "comunicação"], [`${Math.round(f * 100)}%`, "tempo junto"], [t.crisis ? `−${Math.round(t.crisis)}` : "0", t.crisis ? `crise (${t.streak || 0} derrotas seguidas)` : "crise"]].map(([v, lb]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${lb}</div></div>`).join("")}</div>
    <div class="scroll" style="margin-top:8px"><table class="tw"><thead><tr><th>Titular</th><th>Língua nativa</th><th>${esc(C.langName(l))}</th><th class="n" title="Mapas jogados e treinos com cada companheiro (média)">Mapas juntos</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">A comunicação (média e pior nota dos titulares no idioma da equipe) define o teto, hoje ${Math.round(cap)}. O tempo junto leva até ele: mapas oficiais e treinos de cada dupla, com as duplas do IGL pesando mais. Sequência de 4 derrotas ou mais vira crise e derruba; vitórias recuperam. O idioma é o da maioria (3+ titulares) ou o inglês, o que comunicar melhor, e quem joga em outro idioma aprende com o tempo. Line nova também perde parte da vantagem nos mapas até se entrosar. Na partida, 30 pontos de entrosamento valem uns 4 de OVR médio.</p></div>`;
}
// Última busca da equipe no mercado: o filtro, a lista e o que aconteceu com cada nome.
const SEARCH_ST = { ok: ["contratado", "good"], recusou: ["recusou", "mute"], "sem acordo": ["sem acordo com o clube", "bad"] };
function searchPanel(st, id) {
  const W = SD(), t = ST(id), s = t && t.search;
  if (!s) return "";
  const out = s.out && SP(s.out);
  const res = s.res && SP(s.res.pid);
  const how = s.res ? ({ lista: "da seleção", reserva: "da lista, fora da seleção", banco: "subiu do banco, fora da lista", fora: "livre de fora da lista", aposta: "aposta de fora da lista" })[s.res.how] : "";
  return `<div class="panel" style="margin-top:12px"><div class="row sp"><h3>Última busca no mercado</h3><span class="small mute">${s.y} · ${s.s}º sem · sem. ${s.w}</span></div>
    <p style="margin:6px 0 0">${s.gap ? `Vaga aberta${s.role ? ` (${esc(s.role)})` : ""}` : `Reforço para a vaga de ${out ? plink(out.id) : "?"} (${esc(s.role || "")})`}. Filtro: ${esc(s.filter.scope)}, até ${fmt$(s.filter.maxFee)} de transferência${s.filter.igl ? ", precisa ser IGL" : ""}${s.filter.awp ? ", precisa ser AWPer" : ""}. ${s.list.length} ${s.list.length === 1 ? "nome" : "nomes"} na lista, ${Math.min(s.n, s.list.length)} na seleção.
    ${res ? `<b>Resultado:</b> ${plink(res.id)} (${how}).` : s.tries ? "<b>Resultado:</b> nenhum acordo." : ""}</p>
    <div class="scroll" style="margin-top:8px"><table class="tw sr"><thead><tr><th class="n">#</th><th>Jogador</th><th>Equipe</th><th class="n">OVR</th><th class="n x">Transferência</th><th>Situação</th></tr></thead><tbody>${s.list.map((x, i) => { const p = SP(x.pid); const k = SEARCH_ST[x.st]; return `<tr${x.sel ? "" : ' style="opacity:.75"'}><td class="n">${i + 1}${x.sel ? "" : '<span class="mute small">*</span>'}</td><td>${p ? plink(p.id) : esc(x.pid)}${x.pot ? ' <span class="role">potencial</span>' : ""}${x.irr ? ' <span class="role" title="Está há menos de 2 semestres no clube: só sai com proposta irrecusável">irrecusável</span>' : ""}</td><td class="small">${p && p.team && ST(p.team) ? esc(ST(p.team).tag) : '<span class="mute">livre</span>'}</td><td class="n">${p ? E.ovr(p) : ""}</td><td class="n small x">${x.fee ? fmt$(x.fee) : "—"}</td><td class="small">${k ? `<span class="${k[1]}">${k[0]}</span>${x.note && x.st !== "ok" ? ` <span class="mute x">(${esc(x.note)})</span>` : ""}` : '<span class="mute">não tentado</span>'}</td></tr>`; }).join("")}</tbody></table></div>
    <p class="note">A equipe filtra o mercado inteiro pelo que precisa (função, perfil de contratação e dinheiro), monta uma lista e testa primeiro a seleção (3 a 6 nomes, conforme a análise de desempenho e o caixa). Se nada der certo, tenta o resto da lista (*). Com a vaga aberta, a última opção é subir alguém do banco ou trazer alguém de fora da lista. O clube atual mostra onde o jogador está agora.</p></div>`;
}
function teamMoney(st, id) {
  if (!st.mkt) return "";
  const W = SD(), t = W.teams[id], pct = mPct(st), pc = pct[id] ?? 0.3;
  const all = [...t.players.map(x => [x, "Titular"]), ...(t.bench || []).map(x => [x, "Banco"])];
  const rows = all.map(([pid, sit]) => { const p = W.players[pid]; if (!p) return ""; return `<tr><td>${ccChip(p.country)} ${plink(pid)}</td><td class="small ${sit === "Banco" ? "mute" : ""}">${sit}</td><td class="n">${p.ct ? fmt$(p.ct.sal) : "—"}</td><td class="n small">${p.ct ? semName(p.ct.end) + (p.ct.talk ? ' <span class="bad">sai</span>' : p.ct.end === MK.si(st) ? ' <span class="mute">último</span>' : "") : "—"}</td><td class="n small mute">${p.ct ? fmt$(MK.clause(st, p)) : "—"}</td><td class="n">${fmt$(MK.value(st, W, p, pct))}</td></tr>`; }).join("");
  const led = [...(t.ledger || [])].reverse().slice(0, 12);
  const tf = st.mkt.feed.filter(x => (x.teams || []).includes(id) && !["recusa", "sonda"].includes(x.k)).slice(-10).reverse();
  const kpi = (v, l) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const pay = MK.payroll(W, t), net = MK.sponsorOf(pc) - MK.opsOf(pc) - pay;
  return `<div class="panel" style="margin-top:12px"><div class="row sp"><h3>Contratos e finanças</h3><button class="btn sm" id="tm-feed">Ver no feed do mercado</button></div>
    <div class="kpis">${kpi(fmt$(t.budget), "caixa")}${kpi(fmt$(pay), "folha por semestre")}${kpi(fmt$(MK.sponsorOf(pc)), "patrocínio por semestre")}${kpi(`<span class="${net >= 0 ? "good" : "bad"}">${net >= 0 ? "+" : ""}${fmt$(net)}</span>`, "saldo fixo por semestre")}${kpi(`${(t.bench || []).length}/${MK.BENCH_MAX}`, "banco")}${kpi((() => { const y = MK.youthOf(t); return y >= 0.7 ? "Forma jogadores" : y >= 0.45 ? "Equilibrado" : "Resultado já"; })(), "perfil no mercado")}${kpi(`<span style="font-size:16px">${esc(MK.recruitLabel(W, t))}</span>`, "de onde contrata")}${kpi((() => { const sc = MK.scoutOf(t); return sc >= 0.75 ? "Forte" : sc >= 0.5 ? "Média" : "Fraca"; })(), "análise de desempenho")}${(() => { const live = S.rankList(st, W), paper = [...live].sort((a, b) => E.teamOvr(W.teams[b], W.players) - E.teamOvr(W.teams[a], W.players)); const pr = MK.pressOf(st, id); return kpi(`${paper.indexOf(id) + 1}º <span class="small ${pr >= 1.2 ? "bad" : pr >= 0.6 ? "" : "mute"}">${pr >= 1.2 ? "pressão alta" : pr >= 0.6 ? "pressão" : "tranquila"}</span>`, "nível do elenco no papel"); })()}</div>
    <div class="livegrid"><div class="scroll"><table><thead><tr><th>Jogador</th><th></th><th class="n">Salário/sem.</th><th class="n">Contrato até</th><th class="n">Multa</th><th class="n">Valor</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="scroll"><h3 style="margin-bottom:6px" class="small">Últimas movimentações de caixa (prêmios, stickers, compras e vendas)</h3><table class="tw"><tbody>${led.map(l => `<tr><td class="small mute">${l.y} · ${l.s}º · s${l.w}</td><td class="small">${esc(l.txt)}</td><td class="n ${l.amt >= 0 ? "good" : "bad"}" style="white-space:nowrap">${l.amt >= 0 ? "+" : ""}${fmt$(l.amt)}</td></tr>`).join("") || '<tr><td class="mute small">Sem movimentações ainda (salários e patrocínio entram toda semana).</td></tr>'}</tbody></table></div></div>
    ${tf.length ? `<h3 style="margin:12px 0 6px" class="small">Mercado da equipe</h3><div class="feed">${feedRows(tf)}</div>` : ""}</div>`;
}
const HIST_K = { surge: "Apareceu na nova geração", aposta: "Contratado como aposta (banco)", transfer: "Transferência", multa: "Saiu pela multa", livre: "Assinou como livre", banco: "Foi para o banco", promovido: "Subiu do banco", dispensa: "Dispensado", fim: "Fim de contrato", renova: "Renovou", aposentou: "Aposentou", disband: "Dispensado no disband da line", fechou: "Equipe saiu do CS", igl: "Assumiu a liderança in-game" };
function renderJogadorTemp() {
  const el = $("#v-temporada"), st = SS.st, W = SD(), p = W.players[SS.player];
  if (!p) { SS.player = null; return renderTemporada(); }
  const pct = mPct(st), t = p.team && W.teams[p.team];
  const kpi = (v, l) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const ps = st.pstats[p.id], d = ps && ps.maps ? E.derive(ps.s) : null;
  const sit = p.ret ? `Aposentado em ${p.ret.y} (${p.ret.age} anos)` : !t ? "Agente livre" : p.bench ? `Banco da ${t.name}` : `Titular da ${t.name}`;
  const hist = [...(p.hist || [])].reverse();
  const feed = st.mkt ? st.mkt.feed.filter(x => x.pid === p.id || (x.pids || []).includes(p.id)).slice(-25).reverse() : [];
  el.innerHTML = `<div class="row sp" style="margin-bottom:12px"><button class="btn" id="pl-back">Voltar</button><span class="mute small">Temporada ${st.year} · ${st.sem}º semestre · semana ${Math.min(st.week, 26)}</span></div>
  <div class="panel"><div class="row sp"><div class="row" style="gap:16px">${t ? badge(t, "lg") : `<span class="badge lg" style="background:#333;color:#fff">${p.ret ? "APO" : "FA"}</span>`}<div><h1>${esc(p.nick)}</h1>
      <div class="small" style="margin-top:4px">${bioLine(p)} · ${roleChip(p)}</div><div class="mute small" style="margin-top:4px">${t ? tlink(t.id) + " · " : ""}${esc(sit)}${p.gen ? ` · <span style="color:var(--ct)">nova geração de ${p.gen.y} (${p.gen.s}º sem.), jogador fictício</span>` : ""}</div></div></div>
    <div class="row"><div style="text-align:right"><div class="small">Potencial ${starsHtml(p)}</div></div><div class="ovr" style="font-size:40px" title="Habilidade atual">${E.ovr(p)}</div></div></div>
    <div class="kpis">${kpi(fmt$(MK.value(st, W, p, pct)), "valor de mercado")}${kpi(p.ct ? fmt$(p.ct.sal) : "—", "salário por semestre")}${kpi(p.ct ? semName(p.ct.end) : "—", p.ct && p.ct.talk === "out" ? "contrato até · não será renovado" : p.ct && p.ct.talk === "refused" ? "contrato até · recusou renovar" : p.ct && p.ct.end === MK.si(st) ? "contrato até · último semestre" : "contrato até")}${kpi(p.ct ? fmt$(MK.clause(st, p)) : "—", "multa rescisória")}${kpi(d ? f2(d.rating) : "—", `rating no ano${ps ? ` (${ps.maps} mapas)` : ""}`)}</div>
    <p class="note" style="margin:10px 0 0">O valor mistura habilidade, potencial (pesa mais nos jovens), idade, a fase da equipe e o rating do ano. A multa é semestres restantes × salário semestral × 10 e pode ser paga sem negociar.</p></div>
  ${d ? `<div class="panel" style="margin-top:12px"><h3 style="margin-bottom:6px">No ano</h3><p style="margin:0">${ps.maps} mapas · ${ps.s.k}–${ps.s.d} · ADR ${f1(d.adr)} · KAST ${f1(d.kast)}% · rating <b class="${ratingCls(d.rating)}">${f2(d.rating)}</b></p></div>` : ""}
  ${honorsPanel(st, p)}
  ${langPanel(p)}
  ${devPanel(st, p)}
  <div class="livegrid">
    <div class="panel scroll"><h3 style="margin-bottom:8px">Carreira na temporada</h3><table class="tw"><tbody>${hist.map(h => `<tr><td class="small mute">${h.y} · ${h.s}º · s${h.w}</td><td class="small">${HIST_K[h.k] || esc(h.k)}</td><td class="small">${h.from && h.to && h.from !== h.to ? `${tname(h.from)} → ${tname(h.to)}` : h.to ? tname(h.to) : h.from ? tname(h.from) : ""}</td><td class="n small">${h.fee ? fmt$(h.fee) : ""}</td></tr>`).join("") || '<tr><td class="mute small">Nenhuma movimentação desde o começo da temporada.</td></tr>'}</tbody></table></div>
    <div class="panel"><h3 style="margin-bottom:8px">No mercado</h3><div class="feed">${feedRows(feed) || '<p class="mute small" style="margin:0">Ninguém sondou este jogador ainda.</p>'}</div></div></div>
  <div class="panel" style="margin-top:12px"><h3 style="margin-bottom:10px">Atributos</h3>${attrBars(p)}</div>`;
  el.querySelector("#pl-back").onclick = () => { const b = SS.playerBack || {}; SS.player = null; SS.team = b.team || null; SS.event = b.event || null; SS.playerBack = null; renderTemporada(); };
}

function langPanel(p) {
  const L = CSChem.langs(p), n = CSChem.native(p.country);
  const items = Object.entries(L).sort((a, b) => b[1] - a[1]);
  return `<div class="panel" style="margin-top:12px"><div class="row sp"><h3>Idiomas</h3><span class="small mute">nativo: ${esc(CSChem.langName(n))}</span></div>
    <div class="row" style="gap:14px;margin-top:8px;flex-wrap:wrap">${items.map(([l, v]) => `<span class="small">${esc(CSChem.langName(l))} <b>${Math.round(v)}</b></span>`).join("")}</div></div>`;
}
function honorsPanel(st, p) {
  const h = (st.honors || {})[p.id] || [];
  if (!h.length) return "";
  const top = h.filter(x => x.k === "top").sort((a, b) => b.y - a.y);
  const toy = h.filter(x => x.k === "toy").sort((a, b) => b.y - a.y);
  const ev = h.filter(x => x.k !== "top" && x.k !== "toy").slice().reverse();
  return `<div class="panel" style="margin-top:12px"><div class="row sp"><h3>Prêmios</h3><span class="small">${[...top.map(x => `<b>${x.r}º</b> no Top 20 de ${x.y}`), ...toy.map(x => `<b>Time do ano ${x.y}</b> (${esc(x.slot)})`)].join(" · ")}</span></div>
    <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap">${ev.map(x => `<span class="role" style="${x.k === "mvp" ? "color:var(--t)" : ""}">${x.k === "mvp" ? "MVP" : "EVP"} · ${esc(x.ev)}${String(x.ev).includes(String(x.y)) ? "" : ` <span class="mute">${x.y}</span>`}</span>`).join("") || '<span class="mute small">Nenhum MVP ou EVP ainda.</span>'}</div></div>`;
}
function devPanel(st, p) {
  const h = (p.dev && p.dev.hist) || [];
  const age = ageOf(p), now = E.ovr(p);
  const phase = p.ret ? "Aposentado" : age <= 21 ? "Em formação: cresce rápido" : age <= 26 ? "Em crescimento" : age <= 28 ? "No auge" : age <= 31 ? "Começando a cair: a mira perde primeiro" : "Em declínio";
  if (!h.length) return `<div class="panel" style="margin-top:12px"><div class="row sp"><h3>Evolução</h3><span class="small">${phase}</span></div><p class="mute small" style="margin:6px 0 0">O OVR muda no fim de cada semestre: jovens crescem rápido em direção ao potencial, o crescimento para por volta dos 27 ou 28 anos e depois a mira começa a cair. Jogar como titular e ir bem ajudam a crescer.</p></div>`;
  const first = h[0].o, d = now - first;
  return `<div class="panel" style="margin-top:12px"><div class="row sp"><h3>Evolução</h3><span class="small">${phase}</span></div>
    <div class="row" style="gap:18px;margin-top:8px;align-items:center">${spark(h.map(x => x.o))}<span>OVR <b>${first}</b> no começo da temporada → <b>${now}</b> agora <span class="${d > 0 ? "good" : d < 0 ? "bad" : "mute"}">(${d > 0 ? "+" : ""}${d})</span></span></div>
    <div class="row small mute" style="gap:10px;margin-top:8px;flex-wrap:wrap">${h.map(x => `<span>${x.start ? "início" : `${x.y}·${x.s}º`}: <b style="color:var(--fg)">${x.o}</b></span>`).join("")}</div>
    <p class="note" style="margin:8px 0 0">O potencial em estrelas é uma estimativa: nem todo mundo chega lá, e alguns passam um pouco.</p></div>`;
}

function youthPanel(st, W) {
  const gen = Object.values(W.players).filter(p => p.gen && !p.ret);
  if (!gen.length) return `<div class="panel"><h3 style="margin-bottom:6px">Nova geração</h3><p class="mute small" style="margin:0">A cada fim de semestre aparecem uns 16 jovens fictícios de 16 e 17 anos (Europa 6, Américas 5, Ásia 5), mais um jovem da mesma região para cada aposentado. O potencial é sorteado em torno da média da região, recalculada pelo nível atual dela.</p></div>`;
  const last = Math.max(...gen.map(p => p.gen.y * 2 + p.gen.s));
  const cur = gen.filter(p => p.gen.y * 2 + p.gen.s === last).sort((a, b) => b.pa - a.pa || E.ovr(b) - E.ovr(a));
  const older = gen.filter(p => p.team && !p.bench).length;
  const pm = st.mkt && st.mkt.paMean;
  const pmTxt = pm ? `<p class="note" style="margin-top:0">Potencial médio dos jovens por região, pelo nível atual de cada uma (média do OVR dos 40 melhores): ${Object.entries(pm.mean).map(([r, v]) => `${esc(r)} <b>${Math.round(v)}</b> <span class="mute">(nível ${pm.lv[r]})</span>`).join(" · ")}. Levas de 6 na Europa, 5 nas Américas e 5 na Ásia, mais um jovem por aposentado, da mesma região.</p>` : "";
  return `<div class="panel scroll"><h3 style="margin-bottom:8px">Nova geração (${cur[0].gen.y} · ${cur[0].gen.s}º sem.)</h3>${pmTxt}<table><thead><tr><th>Jogador</th><th class="n">Idade</th><th class="n">OVR</th><th>Potencial</th><th>Situação</th></tr></thead><tbody>${cur.slice(0, 12).map(p => `<tr><td>${ccChip(p.country)} ${plink(p.id)} <span class="mute small">${esc(p.role)}${p.igl ? " · IGL" : ""}</span></td><td class="n">${ageOf(p)}</td><td class="n ovr">${E.ovr(p)}</td><td>${starsHtml(p)}</td><td class="small">${p.team ? `${tbadge(p.team)}${p.bench ? " banco" : ""}` : '<span class="mute">livre</span>'}</td></tr>`).join("")}</tbody></table>
    <p class="note">${gen.length} jovens gerados desde o início; ${older} já são titulares.</p></div>`;
}
