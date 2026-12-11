// Calculadora de OVR pelo HLTV: dos ratings 3.0 (vs top 20, 30, 50 e total, com o número de mapas) até o OVR e o
// nível base que gera os atributos no editor.
//
// 1. Rating equivalente "vs top 30": cada recorte entra com o peso dos mapas que ele acrescenta (os recortes da HLTV são
//    acumulados: o top 30 inclui o top 20). Os recortes mais fracos levam um desconto, porque contra times piores todo
//    mundo rende mais, e pesam menos.
// 2. Amostra pequena puxa para o nível do time (pelo ranking VRS): peso do jogador = mapas efetivos / (mapas + K).
// 3. Função: IGL e suporte fazem menos kill pelo papel; o OVR deles já cobra a liderança, então o rating é corrigido.
// 4. Rating → OVR por pontos de ancoragem, calibrados na base atual (mediana dos titulares ≈ 78 ≈ rating 1.00;
//    frozen 1.14 ≈ 88; donk 1.39 ≈ 95). A conversão achata no topo: ninguém passa de 97.
const CSOvrCalc = (() => {
  const E = typeof CSEngine !== "undefined" ? CSEngine : require("./engine.js");
  const P = {
    adj: { r20: 0.01, r30: 0, r50: -0.01, r: -0.04 },   // desconto para levar cada recorte ao nível "vs top 30"
    w: { r20: 1, r30: 1, r50: 0.8, r: 0.4 },             // quanto vale um mapa de cada recorte
    K: 25,                                               // mapas "do time" na mistura
    // Rating típico de um titular (vs top 30) pelo ranking VRS do time.
    prior: [[5, 1.05], [10, 1.03], [20, 1.01], [30, 0.99], [50, 0.96], [100, 0.93], [9999, 0.90]],
    role: { AWPer: -0.02, Entry: 0, Rifler: 0, Lurker: 0, Suporte: 0.03 }, igl: 0.07,
    anchors: [[0.70, 60], [0.80, 66], [0.90, 72], [0.95, 75], [1.00, 78], [1.05, 81], [1.10, 85], [1.15, 88], [1.20, 90], [1.30, 93], [1.40, 95], [1.55, 97]],
  };
  const KEYS = ["r20", "r30", "r50", "r"], MAPS = { r20: "m20", r30: "m30", r50: "m50", r: "m" };
  const num = v => (v == null || v === "" || isNaN(+v)) ? null : +v;
  function priorOf(rank) { if (!rank) return 0.97; for (const [lim, v] of P.prior) if (rank <= lim) return v; return 0.9; }
  function toOvr(r) {
    const a = P.anchors;
    if (r <= a[0][0]) return a[0][1] - (a[0][0] - r) * 60;
    for (let i = 1; i < a.length; i++) if (r <= a[i][0]) { const [x0, y0] = a[i - 1], [x1, y1] = a[i]; return y0 + (y1 - y0) * (r - x0) / (x1 - x0); }
    return a[a.length - 1][1];
  }
  // Entrada: r20/m20, r30/m30, r50/m50, r/m (rating e mapas; vazio = sem dado), role, igl, rank (VRS do time).
  function calc(x) {
    let prev = 0, sw = 0, sv = 0;
    const parts = [];
    for (const k of KEYS) {
      const r = num(x[k]), m = num(x[MAPS[k]]) || 0;
      if (r == null || r <= 0 || m <= 0) continue;
      const add = Math.max(0, m - prev); prev = Math.max(prev, m);   // só os mapas que este recorte acrescenta
      const w = add * P.w[k], v = r + P.adj[k];
      if (w > 0) { sw += w; sv += w * v; parts.push({ k, maps: add, w, v }); }
    }
    const prior = priorOf(num(x.rank));
    const own = sw ? sv / sw : prior, weight = sw / (sw + P.K);
    const base = weight * own + (1 - weight) * prior;
    const roleAdj = x.igl ? P.igl : (P.role[x.role] || 0);
    const adj = base + roleAdj;
    const ovr = Math.round(Math.max(40, Math.min(97, toOvr(adj))));
    return { own, prior, weight, base, roleAdj, adj, ovr, maps: sw, parts };
  }
  // Os 7 números da página do jogador na HLTV (0 a 100, comparado com todos) puxam atributos para cima ou para baixo do
  // nível: 0,12 ponto de atributo por ponto acima ou abaixo de 50.
  const SHAPE = {
    firepower: ["aim", "spray", "hs"], entrying: ["entry", "aggression"], trading: ["teamwork"], opening: ["reflexes", "entry"],
    closing: ["clutch", "composure"], sniping: ["awp"], utility: ["utility"],
  };
  function shaped(level, role, igl, seed, sc) {
    const a = E.genAttrs(level, role, igl, seed);
    if (!sc) return a;
    const off = {};
    for (const [k, ats] of Object.entries(SHAPE)) { const v = num(sc[k]); if (v == null) continue; for (const at of ats) off[at] = (off[at] || 0) + (v - 50) * 0.12; }
    for (const [at, d] of Object.entries(off)) a[at] = Math.max(20, Math.min(99, Math.round(a[at] + d)));
    return a;
  }
  // Nível base que, gerando os atributos (e aplicando o perfil, se houver), dá exatamente o OVR pedido.
  function levelFor(target, role, igl, seed, sc) {
    let best = null;
    for (let lv = 30; lv <= 99; lv++) {
      const attrs = shaped(lv, role, igl, seed, sc), o = E.ovr({ role, igl, attrs });
      if (!best || Math.abs(o - target) < Math.abs(best.ovr - target)) best = { level: lv, attrs, ovr: o };
      if (o === target) return best;
      if (o > target) break;
    }
    // Sem nível exato (arredondamento): ajusta o atributo mais pesado da função até bater.
    const attrs = { ...best.attrs };
    for (let i = 0; i < 12 && E.ovr({ role, igl, attrs }) !== target; i++) {
      const d = Math.sign(target - E.ovr({ role, igl, attrs }));
      for (const k of ["aim", "positioning", "gamesense", "consistency"]) attrs[k] = Math.max(20, Math.min(99, attrs[k] + d));
    }
    return { level: best.level, attrs, ovr: E.ovr({ role, igl, attrs }) };
  }
  return { P, calc, levelFor, toOvr, priorOf, SHAPE };
})();
if (typeof module !== "undefined") module.exports = CSOvrCalc;
