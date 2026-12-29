// Estudo do acesso e descenso na franquia (st.fr.promo). Só mede: roda o cenário franquia com e sem o playoff e imprime
// as tabelas do relatório docs/superpowers/specs/2026-12-28-acesso-descenso-estudo.md.
// Relatório de um JSON já gravado: node tools/medir-acesso.js --relatorio arquivo.json
// Uso: node tools/medir-acesso.js [--seeds 3,7,11,19] [--sems 20] [--cfg off,md3,md5,md5v,anual,anualv] [--json arquivo]
// Configurações: off (sem playoff), md3, md5, md5v (MD5 com a franquia começando 1-0), anual (MD3, só no semestre 2),
// anualv (MD5 1-0, só no semestre 2), md3b (MD3 com bônus de acesso de 0,3 teto e paraquedas de 0,3 teto).
// Os rebaixados são seguidos por até 7 semestres (folha/teto do pool, contratos, saídas, renovações e contratações).
// Cada seed e configuração roda num processo filho, tantos em paralelo quantos núcleos. Não entra no npm test.
const CFG = { off: null, md3: { bo: 3 }, md5: { bo: 5 }, md5v: { bo: 5, adv: true }, anual: { bo: 3, anual: true }, anualv: { bo: 5, adv: true, anual: true }, md3b: { bo: 3, bonus: 0.3, para: 0.3 } };

