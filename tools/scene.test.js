// Cenário do zero: mundo inicial fictício e equilibrado, organizações do começo, fila das outras por geração, regras do
// começo (fase 1), economia das regiões (fase 2), organizadoras e calendário (fase 3) e vários semestres sem erro.
const { buildWorld, S, D, E } = require("./world.js");
const SC = require("../js/core/scene.js");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("  FALHOU: " + m); fail++; } };
const gdb = buildWorld(), real = new Set(Object.values(gdb.players).map(p => p.nick.toLowerCase()));
const st = S.newSeason(gdb, 2012, 21, undefined, { cenario: "zero" }), db = st.db;
const act = st.teams.map(id => db.teams[id]);
const byReg = g => act.filter(t => t.region === g);
ok(byReg("Europa").length === 16 && byReg("Américas").length === 16 && byReg("Ásia").length === 8, "40 equipes: 16, 16 e 8");
ok(act.every(t => t.players.length === 5), "todas com 5 jogadores");
ok(Object.keys(SC.GEN1).every(tag => act.some(t => t.tag === tag)), "organizações de geração 1 no começo");
ok(Object.values(db.players).every(p => !real.has(p.nick.toLowerCase()) || p.src === "z"), "jogadores fictícios");
ok(Object.values(db.players).every(p => p.src === "z"), "nenhum jogador real no mundo");
const mean = g => { const v = byReg(g).flatMap(t => t.players.map(id => E.ovr(db.players[id]))); return v.reduce((a, b) => a + b, 0) / v.length; };
ok(Math.abs(mean("Europa") - mean("Américas")) < 2.5, `Europa e Américas equilibradas (${mean("Europa").toFixed(1)} e ${mean("Américas").toFixed(1)})`);
ok(mean("Ásia") < mean("Europa") + 1, "Ásia um pouco atrás");
const SUL = new Set(["BR", "AR", "CL", "UY"]), fict = byReg("Américas").filter(t => t.src === "ficticia");
const sul = fict.filter(t => SUL.has(t.country)).length;
ok(sul >= fict.length / 2 - 2 && sul <= fict.length / 2 + 2, `Américas fictícias divididas entre norte e sul (${sul} de ${fict.length} do sul)`);
const fila = Object.values(db.teams).filter(t => t.active === false && t.region === "Europa").sort((a, b) => a.order - b.order);
ok(fila.length > 20 && fila[0].gen === 2 && fila[fila.length - 1].gen === 3, "organizações de fora na fila da região, geração 2 antes da 3");
ok(st.scene && st.scene.mode === "zero" && st.scene.regions["Ásia"].pub < st.scene.regions["Europa"].pub, "estado do cenário criado");
ok(S.R(st).match.half === 15 && S.R(st).calendar.majors === 0 && st.pool.includes("cobblestone"), "regras do começo: MR15, sem Major, pool clássica");
ok(st.events.filter(e => e.tier === "t1").every(e => e.prize === 100000), "premiação escalada pela economia do cenário");
const st2 = S.newSeason(buildWorld(), 2012, 21, undefined, { cenario: "zero" });
ok(JSON.stringify(st2.db.teams) === JSON.stringify(db.teams) && Object.keys(st2.db.players).join() === Object.keys(db.players).join(), "mesma semente, mesmo mundo");
try {
  for (let n = 0; n < 6; n++) { const s0 = st.sem; while (st.sem === s0) S.advanceWeek(st, db); }
} catch (err) { ok(false, "semestres quebraram: " + err.stack.split("\n").slice(0, 3).join(" | ")); }
ok(st.history.length === 6 && st.history.every(h => h.champions.length >= 4), `6 semestres com campeões (${st.history.map(h => h.champions.length).join(",")})`);
ok(st.teams.length >= 40, `circuito cresce com a economia (${st.teams.length} equipes)`);
// Fase 2: economia
const S0 = SC.initScene(2012), Sc = st.scene, H = Sc.hist;
ok(H.length === 6 && H.every((h, i) => !i || h.eco >= H[i - 1].eco), `economia cresce semestre a semestre (${H.map(h => h.eco).join(" ")})`);
ok(["Europa", "Américas", "Ásia"].every(g => Sc.regions[g].pub > S0.regions[g].pub && Sc.regions[g].din > S0.regions[g].din), "público e dinheiro crescem nas três regiões");
ok(Object.values(Sc.regions).every(x => x.pub < 12 && x.din <= x.pub + 0.01), "público abaixo do teto e dinheiro atrás do público");
ok(Sc.target && Object.values(Sc.target).every(n => n >= 6) && Sc.cohort && Sc.cohort.sizes && Sc.intl, "alvos para o mercado (equipes, gerações, importação)");
ok(H.every(h => ["Europa", "Américas", "Ásia"].every(g => h.regions[g].teams > 0)), "histórico guarda equipes por região");
// Fase 3: organizadoras
const live = Sc.orgs.filter(o => !o.closed);
ok(Sc.orgs.length > 4, `organizadoras novas surgem (${Sc.orgs.map(o => o.name).join(", ")})`);
ok(live.some(o => o.tier === "t1") && live.every(o => o.n >= 1 && o.n <= 3), "organizadoras vivas com 1 a 3 eventos");
const plan = SC.plan(st), evs = st.events.filter(e => e.zorg);
ok(["t1", "t2", "t3"].every(t => evs.filter(e => e.tier === t).length === plan[t].length), "calendário do semestre sai das organizadoras");
ok(evs.every(e => S.MK.bigOf(e.cc) === e.hostReg), "eventos na região da organizadora");
const badq = evs.filter(e => e.qslots[e.hostReg] < Math.max(...Object.values(e.qslots))); if (badq.length) console.log(badq.map(e => e.name + " " + e.hostReg + " " + JSON.stringify(e.qslots)));
ok(!badq.length, "região da casa com mais vagas de classificatório");
// Contas das organizadoras sem simular: evento lucrativo sobe, prejuízo fecha.
const fake = { year: 2015, sem: 1, week: 26, seedBase: 1, teams: ["a"], earnings: {}, events: [], news: [],
  scene: { ...SC.initScene(2015), orgs: [{ id: "X", name: "X", region: "Ásia", tier: "t3", n: 1, cash: -1e9, rep: 0.5 }, { id: "Y", name: "Y", region: "Europa", tier: "t2", n: 3, cash: 1e9, rep: 0.9 },
  { id: "Z", name: "Z", region: "Ásia", tier: "t3", n: 1, cash: 0, rep: 0.5 }, { id: "W", name: "W", region: "Américas", tier: "t3", n: 1, cash: -1e9, rep: 0.5 }] } };
