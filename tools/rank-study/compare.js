// Compara métodos de ranking contra o gabarito (força real simulada) e na previsão da semana seguinte.
// Uso: node tools/rank-study/compare.js [pasta]
const fs = require("fs"), path = require("path");
const dir = process.argv[2] || "/tmp/rank-study";
const rec = JSON.parse(fs.readFileSync(path.join(dir, "rec.json"), "utf8"));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const weeks = rec.weeks, byWeek = {};
for (const s of rec.series) (byWeek[s.aw] = byWeek[s.aw] || []).push(s);
const logByWeek = {}; for (const x of rec.log) (logByWeek[x.aw] = logByWeek[x.aw] || []).push(x);
const TIER = { major: 1.6, t1: 1, t2: 0.4, rmr: 0.25, t3: 0.15 };
const PF = pl => [1, 0.5, 0.3, 0.15, 0.05, 0.02][pl === 1 ? 0 : pl === 2 ? 1 : pl <= 4 ? 2 : pl <= 8 ? 3 : pl <= 16 ? 4 : 5];
const fsOf = f => clamp((f - 1300) / 400, 0.25, 1.4);
const shared = (a, b) => a.filter(x => b.includes(x)).length;

// ---------- métodos: cada um devolve, para a semana i, {time: nota} ----------
const M = {};

M["ELO (atual, convites)"] = i => weeks[i].elo;

// Glicko-2 por série, período = semana. Troca de 3+ titulares aumenta a incerteza.
M["Glicko-2"] = (() => {
  const R = {}, out = []; let lastRoster = {};
  const Q = 1 / 173.7178, g = phi => 1 / Math.sqrt(1 + 3 * phi * phi / (Math.PI * Math.PI)), Ef = (mu, muj, phj) => 1 / (1 + Math.exp(-g(phj) * (mu - muj)));
  const get = id => R[id] = R[id] || { mu: 0, phi: 350 * Q, sig: 0.06 };
  for (let i = 0; i < weeks.length; i++) {
    const wk = weeks[i];
    for (const [id, ro] of Object.entries(wk.teams)) { const p = lastRoster[id]; if (p && shared(p, ro) <= 2) { const r = get(id); r.phi = Math.max(r.phi, 200 * Q); } }
    lastRoster = wk.teams;
    const games = {};
    for (const s of byWeek[wk.aw] || []) { const wa = s.w[0] > s.w[1] ? 1 : 0; (games[s.a] = games[s.a] || []).push([s.b, wa]); (games[s.b] = games[s.b] || []).push([s.a, 1 - wa]); }
    const snap = Object.fromEntries(Object.keys(games).map(id => [id, { ...get(id) }]));
    for (const [id, gl] of Object.entries(games)) {
      const r = get(id); let v = 0, d = 0;
      for (const [o, sc] of gl) { const ro = snap[o] || get(o), e = Ef(r.mu, ro.mu, ro.phi), gg = g(ro.phi); v += gg * gg * e * (1 - e); d += gg * (sc - e); }
      v = 1 / v; const delta = v * d;
      // volatilidade (simplificado: mantém sig) e atualização
      const phiStar = Math.sqrt(r.phi * r.phi + r.sig * r.sig);
      r.phi = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v); r.mu = r.mu + r.phi * r.phi * d;
    }
    for (const id of Object.keys(R)) if (!games[id]) { const r = R[id]; r.phi = Math.min(350 * Q, Math.sqrt(r.phi * r.phi + r.sig * r.sig)); }
    out.push(Object.fromEntries(Object.keys(wk.teams).map(id => { const r = get(id); return [id, (r.mu - 2 * r.phi) / Q]; })));   // nota conservadora
  }
  return i => out[i];
})();

