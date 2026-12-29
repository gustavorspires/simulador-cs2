// Medição do equilíbrio e da mobilidade nos três modos (tasks 20 e 21). Só lê o jogo: não muda regra nenhuma.
// Uso: node tools/medir-equilibrio.js [--cenario atual|zero|franquia|todos] [--out arquivo.md] [--seeds 3,7,11] [--sems 20]
//        [--base] (grava tools/medir-equilibrio.base.json) [--compare [arquivo.json]] (imprime antes/depois)
//        [--t20] (com --cenario franquia: o relatório antigo da task 20, equilíbrio dentro das ligas)
// Cada modo e seed roda num processo filho em paralelo (--filho seed sems arquivo cenario). Não entra no npm test.
require("./world.js");   // informa os países ao mercado (bigOf)
const SNAP_YEARS = [1, 3, 5, 10];
const cats = ["premio", "cota", "patrocinio", "vendaJog", "vendaVaga", "investidor", "compras", "folha", "outras", "residual"];
const fairSal = p => 9000 * Math.exp((require("../js/core/engine.js").ovr(p) - 65) * 0.105);   // base de MK.salaryFor, só pelo nível
const T1 = new Set(["major", "t1", "msi", "liga"]);   // títulos de tier 1: Major e tier 1 (abertos); Major, Premier Cup e ligas (franquia)
const NOMOVE = new Set(["renova", "banco", "promovido", "igl", "volta", "emprestimo"]);

function catOf(x) {
  const t = x.txt || "";
  if (/^(Prêmio|Stickers)/.test(t)) return "premio";
  if (/^Cota da liga/.test(t)) return "cota";
  if (/^Venda da vaga/.test(t)) return "vendaVaga";
  if (/^(Aporte|Investimento|Compra da vaga por)/.test(t)) return "investidor";
  if (x.amt > 0 && /^(Venda de|Venda do elenco|Empréstimo)/.test(t)) return "vendaJog";
  if (/^(Compra de|Compra do elenco|Compra da vaga na|Empréstimo)/.test(t)) return "compras";
  return "outras";
}

