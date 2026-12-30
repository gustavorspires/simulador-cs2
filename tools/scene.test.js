// Cenário do zero: mundo inicial equilibrado, organizações de cada época (começo, fila e adiantamento), regras do
// começo (fase 1), economia das regiões (fase 2), organizadoras e calendário (fase 3) e vários semestres sem erro.
const { buildWorld, S, D, E } = require("./world.js");
const SC = require("../js/core/scene.js");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("  FALHOU: " + m); fail++; } };
const gdb = buildWorld(), real = new Set(Object.values(gdb.players).map(p => p.nick.toLowerCase()));
const st = S.newSeason(gdb, 2001, 21, undefined, { cenario: "zero" }), db = st.db;
const act = st.teams.map(id => db.teams[id]);
const byReg = g => act.filter(t => t.region === g);
ok(byReg("Europa").length === 16 && byReg("Américas").length === 16 && byReg("Ásia").length === 8, "40 equipes: 16, 16 e 8");
ok(act.every(t => t.players.length === 5), "todas com 5 jogadores");
ok(act.every(t => t.src === "catalogo") && ["NIP", "aAa", "M19", "X3", "g3x"].every(tag => act.some(t => t.tag === tag)), "só organizações reais no começo, com as de 2001");
ok(!["NAVI", "MIBR", "FNC", "paiN", "TYL", "CPHW"].some(tag => act.some(t => t.tag === tag)), "quem surge depois não está em 2001");
ok(Object.values(db.players).every(p => !real.has(p.nick.toLowerCase()) || p.src === "z"), "jogadores fictícios");
ok(Object.values(db.players).every(p => p.src === "z"), "nenhum jogador real no mundo");
const mean = g => { const v = byReg(g).flatMap(t => t.players.map(id => E.ovr(db.players[id]))); return v.reduce((a, b) => a + b, 0) / v.length; };
ok(Math.abs(mean("Europa") - mean("Américas")) < 2.5, `Europa e Américas equilibradas (${mean("Europa").toFixed(1)} e ${mean("Américas").toFixed(1)})`);
ok(mean("Ásia") < mean("Europa") + 1, "Ásia um pouco atrás");
const SUL = new Set(["BR", "AR", "CL", "UY"]), sul = byReg("Américas").filter(t => SUL.has(t.country)).length;
ok(sul >= 6 && sul <= 8, `América do Sul representada no começo (${sul} de 16)`);
{ const O = require("../js/core/orgs.js"), C = require("../js/data-node.js").countries, all = [...O.old, ...Object.entries(O.base).map(([tag, o]) => ({ tag, name: tag, ...o }))];
  ok(new Set(all.map(o => o.tag.toLowerCase())).size === all.length && new Set(O.old.map(o => o.name.toLowerCase())).size === O.old.length, "siglas e nomes sem repetição");
  ok(all.every(o => o.from >= 2001 && o.to >= o.from && o.to <= 2030 && (!o.country || C[o.country])), "faixas e países válidos");
  ok(O.old.every(o => S.MK.bigOf(o.country) === o.region), "região de cada organização bate com o país");
  ok(Object.values(gdb.teams).every(t => O.base[t.tag] || O.isAcademy(t.name)), "toda organização da base tem faixa");
  const names = Object.values(db.teams).map(t => t.name);
  ok(!names.some(n => O.isAcademy(n)) && names.filter(n => /^eyeballers$/i.test(n)).length === 1 && !names.some(n => /Argentina/.test(n)), "sem academies nem filiais; EYEBALLERS é uma só");
  const q = SC.catalogOf(gdb, 21, 2001), q12 = SC.catalogOf(gdb, 21, 2012);
  ok(q.every(o => o.debut >= o.from * 2 && o.debut <= o.to * 2 + 1) && q12.every(o => o.debut === q.find(x => x.id === o.id).debut + 22), "data de cada uma dentro da faixa, contada do ano inicial");
  // Fila: em 2016 entra quem já surgiu, as marcas conhecidas antes; em 2001 a próxima é adiantada, fundação confirmada por último.
  const mk = (id, debut, o) => [id, { id, name: id, region: "Europa", active: false, players: [], debut, order: debut, ...o }], nx = (year, l) => (S.MK.nextInactive({ year, sem: 1, teams: [] }, { teams: Object.fromEntries(l) }, "Europa") || {}).id;
  const F = [mk("velha", 4004), mk("nova", 4030), mk("marca", 4020, { big: 1 }), mk("futura", 4060)];
  ok(nx(2016, F) === "marca" && nx(2016, F.filter(x => x[0] !== "marca")) === "nova" && nx(2016, [F[3]]) === "futura", "fila: marca conhecida, depois a mais recente; sem ninguém, adianta");
  ok(nx(2001, [mk("certa", 4006, { fixed: 1 }), mk("solta", 4010)]) === "solta", "fundação confirmada só é adiantada por último"); }