// Ajuste conjunto numa janela (26 semanas, peso caindo pela metade a cada 8, online vale 60%).
function windowGames(i, perMap) {
  const now = weeks[i].aw, G = [];
  for (let k = Math.max(0, i - 25); k <= i; k++) for (const s of byWeek[weeks[k].aw] || []) {
    const wt = Math.pow(0.5, (now - s.aw) / 8) * (s.lan ? 1 : 0.6);
    if (perMap) for (const [x, y] of s.m) G.push([s.a, s.b, x, y, wt]);
    else G.push([s.a, s.b, s.w[0] > s.w[1] ? 1 : 0, 0, wt]);
  }
  return G;
}
// Bradley-Terry por mapa (quem ganha cada mapa), com prior leve para times de poucos jogos.
M["Bradley-Terry (mapas)"] = i => {
  const G = windowGames(i, true), ids = new Set(); for (const g of G) { ids.add(g[0]); ids.add(g[1]); }
  const s = {}; for (const id of ids) s[id] = 0;
  for (let it = 0; it < 60; it++) {
    const grad = {}, hess = {}; for (const id of ids) { grad[id] = -0.05 * s[id]; hess[id] = 0.05; }
    for (const [a, b, x, y, wt] of G) { const p = 1 / (1 + Math.exp(s[b] - s[a])), r = x > y ? 1 : 0; grad[a] += wt * (r - p); grad[b] -= wt * (r - p); const h = wt * p * (1 - p); hess[a] += h; hess[b] += h; }
    for (const id of ids) s[id] += grad[id] / hess[id];
  }
  return s;
};
// Massey: diferença de rounds por mapa, mínimos quadrados com regularização.
M["Massey (rounds)"] = i => {
  const G = windowGames(i, true), ids = new Set(); for (const g of G) { ids.add(g[0]); ids.add(g[1]); }
  const r = {}; for (const id of ids) r[id] = 0;
  for (let it = 0; it < 80; it++) {
    const num = {}, den = {}; for (const id of ids) { num[id] = 0; den[id] = 2; }
    for (const [a, b, x, y, wt] of G) { const d = clamp(x - y, -10, 10); num[a] += wt * (d + r[b]); den[a] += wt; num[b] += wt * (-d + r[a]); den[b] += wt; }
    for (const id of ids) r[id] = num[id] / den[id];
  }
  return r;
};

