// Tempo de simulação de um semestre (média de 3, semente 1). Uso: node tools/bench.js [--franquia [--sem-academia]]
const { buildWorld, S } = require("./world.js");
const fran = process.argv.includes("--franquia"), base = fran && require("../tests/fixtures/franquia-db.json");
const opts = { cenario: "franquia", ...(process.argv.includes("--sem-academia") ? { acad: false } : {}) };
const ts = [];
for (let i = 0; i < 3; i++) { const st = fran ? S.newSeason(base, 2027, 1, undefined, opts) : S.newSeason(buildWorld(), 2027, 1); const t0 = process.hrtime.bigint(); for (let w = 1; w <= 27; w++) S.advanceWeek(st, st.db); ts.push(Number(process.hrtime.bigint() - t0) / 1e9); }
console.log(`semestre: ${(ts.reduce((a, b) => a + b) / ts.length).toFixed(2)} s (${ts.map(t => t.toFixed(2)).join(", ")})`);