ok(st.scene && st.scene.mode === "zero" && st.scene.regions["Ásia"].pub < st.scene.regions["Europa"].pub, "estado do cenário criado");
ok(S.R(st).match.half === 15 && S.R(st).calendar.majors === 0 && st.pool.join() === "dust2,inferno,nuke,train,aztec", "regras do começo: MR15, sem Major, o big 5 do 1.6 (Dust2, Inferno, Nuke, Train, Aztec)");
{ // Pool por época (CSScene.rotatePool): fixa no 1.6; troca 1 ou 2 na chegada do Source; no CS:GO cresce até 7; depois do
  // Major, sai um e entra um da época; no CS2, votação.
  const SCm = require("../js/core/scene.js"), mk = (ver, pool, y) => ({ seedBase: 3, year: y, sem: 1, pool: pool.slice(), scene: { valve: { ver, poolVer: ver } } });
  const big5 = ["dust2", "inferno", "nuke", "train", "aztec"], cnt = { dust2: 30, inferno: 25, nuke: 20, train: 18, aztec: 2 };
  ok(SCm.rotatePool(mk("cs16", big5, 2003), cnt, 2003, 1, true) === null, "1.6: a pool não muda nem com Major");
  const s1 = mk("cs16", big5, 2005); s1.scene.valve.ver = "css";
  const r1 = SCm.rotatePool(s1, cnt, 2005, 1, false);
  ok(r1 && r1.pool.length === 5 && r1.in.length >= 1 && r1.in.length <= 2 && r1.in.every(m => SCm.mapsAt(2005.5, "css").includes(m)), `Source: troca ${r1 && r1.in.length} mapa(s), mantendo 5 (${r1 && r1.pool})`);
  ok(SCm.rotatePool(s1, cnt, 2005, 2, false) === null, "Source sem Major: nada muda");
  const r2 = SCm.rotatePool(s1, cnt, 2006, 1, true);
  ok(r2 && r2.out.length === 1 && r2.in.length === 1 && !r1.in.includes(r2.out[0]) && r2.pool.length === 5, `depois do Major: sai ${r2 && r2.out}, entra ${r2 && r2.in} (nunca o que acabou de entrar)`);
  const g = mk("csgo", ["dust2", "inferno", "nuke", "train", "mirage"], 2014), r3 = SCm.rotatePool(g, cnt, 2014, 1, true);
  ok(r3 && r3.pool.length === 6 && r3.out.length === 0 && r3.in.every(m => SCm.mapsAt(2014.5, "csgo").includes(m)), `CS:GO: a pool cresce (${r3 && r3.in})`);
  const old = mk("css", ["dust2", "inferno", "nuke", "prodigy", "mirage"], 2013); old.scene.valve.ver = "csgo";
  const r4 = SCm.rotatePool(old, cnt, 2013, 1, false);
  ok(r4 && !r4.pool.includes("prodigy") && r4.out.includes("prodigy"), "chegada do CS:GO: sai o mapa que não existe nele (Prodigy)");
  ok(SCm.rotatePool(mk("cs2", big5, 2027), cnt, 2027, 1, true).vote === true, "CS2: a troca depois do Major é votada");
  ok(SCm.mapsAt(2024.5, "cs2").includes("thera") && !SCm.mapsAt(2026, "cs2").includes("thera") && SCm.mapsAt(2026, "cs2").includes("cache") && !SCm.mapsAt(2025, "cs2").includes("cache"), "candidatos pelas datas reais (Thera em 2024, Cache de volta em 2026)");
}
ok(st.events.filter(e => e.tier === "t1").every(e => e.prize === 100000), "premiação escalada pela economia do cenário");
const st2 = S.newSeason(buildWorld(), 2001, 21, undefined, { cenario: "zero" });
ok(JSON.stringify(st2.db.teams) === JSON.stringify(db.teams) && Object.keys(st2.db.players).join() === Object.keys(db.players).join(), "mesma semente, mesmo mundo");
try {
  for (let n = 0; n < 6; n++) { const s0 = st.sem; while (st.sem === s0) S.advanceWeek(st, db); }
} catch (err) { ok(false, "semestres quebraram: " + err.stack.split("\n").slice(0, 3).join(" | ")); }
ok(st.history.length === 6 && st.history.every(h => h.champions.length >= 4), `6 semestres com campeões (${st.history.map(h => h.champions.length).join(",")})`);
ok(st.teams.length >= 40, `circuito cresce com a economia (${st.teams.length} equipes)`);
// Fase 2: economia
const S0 = SC.initScene(2001), Sc = st.scene, H = Sc.hist;
ok(H.length === 6 && H.every((h, i) => !i || h.eco >= H[i - 1].eco), `economia cresce semestre a semestre (${H.map(h => h.eco).join(" ")})`);
ok(["Europa", "Américas", "Ásia"].every(g => Sc.regions[g].pub > S0.regions[g].pub && Sc.regions[g].din > S0.regions[g].din), "público e dinheiro crescem nas três regiões");
ok(Object.values(Sc.regions).every(x => x.pub < SC.VERSIONS[0].cap && x.din <= x.pub + 0.01), "público abaixo do teto e dinheiro atrás do público");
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
  { id: "Z", name: "Z", region: "Ásia", tier: "t3", n: 1, cash: 0, rep: 0.5 }, { id: "W", name: "W", region: "Américas", tier: "t3", n: 1, cash: -1e9, rep: 0.5 }, { id: "V", name: "V", region: "Ásia", tier: "t2", n: 1, cash: 0, rep: 0.4 }] } };
SC.organizers(fake, { teams: { a: { id: "a", region: "Europa", players: [] } }, players: {} }, null, () => 0.99);
ok(fake.scene.orgs[0].closed && fake.scene.orgs[1].tier === "t1", "organizadora no vermelho fecha; com caixa e reputação sobe de nível");
ok(!fake.scene.orgs[3].closed && fake.scene.orgs[3].n === 1, "a última organizadora de uma região não fecha");
{ const many = ["Dragon LAN", "Pacific Cup", "Steppe Series", "Orient Masters", "Southern Cross Cup"].map(id => ({ id, region: "Ásia", closed: {} }));
  const f2 = { ...fake, scene: { ...SC.initScene(2015), orgs: many } }; f2.scene.regions["Ásia"].din = 9;
  SC.organizers(f2, { teams: { a: { id: "a", region: "Europa", players: [] } }, players: {} }, null, () => 0.1);
  ok(f2.scene.orgs.some(o => o.id === "Dragon LAN II"), "lista de nomes acabou: nome volta com número"); }
