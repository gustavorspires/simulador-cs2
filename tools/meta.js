// Mede o normal de cada número do meta (com o meta neutro) e quanto ele anda quando um eixo está forte. É daqui que saem
// as constantes NORM de js/core/meta.js. Uso: node tools/meta.js [semestres] [eixo=valor ...]
const { buildWorld, S } = require("./world.js"), ME = require("../js/core/meta.js"), RU = require("../js/core/rules.js");
const N = +process.argv[2] || 2, set = Object.fromEntries(process.argv.slice(3).map(a => a.split("=")).map(([k, v]) => [k, +v]));
for (const half of [12, 15]) {
  const rows = [], rules = RU.normalize({ match: { half }, world: { meta: true } });
  for (const seed of [1, 2]) {
    const st = S.newSeason(buildWorld(), 2027, seed, rules);
    ME.init(st); for (const a of ME.AXES) st.meta.x[a] = set[a] || 0; st.meta.log = [{ id: 0, x: { ...st.meta.x } }];
    st.meta.patch = st.meta.flow = 1e9;   // nada muda durante a medição
    for (let i = 0; i < N * 27; i++) { S.advanceWeek(st, st.db); if (st.meta.cnt.n >= 600) { rows.push(ME.numbers(st.meta.cnt)); st.meta.cnt = ME.blank(); } }
  }
  const m = a => rows.reduce((x, r) => x + r[a], 0) / rows.length, sd = a => Math.sqrt(rows.reduce((x, r) => x + (r[a] - m(a)) ** 2, 0) / rows.length);
  console.log(`MR${half}, ${rows.length} janelas de 600 mapas ou mais`); for (const a of ME.AXES) console.log("  " + a.padEnd(10), m(a).toFixed(4), "±", sd(a).toFixed(4));
}
