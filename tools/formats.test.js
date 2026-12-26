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
    ok(!!s.title && (s.tab === "grupos" || s.tab === "playoffs"), `${tag}: seção com título e aba`);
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
ok(F.phaseLabel(de, r0.list[0], r0.label, r0) === "Grupo A · Superior · rodada 1", "phaseLabel de grupo: " + F.phaseLabel(de, r0.list[0], r0.label, r0));
const sw = st.events.find(e => e.kind === "swiss16"); ok(F.phaseLabel(sw, sw.rounds[2].list[0], sw.rounds[2].label, sw.rounds[2]) === "Suíço · rodada 3", "phaseLabel do suíço");
// formato desconhecido (save sem receita)
const unk = { id: "x", tier: "t2", kind: "gsl16-velho", name: "X", status: "done", teams: [], series: [{ a: "a", b: "b", w: [2, 1], stage: "Algo · coisa" }], rounds: [] };
const Lu = F.layoutEvent(unk, st); ok(Lu.sections.length === 1 && Lu.sections[0].kind === "list" && Lu.sections[0].list.length === 1, "formato desconhecido vira lista");
// Liga em turno e returno: uma rodada por semana, sem playoffs.
{
  const RU = require("../js/core/rules.js");
  const fmt = { stages: [{ type: "liga", n: 6, bo: 3, legs: 2 }], po: { n: 0 } };
  ok(!RU.validate(fmt).length, "validate aceita a liga de 6: " + RU.validate(fmt).join(" "));
  ok(RU.validate({ stages: [{ type: "liga", n: 3, bo: 3, legs: 2 }], po: { n: 0 } }).length > 0, "validate recusa liga de 3");
  ok(RU.validate({ stages: [{ type: "liga", n: 13, bo: 3, legs: 2 }], po: { n: 0 } }).length > 0, "validate recusa liga de 13");
  ok(RU.TYPE_NAME.liga === "liga em turno e returno", "nome do tipo liga");
  ok(RU.TIERS.liga && RU.TIERS.liga.rank === 4 && RU.TIERS.liga.k === 28 && !RU.TIERS.liga.fill && RU.TIERS.liga.elite, "tier liga como t1");
  ok(RU.TIERS.msi && RU.TIERS.msi.rank === 4.5 && RU.TIERS.msi.lock && !RU.TIERS.msi.invites, "tier msi como major");
  ok(RU.TIERS.asc && RU.TIERS.asc.rank === 1 && RU.TIERS.asc.quiet && RU.TIERS.asc.inPerson === false, "tier asc como t4");
  const st2 = S.newSeason(buildWorld(), 2027, 1);
  const teams = st2.teams.slice(0, 6);
  const e = { id: "liga-teste", name: "Liga teste", short: "Liga", tier: "liga", kind: "liga", lg: "br", size: 6, prize: 600000, city: "Online", cc: "", venue: { g: { name: "Online", city: "Online", cc: "" }, p: { name: "Online", city: "Online", cc: "" } },
    status: "upcoming", series: [], teams: [...teams], declined: [], place: {}, pstats: {}, fmt,
    phases: Array.from({ length: 10 }, (_, rd) => ({ week: rd + 1, run: "stage", k: 0, rd })) };
  st2.events.push(e);
  ok(st2.week === 1, "temporada nova começa na semana 1");
  S.advanceWeek(st2, st2.db);   // semana 1
  ok(e.series.length === 3, "semana 1: 3 séries (6 times), veio " + e.series.length);
  for (let w = 2; w <= 5; w++) S.advanceWeek(st2, st2.db);
  ok(!!e.liga && Object.values(e.liga.table).every(x => x.t.j === 5 && x.j === 5), "turno completo: 5 jogos cada");
  ok(e.status !== "done", "liga segue depois do turno");
  for (let w = 6; w <= 10; w++) S.advanceWeek(st2, st2.db);
  ok(!!e.liga && Object.values(e.liga.table).every(x => x.j === 10), "returno completo");
  ok(e.status === "done" && Object.keys(e.place).length === 6, "liga encerrada com colocações");
  ok(JSON.stringify(S.ligaTable(e, "total")) === JSON.stringify(Object.keys(e.place).sort((a, b) => parseInt(e.place[a]) - parseInt(e.place[b]))), "ordem da tabela = colocações");
  ok(S.ligaTable(e, "turno").length === 6, "tabela do turno com 6");
  const pairs = e.series.map(c => [c.a, c.b].sort().join()); ok(new Set(pairs).size === 15 && pairs.length === 30, "cada dupla se enfrenta duas vezes");
  const home = e.series.map(c => c.a + ">" + c.b); ok(new Set(home).size === 30, "no returno os mandos se invertem");
  ok(e.rounds.filter(r => r.label.startsWith("Rodada ")).length === 10 && e.rounds.every(r => r.wk >= 1 && r.wk <= 10), "uma rodada por semana");
  ok(e.lg === "br", "e.lg segue sendo o id da liga");
}
// Ascend (tier asc): roda em segundo plano, sem notícia nenhuma do evento.
{
  const ST = require("../js/core/stories.js"), orig = ST.series;
  let added = 0;
  ST.series = (st, db, ev, x, news) => { const n0 = st.news.length; orig(st, db, ev, x, news); if (ev.tier === "asc") added += st.news.length - n0; };
  const st3 = S.newSeason(buildWorld(), 2027, 1), vn = { name: "Online", city: "Online", cc: "" };
  const a = { id: "asc-teste", name: "Ascend teste", short: "Ascend teste", tier: "asc", kind: "liga", lg: "eu", size: 5, prize: 50000, city: "Online", cc: "", venue: { g: vn, p: vn },
    status: "upcoming", series: [], teams: st3.teams.slice(0, 5), declined: [], place: {}, pstats: {}, fmt: { stages: [{ type: "liga", n: 5, bo: 3, legs: 2 }], po: { n: 0 } },
    phases: Array.from({ length: 10 }, (_, rd) => ({ week: rd + 1, run: "stage", k: 0, rd })) };
  st3.events = [a];   // só o Ascend: toda série da semana é dele
  const yields = [];
  for (let w = 1; w <= 10; w++) { const g = S.weekGen(st3, st3.db); let r; do { r = g.next(); if (r.value && r.value.type === "round") yields.push(r.value); } while (!r.done); }
  ST.series = orig;
  ok(a.status === "done" && a.series.length === 20, "Ascend de 5 encerrado com 20 séries");
  ok(!yields.length, "Ascend não anuncia rodada");
  ok(added === 0, "Ascend sem notas de sequência ou desempenho (vieram " + added + ")");
  ok(!st3.news.some(n => n.kind === "upset"), "Ascend sem zebra no noticiário");
  ok(!st3.news.some(n => n.text.includes("Ascend teste")), "nenhuma notícia cita o Ascend: " + (st3.news.find(n => n.text.includes("Ascend teste")) || {}).text);
}
console.log(fail ? `formats: ${fail} falhas` : "formats: ok");
process.exit(fail ? 1 : 0);