ok(st.history.every((h, i) => h.champions.some(c => c.tier === "t2") && (!i || h.champions.some(c => c.tier === "t3"))) && st.events.some(e => e.tier === "t2"), `tiers 2 e 3 em todos os semestres (${st.history.map(h => h.champions.filter(c => c.tier === "t2").length).join(",")})`);
{ const only = { ...fake, scene: { ...SC.initScene(2015), orgs: [{ id: "A", name: "A", region: "Europa", tier: "t2", n: 2, cash: 1e9, rep: 0.9 }, { id: "B", name: "B", region: "Ásia", tier: "t3", n: 1, cash: 0, rep: 0 }] } };
  SC.organizers(only, { teams: { a: { id: "a", region: "Europa", players: [] } }, players: {} }, null, () => 0.99);
  const lv = t => only.scene.orgs.filter(o => !o.closed && o.tier === t);
  ok(only.scene.orgs[0].tier === "t1" && only.scene.orgs[1].tier === "t2" && lv("t3").some(o => o.region === "Ásia"), "subida em cadeia: a de tier 2 sobe, a de tier 3 ocupa a vaga e uma nova entra no tier 3");
  ok(["t1", "t2", "t3"].every(t => lv(t).length >= 2 && lv(t).reduce((a, o) => a + o.n, 0) >= 2), `pelo menos 2 organizadoras e 2 torneios em cada tier (${["t1", "t2", "t3"].map(t => lv(t).length).join("/")})`);
  only.scene.orgs[0].closed = { y: 2015, s: 1 }; SC.organizers(only, { teams: { a: { id: "a", region: "Europa", players: [] } }, players: {} }, null, () => 0.99);
  const liveT = t => only.scene.orgs.filter(o => !o.closed && o.tier === t).length;
  ok(liveT("t1") >= 2 && liveT("t2") >= 2 && liveT("t3") >= 2, "organizadora de tier 1 fechou: as de baixo sobem e a estrutura continua com 2 por tier"); }
{ const z0 = SC.initScene(2001), lv0 = t => z0.orgs.filter(o => o.tier === t);
  ok(["t1", "t2", "t3"].every(t => lv0(t).length === 2) && SC.startRules().calendar.t4 === 2, "começo: 2 organizadoras por tier e 2 etapas da Ascend"); }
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
  const big = S.newSeason(buildWorld(), 2001, 8, undefined, { cenario: "zero" }), bdb = big.db;
  // Roda só a Valve, semestre a semestre, até a condição (a decisão é sorteada em cada um).
  const until = (st, db, f, max = 60) => { let n = 0; while (!f() && n++ < max) { SC.valve(st, db, null); if (f()) break; if (st.sem === 1) st.sem = 2; else { st.sem = 1; st.year++; } } return f(); };
  const grow = (st, db, n) => { for (const t of Object.values(db.teams)) if (t.active === false && st.teams.length < n) { t.active = true; st.teams.push(t.id); } };
  big.scene.eco = 0.36; big.week = 26;
  SC.valve(big, bdb, null);
  ok(big.scene.valve.majors === 0, "Major só com equipes suficientes");
  grow(big, bdb, 60);
  ok(until(big, bdb, () => big.scene.valve.majors === 1) && S.R(big).calendar.majors === 1 && !S.R(big).major.rmr, "Major por ano, por convite, nas regras da temporada");
  ok(big.scene.valve.ver === "css" && big.year >= 2002 && big.year <= 2008, `Major só do CS: Source em diante (${big.year}.${big.sem})`);
  const R0 = JSON.parse(JSON.stringify(big.scene.regions)), V = big.scene.valve;
  ok(until(big, bdb, () => V.ver === "csgo") && !S.R(big).maps.rotate && S.R(big).match.half === 15 && big.year >= 2008, `CS:GO perto do ano real: a Valve decide a pool, ainda MR15 (${big.year}.${big.sem})`);
  const ks = SC.REGIONS.map(g => big.scene.regions[g].pub / R0[g].pub);
  ok(ks.every(k => k >= 0.8 && k <= 1.2) && ks.some(k => k !== 1) && V.recep.csgo != null, `troca de jogo muda o público na hora (${ks.map(k => k.toFixed(2)).join(" ")})`);
  grow(big, bdb, 70);
  const asia = big.teams.filter(id => bdb.teams[id].region !== "Ásia").slice(0, 16);
  big.events = [{ tier: "major", status: "done", teams: asia, host: "Europa" }];
  SC.valve(big, bdb, null); SC.valve(big, bdb, null);
  ok(big.scene.valve.path === "minors" && S.R(big).major.rmr && S.R(big).major.slots["Ásia"] >= 2 && S.R(big).formats.major.stages[0].type === "gsl", "Ásia sem vaga: pressão leva aos Minors regionais (Major ainda de 16 em grupos)");
  big.scene.eco = 0.9; big.events = [];
  ok(until(big, bdb, () => V.ver === "cs2") && S.R(big).match.half === 12, "CS2: MR12");
  ok(big.scene.valve.fmt === 1 && S.R(big).formats.major.stages[0].type === "suico" && S.R(big).formats.major.stages.length === 1, "Major cresce com o cenário: 16 em suíço com 70 equipes");
  big.scene.eco = 0.5; SC.valve(big, bdb, null);
  ok(big.scene.valve.fmt === 1, "formato do Major não volta atrás");
  ok(big.scene.marcos.some(m => m.k === "valve" && /aumenta o Major/.test(m.t)), "decisões da Valve na linha do tempo");
  const fixed = S.newSeason(buildWorld(), 2012, 8, SC.startRules(), { cenario: "zero" });
  fixed.scene.eco = 0.9; fixed.year = 2030; SC.valve(fixed, fixed.db, null);
  ok(fixed.scene.valve.ver === "cs16" && S.R(fixed).match.half === 15, "regras escolhidas ao começar: a Valve não mexe");
  // Cenário pequeno: sem Major, mesmo com o tempo passando. E cada semente tem a sua história.
  const small = S.newSeason(buildWorld(), 2001, 3, undefined, { cenario: "zero" }); small.week = 26; grow(small, small.db, 60); small.scene.eco = 0.11;
  ok(!until(small, small.db, () => small.scene.valve.majors > 0, 20), "cenário pequeno: 10 anos sem Major");
  const years = [1, 2, 3, 4, 5, 6, 7, 8].map(sd => { const x = S.newSeason(buildWorld(), 2001, sd, undefined, { cenario: "zero" }); x.week = 26; grow(x, x.db, 60); let m = null;
    until(x, x.db, () => { x.scene.eco = 0.1 + 0.03 * ((x.year - 2001) * 2 + x.sem); if (!m && x.scene.valve.majors) m = `${x.year}.${x.sem}`; return x.scene.valve.ver === "csgo"; }); return { m, go: `${x.year}.${x.sem}` }; });
  ok(new Set(years.map(y => y.m)).size >= 3 && new Set(years.map(y => y.go)).size >= 3, `primeiro Major e CS:GO variam com a semente (${years.map(y => y.m + "/" + y.go).join(" ")})`);
  // Ordem das versões
  const old = S.newSeason(buildWorld(), 2012, 5, undefined, { cenario: "zero" }); old.week = 26; SC.update(old, old.db, null);
  ok(SC.metrics(old, old.db).ver === "CS 1.6" && until(old, old.db, () => old.scene.valve.ver === "csgo") && old.scene.marcos.filter(m => /^Sai o/.test(m.t)).map(m => m.t.split(":").slice(0, /Source/.test(m.t) ? 2 : /GO/.test(m.t) ? 2 : 1).join(":")).join("|") === "Sai o CS: Source|Sai o CS:GO", "do CS 1.6 ao CS:GO, passando pelo Source");
}
// Renovação do circuito (regra world.churn)
{ const RU = require("../js/core/rules.js");
  ok(RU.normalize(null).world.churn === 1 && RU.normalize({ world: { churn: 7 } }).world.churn === 1 && RU.normalize({ world: { churn: 0 } }).world.churn === 0, "renovação: ligada por padrão, aceita 0, 0,5 e 1");
  const run = churn => { const c = S.newSeason(buildWorld(), 2001, 12, undefined, { cenario: "zero" }); c.rules = RU.normalize({ ...c.rules, world: { ...c.rules.world, churn } });
    while (c.history.length < 6) S.advanceWeek(c, c.db); return c; };
  const on = run(1), off = run(0), gone = c => c.mkt.disbanded.filter(d => d.kind === "org").length, burst = c => Object.values(c.db.teams).filter(t => t.burst != null).length;
  ok(gone(on) > gone(off) && burst(on) > 0 && !burst(off), `renovação ligada: mais saídas (${gone(off)} → ${gone(on)}) e elencos em explosão (${burst(on)})`);
  ok(on.teams.every(id => on.db.teams[id].players.length === 5) && Object.values(on.db.players).every(p => (p.pa || 0) <= 95 && Object.values(p.attrs).every(v => v <= 99)), "circuito completo e atributos dentro do limite");
  // Circuito pequeno com torneios simultâneos: nenhum torneio passa do tamanho da chave (vagas de classificatório que não são
  // potência de 2) nem trava por falta de equipes (vira grupos menores).
  { let bad = 0, n = 0; const seen = new Set();
    while (on.history.length < 9) { S.advanceWeek(on, on.db); for (const e of on.events) if (["t1", "t2", "t3"].includes(e.tier) && e.status === "done" && !seen.has(e)) { seen.add(e); n++; if (!e.cancelled && (e.teams.length > e.size || new Set(e.teams).size !== e.teams.length)) bad++; } }
    ok(n > 20 && !bad, `${n} torneios, nenhum com equipes a mais (${bad})`); }
  // Organização que saiu pode voltar, com o histórico
  const ids = on.teams.filter(id => on.db.teams[id].region === "Ásia"), back = on.db.teams[ids[0]];
  on.titles[back.id] = [{ y: 2001, s: 1, tier: "t1", name: "X" }]; on.teams = on.teams.filter(x => x !== back.id);
  for (const pid of back.players.concat(back.bench || [])) { on.db.players[pid].team = null; on.db.players[pid].bench = false; } back.players = []; back.bench = []; back.disbanded = { y: 1990, s: 1, why: "teste" };
  let k = 1; while (E.hashStr([k, on.year * 2 + on.sem - 1, "Ásia", on.teams.length, "volta"].join("|")) % 100 >= 35) k++;   // semente em que o sorteio cai em quem volta
  on.seedBase = k; S.MK.createOrgFor(on, on.db, "Ásia", {}, S.CTX);
  ok(!back.disbanded && on.teams.includes(back.id) && back.players.length === 5 && on.titles[back.id].length === 1, `organização volta ao CS com o histórico`); }