if (process.argv[2] === "--filho") {
  const { S, E, MK } = require("./world.js"), LG = require("../js/core/league.js");
  const seed = +process.argv[3], sems = +process.argv[4] || 20, cen = process.argv[6] || "franquia", fran = cen === "franquia";
  const base = fran ? require("../tests/fixtures/franquia-db.json") : require("./world.js").buildWorld();
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: cen, layout: "classico" }), db = st.db, Y0 = st.year;   // franquia: as tabelas são das 8 ligas do clássico
  const SW = require("../js/core/rules.js").SEM_WEEKS;
  const out = { seed, cen, bo: fran ? st.fr.bo : null, sems: [], snaps: {}, flows: {}, sig: [], mov: [], ys: {} };
  // ---- Métricas comuns (task 21) ----
  const ctRef = new Map(), hLen = new Map();
  for (const p of Object.values(db.players)) { ctRef.set(p.id, p.ct || null); hLen.set(p.id, (p.hist || []).length); }
  const pctNow = () => { const l = S.rankList(st, db), n = Math.max(1, l.length - 1), o = {}; l.forEach((id, i) => o[id] = 1 - i / n); return o; };
  const grp = ids => ids.map(id => { const t = db.teams[id]; return { id, ovr: ovrT(id), pay: MK.payroll(db, t), money: t.budget || 0, spon: t.spon || 0 }; });
  const snapYear = y => {
    const W = S.rankList(st, db), Y = out.ys[y] = { top10: W.slice(0, 10), top5: W.slice(0, 5), rank: W.slice(0, 30), world: { a: grp(W.slice(0, 5)), b: grp(W.slice(10, 20)) }, reg: {} };
    if (fran) for (const lg of Object.keys(st.fr.lg)) { const L = W.filter(id => db.teams[id].slot && db.teams[id].lg === lg); if (L.length >= 6) Y.reg[lg] = { a: grp(L.slice(0, 3)), b: grp(L.slice(-3)), sd: sd0(L.map(ovrT)) }; }
    else for (const R of ["Europa", "Américas", "Ásia"]) { const L = S.rankList(st, db, R); if (L.length >= 12) Y.reg[R] = { a: grp(L.slice(0, 5)), b: grp(L.slice(10, 20)), sd: sd0(L.slice(0, 20).map(ovrT)) }; }
    const act = st.teams.map(id => db.teams[id]).filter(t => t && !t.disbanded && t.players.length);
    Y.neg = act.filter(t => (t.budget || 0) < 0).length; Y.nT = act.length; Y.payAll = act.reduce((a, t) => a + MK.payroll(db, t), 0);
  };
  const sd0 = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
  const seen = new WeakSet(), done = new Set(), startRank = {};
  const alive = id => { const t = db.teams[id]; return t && t.active !== false && !t.disbanded; };
  const ovrT = id => E.teamOvr(db.teams[id], db.players);
  for (const t of Object.values(db.teams)) for (const x of t.ledger || []) seen.add(x);
  const flow = (y, id) => { const F = out.flows[y] = out.flows[y] || {}; return F[id] = F[id] || Object.fromEntries(cats.map(c => [c, 0])); };
  snapYear(0);
  let n = 0, sem = st.sem, year = st.year;
  while (n < sems) {
    const pct0 = pctNow(), cash0 = {};
    for (const id of st.teams) if (db.teams[id]) cash0[id] = db.teams[id].budget || 0;
    const top30 = new Set(Object.values(db.players).filter(p => !p.ret && p.team).sort((a, b) => E.ovr(b) - E.ovr(a)).slice(0, 30).map(p => p.id));
    // Antes da semana: caixa, patrocínio e folha de cada equipe (para separar o fluxo semanal do que vai ao ledger).
    const pre = {};
    if (fran) for (const id of st.teams) { const t = db.teams[id]; if (t) pre[id] = { b: t.budget || 0, spon: t.spon || 0, pay: MK.payroll(db, t) }; }
    const yr = st.year - Y0 + 1;
    S.advanceWeek(st, db);
    const yr0 = year - Y0 + 1;   // ano do jogo em que a semana caiu
    for (const p of Object.values(db.players)) {
      const c0 = ctRef.get(p.id), c = p.ct || null;
      if (c && c !== c0 && (!c0 || c0.team !== c.team) && pct0[c.team] != null) out.sig.push([yr0, pct0[c.team], c.sal / fairSal(p)]);
      ctRef.set(p.id, c);
      const h = p.hist || [], h0 = hLen.get(p.id) || 0;
      if (h.length > h0 && top30.has(p.id)) for (const x of h.slice(h0)) if (x.from && x.to && x.from !== x.to && !NOMOVE.has(x.k) && pct0[x.from] != null && pct0[x.to] != null)
        out.mov.push([yr0, pct0[x.from], pct0[x.to], cash0[x.from] ?? 0, cash0[x.to] ?? 0]);
      hLen.set(p.id, h.length);
    }
    if (st.year !== year) { snapYear(st.year - Y0); year = st.year; }
    for (const id of Object.keys(pre)) {
      const t = db.teams[id]; if (!t) continue;
      const F = flow(yr, id); let led = 0;
      for (const x of t.ledger || []) if (!seen.has(x)) { seen.add(x); F[catOf(x)] += x.amt; led += x.amt; }
      const d = (t.budget || 0) - pre[id].b, wk = (pre[id].spon - pre[id].pay) / SW;
      F.patrocinio += pre[id].spon / SW; F.folha -= pre[id].pay / SW; F.residual += d - led - wk;
    }
    // Força no começo do semestre (para a % de vitórias sem usar o resultado na definição de quem é topo).
    if (fran) for (const e of st.events || []) if (e.tier === "liga" && e.kind === "liga" && !startRank[e.id]) startRank[e.id] = [...e.teams].sort((a, b) => ovrT(b) - ovrT(a));
    for (const po of fran ? st.events || [] : []) {
      if (po.kind !== "playoffs" || po.tier !== "liga" || po.status !== "done" || done.has(po.id)) continue;
      done.add(po.id);
      const lg = po.lg, L = st.events.find(x => x.tier === "liga" && x.kind === "liga" && x.lg === lg);
      const table = S.ligaTable(L, "total"), sr = startRank[L.id] || table;
      out.sems.push({ y: yr, s: st.sem, lg, champ: po.order[0], table, sr, ser: L.series.map(c => [c.a, c.b, c.w[0] > c.w[1] ? 0 : c.w[1] > c.w[0] ? 1 : -1]) });
      if (st.sem !== 2 || !SNAP_YEARS.includes(yr)) continue;
      // Retrato do fim do ano na liga: tabela somada do 2º semestre.
      const cap = LG.capOf(st, lg), flo = LG.floorOf(st, lg);
      const teams = table.filter(alive).map(id => {
        const t = db.teams[id], ps = [...t.players, ...(t.bench || [])].map(x => db.players[x]).filter(Boolean);
        const sal = ps.map(p => (p.ct && p.ct.sal) || 0).sort((a, b) => b - a);
        return { id, name: t.name, ovr: ovrT(id), pay: MK.payroll(db, t), money: t.budget || 0, spon: t.spon || 0, over: LG.capLoad(st, db, t) > LG.capOf(st, lg, t),
          top1: sal[0] || 0, top2: (sal[0] || 0) + (sal[1] || 0), sal: ps.map(p => ({ nick: p.nick, sal: (p.ct && p.ct.sal) || 0 })) };
      });
      const S0 = out.snaps[yr] = out.snaps[yr] || { lgs: {} };
      if (!S0.top) {
        const act = Object.values(db.players).filter(p => !p.ret).sort((a, b) => E.ovr(b) - E.ovr(a)).slice(0, 60);
        S0.top = act.map(p => p.team || null);
      }
      S0.lgs[lg] = { cap, floor: flo, k: st.fr.lg[lg].k, teams };
    }
    if (st.sem !== sem) { sem = st.sem; n++; }
  }
  out.titles = Object.fromEntries(Object.entries(st.titles).map(([id, l]) => [id, l.map(x => [x.y - Y0 + 1, x.tier, /Finals/.test(x.name) ? 1 : 0])]));
  out.closed = (st.mkt.disbanded || []).filter(x => x.kind === "org").map(x => x.y - Y0 + 1);
  require("fs").writeFileSync(process.argv[5], JSON.stringify(out));   // arquivo: o stdout pode não esvaziar antes do exit
  process.exit(0);
}

// ---------- Pai: roda os modos e as seeds e monta as tabelas ----------
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : d; };
const SEEDS = arg("--seeds", "3,7,11").split(",").map(Number), SEMS = +arg("--sems", 20), OUT = arg("--out", null);
const CEN = arg("--cenario", "todos"), MODES = CEN === "todos" ? ["atual", "zero", "franquia"] : [CEN];
const BASE_FILE = require("path").join(__dirname, "medir-equilibrio.base.json");
const run = (seed, cen) => new Promise(res => {
  const fs = require("fs"), f = require("path").join(require("os").tmpdir(), `medir-equilibrio-${process.pid}-${cen}-${seed}.json`);
  const c = require("child_process").spawn(process.execPath, [__filename, "--filho", String(seed), String(SEMS), f, cen], { stdio: ["ignore", "ignore", "inherit"] });
  c.on("close", code => { try { res(JSON.parse(fs.readFileSync(f, "utf8"))); fs.unlinkSync(f); } catch (e) { console.error(`${cen} seed ${seed} falhou (código ${code})`); res(null); } });
});
// Fila com tantos processos quantos núcleos.
async function runAll(jobs) {
  const out = new Array(jobs.length), N = Math.max(1, require("os").cpus().length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(N, jobs.length) }, async () => { while (i < jobs.length) { const k = i++; out[k] = await run(...jobs[k]); } }));
  return out;
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const med = a => { const v = [...a].sort((x, y) => x - y), n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : NaN; };
const sd = a => { const m = avg(a); return Math.sqrt(avg(a.map(x => (x - m) ** 2))); };
const k$ = v => isNaN(v) ? "-" : Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(2).replace(".", ",") + " mi" : Math.round(v / 1000) + " mil";
const f1 = v => isNaN(v) ? "-" : v.toFixed(1).replace(".", ",");
const pc = v => isNaN(v) ? "-" : Math.round(v * 100) + "%";
const gini = a => { const v = [...a].sort((x, y) => x - y), n = v.length, s = v.reduce((x, y) => x + y, 0); if (!n || !s) return 0; let g = 0; v.forEach((x, i) => { g += (2 * (i + 1) - n - 1) * x; }); return g / (n * s); };
const LGS = ["eu", "ru", "cei", "nor", "br", "lat", "na", "apac"];

