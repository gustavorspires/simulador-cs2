// Modelo de exibição dos torneios (js/ui/formats.js): cobre toda série uma vez, com fases nomeadas e classificados.
const { buildWorld, S } = require("./world.js");
const F = require("../js/ui/formats.js");
let fail = 0; const ok = (c, m) => { if (!c) { console.log("  FALHOU: " + m); fail++; } };
const st = S.newSeason(buildWorld(), 2027, 1);
for (let w = 1; w <= 26; w++) S.advanceWeek(st, st.db);
const all = (L, f) => L.sections.flatMap(s => [...(s.lanes || []).flatMap(l => l.cols.flatMap(c => c.matches)), ...(s.swiss ? s.swiss.rounds.flatMap(r => r.pools.flatMap(p => p.matches)) : []), ...(s.list || [])]).filter(f || (() => true));
const kinds = {};
for (const e of st.events) {
  const L = F.layoutEvent(e, st), tag = `${e.id} ${e.tier}/${e.kind}`;
  kinds[e.kind] = (kinds[e.kind] || 0) + 1;
  const ms = all(L, m => m.series != null), seen = new Map();
  for (const m of ms) seen.set(m.series, (seen.get(m.series) || 0) + 1);
  ok(e.series.every((c, i) => seen.get(i) === 1), `${tag}: toda série aparece exatamente uma vez (${seen.size}/${e.series.length})`);
  ok(!L.sections.some(s => s.kind === "list" && s.title !== "Jogos dos grupos") || e.kind === "unknown", `${tag}: nenhum jogo caiu na lista genérica`);
  for (const s of L.sections) {
    ok(!!s.title, `${tag}: seção com título`);
    for (const l of s.lanes || []) for (const c of l.cols) ok(!!c.title, `${tag}/${s.title}: coluna com título`);
    const ids = new Set(all({ sections: [s] }).map(m => m.id));
    for (const m of all({ sections: [s] })) ok(!m.next || ids.has(m.next), `${tag}/${s.title}: next ${m.next} existe`);
    if (s.swiss) { const n = s.swiss.rounds.reduce((a, r) => a + r.pools.reduce((b, p) => b + p.matches.length, 0), 0); ok(n > 0 && s.swiss.rounds.every(r => r.pools.every(p => /^\d–\d$/.test(p.record))), `${tag}/${s.title}: suíço com campanhas no formato 2–0`); }
  }
  if (e.kind === "de16" && e.status === "done") {
    const gs = L.sections.filter(s => /^Grupo /.test(s.title));
    ok(gs.length === 2 && gs.every(s => s.lanes.length === 2 && s.standing && s.standing.map(x => x.dest).join() === "semifinal,quartas,quartas"), `${tag}: dois grupos com chave superior e inferior e 3 classificados`);
    ok(gs.every(s => s.lanes[0].cols.map(c => c.title).join() === "Superior · rodada 1,Semifinal superior,Final superior"), `${tag}: colunas da superior nomeadas`);
    const up = gs[0].lanes[0].cols; ok(up[0].matches.every(m => m.next && up[1].matches.some(x => x.id === m.next)), `${tag}: rodada 1 liga na semifinal superior`);
  }
}
ok(kinds.de16 && kinds.swiss16 && kinds.gsl8 && kinds.major && kinds.qual, "semestre cobre de16, swiss16, gsl8, major e qual");
const de = st.events.find(e => e.kind === "de16"), r0 = de.rounds[0];
ok(F.phaseLabel(de, r0.list[0], r0.label) === "Grupo A · Superior · rodada 1", "phaseLabel de grupo: " + F.phaseLabel(de, r0.list[0], r0.label));
const sw = st.events.find(e => e.kind === "swiss16"); ok(F.phaseLabel(sw, sw.rounds[2].list[0], sw.rounds[2].label) === "Suíço · rodada 3", "phaseLabel do suíço");
// liga antiga e formato desconhecido
const league = { id: "old-league", tier: "league", kind: "league", name: "Liga", status: "live", teams: ["a", "b"], series: [{ a: "a", b: "b", w: [2, 0], stage: "Rodada 1" }], table: { a: { w: 1, l: 0, pts: 3 }, b: { w: 0, l: 1, pts: 0 } } };
const Ll = F.layoutEvent(league, st); ok(Ll.sections[0].kind === "table" && Ll.sections[0].table.rows.length === 2, "liga do calendário antigo vira tabela");
ok(all(Ll, m => m.series === 0).length === 1, "jogos da liga aparecem uma vez");
const unk = { id: "x", tier: "t2", kind: "gsl16-velho", name: "X", status: "done", teams: [], series: [{ a: "a", b: "b", w: [2, 1], stage: "Algo · coisa" }], rounds: [] };
const Lu = F.layoutEvent(unk, st); ok(Lu.sections.length === 1 && Lu.sections[0].kind === "list" && Lu.sections[0].list.length === 1, "formato desconhecido vira lista");
console.log(fail ? `formats: ${fail} falhas` : "formats: ok");
process.exit(fail ? 1 : 0);