// Burnout, nível do treino e cenas em alta (regras ligadas no cenário do zero, desligadas no atual)
{ const d = S.newSeason(buildWorld(), 2012, 9, undefined, { cenario: "zero" }), ddb = d.db, tid = d.teams[0], T = ddb.teams[tid];
  const W0 = S.R(d).world, W1 = S.R(S.newSeason(buildWorld(), 2027, 9)).world;
  ok(W0.burnout && W0.scrims && W0.booms && !W1.burnout && !W1.scrims && !W1.booms, "burnout, treino e cenas em alta: ligados no cenário do zero, desligados no atual");
  ok(require("../js/core/rules.js").normalize({ world: { dynasty: true } }).world.burnout === true, "regra antiga (fim de dinastia) vira burnout");
  // Burnout: 6 semestres seguidos com título e calendário pesado.
  d.reign = { [tid]: 5 }; d.titles[tid] = [{ y: d.year, s: d.sem, tier: "t1", name: "X" }];
  const st5 = T.players.slice(0, 5).map(id => ddb.players[id]);
  st5.forEach(p => p.wear = 6);
  S.MK.burnoutEnd(d, ddb, null, () => 0.99, 100);
  ok(d.reign[tid] === 6 && st5.every(p => p.wear >= 4.9 && p.burn > 0.9), `sequência com título: desgaste sobe e pesa (${st5.map(p => p.wear).join(" ")})`);
  ok(S.MK.moraleDelta(ddb.players, [st5[0].id])[st5[0].id] <= 1 - st5[0].burn, "desgaste entra no ajuste da série");
  st5.forEach(p => p.wear = 9); S.MK.burnoutEnd(d, ddb, null, () => 0, 100);
  const off = st5.filter(p => p.pause === 101);
  ok(off.length && off.every(p => !T.players.includes(p.id) && T.bench.includes(p.id) && p.bench), `desgaste 5 ou mais: titular se afasta um semestre (${off.length})`);
  d.titles[tid] = []; S.MK.burnoutEnd(d, ddb, null, () => 0.99, 101);
  ok(off.every(p => p.pause == null && !p.wear) && !d.reign[tid], "volta descansado; sequência acaba");
  // Nível do treino
  const scr = S.MK.scrimMap(d, ddb), regs = {};
  for (const id of d.teams) if (scr[id] != null) (regs[ddb.teams[id].region] = regs[ddb.teams[id].region] || []).push(scr[id]);
  ok(Object.values(scr).every(v => v >= -0.08 && v <= 0.08) && Object.keys(scr).length >= 38, "treino: termo por equipe, de -0,08 a +0,08");
  const asia = regs["Ásia"].reduce((a, b) => a + b, 0) / regs["Ásia"].length, eu = regs["Europa"].reduce((a, b) => a + b, 0) / regs["Europa"].length;
  ok(asia < eu, `região mais fraca treina pior (Ásia ${asia.toFixed(3)}, Europa ${eu.toFixed(3)})`);
  // Cenas em alta
  ok(!Object.keys(S.MK.booms(d)).length, "sem fase de ouro no começo");
  d.booms = { MN: { from: d.year * 2 + d.sem - 1, until: d.year * 2 + d.sem + 7, why: "teste" } };
  ok(S.MK.booms(d).MN === 1, "fase de ouro começa com força 1");
  const Y = require("../js/core/youth.js"), fake = { year: 2012, sem: 1, seedBase: 1 };
  const kids = b => Y.cohort(fake, { players: {} }, require("../js/data-node.js").countries, "boom|1", { sizes: { "Ásia": 400 }, ...(b ? { boom: { MN: 1 } } : {}) });
  const n0 = kids(false), n1 = kids(true), mn = l => l.filter(p => p.country === "MN"), pa = l => mn(l).reduce((a, p) => a + p.pa, 0) / Math.max(1, mn(l).length);
  ok(mn(n1).length > mn(n0).length * 1.5 && pa(n1) > pa(n0) + 2, `país em fase de ouro: mais jovens (${mn(n0).length} → ${mn(n1).length}) e melhores (${pa(n0).toFixed(1)} → ${pa(n1).toFixed(1)})`);
}
// Lendas: Major de 16 com 8 diretas
{ const RU = require("../js/core/rules.js");
  ok(!RU.validate({ stages: [{ type: "gsl", n: 16, bo: 3, inv: 8 }], po: { n: 8, bo: 3, final: 3 } }, 3, { inv0: true }).length, "Major de fase única aceita 8 Lendas na fase 1");
  ok(RU.validate({ stages: [{ type: "gsl", n: 16, bo: 3, inv: 8 }], po: { n: 8, bo: 3, final: 3 } }).length > 0, "fora do Major, fase 1 continua sem convidadas diretas");
  const r = SC.startRules(); r.calendar = { t4: 0, majors: 2 }; r.formats = { major: SC.MAJOR_FMTS[0].fmt }; r.major = { rmr: true, legends: true, slots: { "Europa": 4, "Américas": 3, "Ásia": 1 } };
  const L = S.newSeason(buildWorld(), 2012, 4, r, { cenario: "zero" }), ldb = L.db;
  const m1 = L.events.find(e => e.tier === "major");
  ok(m1 && m1.invSize === 8 && m1.src.type === "lendas" && L.events.filter(e => e.tier === "rmr").reduce((a, e) => a + e.slots, 0) === 8, "Major de 16: 8 Lendas e 8 vagas de classificatórios");
  let s0 = L.sem; while (L.sem === s0) S.advanceWeek(L, ldb);
  const leg = L.legends || [];
  ok(leg.length === 8 && m1.order.slice(0, 8).every((id, i) => leg[i] === id), "playoffs do Major viram as Lendas");
  while (L.week < 26) S.advanceWeek(L, ldb);
  const m2 = L.events.find(e => e.tier === "major"), alive = leg.filter(id => L.teams.includes(id));
  ok(m2.teams.length === 16 && alive.every(id => m2.teams.includes(id)), `Lendas no Major seguinte (${alive.length} de 8 seguem no circuito)`);
}
// Calendário livre: eventos simultâneos, regionais e circuito aberto
{ const c = S.newSeason(buildWorld(), 2012, 11, undefined, { cenario: "zero" }), cdb = c.db;
  const regs0 = ["Europa", "Américas", "Ásia"]; let g = 0;
  while (c.teams.length < 90 && g < 200) S.MK.createOrgFor(c, cdb, regs0[g++ % 3], {}, S.CTX);
  const mk = (id, region, tier, n) => ({ id, name: id, region, tier, n, cash: 0, rep: 0.6, style: "suico" });
  c.scene.orgs = [mk("A", "Europa", "t1", 3), mk("B", "Américas", "t1", 3), mk("C", "Europa", "t1", 3), mk("D", "Europa", "t2", 4), mk("E", "Américas", "t2", 4), mk("F", "Ásia", "t3", 4)];
  const P = SC.plan(c);
  ok(P.t1.length === 9 && P.t1.every(x => x.o.tier === "t1"), "plano: 9 eventos de tier 1");
  ok(P.t1.filter(x => x.o.id === "A")[0].reg === null, "primeiro evento de organizadora de tier 1 é internacional");
  c.events = []; S.setupSemester(c, cdb);
  const t1 = c.events.filter(e => e.tier === "t1"), blocks = {};
  t1.forEach(e => blocks[e.block] = (blocks[e.block] || 0) + 1);
  ok(t1.length === 9 && Object.values(blocks).some(n => n >= 2), `tier 1 com eventos simultâneos (por bloco: ${JSON.stringify(blocks)})`);
  const regs = c.events.filter(e => e.regional);
  ok(regs.length > 0 && regs.every(e => e.src.only === e.regional && Object.entries(e.qslots).every(([g, n]) => g === e.regional || !n)), `eventos regionais com vagas só da região (${regs.length})`);
  const rb = {}; regs.forEach(e => { const k = e.regional + "|" + e.block; rb[k] = (rb[k] || 0) + 1; });
  ok(Object.values(rb).every(n => n === 1), "no máximo um regional por região em cada bloco");
  const pf = S.poolFor(c, cdb, regs[0]);
  ok(pf.list.every(id => S.regionOf(cdb.teams[id]) === regs[0].regional), "convites do regional só da região");
  c.year = 2016; c.scene.eco = 0.3; SC.valve(c, cdb, null);
  ok(S.R(c).calendar.t4 === Math.min(7, Math.max(2 + Math.floor((2016 - c.scene.start) / 2), Math.floor((c.teams.length - 40) / 8))), `Ascend fecha os blocos com o tempo (${S.R(c).calendar.t4} por semestre)`);
  c.events = []; S.setupSemester(c, cdb);
  ok(c.events.filter(e => e.tier === "t4").every(e => /Ascend/.test(e.name)) && c.events.some(e => e.tier === "t4"), `Ascend no tier 4 do cenário do zero (${c.events.filter(e => e.tier === "t4").map(e => e.name).join(", ")}; calendário ${JSON.stringify(S.R(c).calendar)})`);
  let k = 0; while (c.sem === 1 && k++ < 40) S.advanceWeek(c, cdb);
  ok(c.sem === 2 && c.history.at(-1).champions.some(x => x.tier === "t1"), "semestre com calendário livre termina");
}
// Nick igual ao de um jogador real não muda o fictício (idade, potencial), e temporada já estragada se conserta ao abrir.
{ const x = S.newSeason(buildWorld(), 2001, 5, undefined, { cenario: "zero" }), ps = x.db.teams[x.teams[0]].players.map(id => x.db.players[id]), real = Object.entries(D.bio).filter(([, b]) => b[1] >= 2000 && b[2] === "k"), was = ps[0].born;
  ps[0].nick = real[0][0]; ps[1].nick = real[1][0]; ps[1].born = real[1][1][1]; const pa = ps[0].pa; S.ensureWorld(x, x.db);
  ok(ps[0].born === was && ps[0].pa === pa, "xará de jogador real mantém idade e potencial");
  ok(Object.values(x.db.players).every(p => 2001 - p.born >= 17), "ninguém do começo com menos de 17 anos, nem em temporada já estragada"); }
