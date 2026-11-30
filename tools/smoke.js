// Teste rápido no Node: monta o banco a partir de data/, joga um semestre inteiro e confere o básico.
// Uso: node tools/smoke.js
const { buildWorld, S } = require("./world.js");
const db = buildWorld();
const t0 = Date.now(), st = S.newSeason(db, 2027, 1);
for (let w = 1; w <= 27; w++) S.advanceWeek(st, st.db);
const champs = st.history.length ? st.history[0].champions : [];
console.log(`semestre simulado em ${((Date.now() - t0) / 1000).toFixed(1)} s · ${champs.length} campeões · Major: ${st.history[0] && st.history[0].major} · ${(st.press || []).length} matérias`);
if (!champs.length) { console.error("Nenhum campeão: algo quebrou."); process.exit(1); }
