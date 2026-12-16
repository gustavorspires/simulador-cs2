// Cenário do zero (fase 1): mundo inicial fictício e equilibrado, organizações do começo, fila das outras por geração,
// regras do começo e vários semestres jogados sem erro.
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
ok(st.teams.length >= 38, `circuito segue com cerca de 40 equipes (${st.teams.length})`);
console.log(fail ? `cenário: ${fail} falha(s)` : "cenário: ok");
process.exit(fail ? 1 : 0);
