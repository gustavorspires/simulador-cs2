// Interface da temporada: rodada, calendário, ranking, mercado, prêmios, gestão e notícias.
// ================= TEMPORADA =================
const S = CSSeason, MK = CSMarket;
MK.setCountries(CS_DATA.countries);
// Mundo da temporada (elencos, contratos e dinheiro mudam com o mercado); fora da temporada vale a base global.
const SD = () => (SS.st && SS.st.db) || db;
const ST = id => (SS.st && SS.st.db && SS.st.db.teams[id]) || Tm(id);
const SP = id => (SS.st && SS.st.db && SS.st.db.players[id]) || P(id);
const SS = { gmTeam: null, gmF: { status: "livre" }, gmOpen: null, gmMsg: null, gmSure: null, player: null, playerBack: null, mf: "all", mq: "", st: null, tab: "rodada", rEv: null, rIdx: {}, event: null, team: null, teamBack: null, hold: null, region: "Todas", rkMode: "elo", busy: false, minMaps: 15, seed: "" };
// Semana em andamento: guardamos o estado do começo da semana e quantos jogos já foram jogados; ao recarregar, a semana é reproduzida até ali.
const LIVE = { gen: null, snap: null, cursor: 0, peek: null, lastRound: null, roundSeen: false, last: null };
// Salvamento comprimido (o localStorage tem limite de uns 5 MB por site; a temporada passava disso no fim do semestre).
// Durante a semana, o estado do começo dela não muda: a versão comprimida é reaproveitada e só o cursor muda.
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
// Joga, de uma vez, todos os jogos do próximo torneio que ainda acontecem nesta semana (o suíço inteiro, por exemplo).
function stepEvent() {
  SS.hold = null;
  if (!LIVE.gen) { if (SS.st.week > 26) return 0; ensureWeek(); }
  if (!LIVE.peek) peekNext();
  if (!LIVE.peek) return stepGame() ? 1 : 0;
  const ev = LIVE.peek.ev, w = SS.st.week; let n = 0;
  while (n < 5000 && LIVE.gen && LIVE.peek && LIVE.peek.ev === ev && SS.st.week === w) { if (!stepGame()) break; n++; }
  return n;
}
function nextEventName() {
  if (!SS.st || SS.st.week > 26) return "";
  if (LIVE.gen && LIVE.peek) return LIVE.peek.name || "";
  return "";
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
  let stored = null; try { stored = loadSeason(); } catch (e) { console.error(e); stored = null; }
  if (stored && stored.v !== 3) { try { localStorage.removeItem(SKEY); } catch (e) { } setTimeout(() => toast("A temporada salva era de uma versão antiga do formato e foi apagada."), 800); }
  else if (stored && stored.pending) {
    try {
      SS.st = JSON.parse(stored.pending.snap); S.ensureWorld(SS.st, db); applyOvrFix(SS.st); repairDoubleFix(SS.st); applyHome(SS.st); LIVE.snap = JSON.stringify(SS.st); LIVE.gen = S.weekGen(SS.st, SD());
      let n = 0; while (LIVE.gen && n < stored.pending.cursor) { const r = pull(); if (!r.done && r.value.type === "played") n++; }
      LIVE.cursor = n; peekNext();
      if (stored.pending.sig && seenSig(SS.st) !== stored.pending.sig)
        setTimeout(() => toast("O simulador foi atualizado no meio da semana e os jogos já vistos dela foram refeitos com a versão nova. Alguns placares desta semana mudaram.", 15000), 900);
    } catch (e) { SS.st = null; LIVE.gen = null; }
  } else if (stored && stored.v === 3) SS.st = stored;
  if (SS.st) { try { S.ensureWorld(SS.st, db); applyOvrFix(SS.st); repairDoubleFix(SS.st); applyHome(SS.st); } catch (e) { console.error(e); } }
  if (SS.st && SS.st._repaired) { delete SS.st._repaired; if (LIVE.gen && LIVE.snap) { const o = JSON.parse(LIVE.snap); delete o._repaired; LIVE.snap = JSON.stringify(o); } scheduleSave(); }
}
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest(".hl-week [data-mser]"); if (!b) return; ev.preventDefault(); const [e, i] = b.dataset.mser.split("|"); openSeries(e, +i, false); });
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
  const a = ev.target.closest && ev.target.closest("[data-team]"); if (!a || !(a.matches("a.tl") || a.closest("#v-temporada") || a.closest("#v-page .legacy"))) return;   // a.tl: link de texto (notícias), vale em qualquer tela
  ev.preventDefault(); ev.stopPropagation(); navigate("/equipe/" + a.dataset.team);
}, true);
document.addEventListener("click", ev => {
  const a = ev.target.closest && ev.target.closest("[data-player]"); if (!a || !(a.matches("a.tl") || a.closest("#v-temporada") || a.closest("#v-page .legacy"))) return;   // a.tl: link de texto (notícias), vale em qualquer tela
  ev.preventDefault(); ev.stopPropagation(); navigate("/jogador/" + a.dataset.player);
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
    if (p.dev && p.dev.tal != null) p.dev.tal = Math.max(E.ovr(p), p.dev.tal - delta);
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
    if (p.dev && p.dev.tal != null) p.dev.tal = Math.min(95, Math.max(p.dev.tal + delta, p.pa));
  }
  st.ovrFix1 = true; st.ovrFixB = last;
}
function eventWeeks(e) { const ws = e.phases.map(p => p.week); return [Math.min(...ws), Math.max(...ws)]; }
const REGN = r => r === "Ásia" ? "Ásia-Pacífico" : r;
const FORMAT_TXT = {
  ascend: "Tier 4 para quem ficou fora dos tiers 1 a 3 no bloco. Na 1ª semana, grupos online por região (todos contra todos, MD1), com o tamanho ajustado ao número de equipes; quando há mais grupos que vagas, os primeiros colocados fazem uma chave regional ainda na mesma semana. Na 2ª semana, playoff de 8 em estúdio em Belgrado: 4 vagas da Europa, 2 das Américas e 2 da Ásia-Pacífico.",
  qual: "Classificatório regional online.",
  league: "Liga online da Arena (Nexus) para quem está fora da elite da região (ficam de fora as 8 melhores das Américas, as 3 melhores da Ásia e as 13 melhores da Europa). São duas por semestre, nas semanas 2 a 8 e 11 a 17, em paralelo com os outros torneios. Todos contra todos em MD2: cada equipe escolhe um mapa, e cada mapa vencido vale 1 ponto. Várias rodadas por semana. Américas e Ásia têm conferência única de 12 (11 rodadas); a Europa divide 32 equipes em duas conferências de 16 (15 rodadas). Os 4 melhores de cada conferência vão aos playoffs (MD3, final MD5). Campeão e vice ganham vaga no Arena Challenger seguinte (II ou IV).",
  gsl16: "4 grupos de 4 no formato GSL (MD3, dupla eliminação dentro do grupo). Os 2 primeiros de cada grupo vão para playoffs de 8 em eliminação simples (MD3, final MD5).",
  de16: "2 grupos de 8 em eliminação dupla, como no IEM (tudo em MD3), com as equipes sorteadas por potes do ranking. O vencedor da final da chave superior vai direto à semifinal; o vice da superior e o vencedor da inferior vão às quartas. Playoffs de 6: quartas 2º A x 3º B e 2º B x 3º A, semifinais contra os primeiros de grupo (MD3) e final MD5.",
  gsl8: "2 grupos de 4 no formato GSL (MD3), sorteados por potes do ranking. Os 2 primeiros de cada grupo vão para semifinais (MD3) e final (MD5).",
  swiss16: "Sistema suíço de 16 equipes: 3 vitórias classificam, 3 derrotas eliminam; MD1, com MD3 nos jogos que valem classificação ou eliminação. Playoffs de 8 em eliminação simples (MD3; a final é MD5 no tier 1 e no tier 2).",
  se8: "Eliminação simples entre 8 equipes que estão na borda das vagas do Major (MD3). Vale pontos no VRS, não vaga.",
  major: "32 equipes, regras da Valve. Stage 3 (8 convites) e Stage 2 (8 convites) pelo ranking regional no corte da semana 21. As vagas de cada região começam em 5 para a Europa, 2 para as Américas e 1 para a Ásia, e depois seguem o Major anterior: o Stage 3 de cada região é o número de equipes dela nos playoffs, e o Stage 2, o número das que passaram do Stage 2. O Stage 1 (16 equipes) vem dos RMRs da semana 22: Europa 6, Américas 6, Ásia 4. Três fases suíças de 16 equipes em MD3 e playoffs de 8 (MD3, final MD5). Sede em rodízio: Europa (Nexus), América do Norte (MLG), América do Sul (CSL) e Ásia/Oceania (Vertex).",
};

