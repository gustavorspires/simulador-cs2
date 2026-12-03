// Estudo de rankings: grava um save longo com tudo que os métodos precisam e, no meio e no fim de cada semestre,
// mede a força real dos times (gabarito) simulando o top 48 entre si.
// Uso: node tools/rank-study/record.js <semestres> <pasta>   (continua de onde parou)
const fs = require("fs"), path = require("path");
const { buildWorld, S, E, MK } = require("../world.js");
const CH = require("../../js/core/chem.js");
const sems = +process.argv[2] || 1, dir = process.argv[3] || "/tmp/rank-study";
fs.mkdirSync(dir, { recursive: true });
const F = path.join(dir, "state.json"), R = path.join(dir, "rec.json");
let st, W, rec;
if (fs.existsSync(F)) { st = JSON.parse(fs.readFileSync(F, "utf8")); W = st.db; rec = JSON.parse(fs.readFileSync(R, "utf8")); }
else { st = S.newSeason(buildWorld(), 2027, 7); W = st.db; rec = { weeks: [], series: [], log: [], truth: [] }; }
const absW = (y, s, w) => (y * 2 + s - 1) * 26 + w;
const PAIR_N = 8, TOP = 48;

function complete() { return st.teams.filter(id => W.teams[id] && !W.teams[id].disbanded && W.teams[id].players.length >= 5); }

// Força real: chance média de vencer uma MD3 (veto, mapas, entrosamento, função e moral do momento; sem desgaste)
// contra cada um dos outros 47 melhores pelo ELO.
function truth(aw) {
  const ids = complete().sort((a, b) => st.elo[b] - st.elo[a]).slice(0, TOP), pool = st.pool || E.defaultPool();
  const pl = MK.moraleView(W.players, ids.flatMap(id => W.teams[id].players));
  const T = {}, mod = {};
  for (const id of ids) {
    const t = W.teams[id];
    T[id] = { ...t, maps: CH.mapsOf(W, t, pool) };
    mod[id] = CH.chemMod(CH.chem(W, t)) - 0.12 * t.players.filter(p => W.players[p] && W.players[p].roleAdapt).length;
  }
  const win = {}; ids.forEach(id => win[id] = 0);
  let k = 0;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) for (let r = 0; r < PAIR_N; r++) {
    const a = ids[i], b = ids[j], seed = (aw * 1000003 + (k++)) >>> 0, rng = E.rngFrom(seed);
    const plan = E.seriesMaps(E.autoVeto([T[a], T[b]], 3, rng, pool), [T[a], T[b]], rng);
    const res = E.simulateSeries(T[a], T[b], pl, plan, { seed, mods: [mod[a], mod[b]], lite: true });
    if (res.wins[0] > res.wins[1]) win[a]++; else win[b]++;
  }
  const den = (ids.length - 1) * PAIR_N;
  return { aw, ids, p: Object.fromEntries(ids.map(id => [id, Math.round(win[id] / den * 10000) / 10000])) };
}

const logged = new Set(rec.log.map(x => x.ev + "|" + x.t));
for (let k = 0; k < sems; k++) {
  while (st.week <= 26) {
    const w = st.week, aw = absW(st.year, st.sem, w);
    S.advanceWeek(st, W);
    for (const e of st.events) {
      for (const c of e.series || []) if (c.wk === w && c.maps && c.maps.length && c.w[0] !== c.w[1])
        rec.series.push({ aw, a: c.a, b: c.b, w: c.w, m: c.maps.map(m => m.s), tier: e.tier, lan: e.tier !== "qual" ? 1 : 0,
          ra: (W.teams[c.a] || { players: [] }).players.slice(0, 5), rb: (W.teams[c.b] || { players: [] }).players.slice(0, 5) });
      if (e.status === "done" && e.order && e.order.length) {
        const fs2 = (() => { const el = e.order.map(id => st.elo[id] || 1300).sort((x, y) => y - x).slice(0, 8); return el.reduce((a, b) => a + b, 0) / el.length; })();
        e.order.forEach((id, i) => {
          const key = `${st.year}-${st.sem}-${e.id}|${id}`; if (logged.has(key)) return; logged.add(key);
          const lab = e.place && e.place[id], n = lab && /^(\d+)/.exec(lab);
          rec.log.push({ ev: `${st.year}-${st.sem}-${e.id}`, t: id, aw, tier: e.tier, pl: n ? +n[1] : i + 1, n: e.order.length, field: Math.round(fs2), prize: (e.prizes || {})[id] || 0,
            ro: (W.teams[id] || { players: [] }).players.slice(0, 5) });
        });
      }
    }
    const teams = {}; for (const id of complete()) teams[id] = W.teams[id].players.slice(0, 5);
    rec.weeks.push({ aw, y: st.year, s: st.sem, w, teams, elo: Object.fromEntries(Object.keys(teams).map(id => [id, st.elo[id]])), region: Object.fromEntries(Object.keys(teams).map(id => [id, S.regionOf(W.teams[id])])) });
    if (w === 13 || w === 26) { const t0 = Date.now(); rec.truth.push(truth(aw)); console.log(`gabarito ${st.year}.${st.sem} semana ${w} (${Math.round((Date.now() - t0) / 1000)} s)`); }
  }
  S.endSemester(st, W);
  console.log("fim", st.year, st.sem, "séries", rec.series.length, "colocações", rec.log.length);
}
fs.writeFileSync(F, JSON.stringify(st)); fs.writeFileSync(R, JSON.stringify(rec));