function t20(R, t0) {
  const L = [];   // linhas do markdown
  const P = s => L.push(s);
  P(`# Task 20: medição do equilíbrio dentro das ligas da franquia`);
  P(``);
  P(`Seeds ${R.map(r => r.seed).join(", ")}; ${SEMS} semestres (${SEMS / 2} anos); liga em MD${R[0] ? R[0].bo : "?"}. Base: tests/fixtures/franquia-db.json. Força = E.teamOvr (média do ovr dos 5 titulares mais o ajuste do IGL, o número que o mercado e a imprensa usam). Top 3 e fundo 3: tabela somada da liga no 2º semestre do ano. Valores em dólares, médias das 3 seeds e das ligas. Tempo: ${Math.round((Date.now() - t0) / 1000)} s.`);
  P(``);
  // 1-3: retratos
  const rows = {};   // ano -> métricas
  const contr = {};  // ano -> contagens da hipótese 5
  for (const y of SNAP_YEARS) {
    const m = { ovrT: [], ovrB: [], sdOvr: [], payT: [], payB: [], monT: [], monB: [], payPct: [], payMin: [], payMax: [], payMed: [], grand: [], below: [], t20: [], t60: [], t60lg: [], top1: [], top2T: [], top2B: [], sponT: [], sponB: [], cap: [], ppT: [], ppB: [], cashCap: [] };
    const c = { 20: [], 25: [], 30: [], n: 0 };
    for (const r of R) {
      const Sx = r.snaps[y]; if (!Sx) continue;
      for (const [lg, X] of Object.entries(Sx.lgs)) {
        const T = X.teams, top = T.slice(0, 3), bot = T.slice(-3), cap = X.cap;
        m.ovrT.push(avg(top.map(t => t.ovr))); m.ovrB.push(avg(bot.map(t => t.ovr))); m.sdOvr.push(sd(T.map(t => t.ovr)));
        m.payT.push(avg(top.map(t => t.pay))); m.payB.push(avg(bot.map(t => t.pay)));
        m.monT.push(avg(top.map(t => t.money))); m.monB.push(avg(bot.map(t => t.money)));
        m.sponT.push(avg(top.map(t => t.spon))); m.sponB.push(avg(bot.map(t => t.spon)));
        m.cap.push(cap); m.ppT.push(avg(top.map(t => t.pay / cap))); m.ppB.push(avg(bot.map(t => t.pay / cap))); m.cashCap.push(avg(bot.map(t => t.money / cap)));
        const pp = T.map(t => t.pay / cap);
        m.payMin.push(Math.min(...pp)); m.payMed.push(med(pp)); m.payMax.push(Math.max(...pp));
        m.grand.push(T.filter(t => t.over ?? t.pay > cap).length); m.below.push(T.filter(t => t.pay < X.floor).length);
        const rich = [...T].sort((a, b) => b.money - a.money).slice(0, 2).map(t => t.id), ids = new Set(T.map(t => t.id));
        m.t20.push(Sx.top.slice(0, 20).filter(id => rich.includes(id)).length); m.t60.push(Sx.top.filter(id => rich.includes(id)).length);
        m.t60lg.push(Sx.top.filter(id => ids.has(id)).length);
        m.top1.push(Math.max(...T.map(t => t.top1)) / cap);
        m.top2T.push(avg(top.map(t => t.top2 / cap))); m.top2B.push(avg(bot.map(t => t.top2 / cap)));
        for (const t of T) for (const p of t.sal) {
          for (const lim of [20, 25, 30]) if (p.sal > cap * lim / 100) c[lim].push({ seed: r.seed, lg, team: t.name, nick: p.nick, pct: p.sal / cap });
          c.n++;
        }
      }
    }
    rows[y] = m; contr[y] = c;
  }
  const A = (y, k) => y === "média" ? avg(SNAP_YEARS.map(z => avg(rows[z][k]))) : avg(rows[y][k]);
  const cols = [...SNAP_YEARS, "média"];
  const head = `| métrica | ${cols.map(y => y === "média" ? "média" : "ano " + y).join(" | ")} |`, sep = `|---|${cols.map(() => "---:").join("|")}|`;
  const line = (lab, f) => P(`| ${lab} | ${cols.map(f).join(" | ")} |`);
  P(`## 1. Força`); P(``); P(head); P(sep);
  line("força top 3", y => f1(A(y, "ovrT"))); line("força fundo 3", y => f1(A(y, "ovrB"))); line("diferença", y => f1(A(y, "ovrT") - A(y, "ovrB"))); line("desvio padrão na liga", y => f1(A(y, "sdOvr")));
  P(``); P(`## 2. Dinheiro`); P(``); P(head); P(sep);
  line("folha top 3", y => k$(A(y, "payT"))); line("folha fundo 3", y => k$(A(y, "payB"))); line("razão folha top/fundo", y => f1(A(y, "payT") / A(y, "payB")));
  line("caixa top 3", y => k$(A(y, "monT"))); line("caixa fundo 3", y => k$(A(y, "monB")));
  line("patrocínio/sem top 3", y => k$(A(y, "sponT"))); line("patrocínio/sem fundo 3", y => k$(A(y, "sponB")));
  line("teto médio da liga (folha por semestre)", y => k$(A(y, "cap"))); line("folha/teto top 3", y => pc(A(y, "ppT"))); line("folha/teto fundo 3", y => pc(A(y, "ppB")));
  line("caixa do fundo 3 em tetos", y => f1(A(y, "cashCap")));
  line("folha/teto mín", y => pc(A(y, "payMin"))); line("folha/teto mediana", y => pc(A(y, "payMed"))); line("folha/teto máx", y => pc(A(y, "payMax")));
  line("times acima do teto (folha que conta no teto, com o designado a 30%), por liga", y => f1(A(y, "grand"))); line("times abaixo do piso, por liga", y => f1(A(y, "below")));
  P(``); P(`## 3. Concentração de estrelas`); P(``); P(head); P(sep);
  line("top 20 nos 2 mais ricos (soma das 8 ligas)", y => f1(A(y, "t20") * 8)); line("top 60 nos 2 mais ricos (soma das 8 ligas)", y => f1(A(y, "t60") * 8));
  line("top 60 na liga toda (média por liga)", y => f1(A(y, "t60lg"))); line("top 60 nos 2 mais ricos (média por liga)", y => f1(A(y, "t60")));
  line("maior salário / teto", y => pc(A(y, "top1"))); line("2 maiores salários / teto, top 3", y => pc(A(y, "top2T"))); line("2 maiores salários / teto, fundo 3", y => pc(A(y, "top2B")));
  // por liga (média dos anos e seeds)
  P(``); P(`### Por liga (média dos 4 retratos e das seeds)`); P(``);
  P(`| liga | força top 3 | força fundo 3 | dp força | folha top/fundo | caixa top 3 | caixa fundo 3 | top 60 na liga | top 60 nos 2 ricos | folha/teto máx |`); P(`|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|`);
  for (const lg of LGS) {
    const xs = []; for (const r of R) for (const y of SNAP_YEARS) { const X = r.snaps[y] && r.snaps[y].lgs[lg]; if (X) xs.push({ X, top: r.snaps[y].top }); }
    if (!xs.length) continue;
    const g = f => avg(xs.map(f));
    const top3 = x => x.X.teams.slice(0, 3), bot3 = x => x.X.teams.slice(-3);
    P(`| ${lg} | ${f1(g(x => avg(top3(x).map(t => t.ovr))))} | ${f1(g(x => avg(bot3(x).map(t => t.ovr))))} | ${f1(g(x => sd(x.X.teams.map(t => t.ovr))))} | ${f1(g(x => avg(top3(x).map(t => t.pay)) / avg(bot3(x).map(t => t.pay))))} | ${k$(g(x => avg(top3(x).map(t => t.money))))} | ${k$(g(x => avg(bot3(x).map(t => t.money))))} | ${f1(g(x => x.top.filter(id => x.X.teams.some(t => t.id === id)).length))} | ${f1(g(x => { const rich = [...x.X.teams].sort((a, b) => b.money - a.money).slice(0, 2).map(t => t.id); return x.top.filter(id => rich.includes(id)).length; }))} | ${pc(g(x => Math.max(...x.X.teams.map(t => t.pay / x.X.cap))))} |`);
  }
  // 4: resultados
  P(``); P(`## 4. Resultados (${SEMS} Finals por liga em cada seed)`); P(``);
  P(`| liga | campeões distintos (por seed) | mais títulos de um time | Gini dos títulos | share do maior campeão | top 3 x fundo 3 na liga (pela força no início) | top 3 x fundo 3 (pela tabela final) | fundo 3 no top 3 em N+2 |`); P(`|---|---:|---:|---:|---:|---:|---:|---:|`);
  const tot = { dist: [], max: [], gini: [], share: [], wS: [0, 0], wT: [0, 0], mob: [0, 0] };
  for (const lg of LGS) {
    const dist = [], mx = [], gi = [], sh = [], wS = [0, 0], wT = [0, 0], mob = [0, 0];
    for (const r of R) {
      const ss = r.sems.filter(s => s.lg === lg); if (!ss.length) continue;
      const cnt = {}; for (const s of ss) cnt[s.champ] = (cnt[s.champ] || 0) + 1;
      const all = new Set(ss.flatMap(s => s.table)); const v = [...all].map(id => cnt[id] || 0);
      dist.push(Object.keys(cnt).length); mx.push(Math.max(...Object.values(cnt))); gi.push(gini(v)); sh.push(Math.max(...Object.values(cnt)) / ss.length);
      for (const s of ss) {
        for (const [rank, W] of [[s.sr, wS], [s.table, wT]]) {
          const top = rank.slice(0, 3), bot = rank.slice(-3);
          for (const [a, b, w] of s.ser) {
            if (w < 0) continue;
            const win = w === 0 ? a : b;
            if ((top.includes(a) && bot.includes(b)) || (top.includes(b) && bot.includes(a))) { W[1]++; if (top.includes(win)) W[0]++; }
          }
        }
      }
      const yrs = ss.filter(s => s.s === 2);
      for (const s of yrs) { const later = yrs.find(z => z.y === s.y + 2); if (!later) continue; for (const id of s.table.slice(-3)) { mob[1]++; if (later.table.slice(0, 3).includes(id)) mob[0]++; } }
    }
    P(`| ${lg} | ${dist.join(", ")} | ${mx.join(", ")} | ${gi.map(x => x.toFixed(2).replace(".", ",")).join(", ")} | ${pc(avg(sh))} | ${pc(wS[0] / wS[1])} (${wS[1]}) | ${pc(wT[0] / wT[1])} (${wT[1]}) | ${mob[0]}/${mob[1]} |`);
    tot.dist.push(...dist); tot.max.push(...mx); tot.gini.push(...gi); tot.share.push(...sh);
    for (const k of ["wS", "wT", "mob"]) { tot[k][0] += { wS, wT, mob }[k][0]; tot[k][1] += { wS, wT, mob }[k][1]; }
  }
  P(`| todas | ${f1(avg(tot.dist))} (média) | ${f1(avg(tot.max))} (média) | ${avg(tot.gini).toFixed(2).replace(".", ",")} | ${pc(avg(tot.share))} | ${pc(tot.wS[0] / tot.wS[1])} | ${pc(tot.wT[0] / tot.wT[1])} | ${pc(tot.mob[0] / tot.mob[1])} |`);
  // 5: fluxo
  P(``); P(`## 5. Fluxo de dinheiro por ano (média por time, top 3 x fundo 3 da tabela do ano)`); P(``);
  P(`Prêmio, cota, venda e investidor saem do ledger do jogo (lido a cada semana, sem perder entradas). Patrocínio e folha não vão ao ledger: entram por semana como patrocínio/26 e folha/26; aqui são estimados com t.spon e a folha antes de cada semana. "Resto" é a diferença de caixa que sobra, estimada por diferença: custos fixos (opsOf, que cresce com o ranking), os 10% por semestre do caixa acima de 2 vezes o porte que a org "investe em estrutura" e cortes fora do ledger.`);
  P(``);
  const fcols = ["premio", "cota", "patrocinio", "vendaJog", "vendaVaga", "investidor", "compras", "folha", "outras", "residual"];
  const flab = { premio: "prêmio", cota: "cota", patrocinio: "patrocínio", vendaJog: "venda jog.", vendaVaga: "venda vaga", investidor: "investidor", compras: "compras", folha: "folha", outras: "outras desp.", residual: "resto" };
  P(`| ano | grupo | ${fcols.map(c => flab[c]).join(" | ")} | saldo |`); P(`|---|---|${fcols.map(() => "---:").join("|")}|---:|`);
  const fsum = { T: Object.fromEntries(fcols.map(c => [c, []])), B: Object.fromEntries(fcols.map(c => [c, []])) };
  for (const y of SNAP_YEARS) {
    for (const [g, pick] of [["top 3", t => t.slice(0, 3)], ["fundo 3", t => t.slice(-3)]]) {
      const acc = Object.fromEntries(fcols.map(c => [c, []]));
      for (const r of R) { const Sx = r.snaps[y]; if (!Sx) continue; for (const X of Object.values(Sx.lgs)) for (const t of pick(X.teams)) { const F = (r.flows[y] || {})[t.id]; if (F) for (const c of fcols) acc[c].push(F[c]); } }
      for (const c of fcols) fsum[g === "top 3" ? "T" : "B"][c].push(avg(acc[c]));
      P(`| ${y} | ${g} | ${fcols.map(c => k$(avg(acc[c]))).join(" | ")} | ${k$(fcols.reduce((s, c) => s + avg(acc[c]), 0))} |`);
    }
  }
  // 6: hipótese 5
  P(``); P(`## 6. Hipótese 5: contratos acima de 20%, 25% e 30% do teto (times com vaga)`); P(``);
  P(`| ano | contratos | > 20% | > 25% | > 30% |`); P(`|---|---:|---:|---:|---:|`);
  for (const y of SNAP_YEARS) { const c = contr[y]; P(`| ${y} | ${c.n} | ${c[20].length} | ${c[25].length} | ${c[30].length} |`); }
  P(``); P(`Por liga (soma das 3 seeds): contratos acima de 25% do teto no ano 1 e no ano 10, e em quantos times eles estão.`); P(``);
  P(`| liga | > 25% ano 1 | times | > 25% ano 10 | times | > 30% ano 10 |`); P(`|---|---:|---:|---:|---:|---:|`);
  for (const lg of LGS) {
    const q = (y, lim) => contr[y][lim].filter(x => x.lg === lg), tm = l => new Set(l.map(x => x.seed + x.team)).size;
    P(`| ${lg} | ${q(1, 25).length} | ${tm(q(1, 25))} | ${q(10, 25).length} | ${tm(q(10, 25))} | ${q(10, 30).length} |`);
  }
  for (const y of [1, 10]) {
    const c = contr[y]; if (!c) continue;
    const by = {}; for (const x of c[25]) { const k = `${x.team} (${x.lg}, s${x.seed})`; by[k] = by[k] || { n: 0, sum: 0, l: [] }; by[k].n++; by[k].sum += x.pct; by[k].l.push(`${x.nick} ${Math.round(x.pct * 100)}%`); }
    const top = Object.entries(by).sort((a, b) => b[1].sum - a[1].sum).slice(0, 12);
    P(``); P(`Ano ${y}, times com mais teto preso em contratos acima de 25% (12 primeiros de ${Object.keys(by).length}): ${top.map(([k, v]) => `${k}: ${v.l.join(", ")}`).join("; ") || "nenhum"}.`);
  }
  P(``); P(`## Reproduzir`); P(``); P("```"); P(`node tools/medir-equilibrio.js --cenario franquia --t20 --out ${OUT || "<arquivo.md>"}`); P("```");
  return L.join("\n") + "\n";
}