// Páginas da temporada que ainda usam o conteúdo antigo: equipe e jogador. O resto tem tela própria (js/ui/screens).
function renderTemporada() {
  if (!SS.st) return navigate("/inicio");
  if (SS.player) return renderJogadorTemp();
  if (SS.team) return renderEquipeTemp();
  if (SS.event) return navigate("/torneios/" + SS.event);
  navigate("/inicio");
}
function runWeeks(mode, backedUp) {
  if (SS.busy || isSimBusy() || !SS.st) return;   // uma simulação por vez
  // Virada do semestre: guarda um backup antes (Dados e save > Backups automáticos)
  // o backup começa depois de a tela mostrar "Simulando…" (rAF + setTimeout), fora do clique
  if (!backedUp && SS.st.week > 26 && typeof backupNow === "function") { SS.busy = true; rerender(); return new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))).then(() => { backupNow("Antes de encerrar o semestre").catch(() => null); SS.busy = false; runWeeks(mode, true); }); }   // backup em segundo plano: o retrato já foi tirado
  const st = SS.st; SS.hold = null; SS.busy = true; rerender();
  const doneIds = new Set(st.events.filter(e => e.status === "done").map(e => e.id));
  const semBefore = st.sem, yearBefore = st.year;
  const m = mode === 1 ? "week" : mode === "event" ? "event" : "semester";
  simulate(m, w => { for (const id of ["#t-prog", "#sb-prog"]) { const prog = $(id); if (prog) prog.textContent = `Simulando semana ${w}…`; } }).then(ran => {
    if (ran === false) return;   // outra simulação já estava rodando
    SS.busy = false;
    const semChanged = SS.st.sem !== semBefore || SS.st.year !== yearBefore;
    const fresh = SS.st.events.filter(e => e.status === "done" && e.tier !== "qual" && !doneIds.has(e.id));
    if (mode === "event" && fresh.length && !semChanged) { const f = fresh.sort((a, b) => b.prize - a.prize)[0]; SS.rEv = f.id; delete SS.rIdx[f.id]; SS.tab = "rodada"; }
    scheduleSave(); rerender();
  }, e => { SS.busy = false; if (e && e.stopped) toast("Simulação parada."); else { console.error(e); toast("A simulação falhou: " + e.message); } rerender(); });
}
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest("[data-wmore]"); if (!b) return;
  const w = b.previousElementSibling; if (w) { w.classList.toggle("open"); b.textContent = w.classList.contains("open") ? "Mostrar menos" : `Ver todos os ${w.children.length} jogos`; }
});
// ---------- Painel da rodada ----------
function weekHasGames(st, w) { return st.events.some(e => e.phases.some(p => p.week === w)); }
function autoStartWeek(st) { if (SS.hold == null && !LIVE.gen && st.week <= 26 && weekHasGames(st, st.week)) { ensureWeek(); peekNext(); scheduleSave(); } }
function spark(arr) {
  if (!arr || arr.length < 2) return "";
  const lo = Math.min(...arr), hi = Math.max(...arr), W = 90, H = 24, r = hi - lo || 1;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline fill="none" stroke="var(--ct)" stroke-width="1.5" points="${arr.map((v, i) => `${(i / (arr.length - 1) * (W - 2) + 1).toFixed(1)},${(H - 2 - (v - lo) / r * (H - 4)).toFixed(1)}`).join(" ")}"/></svg>`;
}
// Ranking CSTV (o HLTV deste universo): só exibição. Conquistas do último ano, forma de 8 semanas e últimos 10 eventos presenciais.
function seasonRankingHltv(st, reg) {
  const W = SD(), rk = ((st.hl && st.hl.rk) || []).filter(r => ST(r.id) && (!reg || S.regionOf(ST(r.id)) === reg));
  const eloPos = {}; S.rankBoard(st, W).forEach((id, i) => eloPos[id] = i + 1);
  const mv = (r, i) => { if (!r.prev) return '<span class="mute small">novo</span>'; const gpos = st.hl.rk.indexOf(r) + 1, d = r.prev - gpos; return d > 0 ? `<span class="good small">▲${d}</span>` : d < 0 ? `<span class="bad small">▼${-d}</span>` : '<span class="mute small">–</span>'; };
  const bar = r => { const t = Math.max(1, r.ach + r.form + r.lan); return `<div class="bar" style="display:flex;width:120px;height:8px" title="Conquistas ${r.ach} · Forma ${r.form} · LAN ${r.lan}"><i style="width:${r.ach / t * 100}%;background:var(--accent)"></i><i style="width:${r.form / t * 100}%;background:var(--good)"></i><i style="width:${r.lan / t * 100}%;background:#d9902f"></i></div>`; };
  return `<div class="panel scroll"><table class="tb cstv"><thead><tr><th class="n">#</th><th></th><th>Equipe</th><th>Região</th><th class="n">Pontos</th><th>Composição</th><th class="n">Conquistas</th><th class="n">Forma</th><th class="n">LAN</th><th class="n" title="Força em jogo (ELO interno)">Força</th></tr></thead><tbody>${rk.map((r, i) => {
    const t = ST(r.id);
    return `<tr><td class="pos">${i + 1}</td><td>${mv(r, i)}</td><td>${tbadge(r.id)} ${tlink(r.id)}<div class="small mute roster">${t.players.slice(0, 5).map(x => esc((W.players[x] || {}).nick || "")).join(" · ")}</div></td><td class="small">${esc(S.regionOf(t))}</td><td class="n"><b>${r.p}</b></td><td>${bar(r)}</td><td class="n small">${r.ach}</td><td class="n small">${r.form}</td><td class="n small">${r.lan}</td><td class="n small mute">${eloPos[r.id] ? eloPos[r.id] + "º" : "—"}</td></tr>`;
  }).join("") || '<tr><td colspan="10" class="mute">O ranking aparece depois da primeira semana jogada.</td></tr>'}</tbody></table>
  <div class="legend"><span style="--c:var(--accent)">Conquistas: colocações do último ano, pelo peso do torneio e do nível dos participantes, com queda forte com o tempo</span><span style="--c:var(--good)">Forma: séries das últimas 8 semanas, pelo nível dos adversários</span><span style="--c:#d9902f">LAN: os 10 últimos eventos presenciais</span><span style="--c:transparent">Resultados só contam para o elenco que manteve pelo menos 3 dos titulares da época. Só exibição: convites e chaves seguem o VRS.</span></div></div>`;
}
// VRS (ranking oficial): pontos e histórico semanal; saves sem VRS caem no ELO.
const vrsPts = (st, id) => st.vrs && st.vrs.pts[id] != null ? st.vrs.pts[id] : st.elo[id];
const vrsHist = (st, id) => (st.vrs && st.vrs.hist[id]) || st.eloHist[id] || [];
function seasonRanking(st) {
  const reg = SS.region === "Todas" ? null : SS.region;
  const modeSeg = `<label>Ranking${seg("t-rkmode", SS.rkMode, [["elo", "VRS (convites)"], ["hltv", "CSTV"]])}</label>`;
  if (SS.rkMode === "hltv") return `<div class="panel row" style="margin-bottom:12px">${modeSeg}<label>Região${seg("t-region", SS.region, [["Todas", "Global"], ["Américas", "Américas"], ["Ásia", "Ásia e Oceania"], ["Europa", "Europa"]])}</label>
    <p class="note" style="margin:0;flex:1;min-width:220px">Ranking da CSTV, como o da HLTV: conquistas valem até 500 pontos, forma até 200 e LAN até 300. O líder de cada parte fica com o máximo dela e os outros recebem a fração proporcional, então o 1º só chega a 1.000 se liderar as três.</p></div>${seasonRankingHltv(st, reg)}`;
  const list = S.rankBoard(st, SD(), reg);
  const Q = st.majorQuota || S.DEFAULT_QUOTA, LC = { "Europa": S.RMR["Europa"].size, "Américas": S.RMR["Américas"].size, "Ásia": S.RMR["Ásia"].size };
  const regPos = {}; for (const r of S.REGIONS) S.rankBoard(st, SD(), r).forEach((id, i) => regPos[id] = i);
  const leagueTeams = new Set(st.events.filter(e => e.tier === "league").flatMap(e => e.teams));
  const inLeague = id => leagueTeams.size ? leagueTeams.has(id) : false;
  const blocks = st.events.some(e => e.block), D = blocks ? S.majorDirect(st, SD()) : null;
  const rmrPos = {}; if (D) for (const r of S.REGIONS) S.rankList(st, SD(), r).filter(id => !D.all.has(id)).forEach((id, i) => rmrPos[id] = i);
  const zone = id => { const r = S.regionOf(ST(id)), i = regPos[id]; if (D) return D.all.has(id) ? "z-up" : rmrPos[id] < LC[r] ? "z-po" : ""; return i < Q[r] ? "z-up" : i < Q[r] + LC[r] ? "z-po" : ""; };
  const MS = st.majorSlots || { s3: { "Europa": 5, "Américas": 2, "Ásia": 1 }, s2: { "Europa": 5, "Américas": 2, "Ásia": 1 } };
  return `<div class="panel row" style="margin-bottom:12px">${modeSeg}<label>Região${seg("t-region", SS.region, [["Todas", "Global"], ["Américas", "Américas"], ["Ásia", "Ásia e Oceania"], ["Europa", "Europa"]])}</label>
    <p class="note" style="margin:0;flex:1;min-width:220px">VRS, o ranking da Valve, recalculado toda semana com os jogos dos últimos 6 meses: uma base de 400 a 2.000 pelos prêmios, pelos adversários vencidos e pelas vitórias em LAN, mais o ajuste dos confrontos. Decide convites, vagas e seeds. No começo da temporada, os pontos reais do VRS pesam até o simulador ter 6 meses de jogos.</p></div>
  <div class="panel scroll"><table class="tb rk"><thead><tr><th class="n">#</th><th>Equipe</th><th>Região</th><th class="n">VRS</th><th class="n x" title="Base pelos fatores + ajuste dos confrontos">Base · confrontos</th><th class="n">Semana</th><th>Evolução</th><th class="n">Desgaste</th><th class="n">Títulos no ano</th><th class="n">Prêmios</th></tr></thead><tbody>${list.map((id, i) => {
    const h = vrsHist(st, id), d = h.length > 1 ? h[h.length - 1] - h[h.length - 2] : 0, dt = (st.vrs && st.vrs.det[id]) || null;
    const titles = (st.titles[id] || []).filter(t => t.y === st.year).length;
    return `<tr class="${zone(id)}"><td class="pos">${i + 1}</td><td>${tbadge(id)} ${tlink(id)}${inLeague(id) ? ' <span class="mute small">liga</span>' : ""}${ST(id).players.length < 5 ? ` <span class="chip" title="Fica fora dos convites até completar o elenco">elenco ${ST(id).players.length}/5</span>` : ""}</td><td class="small">${esc(S.regionOf(ST(id)))} ${regPos[id] + 1}º</td><td class="n"><b>${vrsPts(st, id)}</b>${dt && !dt.ok ? ' <span class="mute small" title="Menos de 5 séries ou nenhuma vitória nos últimos 6 meses: fora da lista oficial da Valve">*</span>' : ""}</td><td class="n x small mute">${dt ? (dt.pr != null ? `real ${dt.pr} · ` : "") + `${dt.seed} ${dt.h2h >= 0 ? "+" : "−"} ${Math.abs(dt.h2h)}` : ""}</td><td class="n ${d > 0 ? "good" : d < 0 ? "bad" : "mute"}">${d > 0 ? "+" : ""}${d}</td><td>${spark(h)}</td><td class="n">${"●".repeat(Math.round(st.fatigue[id] || 0)) || '<span class="mute">—</span>'}</td><td class="n">${titles || ""}</td><td class="n small">${fmt$(st.earnings[id] || 0)}</td></tr>`;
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
const gmIdle = () => !isSimBusy() && (!LIVE.gen || LIVE.cursor === 0);
function gmPrep() { if (LIVE.gen && LIVE.cursor === 0 && LIVE.snap) { SS.st = JSON.parse(LIVE.snap); LIVE.gen = null; LIVE.peek = null; LIVE.snap = null; LIVE.lastRound = null; } }
const ROLES_G = ["Rifler", "Entry", "Lurker", "AWPer", "Suporte"];

