// Regras da temporada (js/core/rules.js): receitas, validação e semestres inteiros com regras fora do padrão.
// Cada configuração joga um semestre e confere: todo evento termina com campeão, os placares seguem o MR escolhido, a
// reconstrução do box score bate com o placar guardado e a tela de chaves mostra toda série uma vez.
const { buildWorld, S } = require("./world.js");
const RU = require("../js/core/rules.js");
const F = require("../js/ui/formats.js");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("  FALHOU: " + m); fail++; } };
const P = id => RU.clone(RU.PRESETS.evento.find(x => x.id === id).r), PM = id => RU.clone(RU.PRESETS.major.find(x => x.id === id).r);

// ---------- receitas ----------
for (const g of [...RU.PRESETS.evento, ...RU.PRESETS.major]) if (g.r) ok(!RU.validate(g.r).length, `modelo ${g.id} válido: ${RU.validate(g.r).join(" ")}`);
ok(RU.validate({ stages: [{ type: "gsl", n: 10, bo: 3 }], po: { n: 4, bo: 3, final: 3 } }).some(x => /múltiplo de 4/.test(x)), "GSL com 10 equipes é recusado");
ok(RU.validate({ stages: [{ type: "suico", n: 16, bo: "misto" }], po: { n: 4, bo: 3, final: 3 } }).some(x => /avançam 8/.test(x)), "playoffs que não batem com quem avança são recusados");
ok(RU.validate({ stages: [{ type: "suico", n: 16, bo: 3 }, { type: "suico", n: 16, bo: 3, inv: 4 }], po: { n: 8, bo: 3, final: 3 } }).some(x => /chegam 8/.test(x)), "fase seguinte com conta errada é recusada");
ok(RU.sizeOf(RU.MAJOR_DEFAULT) === 32 && RU.sizeOf(P("mata16")) === 16, "tamanho do evento");
const N = RU.normalize({ match: { half: 99, otHalf: 4, decider: "x" }, world: { balance: "nada", bench: -2 }, formats: { t1: { stages: [{ type: "gsl", n: 6 }], po: { n: 2 } } } });
ok(N.match.half === 16 && N.match.otHalf === 3 && N.match.decider === "veto" && N.world.balance === "realista" && N.world.bench === 0 && N.formats.t1 === null, "normalize corrige valores fora do lugar");
ok(RU.matchRules(null).otMoney === 12500 && RU.matchRules({ match: { half: 15 } }).otMoney === 10000, "dinheiro da prorrogação no automático");
ok(S.blocksOf(7).join() === "0,1,2,3,4,5,6" && S.blocksOf(4).join() === "0,2,4,6" && S.blocksOf(1).join() === "3" && !S.blocksOf(0).length, "blocos espalhados no semestre");
ok(JSON.stringify(S.scaleQ(S.BQ.t1, 24)) === JSON.stringify({ inv: 18, slots: { "Américas": 2, "Ásia": 1, "Europa": 3 }, size: { "Américas": 8, "Ásia": 8, "Europa": 16 } }), "convites e vagas proporcionais ao tamanho");