if (process.argv[2] === "--filho") {
  const { S, MK } = require("./world.js"), LG = require("../js/core/league.js"), E = require("../js/core/engine.js");
  const seed = +process.argv[3], sems = +process.argv[4], file = process.argv[5], cfg = CFG[process.argv[6]];
  const base = require("../tests/fixtures/franquia-db.json");
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", layout: "classico", promo: cfg || false }), db = st.db;
  const SW = require("../js/core/rules.js").SEM_WEEKS;
  const out = { seed, cfg: process.argv[6], end: [], turn: [], vpc: [], finals: [], major: [], top60: [] };
  const alive = id => { const t = db.teams[id]; return t && t.active !== false && !t.disbanded; };
  // Rebaixados seguidos: id -> { i0, pool, ros, pl (contrato de cada jogador do elenco na queda), ev (eventos), load, cap }.
  out.watch = [];
  const W = new Map(), H = 7, roster = t => [...t.players, ...(t.bench || [])];
  const lastK = p => { const h = p.hist || []; return h.length ? h[h.length - 1].k : null; };
  const track = () => {
    const Sx = MK.si(st);
    for (const [id, w] of W) {
      const t = db.teams[id];
      if (!alive(id) || t.slot || Sx - w.S0 > H) { w.stop = !alive(id) ? "fim" : t.slot ? "vaga" : "prazo"; W.delete(id); continue; }
      const now = roster(t), cap = LG.capOf(st, t.lg, t), max = LG.maxSal(st, t);
      for (const pid of now) if (!w.ros.includes(pid)) { const p = db.players[pid]; w.ev.push({ k: "entra", s: Sx - w.S0, wk: st.week, over: w.load > w.cap, sal: (p.ct && p.ct.sal) || 0, how: lastK(p) }); }
      for (const pid of w.ros) if (!now.includes(pid) && w.pl[pid]) { const p = db.players[pid], c = w.pl[pid]; w.ev.push({ k: "sai", s: Sx - w.S0, pid, big: c.big, fim: Sx > c.end, how: p ? lastK(p) : "ret" }); delete w.pl[pid]; }
      for (const pid of now) { const c = w.pl[pid], p = db.players[pid]; if (c && p.ct && (p.ct.end !== c.end)) { w.ev.push({ k: "renova", s: Sx - w.S0, pid, big: c.big, old: c.sal, sal: p.ct.sal }); c.end = p.ct.end; c.sal = p.ct.sal; } }
      w.ros = now; w.load = LG.capLoad(st, db, t); w.cap = cap;
    }
  };
  let i = 0, snapped = -1;
  while (i < sems) {
    S.advanceWeek(st, db);
    track();
    // Fim do semestre (semana 26 jogada, st.week = 27, antes da virada): caixa, folha/teto, vaga e eventos do semestre.
    if (st.week === SW + 1 && snapped !== i) {
      snapped = i;
      const T = {};
      for (const id of st.teams) {
        const t = db.teams[id]; if (!alive(id) || !t.lg || !st.fr.lg[t.lg]) continue;
        T[id] = { slot: !!t.slot, lg: t.lg, cash: Math.round(t.budget || 0), pay: MK.payroll(db, t), load: LG.capLoad(st, db, t), cap: LG.capOf(st, t.lg, t), lcap: LG.capOf(st, t.lg) };
      }
      out.end.push(T);
      const V = {};
      for (const e of st.events) if (e.tier === "asc" && e.status === "done") {
        const tab = S.ligaTable(e, "total"), w = {};
        for (const c of e.series) for (const [id, k] of [[c.a, 0], [c.b, 1]]) { const x = w[id] = w[id] || [0, 0]; x[1]++; if (c.w[k] > c.w[1 - k]) x[0]++; }
        V[e.pool] = { tab, w };
      }
      out.vpc.push(V);
      out.finals.push(Object.fromEntries(st.events.filter(e => e.kind === "playoffs" && e.tier === "liga" && e.status === "done" && e.order).map(e => [e.lg, e.order[0]])));
      const mj = st.events.find(e => e.tier === "major"); out.major.push(mj && mj.winner || null);
      const top = Object.values(db.players).filter(p => !p.ret && p.team).sort((a, b) => E.ovr(b) - E.ovr(a)).slice(0, 60);
      out.top60.push(top.filter(p => db.teams[p.team] && db.teams[p.team].slot).length);
    }
    // Virada feita (semana 0): crise nova, vendas, playoff e vagas de cada liga.
    if (st.week === 0 && snapped === i) {
      const key = st.sem === 1 ? `${st.year - 1}-2` : `${st.year}-1`, Sx = MK.si(st) - 1;
      const crisis = st.teams.filter(id => { const c = db.teams[id] && db.teams[id].crisis; return c && typeof c === "object" && c.si === Sx; });
      out.turn.push({ key, sale: st.fr.sale[key] || [], promo: st.fr.promo ? Object.values(st.fr.promo.res[key] || {}) : [], crisis,
        slots: Object.fromEntries(Object.entries(st.fr.lg).map(([lg, L]) => [lg, [...L.slots]])) });
      // Rebaixados desta virada entram na lista; os seguidos ganham o retrato do começo do semestre (folha e teto).
      const Sn = MK.si(st);
      for (const w of out.watch) if (W.get(w.id) === w) { const t = db.teams[w.id]; w.start.push([Sn - w.S0, LG.capLoad(st, db, t), LG.capOf(st, t.lg, t)]); }
      for (const x of out.turn[out.turn.length - 1].promo) {
        if (x.susp || x.win !== x.up || !alive(x.down)) continue;
        const t = db.teams[x.down], cap = LG.capOf(st, t.lg, t), max = LG.maxSal(st, t), pl = {};
        for (const pid of roster(t)) { const p = db.players[pid]; if (p && p.ct) pl[pid] = { sal: p.ct.sal, end: p.ct.end, left: p.ct.end - Sn + 1, big: p.ct.sal > max }; }
        const w = { id: x.down, lg: x.lg, i0: i, S0: Sn, ros: roster(t), pl, pl0: JSON.parse(JSON.stringify(pl)), ev: [], load: LG.capLoad(st, db, t), cap, max, start: [[0, LG.capLoad(st, db, t), cap]] };
        out.watch.push(w); W.set(x.down, w);
      }
      i++;
    }
  }
  for (const w of out.watch) { delete w.ros; delete w.pl; w.stop = w.stop || "fim da corrida"; }
  require("fs").writeFileSync(file, JSON.stringify(out));
  process.exit(0);
}

