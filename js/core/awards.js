// Prêmios: MVP e EVPs de cada campeonato e o Top 20 do ano (nos moldes da HLTV).
const CSAwards = (() => {
  const SEM = ((typeof CSRules !== "undefined") ? CSRules : require("./rules.js")).SEM_WEEKS;   // semanas do semestre
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // Peso de cada tier no ano: o Major vale mais que tudo; T3 e liga valem pouco.
  const RU = (typeof CSRules !== "undefined") ? CSRules : require("./rules.js");
  const byTier = k => Object.fromEntries(Object.entries(RU.TIERS).map(([t, x]) => [t, x[k]]));
  const TW = byTier("aw");   // pesos, EVPs e pontos de MVP por tier ficam na tabela de tiers (rules.js)
  // Quantos EVPs cada tier entrega (além do MVP).
  const EVP_N = byTier("evps");
  // Pontos de prêmio individual no Top 20.
  const MVP_PTS = byTier("mvp");
  const EVP_SHARE = 0.4;
  // Pontos de colocação: campeã, vice, semis, quartas.
  const PLACE_PTS = [10, 6, 3.5, 1.5, 0];
  const POS_NAME = ["Campeã", "Vice", "Semifinal", "Quartas", "Fase de grupos"];

  const bagOf = p => ({ maps: 0, s: E.blankStats() });
  // Rating que pesa os playoffs: 60% o evento todo, 40% o mata-mata (encolhido para o geral com poucos mapas).
  function eventRating(p) {
    const r = E.derive(p.s).rating;
    if (!p.ko || !p.ko.maps) return r;
    const k = E.derive(p.ko.s).rating, m = p.ko.maps;
    const ks = (k * m + r * 3) / (m + 3);
    return 0.6 * r + 0.4 * ks;
  }

  // Chamado por finish(): define MVP e EVPs e guarda o registro do evento para o Top 20.
  function eventAwards(st, db, e, res) {
    const [champ, vice, semis = [], quarters = []] = res;
    const posOf = {};
    champ.forEach(id => posOf[id] = 0); vice.forEach(id => posOf[id] = 1); semis.forEach(id => posOf[id] = 2); quarters.forEach(id => posOf[id] = 3);
    const teamMaps = {};
    for (const p of Object.values(e.pstats)) teamMaps[p.team] = Math.max(teamMaps[p.team] || 0, p.maps);
    const cands = Object.entries(e.pstats).map(([pid, p]) => ({ pid, nick: p.nick, team: p.team, maps: p.maps, rating: E.derive(p.s).rating, rr: eventRating(p), pos: posOf[p.team] ?? 4 }))
      .filter(c => c.maps >= Math.max(2, (teamMaps[c.team] || 0) * 0.5));
    // MVP: é sobre levar a equipe longe. Campeã e vice têm vantagem grande; quem não chegou aos playoffs não concorre.
    const MB = [0.2, 0.09, -0.02, -0.12];
    let mvp = null;
    for (const c of cands) {
      if (c.pos > 3) continue;
      const champMaps = teamMaps[champ[0]] || 1;
      if (c.maps < champMaps * 0.5) continue;
      const sc = c.rr + MB[c.pos];
      if (!mvp || sc > mvp.sc) mvp = { ...c, sc };
    }
    // EVPs: os jogadores mais decisivos depois do MVP. Colocação pesa menos que no MVP, e o rating precisa ser bom.
    const evps = [], n = EVP_N[e.tier] || 0, perTeam = {};
    if (mvp) perTeam[mvp.team] = 1;
    const EB = [0.06, 0.04, 0.02, 0];
    const pool = cands.filter(c => c.pos <= 3 && (!mvp || c.pid !== mvp.pid)).map(c => ({ ...c, sc: c.rr + EB[c.pos] })).sort((a, b) => b.sc - a.sc);
    for (const c of pool) {
      if (evps.length >= n) break;
      if ((perTeam[c.team] || 0) >= (c.pos === 0 ? 3 : 2)) continue;  // no máximo 3 da campeã (contando o MVP) e 2 das outras
      if (c.rr < 1.03) break;
      evps.push(c); perTeam[c.team] = (perTeam[c.team] || 0) + 1;
    }
    e.mvp = mvp ? { pid: mvp.pid, nick: mvp.nick, team: mvp.team, rating: mvp.rating, sc: mvp.sc } : null;
    e.evps = evps.map(c => ({ pid: c.pid, nick: c.nick, team: c.team, rating: c.rating }));
    // Honrarias do jogador (ficam na temporada inteira).
    const hon = (pid, k) => (st.honors[pid] = st.honors[pid] || []).push({ y: st.year, s: st.sem, k, ev: e.name, eid: e.id, tier: e.tier, team: e.pstats[pid] && e.pstats[pid].team });
    const acad = e.tier === "acad";   // copa das academias: MVP do torneio, sem honraria nem Top 20
    if (e.mvp && !acad) hon(e.mvp.pid, "mvp");
    for (const c of e.evps) hon(c.pid, "evp");
    // Registro compacto do evento para o Top 20: mapas, rating, colocação (só conta para quem jogou de verdade).
    const pl = {};
    for (const [pid, p] of Object.entries(e.pstats)) {
      const share = p.maps / Math.max(1, teamMaps[p.team] || 1);
      pl[pid] = [p.maps, +E.derive(p.s).rating.toFixed(3), p.team, share >= 0.5 ? (posOf[p.team] ?? 4) : 4];
    }
    if (!acad) st.yrEv.push({ y: st.year, s: st.sem, id: e.id, n: e.name, t: e.tier, mvp: e.mvp && e.mvp.pid, evp: e.evps.map(c => c.pid), pl });
    // Histórico de torneios de cada jogador, para a página dele (o yrEv zera no fim do ano). Os 16 últimos:
    // [ano, semestre, id, nome, tier, equipe, mapas, rating, colocação da equipe (0 campeã ... 4 fora do top 8), nome curto].
    for (const [pid, x] of Object.entries(pl)) {
      const l = st.pev[pid] = st.pev[pid] || [];
      l.push([st.year, st.sem, e.id, e.name, e.tier, x[2], x[0], x[1], posOf[x[2]] ?? 4, e.short || e.name]);
      if (l.length > 16) l.splice(0, l.length - 16);
    }
    return { mvp: e.mvp, evps: e.evps };
  }

  // Pontuação do ano de cada jogador. Critérios (pontos):
  //  rating   rating do ano ponderado pelo tier de cada evento, com desconto para quem jogou pouco no alto nível (até 60)
  //  grandes  rating contra equipes do top 20 do ranking, encolhido para o geral com poucos mapas (até 30)
  //  títulos  colocações da equipe ponderadas pelo tier (campeã 10, vice 6, semi 3,5, quartas 1,5 × peso × 0,5; até 32)
  //  prêmios  MVP (Major 12, T1 7, T2 3, liga 1,5, T3 0,8) e EVP (40% disso)
  //  constância  eventos de T2 para cima com rating 1,15+ (+1,2), 1,08+ (+0,6) ou abaixo de 0,95 (−1)
  //  Tudo vezes um fator de volume: quem jogou pouco no ano perde pontos.
  // Fração do ano já jogada (1 no fim do ano). O corte de mapas e o volume esperado crescem com ela, para que a tabela ao
  // vivo do começo do ano não fique só com quem jogou classificatório e torneio pequeno.
  const yearFrac = st => clamp((((st.sem || 1) - 1) * 26 + Math.min(SEM, st.week || 1)) / (2 * SEM), 0.04, 1);
  function yearScores(st, db, minMaps = 30, frac = yearFrac(st)) {
    const evs = (st.yrEv || []).filter(x => x.y === st.year);
    const acc = {};
    for (const ev of evs) {
      const w = TW[ev.t] || 0.1;
      for (const [pid, [maps, r, team, pos]] of Object.entries(ev.pl)) {
        const a = acc[pid] = acc[pid] || { wm: 0, wr: 0, m: 0, res: 0, awd: 0, cons: 0, mvp: [], evp: [], ev: 0, best: [] };
        a.wm += w * maps; a.m += maps; a.wr += w * maps * r; a.ev++;
        a.res += w * PLACE_PTS[pos];
        if (pos <= 1 && TW[ev.t] >= 0.5) a.best.push({ n: ev.n, t: ev.t, pos });
        if (w >= 0.5 && maps >= 5) a.cons += r >= 1.15 ? 1.2 : r >= 1.08 ? 0.6 : r < 0.95 ? -1 : 0;
      }
      if (ev.mvp && acc[ev.mvp]) { acc[ev.mvp].awd += MVP_PTS[ev.t] || 0; acc[ev.mvp].mvp.push({ n: ev.n, t: ev.t }); }
      for (const pid of ev.evp || []) if (acc[pid]) { acc[pid].awd += (MVP_PTS[ev.t] || 0) * EVP_SHARE; acc[pid].evp.push({ n: ev.n, t: ev.t }); }
    }
    const out = [];
    for (const [pid, p] of Object.entries(st.pstats || {})) {
      if (p.maps < Math.max(6, minMaps * frac)) continue;
      const a = acc[pid] || { wm: 0, wr: 0, m: 0, res: 0, awd: 0, cons: 0, mvp: [], evp: [], ev: 0, best: [] };
      if (a.wm < Math.max(2, 10 * frac)) continue;                                  // precisa de mapas em torneios que pesam
      const R = E.derive(p.s).rating;
      const WR = a.wm > 0 ? a.wr / a.wm : R;
      const lvl = clamp((a.wm / Math.max(1, a.m)) / 0.6, 0, 1);                 // peso médio dos mapas: tier 1 ≈ 1, tier 3 ≈ 0,25
      const ratingPts = clamp((WR - 0.9) * 150, 0, 60) * (0.2 + 0.8 * lvl);
      const big = p.big && p.big.maps ? p.big : null, MB = big ? big.maps : 0;
      const RB = big ? E.derive(big.s).rating : WR;
      const RBs = (RB * MB + WR * 12) / (MB + 12);
      const bigPts = clamp((RBs - 0.9) * 80, 0, 30) * clamp(MB / 25, 0.25, 1);
      const resPts = Math.min(32, a.res * 0.5);
      const vol = Math.pow(clamp(p.maps / (70 * frac), 0, 1), 0.6) * Math.pow(clamp(a.wm / (40 * frac), 0, 1), 0.4);
      const total = (ratingPts + bigPts + resPts + a.awd + a.cons) * vol;
      const pl = db.players[pid];
      out.push({ pid, nick: p.nick, team: p.team, country: pl && pl.country, maps: p.maps, rating: R, wr: WR, big: MB ? RB : null, bigMaps: MB,
        pts: { rating: ratingPts, big: bigPts, res: resPts, awd: a.awd, cons: a.cons, vol }, total, mvp: a.mvp, evp: a.evp, best: a.best, ev: a.ev });
    }
    return out.sort((x, y) => y.total - x.total);
  }

  // Estreante pelo critério da HLTV, com a carreira até o fim do ano anterior: menos de 60 mapas contra o top 20, menos
  // de 30 deles em LAN, menos de 10 mapas em playoffs de grande evento e nenhum em playoff de Major. A idade não conta.
  // Jogadores reais só têm carreira registrada a partir do início do simulador, então quem já tinha 21 anos ou mais
  // naquele ano, ou começou num time do top 20, é tratado como veterano. Saves antigos sem os números novos usam os mapas de tier 1 no lugar.
  const RK = { vt: 60, vtl: 30, bp: 10, mp: 1 };
  // Franquia: estreante é quem tem menos de 21 anos no ano e está no primeiro ano com 20 mapas ou mais na liga da
  // franquia (c.fy, gravado no fim do ano). Saves sem esse registro usam 20 mapas de tier 1 na carreira no lugar.
  const RK_FR = { age: 21, lgm: 20 };
  function isRookie(st, db, pid) {
    const p = db.players[pid]; if (!p) return false;
    if (st.fr) {
      if (p.born && st.year - p.born >= RK_FR.age) return false;
      if (p.src !== "g") { const v0 = st.vet0 || (st.topSet || []).flatMap(id => (db.teams[id] || {}).players || []); if (v0.includes(pid)) return false; }
      const c = (st.career || {})[pid] || {};
      if (!c.lgy) return (c.t1m || 0) < RK_FR.lgm;
      return c.fy == null || c.fy >= st.year;
    }
    if (p.src !== "g") {
      if (p.born && st.firstYear - p.born >= 21) return false;
      const v0 = st.vet0 || (st.topSet || []).flatMap(id => (db.teams[id] || {}).players || []);
      if (v0.includes(pid)) return false;
    }
    const c = (st.career || {})[pid] || {};
    const vt = c.vt != null ? c.vt : (c.t1m || 0);
    return vt < RK.vt && (c.vtl || 0) < RK.vtl && (c.bp || 0) < RK.bp && (c.mp || 0) < RK.mp;
  }
  // Tabela da revelação: os estreantes na mesma pontuação do Top 20, com a posição no Top 20 quando entraram nele.
  function rookies(st, db) {
    const all = yearScores(st, db), pos = {}; all.slice(0, 20).forEach((x, i) => { pos[x.pid] = i + 1; });
    return all.filter(x => isRookie(st, db, x.pid)).map(x => {
      const p = db.players[x.pid];
      return { pid: x.pid, nick: x.nick, team: x.team, country: x.country, age: p && p.born ? st.year - p.born : null, rank: pos[x.pid] || null,
        rating: +x.rating.toFixed(2), maps: x.maps, total: +x.total.toFixed(1), mvp: x.mvp.length, evp: x.evp.length };
    });
  }

  // Time do ano: melhor IGL, AWPer, Entry, Lurker e Rifler. O IGL é julgado mais pelos resultados da equipe do que pelo
  // rating; o Rifler é o melhor que sobrou (rifler ou suporte de ofício, ou um entry/lurker que foi muito bem mas não
  // venceu a própria categoria). Ninguém ganha duas vagas.
  const TOY = [["igl", "IGL"], ["awp", "AWPer"], ["entry", "Entry"], ["lurker", "Lurker"], ["rifler", "Rifler"]];
  const iglScore = x => 0.4 * x.pts.rating + 0.4 * x.pts.big + 1.6 * x.pts.res + 0.5 * x.pts.awd + x.pts.cons;
  function teamOfYear(st, db) {
    const all = yearScores(st, db, 40), used = new Set(), out = {};
    const P = x => db.players[x.pid] || {};
    const pick = (key, pool, sc = x => x.total) => {
      const b = pool.filter(x => !used.has(x.pid)).sort((a, c) => sc(c) - sc(a))[0];
      if (!b) return;
      used.add(b.pid);
      out[key] = { pid: b.pid, nick: b.nick, team: b.team, role: P(b).role, igl: !!P(b).igl, rating: +b.rating.toFixed(2), maps: b.maps, score: +sc(b).toFixed(1) };
    };
    pick("igl", all.filter(x => P(x).igl), iglScore);
    pick("awp", all.filter(x => P(x).role === "AWPer"));
    pick("entry", all.filter(x => P(x).role === "Entry"));
    pick("lurker", all.filter(x => P(x).role === "Lurker"));
    pick("rifler", all.filter(x => P(x).role !== "AWPer"));
    return out;
  }

  // Fecha o ano: guarda o Top 20, dá a honraria a cada um e solta a notícia.
  function closeYear(st, db, news) {
    const list = yearScores(st, db).slice(0, 20).map((x, i) => ({ ...x, rank: i + 1, total: +x.total.toFixed(1), rating: +x.rating.toFixed(2) }));
    st.top20 = st.top20 || {};
    st.top20[st.year] = list;
    for (const x of list) (st.honors[x.pid] = st.honors[x.pid] || []).push({ y: st.year, s: 2, k: "top", r: x.rank, team: x.team });
    if (news && list.length) {
      news(st, 26, `Top 20 de ${st.year}: ${list[0].nick} é o melhor jogador do ano, à frente de ${list[1] ? list[1].nick : "—"} e ${list[2] ? list[2].nick : "—"}.`, "rank");
      news(st, 26, `Top 20 de ${st.year}, do 4º ao 20º: ${list.slice(3).map(x => `${x.rank}. ${x.nick}`).join(", ")}.`, "rank");
    }
    // Revelação do ano: o estreante (isRookie, critério da HLTV) mais bem colocado na pontuação do Top 20.
    const rk = rookies(st, db);
    if (rk.length) {
      const rev = rk[0];
      st.roty[st.year] = { pid: rev.pid, nick: rev.nick, team: rev.team, rating: rev.rating, maps: rev.maps, age: rev.age, rank: rev.rank, list: rk.slice(0, 10) };
      (st.honors[rev.pid] = st.honors[rev.pid] || []).push({ y: st.year, s: 2, k: "rev", team: rev.team });
      if (news) news(st, 26, `Revelação de ${st.year}: ${rev.nick}, de ${rev.age} anos, com rating ${rev.rating.toFixed(2).replace(".", ",")} em ${rev.maps} mapas${rev.rank ? ` (${rev.rank}º do top 20)` : ""}.`, "rank");
    }
    const toy = teamOfYear(st, db);
    st.toy[st.year] = toy;
    for (const [k, lb] of TOY) if (toy[k]) (st.honors[toy[k].pid] = st.honors[toy[k].pid] || []).push({ y: st.year, s: 2, k: "toy", slot: lb, team: toy[k].team });
    if (news && Object.keys(toy).length) news(st, 26, `Time do ano de ${st.year}: ${TOY.filter(([k]) => toy[k]).map(([k, lb]) => `${toy[k].nick} (${lb})`).join(", ")}.`, "rank");
    st.yrEv = (st.yrEv || []).filter(x => x.y > st.year);
    return list;
  }

  return { RK_FR, TOY, teamOfYear, TW, EVP_N, MVP_PTS, EVP_SHARE, PLACE_PTS, POS_NAME, eventAwards, yearScores, yearFrac, isRookie, rookies, closeYear, eventRating, bagOf };
})();
if (typeof module !== "undefined") module.exports = CSAwards;
