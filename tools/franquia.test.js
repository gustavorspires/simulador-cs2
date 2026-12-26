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
  // Virada do semestre: a franquia não recria orgs do mercado (addFranchise) que faltam na base.
  const b4 = JSON.parse(JSON.stringify(base)); delete b4.teams.complexity;
  const s4 = S.newSeason(b4, 2027, 5, undefined, { cenario: "franquia" });
  while (s4.sem === 1) S.advanceWeek(s4, s4.db);
  ok(!Object.values(s4.db.teams).some(t => t.name === "Complexity"), "org excluída não volta na virada");
  ok(s4.teams.every(id => s4.db.teams[id] && s4.db.teams[id].lg), "toda equipe ativa tem liga depois da virada");
}
// Imports e residência.
{
  const { S } = require("./world.js");
  const h = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia" }), hb = h.db, fur = hb.teams.fur;
  ok(LG.importCount(hb, fur) === 2, "FURIA: 2 imports (KZ e LV)");
  const ru = Object.values(hb.players).find(p => !p.team && p.country === "RU");
  const br = fur.players.filter(id => hb.players[id].country === "BR"), fora = fur.players.filter(id => hb.players[id].country !== "BR");
  ok(!LG.importsOk(hb, fur, [...br.slice(0, 2), ru.id, ...fora]), "trocar um brasileiro por um russo gera o 3º import e é recusado");
  ok(LG.importCount(hb, hb.teams.navi) === 3 && LG.importsOk(hb, hb.teams.navi, hb.teams.navi.players), "NaVi em transição mantém o elenco");
  const pl = hb.players[fur.players.find(id => hb.players[id].country === "KZ")]; pl.res = { br: 4 }; ok(LG.resident(pl, "br"), "4 semestres viram residência");
  ok(LG.resident({ country: "DK" }, "nor") && LG.resident({ country: "DK" }, "eu") && !LG.resident({ country: "RU" }, "eu") && !LG.resident({ country: "UA" }, "eu"), "nórdico é residente da nor e da eu; russo e ucraniano não são da eu");
  ok(LG.resident({ country: "MN" }, "apac") && !LG.resident({ country: "KZ" }, "apac") && !LG.resident({ country: "BR" }, "na"), "regra da apac e listas");
  // Review Focus 4 (imports): gestor tentando o 3º import
  pl.res = {};
  const antes = JSON.stringify(fur);
  h.gm = { teams: { fur: {} } }; const r = S.MK.GM.offer(h, hb, "fur", ru.id, { fee: 0, sal: 10000, len: 2 }, S.CTX);
  ok(r && r.ok === false && /import/i.test(r.msg), "gestor: 3º import recusado com mensagem");
  ok(JSON.stringify(fur) === antes && !ru.team, "gestor: recusa não muda nada");
  // Residência: um semestre por titular ou reserva de equipe com liga.
  const k = hb.players[fur.players[0]], n0 = (k.res || {}).br || 0;
  LG.residency(h, hb);
  ok(k.res.br === n0 + 1 && !ru.res, "residência soma 1 semestre na liga da equipe");
  LG.residency(h, hb);
  ok(k.res.br === n0 + 1, "residência só uma vez por semestre");
  const s0 = { teams: [] }; LG.residency(s0, hb); ok(k.res.br === n0 + 1, "sem st.fr, residência não roda");
}
console.log(fail ? `franquia: ${fail} falha(s)` : "franquia: ok");
process.exit(fail ? 1 : 0);