SC.organizers(fake, { teams: { a: { id: "a", region: "Europa", players: [] } }, players: {} }, null, () => 0.99);
ok(fake.scene.orgs[0].closed && fake.scene.orgs[1].tier === "t1", "organizadora no vermelho fecha; com caixa e reputação sobe de nível");
ok(!fake.scene.orgs[3].closed && fake.scene.orgs[3].n === 1, "a última organizadora de uma região não fecha");
{ const many = ["Dragon LAN", "Pacific Cup", "Steppe Series", "Orient Masters", "Southern Cross Cup"].map(id => ({ id, region: "Ásia", closed: {} }));
  const f2 = { ...fake, scene: { ...SC.initScene(2015), orgs: many } }; f2.scene.regions["Ásia"].din = 9;
  SC.organizers(f2, { teams: { a: { id: "a", region: "Europa", players: [] } }, players: {} }, null, () => 0.1);
  ok(f2.scene.orgs.some(o => o.id === "Dragon LAN II"), "lista de nomes acabou: nome volta com número"); }
// Fase 5: métricas
const M = SC.metrics(st, db);
ok(M.series.length === 6 && M.years.length === 3 && M.regions.length === 3, "métricas: série por semestre, anos e regiões");
ok(M.t1Played === st.history.reduce((a, h) => a + h.champions.filter(c => c.tier === "t1").length, 0) && M.regions.reduce((a, r) => a + r.t1, 0) === M.t1Played, "títulos de tier 1 somam por região");
ok(M.years.every(y => y.distinct <= y.t1 && y.topN <= y.t1 && y.zebras <= y.t1), "competitividade por ano coerente");
ok(M.timeline.some(x => /Primeiro título de tier 1/.test(x.t)) && M.timeline.every((x, i) => !i || x.y > M.timeline[i - 1].y || (x.y === M.timeline[i - 1].y && x.s >= M.timeline[i - 1].s)), "linha do tempo em ordem, com os primeiros títulos");
// Fase 4: a "Valve"
const V0 = Sc.valve;
ok(V0 && V0.ver === "cs16" && V0.majors === 0 && V0.path === "convite", "começo: CS 1.6, sem Major, caminho por convite");
{ // Cenário grande de mentira: a Valve cria o Major, troca a versão e, com pressão, o caminho.
  const big = S.newSeason(buildWorld(), 2012, 8, undefined, { cenario: "zero" }), bdb = big.db;
  big.year = 2016; big.scene.eco = 0.3; big.week = 26;
  SC.valve(big, bdb, null);
  ok(big.scene.valve.majors === 0, "Major só com equipes suficientes");
  for (const t of Object.values(bdb.teams)) if (t.active === false && big.teams.length < 70) { t.active = true; big.teams.push(t.id); }
  SC.valve(big, bdb, null);
  ok(big.scene.valve.majors === 1 && S.R(big).calendar.majors === 1 && !S.R(big).major.rmr, "Major por ano, por convite, nas regras da temporada");
  ok(big.scene.valve.ver === "csgo" && S.R(big).maps.rotate && S.R(big).match.half === 15, "CS:GO: pool passa a mudar, ainda MR15");
  const asia = big.teams.filter(id => bdb.teams[id].region !== "Ásia").slice(0, 16);
  big.events = [{ tier: "major", status: "done", teams: asia, host: "Europa" }];
  SC.valve(big, bdb, null); SC.valve(big, bdb, null);
  ok(big.scene.valve.path === "minors" && S.R(big).major.rmr && S.R(big).major.slots["Ásia"] >= 2 && S.R(big).formats.major.stages[0].type === "gsl", "Ásia sem vaga: pressão leva aos Minors regionais (Major ainda de 16 em grupos)");
  big.scene.eco = 0.9; big.year = 2024; big.events = []; SC.valve(big, bdb, null);
  ok(big.scene.valve.ver === "cs2" && S.R(big).match.half === 12, "CS2: MR12");
  ok(big.scene.valve.fmt === 1 && S.R(big).formats.major.stages[0].type === "suico" && S.R(big).formats.major.stages.length === 1, "Major cresce com o cenário: 16 em suíço com 70 equipes");
  big.scene.eco = 0.5; SC.valve(big, bdb, null);
  ok(big.scene.valve.fmt === 1, "formato do Major não volta atrás");
  ok(big.scene.marcos.some(m => m.k === "valve" && /aumenta o Major/.test(m.t)), "decisões da Valve na linha do tempo");
  const fixed = S.newSeason(buildWorld(), 2012, 8, SC.startRules(), { cenario: "zero" });
  fixed.scene.eco = 0.9; fixed.year = 2030; SC.valve(fixed, fixed.db, null);
  ok(fixed.scene.valve.ver === "cs16" && S.R(fixed).match.half === 15, "regras escolhidas ao começar: a Valve não mexe");
}
// Fim de dinastia (regra world.dynasty, ligada no cenário do zero)
{ const d = S.newSeason(buildWorld(), 2012, 9, undefined, { cenario: "zero" }), ddb = d.db, tid = d.teams[0], T = ddb.teams[tid];
  ok(S.R(d).world.dynasty === true && S.R(S.newSeason(buildWorld(), 2027, 9)).world.dynasty === false, "fim de dinastia: ligado no cenário do zero, desligado no atual");
  d.reign = { [tid]: 7 }; d.titles[tid] = [{ y: d.year, s: d.sem, tier: "t1", name: "X" }];
  let k = 0; S.MK.dynastyEnd(d, ddb, null, () => (k++ % 2 ? 0.99 : 0), 1);
  const st5 = T.players.slice(0, 5).map(id => ddb.players[id]);
  ok(d.reign[tid] === 8 && st5.every(p => p.sat === 2 && p.satT === tid), "8 semestres seguidos: titulares jogam com 2 pontos a menos");
  ok(st5.some(p => p.challenge === tid && p.wantsOut), "estrelas querem um novo desafio");
  ok(S.MK.moraleDelta(ddb.players, [st5[0].id])[st5[0].id] <= -2 + 1, "saciedade entra no ajuste da série");
  d.titles[tid] = []; S.MK.dynastyEnd(d, ddb, null, () => 0.99, 1);
  ok(!d.reign[tid] && st5.every(p => p.sat == null), "sequência acaba: a fome volta"); }
// Cenário atual não muda
const cur = S.newSeason(buildWorld(), 2027, 21);
ok(!cur.scene && !cur.events.some(e => e.zorg), "cenário atual sem organizadoras do cenário do zero");
console.log(fail ? `cenário: ${fail} falha(s)` : "cenário: ok");
process.exit(fail ? 1 : 0);
