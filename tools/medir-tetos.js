// Estudo da faixa de teto na franquia (st.fr.band e st.fr.home, hoje ligadas por padrão; o estudo compara variantes). Só mede: roda o cenário
// franquia com cada variante e imprime as tabelas do relatório docs/superpowers/specs/2026-12-29-faixa-de-teto-estudo.md.
// Uso: node tools/medir-tetos.js [--seeds 1,2,...] [--sems 20] [--cfg atual,b200,...] [--dir pasta] [--relatorio]
// Cada seed e variante roda num processo filho (tantos quantos núcleos) e grava um JSON em --dir; corrida já gravada
// não roda de novo. Com --relatorio, só lê a pasta. Não entra no npm test.
// Variantes: atual (regras de hoje); antigo (sem faixa e sem bônus); bAAA (faixa de AAA% a BB% da média, passo de 3%, teto de partida puxado à média);
// sufixo h (bônus de casa de 15%) ou h25 (25%).
const BANDS = { b200: [2, 0.5], b150: [1.5, 0.5], b130: [1.3, 0.6] };
// atual: as regras de hoje (faixa 130/60 e bônus de 15%, task 28); antigo: sem faixa e sem bônus (até a task 27).
function cfgOf(name) {
  if (name === "atual") return {};
  if (name === "antigo") return { band: false, home: false };
  const m = /^(b\d+)(h(\d+)?)?$/.exec(name); if (!m || !BANDS[m[1]]) throw new Error("variante desconhecida: " + name);
  const [max, min] = BANDS[m[1]], o = { band: { max, min, step: 0.03, pull: true }, home: false };
  if (m[2]) o.home = (+(m[3] || 15)) / 100;
  return o;
}
const SMALL = new Set(["br", "lat", "apac", "na", "cei", "nor"]), BIG = new Set(["eu", "ru"]);