// ---------- Pai ----------
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const SEEDS = arg("--seeds", "3,7,11,19").split(",").map(Number), SEMS = +arg("--sems", 20), CFGS = arg("--cfg", "off,md3,md5,md3b").split(",");
const run = (seed, cfg) => new Promise(res => {
  const fs = require("fs"), f = require("path").join(require("os").tmpdir(), `medir-acesso-${process.pid}-${cfg}-${seed}.json`);
  const c = require("child_process").spawn(process.execPath, [__filename, "--filho", String(seed), String(SEMS), f, cfg], { stdio: ["ignore", "ignore", "inherit"] });
  c.on("close", code => { try { res(JSON.parse(fs.readFileSync(f, "utf8"))); fs.unlinkSync(f); } catch (e) { console.error(`${cfg} seed ${seed} falhou (código ${code})`); res(null); } });
});
async function runAll(jobs) {
  const out = new Array(jobs.length), N = Math.max(1, require("os").cpus().length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(N, jobs.length) }, async () => { while (i < jobs.length) { const k = i++; out[k] = await run(...jobs[k]); } }));
  return out;
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const med = a => { const v = [...a].sort((x, y) => x - y), n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : NaN; };
const k$ = v => isNaN(v) ? "-" : Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(2).replace(".", ",") + " mi" : Math.round(v / 1000) + " mil";
const f2 = v => isNaN(v) ? "-" : v.toFixed(2).replace(".", ",");
const f1 = v => isNaN(v) ? "-" : v.toFixed(1).replace(".", ",");
const pc = v => isNaN(v) ? "-" : Math.round(v * 100) + "%";
const gini = a => { const v = [...a].sort((x, y) => x - y), n = v.length, s = v.reduce((x, y) => x + y, 0); if (!n || !s) return 0; let g = 0; v.forEach((x, i) => { g += (2 * (i + 1) - n - 1) * x; }); return g / (n * s); };

