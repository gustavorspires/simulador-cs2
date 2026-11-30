// Referência do motor: joga dois semestres em três sementes e compara com tests/golden/. Uso: node tools/golden.js [--record]
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { buildWorld, S } = require("./world.js");
const SEEDS = [1, 7, 42], REC = process.argv.includes("--record");
const file = s => path.join(__dirname, "..", "tests", "golden", `seed-${s}.json`);
function summary(seed) {
  const st = S.newSeason(buildWorld(), 2027, seed), out = { seed, sem: [] };
  for (let k = 0; k < 2; k++) {
    for (let w = 1; w <= 27; w++) S.advanceWeek(st, st.db);
    const h = st.history[st.history.length - 1];
    out.sem.push({ champions: h.champions.map(c => [c.name, c.winner]), ranking: h.ranking.map(r => [r.id, r.elo]) });
  }
  out.events = st.events.map(e => ({ id: e.id, winner: e.winner || null, series: e.series.map(c => [c.a, c.b, c.w]) }));
  out.elo = st.elo; out.top20 = S.rankList(st, st.db).slice(0, 20);
  out.press = (st.press || []).map(a => a.title);
  out.hash = crypto.createHash("sha1").update(JSON.stringify(st)).digest("hex");
  return out;
}
function firstDiff(a, b, p = "") {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (typeof a !== "object" || a === null || typeof b !== "object" || b === null) return `${p}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`;
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = firstDiff(a[k], b[k], `${p}.${k}`); if (d) return d; }
  return p;
}
let ok = 0;
for (const s of SEEDS) {
  const cur = summary(s);
  if (REC) { fs.writeFileSync(file(s), JSON.stringify(cur)); console.log("gravado", file(s)); ok++; continue; }
  if (!fs.existsSync(file(s))) { console.log(`seed ${s}: sem referência (rode --record)`); continue; }
  const ref = JSON.parse(fs.readFileSync(file(s)));
  const { hash: h1, ...a } = ref, { hash: h2, ...b } = cur;
  const d = firstDiff(a, b);
  if (d) console.log(`seed ${s}: DIVERGE em ${d.slice(0, 300)}`);
  else if (h1 !== h2) console.log(`seed ${s}: resultados iguais, mas o estado completo difere (hash)`);
  else ok++;
}
console.log(`golden: ${ok}/${SEEDS.length} ${REC ? "gravados" : "idênticos"}`);
process.exit(ok === SEEDS.length ? 0 : 1);
