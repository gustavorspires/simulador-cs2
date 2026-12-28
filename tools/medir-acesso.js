// Estudo do acesso e descenso na franquia (st.fr.promo). Só mede: roda o cenário franquia com e sem o playoff e imprime
// as tabelas do relatório docs/superpowers/specs/2026-12-28-acesso-descenso-estudo.md.
// Uso: node tools/medir-acesso.js [--seeds 3,7,11,19] [--sems 20] [--cfg off,md3,md5,md3b] [--json arquivo]
// Configurações: off (sem playoff), md3, md5, md3b (MD3 com bônus de acesso de 0,3 teto e paraquedas de 0,3 teto).
// Cada seed e configuração roda num processo filho, tantos em paralelo quantos núcleos. Não entra no npm test.
const CFG = { off: null, md3: { bo: 3 }, md5: { bo: 5 }, md3b: { bo: 3, bonus: 0.3, para: 0.3 } };

if (process.argv[2] === "--filho") {
  const { S, MK } = require("./world.js"), LG = require("../js/core/league.js"), E = require("../js/core/engine.js");
  const seed = +process.argv[3], sems = +process.argv[4], file = process.argv[5], cfg = CFG[process.argv[6]];
  const base = require("../tests/fixtures/franquia-db.json");
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", ...(cfg ? { promo: cfg } : {}) }), db = st.db;
  const SW = require("../js/core/rules.js").SEM_WEEKS;
  const out = { seed, cfg: process.argv[6], end: [], turn: [], vpc: [], finals: [], major: [], top60: [] };
  const alive = id => { const t = db.teams[id]; return t && t.active !== false && !t.disbanded; };
  let i = 0, snapped = -1;
  while (i < sems) {
    S.advanceWeek(st, db);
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
      i++;
    }
  }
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

(async () => {
  const t0 = Date.now(), jobs = CFGS.flatMap(c => SEEDS.map(s => [s, c]));
  const R = await runAll(jobs), J = arg("--json", null);
  if (J) require("fs").writeFileSync(J, JSON.stringify(R));
  const P = s => console.log(s);
  P(`Seeds ${SEEDS.join(", ")}; ${SEMS} semestres; ${Math.round((Date.now() - t0) / 1000)} s.`);
  const by = {};
  for (const r of R) if (r) (by[r.cfg] = by[r.cfg] || []).push(measure(r));
  const sum = (L, f) => L.reduce((a, m) => a + f(m), 0);
  P(`\n| Config | Playoffs | VPC vence | Suspensos | W.O. | Vendas de vaga | Promovidos distintos | Entradas distintas (sem expansão) |`);
  P(`|---|---|---|---|---|---|---|---|`);
  for (const c of CFGS) { const L = by[c] || []; const n = L.length;
    P(`| ${c} | ${f1(sum(L, m => m.playoffs) / n)} | ${pc(sum(L, m => m.vpcWins) / sum(L, m => m.playoffs))} | ${f1(sum(L, m => m.susp) / n)} | ${f1(sum(L, m => m.wo) / n)} | ${f1(sum(L, m => m.sales) / n)} | ${f1(sum(L, m => m.distinctPromo) / n)} | ${f1(sum(L, m => m.distinctIn) / n)} |`); }
  P(`\nEntradas na liga (promovido ou comprador), depois de +1, +2 e +4 semestres (mediana do caixa; média da folha/teto da liga):`);
  P(`| Config | Via | n | Caixa +1 | Caixa +2 | Caixa +4 | Folha/teto +1 | +2 | +4 | Caixa < 0 em +2 | Crise em 4 | Vende em 4 | Rebaixado em 2 | em 4 | Perde a vaga em 4 |`);
  P(`|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|`);
  for (const c of CFGS) for (const how of ["promo", "compra"]) {
    const E = (by[c] || []).flatMap(m => m.entries.filter(e => e.how === how)); if (!E.length) continue;
    const E4 = E.filter(e => e.has4), E2 = E.filter(e => e.has2);
    const cm = k => k$(med(E.map(e => e.cash[k]).filter(v => v != null))), rm = k => f2(avg(E.map(e => e.ratio[k]).filter(v => v != null && !isNaN(v))));
    const neg2 = E.filter(e => e.cash[2] != null), r = (L, f) => L.length ? pc(L.filter(f).length / L.length) : "-";
    P(`| ${c} | ${how} | ${E.length} | ${cm(1)} | ${cm(2)} | ${cm(4)} | ${rm(1)} | ${rm(2)} | ${rm(4)} | ${r(neg2, e => e.cash[2] < 0)} | ${r(E4, e => e.cr)} | ${r(E4, e => e.sl)} | ${r(E2, e => e.rel2)} | ${r(E4, e => e.rel4)} | ${r(E4, e => e.out4)} |`);
  }
  P(`\nReferência, todas as franquias com vaga no fim de cada semestre:`);
  for (const c of CFGS) { const L = by[c] || []; P(`- ${c}: caixa mediano ${k$(avg(L.map(m => m.ref.cash)))}, folha/teto ${f2(avg(L.map(m => m.ref.ratio)))}, caixa negativo ${pc(avg(L.map(m => m.ref.neg)))}`); }
  P(`\nRebaixados no semestre seguinte (VPC):`);
  P(`| Config | n | Título do pool | Posição média | Vitórias | Média do resto do pool | Melhor do resto | Volta em 1 | Volta em 2 | Volta via playoff em 2 |`);
  P(`|---|---|---|---|---|---|---|---|---|---|`);
  for (const c of CFGS) {
    const L = (by[c] || []).flatMap(m => m.rel); if (!L.length) continue;
    const V = L.filter(x => x.pos), L1 = L.filter(x => x.has1), L2 = L.filter(x => x.has2);
    P(`| ${c} | ${L.length} | ${pc(V.filter(x => x.title).length / V.length)} | ${f1(avg(V.map(x => x.pos)))} de ${f1(avg(V.map(x => x.n)))} | ${pc(avg(V.map(x => x.wr).filter(v => !isNaN(v))))} | ${pc(avg(V.map(x => x.poolAvg)))} | ${pc(avg(V.map(x => x.poolTop)))} | ${pc(L1.filter(x => x.back1).length / L1.length)} | ${pc(L2.filter(x => x.back2).length / L2.length)} | ${pc(L2.filter(x => x.backPromo2).length / L2.length)} |`);
  }
  P(`\nEfeitos na liga (média das seeds):`);
  P(`| Config | Gini dos Finals | Campeões distintos de Finals por liga | Campeões distintos de Major | Top 60 em equipes com vaga | Máx. de títulos de uma equipe por pool | Campeões distintos por pool |`);
  P(`|---|---|---|---|---|---|---|`);
  for (const c of CFGS) { const L = by[c] || [];
    P(`| ${c} | ${f2(avg(L.map(m => m.gini)))} | ${f1(avg(L.map(m => m.distFinals)))} | ${f1(avg(L.map(m => m.distMajor)))} | ${f1(avg(L.map(m => m.top60)))} | ${f1(avg(L.map(m => m.vpcMax)))} | ${f1(avg(L.map(m => m.vpcDist)))} |`); }
  P(`\nPor seed (playoffs / VPC vence / promovidos distintos / Gini):`);
  for (const c of CFGS) P(`${c}: ${(by[c] || []).map((m, i) => `${SEEDS[i]}: ${m.playoffs}/${m.vpcWins}/${m.distinctPromo}/${f2(m.gini)}`).join("; ")}`);
})();