// Métricas de uma corrida.
function measure(r) {
  const N = r.turn.length, M = {};
  // Quem perde a vaga na virada i, por qualquer caminho, e quem ganha.
  const lost = i => new Set(r.turn[i].sale.filter(x => x.from).map(x => x.from).concat(r.turn[i].promo.filter(x => !x.susp && x.win === x.up).map(x => x.down)));
  const sold = i => new Set(r.turn[i].sale.filter(x => x.from && !x.promo && !x.gone).map(x => x.from));
  const relegatedAt = i => new Set(r.turn[i].promo.filter(x => !x.susp && x.win === x.up).map(x => x.down));
  const played = r.turn.flatMap(t => t.promo.filter(x => !x.susp));
  M.playoffs = played.length; M.vpcWins = played.filter(x => x.win === x.up).length; M.susp = r.turn.flatMap(t => t.promo.filter(x => x.susp)).length;
  M.wo = played.filter(x => x.wo).length;
  // Entradas na liga: playoff (promo) e compra ou herança de vaga (venda, vaga que reabre, expansão).
  const entries = [];
  r.turn.forEach((t, i) => {
    for (const x of t.promo) if (!x.susp && x.win === x.up) entries.push({ i, id: x.up, lg: x.lg, how: "promo" });
    for (const x of t.sale) if (!x.promo) entries.push({ i, id: x.to, lg: x.lg, how: x.exp ? "exp" : "compra" });
  });
  M.entries = entries.map(e => {
    const at = k => r.end[e.i + k] && r.end[e.i + k][e.id];   // fim do semestre i+k (a virada i fecha o semestre i)
    const o = { how: e.how, cash: {}, ratio: {}, slotAt: {} };
    for (const k of [1, 2, 4]) { const x = at(k); if (!x) continue; o.cash[k] = x.cash; o.ratio[k] = x.lcap ? x.load / x.lcap : NaN; o.slotAt[k] = x.slot; }
    const win = k => e.i + k < N;
    o.has4 = win(4); o.has2 = win(2);
    let cr = false, sl = false, rel2 = false, rel4 = false, out2 = false, out4 = false;
    for (let k = 1; k <= 4 && e.i + k < N; k++) {
      const j = e.i + k;
      if (r.turn[j].crisis.includes(e.id)) cr = true;
      if (sold(j).has(e.id)) sl = true;
      if (relegatedAt(j).has(e.id)) { if (k <= 2) rel2 = true; rel4 = true; }
      if (lost(j).has(e.id)) { if (k <= 2) out2 = true; out4 = true; }
    }
    return { ...o, cr, sl, rel2, rel4, out2, out4 };
  });
  // Rebaixados: o semestre seguinte no VPC.
  M.rel = [];
  r.turn.forEach((t, i) => {
    for (const x of t.promo) {
      if (x.susp || x.win !== x.up) continue;
      const V = r.vpc[i + 1], pool = LGpoolOf(x.lg);
      const o = { has1: i + 1 < N, has2: i + 2 < N };
      if (V && V[pool]) {
        const P = V[pool], wr = P.w[x.down];
        o.title = P.tab[0] === x.down; o.pos = P.tab.indexOf(x.down) + 1; o.n = P.tab.length;
        o.wr = wr && wr[1] ? wr[0] / wr[1] : NaN;
        const others = Object.entries(P.w).filter(([id]) => id !== x.down).map(([, w]) => w[0] / w[1]);
        o.poolAvg = avg(others); o.poolTop = Math.max(...others);
      }
      const back = k => i + k < N && r.turn[i + k].slots[x.lg].includes(x.down) || (i + k < N && Object.values(r.turn[i + k].slots).some(l => l.includes(x.down)));
      o.back1 = back(1); o.back2 = back(1) || back(2);
      o.backPromo1 = i + 1 < N && r.turn[i + 1].promo.some(y => y.up === x.down && y.win === x.down);
      o.backPromo2 = o.backPromo1 || (i + 2 < N && r.turn[i + 2].promo.some(y => y.up === x.down && y.win === x.down));
      M.rel.push(o);
    }
  });
  // Referência: todas as franquias com vaga no fim de cada semestre (caixa mediano, folha/teto médio, caixa negativo).
  const all = r.end.flatMap(T => Object.values(T).filter(x => x.slot));
  M.ref = { cash: med(all.map(x => x.cash)), ratio: avg(all.map(x => x.load / x.lcap)), neg: all.filter(x => x.cash < 0).length / all.length };
  M.distinctPromo = new Set(entries.filter(e => e.how === "promo").map(e => e.id)).size;
  M.distinctIn = new Set(entries.filter(e => e.how !== "exp").map(e => e.id)).size;
  M.sales = r.turn.reduce((a, t) => a + t.sale.filter(x => x.from && !x.promo && !x.gone).length, 0);
  // Títulos de Finals: Gini entre as equipes que tiveram vaga em algum momento (zeros contam).
  const ever = new Set(r.turn.flatMap(t => Object.values(t.slots).flat())), fin = {};
  for (const F of r.finals) for (const id of Object.values(F)) fin[id] = (fin[id] || 0) + 1;
  M.gini = gini([...ever].map(id => fin[id] || 0));
  const byLg = {};
  for (const F of r.finals) for (const [lg, id] of Object.entries(F)) (byLg[lg] = byLg[lg] || new Set()).add(id);
  M.distFinals = avg(Object.values(byLg).map(s => s.size));
  M.distMajor = new Set(r.major.filter(Boolean)).size;
  M.top60 = avg(r.top60);
  // Concentração dos títulos do VPC: maior número de títulos de uma equipe num pool, média dos pools.
  const vt = {};
  for (const V of r.vpc) for (const [k, P] of Object.entries(V)) { const c = vt[k] = vt[k] || {}; if (P.tab[0]) c[P.tab[0]] = (c[P.tab[0]] || 0) + 1; }
  M.vpcMax = avg(Object.values(vt).map(c => Math.max(...Object.values(c))));
  M.vpcDist = avg(Object.values(vt).map(c => Object.keys(c).length));
  return M;
}
const POOLMAP = { eu: "eu", ru: "ruc", cei: "ruc", nor: "nor", br: "brl", lat: "brl", na: "na", apac: "apac" };
const LGpoolOf = lg => POOLMAP[lg];

