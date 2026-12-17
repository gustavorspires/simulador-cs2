// Meta do jogo: efeito no motor, sinais das partidas, atualizações (menor, grande, versão nova), cópia e resposta entre as
// equipes, adaptação dos jogadores e reconstrução das séries.
const { buildWorld, S, E } = require("./world.js"), ME = require("../js/core/meta.js"), RU = require("../js/core/rules.js");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("  FALHOU: " + m); fail++; } };
const zero = o => Object.fromEntries(ME.AXES.map(a => [a, (o || {})[a] || 0]));
// Motor: meta neutro dá o mesmo resultado de sem meta; lado e armas mudam o que se vê.
{ const db = buildWorld(), [A, B] = ["vit", "fur"].map(k => db.teams[k] || Object.values(db.teams).find(t => t.players.length === 5)), run = (meta, n = 60) => { let ct = 0, rp = 0; const t = { awp: 0, rifle: 0, smg: 0, pistol: 0 }, sc = []; for (let i = 0; i < n; i++) { const r = E.simulateMap(A, B, db.players, "mirage", { seed: 1000 + i, lite: true, meta, tally: t }); sc.push(r.score.join("-")); for (const s of Object.values(r.stats)) { ct += s.CT.rw; rp += s.CT.rp; } } const k = t.awp + t.rifle + t.smg + t.pistol; return { sc: sc.join(), ct: ct / rp, awp: t.awp / k, pistol: t.pistol / k }; };
  const n = run(undefined), z = run(ME.forEngine(zero())), c = run(ME.forEngine(zero({ ct: 1 })), 300), t = run(ME.forEngine(zero({ ct: -1 })), 300), w = run(ME.forEngine(zero({ awp: 1 })), 300), l = run(ME.forEngine(zero({ awp: -1 })), 300);
  ok(n.sc === z.sc, "meta neutro não muda nenhum placar");
  ok(c.ct > t.ct + 0.03 && c.ct - t.ct < 0.16, `lado forte ganha mais rodadas, sem exagero (${t.ct.toFixed(3)} a ${c.ct.toFixed(3)})`);
  ok(w.awp > l.awp, `AWP forte mata mais (${l.awp.toFixed(3)} a ${w.awp.toFixed(3)})`); }
// Regra desligada (padrão do cenário atual): nada aparece na temporada.
{ const st = S.newSeason(buildWorld(), 2027, 3); for (let i = 0; i < 3; i++) S.advanceWeek(st, st.db);
  ok(!st.meta && !st.events.some(e => e.series.some(c => c.mt != null)), "desligado: sem meta na temporada"); }
// Ligada: conta as partidas, guarda a versão em cada série e reconstrói igual.
const st = S.newSeason(buildWorld(), 2027, 3, RU.normalize({ world: { meta: true } })), db = st.db;
while (!st.history.length) { if (st.week === 12) { st.meta.x.ct = 0.2; ME.change(st, { ...st.meta.x, ct: 0.9, "Tático": 0.8 }, { k: "patch" }); } S.advanceWeek(st, db); if (st.week === 20) {
  const all = st.events.flatMap(e => e.series).filter(c => c.mt != null), pick = all.filter((_, i) => i % 9 === 0);
  ok(new Set(all.map(c => c.mt)).size >= 2 && pick.every(c => S.rebuildSeries(st, db, c).matchesStored), `séries de metas diferentes reconstruídas iguais (${pick.length})`);
  ok(st.meta.cnt.n > 100 && ME.signals(st) && ME.signals(st).ct > 1, "CT forte aparece nos sinais das partidas"); } }
ok(ME.gameOf(st).ver === "cs2", "cenário atual joga no CS2");
// Atualização menor puxa de volta o que está forte demais.
{ const hit = { n: 0, down: 0 }; for (let i = 0; i < 60; i++) { const c = JSON.parse(JSON.stringify({ seedBase: i, year: 2028, sem: 1, week: 5, meta: st.meta })); c.meta.x = zero({ awp: 0.8 }); ME.smallPatch(c, { ...zero(), awp: 3 }, E.rngFrom(i + 1), () => {}); const d = c.meta.x.awp - 0.8; if (d) { hit.n++; if (d < 0) hit.down++; } }
  ok(hit.n >= 40 && hit.down >= hit.n * 0.8, `atualização menor enfraquece a AWP forte demais (${hit.down} de ${hit.n})`); }
