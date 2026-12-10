// Mede a evolução dos jogadores contra as metas. Uso: node tools/evolucao.js [anos=8] [semente=7]
// Não grava nada; imprime a contagem do topo por ano, até onde os jovens chegam em relação ao talento, a variação
// por idade e situação, os choques no top 50, quanto as estrelas mudam e o efeito do ambiente.
const { buildWorld, S, E } = require("./world.js");
const MK = require("../js/core/market.js");
const YEARS = +(process.argv[2] || 8), SEED = +(process.argv[3] || 7);
const db = buildWorld(), st = S.newSeason(db, 2027, SEED), W = st.db;
const ageOf = p => p.born ? st.year - p.born : 25;
const top = () => { const o = Object.values(W.players).filter(p => !p.ret).map(p => E.ovr(p)); return { n90: o.filter(x => x >= 90).length, n85: o.filter(x => x >= 85).length, n80: o.filter(x => x >= 80).length, act: o.length }; };
const track = {};          // jogadores com até 21 anos: talento ao entrar no acompanhamento, pico e ambiente médio
const deltas = [];         // variação anual por idade e situação
let shocks = 0, shockSem = 0, starMoves = 0, starN = 0;
const lines = [];
const t0 = top(); lines.push(`${st.year}: 90+ ${t0.n90} · 85+ ${t0.n85} · 80+ ${t0.n80} · ativos ${t0.act}`);
for (let y = 0; y < YEARS; y++) {
  const snap = {};
  for (const p of Object.values(W.players)) if (!p.ret) {
    const d = MK.devProfile(p), age = ageOf(p);
    snap[p.id] = { o: E.ovr(p), age, sit: p.team ? (p.bench ? "banco" : "titular") : "livre", role: p.role, pa: p.pa };
    if (age <= 21 && !track[p.id]) track[p.id] = { tal: d.tal, peak: E.ovr(p), env: [], age0: age, sem: 0, tit: 0 };
    if (track[p.id]) { track[p.id].sem++; if (p.team && !p.bench) track[p.id].tit++; }
  }
  for (let s = 0; s < 2; s++) {
    while (st.week <= 26) S.advanceWeek(st, W);
    const t50 = Object.values(W.players).filter(p => !p.ret).sort((a, b) => E.ovr(b) - E.ovr(a)).slice(0, 50);
    shocks += t50.filter(p => p.dev && Math.abs(p.dev.shockS || 0) >= 2).length; shockSem++;
    S.advanceWeek(st, W);
    for (const [id, x] of Object.entries(track)) { const p = W.players[id]; if (!p || p.ret) continue; x.peak = Math.max(x.peak, E.ovr(p)); const a = ageOf(p); if (a >= 24 && a <= 27) (x.plat = x.plat || []).push(E.ovr(p)); const h = p.dev.hist[p.dev.hist.length - 1]; if (h && h.env != null) x.env.push(h.env); }
  }
  for (const [id, a] of Object.entries(snap)) {
    const p = W.players[id]; if (p.ret) continue;
    if (p.role === a.role) deltas.push({ ...a, d: E.ovr(p) - a.o });
    if (a.age <= 21) { starN++; if (MK.potStars(p.pa) !== MK.potStars(a.pa)) starMoves++; }
  }
  const t = top(); lines.push(`${st.year}: 90+ ${t.n90} · 85+ ${t.n85} · 80+ ${t.n80} · ativos ${t.act}`);
}
console.log(`semente ${SEED}, ${YEARS} anos\n\nTopo por ano\n  ` + lines.join("\n  "));
const stat = xs => { if (!xs.length) return "-"; const m = xs.reduce((a, b) => a + b, 0) / xs.length, sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); return `${m >= 0 ? "+" : ""}${m.toFixed(1)} ±${sd.toFixed(1)} (${xs.length})`; };
console.log("\nVariação de OVR por ano (média ±desvio, n)\n  idade | titular | banco | livre");
for (const [lo, hi] of [[16, 17], [18, 19], [20, 21], [22, 23], [24, 25], [26, 27], [28, 29], [30, 31], [32, 33], [34, 40]]) {
  const sel = k => deltas.filter(r => r.age >= lo && r.age <= hi && r.sit === k).map(r => r.d);
  console.log(`  ${lo}-${hi} | ${stat(sel("titular"))} | ${stat(sel("banco"))} | ${stat(sel("livre"))}`);
}
// Realizado x talento: quem entrou com até 21 anos e passou dos 25 até o fim
const all = Object.entries(track).filter(([id, x]) => { const p = W.players[id]; return p && !p.ret && ageOf(p) >= 25 && x.age0 <= 21; }).filter(([, x]) => x.plat && x.plat.length >= 2).map(([, x]) => ({ ...x, g: x.plat.reduce((a, b) => a + b, 0) / x.plat.length - x.tal, envM: x.env.length ? x.env.reduce((a, b) => a + b, 0) / x.env.length : 0 }));
// carreira de verdade: titular na maior parte dos anos acompanhados
for (const [label, done] of [["titulares na maior parte do tempo", all.filter(x => x.tit >= x.sem * 0.6)], ["os demais", all.filter(x => x.tit < x.sem * 0.6)]]) if (done.length) {
  console.log(`\n[${label}]`);
  const share = f => `${Math.round(100 * done.filter(f).length / done.length)}%`;
  console.log(`\nPatamar dos 24 aos 27 x talento (${done.length} jogadores que entraram com até 21 anos)`);
  console.log(`  acima do talento: ${share(x => x.g > 0.5)} · no talento (±0,5): ${share(x => Math.abs(x.g) <= 0.5)} · 1 a 3 abaixo: ${share(x => x.g < -0.5 && x.g >= -3)} · 3 a 6 abaixo: ${share(x => x.g < -3 && x.g >= -6)} · mais de 6 abaixo: ${share(x => x.g < -6)}`);
  console.log(`  média ${stat(done.map(x => x.g))}`);
  const hi = done.filter(x => x.tal >= 90);
  if (hi.length) console.log(`  talento 90+: ${hi.length} jogadores, ${hi.filter(x => x.peak >= 90).length} chegaram a 90+ (pico médio ${(hi.reduce((a, x) => a + x.peak, 0) / hi.length).toFixed(1)})`);
  const byEnv = [...done].sort((a, b) => a.envM - b.envM), third = Math.floor(byEnv.length / 3);
  if (third) console.log(`  efeito do ambiente (pico − talento): terço pior ${stat(byEnv.slice(0, third).map(x => x.g))} · terço do meio ${stat(byEnv.slice(third, 2 * third).map(x => x.g))} · terço melhor ${stat(byEnv.slice(2 * third).map(x => x.g))}`);
}
console.log(`\nChoques (≥2 pontos) no top 50: ${(shocks / shockSem).toFixed(1)} por semestre`);
console.log(`Estrelas que mudaram em um ano (jogadores de até 21): ${Math.round(100 * starMoves / Math.max(1, starN))}%`);