// Contratação por época: no começo quase tudo é de um país só, e o mercado abre com a profissionalização.
{ const x = S.newSeason(buildWorld(), 2001, 6, undefined, { cenario: "zero" }), xdb = x.db, MK = S.MK, top = t => { const c = {}; t.players.forEach(id => { const k = xdb.players[id].country; c[k] = (c[k] || 0) + 1; }); return Math.max(...Object.values(c)); };
  const T = () => x.teams.map(id => xdb.teams[id]), nac = () => T().filter(t => top(t) >= 4).length / x.teams.length;
  ok(nac() >= 0.85, `2001: elencos de um país só (${Math.round(100 * nac())}%)`);
  ok(T().every(t => t.maxf === 0 && MK.hireScope(x, t) <= 1), "2001: ninguém contrata de outra região, no máximo quem fala a mesma língua");
  while (x.history.length < 6) S.advanceWeek(x, xdb);
  ok(nac() >= 0.65, `2004: a maioria segue nacional (${Math.round(100 * nac())}%)`);
  ok(T().every(t => t.players.length === 5), "ninguém fica sem titular por causa da trava");
  const opened = o => { for (const g of SC.REGIONS) x.scene.open[g] = o; MK.eraHiring(x, xdb); return T().map(t => MK.hireScope(x, t)); };
  const a0 = opened(0), a5 = opened(0.5), a1 = opened(1), m = l => l.reduce((p, q) => p + q, 0) / l.length;
  ok(m(a0) < m(a5) && m(a5) < m(a1) && a1.some(k => k === 0) && a1.some(k => k === 4), `abertura maior, contratação mais ampla; algumas nunca se abrem (${m(a0).toFixed(1)} ${m(a5).toFixed(1)} ${m(a1).toFixed(1)})`);
  const t = T().find(q => q.maxf == null), z = T().find(q => q.maxf === 0);
  ok(t && z, "com o mercado aberto há equipes dos dois tipos");
  MK.GM.setTeam(x, xdb, z.id, "teste", true); ok(z.maxf == null, "equipe gerida não tem a trava da época");
  ok(SC.openOf(1) === 0 && SC.openOf(9) === 1 && SC.openOf(4) < SC.openOf(6), "abertura cresce com a profissionalização"); }