// ---------- Task 21: métricas comuns aos três modos ----------
const YRS = Array.from({ length: SEMS / 2 }, (_, i) => i + 1);
const BINS = [0, 0.2, 0.4, 0.6, 0.8];
const binOf = p => Math.min(4, Math.floor(p * 5 + 1e-9));
const f2 = v => isNaN(v) ? "-" : v.toFixed(2).replace(".", ",");
const NOME = { atual: "Base real (atual)", zero: "Cenário do zero", franquia: "Franquia" };
function modeStats(R) {
  const fran = R[0].cen === "franquia", K = {}, T = {};
  // Força e dinheiro: mundial (top 5 x 11-20) e por região ou liga.
  const G = (y, sel, f) => avg(R.map(r => r.ys[y] && sel(r.ys[y])).filter(Boolean).map(f));
  const W = { ovrA: [], ovrB: [], payA: [], payB: [], monA: [], monB: [], sponA: [], sponB: [] };
  T.year = {};
  for (const y of YRS) {
    const g = (k, f) => G(y, Y => Y.world[k], x => avg(x.map(f)));
    const row = { ovrA: g("a", t => t.ovr), ovrB: g("b", t => t.ovr), payA: g("a", t => t.pay), payB: g("b", t => t.pay), monA: g("a", t => t.money), monB: g("b", t => t.money), sponA: g("a", t => t.spon), sponB: g("b", t => t.spon) };
    for (const k of Object.keys(W)) W[k].push(row[k]);
    T.year[y] = row;
  }
  const M = k => avg(W[k]);
  K.ovrGap = M("ovrA") - M("ovrB"); K.payRatio = M("payA") / M("payB"); K.cashRatio = M("monA") / M("monB"); K.sponRatio = M("sponA") / M("sponB");
  T.reg = {};
  for (const r of R) for (const y of YRS) { const Y = r.ys[y]; if (!Y) continue; for (const [g, X] of Object.entries(Y.reg)) {
    const Q = T.reg[g] = T.reg[g] || { ovrA: [], ovrB: [], sd: [], payA: [], payB: [], monA: [], monB: [], sponA: [], sponB: [], neg: [] };
    Q.ovrA.push(avg(X.a.map(t => t.ovr))); Q.ovrB.push(avg(X.b.map(t => t.ovr))); Q.sd.push(X.sd);
    Q.payA.push(avg(X.a.map(t => t.pay))); Q.payB.push(avg(X.b.map(t => t.pay))); Q.monA.push(avg(X.a.map(t => t.money))); Q.monB.push(avg(X.b.map(t => t.money)));
    Q.sponA.push(avg(X.a.map(t => t.spon))); Q.sponB.push(avg(X.b.map(t => t.spon)));
  } }
  const regs = Object.values(T.reg);
  K.regOvrGap = avg(regs.map(Q => avg(Q.ovrA) - avg(Q.ovrB))); K.regSd = avg(regs.map(Q => avg(Q.sd))); K.regPayRatio = avg(regs.map(Q => avg(Q.payA) / avg(Q.payB)));
  K.regCashRatio = avg(regs.map(Q => avg(Q.monA) / avg(Q.monB)));
  // Salário pago / salário justo por faixa de rankPct do contratante.
  T.sal = BINS.map(() => []);
  for (const r of R) for (const [, pc, x] of r.sig) T.sal[binOf(pc)].push(x);
  T.sal.forEach((l, i) => { K["sal" + i] = med(l); });
  // Estrelas (top 30 por ovr) que trocam de time.
  const mv = R.flatMap(r => r.mov), up = mv.filter(m => m[2] - m[1] > 0.05).length, dn = mv.filter(m => m[1] - m[2] > 0.05).length;
  T.mov = { n: mv.length, up, dn, eq: mv.length - up - dn, sell: med(mv.map(m => m[3])), buy: med(mv.map(m => m[4])) };
  K.starUp = up / mv.length; K.starDown = dn / mv.length; K.starsPerYear = mv.length / R.length / YRS.length;
  // Mobilidade.
  const turn = [], smax = [], smean = [], majD = [], majN = [], finD = [], finN = [], gin = [], climb = [];
  for (const r of R) {
    for (const y of YRS) { const a = r.ys[y - 1], b = r.ys[y]; if (a && b) turn.push(a.top10.filter(id => !b.top10.includes(id)).length); }
    const streaks = [], run = {};
    for (const y of [...YRS, YRS.length + 1]) { const t5 = (r.ys[y] || { top5: [] }).top5; for (const id of Object.keys(run)) if (!t5.includes(id)) { streaks.push(run[id]); delete run[id]; } for (const id of t5) run[id] = (run[id] || 0) + 1; }
    smax.push(Math.max(...streaks)); smean.push(avg(streaks));
    const all = Object.entries(r.titles).flatMap(([id, l]) => l.map(x => ({ id, y: x[0], tier: x[1], fin: x[2] }))).filter(x => x.y >= 1);
    const maj = all.filter(x => x.tier === "major"); majD.push(new Set(maj.map(x => x.id)).size); majN.push(maj.length);
    const fin = all.filter(x => x.fin); finD.push(new Set(fin.map(x => x.id)).size); finN.push(fin.length);
    const pop = new Set(Object.values(r.ys).flatMap(Y => Y.rank)), cnt = {};
    for (const x of all) if (T1.has(x.tier)) cnt[x.id] = (cnt[x.id] || 0) + 1;
    for (const id of Object.keys(cnt)) pop.add(id);
    gin.push(gini([...pop].map(id => cnt[id] || 0)));
    const cl = new Set();
    for (let y = 0; y + 1 <= YRS.length; y++) { const Y = r.ys[y]; if (!Y) continue; const out20 = id => !Y.rank.slice(0, 20).includes(id);
      for (let d = 1; d <= 3; d++) { const Z = r.ys[y + d]; if (Z) for (const id of Z.top5) if (out20(id)) cl.add(id); } }
    climb.push(cl.size);
  }
  K.turnover = avg(turn); K.streakMax = avg(smax); K.streakMean = avg(smean); K.majorDistinct = avg(majD); K.majors = avg(majN);
  if (fran) { K.finalsDistinct = avg(finD); K.finals = avg(finN); }
  K.giniT1 = avg(gin); K.climbers = avg(climb);
  // Saúde.
  K.closedPerYear = avg(R.map(r => r.closed.filter(y => y >= 1).length)) / YRS.length;
  K.negPerYear = avg(R.flatMap(r => YRS.map(y => r.ys[y] ? r.ys[y].neg : NaN)).filter(x => !isNaN(x)));
  const pay = y => avg(R.map(r => r.ys[y] && r.ys[y].payAll).filter(Boolean)), nT = y => avg(R.map(r => r.ys[y] && r.ys[y].nT).filter(Boolean));
  K.payrollGrowth = pay(YRS.length) / pay(1) - 1;
  T.health = [0, ...YRS].map(y => ({ y, pay: pay(y), nT: nT(y), neg: avg(R.map(r => r.ys[y] ? r.ys[y].neg : NaN).filter(x => !isNaN(x))), closed: avg(R.map(r => r.closed.filter(z => z === y).length)) }));
  T.raw = { turn, smax, smean, majD, majN, finD, finN, gin, climb };
  return { K, T, fran };
}
function modeMd(cen, R, P) {
  const { K, T, fran } = modeStats(R), sc = SNAP_YEARS.filter(y => y <= YRS.length);
  P(`## ${NOME[cen]} (\`${cen}\`)`); P(``);
  P(`### Força e dinheiro no mundo: top 5 x 11º ao 20º do ranking (VRS) no fim do ano`); P(``);
  P(`| métrica | ${sc.map(y => "ano " + y).join(" | ")} | média 1-${YRS.length} |`); P(`|---|${sc.map(() => "---:").join("|")}|---:|`);
  const ln = (lab, f, fm) => P(`| ${lab} | ${sc.map(y => fm(f(T.year[y]))).join(" | ")} | ${fm(avg(YRS.map(y => f(T.year[y]))))} |`);
  ln("força top 5", x => x.ovrA, f1); ln("força 11-20", x => x.ovrB, f1); ln("diferença", x => x.ovrA - x.ovrB, f1);
  ln("folha/sem top 5", x => x.payA, k$); ln("folha/sem 11-20", x => x.payB, k$); ln("razão folha", x => x.payA / x.payB, f1);
  ln("caixa top 5", x => x.monA, k$); ln("caixa 11-20", x => x.monB, k$); ln("razão caixa", x => x.monA / x.monB, f1);
  ln("patrocínio/sem top 5", x => x.sponA, k$); ln("patrocínio/sem 11-20", x => x.sponB, k$); ln("razão patrocínio", x => x.sponA / x.sponB, f1);
  P(``); P(fran ? `### Por liga: top 3 x fundo 3 do ranking dentro da liga (média dos ${YRS.length} anos e das seeds)` : `### Por região: top 5 x 11º ao 20º do ranking da região (média dos ${YRS.length} anos e das seeds)`); P(``);
  P(`| ${fran ? "liga" : "região"} | força topo | força meio | diferença | dp força | razão folha | caixa topo | caixa meio | razão caixa | razão patrocínio |`); P(`|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|`);
  for (const [g, Q] of Object.entries(T.reg)) P(`| ${g} | ${f1(avg(Q.ovrA))} | ${f1(avg(Q.ovrB))} | ${f1(avg(Q.ovrA) - avg(Q.ovrB))} | ${f1(avg(Q.sd))} | ${f1(avg(Q.payA) / avg(Q.payB))} | ${k$(avg(Q.monA))} | ${k$(avg(Q.monB))} | ${f1(avg(Q.monA) / avg(Q.monB))} | ${f1(avg(Q.sponA) / avg(Q.sponB))} |`);
  P(``); P(`### Salário pago / salário justo (9000·e^((ovr-65)·0,105)) por faixa de rankPct do contratante`); P(``);
  P(`| faixa | contratações | mediana | média |`); P(`|---|---:|---:|---:|`);
  T.sal.forEach((l, i) => P(`| ${f1(BINS[i])} a ${f1(BINS[i] + 0.2)} | ${l.length} | ${f2(med(l))} | ${f2(avg(l))} |`));
  P(``); P(`### Para onde vão as estrelas (top 30 por ovr que trocam de time)`); P(``);
  P(`| transferências | por seed e ano | para time de rankPct maior | igual (±0,05) | menor | caixa mediano do vendedor | do comprador |`); P(`|---:|---:|---:|---:|---:|---:|---:|`);
  const m = T.mov; P(`| ${m.n} | ${f1(K.starsPerYear)} | ${pc(m.up / m.n)} | ${pc(m.eq / m.n)} | ${pc(m.dn / m.n)} | ${k$(m.sell)} | ${k$(m.buy)} |`);
  P(``); P(`### Mobilidade (por seed: ${R.map(r => r.seed).join(", ")})`); P(``);
  P(`| métrica | por seed | média |`); P(`|---|---|---:|`);
  const rw = (lab, l, v, fm = f1) => P(`| ${lab} | ${l.map(x => fm(x)).join(", ")} | ${fm(v)} |`);
  const per = k => R.map((r, i) => T.raw[k][i]);
  rw("saem do top 10 mundial por ano", R.map((r, i) => avg(T.raw.turn.slice(i * YRS.length, (i + 1) * YRS.length))), K.turnover);
  rw("anos seguidos no top 5: máximo", per("smax"), K.streakMax); rw("anos seguidos no top 5: média das sequências", per("smean"), K.streakMean);
  rw("campeões distintos de Major", per("majD"), K.majorDistinct); rw("Majors jogados", per("majN"), K.majors, x => String(Math.round(x)));
  if (fran) { rw("campeões distintos de Finals (8 ligas)", per("finD"), K.finalsDistinct); rw("Finals jogados", per("finN"), K.finals, x => String(Math.round(x))); }
  rw("Gini dos títulos de tier 1", per("gin"), K.giniT1, f2); rw("times de fora do top 20 ao top 5 em até 3 anos", per("climb"), K.climbers);
  P(``); P(`### Saúde`); P(``);
  P(`| ano | equipes | folha global/sem | times com caixa negativo | orgs que fecham |`); P(`|---|---:|---:|---:|---:|`);
  for (const h of T.health) P(`| ${h.y} | ${f1(h.nT)} | ${k$(h.pay)} | ${f1(h.neg)} | ${f1(h.closed)} |`);
  P(``); P(`Inflação da folha global do ano 1 ao ${YRS.length}: ${pc(K.payrollGrowth)}.`); P(``);
  return K;
}
const KLAB = { ovrGap: ["diferença de força top 5 x 11-20 (mundo)", f1], payRatio: ["razão folha top 5 / 11-20", f2], cashRatio: ["razão caixa top 5 / 11-20", f2], sponRatio: ["razão patrocínio top 5 / 11-20", f2],
  regOvrGap: ["diferença de força topo x meio (região ou liga)", f1], regSd: ["dp da força (região ou liga)", f2], regPayRatio: ["razão folha topo/meio (região ou liga)", f2], regCashRatio: ["razão caixa topo/meio (região ou liga)", f2],
  sal0: ["salário/justo, rankPct 0-0,2", f2], sal1: ["salário/justo, 0,2-0,4", f2], sal2: ["salário/justo, 0,4-0,6", f2], sal3: ["salário/justo, 0,6-0,8", f2], sal4: ["salário/justo, 0,8-1", f2],
  starUp: ["estrelas para time maior", pc], starDown: ["estrelas para time menor", pc], starsPerYear: ["transferências de estrelas por ano", f1],
  turnover: ["saem do top 10 por ano", f2], streakMax: ["maior sequência no top 5 (anos)", f1], streakMean: ["sequência média no top 5", f2], majorDistinct: ["campeões distintos de Major", f1], majors: ["Majors", f1],
  finalsDistinct: ["campeões distintos de Finals", f1], finals: ["Finals", f1], giniT1: ["Gini dos títulos de tier 1", f2], climbers: ["fora do top 20 ao top 5 em 3 anos", f1],
  closedPerYear: ["orgs que fecham por ano", f2], negPerYear: ["times com caixa negativo (média dos anos)", f1], payrollGrowth: ["inflação da folha, ano 1 ao final", pc] };