if (process.argv[2] === "--filho") {
  const { S, MK, E } = require("./world.js"), LG = require("../js/core/league.js");
  const seed = +process.argv[3], sems = +process.argv[4], file = process.argv[5], name = process.argv[6];
  const base = require("../tests/fixtures/franquia-db.json");
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", layout: "classico", ...cfgOf(name) }), db = st.db;
  const SW = require("../js/core/rules.js").SEM_WEEKS;
  const out = { seed, cfg: name, snap: [], turn: [], finals: [], major: [], start: null };
  const alive = t => t && t.active !== false && !t.disbanded;
  const ovr = p => E.ovr(p);
  // Saídas de franquia com vaga: dep[pid] = { si, from, why }. Entrada na equipe atual: joinSi[pid]. Perdas de vaga:
  // loss[tid] = [{ si, why, ids }]. Motivos do fim de contrato vêm do feed (teto, sem renovação, recusa).
  const dep = {}, joinSi = {}, loss = {}, fimWhy = {}, seen = new WeakSet();
  let prev = {};
  const mark = () => { prev = {}; for (const p of Object.values(db.players)) if (p.team) { const t = db.teams[p.team]; prev[p.id] = [p.team, !!(t && t.slot)]; } };
  const scanFeed = () => {
    const F = st.mkt.feed;
    for (let j = F.length - 1; j >= Math.max(0, F.length - 400); j--) {
      const f = F[j]; if (seen.has(f)) break; seen.add(f);
      if (f.k !== "fim" || !f.pid) continue;
      fimWhy[f.pid] = /teto salarial/.test(f.txt) ? "teto" : /decide não renovar/.test(f.txt) ? "dispensado" : /recusa/.test(f.txt) ? "recusou" : "outro";
    }
  };
  const moves = () => {
    const Sx = MK.si(st);
    for (const p of Object.values(db.players)) {
      const was = prev[p.id], now = p.team || null;
      if ((was ? was[0] : null) === now) continue;
      if (now) joinSi[p.id] = Sx;
      if (!was || !was[1] || p.ret) continue;
      const h = (p.hist || []).slice(-6).reverse().find(x => x.from === was[0] && x.k !== "renova" && x.k !== "banco" && x.k !== "promovido");
      const k = h ? h.k : "?";
      const why = k === "fim" ? (fimWhy[p.id] || "outro") : k === "dispensa" ? "dispensado" : ["disband", "fechou", "ciclo"].includes(k) ? k : k === "emprestimo" ? "emprestimo" : "transferencia";
      dep[p.id] = { si: Sx, from: was[0], why };
    }
  };
  const top = n => Object.values(db.players).filter(p => !p.ret && p.team && db.teams[p.team]).map(p => [p, ovr(p)]).sort((a, b) => b[1] - a[1]).slice(0, n);
  const snapTop = () => top(100).map(([p, o]) => {
    const t = db.teams[p.team], r = { id: p.id, o: Math.round(o * 10) / 10, lg: t.lg || null, slot: !!t.slot, home: LG.leagueOfCountry(p.country) };
    if (t.lg && !t.slot) {
      const L = (loss[t.id] || []).filter(x => x.ids.includes(p.id) && (joinSi[p.id] == null || joinSi[p.id] < x.si)).pop();
      const d = dep[p.id];
      r.why = L && (!d || d.si <= L.si) ? L.why : d ? d.why : "sempre_vpc";
    }
    return r;
  });
  // Quem saiu de uma franquia com vaga no desmonte da fundação.
  for (const [tid, ids] of Object.entries((st.fr.pre && st.fr.pre.out) || {})) if (db.teams[tid] && db.teams[tid].slot) for (const pid of ids) dep[pid] = { si: 0, from: tid, why: "desmonte" };
  mark();
  let i = 0, snapped = -1;
  while (i < sems) {
    S.advanceWeek(st, db);
    scanFeed(); moves(); mark();
    if (!out.start && st.week === 1) out.start = snapTop();
    if (st.week === SW + 1 && snapped !== i) {
      snapped = i;
      const T = {};
      for (const id of st.teams) {
        const t = db.teams[id]; if (!alive(t) || !t.lg || !st.fr.lg[t.lg]) continue;
        T[id] = [t.slot ? 1 : 0, t.lg, Math.round(t.budget || 0), LG.capLoad(st, db, t), LG.capOf(st, t.lg, t)];
      }
      const caps = Object.fromEntries(Object.keys(st.fr.lg).map(lg => [lg, LG.capOf(st, lg)]));
      const pools = Object.fromEntries(LG.pools(st).map(k => [k, LG.poolCap(st, k)]));
      const mj = st.events.find(e => e.tier === "major");
      // Imports da EPL: titulares não residentes nas franquias com vaga; quantos deles são nórdicos.
      const epl = st.teams.map(id => db.teams[id]).filter(t => alive(t) && t.slot && t.lg === "eu");
      const imp = epl.reduce((a, t) => a + LG.importCount(db, t), 0), impNor = epl.reduce((a, t) => a + t.players.slice(0, 5).filter(id => db.players[id] && LG.leagueOfCountry(db.players[id].country) === "nor").length, 0);
      out.snap.push({ T, caps, pools, top: snapTop(), imp, impNor });
      out.finals.push(Object.fromEntries(st.events.filter(e => e.kind === "playoffs" && e.tier === "liga" && e.status === "done" && e.order).map(e => [e.lg, e.order[0]])));
      out.major.push(mj ? { w: mj.winner || null, po: (mj.order || []).slice(0, 8).map(id => db.teams[id] ? db.teams[id].lg : null) } : null);
    }
    if (st.week === 0 && snapped === i) {
      const key = st.sem === 1 ? `${st.year - 1}-2` : `${st.year}-1`, Sx = MK.si(st) - 1, Sn = MK.si(st);
      const crisis = st.teams.filter(id => { const c = db.teams[id] && db.teams[id].crisis; return c && typeof c === "object" && c.si === Sx; });
      const sale = st.fr.sale[key] || [], promo = st.fr.promo ? Object.values(st.fr.promo.res[key] || {}) : [];
      // Quem perdeu a vaga nesta virada: o elenco na hora (os que jogaram o semestre pela equipe).
      const lost = [...promo.filter(x => !x.susp && x.win === x.up).map(x => [x.down, "rebaixado"]), ...sale.filter(x => x.from && !x.promo).map(x => [x.from, "vaga_vendida"])];
      for (const [tid, why] of lost) {
        const t = db.teams[tid]; if (!t || t.slot) continue;
        const ids = [...t.players, ...(t.bench || [])].filter(pid => joinSi[pid] == null || joinSi[pid] < Sn);
        (loss[tid] = loss[tid] || []).push({ si: Sn, why, ids });
      }
      out.turn.push({ key, crisis, sales: sale.filter(x => x.from && !x.promo && !x.gone).length, promo: promo.filter(x => !x.susp && x.win === x.up).length });
      i++;
    }
  }
  require("fs").writeFileSync(file, JSON.stringify(out));
  process.exit(0);
}