// Escudos: a lista da interface bate com a pasta, e toda sigla listada é de alguma organização.
{ const fs = require("fs"), path = require("path"), root = path.join(__dirname, ".."), src = fs.readFileSync(path.join(root, "js/ui/base.js"), "utf8"), list = k => new RegExp(`const ${k} = new Set\\("([^"]*)"`).exec(src)[1].split(" "), O = require("../js/core/orgs.js");
  const tags = list("LOGO_TAGS"), files = new Set(fs.readdirSync(path.join(root, "assets/logos")).map(f => f.replace(/\.webp$/, ""))), known = new Set([...O.old.map(o => o.tag), ...Object.keys(O.base), ...Object.values(gdb.teams).map(t => t.tag), ...Object.values(S.newSeason(buildWorld(), 2027, 3, undefined, { cenario: "franquia" }).db.teams).map(t => t.tag)]);   // franquia cria as orgs da pirâmide
  ok(tags.length === files.size && tags.every(t => files.has(t)), "escudos listados e arquivos batem");
  ok(new Set(tags.map(t => t.toLowerCase())).size === tags.length, "nenhum escudo difere só por maiúsculas");
  ok([...list("LOGO_PLATE"), ...list("LOGO_LIGHT")].every(t => files.has(t)) && tags.every(t => known.has(t)), "placas e siglas existem"); }
