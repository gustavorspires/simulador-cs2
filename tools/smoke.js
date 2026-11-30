// Teste rápido no Node: monta o banco a partir de data/, joga um semestre inteiro e confere o básico.
// Uso: node tools/smoke.js
const D = require("../js/data-node.js"), E = require("../js/core/engine.js"); E.setMaps(D.maps);
const MK = require("../js/core/market.js"); MK.setCountries(D.countries);
const S = require("../js/core/season.js");
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
const born = n => (D.bio[n] && D.bio[n][1]) || 2000 + (E.hashStr(n) % 8);
const db = { players: {}, teams: {} };
D.teams.forEach(t => { const id = slug(t.tag); const pids = t.players.map(([nick, role, igl, lvl, ov]) => { const pid = slug(nick); db.players[pid] = { id: pid, nick, role, igl, team: id, country: (D.bio[nick] || ["SE"])[0], born: born(nick), pa: lvl + 4, attrs: E.genAttrs(lvl, role, igl, nick, ov) }; return pid; }); db.teams[id] = { id, name: t.name, tag: t.tag, region: t.region, vrsPts: t.vrsPts, color: t.color, maps: t.maps, players: pids }; });
D.freeAgents.forEach(([nick, role, igl, lvl, ov]) => { let id = slug(nick); while (db.players[id]) id += "-fa"; db.players[id] = { id, nick, role, igl, team: null, country: (D.bio[nick] || ["SE"])[0], born: born(nick), pa: lvl + 6, attrs: E.genAttrs(lvl, role, igl, nick, ov) }; });
const t0 = Date.now(), st = S.newSeason(db, 2027, 1);
for (let w = 1; w <= 27; w++) S.advanceWeek(st, st.db);
const champs = st.history.length ? st.history[0].champions : [];
console.log(`semestre simulado em ${((Date.now() - t0) / 1000).toFixed(1)} s · ${champs.length} campeões · Major: ${st.history[0] && st.history[0].major} · ${(st.press || []).length} matérias`);
if (!champs.length) { console.error("Nenhum campeão: algo quebrou."); process.exit(1); }