// ---------- Pai ----------
const fs = require("fs"), path = require("path");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
const SEEDS = arg("--seeds", "1,2,3,4,5,6,7,8,9,10,11,12,13,14,15").split(",").map(Number), SEMS = +arg("--sems", 20);
const CFGS = arg("--cfg", "atual,b200,b150,b130,b200h,b150h,b130h").split(",");
const DIR = arg("--dir", path.join(require("os").tmpdir(), "medir-tetos"));
fs.mkdirSync(DIR, { recursive: true });
const fileOf = (c, s) => path.join(DIR, `${c}-${s}.json`);
const run = (seed, cfg) => new Promise(res => {
  const f = fileOf(cfg, seed);
  if (fs.existsSync(f)) return res();
  const t = Date.now(), c = require("child_process").spawn(process.execPath, [__filename, "--filho", String(seed), String(SEMS), f + ".tmp", cfg], { stdio: ["ignore", "ignore", "inherit"] });
  c.on("close", code => { if (code === 0) { fs.renameSync(f + ".tmp", f); console.error(`${cfg} seed ${seed}: ${Math.round((Date.now() - t) / 1000)} s`); } else console.error(`${cfg} seed ${seed} falhou (código ${code})`); res(); });
});
async function runAll(jobs) {
  const N = Math.max(1, require("os").cpus().length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(N, jobs.length) }, async () => { while (i < jobs.length) await run(...jobs[i++]); }));
}

const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const gini = a => { const v = [...a].sort((x, y) => x - y), n = v.length, s = v.reduce((x, y) => x + y, 0); if (!n || !s) return 0; let g = 0; v.forEach((x, i) => { g += (2 * (i + 1) - n - 1) * x; }); return g / (n * s); };
const T975 = n => [12.71, 4.30, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.20, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.10, 2.09, 2.09][n - 2] || 1.96;
const ci = a => { const v = a.filter(x => x != null && !isNaN(x)), n = v.length, m = avg(v); return n < 2 ? [m, NaN] : [m, T975(n) * Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1)) / Math.sqrt(n)]; };
const fx = (v, d) => isNaN(v) ? "-" : v.toFixed(d).replace(".", ",");
const LGS = ["eu", "ru", "cei", "nor", "br", "lat", "na", "apac"];
const LGN = { eu: "EPL", ru: "VLCS", cei: "SPL", nor: "NMCS", br: "CBCS", lat: "LLCS", na: "CSPL", apac: "PPL" };
const YEARS = [3, 5, 8, 10], WHY = ["rebaixado", "vaga_vendida", "teto", "dispensado", "recusou", "transferencia", "ciclo", "disband", "fechou", "desmonte", "emprestimo", "outro", "sempre_vpc"];
const GROUPS = [["queda", ["rebaixado", "vaga_vendida"]], ["teto", ["teto"]], ["dispensa", ["dispensado"]], ["recusa", ["recusou"]], ["ciclo", ["ciclo"]], ["disband", ["disband", "fechou"]], ["transf", ["transferencia", "emprestimo", "outro"]], ["desmonte", ["desmonte"]], ["nunca_vaga", ["sempre_vpc"]]];
const at = y => 2 * y - 1;   // fim do ano y = fim do semestre 2y-1