// Quebra do domínio: saciedade, estrela que não fica presa, saída para estudar ou trabalhar, organização que fecha e compra do core.
{ const MK = S.MK, x = S.newSeason(buildWorld(), 2001, 7, undefined, { cenario: "zero" }), xdb = x.db, T = () => x.teams.map(id => xdb.teams[id]);
  const id0 = x.teams[0]; x.titles[id0] = [1, 2, 3, 4, 5, 6].map(i => ({ y: 2001, s: 1, tier: i % 2 ? "t1" : "major" }));
  ok(MK.satOf(x, id0) === 1 && MK.satOf(x, x.teams[1]) === 0, "saciedade com 6 títulos grandes no ano");
  x.titles[id0] = [{ y: 2001, s: 1, tier: "t2" }, { y: 2001, s: 1, tier: "t1" }, { y: 2001, s: 1, tier: "t1" }]; x.titles[x.teams[1]] = Array(8).fill({ y: 2001, s: 1, tier: "t1" }); x.week++;
  ok(MK.satOf(x, id0) === 0 && MK.satOf(x, x.teams[1]) === 1, "tier 2 não conta; 2 de 10 títulos não pesam, 8 de 10 sim");
  const p = Object.values(xdb.players).find(q => !q.ret);
  x.scene.regions[MK.bigOf(p.country)].prof = 1; const q1 = MK.jobQuit(x, p, 23); x.scene.regions[MK.bigOf(p.country)].prof = 4.5; const q4 = MK.jobQuit(x, p, 23);
  ok(q1 > 0.02 && q4 === 0 && MK.jobQuit(x, p, 31) === 0, `saída para estudar ou trabalhar some com a profissionalização (${q1.toFixed(3)})`);
  x.scene.star = x.scene.star || 74; x._r = E.rngFrom(9); x._win = true;
  const pct = MK.rankPct(x, xdb, S.CTX || { rankList: S.rankList }), top = T().find(t => t.maxf === 0), star = Object.values(xdb.players).filter(q => !q.ret && MK.isStar(x, q) && q.team && q.team !== (top && top.id))[0];
  ok(top && star, "há estrela e equipe de mercado fechado no começo");
  const ctx = S.CTX;
  // Compra do core: o elenco e os pontos ficam na vaga, que passa a ter o nome da compradora.
  const [sx, bx] = T().slice(0, 2), core = [...sx.players], old = [...bx.players], elo = x.elo[sx.id], sn = sx.name, bn = bx.name; bx.budget = 9e6;
  MK.coreSale(x, xdb, sx, bx, 500000, pct, ctx);
  ok(sx.name === bn && bx.name === sn && sx.players.join() === core.join() && x.elo[sx.id] === elo, "compra do core: elenco e pontos com a compradora");
  ok(old.every(id => !bx.players.includes(id) && xdb.players[id].team !== bx.id) && bx.players.length === 5 && sx.formerly.some(f => f.name === sn), "vendedora monta elenco novo, o antigo da compradora fica livre");
  // Organização que fecha: o elenco segue junto numa organização nova, com a vaga.
  // Sem org do mesmo país, a vaga pode ficar sem dono; testa a primeira que encontra uma org do país do elenco.
  let took = null;
  for (const tf of T().slice(5)) { const fn = tf.name, fp = [...tf.players], cc = MK.homeCountry(xdb, tf); if (MK.takeOver(x, xdb, tf, pct, ctx, "fold")) { took = { tf, fn, fp, cc }; break; } }
  ok(took && took.tf.name !== took.fn && took.tf.players.join() === took.fp.join() && (!took.cc || took.tf.country === took.cc), "org que fecha: elenco segue junto em outra, do mesmo país"); }
// Mercado fechado da era: outra língua fica de fora, a mesma língua entra.
{ const t = { tag: "zz", region: "Europa", players: [], recruit: { scope: "lang", fixed: 1, era: 1, pref: ["SE"], lang: "scan" } };
  ok(S.MK.recruitFit({ players: {} }, t, { country: "BR" }) === -1 && S.MK.recruitFit({ players: {} }, t, { country: "NO" }) > 0, "era fechada: brasileiro fora de equipe sueca, norueguês entra"); }
