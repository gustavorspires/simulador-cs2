// Ranking CSTV (o HLTV deste universo), só para exibição (convites e chaves continuam pelo ELO).
// Três partes recalculadas toda semana, normalizadas e somadas: conquistas do último ano com queda forte (50%),
// forma das últimas 8 semanas pelo nível dos adversários (20%) e os 10 últimos eventos presenciais (30%).
// O 1º colocado fica com 1000 pontos. Resultados de um elenco valem menos quando o elenco muda.
const CSHltv = (() => {
  // Pesos e janelas (calibrados contra a distribuição de pontos do HLTV real; ver o commit).
  const P = {
    wAch: 0.5, wForm: 0.2, wLan: 0.3,
    achWeeks: 52, achTau: 16,                    // conquistas: um ano de janela com queda forte
    lanWeeks: 39, lanN: 10, lanTau: 40,
    formWeeks: 8, formMin: 6,
    tier: { major: 1.6, t1: 1.0, t2: 0.55, rmr: 0.35, t3: 0.3 },
    pf: [1, 0.5, 0.3, 0.15, 0.05, 0.02],          // 1º, 2º, 3º-4º, 5º-8º, 9º-16º, resto
    keep: [0.05, 0.1, 0.3, 0.6, 0.85, 1],        // fração dos pontos mantida por titulares que continuam (0 a 5)
    oppLo: 1200, oppSpan: 500,
    curve: 1.3,                                  // concentra os pontos no topo como no HLTV real (5º ~50%, 10º ~30%)
  };
  const TIER = P.tier;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const absW = (y, s, w) => (y * 2 + s - 1) * 26 + w;

  function place(e, id, i) {
    const lab = e.place && e.place[id];
    const n = lab && /^(\d+)/.exec(lab);
    return n ? +n[1] : i + 1;
  }
  const PF = pl => P.pf[pl === 1 ? 0 : pl === 2 ? 1 : pl <= 4 ? 2 : pl <= 8 ? 3 : pl <= 16 ? 4 : 5];

  // Força do campo: média do ELO dos 8 melhores participantes.
  function fieldOf(st, e) {
    const el = (e.order || e.teams || []).map(id => st.elo[id] || 1300).sort((a, b) => b - a).slice(0, 8);
    const avg = el.length ? el.reduce((a, b) => a + b, 0) / el.length : 1300;
    return Math.round(clamp((avg - 1300) / 400, 0.25, 1.4) * 100) / 100;
  }
  function eventWeek(e, fallback) { let w = 0; for (const c of e.series || []) if (c.wk > w) w = c.wk; return w || fallback; }

  function logEvent(st, db, e, aw) {
    if (!TIER[e.tier] || !e.order || !e.order.length) return;
    const fs = fieldOf(st, e), n = e.order.length;
    e.order.forEach((id, i) => {
      const t = db.teams[id]; if (!t) return;
      st.hl.log.push({ t: id, aw, tier: e.tier, pl: place(e, id, i), n, fs, ro: t.players.slice(0, 5) });
    });
  }
  function logSeries(st, c, aw) {
    if (!c.maps || !c.maps.length || c.w[0] === c.w[1]) return;
    let ra = 0, rb = 0; for (const m of c.maps) { ra += m.s[0]; rb += m.s[1]; }
    const el = c.el || [1400, 1400];
    st.hl.ser.push([c.a, c.b, c.w[0] > c.w[1] ? 1 : 0, Math.round(ra / Math.max(1, ra + rb) * 1000) / 1000, el[0], el[1], aw]);
  }
  function prune(st, now) {
    st.hl.log = st.hl.log.filter(x => now - x.aw < P.achWeeks);
    st.hl.ser = st.hl.ser.filter(x => now - x[6] < P.formWeeks);
  }

  const keepOf = (x, t) => { let k = 0; for (const id of x.ro) if (t.players.includes(id)) k++; return P.keep[k]; };
  const oppW = elo => clamp((elo - P.oppLo) / P.oppSpan, 0.1, 1.5);

  function compute(st, db) {
    const now = absW(st.year, st.sem, Math.min(26, st.week));
    const A = {}, L = {}, F = {}, lanList = {};
    for (const x of st.hl.log) {
      const t = db.teams[x.t]; if (!t) continue;
      const v = TIER[x.tier] * x.fs * PF(x.pl) * keepOf(x, t), age = now - x.aw;
      if (age >= P.achWeeks) continue;
      A[x.t] = (A[x.t] || 0) + v * Math.exp(-age / P.achTau);
      if (age < P.lanWeeks) (lanList[x.t] = lanList[x.t] || []).push({ v: v * Math.exp(-age / P.lanTau), aw: x.aw });
    }
    for (const [id, l] of Object.entries(lanList)) L[id] = l.sort((a, b) => b.aw - a.aw).slice(0, P.lanN).reduce((s, x) => s + x.v, 0);
    const fs = {};
    for (const [a, b, wa, rs, ea, eb, saw] of st.hl.ser) if (now - saw < P.formWeeks) for (const [id, won, share, opp] of [[a, wa, rs, eb], [b, 1 - wa, 1 - rs, ea]]) {
      const f = fs[id] = fs[id] || { q: 0, n: 0 };
      f.q += oppW(opp) * (won + 0.5 * (share - 0.5)); f.n++;
    }
    for (const [id, f] of Object.entries(fs)) F[id] = Math.max(0, f.q / f.n) * Math.min(1, f.n / P.formMin);
    const ids = st.teams.filter(id => { const t = db.teams[id]; return t && !t.disbanded && t.players.length >= 5; });
    const mx = o => Math.max(1e-9, ...ids.map(id => o[id] || 0));
    const mA = mx(A), mF = mx(F), mL = mx(L);
    const rows = ids.map(id => {
      const a = P.wAch * (A[id] || 0) / mA, f = P.wForm * (F[id] || 0) / mF, l = P.wLan * (L[id] || 0) / mL, sum = a + f + l;
      const k = sum > 0 ? Math.pow(sum, P.curve) / sum : 0;   // curva aplicada ao total e repartida nas três partes
      return { id, raw: Math.round(sum * k * 10000) / 10000, a: a * k, f: f * k, l: l * k };
    }).sort((x, y) => y.raw - x.raw || (st.elo[y.id] - st.elo[x.id]));   // sem pontos também aparece, com 0
    const top = rows.length && rows[0].raw > 0 ? rows[0].raw : 1;
    const prev = {}; (st.hl.rk || []).forEach((r, i) => prev[r.id] = i + 1);
    st.hl.rk = rows.map(r => ({ id: r.id, p: Math.round(r.raw / top * 1000), raw: r.raw,
      ach: Math.round(r.a / top * 1000), form: Math.round(r.f / top * 1000), lan: Math.round(r.l / top * 1000), prev: prev[r.id] || null }));
    return st.hl.rk;
  }

  // Fim de semana: guarda eventos encerrados e séries da semana, limpa o que saiu da janela e recalcula.
  function week(st, db, w) {
    st.hl = st.hl || { v: 1, log: [], ser: [], rk: [] };
    const aw = absW(st.year, st.sem, w);
    for (const e of st.events) {
      if (e.status === "done" && !e.hl) { e.hl = 1; logEvent(st, db, e, aw); }
      for (const c of e.series || []) if (c.wk === w) logSeries(st, c, aw);
    }
    prune(st, aw);
    return compute(st, db);
  }

  // Save sem ranking: usa os eventos do semestre e os títulos dos semestres anteriores (as outras colocações
  // antigas não foram guardadas).
  function backfill(st, db) {
    st.hl = { v: 1, log: [], ser: [], rk: [] };
    const cur = absW(st.year, st.sem, 0);
    for (const e of st.events) {
      if (e.status === "done") { e.hl = 1; logEvent(st, db, e, cur + eventWeek(e, Math.max(1, st.week - 1))); }
      for (const c of e.series || []) if (c.wk != null) logSeries(st, c, cur + c.wk);
    }
    for (const [id, list] of Object.entries(st.titles || {})) {
      const t = db.teams[id]; if (!t) continue;
      for (const x of list) {
        if (x.y === st.year && x.s === st.sem) continue;
        if (!TIER[x.tier]) continue;
        st.hl.log.push({ t: id, aw: absW(x.y, x.s, 13), tier: x.tier, pl: 1, n: 16, fs: 1, ro: t.players.slice(0, 5) });
      }
    }
    prune(st, absW(st.year, st.sem, Math.min(26, st.week)));
    return compute(st, db);
  }

  return { week, compute, backfill, PF, P };
})();
if (typeof module !== "undefined") module.exports = CSHltv;