function compareMd(base, now, P) {
  P(`## Antes e depois (linha de base: ${base.meta ? base.meta.when : "?"}, seeds ${base.meta ? base.meta.seeds.join(", ") : "?"}, ${base.meta ? base.meta.sems : "?"} semestres)`); P(``);
  for (const cen of Object.keys(now)) {
    const B = (base.modes || {})[cen]; if (!B) { P(`${NOME[cen]}: sem linha de base.`); P(``); continue; }
    P(`### ${NOME[cen]}`); P(``); P(`| métrica | antes | agora | diferença |`); P(`|---|---:|---:|---:|`);
    for (const [k, v] of Object.entries(now[cen])) { if (B[k] == null) continue; const [lab, fm] = KLAB[k] || [k, f2]; P(`| ${lab} | ${fm(B[k])} | ${fm(v)} | ${fm(v - B[k])} |`); }
    P(``);
  }
}
(async () => {
  const t0 = Date.now(), fs = require("fs");
  if (process.argv.includes("--t20")) {
    const R = (await runAll(SEEDS.map(s => [s, "franquia"]))).filter(Boolean), md = t20(R, t0);
    if (OUT) fs.writeFileSync(OUT, md); process.stdout.write(md); return;
  }
  const jobs = MODES.flatMap(c => SEEDS.map(s => [s, c])), res = await runAll(jobs), by = {};
  jobs.forEach(([, c], i) => { if (res[i]) (by[c] = by[c] || []).push(res[i]); });
  const L = [], P = s => L.push(s), keys = {};
  P(`# Task 21: medição da economia e da mobilidade nos três modos`); P(``);
  P(`Seeds ${SEEDS.join(", ")}; ${SEMS} semestres (${SEMS / 2} anos); começo em 2027. Bases: tools/world.js (atual e zero) e tests/fixtures/franquia-db.json (franquia). Tempo: ${Math.round((Date.now() - t0) / 1000)} s.`); P(``);
  P(`Definições. Ranking = VRS (S.rankList), retrato no começo de cada ano novo, depois da janela. Força = E.teamOvr. Folha e patrocínio são por semestre. Nos modos abertos, "topo" = top 5 e "meio" = 11º ao 20º da região (Europa, Américas, Ásia); na franquia, por liga, top 3 x fundo 3 dentro da liga (as ligas têm 6 a 10 vagas), e o mundo vale para os três modos. Contratação = contrato novo com outro time; o salário justo é a base de MK.salaryFor só pelo nível, e o rankPct é o do contratante na semana. Estrela = top 30 por ovr na semana; "igual" = rankPct a menos de 0,05. Títulos de tier 1: Major e tier 1 nos modos abertos; Major, Premier Cup e títulos de liga (temporada regular, copas e Finals) na franquia; o Gini conta as equipes que passaram pelo top 30 ou ganharam algum. Orgs que fecham: saídas do CS (com ou sem o elenco seguir junto), sem contar disband de line.`); P(``);
  for (const cen of MODES) if (by[cen]) keys[cen] = modeMd(cen, by[cen], P);
  // Resumo lado a lado.
  P(`## Resumo lado a lado`); P(``);
  const ms = Object.keys(keys);
  P(`| métrica | ${ms.map(c => NOME[c]).join(" | ")} |`); P(`|---|${ms.map(() => "---:").join("|")}|`);
  for (const [k, [lab, fm]] of Object.entries(KLAB)) if (ms.some(c => keys[c][k] != null)) P(`| ${lab} | ${ms.map(c => keys[c][k] == null ? "-" : fm(keys[c][k])).join(" | ")} |`);
  P(``);
  const cmp = process.argv.includes("--compare") ? arg("--compare", BASE_FILE) : null;
  if (cmp && fs.existsSync(cmp)) compareMd(JSON.parse(fs.readFileSync(cmp, "utf8")), keys, P);
  const round4 = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : null]));
  const baseObj = { meta: { when: new Date().toISOString().slice(0, 10), seeds: SEEDS, sems: SEMS }, modes: Object.fromEntries(ms.map(c => [c, round4(keys[c])])) };
  if (process.argv.includes("--base")) { fs.writeFileSync(BASE_FILE, JSON.stringify(baseObj, null, 1) + "\n"); console.error("linha de base gravada em", BASE_FILE); }
  P(`## Linha de base (JSON, em tools/medir-equilibrio.base.json)`); P(``); P("```json"); P(JSON.stringify(baseObj)); P("```"); P(``);
  P(`## Reproduzir`); P(``); P("```"); P(`node tools/medir-equilibrio.js --cenario todos --base --out <arquivo.md>   # mede e grava a linha de base`);
  P(`node tools/medir-equilibrio.js --cenario todos --compare                    # mede e compara com a linha de base`);
  P(`node tools/medir-equilibrio.js --cenario franquia --t20                      # relatório antigo da task 20`); P("```");
  const md = L.join("\n") + "\n";
  if (OUT) fs.writeFileSync(OUT, md);
  process.stdout.write(md);
})();

