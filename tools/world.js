// Monta o banco inicial (db) a partir de data/, igual ao que a interface faz numa temporada nova.
const D = require("../js/data-node.js"), E = require("../js/core/engine.js"); E.setMaps(D.maps);
const MK = require("../js/core/market.js"); MK.setCountries(D.countries);
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
const born = n => (D.bio[n] && D.bio[n][1]) || 2000 + (E.hashStr(n) % 8);
function buildWorld() {
  const db = { players: {}, teams: {} };
  D.teams.forEach(t => {
    const id = slug(t.tag);
    const pids = t.players.map(([nick, role, igl, lvl, ov]) => { const pid = slug(nick); db.players[pid] = { id: pid, nick, role, igl, team: id, country: (D.bio[nick] || ["SE"])[0], born: born(nick), pa: Math.max(lvl + 4, D.potential[nick] || 0), attrs: E.genAttrs(lvl, role, igl, nick, ov) }; return pid; });
    db.teams[id] = { id, name: t.name, tag: t.tag, region: t.region, ...(t.orgless ? { orgless: true } : {}), vrsPts: t.vrsPts, color: t.color, maps: t.maps, players: pids };
  });
  D.freeAgents.forEach(([nick, role, igl, lvl, ov]) => { let id = slug(nick); while (db.players[id]) id += "-fa"; db.players[id] = { id, nick, role, igl, team: null, country: (D.bio[nick] || ["SE"])[0], born: born(nick), pa: Math.max(lvl + 6, D.potential[nick] || 0), attrs: E.genAttrs(lvl, role, igl, nick, ov) }; });
  for (const t of MK.franchiseTeams(db)) db.teams[t.id] = t;   // orgs da franquia: ativas, sem elenco
  for (const t of MK.reserveTeams(db)) db.teams[t.id] = t;   // orgs reservas, inativas
  return db;
}
module.exports = { buildWorld, D, E, MK, S: require("../js/core/season.js") };
