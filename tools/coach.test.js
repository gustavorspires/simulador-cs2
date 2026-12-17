// Técnicos (fase 1): um por equipe no cenário atual, nenhum no começo do zero, contratação pela época, ex-jogadores,
// saves antigos e sorteio reproduzível. Ver docs/TECNICOS.md.
const { buildWorld, S } = require("./world.js");
const CO = require("../js/core/coach.js"), MK = require("../js/core/market.js");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("  FALHOU: " + m); fail++; } };
const st = S.newSeason(buildWorld(), 2027, 11), db = st.db;
const live = st.teams.map(id => db.teams[id]).filter(t => !t.disbanded && t.players.length === 5);
ok(live.every(t => t.coach && db.coaches[t.coach].team === t.id), "cenário atual: toda equipe começa com técnico");
const real = new Set(Object.values(db.players).map(p => p.nick.toLowerCase()));
ok(Object.values(db.coaches).every(c => c.src === "novo" && !real.has(c.nick.toLowerCase())), "técnicos gerados, com nick que nenhum jogador usa");
ok(Object.values(db.coaches).every(c => CO.ATTRS.every(k => c.attrs[k] >= 35 && c.attrs[k] <= 95)), "notas entre 35 e 95");
ok(live.every(t => CO.fits(st, db, t, db.coaches[t.coach])), "técnico fala a língua do elenco da maioria");
const top = MK.rankPct ? live.slice().sort((a, b) => S.rankList(st, db).indexOf(a.id) - S.rankList(st, db).indexOf(b.id)) : live;
const avg = l => l.reduce((a, t) => a + CO.ovr(db.coaches[t.coach]), 0) / l.length;
ok(avg(top.slice(0, 15)) > avg(top.slice(-15)), `equipe forte tem técnico melhor (${avg(top.slice(0, 15)).toFixed(1)} contra ${avg(top.slice(-15)).toFixed(1)})`);
const st2 = S.newSeason(buildWorld(), 2027, 11);
ok(JSON.stringify(st2.db.coaches) === JSON.stringify(db.coaches), "mesma semente, mesmos técnicos");
// Ex-jogador: IGL de leitura alta vira técnico com leitura alta.
const p = Object.values(db.players).find(x => x.igl), c = CO.fromPlayer(st, db, p);
ok(c.src === "ex" && c.pid === p.id && p.coach === c.id && c.country === p.country, "ex-jogador guarda o vínculo e o país");
ok(c.attrs.read >= 50, `IGL lê o jogo (${c.attrs.read})`);
// Save sem técnicos ganha os seus.
const sv = JSON.parse(JSON.stringify(st)); delete sv.db.coaches; for (const t of Object.values(sv.db.teams)) delete t.coach;
S.ensureWorld(sv, buildWorld());
ok(sv.teams.every(id => !sv.db.teams[id] || sv.db.teams[id].disbanded || sv.db.teams[id].players.length < 5 || sv.db.teams[id].coach), "save antigo ganha técnicos");
// Cenário do zero: ninguém em 2001; com a cena profissional, quem treina é do país da equipe enquanto o mercado é fechado.
const z = S.newSeason(buildWorld(), 2001, 5, undefined, { cenario: "zero" }), zd = z.db;
ok(Object.keys(zd.coaches).length === 0 && z.teams.every(id => !zd.teams[id].coach), "cenário do zero começa sem técnicos");
CO.windowStep(z, zd, null);
ok(Object.keys(zd.coaches).length === 0, "com cena amadora, ninguém contrata");
for (const r of Object.values(z.scene.regions)) r.prof = 6;
z.scene.open = z.scene.open || {};
CO.windowStep(z, zd, null);
const hired = z.teams.map(id => zd.teams[id]).filter(t => t.coach);
ok(hired.length >= z.teams.length * 0.9, `cena profissional: quase todas contratam (${hired.length} de ${z.teams.length})`);
const same = hired.filter(t => MK.hireScope(z, t) === 0 && MK.homeCountry(zd, t));
ok(same.every(t => zd.coaches[t.coach].country === MK.homeCountry(zd, t)), `mercado fechado: técnico do país da equipe (${same.length} equipes)`);
// Equipe que fecha libera o técnico.
const t0 = hired[0], c0 = zd.coaches[t0.coach]; t0.disbanded = true;
CO.windowStep(z, zd, null);
ok(!c0.team && c0.hist[c0.hist.length - 1].k === "sai", "equipe fechou: técnico fica livre");
// Títulos: só tier 1 e Major, e só enquanto ele estava lá.
const cc = { hist: [{ y: 2027, s: 2, k: "contrata", team: "x" }, { y: 2028, s: 2, k: "sai", team: "x" }] };
const tst = { titles: { x: [{ y: 2027, s: 1, tier: "t1", name: "a" }, { y: 2028, s: 1, tier: "major", name: "b" }, { y: 2028, s: 1, tier: "t2", name: "c" }, { y: 2029, s: 1, tier: "t1", name: "d" }] } };
ok(CO.titlesOf(tst, cc).map(x => x.name).join() === "b", "títulos contam só o período dele");
console.log(fail ? `coach: ${fail} falha(s)` : "coach: ok"); process.exit(fail ? 1 : 0);