// Cenário atual não muda
const cur = S.newSeason(buildWorld(), 2027, 21);
ok(!cur.scene && !cur.events.some(e => e.zorg), "cenário atual sem organizadoras do cenário do zero");
// Teto da época: 80 com a cena amadora, 95 com prof 6; o cenário atual fica em 95; a evolução não passa do teto.
{ const MKm = S.MK, z = S.newSeason(buildWorld(), 2001, 5, undefined, { cenario: "zero" }), zdb = z.db;
  const p = zdb.players[zdb.teams[z.teams[0]].players[0]], reg = zdb.teams[p.team].region;
  ok(MKm.eraCap(z, p) === 80, `teto da época no começo: 80 (${MKm.eraCap(z, p)})`);
  z.scene.regions[reg].prof = 3.5; ok(MKm.eraCap(z, p) === 87.5, "teto com prof 3,5: 87,5");
  z.scene.regions[reg].prof = 9; ok(MKm.eraCap(z, p) === 95, "teto com prof 9: 95");
  ok(MKm.eraCap(cur, cur.db.players[cur.db.teams[cur.teams[0]].players[0]]) === 95, "cenário atual: teto 95");
  z.scene.regions[reg].prof = 1;
  const d = MKm.devProfile(p); d.tal = 94; d.sf = 0; d.env = 1.2; d.work = 1.25; p.born = z.year - 17; d.shockS = 5;
  for (let i = 0; i < 26 * 6; i++) MKm.devStep(z, p, 1 / 26, E.rngFrom(i + 1), 0);
  ok(E.ovr(p) <= 81, `jovem de talento 94 fica no teto da cena amadora (${E.ovr(p).toFixed(1)})`); }
// Dinheiro que acompanha a cena: patrocínio em linha com a posição e escalado pela região; o cenário atual não muda.
{ const MKm = S.MK, z = S.newSeason(buildWorld(), 2001, 5, undefined, { cenario: "zero" }), t = z.db.teams[z.teams[0]];
  const k = MKm.zMoney(z, t); ok(k >= 0.5 && k <= 0.6, `multiplicador do dinheiro no começo (${k})`);
  ok(Math.abs(MKm.sponsorOf(1, z, t) - k * 1100000) < 1 && Math.abs(MKm.sponsorOf(0, z, t) - k * 200000) < 1, "patrocínio do zero: 200 mil + 900 mil × percentil, escalado");
  ok(MKm.sponsorOf(1, z, t) - MKm.opsOf(1, z, t) < MKm.sponsorOf(0.5, z, t) - MKm.opsOf(0.5, z, t) + 60000, "no zero o líder não sobra muito mais que o meio antes da folha");
  ok(MKm.sponsorOf(1, cur, cur.db.teams[cur.teams[0]]) === 1450000 && MKm.zMoney(cur, cur.db.teams[cur.teams[0]]) == null, "cenário atual: patrocínio de antes");
  ok(z.teams.every(id => (z.db.teams[id].budget || 0) < 3000000), "caixa do começo na escala da cena"); }
// Desgaste da organização: depois de anos no top 10 vem a crise (patrocínio pela metade, caixa cortado, contratações congeladas).
{ const z = S.newSeason(buildWorld(), 2001, 5, undefined, { cenario: "zero" }), zdb = z.db;
  const t = zdb.teams[z.teams.find(id => !zdb.teams[id].orgless)], pct = Object.fromEntries(z.teams.map(id => [id, id === t.id ? 1 : 0.2]));
  const ctx = S.CTX;
  t.topRun = 3; S.MK.orgWear(z, zdb, pct, ctx); ok(t.topRun === 4 && !t.crisis, "menos de 3 anos no top 10: sem crise");
  let k = 0; while (!t.crisis && k++ < 60) { t.topRun = 30; t.budget = 1000000; t.spon = 400000; z.year++; S.MK.orgWear(z, zdb, pct, ctx); }
  const S0 = S.MK.si(z);
  const sold = (t.ledger || []).some(l => /Venda/.test(l.txt || l[1] || JSON.stringify(l)));
  ok(t.crisis && t.crisis.until === S0 + 2 && t.spon === 200000 && (t.budget <= 400000 || sold) && !t.topRun, `crise: patrocínio pela metade, 60% do caixa sai, um ano congelado (${k} tentativas, ${JSON.stringify({ c: t.crisis, S0, spon: t.spon, b: t.budget, sold })})`);
  const o = zdb.teams[z.teams.find(id => id !== t.id && !zdb.teams[id].orgless)]; o.topRun = 2; S.MK.orgWear(z, zdb, pct, ctx);
  ok(o.topRun === undefined && !o.crisis, "fora do top 10 a conta cai 2"); }
// Aposentado enxuto: fica o histórico de OVR e os 6 últimos torneios.
{ const z = S.newSeason(buildWorld(), 2001, 5, undefined, { cenario: "zero" }), zdb = z.db, p = Object.values(zdb.players)[0];
  S.MK.devProfile(p); p.dev.hist.push({ y: 2001, s: 1, o: 70, env: 0.5, sh: 0 }); p.ret = { y: 2001, s: 1, age: 35 };
  z.pev[p.id] = Array.from({ length: 12 }, (_, i) => [2001, 1, "e" + i]);
  S.MK.slimRetired(z, zdb);
  ok(p.slim && Object.keys(p.dev).join() === "hist" && p.dev.hist.every(h => h.env === undefined) && z.pev[p.id].length === 6 && z.pev[p.id][5][2] === "e11", "aposentado enxuto"); }
console.log(fail ? `cenário: ${fail} falha(s)` : "cenário: ok");
process.exit(fail ? 1 : 0);