// Versão grande e grande atualização.
{ const mk = (ver, since, year) => { const c = { seedBase: 7, year, sem: 1, week: 1, teams: [], scene: { start: 2001, regions: { a: { pub: 5 } }, valve: { ver, since } } }; ME.init(c); return c; };
  const run = (c, years) => { const big = []; for (let w = 0; w < years * 52; w++) { const n = c.meta.hist.length; ME.week(c, { teams: {}, players: {} }, { rank: [], major: false, say: () => {} }); const h = c.meta.hist[c.meta.hist.length - 1]; if (c.meta.hist.length !== n || (h && h.y === c.year && h.s === c.sem && h.w === c.week)) if (h.k === "grande") big.push(c.year + (c.sem - 1) / 2); if (++c.week > 26) { c.week = 1; if (c.sem === 1) c.sem = 2; else { c.sem = 1; c.year++; } } } return big; };
  const go = mk("csgo", 2012, 2012), b = run(go, 14);
  ok(b.length >= 1 && b.every(y => y >= 2017) && b.every((y, i) => !i || y - b[i - 1] >= 4.5), `CS:GO: atualização grande só depois de 5 anos no ar (${b.join(", ")})`);
  ok(go.scene.regions.a.pub > 5, "atualização grande traz público");
  const n = go.meta.hist.filter(h => h.k === "patch").length;
  ok(n >= 5 && n <= 20, `atualizações menores quase anuais (${n} em 14 anos)`);
  ok(!run(mk("cs16", 2001, 2001), 12).length, "CS 1.6 não recebe atualização grande");
  const v = mk("css", 2005, 2012), id = v.meta.id; v.scene.valve = { ver: "csgo", since: 2012.5 }; ME.week(v, { teams: {}, players: {} }, { rank: [], say: () => {} });
  ok(v.meta.id === id + 1 && v.meta.hist[0].k === "versao" && v.meta.shock.s > 1, "versão nova recomeça o meta e cobra adaptação"); 
  const m = mk("csgo", 2000, 2012), k = m.meta.id; for (let i = 0; i < 200; i++) { m.week = i % 26 + 1; m.seedBase = i; ME.week(m, { teams: {}, players: {} }, { rank: [], major: true, say: () => {} }); } ok(m.meta.id === k, "nada muda durante o Major"); }
// Moda demais gera resposta.
{ const c = { seedBase: 3, year: 2028, sem: 1, week: 5, teams: Object.keys(db.teams).slice(0, 5), meta: JSON.parse(JSON.stringify(st.meta)) }, out = {};
  for (let i = 0; i < 40; i++) { c.meta.x = zero({ "Agressivo": 0.9 }); ME.flow(c, db, null, E.rngFrom(i + 1), c.teams, () => {}); const h = c.meta.hist[c.meta.hist.length - 1]; out[h.k] = (out[h.k] || 0) + 1; if (h.k === "resposta") ok(c.meta.x["Agressivo"] < 0.4 && c.meta.x["Paciente"] > 0.3, "resposta derruba o estilo da moda e sobe o contrário"); }
  ok(out.resposta > 5, `moda vira resposta (${JSON.stringify(out)})`); }
// Adaptação: em torno de zero, dentro do limite, uma vez só.
{ const b4 = Object.fromEntries(Object.values(db.players).filter(p => !p.ret).map(p => [p.id, E.ovr(p)])); st.meta.shock = { s: 1.7, why: "teste" }; const res = ME.applyShock(st, db, 95), d = Object.entries(b4).map(([id, o]) => E.ovr(db.players[id]) - o), m = d.reduce((a, x) => a + x, 0) / d.length;
  ok(Math.abs(m) < 0.8 && Math.max(...d.map(Math.abs)) <= 5 && d.some(x => x >= 2) && d.some(x => x <= -2), `adaptação individual (média ${m.toFixed(2)})`);
  ok(res.up.length && !ME.applyShock(st, db, 95) && Object.values(db.players).every(p => (p.pa || 0) <= 95), "aplica uma vez e respeita o teto"); }
console.log(fail ? `meta: ${fail} falha(s)` : "meta: ok"); process.exit(fail ? 1 : 0);
