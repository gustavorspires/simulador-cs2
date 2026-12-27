// Medição do equilíbrio dentro das ligas da franquia (task 20). Só lê o jogo: não muda regra nenhuma.
// Uso: node tools/medir-equilibrio.js [--out arquivo.md] [--seeds 3,7,11] [--sems 20]
// Cada seed roda num processo filho em paralelo (--filho seed sems). Não entra no npm test.
require("./world.js");   // informa os países ao mercado (bigOf)
const base = require("../tests/fixtures/franquia-db.json");
const SNAP_YEARS = [1, 3, 5, 10];
const cats = ["premio", "cota", "patrocinio", "vendaJog", "vendaVaga", "investidor", "compras", "folha", "outras", "residual"];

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
  const seed = +process.argv[3], sems = +process.argv[4] || 20;
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia" }), db = st.db, Y0 = st.year;
  const SW = require("../js/core/rules.js").SEM_WEEKS;
  const out = { seed, bo: st.fr.bo, sems: [], snaps: {}, flows: {} };
  const seen = new WeakSet(), done = new Set(), startRank = {};
  const alive = id => { const t = db.teams[id]; return t && t.active !== false && !t.disbanded; };
  const ovrT = id => E.teamOvr(db.teams[id], db.players);
  for (const t of Object.values(db.teams)) for (const x of t.ledger || []) seen.add(x);
  const flow = (y, id) => { const F = out.flows[y] = out.flows[y] || {}; return F[id] = F[id] || Object.fromEntries(cats.map(c => [c, 0])); };
  let n = 0, sem = st.sem;
  while (n < sems) {
    // Antes da semana: caixa, patrocínio e folha de cada equipe (para separar o fluxo semanal do que vai ao ledger).
    const pre = {};
    for (const id of st.teams) { const t = db.teams[id]; if (t) pre[id] = { b: t.budget || 0, spon: t.spon || 0, pay: MK.payroll(db, t) }; }
    const yr = st.year - Y0 + 1;
    S.advanceWeek(st, db);
    for (const id of Object.keys(pre)) {
      const t = db.teams[id]; if (!t) continue;
      const F = flow(yr, id); let led = 0;
      for (const x of t.ledger || []) if (!seen.has(x)) { seen.add(x); F[catOf(x)] += x.amt; led += x.amt; }
      const d = (t.budget || 0) - pre[id].b, wk = (pre[id].spon - pre[id].pay) / SW;
      F.patrocinio += pre[id].spon / SW; F.folha -= pre[id].pay / SW; F.residual += d - led - wk;
    }
    // Força no começo do semestre (para a % de vitórias sem usar o resultado na definição de quem é topo).
    for (const e of st.events || []) if (e.tier === "liga" && e.kind === "liga" && !startRank[e.id]) startRank[e.id] = [...e.teams].sort((a, b) => ovrT(b) - ovrT(a));
    for (const po of st.events || []) {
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
        return { id, name: t.name, ovr: ovrT(id), pay: MK.payroll(db, t), money: t.budget || 0, spon: t.spon || 0, grand: !!t.capGrand,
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
  require("fs").writeFileSync(process.argv[5], JSON.stringify(out));   // arquivo: o stdout pode não esvaziar antes do exit
  process.exit(0);
}

// ---------- Pai: roda as seeds e monta as tabelas ----------
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const SEEDS = arg("--seeds", "3,7,11").split(",").map(Number), SEMS = +arg("--sems", 20), OUT = arg("--out", null);
const run = seed => new Promise(res => {
  const fs = require("fs"), f = require("path").join(require("os").tmpdir(), `medir-equilibrio-${process.pid}-${seed}.json`);
  const c = require("child_process").spawn(process.execPath, [__filename, "--filho", String(seed), String(SEMS), f], { stdio: ["ignore", "ignore", "inherit"] });
  c.on("close", code => { try { res(JSON.parse(fs.readFileSync(f, "utf8"))); fs.unlinkSync(f); } catch (e) { console.error(`seed ${seed} falhou (código ${code})`); res(null); } });
});
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const med = a => { const v = [...a].sort((x, y) => x - y), n = v.length; return n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : NaN; };
const sd = a => { const m = avg(a); return Math.sqrt(avg(a.map(x => (x - m) ** 2))); };
const k$ = v => isNaN(v) ? "-" : Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(2).replace(".", ",") + " mi" : Math.round(v / 1000) + " mil";
const f1 = v => isNaN(v) ? "-" : v.toFixed(1).replace(".", ",");
const pc = v => isNaN(v) ? "-" : Math.round(v * 100) + "%";
const gini = a => { const v = [...a].sort((x, y) => x - y), n = v.length, s = v.reduce((x, y) => x + y, 0); if (!n || !s) return 0; let g = 0; v.forEach((x, i) => { g += (2 * (i + 1) - n - 1) * x; }); return g / (n * s); };
const LGS = ["eu", "ru", "cei", "nor", "br", "lat", "na", "apac"];

(async () => {
  const t0 = Date.now(), R = (await Promise.all(SEEDS.map(run))).filter(Boolean);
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
        m.grand.push(T.filter(t => t.pay > cap).length); m.below.push(T.filter(t => t.pay < X.floor).length);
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
  line("times acima do teto (folha > teto), por liga", y => f1(A(y, "grand"))); line("times abaixo do piso, por liga", y => f1(A(y, "below")));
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
  P(``); P(`## Reproduzir`); P(``); P("```"); P(`node tools/medir-equilibrio.js --out ${OUT || "<arquivo.md>"}`); P(`node tools/medir-equilibrio.js --seeds 3,7,11 --sems 20   # só imprime`); P("```");
  const md = L.join("\n") + "\n";
  if (OUT) require("fs").writeFileSync(OUT, md);
  process.stdout.write(md);
})();