// Rankings de mérito sobre as colocações.
function meritParts(i, o) {
  const now = weeks[i].aw, T = weeks[i].teams, A = {}, L = {}, F = {}, lan = {};
  const keep = x => o.keep[shared(x.ro, T[x.t] || [])];
  for (let k = Math.max(0, i - 51); k <= i; k++) for (const x of logByWeek[weeks[k].aw] || []) {
    if (!T[x.t] || !TIER[x.tier]) continue;
    const age = now - x.aw, v = TIER[x.tier] * fsOf(x.field) * PF(x.pl) * keep(x);
    A[x.t] = (A[x.t] || 0) + v * Math.pow(0.5, age / o.half);
    if (age < 39) (lan[x.t] = lan[x.t] || []).push({ v, aw: x.aw });
  }
  for (const [id, l] of Object.entries(lan)) L[id] = l.sort((a, b) => b.aw - a.aw).slice(0, 10).reduce((s, x) => s + x.v * (o.lanDecay ? Math.exp(-(now - x.aw) / 40) : 1), 0);
  const fsum = {};
  for (let k = Math.max(0, i - 7); k <= i; k++) for (const s of byWeek[weeks[k].aw] || []) {
    const eloA = weeks[k].elo[s.a] || 1300, eloB = weeks[k].elo[s.b] || 1300; let ra = 0, rb = 0; for (const [x, y] of s.m) { ra += x; rb += y; }
    const sh = ra / Math.max(1, ra + rb), wa = s.w[0] > s.w[1] ? 1 : 0;
    for (const [id, won, share, opp] of [[s.a, wa, sh, eloB], [s.b, 1 - wa, 1 - sh, eloA]]) { const f = fsum[id] = fsum[id] || { q: 0, n: 0 }; f.q += clamp((opp - 1200) / 500, 0.1, 1.5) * (won + 0.5 * (share - 0.5)); f.n++; }
  }
  for (const [id, f] of Object.entries(fsum)) F[id] = Math.max(0, f.q / f.n) * Math.min(1, f.n / 6);
  return { A, F, L, ids: Object.keys(T) };
}
M["CSTV atual (total normalizado)"] = i => {
  const { A, F, L, ids } = meritParts(i, { keep: [0.05, 0.1, 0.3, 0.6, 0.85, 1], half: 11, lanDecay: true });
  const mx = o => Math.max(1e-9, ...ids.map(id => o[id] || 0));
  const mA = mx(A), mF = mx(F), mL = mx(L);
  return Object.fromEntries(ids.map(id => [id, Math.pow(0.5 * (A[id] || 0) / mA + 0.2 * (F[id] || 0) / mF + 0.3 * (L[id] || 0) / mL, 1.3)]));
};
M["CSTV corrigido (500/300/200, núcleo de 3)"] = i => {
  const { A, F, L, ids } = meritParts(i, { keep: [0, 0, 0, 0.9, 1, 1], half: 17 });
  const mx = o => Math.max(1e-9, ...ids.map(id => o[id] || 0));
  const mA = mx(A), mF = mx(F), mL = mx(L);
  return Object.fromEntries(ids.map(id => [id, 500 * Math.pow((A[id] || 0) / mA, 1.5) + 300 * Math.pow((F[id] || 0) / mF, 1.5) + 200 * Math.pow((L[id] || 0) / mL, 1.5)]));
};
// Pontos por jogador (estilo ESL): cada colocação dá pontos aos 5 do elenco; a equipe soma os 5 atuais.
M["Pontos por jogador (ESL)"] = i => {
  const now = weeks[i].aw, P = {};
  for (let k = Math.max(0, i - 51); k <= i; k++) for (const x of logByWeek[weeks[k].aw] || []) {
    if (!TIER[x.tier]) continue;
    const v = TIER[x.tier] * fsOf(x.field) * PF(x.pl) * Math.pow(0.5, (now - x.aw) / 17);
    for (const p of x.ro) P[p] = (P[p] || 0) + v;
  }
  return Object.fromEntries(Object.entries(weeks[i].teams).map(([id, ro]) => [id, ro.reduce((s, p) => s + (P[p] || 0), 0)]));
};
// Base ingênua: aproveitamento de séries nas últimas 8 semanas.
M["Aproveitamento 8 semanas (base)"] = i => {
  const W = {}, N = {};
  for (let k = Math.max(0, i - 7); k <= i; k++) for (const s of byWeek[weeks[k].aw] || []) { const wa = s.w[0] > s.w[1]; for (const [id, won] of [[s.a, wa], [s.b, !wa]]) { N[id] = (N[id] || 0) + 1; W[id] = (W[id] || 0) + (won ? 1 : 0); } }
  return Object.fromEntries(Object.keys(weeks[i].teams).map(id => [id, N[id] ? (W[id] + 1) / (N[id] + 2) : 0]));
};

// Combinações: média das posições (ELO + pontos por jogador) e CSTV com pontos por jogador no lugar do núcleo de 3.
const rankMap = sc => { const o = Object.keys(sc).sort((a, b) => (sc[b] || 0) - (sc[a] || 0)), r = {}; o.forEach((id, k) => r[id] = k); return r; };
M["Híbrido: ELO + pontos por jogador"] = i => {
  const a = rankMap(M["ELO (atual, convites)"](i)), b = rankMap(M["Pontos por jogador (ESL)"](i));
  return Object.fromEntries(Object.keys(weeks[i].teams).map(id => [id, -((a[id] ?? 999) + (b[id] ?? 999))]));
};
M["CSTV com pontos por jogador"] = i => {
  const now = weeks[i].aw, T = weeks[i].teams, P = {}, Lp = {};
  for (let k = Math.max(0, i - 51); k <= i; k++) for (const x of logByWeek[weeks[k].aw] || []) {
    if (!TIER[x.tier]) continue;
    const v = TIER[x.tier] * fsOf(x.field) * PF(x.pl), age = now - x.aw;
    for (const p of x.ro) { P[p] = (P[p] || 0) + v * Math.pow(0.5, age / 17); if (age < 39) (Lp[p] = Lp[p] || []).push({ v, aw: x.aw }); }
  }
  const A = {}, L = {};
  for (const [id, ro] of Object.entries(T)) { A[id] = ro.reduce((s, p) => s + (P[p] || 0), 0) / 5; L[id] = ro.reduce((s, p) => s + (Lp[p] || []).sort((x, y) => y.aw - x.aw).slice(0, 10).reduce((q, x) => q + x.v, 0), 0) / 5; }
  const { F, ids } = meritParts(i, { keep: [1, 1, 1, 1, 1, 1], half: 17 });
  const mx = o => Math.max(1e-9, ...ids.map(id => o[id] || 0)), mA = mx(A), mF = mx(F), mL = mx(L);
  return Object.fromEntries(ids.map(id => [id, 500 * Math.pow((A[id] || 0) / mA, 1.5) + 300 * Math.pow((F[id] || 0) / mF, 1.5) + 200 * Math.pow((L[id] || 0) / mL, 1.5)]));
};

