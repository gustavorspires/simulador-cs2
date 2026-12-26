// Cenário franquia: tabelas das ligas e do Ascend, e a transformação da base (buildFranchise).
require("./world.js");   // informa os países ao mercado (bigOf)
const LG = require("../js/core/league.js"), base = require("../tests/fixtures/franquia-db.json");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("  FALHOU: " + m); fail++; } };
const g = LG.buildFranchise(base), T = Object.values(g.teams).filter(t => t.active !== false);
const inLg = lg => T.filter(t => t.lg === lg && t.slot).map(t => t.id).sort();
ok(T.filter(t => t.slot).length === 62, "62 vagas");
for (const lg of Object.keys(LG.FOUNDING)) ok(JSON.stringify(inLg(lg)) === JSON.stringify([...LG.FOUNDING[lg]].sort()), `fundadoras da ${lg}`);
ok(T.filter(t => !t.slot).length === 44, "44 orgs no Ascend");
ok(g.teams.f3.name === "PARIVISION" && g.teams.win.name === "1win" && g.teams.gods.name === "BC.Game" && g.teams.gmb.name === "BetBoom Team", "renomes");
ok(g.teams.faze.region === "Américas" && g.teams.depo.region === "Europa" && g.teams.sashi.region === "Europa", "regiões");
ok(["hellraisers", "avangar", "k23", "00nation"].every(id => g.teams[id] && g.teams[id].players.length === 0 && g.teams[id].lg), "orgs novas sem elenco");
ok(g.teams.bh.lg === "lat" && g.teams.monte.lg === "cei" && g.teams.nms.lg === "ru", "liga de cada org do Ascend");
ok(base.teams.f3.name === "FlipSid3 Tactics", "a base original não muda");
ok(LG.leagueOfCountry("BR") === "br" && LG.leagueOfCountry("RU") === "ru" && LG.leagueOfCountry("UA") === "cei" && LG.leagueOfCountry("DE") === "eu" && LG.leagueOfCountry("MN") === "apac", "liga por país");
// Temporada nova no cenário franquia.
{
  const { buildWorld, S } = require("./world.js");
  const st = S.newSeason(base, 2027, 5, undefined, { cenario: "franquia" }), db = st.db;
  ok(st.fr && Object.keys(st.fr.lg).length === 8, "estado da franquia");
  ok(st.teams.length === 106, `106 equipes ativas (${st.teams.length})`);
  ok(st.teams.every(id => db.teams[id].players.length === 5), "todas com 5 jogadores");
  ok(!st.scene, "sem estado do cenário do zero");
  const b2 = JSON.parse(JSON.stringify(base)); delete b2.teams.big;
  const s2 = S.newSeason(b2, 2027, 5, undefined, { cenario: "franquia" });
  ok(s2.fr.lg.eu.slots.length === 10 && s2.fr.lg.eu.slots.includes("gl") && !s2.fr.lg.eu.slots.includes("big"), "fundadora excluída: vaga para a 1ª do Ascend");
  const s3 = S.newSeason(buildWorld(), 2027, 5);
  ok(!s3.fr, "cenário atual sem franquia");
}
console.log(fail ? `franquia: ${fail} falha(s)` : "franquia: ok");
process.exit(fail ? 1 : 0);