// Números de uma corrida (um por métrica), para a média e o intervalo entre seeds.
function scalars(r, m) {
  const o = {}, rate = (L, f) => L.length ? L.filter(f).length / L.length : NaN;
  o.playoffs = m.playoffs; o.vpcWin = m.playoffs ? m.vpcWins / m.playoffs : NaN; o.trocas = m.vpcWins; o.susp = m.susp; o.wo = m.wo;
  o.distinctPromo = m.distinctPromo; o.distinctIn = m.distinctIn;
  const P = m.entries.filter(e => e.how === "promo"), P2 = P.filter(e => e.has2), P4 = P.filter(e => e.has4);
  for (const k of [1, 2, 4]) { o["cash" + k] = med(P.map(e => e.cash[k]).filter(v => v != null)); o["ratio" + k] = avg(P.map(e => e.ratio[k]).filter(v => v != null && !isNaN(v))); }
  o.neg2 = rate(P.filter(e => e.cash[2] != null), e => e.cash[2] < 0); o.crise4 = rate(P4, e => e.cr); o.vende4 = rate(P4, e => e.sl);
  o.rel2 = rate(P2, e => e.rel2); o.rel4 = rate(P4, e => e.rel4); o.out4 = rate(P4, e => e.out4);
  const V = m.rel.filter(x => x.pos);
  o.relTitle = rate(V, x => x.title); o.relPos = avg(V.map(x => x.pos)); o.relWr = avg(V.map(x => x.wr).filter(v => !isNaN(v))); o.restTop = avg(V.map(x => x.poolTop));
  o.back1 = rate(m.rel.filter(x => x.has1), x => x.back1); o.back2 = rate(m.rel.filter(x => x.has2), x => x.back2); o.backPromo2 = rate(m.rel.filter(x => x.has2), x => x.backPromo2);
  o.gini = m.gini; o.distFinals = m.distFinals; o.distMajor = m.distMajor; o.top60 = m.top60; o.vpcMax = m.vpcMax; o.vpcDist = m.vpcDist;
  o.refCash = m.ref.cash; o.refRatio = m.ref.ratio;
  // Finanças do rebaixado: folha/teto do pool no começo do semestre k depois da queda (k = 0 é logo depois).
  const W = r.watch || [], at = (w, k) => (w.start.find(x => x[0] === k) || null);
  for (const k of [0, 1, 2, 4, 6]) { const L = W.map(w => at(w, k)).filter(Boolean); o["fr" + k] = avg(L.map(x => x[1] / x[2])); o["over" + k] = rate(L, x => x[1] > x[2]); }
  return o;
}
const T15 = n => [12.71, 4.30, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.20, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.10, 2.09, 2.09][n - 2] || 1.96;
const ci = a => { const v = a.filter(x => !isNaN(x)), n = v.length, m = avg(v); return n < 2 ? [m, NaN] : [m, T15(n) * Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1)) / Math.sqrt(n)]; };
const FMT = { pct: v => isNaN(v) ? "-" : (v * 100).toFixed(0), num: f1, money: v => isNaN(v) ? "-" : (v / 1e6).toFixed(2).replace(".", ","), r2: f2 };
const cell = (a, f) => { const [m, h] = ci(a); return `${FMT[f](m)} ± ${FMT[f](h)}`; };
// Finanças dos rebaixados, somadas sobre as seeds (distribuições).
// Corridas gravadas antes da correção do W.get: o retrato de um rebaixamento antigo seguia depois de o mesmo time cair de
// novo. Corta o que passa do começo do rebaixamento seguinte e do prazo de H semestres.
function clean(r) {
  const by = {};
  for (const w of r.watch || []) (by[w.id] = by[w.id] || []).push(w);
  for (const L of Object.values(by)) { L.sort((a, b) => a.S0 - b.S0); L.forEach((w, j) => { const lim = j + 1 < L.length ? L[j + 1].S0 - w.S0 : Infinity; w.start = w.start.filter(x => x[0] < lim && x[0] <= 7); }); }
  return r;
}
function finance(runs) {
  const W = runs.flatMap(r => r.watch || []), q = (a, p) => { const v = [...a].sort((x, y) => x - y); return v.length ? v[Math.min(v.length - 1, Math.floor(p * v.length))] : NaN; };
  const out = { n: W.length };
  // Semestres até a folha caber no teto do pool (só quem foi seguido até caber; os outros contam como censurados).
  const fit = [], cens = [];
  for (const w of W) { const x = w.start.find(s => s[1] <= s[2]); if (x) fit.push(x[0]); else cens.push(w.start.length ? w.start[w.start.length - 1][0] : 0); }
  // Só quem caiu acima do teto: semestres até caber e por que a contagem parou (vaga de volta, prazo, fim da corrida).
  const ovW = W.filter(w => w.start[0] && w.start[0][1] > w.start[0][2]), ovFit = [], ovCens = [];
  for (const w of ovW) { const x = w.start.find(s => s[1] <= s[2]); if (x) ovFit.push(x[0]); else ovCens.push(w.stop); }
  out.fitOver = { n: ovW.length, fit: ovFit.length, med: med(ovFit), p90: q(ovFit, 0.9), max: Math.max(...ovFit), dist: tally(ovFit), cens: tally(ovCens) };
  out.fit = { n: fit.length, cens: cens.length, med: med(fit), p90: q(fit, 0.9), max: Math.max(...fit), zero: fit.filter(x => x === 0).length / W.length, censMax: Math.max(0, ...cens) };
  const st = k => { const L = W.map(w => w.start.find(s => s[0] === k)).filter(Boolean); return { n: L.length, over: L.filter(s => s[1] > s[2]).length / Math.max(1, L.length), ratio: med(L.map(s => s[1] / s[2])), p90: q(L.map(s => s[1] / s[2]), 0.9) }; };
  out.byK = Object.fromEntries([0, 1, 2, 4, 6].map(k => [k, st(k)]));
  // Contratos na queda: semestres restantes (todos e os acima do máximo do VPC).
  const pl = W.flatMap(w => Object.values(w.pl0)), big = pl.filter(c => c.big), bin = L => { const b = { 1: 0, 2: 0, 3: 0, 4: 0, "5+": 0 }; for (const c of L) b[c.left >= 5 ? "5+" : Math.max(1, c.left)]++; return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v / Math.max(1, L.length)])); };
  out.ct = { n: pl.length, all: bin(pl), nBig: big.length, big: bin(big), bigPerTeam: big.length / Math.max(1, W.length), medLeft: med(pl.map(c => c.left)) };
  // Destino dos acima do máximo: sai no fim do contrato, sai antes (venda ou dispensa), renova (com corte ou não), segue.
  const ev = W.flatMap(w => w.ev), bs = ev.filter(e => e.big && e.k === "sai"), br = ev.filter(e => e.big && e.k === "renova");
  out.big = { sai: bs.length, saiFim: bs.filter(e => e.fim).length, saiAntes: bs.filter(e => !e.fim).length, como: tally(bs.map(e => e.how)), renova: br.length, corte: br.filter(e => e.sal < e.old).length, corteMed: med(br.filter(e => e.sal < e.old).map(e => e.sal / e.old)) };
  out.big.segue = big.length - bs.length - new Set(br.map(e => e.pid)).size;
  // Contratações: acima do teto (over) e abaixo, pelo tipo.
  const ent = ev.filter(e => e.k === "entra"), ov = ent.filter(e => e.over);
  out.sign = { n: ent.length, over: ov.length, overLocal: ov.filter(e => e.sal <= 500).length, overHow: tally(ov.map(e => e.how)), overSalMed: med(ov.map(e => e.sal)), underSalMed: med(ent.filter(e => !e.over).map(e => e.sal)) };
  // Vitórias no VPC acima do teto e abaixo dele (estado no começo do semestre).
  const wr = { over: [0, 0], under: [0, 0] }, byTeam = [];
  for (const r of runs) for (const w of r.watch || []) {
    const pool = LGpoolOf(w.lg), seen = { over: [0, 0], under: [0, 0] };
    for (const [k, load, cap] of w.start) {
      const V = r.vpc[w.i0 + k + 1], x = V && V[pool] && V[pool].w[w.id]; if (!x) continue;
      const b = load > cap ? "over" : "under"; wr[b][0] += x[0]; wr[b][1] += x[1]; seen[b][0] += x[0]; seen[b][1] += x[1];
    }
    if (seen.over[1] && seen.under[1]) byTeam.push(seen.over[0] / seen.over[1] - seen.under[0] / seen.under[1]);
  }
  out.wr = { over: wr.over[0] / wr.over[1], nOver: wr.over[1], under: wr.under[0] / wr.under[1], nUnder: wr.under[1], pares: byTeam.length, dif: avg(byTeam) };
  return out;
}
const tally = a => { const o = {}; for (const x of a) o[x] = (o[x] || 0) + 1; return Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(", "); };