// ---------- métricas ----------
function spearman(xs, ys) {
  const rk = a => { const o = a.map((v, i) => [v, i]).sort((p, q) => q[0] - p[0]), r = new Array(a.length); o.forEach(([, i], k) => r[i] = k); return r; };
  const a = rk(xs), b = rk(ys), n = xs.length; let d = 0; for (let i = 0; i < n; i++) d += (a[i] - b[i]) ** 2;
  return 1 - 6 * d / (n * (n * n - 1));
}
const idxOf = {}; weeks.forEach((w, i) => idxOf[w.aw] = i);
const results = [];
for (const [name, f] of Object.entries(M)) {
  const cache = {}; const at = i => cache[i] = cache[i] || f(i);
  let rho = 0, top1 = 0, top5 = 0, top10 = 0, nT = 0;
  for (const t of rec.truth) {
    const i = idxOf[t.aw], sc = at(i), ids = t.ids.filter(id => sc[id] != null);
    rho += spearman(ids.map(id => sc[id] || 0), ids.map(id => t.p[id]));
    const mine = Object.keys(sc).sort((a, b) => (sc[b] || 0) - (sc[a] || 0)), real = t.ids.slice().sort((a, b) => t.p[b] - t.p[a]);
    if (mine[0] === real[0]) top1++;
    if (real.slice(0, 3).includes(mine[0])) top5++;
    top10 += mine.slice(0, 10).filter(id => real.slice(0, 10).includes(id)).length; nT++;
  }
  // previsão: nota da semana i decide os jogos da semana i+1 (todas as séries e só entre times do top 30 real do momento)
  let ok = 0, n = 0, okTop = 0, nTop = 0;
  for (let i = 26; i < weeks.length - 1; i++) {
    const sc = at(i), nxt = byWeek[weeks[i + 1].aw] || [];
    const top30 = new Set(Object.keys(weeks[i].elo).sort((a, b) => weeks[i].elo[b] - weeks[i].elo[a]).slice(0, 30));
    for (const s of nxt) {
      const x = sc[s.a], y = sc[s.b]; if (x == null || y == null || x === y) continue;
      const hit = (x > y) === (s.w[0] > s.w[1]); n++; if (hit) ok++;
      if (top30.has(s.a) && top30.has(s.b)) { nTop++; if (hit) okTop++; }
    }
  }
  results.push({ name, rho: rho / nT, top1: top1 / nT, top3: top5 / nT, top10: top10 / nT, acc: ok / n, accTop: okTop / nTop, n, nTop });
  console.error("ok", name);
}
results.sort((a, b) => b.rho - a.rho);
const pct = x => (x * 100).toFixed(1) + "%";
console.log("método".padEnd(44), "corr. gabarito", "1º certo", "1º no top3", "top10 em comum", "acerto sem. seg.", "acerto top30");
for (const r of results) console.log(r.name.padEnd(44), r.rho.toFixed(3).padStart(14), pct(r.top1).padStart(9), pct(r.top3).padStart(11), r.top10.toFixed(1).padStart(15), pct(r.acc).padStart(17), pct(r.accTop).padStart(13));
console.log(`\n${rec.truth.length} pontos de gabarito, ${results[0].n} séries previstas (${results[0].nTop} entre times do top 30).`);
fs.writeFileSync(path.join(dir, "results.json"), JSON.stringify(results, null, 1));