// ---------- semestres ----------
const CONFIGS = {
  A: { match: { half: 15, otHalf: 6, decider: "sorteio" }, maps: { pool: ["mirage", "ancient", "cache", "nuke", "anubis", "inferno", "dust2", "train", "overpass"], rotate: false },
    formats: { t1: P("gsl"), t2: P("liga"), t3: P("mata16"), major: PM("classico"), t4: { bo: 3, po: 4, poBo: 3, final: 5 }, qual: { bo: 3, last: 5 } },
    calendar: { t1: 4, t2: 3, t3: 7, t4: 2, majors: 2 },
    world: { incidents: 0, fatigue: false, growth: 0, balance: "zebras", prize: 2, share: "topo", draw: "aleatorio", rankWindow: 13, bench: 1 } },
  B: { match: { half: 9 }, maps: { pool: ["mirage", "ancient", "nuke", "inferno", "dust2"] },
    formats: { t1: { stages: [{ type: "suico", n: 16, bo: 1, inv: 0 }, { type: "gsl", n: 16, bo: 3, inv: 8 }], po: { n: 8, bo: 3, final: 5 } },
      t2: { stages: [{ type: "dupla", n: 16, bo: 1, adv: 4, inv: 0 }], po: { n: 8, bo: 3, final: 3 } },
      t3: { stages: [{ type: "pontos", n: 16, g: 4, adv: 2, bo: 1, inv: 0 }], po: { n: 8, bo: 1, final: 3 } }, major: PM("uma") },
    calendar: { t1: 3, t2: 2, t3: 2, t4: 0, majors: 1 } },
  C: { formats: { t1: P("mata8"), major: PM("gsl") }, major: { rmr: false }, calendar: { t1: 2, t2: 1, t3: 1, t4: 1, majors: 2 } },
  D: { formats: { t2: { stages: [{ type: "pontos", n: 8, g: 8, adv: 1, bo: 3, inv: 0 }], po: { n: 0, bo: 3, final: 3 } }, major: PM("duas") }, major: { slots: { "Europa": 10, "Américas": 4, "Ásia": 2 } }, calendar: { t1: 1, t2: 2, t3: 0, t4: 0, majors: 2 } }
};
const isScore = (sc, H, ot) => { const hi = Math.max(...sc), lo = Math.min(...sc); return hi === H + 1 ? lo <= H : hi > H + 1 && (hi - H - 1) % ot === 0 && hi - lo >= 2 && hi - lo <= ot + 1; };
const all = L => L.sections.flatMap(s => [...(s.lanes || []).flatMap(l => l.cols.flatMap(c => c.matches)), ...(s.swiss ? s.swiss.rounds.flatMap(r => r.pools.flatMap(p => p.matches)) : []), ...(s.list || [])]);
for (const [name, cfg] of Object.entries(CONFIGS)) {
  const t0 = Date.now(), st = S.newSeason(buildWorld(), 2027, 11, cfg), RL = S.R(st), H = RL.match.half, ot = RL.match.otHalf;
  if (cfg.maps && cfg.maps.pool) ok(JSON.stringify(st.pool) === JSON.stringify(cfg.maps.pool), `${name}: pool inicial das regras`);
  const ovr0 = name === "A" ? Object.values(st.db.players).slice(0, 50).map(p => JSON.stringify(p.a)).join() : null;
  try { for (let w = 1; w <= 26; w++) S.advanceWeek(st, st.db); } catch (err) { ok(false, `${name}: semestre quebrou: ${err.stack.split("\n").slice(0, 3).join(" | ")}`); continue; }
  const evs = st.events;
  const count = t => evs.filter(e => e.tier === t).length;
  ok(count("t1") === RL.calendar.t1 && count("t2") === RL.calendar.t2 && count("t3") === RL.calendar.t3 && count("t4") === RL.calendar.t4, `${name}: eventos por tier seguem o calendário (${["t1", "t2", "t3", "t4"].map(count).join("/")})`);
  ok(count("major") === (RL.calendar.majors === 2 ? 1 : 0), `${name}: Major no 1º semestre conforme o calendário`);
  ok(!RL.major.rmr ? !count("rmr") : true, `${name}: sem RMRs quando desligados`);
  for (const e of evs) {
    const tag = `${name} ${e.id} ${e.tier}/${e.kind}`;
    if (e.tier === "rmr") ok(e.status === "done" && e.qualified && e.qualified.length === e.slots, `${tag}: RMR fechou as ${e.slots} vagas`);
    else if (e.tier !== "qual") ok(e.status === "done" && !!e.winner, `${tag}: terminou com campeão (${e.status})`);
    if (e.fmt && ["t1", "t2", "t3", "major"].includes(e.tier)) ok(e.teams.length >= RU.sizeOf(e.fmt) || e.tier === "major", `${tag}: ${e.teams.length} equipes para ${RU.sizeOf(e.fmt)} vagas`);
    for (const c of e.series) for (const m of c.maps) if (!isScore(m.s, H, ot)) { ok(false, `${tag}: placar ${m.s.join("-")} fora do MR${H} com prorrogação MR${ot}`); break; }
    if (e.series.length && e.tier !== "qual") {
      const L = F.layoutEvent(e, st), seen = new Map();
      for (const m of all(L)) if (m.series != null) seen.set(m.series, (seen.get(m.series) || 0) + 1);
      ok(e.series.every((c, i) => seen.get(i) === 1), `${tag}: toda série aparece uma vez na tela (${seen.size}/${e.series.length})`);
      ok(!L.sections.some(s => /^(Outros jogos|Jogos)$/.test(s.title)), `${tag}: nenhum jogo na lista genérica`);
    }
  }
  // Reconstrução do box score: algumas séries de cada tier.
  let n = 0, good = 0;
  for (const e of evs) for (const c of e.series.slice(0, 2)) { const r = S.rebuildSeries(st, st.db, c); n++; if (r && r.matchesStored) good++; }
  ok(n > 0 && good === n, `${name}: reconstrução bate com o placar guardado (${good}/${n})`);
  const pools = new Set(evs.flatMap(e => e.series.flatMap(c => c.maps.map(m => m.m))));
  ok([...pools].every(m => st.pool.includes(m)), `${name}: só se joga mapa da pool`);
  if (name === "A") {
    ok(evs.filter(e => e.tier === "major").every(e => e.prize === 4000000), "A: premiação dobrada");
    ok(Object.values(st.fatigue).every(f => f === 0), "A: sem desgaste");
    ok(!st.news.some(x => x.kind === "imprevisto"), "A: sem imprevistos");
    ok(Object.values(st.db.players).slice(0, 50).map(p => JSON.stringify(p.a)).join() === ovr0, "A: evolução congelada");
    ok(evs.some(e => e.series.some(c => c.rl && c.rl.half === 15 && c.sk === 0.13)), "A: séries guardam regras e equilíbrio");
    // Regras novas na virada: formato do tier 1 e pool mudam; MR continua.
    st.rulesNext = { ...RU.clone(st.rules), formats: { ...RU.clone(st.rules.formats), t1: P("suico") }, maps: { pool: ["mirage", "ancient", "cache", "nuke", "vertigo"], rotate: true }, match: { half: 12 } };
    S.advanceWeek(st, st.db);
    ok(st.sem === 2 && !st.rulesNext && S.R(st).match.half === 15, "A: virada aplica as regras novas e mantém o MR");
    ok(st.pool.join() === "mirage,ancient,cache,nuke,vertigo", `A: pool nova na virada (${st.pool.join()})`);
    ok(st.events.filter(e => e.tier === "t1").every(e => e.kind === "custom" && e.fmt.stages[0].type === "suico"), "A: tier 1 com a receita nova");
  }
  if (name === "D") {
    const t2 = evs.find(e => e.tier === "t2"), o = t2.stages[0].order;
    ok(t2.winner === o[0] && t2.place[o[2]] === "3º", "D: liga sem playoffs: a tabela decide e dá colocação exata");
    ok(evs.filter(e => e.tier === "rmr").map(e => e.slots).join() === "4,2,8", `D: vagas dos RMRs limitadas a meia chave (${evs.filter(e => e.tier === "rmr").map(e => e.slots).join()})`);
  }
  if (name === "B") ok(evs.some(e => e.tier === "t1" && e.stages && e.stages.length === 2 && e.stages[1].groups.length === 4), "B: tier 1 em duas fases (suíço e GSL)");
  console.log(`  ${name}: ${evs.length} eventos, ${evs.reduce((a, e) => a + e.series.length, 0)} séries, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
console.log(fail ? `regras: ${fail} falha(s)` : "regras: ok");
process.exit(fail ? 1 : 0);
