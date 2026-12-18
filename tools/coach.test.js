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
const hired = z.teams.map(id => zd.teams[id]).filter(t => t.coach), withOrg = z.teams.filter(id => !zd.teams[id].orgless);
ok(hired.length >= withOrg.length * 0.9 && hired.every(t => !t.orgless), `cena profissional: quase todas as que têm organização contratam (${hired.length} de ${withOrg.length}); sem organização, nenhuma`);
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
// Fase 2: efeito nas partidas. 1 ponto de força vale uns 17 pontos percentuais por mapa entre equipes iguais.
const best = CO.fx({ prep: 95, read: 95, mgmt: 95, dev: 95 }), avgC = CO.fx({ prep: 62, read: 62, mgmt: 62, dev: 62 }), worst = CO.fx({ prep: 35, read: 35, mgmt: 35, dev: 35 });
ok(Math.abs(avgC.mod) < 0.001 && best.mod * 17 > 1.8 && best.mod * 17 < 2.6 && (best.mod - worst.mod) * 17 > 3.5 && (best.mod - worst.mod) * 17 < 5, `melhor técnico: +${(best.mod * 17).toFixed(1)} pp sobre o médio, ${((best.mod - worst.mod) * 17).toFixed(1)} sobre o pior`);
ok(best.meta === 0.3 && best.sat === 0.35 && best.chem === 0.5 && best.dev === 0.08 && worst.dev < 0, "leitura, gestão e formação nos limites");
ok(CO.fx(CO.NONE).dev === 0, "sem técnico, os jovens evoluem como antes");
const t1 = live[0]; ok(CO.matchMod(db, t1) === CO.fx(db.coaches[t1.coach].attrs).mod, "a força usa o técnico da equipe");
// Fase 3: pressão, compra do core, gestão.
const MKS = MK.si(st); let fired = null;
for (const t of live) { const c = db.coaches[t.coach]; if (!c) continue; c.ct.since = MKS - 4; if (CO.pressure(st, db, t, null, 2)) { fired = { t, c }; break; } }
ok(fired && fired.t.coach && fired.t.coach !== fired.c.id && fired.c.hist.some(h => h.k === "demitido"), "pressão: demite e contrata outro");
ok(!CO.pressure(st, db, live[1], null, 0.3), "sem pressão, ninguém é demitido");
const [s0, b0] = [live[2], live[3]], cs = db.coaches[s0.coach], cb = db.coaches[b0.coach];
cb.attrs = { prep: 95, read: 95, mgmt: 95, dev: 95 }; cs.attrs = { prep: 40, read: 40, mgmt: 40, dev: 40 };
ok(CO.coreSwap(st, db, s0, b0, null) && s0.coach === cb.id && b0.coach === cs.id && cb.team === s0.id, "compra do core: a compradora fica com o técnico melhor");
CO.of(db, s0).attrs = { prep: 90, read: 90, mgmt: 90, dev: 90 }; CO.of(db, b0).attrs = { prep: 40, read: 40, mgmt: 40, dev: 40 };
ok(!CO.coreSwap(st, db, s0, b0, null), "compra do core: técnico do elenco melhor vai junto");
const g = live[4], gc = g.coach, sc = CO.scout(st, db, g.id);
ok(sc.ok && CO.candidates(st, db, g.id).length >= 3 && !CO.scout(st, db, g.id).ok, "gestão: procura técnicos novos uma vez por semestre");
const cand = CO.candidates(st, db, g.id)[0];
ok(CO.gmHire(st, db, g.id, cand.id, null).ok && g.coach === cand.id && !db.coaches[gc].team, "gestão: contrata e o antigo fica livre");
ok(CO.gmFire(st, db, g.id, null).ok && !g.coach && !CO.of(db, g), "gestão: demite");
// Sem organização: o elenco segue junto como ex-Nome, sem técnico; uma org contrata e tira a marca.
const ctx = { news: () => {} }, og = live[5], ogName = og.name, ogPl = og.players.slice();
MK.goOrgless(st, db, og, ctx, "teste");
ok(og.orgless && og.name === "ex-" + ogName && !og.coach && og.players.join() === ogPl.join() && st.teams.includes(og.id), "sem organização: mesmo elenco e pontos, sem técnico");
CO.windowStep(st, db, null);
ok(!og.coach, "sem organização não contrata técnico");
const pctAll = Object.fromEntries(st.teams.map(id => [id, 0.5]));
ok(MK.takeOver(st, db, og, pctAll, ctx, "orgless") && !og.orgless && og.name !== "ex-" + ogName && og.players.join() === ogPl.join(), "uma organização contrata o elenco sem organização");
// Notícias: técnico de equipe grande vira notícia; de equipe pequena, só aviso no Mercado.
{ const news = [], feed = [], top = live[10], low = live[live.length - 1], ctxN = { news: (s, w, t) => news.push(t), feed: (s, k, t) => feed.push(t), pct: { [top.id]: 0.9, [low.id]: 0.1 } };
  CO.leave(st, db, top); CO.leave(st, db, low); CO.hire(st, db, top, ctxN); CO.hire(st, db, low, ctxN);
  ok(feed.length === 2 && news.length === 1 && news[0].includes(top.name), `contratação: Mercado para as duas, notícia só da grande (${news.length})`); }
console.log(fail ? `coach: ${fail} falha(s)` : "coach: ok"); process.exit(fail ? 1 : 0);