// Números de uma corrida, um por métrica.
function scalars(r) {
  const o = {}, N = r.snap.length;
  const drain = top => top.slice(0, 60).filter(x => SMALL.has(x.home) && BIG.has(x.lg)).length;
  o.drain0 = r.start ? drain(r.start) : NaN;
  for (const y of YEARS) {
    const s = r.snap[at(y)]; if (!s) continue;
    o["drain" + y] = drain(s.top);
    const v60 = s.top.slice(0, 60).filter(x => x.lg && !x.slot), v100 = s.top.filter(x => x.lg && !x.slot);
    o["vpc60_" + y] = v60.length; o["vpc100_" + y] = v100.length;
    for (const w of WHY) { o[`w60_${w}_${y}`] = v60.filter(x => x.why === w).length; o[`w100_${w}_${y}`] = v100.filter(x => x.why === w).length; }
  }
  // Motivo agrupado, média dos 20 semestres (queda: rebaixado ou vaga vendida; disband: disband ou org fechou).
  for (const n of [60, 100]) for (const g of GROUPS) o[`g${n}_${g[0]}`] = avg(r.snap.map(s => s.top.slice(0, n).filter(x => x.lg && !x.slot && g[1].includes(x.why)).length));
  // Origem da fuga (média dos 20 semestres): SPL, NMCS e as ligas fora da Europa.
  const dr = (s, f) => s.top.slice(0, 60).filter(x => SMALL.has(x.home) && BIG.has(x.lg) && f(x.home)).length;
  o.drSPL = avg(r.snap.map(s => dr(s, h => h === "cei"))); o.drNMCS = avg(r.snap.map(s => dr(s, h => h === "nor"))); o.drFora = avg(r.snap.map(s => dr(s, h => h !== "cei" && h !== "nor")));
  // Imports da EPL (média dos semestres) e onde jogam os nórdicos do top 60.
  o.eplImp = avg(r.snap.map(s => s.imp)); o.eplNor = avg(r.snap.map(s => s.impNor));
  for (const lg of LGS) o["nor_" + lg] = avg(r.snap.map(s => s.top.slice(0, 60).filter(x => x.home === "nor" && x.lg === lg).length));
  o.norVpc = avg(r.snap.map(s => s.top.slice(0, 60).filter(x => x.home === "nor" && x.lg && !x.slot).length));
  // Fuga no top 60, média de todos os semestres; e pelo top 100 em VPC, média de todos os semestres.
  o.drainAll = avg(r.snap.map(s => drain(s.top))); o.vpc60All = avg(r.snap.map(s => s.top.slice(0, 60).filter(x => x.lg && !x.slot).length));
  for (const y of [1, 5, 10]) { const s = r.snap[at(y)]; if (!s) continue; for (const lg of LGS) o[`cap_${lg}_${y}`] = s.caps[lg]; const v = LGS.map(lg => s.caps[lg]); o["ratio" + y] = Math.max(...v) / Math.min(...v); for (const [k, c] of Object.entries(s.pools)) o[`pool_${k}_${y}`] = c; }
  const ever = new Set(r.snap.flatMap(s => Object.entries(s.T).filter(([, x]) => x[0]).map(([id]) => id))), fin = {}, byLg = {};
  for (const F of r.finals) for (const [lg, id] of Object.entries(F)) { fin[id] = (fin[id] || 0) + 1; (byLg[lg] = byLg[lg] || new Set()).add(id); }
  o.gini = gini([...ever].map(id => fin[id] || 0));
  o.distFinals = avg(Object.values(byLg).map(s => s.size));
  for (const lg of LGS) o["fin_" + lg] = byLg[lg] ? byLg[lg].size : 0;
  o.distMajor = new Set(r.major.filter(Boolean).map(m => m.w).filter(Boolean)).size;
  o.top60slot = avg(r.snap.map(s => s.top.slice(0, 60).filter(x => x.slot).length));
  // Finanças: franquias com vaga em crise (por corrida), caixa negativo no fim do semestre (média de equipes), vendas.
  const slotIds = s => Object.entries(s.T).filter(([, x]) => x[0]).map(([id]) => id);
  o.crisis = r.turn.reduce((a, t, i) => a + t.crisis.filter(id => r.snap[i] && r.snap[i].T[id] && r.snap[i].T[id][0]).length, 0);
  o.crisisAll = r.turn.reduce((a, t) => a + t.crisis.length, 0);
  o.neg = avg(r.snap.map(s => slotIds(s).filter(id => s.T[id][2] < 0).length));
  o.negVpc = avg(r.snap.map(s => Object.values(s.T).filter(x => !x[0] && x[2] < 0).length));
  o.sales = r.turn.reduce((a, t) => a + t.sales, 0);
  o.promo = r.turn.reduce((a, t) => a + t.promo, 0);
  for (const lg of LGS) { const L = r.snap.flatMap(s => Object.values(s.T).filter(x => x[0] && x[1] === lg)); o["pay_" + lg] = avg(L.map(x => x[3] / x[4])); }
  o.payAll = avg(r.snap.flatMap(s => Object.values(s.T).filter(x => x[0]).map(x => x[3] / x[4])));
  o.overCap = avg(r.snap.flatMap(s => Object.values(s.T).filter(x => x[0]).map(x => x[3] > x[4] ? 1 : 0)));
  for (const lg of LGS) o["mpo_" + lg] = r.major.filter(Boolean).reduce((a, m) => a + m.po.filter(x => x === lg).length, 0);
  o.mpoSmall = LGS.filter(lg => SMALL.has(lg)).reduce((a, lg) => a + o["mpo_" + lg], 0);
  o.mpoFora = ["br", "lat", "na", "apac"].reduce((a, lg) => a + o["mpo_" + lg], 0);
  return o;
}