// ---------- Prêmios ----------
const AWS = { y: null };
function honorChips(st, pid, y) {
  const h = ((st.honors || {})[pid] || []).filter(x => y == null || x.y === y);
  const m = h.filter(x => x.k === "mvp").length, v = h.filter(x => x.k === "evp").length;
  return `<span class="hc">${m ? `<span class="role" style="color:var(--t)">${m} MVP</span>` : ""}${v ? ` <span class="role">${v} EVP</span>` : ""}</span>`;
}
// Revelação do ano: estreantes pelo critério da HLTV, na mesma pontuação do Top 20. Vence o mais bem colocado.
function rookiePanel(st, W, y, live) {
  const saved = (st.roty || {})[y];
  const list = live ? CSAwards.rookies(st, W).slice(0, 10) : saved && saved.list;
  if (!list && !saved) return "";
  const rows = (list || []).map((x, i) => `<tr${i === 0 ? ' style="font-weight:600"' : ""}><td class="pos">${i + 1}</td><td>${x.country ? ccChip(x.country) + " " : ""}<b>${plink(x.pid)}</b>${i === 0 && !live ? ' <span class="role" style="color:var(--t)">Revelação</span>' : ""}</td><td>${ST(x.team) ? tbadge(x.team) : ""}</td><td class="n x">${x.age ?? ""}</td><td class="n x">${x.maps}</td><td class="n">${f2(+x.rating)}</td><td class="n x">${x.mvp ? x.mvp + " MVP" : ""}${x.evp ? ` ${x.evp} EVP` : ""}</td><td class="n">${x.rank ? x.rank + "º" : "–"}</td><td class="n x">${f1(+x.total)}</td></tr>`).join("");
  const only = !list && saved ? `<p>${plink(saved.pid)} · rating ${f2(+saved.rating)} em ${saved.maps} mapas</p>` : "";
  return `<div class="panel" style="margin-bottom:12px"><div class="row sp"><h2>Revelação de ${y}${live ? ' <span class="role">parcial</span>' : ""}</h2></div>
    ${only || `<div class="scroll" style="margin-top:8px"><table class="tb aw"><thead><tr><th class="n">#</th><th>Jogador</th><th>Equipe</th><th class="n x">Idade</th><th class="n x">Mapas</th><th class="n">Rating</th><th class="n x">Prêmios</th><th class="n" title="Posição no Top 20 do ano">Top 20</th><th class="n x">Pontos</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="9" class="mute">Nenhum estreante com mapas suficientes ainda.</td></tr>'}</tbody></table></div>`}
    <p class="note">Critério da HLTV: é estreante quem, até o fim do ano anterior, tinha menos de 60 mapas contra equipes do top 20, menos de 30 deles em LAN, menos de 10 mapas em playoffs de tier 1 ou Major e nenhum em playoff de Major. A idade não conta. A ordem usa a mesma pontuação do Top 20, então vence o estreante mais bem colocado nele. Como o simulador não conhece a carreira real anterior, jogadores reais que começaram com 21 anos ou mais, ou num time do top 20, contam como veteranos.</p></div>`;
}
function seasonAwards(st) {
  const W = SD(), years = Object.keys(st.top20 || {}).map(Number).sort((a, b) => b - a);
  const y = AWS.y && (AWS.y === st.year || years.includes(AWS.y)) ? AWS.y : st.year;
  const live = y === st.year;
  const list = live ? CSAwards.yearScores(st, W).slice(0, 20).map((x, i) => ({ ...x, rank: i + 1 })) : st.top20[y];
  const p1 = n => f1(+n);
  const rows = list.map(x => `<tr${x.rank <= 3 ? ' style="font-weight:600"' : ""}><td class="pos">${x.rank}</td><td>${x.country ? ccChip(x.country) + " " : ""}<b>${plink(x.pid)}</b> ${honorChips(st, x.pid, y)}</td><td>${ST(x.team) ? tbadge(x.team) : '<span class="mute">—</span>'}</td><td class="n x">${x.maps}</td><td class="n rt ${ratingCls(x.rating)}">${f2(x.rating)}</td><td class="n x">${x.big != null ? f2(x.big) : "—"}</td><td class="n x">${p1(x.pts.rating)}</td><td class="n x">${p1(x.pts.big)}</td><td class="n x">${p1(x.pts.res)}</td><td class="n x">${p1(x.pts.awd)}</td><td class="n x">${x.pts.cons > 0 ? "+" : ""}${p1(x.pts.cons)}</td><td class="n"><b>${p1(x.total)}</b></td></tr>`).join("");
  // MVPs e EVPs do ano, por torneio (a partir das honrarias)
  const byEv = {};
  for (const [pid, hs] of Object.entries(st.honors || {})) for (const h of hs) if (h.y === y && (h.k === "mvp" || h.k === "evp")) {
    const k = h.eid || `${h.s}|${h.ev}`; const g = byEv[k] = byEv[k] || { ev: h.ev, tier: h.tier, s: h.s, eid: h.eid || "", mvp: null, evp: [] };
    if (h.k === "mvp") g.mvp = { pid, team: h.team }; else g.evp.push({ pid, team: h.team });
  }
  const TO = { major: 0, t1: 1, t2: 2, league: 3, t3: 4, t4: 5 };
  const evs = Object.values(byEv).sort((a, b) => b.s - a.s || (TO[a.tier] - TO[b.tier]) || (b.eid > a.eid ? 1 : -1));
  const evRow = g => `<tr><td>${tierChip(g.tier)}</td><td class="small">${esc(g.ev)} <span class="mute">${g.s}º sem.</span></td><td>${g.mvp ? `<span class="small mute">MVP</span> <b>${nm(g.mvp)}</b>` : ""}</td><td class="small">${g.evp.length ? `<span class="mute">EVPs</span> ${g.evp.map(nm).join(", ")}` : ""}</td></tr>`;
  const nm = p => plink(p.pid) + (ST(p.team) ? ` <span class="mute small">${esc(ST(p.team).tag)}</span>` : "");
  return `<div class="panel" style="margin-bottom:12px"><div class="row sp"><h2>Top 20 de ${y}${live ? ' <span class="role">parcial</span>' : ""}</h2>
    <div class="seg" id="aw-y">${[st.year, ...years.filter(x => x !== st.year)].map(v => `<button type="button" data-y="${v}" class="${v === y ? "on" : ""}">${v}</button>`).join("")}</div></div>
    <div class="scroll" style="margin-top:8px"><table class="tb aw"><thead><tr><th class="n">#</th><th>Jogador</th><th>Equipe</th><th class="n x">Mapas</th><th class="n">Rating</th><th class="n x" title="Rating contra equipes do top 20 do ranking">vs top 20</th><th class="n x">Rating</th><th class="n x">Grandes jogos</th><th class="n x">Títulos</th><th class="n x">Prêmios</th><th class="n x">Constância</th><th class="n">Pontos</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="12" class="mute">Ninguém tem mapas suficientes no ano ainda.</td></tr>'}</tbody></table></div>
    <p class="note">${live ? `A lista sai de verdade no fim do 2º semestre; até lá é a classificação parcial. ` : ""}Pontos: <b>rating</b> do ano com peso pelo tier de cada torneio, com desconto para quem jogou pouco no alto nível (até 60); <b>grandes jogos</b> é o rating contra equipes do top 20 do ranking (até 30); <b>títulos</b> soma as colocações da equipe pesadas pelo tier, para quem jogou a maior parte dos mapas (até 32); <b>prêmios</b> vale 12 por MVP de Major, 7 de tier 1, 3 de tier 2 e 40% disso por EVP; <b>constância</b> dá +1,2 por torneio de tier 2 ou maior com rating 1,15+, +0,6 com 1,08+ e −1 abaixo de 0,95. O mínimo de mapas e o volume esperado crescem ao longo do ano (30 e 70 no fim dele), e só conta quem já jogou em torneio que pesa. Quem jogou menos que o esperado perde parte dos pontos. Rating em tier 3 e 4 vale bem menos que em tier 1.</p></div>
  ${rookiePanel(st, W, y, live)}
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
// Mapas da pool: afinidade da equipe (conhecimento + entrosamento + estilo do elenco) e o estilo que cada mapa favorece.
function teamMapsPanel(st, id) {
  const W = SD(), t = ST(id); if (!t || !st.pool) return "";
  const aff = CSChem.mapsOf(W, t, st.pool);
  const styles = {}; t.players.forEach(x => { const p = W.players[x]; if (p && p.style) styles[p.style] = (styles[p.style] || 0) + 1; });
  const rows = st.pool.map(m => ({ m: mapById(m), v: aff[m] })).filter(x => x.m).sort((a, b) => b.v - a.v);
  return `<div class="panel" style="margin-top:12px"><h3 style="margin-bottom:6px">Mapas da pool</h3>
    <p class="mute small" style="margin:0 0 8px">Estilos do elenco: ${Object.entries(styles).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(k.toLowerCase())} (${n})`).join(", ") || "—"}. Cada titular com o estilo que o mapa favorece aumenta a afinidade; mapa novo na pool começa pouco conhecido e melhora jogando.</p>
    <table class="table"><tbody>${rows.map(x => `<tr><td><b>${esc(x.m.name)}</b></td><td class="mute small">favorece ${esc((x.m.style || "").toLowerCase())}</td><td class="n"><b>${x.v}</b></td></tr>`).join("")}</tbody></table></div>`;
}
// Melhores momentos: a última semana com jogos (ou a anterior, se a atual ainda não teve).
function weekHighlights(st) {
  let w = st.week - 1, H = [];
  for (; w >= 1 && !H.length; w--) H = CSPress.highlights(st, w);
  if (!H.length) return "";
  const mn = id => { const m = mapById(id); return m ? m.name : id; };
  const line = h => h.k === "clutch" ? `<b>1v${h.x}</b> de ${plink(h.pid)} (${tlink(h.team)}) contra a ${tlink(h.opp)}`
    : h.k === "ace" ? `<b>Ace</b> de ${plink(h.pid)} (${tlink(h.team)}) contra a ${tlink(h.opp)}`
      : `<b>Virada</b> da ${tlink(h.team)} sobre a ${tlink(h.opp)}, depois de estar ${h.x} rounds atrás`;
  const where = h => `${esc(mn(h.map))}${h.sc && h.k !== "virada" ? `, no ${h.sc[0] + h.sc[1]}º round` : ""}, ${esc(h.en)}${h.stage && /^Playoffs/.test(h.stage) ? ` (${esc(h.stage.replace(/^Playoffs\s*·\s*/, "").toLowerCase() || "playoffs")})` : ""}`;
  return `<div class="panel hl-week" style="margin-bottom:14px"><h3 style="margin:0 0 8px">Melhores momentos da semana ${w + 1}</h3>
    <ol class="hl-list">${H.map(h => `<li><div>${line(h)}</div><div class="mute small">${where(h)} · <a href="#" data-mser="${esc(h.ev)}|${h.idx}">ver a série</a></div></li>`).join("")}</ol></div>`;
}
function seasonNews(st) {
  const arts = (st.press || []).map((a, i) => [a, i]).sort((x, y) => (y[0].y - x[0].y) || (y[0].s - x[0].s) || (y[0].w - x[0].w) || (y[1] - x[1])).map(x => x[0]);
  const head = arts.length ? `<div class="panel" style="margin-bottom:14px">${arts.map(a => pressCard(a, false)).join("")}</div>` : `<div class="panel" style="margin-bottom:14px"><p class="mute" style="margin:0">As matérias aparecem aqui ao fim de cada bloco de torneios, dos RMRs e do Major, e no começo de cada semestre, com o resumo da janela.</p></div>`;
  return weekHighlights(st) + head + `<details class="panel" open><summary style="cursor:pointer"><b>Plantão</b> <span class="mute small">notas curtas de cada semana</span></summary>${seasonTicker(st)}</details>`;
}
function seasonTicker(st) {
  const items = [...st.news].reverse().slice(0, 150);
  const col = { transfer: "var(--t)", title: "var(--good)", major: "var(--t)", upset: "var(--live)", decline: "var(--mute)", rank: "var(--ct)", info: "var(--mute)", mercado: "var(--t)", marca: "var(--good)", bastidores: "var(--live)", jovens: "var(--ct)", imprevisto: "var(--live)", rumor: "var(--t)" };
  return `<div style="margin-top:10px"><div class="feed" style="max-height:none">${items.map(n => `<div><span class="small" style="color:${col[n.kind] || "var(--mute)"};min-width:110px">${n.y} · ${n.s}º sem · sem. ${n.w}</span><span>${esc(n.text)}</span></div>`).join("")}</div></div>`;
}
function seasonHistory(st) {
  if (!st.history.length) return '<div class="panel"><p class="mute" style="margin:0">O resumo de cada semestre aparece aqui quando ele termina.</p></div>';
  return [...st.history].reverse().map(h => `<div class="panel" style="margin-bottom:14px"><div class="row sp"><h2>${h.y} · ${h.s}º semestre</h2>${h.major ? `<span>Major: ${tbadge(h.major)} <b>${tname(h.major)}</b></span>` : ""}</div>
    <div class="grid2" style="margin-top:10px"><div class="scroll"><h3 style="margin-bottom:6px">Campeões</h3><table><tbody>${h.champions.map(c => `<tr><td>${tierChip(c.tier)}</td><td class="small">${esc(c.name)}</td><td>${tname(c.winner)}</td><td class="small mute">${c.mvp ? "MVP " + esc(c.mvp) : ""}</td></tr>`).join("")}</tbody></table></div>
    <div class="scroll"><h3 style="margin-bottom:6px">Ranking final e destaques</h3><table><tbody>${h.ranking.slice(0, 10).map((r, i) => `<tr><td class="n">${i + 1}</td><td>${tname(r.id)}</td><td class="n">${r.vrs ?? r.elo}</td><td class="small">${h.top[i] ? `${esc(h.top[i].nick)} <span class="mute">${f2(+h.top[i].rating)}</span>` : ""}</td></tr>`).join("")}</tbody></table><p class="note">Última coluna: top 10 jogadores por rating no ano até o fim do semestre (mínimo 20 mapas).</p></div></div>${h.top20 && h.top20.length ? `<p style="margin:10px 0 0"><b>Top 20 do ano:</b> ${h.top20.slice(0, 10).map(x => `${x.rank}. ${plink(x.pid)}`).join(" · ")}…</p>` : ""}</div>`).join("");
}

// ---------- Página de torneio ----------

// ---------- Página da equipe ----------
// Como sai o VRS da equipe: base pelos quatro fatores da Valve (0 a 1 cada) e o ajuste dos confrontos.
function vrsFactors(st, id) {
  const d = st.vrs && st.vrs.det[id]; if (!d) return "";
  const f = (v, t) => `<tr><td>${t}</td><td class="n">${v.toFixed(3).replace(".", ",")}</td></tr>`;
  return `<h3 style="margin:14px 0 6px">Como sai o VRS</h3><table class="table compact vrs-f"><tbody>
    ${f(d.bo, 'Prêmios ganhos <span class="mute small">bounty offered</span>')}${f(d.bc, 'Prêmios dos adversários vencidos <span class="mute small">bounty collected</span>')}${f(d.on, "Rede dos adversários vencidos")}${f(d.lan, "Vitórias em LAN")}
    <tr><td>Base (média levada para 400 a 2.000)</td><td class="n">${d.seed}</td></tr><tr><td>Confrontos (${d.n} séries nos últimos 6 meses)</td><td class="n">${d.h2h >= 0 ? "+" : "−"}${Math.abs(d.h2h)}</td></tr>
    ${d.pr != null ? `<tr><td>Peso dos pontos reais de antes da temporada (${d.pr})</td><td class="n">${Math.round((1 - d.f) * 100)}%</td></tr>` : ""}</tbody></table>
    ${d.ok ? "" : '<p class="note">Menos de 5 séries ou nenhuma vitória nos últimos 6 meses: a Valve deixaria o elenco fora da lista.</p>'}`;
}
function eloChart(h) {
  if (!h || h.length < 2) return '<p class="mute small" style="margin:0">O gráfico aparece depois da primeira semana.</p>';
  const W = 560, H = 140, P = 26, lo = Math.min(...h) - 10, hi = Math.max(...h) + 10;
  const x = i => P + i / (h.length - 1) * (W - P - 8), y = v => H - 18 - (v - lo) / (hi - lo) * (H - 30);
  const ticks = [lo + 10, Math.round((lo + hi) / 2), hi - 10];
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto" role="img" aria-label="VRS por semana">
    ${ticks.map(t => `<line x1="${P}" x2="${W - 8}" y1="${y(t)}" y2="${y(t)}" stroke="var(--line)"/><text x="${P - 4}" y="${y(t) + 4}" text-anchor="end" font-size="10" fill="var(--mute)">${Math.round(t)}</text>`).join("")}
    <polyline fill="none" stroke="var(--ct)" stroke-width="2" points="${h.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"/>
    <circle cx="${x(h.length - 1)}" cy="${y(h[h.length - 1])}" r="4" fill="var(--ct)"/>
    <text x="${P}" y="${H - 2}" font-size="10" fill="var(--mute)">início do semestre</text><text x="${W - 8}" y="${H - 2}" font-size="10" fill="var(--mute)" text-anchor="end">semana ${h.length - 1}</text></svg>`;
}
function renderEquipeTemp() {
  const el = $("#v-temporada"), st = SS.st, id = SS.team, t = ST(id);
  if (!t) { SS.team = null; return renderTemporada(); }
  const gl = S.rankBoard(st, SD()).indexOf(id) + 1, reg = S.regionOf(t), rl = S.rankBoard(st, SD(), reg).indexOf(id) + 1;
  const h = vrsHist(st, id), d0 = h.length ? vrsPts(st, id) - h[0] : 0;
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
    <div class="kpis">${kpi(vrsPts(st, id), `VRS (${d0 >= 0 ? "+" : ""}${d0} no semestre)`)}${kpi(gl + "º", "ranking global")}${kpi(rl + "º", "ranking " + esc(reg))}${(() => { const rk = (st.hl && st.hl.rk) || [], i = rk.findIndex(r => r.id === id); return i < 0 ? kpi("—", "ranking CSTV") : kpi(`${i + 1}º`, `ranking CSTV (${rk[i].p} pts)`); })()}${kpi(`${sw}-${sd ? sd + "-" : ""}${sl}`, `séries (V-${sd ? "E-" : ""}D)`)}${kpi(`${mw}-${ml}`, "mapas")}${kpi(fmt$(st.earnings[id] || 0), "prêmios no ano")}${kpi("●".repeat(Math.round(st.fatigue[id] || 0)) || "0", "desgaste")}${kpi(Math.round(CSChem.chem(SD(), t)), "entrosamento")}</div></div>
  ${chemPanel(st, id)}
  <div class="livegrid">
    <div class="panel"><h3 style="margin-bottom:8px">VRS no semestre</h3>${eloChart(h)}${vrsFactors(st, id)}
      ${titles.length ? `<h3 style="margin:14px 0 6px">Títulos</h3><ul style="margin:0;padding-left:18px">${titles.map(x => `<li>${esc(x.name)} <span class="mute small">${x.y} · ${x.s}º sem.</span></li>`).join("")}</ul>` : ""}</div>
    <div class="panel scroll"><h3 style="margin-bottom:8px">Elenco e números no ano</h3><table class="sticky1"><thead><tr><th>Jogador</th><th>Função</th><th class="n">OVR</th><th class="n">Mapas</th><th class="n">K–D</th><th class="n">ADR</th><th class="n">KAST</th><th class="n">Rating</th></tr></thead><tbody>${roster}</tbody></table></div></div>
  ${teamMapsPanel(st, id)}
  ${teamMoney(st, id)}
  ${teamHistory(st, id)}
  ${searchPanel(st, id)}
  <div class="panel scroll" style="margin-top:12px"><h3 style="margin-bottom:8px">Campanha no semestre</h3><table><thead><tr><th class="n">Sem.</th><th></th><th>Torneio</th><th>Situação</th></tr></thead><tbody>${camp.map(campRow).join("") || '<tr><td colspan="4" class="mute">Sem torneios ainda.</td></tr>'}</tbody></table></div>
  <div class="panel scroll" style="margin-top:12px"><h3 style="margin-bottom:8px">Últimas séries</h3><table><thead><tr><th class="n">Sem.</th><th></th><th class="n">Placar</th><th>Adversário</th><th>Torneio</th><th>Mapas</th></tr></thead><tbody>${recent || '<tr><td colspan="6" class="mute">Nenhuma série no semestre.</td></tr>'}</tbody></table></div>`;
  const tf = el.querySelector("#tm-feed"); if (tf) tf.onclick = () => { SS.team = null; SS.teamBack = null; SS.tab = "mercado"; SS.mq = id; SS.mf = "all"; renderTemporada(); };
  el.querySelector("#tm-back").onclick = () => { if (history.length > 1) history.back(); else navigate("/equipes"); };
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
// Entrosamento: idioma da equipe, comunicação, tempo junto e crise.
function chemPanel(st, id) {
  const W = SD(), t = ST(id), C = CSChem;
  if (!t || !t.players.length) return "";
  const l = C.teamLang(W, t), cm = C.comm(W, t), f = C.fam(W, t), ch = C.chem(W, t), cap = C.capOf(cm);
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
    <div class="scroll" style="margin-top:8px"><table class="tw sr"><thead><tr><th class="n">#</th><th>Jogador</th><th>Equipe</th><th class="n">OVR</th><th class="n x">Transferência</th><th>Situação</th></tr></thead><tbody>${s.list.map((x, i) => { const p = SP(x.pid); const k = SEARCH_ST[x.st]; return `<tr${x.sel ? "" : ' style="opacity:.75"'}><td class="n">${i + 1}${x.sel ? "" : '<span class="mute small">*</span>'}</td><td>${p ? plink(p.id) : esc(x.pid)}${x.pot ? ' <span class="role">potencial</span>' : ""}${x.irr ? ' <span class="role" title="Ainda não jogou um semestre inteiro pelo clube: só sai com proposta irrecusável">irrecusável</span>' : ""}</td><td class="small">${p && p.team && ST(p.team) ? esc(ST(p.team).tag) : '<span class="mute">livre</span>'}</td><td class="n">${p ? E.ovr(p) : ""}</td><td class="n small x">${x.fee ? fmt$(x.fee) : "—"}</td><td class="small">${k ? `<span class="${k[1]}">${k[0]}</span>${x.note && x.st !== "ok" ? ` <span class="mute x">(${esc(x.note)})</span>` : ""}` : '<span class="mute">não tentado</span>'}</td></tr>`; }).join("")}</tbody></table></div>
    <p class="note">A equipe filtra o mercado inteiro pelo que precisa (função, perfil de contratação e dinheiro), monta uma lista e testa primeiro a seleção (3 a 6 nomes, conforme a análise de desempenho e o caixa). Se nada der certo, tenta o resto da lista (*). Com a vaga aberta, a última opção é subir alguém do banco ou trazer alguém de fora da lista. O clube atual mostra onde o jogador está agora.</p></div>`;
}
// Enciclopédia: a organização semestre a semestre (posição no ranking, elenco e títulos).
function teamHistory(st, id) {
  const W = SD(), rows = [];
  for (const h of [...(st.history || [])].reverse()) {
    const ro = h.ro && h.ro[id], tit = (h.champions || []).filter(c => c.winner === id);
    if (!ro && !tit.length) continue;
    const nick = pid => W.players[pid] ? plink(pid) : esc(pid);
    rows.push(`<tr><td class="small" style="white-space:nowrap">${h.y} · ${h.s}º</td><td class="n">${ro ? `${ro[0]}º` : "—"}</td><td class="small">${ro ? ro.slice(1).map(nick).join(", ") : '<span class="mute">fora do top 40</span>'}</td><td class="small">${tit.map(c => `${h.major === id && c.tier === "major" ? "<b>" : ""}${esc(c.name)}${h.major === id && c.tier === "major" ? "</b>" : ""}`).join(", ") || '<span class="mute">—</span>'}</td></tr>`);
  }
  if (!rows.length) return "";
  return `<div class="panel" style="margin-top:12px"><h3>História da organização</h3>
    <div class="scroll"><table class="tw"><thead><tr><th>Semestre</th><th class="n">Ranking</th><th>Elenco</th><th>Títulos</th></tr></thead><tbody>${rows.join("")}</tbody></table></div></div>`;
}
function teamMoney(st, id) {
  if (!st.mkt) return "";
  const W = SD(), t = W.teams[id], pct = mPct(st), pc = pct[id] ?? 0.3;
  const all = [...t.players.map(x => [x, "Titular"]), ...(t.bench || []).map(x => [x, "Banco"])];
  const rows = all.map(([pid, sit]) => { const p = W.players[pid]; if (!p) return ""; return `<tr><td>${ccChip(p.country)} ${plink(pid)}</td><td class="small ${sit === "Banco" ? "mute" : ""}">${sit}</td><td class="n">${p.ct ? fmt$(p.ct.sal) : "—"}</td><td class="n small">${p.ct ? semName(p.ct.end) + (p.ct.talk ? ' <span class="bad">sai</span>' : p.ct.end === MK.si(st) ? ' <span class="mute">último</span>' : "") : "—"}</td><td class="n small mute">${p.ct ? fmt$(MK.clause(st, p)) : "—"}</td><td class="n">${fmt$(MK.value(st, W, p, pct))}</td></tr>`; }).join("");
  const led = [...(t.ledger || [])].reverse().slice(0, 12);
  const tf = st.mkt.feed.filter(x => (x.teams || []).includes(id) && !["recusa", "sonda"].includes(x.k)).slice(-10).reverse();
  const kpi = (v, l) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const pay = MK.payroll(W, t), spon = t.spon ?? MK.sponsorOf(pc), net = spon - MK.opsOf(pc) - pay;
  return `<div class="panel" style="margin-top:12px"><div class="row sp"><h3>Contratos e finanças</h3><button class="btn sm" id="tm-feed">Ver no feed do mercado</button></div>
    <div class="kpis">${kpi(fmt$(t.budget), "caixa")}${kpi(fmt$(pay), "folha por semestre")}${kpi(fmt$(spon), "patrocínio por semestre")}${kpi(fmt$(MK.spendable(st, W, t)), "orçamento de transferências")}${kpi(`<span class="${net >= 0 ? "good" : "bad"}">${net >= 0 ? "+" : ""}${fmt$(net)}</span>`, "saldo fixo por semestre")}${kpi(`${(t.bench || []).length}/${MK.BENCH_MAX}`, "banco")}${kpi((() => { const y = MK.youthOf(t); return y >= 0.7 ? "Forma jogadores" : y >= 0.45 ? "Equilibrado" : "Resultado já"; })(), "perfil no mercado")}${kpi(`<span style="font-size:16px">${esc(MK.recruitLabel(W, t))}</span>`, "de onde contrata")}${kpi((() => { const sc = MK.scoutOf(t); return sc >= 0.75 ? "Forte" : sc >= 0.5 ? "Média" : "Fraca"; })(), "análise de desempenho")}${(() => { const live = S.rankList(st, W), paper = [...live].sort((a, b) => E.teamOvr(W.teams[b], W.players) - E.teamOvr(W.teams[a], W.players)); const pr = MK.pressOf(st, id); return kpi(`${paper.indexOf(id) + 1}º <span class="small ${pr >= 1.2 ? "bad" : pr >= 0.6 ? "" : "mute"}">${pr >= 1.2 ? "pressão alta" : pr >= 0.6 ? "pressão" : "tranquila"}</span>`, "nível do elenco no papel"); })()}</div>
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
    <div class="row"><div style="text-align:right"><div class="small">Potencial ${starsHtml(p)}</div>${p.style ? `<div class="small">Estilo ${esc(p.style.toLowerCase())}</div>` : ""}<div class="small"><a href="#/comparar?a=${esc(p.id)}">Comparar com outro jogador</a></div>${p.team ? `<div class="small">Moral ${moraleHtml(p)}</div>` : ""}</div><div class="ovr" style="font-size:40px" title="Habilidade atual">${E.ovr(p)}</div></div></div>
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
  el.querySelector("#pl-back").onclick = () => { if (history.length > 1) history.back(); else navigate("/jogadores"); };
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
  const rev = h.filter(x => x.k === "rev");
  const ev = h.filter(x => x.k === "mvp" || x.k === "evp").slice().reverse();
  return `<div class="panel" style="margin-top:12px"><div class="row sp"><h3>Prêmios</h3><span class="small">${[...rev.map(x => `<b>Revelação de ${x.y}</b>`), ...top.map(x => `<b>${x.r}º</b> no Top 20 de ${x.y}`), ...toy.map(x => `<b>Time do ano ${x.y}</b> (${esc(x.slot)})`)].join(" · ")}</span></div>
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
  const pmTxt = pm ? `<p class="note" style="margin-top:0">Potencial médio dos jovens por região: ${Object.entries(pm.mean).map(([r, v]) => `${esc(r)} <b>${Math.round(v)}</b> <span class="mute">(nível atual dos 40 melhores: ${f1(+pm.lv[r])})</span>`).join(" · ")}. É o mesmo nas três; o momento de cada país sobe ou desce até 4 pontos. Levas de ${Object.values(CSYouth.COHORT).join(", ").replace(/, (\d+)$/, " e $1")} jovens (Europa, Américas e Ásia) a cada semestre, mais um jovem por veterano aposentado, da mesma região.</p>` : "";
  return `<div class="panel scroll"><h3 style="margin-bottom:8px">Nova geração (${cur[0].gen.y} · ${cur[0].gen.s}º sem.)</h3>${pmTxt}<table><thead><tr><th>Jogador</th><th class="n">Idade</th><th class="n">OVR</th><th>Potencial</th><th>Situação</th></tr></thead><tbody>${cur.slice(0, 12).map(p => `<tr><td>${ccChip(p.country)} ${plink(p.id)} <span class="mute small">${esc(p.role)}${p.igl ? " · IGL" : ""}</span></td><td class="n">${ageOf(p)}</td><td class="n ovr">${E.ovr(p)}</td><td>${starsHtml(p)}</td><td class="small">${p.team ? `${tbadge(p.team)}${p.bench ? " banco" : ""}` : '<span class="mute">livre</span>'}</td></tr>`).join("")}</tbody></table>
    <p class="note">${gen.length} jovens gerados desde o início; ${older} já são titulares.</p></div>`;
}