if (process.argv[2] !== "--relatorio") (async () => {
  const t0 = Date.now(), jobs = CFGS.flatMap(c => SEEDS.map(s => [s, c]));
  const R = await runAll(jobs), J = arg("--json", null);
  if (J) require("fs").writeFileSync(J, JSON.stringify(R));
  report(R, t0);
})();
function report(R, t0) {
  const P = s => console.log(s), CFGS = [...new Set(R.filter(Boolean).map(r => r.cfg))], SEEDS = [...new Set(R.filter(Boolean).map(r => r.seed))];
  P(`Seeds ${SEEDS.join(", ")}; ${SEMS} semestres; ${Math.round((Date.now() - (t0 || Date.now())) / 1000)} s. Valores: média entre seeds ± meia largura do IC 95% (t de Student).`);
  const by = {}, runs = {};
  for (const r of R) if (r) clean(r);
  for (const r of R) if (r) { (by[r.cfg] = by[r.cfg] || []).push(scalars(r, measure(r))); (runs[r.cfg] = runs[r.cfg] || []).push(r); }
  const table = (title, cols) => {
    P(`\n${title}\n| Config | ${cols.map(c => c[1]).join(" | ")} |\n|---|${cols.map(() => "---").join("|")}|`);
    for (const c of CFGS) if (by[c]) P(`| ${c} | ${cols.map(([k, , f]) => cell(by[c].map(o => o[k]), f)).join(" | ")} |`);
  };
  table("Playoffs (por corrida de 10 anos)", [["playoffs", "Playoffs", "num"], ["vpcWin", "VPC vence (%)", "pct"], ["susp", "Suspensos", "num"], ["wo", "W.O.", "num"], ["distinctPromo", "Promovidos distintos", "num"], ["distinctIn", "Entradas distintas", "num"]]);
  table("(a) Promovidos", [["cash1", "Caixa +1 (mi)", "money"], ["cash4", "Caixa +4 (mi)", "money"], ["ratio1", "Folha/teto +1", "r2"], ["ratio4", "Folha/teto +4", "r2"], ["neg2", "Caixa<0 +2 (%)", "pct"], ["crise4", "Crise em 4 (%)", "pct"], ["vende4", "Vende em 4 (%)", "pct"], ["rel2", "Rebaixado em 2 (%)", "pct"], ["rel4", "Rebaixado em 4 (%)", "pct"]]);
  table("Referência (toda franquia com vaga)", [["refCash", "Caixa mediano (mi)", "money"], ["refRatio", "Folha/teto", "r2"]]);
  table("(b) Rebaixados no semestre seguinte", [["relTitle", "Título do pool (%)", "pct"], ["relPos", "Posição média", "num"], ["relWr", "Vitórias (%)", "pct"], ["restTop", "Melhor do resto (%)", "pct"], ["back1", "Volta em 1 (%)", "pct"], ["back2", "Volta em 2 (%)", "pct"], ["backPromo2", "Volta pelo playoff em 2 (%)", "pct"]]);
  table("Efeitos na liga", [["gini", "Gini Finals", "r2"], ["distFinals", "Campeões distintos Finals/liga", "num"], ["distMajor", "Campeões distintos Major", "num"], ["top60", "Top 60 com vaga", "num"], ["vpcMax", "Máx. títulos de um time/pool", "num"], ["vpcDist", "Campeões distintos/pool", "num"]]);
  table("Rebaixado: folha/teto do pool no começo do semestre k depois da queda (média) e % acima do teto", [["fr0", "k=0", "r2"], ["fr1", "k=1", "r2"], ["fr2", "k=2", "r2"], ["fr4", "k=4", "r2"], ["fr6", "k=6", "r2"], ["over0", "% acima k=0", "pct"], ["over1", "k=1", "pct"], ["over2", "k=2", "pct"], ["over4", "k=4", "pct"], ["over6", "k=6", "pct"]]);
  for (const c of CFGS) if (runs[c] && c !== "off") P(`\nFinanças dos rebaixados, ${c} (todas as seeds juntas):\n${JSON.stringify(finance(runs[c]), null, 1)}`);
}
if (process.argv[2] === "--relatorio") { const R = require(require("path").resolve(process.argv[3])); report(R); }