function report() {
  const P = s => console.log(s), by = {};
  const seedOf = {};
  for (const c of CFGS) { const L = SEEDS.filter(s => fs.existsSync(fileOf(c, s))); seedOf[c] = L; by[c] = L.map(s => scalars(JSON.parse(fs.readFileSync(fileOf(c, s), "utf8")))); }
  const cfgs = CFGS.filter(c => by[c].length);
  P(`Seeds: ${SEEDS.length} pedidas; corridas lidas por variante: ${cfgs.map(c => `${c} ${by[c].length}`).join(", ")}. ${SEMS} semestres.`);
  P("Valores: média entre seeds ± meia largura do IC 95% (t de Student).");
  const cell = (c, k, d) => { const [m, h] = ci(by[c].map(o => o[k])); return `${fx(m, d)} ± ${fx(h, d)}`; };
  const table = (title, cols) => {
    P(`\n### ${title}\n\n| Variante | ${cols.map(c => c[1]).join(" | ")} |\n|---|${cols.map(() => "---").join("|")}|`);
    for (const c of cfgs) P(`| ${c} | ${cols.map(([k, , d]) => cell(c, k, d)).join(" | ")} |`);
  };
  table("1. Fuga de talentos (top 60 de origem pequena na EPL ou VLCS)", [["drain0", "Ano 0", 1], ...YEARS.map(y => ["drain" + y, "Ano " + y, 1]), ["drainAll", "Média 20 sem.", 1]]);
  table("1b. Origem da fuga (média dos 20 semestres)", [["drSPL", "SPL", 1], ["drNMCS", "NMCS", 1], ["drFora", "CBCS, LLCS, CSPL e PPL", 1]]);
  table("1c. Imports na EPL (titulares não residentes, média dos semestres) e nórdicos titulares na EPL", [["eplImp", "Imports EPL", 1], ["eplNor", "Nórdicos titulares EPL", 1]]);
  table("1d. Nórdicos do top 60 por liga (média dos semestres)", [...LGS.map(lg => ["nor_" + lg, LGN[lg], 1]), ["norVpc", "No VPC", 1]]);
  table("2a. Top 60 em equipe sem vaga (VPC)", [...YEARS.map(y => ["vpc60_" + y, "Ano " + y, 1]), ["vpc60All", "Média 20 sem.", 1]]);
  table("2b. Top 100 em equipe sem vaga (VPC)", YEARS.map(y => ["vpc100_" + y, "Ano " + y, 1]));
  for (const n of [60, 100]) table(`2d. Top ${n} no VPC por motivo, média dos 20 semestres`, GROUPS.map(g => [`g${n}_${g[0]}`, g[0], 2]));
  for (const n of [60, 100]) for (const y of [5, 10]) table(`2c. Top ${n} no VPC no ano ${y}, por motivo`, WHY.map(w => [`w${n}_${w}_${y}`, w, 1]));
  // Tetos em mil.
  for (const c of cfgs) for (const o of by[c]) for (const k of Object.keys(o)) if (/^(cap|pool)_/.test(k)) o[k] = o[k] / 1000;
  for (const y of [1, 5, 10]) table(`3. Teto por liga no ano ${y} (mil)`, [...LGS.map(lg => [`cap_${lg}_${y}`, LGN[lg], 0]), ["ratio" + y, "máx/mín", 2]]);
  for (const y of [1, 10]) table(`3b. Teto do pool do VPC no ano ${y} (mil)`, ["eu", "ruc", "nor", "brl", "na", "apac"].map(k => [`pool_${k}_${y}`, k, 0]));
  table("4. Equilíbrio competitivo", [["distFinals", "Campeões distintos Finals/liga", 1], ["distMajor", "Campeões distintos Major", 1], ["gini", "Gini Finals", 2], ["top60slot", "Top 60 com vaga", 1]]);
  table("4b. Campeões distintos de Finals por liga (20 semestres)", LGS.map(lg => ["fin_" + lg, LGN[lg], 1]));
  table("5. Finanças", [["crisis", "Crises com vaga/10 anos", 1], ["crisisAll", "Crises (todas)/10 anos", 1], ["neg", "Caixa<0 com vaga (média/sem.)", 1], ["negVpc", "Caixa<0 VPC", 1], ["sales", "Vendas de vaga/10 anos", 1], ["promo", "Acessos pelo playoff", 1], ["payAll", "Folha/teto", 2], ["overCap", "Acima do teto (fração)", 2]]);
  table("5b. Folha/teto médio por liga (franquias com vaga)", LGS.map(lg => ["pay_" + lg, LGN[lg], 2]));
  table("6. Vagas nos playoffs do Major por liga (20 Majors, 8 vagas cada)", [...LGS.map(lg => ["mpo_" + lg, LGN[lg], 1]), ["mpoSmall", "6 pequenas", 1], ["mpoFora", "Fora da Europa", 1]]);
  // Diferença pareada (mesma seed) contra as regras atuais.
  if (by.atual) {
    const ks = [["drainAll", "Fuga média", 1], ["drain10", "Fuga ano 10", 1], ["vpc60All", "Top 60 no VPC (média)", 1], ["mpoSmall", "Vagas PO Major 6 pequenas", 1], ["distMajor", "Campeões Major", 1]];
    P(`\n### Diferença pareada contra atual (mesma seed)\n\n| Variante | ${ks.map(k => k[1]).join(" | ")} |\n|---|${ks.map(() => "---").join("|")}|`);
    for (const c of cfgs) if (c !== "atual") P(`| ${c} | ${ks.map(([k, , d]) => { const v = seedOf[c].filter(s => seedOf.atual.includes(s)).map(s => by[c][seedOf[c].indexOf(s)][k] - by.atual[seedOf.atual.indexOf(s)][k]); const [m, h] = ci(v); return `${fx(m, d)} ± ${fx(h, d)}`; }).join(" | ")} |`);
  }
  table("Resumo", [["drain5", "Fuga ano 5", 1], ["drain10", "Fuga ano 10", 1], ["drainAll", "Fuga média", 1], ["vpc60All", "Top 60 no VPC (média)", 1], ["vpc100_10", "Top 100 no VPC ano 10", 1], ["ratio10", "Teto máx/mín ano 10", 2], ["distMajor", "Campeões Major", 1], ["gini", "Gini Finals", 2], ["mpoSmall", "Vagas PO Major 6 pequenas", 1], ["payAll", "Folha/teto", 2]]);
}

(async () => {
  if (!process.argv.includes("--relatorio")) await runAll(CFGS.flatMap(c => SEEDS.map(s => [s, c])));
  report();
})();
