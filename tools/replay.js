// Determinismo da semana: jogar do snapshot de início de semana dá o mesmo estado que jogar direto.
const { buildWorld, S } = require("./world.js");
const st = S.newSeason(buildWorld(), 2027, 7);
for (let i = 0; i < 3; i++) S.advanceWeek(st, st.db);
const snap = JSON.stringify(st);
const g = S.weekGen(st, st.db); let played = 0, kinds = {}, r;
while (played < 9) { r = g.next(); if (r.done) break; kinds[r.value.type] = (kinds[r.value.type] || 0) + 1; if (r.value.type === "played") played++; }
const mid = JSON.stringify(st);
const st2 = JSON.parse(snap); const g2 = S.weekGen(st2, st2.db); let p2 = 0;
while (p2 < played) { const x = g2.next(); if (x.done) break; if (x.value.type === "played") p2++; }
const a = JSON.stringify(st2) === mid;
console.log("replay identical:", a, kinds);
let n; do { n = g.next(); } while (!n.done); do { n = g2.next(); } while (!n.done);
const b = JSON.stringify(st) === JSON.stringify(st2);
console.log("full week identical:", b, "week now", st.week);
process.exit(a && b && played === 9 ? 0 : 1);
