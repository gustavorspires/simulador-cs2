// Migrações de save: uma temporada salva antes das receitas (fases com nomes antigos, sem st.sv), na semana 5, carrega,
// fecha o semestre e joga o seguinte. Todo evento termina com campeão e a tela de chaves mostra toda série uma vez.
const zlib = require("zlib"), fs = require("fs"), path = require("path");
const { buildWorld, S } = require("./world.js");
const F = require("../js/ui/formats.js");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("  FALHOU: " + m); fail++; } };
const st = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, "../tests/fixtures/save-antes-das-receitas.json.gz"))).toString());
ok(!st.sv && st.events.some(e => e.phases.some(p => p.run === "deGroups")), "fixture é um save antigo");
S.ensureWorld(st, buildWorld());
ok(st.sv > 0 && st.events.every(e => e.fmt && e.phases.every(p => p.run === "stage" || p.run === "po")), "todos os eventos ganham receita e fases novas");
ok(st.events.filter(e => e.tier === "rmr").every(e => e.parent && e.src.type === "regiao"), "RMRs apontam para o Major");
const cover = e => {
  const seen = new Map();
  for (const s of F.layoutEvent(e).sections) for (const m of [...(s.lanes || []).flatMap(l => l.cols.flatMap(c => c.matches)), ...(s.swiss ? s.swiss.rounds.flatMap(r => r.pools.flatMap(p => p.matches)) : []), ...(s.list || [])]) if (m.series != null) seen.set(m.series, (seen.get(m.series) || 0) + 1);
  return e.series.every((c, i) => seen.get(i) === 1);
};
for (const e of st.events) if (e.status === "done") ok(cover(e), `${e.id} (já jogado): toda série na tela`);
const sem0 = st.sem;
try { while (st.sem === sem0) S.advanceWeek(st, st.db); } catch (err) { ok(false, "semestre antigo quebrou: " + err.stack.split("\n").slice(0, 3).join(" | ")); }
const h = st.history[st.history.length - 1];
ok(h && h.major && h.champions.length >= 25, `semestre antigo fecha com Major e campeões (${h && h.champions.length})`);
for (let w = 0; w < 27; w++) S.advanceWeek(st, st.db);
for (const e of st.events) if (e.tier !== "qual" && e.tier !== "rmr") ok(e.status === "done" && e.winner && cover(e), `${e.id} do semestre seguinte`);
console.log(fail ? `migrações: ${fail} falha(s)` : "migrações: ok");
process.exit(fail ? 1 : 0);
