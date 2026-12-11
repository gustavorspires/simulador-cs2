// A lógica do worker (js/core/simrun.js) dá o mesmo estado que avançar semana a semana, inclusive retomando no meio da semana.
const { buildWorld, S } = require("./world.js");
const R = require("../js/core/simrun.js");
let fail = 0; const ok = (c, m) => { console.log((c ? "  ok: " : "  FALHOU: ") + m); if (!c) fail++; };
const base = S.newSeason(buildWorld(), 2027, 4242);
const ref = JSON.parse(JSON.stringify(base)); for (let w = 1; w <= 26; w++) S.advanceWeek(ref, ref.db);
const refJ = JSON.stringify(ref);
const a = JSON.parse(JSON.stringify(base)); R.run(S, a, { mode: "semester" });
ok(JSON.stringify(a) === refJ, "semestre a partir do zero = advanceWeek x26");
for (const c of [0, 3]) {
  const live = JSON.parse(JSON.stringify(base)); const snap = JSON.stringify(live);
  const g = S.weekGen(live, live.db); let n = 0; while (n < c) { const r = g.next(); if (r.value && r.value.type === "played") n++; }
  const b = JSON.parse(snap); R.run(S, b, { mode: "semester", live: true, cursor: c });
  ok(JSON.stringify(b) === refJ, `semestre retomando com cursor ${c} = referência`);
}
const w = JSON.parse(JSON.stringify(base)); R.run(S, w, { mode: "week" });
ok(w.week === 2, "modo semana avança uma semana");
const e = JSON.parse(JSON.stringify(base)); R.run(S, e, { mode: "event" });
ok(e.events.some(x => x.status === "done" && x.tier !== "qual"), "modo torneio para quando um torneio termina");
const end = JSON.parse(refJ); const res = R.run(S, end, { mode: "week" });
ok(!!res.ended && end.week === 0, "na semana 27 encerra o semestre, devolve o resumo e para na semana 0");
const done0 = end.events.filter(x => x.status === "done").length; R.run(S, end, { mode: "week" });
ok(end.week === 1 && end.events.filter(x => x.status === "done").length === done0, "semana 0 avança para a 1 sem jogos");
process.exit(fail ? 1 : 0);
