// VRS (Valve Regional Standings): o ranking que decide convites, vagas e seeds, no modelo aberto da Valve
// (github.com/ValveSoftware/counter-strike_regional_standings, pasta model/).
//
// Cada elenco recebe um valor inicial (seed) a partir de quatro fatores, todos de 0 a 1, e depois esse valor é ajustado
// confronto a confronto (Glicko com RD fixo, que vira um ELO):
//   - Bounty Offered: prêmios ganhos pelo próprio elenco (os 10 maiores, pesados pela idade), em relação ao 5º maior do
//     circuito, passados pela curva 1 / (1 + |log10 x|).
//   - Bounty Collected: o bounty dos adversários vencidos (10 melhores vitórias), pesado pela idade e pelo tamanho do
//     evento, também pela curva.
//   - Opponent Network: a rede dos adversários vencidos (quantos adversários diferentes eles venceram), 10 melhores.
//   - LAN Wins: as 10 melhores vitórias presenciais, pesadas pela idade, em relação ao 5º maior.
// O seed é a média dos quatro, levada de [menor, maior] do circuito para [400, 2000]. A janela é de 6 meses; o peso de
// idade cai linearmente de 1 (último mês) a 0 (6 meses atrás). O elenco é o mesmo enquanto mantém 3 jogadores.
const CSVrs = (() => {
  const P = {
    window: 26, grace: 4,            // semanas: janela de 6 meses e o último mês com peso cheio
    bucket: 10, outlier: 5,          // 10 melhores resultados por fator; referência = 5º maior do circuito
    seedMin: 400, seedMax: 2000,
    rd: 75,                          // Glicko com RD fixo (ELO)
    poolCap: 1000000,                // prêmio do evento limitado a 1 milhão no peso do evento
    overlap: 3,                      // jogadores em comum para ser o mesmo elenco
    minMatches: 5,                   // mínimo de séries para entrar na lista oficial
  };
  const Q = Math.log(10) / 400;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // Janela do ranking: regra da temporada (13, 26 ou 52 semanas) ou a padrão.
  const win = st => st && st.rules && st.rules.world && st.rules.world.rankWindow ? st.rules.world.rankWindow : P.window;
  const now = st => (st.year * 2 + st.sem - 1) * 26 + Math.min(26, st.week);
  const curve = x => x > 0 ? 1 / (1 + Math.abs(Math.log10(x))) : 0;
  const nth = (arr, n) => { const s = arr.filter(x => x > 0).sort((a, b) => b - a); return s.length ? s[Math.min(n, s.length) - 1] : 0; };
  const top = (arr, n) => arr.sort((a, b) => b - a).slice(0, n).reduce((s, x) => s + x, 0);
  const same = (x, y) => { let k = 0; for (const id of x) if (y.includes(id)) k++; return k >= P.overlap; };

  function ensure(st) {
    st.vrs = st.vrs || { v: 2, t0: now(st), gen: {}, base: {}, prior: {}, m: [], pz: [], pts: {}, hist: {}, det: {} };
    return st.vrs;
  }

  // Elenco (entidade do VRS) de uma equipe: vira outro quando a escalação não tem 3 jogadores da escalação anterior.
  // A referência anda junto com o elenco: trocar um jogador por janela mantém o histórico, como na Valve, onde conta
  // o que pelo menos 3 dos jogadores atuais jogaram. Só uma troca de 3 ou mais de uma vez recomeça do zero.
  function key(st, tid, lineup) {
    const V = ensure(st), L = (lineup || []).slice(0, 5);
    if (!V.base[tid]) { V.base[tid] = L; V.gen[tid] = V.gen[tid] || 0; }
    else if (L.length >= 3) {
      if (!same(L, V.base[tid])) V.gen[tid] = (V.gen[tid] || 0) + 1;
      V.base[tid] = L;
    }
    return tid + "." + (V.gen[tid] || 0);
  }
  // Saves da versão 1 (referência fixa): elencos que só foram mudando aos poucos viraram "elencos novos" e perderam o
  // histórico. Como não dá para saber quais trocas foram de uma vez, o histórico da janela volta para o elenco atual.
  function repair(st, db) {
    const V = ensure(st); if ((V.v || 1) >= 2) return false;
    const re = k => k.replace(/\.\d+$/, ".0");
    for (const x of V.m) { x[1] = re(x[1]); x[2] = re(x[2]); }
    for (const x of V.pz) x[1] = re(x[1]);
    for (const id of Object.keys(V.gen)) { V.gen[id] = 0; const t = db.teams[id]; if (t) V.base[id] = t.players.slice(0, 5); }
    V.v = 2;
    compute(st, db);
    return true;
  }

  // Tamanho do evento para o peso: classificatório e RMR valem o prêmio do evento a que dão vaga (como a Valve, que
  // liga o prêmio de eventos conectados).
  function poolOf(st, e) {
    if (e.prize) return e.prize;
    if (e.tier === "qual" && e.parent) { const p = st.events.find(x => x.id === e.parent); if (p) return p.prize || 0; }
    if (e.tier === "rmr") { const mj = st.events.find(x => x.tier === "major"); if (mj) return mj.prize || 0; }
    return 0;
  }

  // Série jogada: [semana, elenco A, elenco B, vencedor (1 ou 2), prêmio do evento, presencial].
  function logMatch(st, e, a, b, la, lb, winner, lan) {
    if (winner !== 0 && winner !== 1) return;      // empate de MD2 não entra
    const V = ensure(st);
    V.m.push([now(st), key(st, a, la), key(st, b, lb), winner + 1, poolOf(st, e), lan ? 1 : 0]);
  }
  // Prêmio recebido: [semana, elenco, valor]. Vai para o elenco que a equipe tem agora.
  function logPrize(st, db, tid, amt) {
    if (!(amt > 0)) return;
    const t = db.teams[tid]; if (!t) return;
    const V = ensure(st);
    V.pz.push([now(st), key(st, tid, t.players), amt]);
  }

  function compute(st, db) {
    const V = ensure(st), T = now(st);
    const start = T - win(st), full = T - P.grace;
    V.m = V.m.filter(x => x[0] > start); V.pz = V.pz.filter(x => x[0] > start);
    const age = w => clamp((w - start) / Math.max(1, full - start), 0, 1);
    // O elenco atual de cada equipe (se trocou 3 titulares desde o último jogo, já é outro elenco).
    const cur = {};
    for (const id of st.teams) { const t = db.teams[id]; if (t && !t.disbanded && t.players.length) cur[id] = key(st, id, t.players); }
    // Fase 1: dados de cada elenco.
    const E = {}, ent = k => E[k] = E[k] || { k, n: 0, wins: [], last: {}, lan: [], prize: [] };
    for (const [w, ka, kb, win, pool, lan] of V.m) {
      const A = ent(ka), B = ent(kb); A.n++; B.n++;
      const [W, L] = win === 1 ? [A, B] : [B, A];
      W.wins.push({ w, opp: L.k, pool, lan });
      W.last[L.k] = Math.max(W.last[L.k] || 0, w);
    }
    for (const [w, k, amt] of V.pz) ent(k).prize.push(amt * age(w));
    for (const x of Object.values(E)) {
      x.net = Object.values(x.last).reduce((s, w) => s + age(w), 0);
      x.lanW = top(x.wins.map(m => m.lan * age(m.w)), P.bucket) / P.bucket;
      x.win$ = top(x.prize.slice(), P.bucket);
    }
    // Fase 2: em relação ao circuito (o 5º maior vira a referência; quem chega nele tem 1).
    const all = Object.values(E);
    const rW = nth(all.map(x => x.win$), P.outlier), rN = nth(all.map(x => x.net), P.outlier), rL = nth(all.map(x => x.lanW), P.outlier);
    for (const x of all) {
      x.bo = rW > 0 ? Math.min(x.win$ / rW, 1) : 0;
      x.on = rN > 0 ? Math.min(x.net / rN, 1) : 0;
      x.lp = rL > 0 ? Math.min(x.lanW / rL, 1) : 0;
    }
    // Fase 3: bounty e rede dos adversários vencidos, pesados pela idade e pelo tamanho do evento.
    for (const x of all) {
      const bc = [], nw = [];
      for (const m of x.wins) {
        const ctx = age(m.w) * curve(Math.min(Math.max(1, m.pool), P.poolCap) / P.poolCap), o = E[m.opp];
        bc.push(o.bo * ctx); nw.push(o.on * ctx);
      }
      x.mod = { bc: curve(top(bc, P.bucket) / P.bucket), bo: curve(x.bo), on: top(nw, P.bucket) / P.bucket, lan: x.lp };
      x.avg = (x.mod.bc + x.mod.bo + x.mod.on + x.mod.lan) / 4;
    }
    // Elencos atuais que ainda não jogaram também entram, com média 0.
    for (const k of Object.values(cur)) if (!E[k]) { const x = ent(k); x.mod = { bc: 0, bo: 0, on: 0, lan: 0 }; x.avg = 0; x.net = 0; }
    const avgs = Object.values(E).map(x => x.avg), lo = Math.min(...avgs), hi = Math.max(...avgs);
    for (const x of Object.values(E)) {
      const f = hi > lo ? (x.avg - lo) / (hi - lo) : 0.5;
      x.seed = P.seedMin + f * (P.seedMax - P.seedMin); x.r = x.seed;
    }
    // Confronto a confronto, em ordem: Glicko com RD fixo; a informação de cada série é o peso de idade dela.
    const rd2 = P.rd * P.rd, g = 1 / Math.sqrt(1 + 3 * Q * Q * rd2 / (Math.PI * Math.PI));
    for (const [w, ka, kb, win] of V.m) {
      const info = age(w); if (!info) continue;
      const [W, L] = win === 1 ? [E[ka], E[kb]] : [E[kb], E[ka]];
      for (const [x, o, s] of [[W, L, 1], [L, W, 0]]) {
        const ev = 1 / (1 + Math.pow(10, g * (x.r - o.r) / -400));
        x.pend = Q * (1 / (1 / rd2 + Q * Q * g * g * ev * (1 - ev) * info * info)) * g * (s - ev) * info;
      }
      W.r += W.pend; L.r += L.pend;
    }
    // Começo da temporada: os pontos reais do VRS do banco (prior) pesam enquanto o simulador ainda não tem 6 meses de
    // jogos; o peso deles cai linearmente até zero em 26 semanas. Só vale para o elenco original.
    const f = clamp((T - V.t0) / win(st), 0, 1);
    const prevPts = V.pts; V.pts = {}; V.det = {};
    for (const [id, k] of Object.entries(cur)) {
      const x = E[k], pr = V.prior[id];
      const sim = x.r, usePrior = pr != null && k === id + ".0" && f < 1;
      V.pts[id] = Math.round(usePrior ? f * sim + (1 - f) * pr : sim);
      V.det[id] = { seed: Math.round(x.seed), h2h: Math.round(x.r - x.seed), n: x.n, ok: x.n >= P.minMatches && x.net > 0 ? 1 : 0,
        bo: +x.mod.bo.toFixed(3), bc: +x.mod.bc.toFixed(3), on: +x.mod.on.toFixed(3), lan: +x.mod.lan.toFixed(3), pr: usePrior ? Math.round(pr) : null, f: usePrior ? +f.toFixed(2) : 1 };
    }
    for (const id of Object.keys(prevPts)) if (V.pts[id] == null && db.teams[id] && !db.teams[id].disbanded) V.pts[id] = prevPts[id];
    return V.pts;
  }

  // Fim de semana: recalcula e guarda o histórico (um valor por semana, zerado a cada semestre).
  function week(st, db) {
    compute(st, db);
    const V = st.vrs;
    for (const [id, p] of Object.entries(V.pts)) (V.hist[id] = V.hist[id] || []).push(p);
  }
  function newSemester(st) { const V = ensure(st); for (const id of Object.keys(V.hist)) V.hist[id] = V.pts[id] != null ? [V.pts[id]] : []; }

  // Temporada nova: os pontos reais do VRS do banco são o ponto de partida. Save antigo sem VRS: o ELO, levado para a
  // escala do VRS, faz esse papel a partir de agora.
  function init(st, db, priorOf) {
    const V = ensure(st);
    V.t0 = now(st);
    for (const id of st.teams) { const t = db.teams[id]; if (!t) continue; const p = priorOf(t, id); if (p != null) V.prior[id] = p; key(st, id, t.players); }
    compute(st, db);
    for (const [id, p] of Object.entries(V.pts)) V.hist[id] = [p];
    return V;
  }

  const pts = (st, id) => (st.vrs && st.vrs.pts[id] != null) ? st.vrs.pts[id] : (st.elo ? st.elo[id] || 0 : 0);
  return { P, ensure, key, repair, logMatch, logPrize, compute, week, newSemester, init, pts, now };
})();
if (typeof module !== "undefined") module.exports = CSVrs;
