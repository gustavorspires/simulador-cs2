// Copa das Nações: depois do fim do 2º semestre, os 16 países mais fortes convocam os 5 melhores jogadores da
// bandeira (pelo OVR, estejam onde estiverem) e disputam grupos de 4 (MD3, os 2 primeiros passam), quartas e
// semifinais em MD3 e final em MD5. Fica fora do ranking, do ELO e das estatísticas dos clubes.
const CSNations = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const CH = (typeof CSChem !== "undefined") ? CSChem : require("./chem.js");
  const D = (typeof CS_DATA !== "undefined") ? CS_DATA : require("../data-node.js");
  const hash = (...a) => { const s = a.join("|"); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const cname = cc => ((D.countries || {})[cc] || [cc])[0];

  function squads(st, db) {
    const by = {};
    for (const p of Object.values(db.players)) { if (p.ret || !p.country) continue; (by[p.country] = by[p.country] || []).push(p); }
    const out = [];
    for (const [cc, l] of Object.entries(by)) {
      if (l.length < 5) continue;
      const five = l.sort((a, b) => E.ovr(b) - E.ovr(a) || a.id.localeCompare(b.id)).slice(0, 5);
      out.push({ cc, name: cname(cc), ids: five.map(p => p.id), nicks: five.map(p => p.nick), str: Math.round(five.reduce((s, p) => s + E.ovr(p), 0) / 5 * 10) / 10 });
    }
    return out.sort((a, b) => b.str - a.str || a.cc.localeCompare(b.cc)).slice(0, 16);
  }
  // Seleção como equipe para o motor: mapas pela média dos clubes, IGL o de maior liderança.
  function natTeam(db, sq, pool) {
    const maps = {};
    for (const m of pool) {
      const v = sq.ids.map(id => { const t = db.teams[db.players[id].team]; return t && t.maps && t.maps[m] != null ? t.maps[m] : 72; });
      maps[m] = Math.round(v.reduce((a, b) => a + b, 0) / v.length);
    }
    return { id: "nat-" + sq.cc, name: sq.name, tag: sq.cc, color: "#888", players: sq.ids, maps };
  }
  function playerView(db, sqs) {
    const pl = Object.assign({}, db.players);
    for (const sq of sqs) {
      const ps = sq.ids.map(id => db.players[id]);
      const club = ps.filter(p => p.igl), pool = club.length ? club : ps;
      const igl = pool.slice().sort((a, b) => b.attrs.leadership - a.attrs.leadership)[0].id;
      for (const p of ps) pl[p.id] = { ...p, igl: p.id === igl };
    }
    return pl;
  }
  // Entrosamento: parte dos jogadores divide clube.
  function chemMod(db, sq) {
    let same = 0, n = 0;
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { n++; if (db.players[sq.ids[i]].team && db.players[sq.ids[i]].team === db.players[sq.ids[j]].team) same++; }
    return Math.round((0.6 * same / n - 0.15) * 1000) / 1000;
  }

  function run(st, db, news) {
    st.nations = st.nations || {};
    if (st.nations[st.year]) return st.nations[st.year];
    const sqs = squads(st, db);
    if (sqs.length < 16) return null;
    const pool = st.pool || E.defaultPool(), pl = playerView(db, sqs), T = {}, M = {}, stats = {};
    for (const sq of sqs) { T[sq.cc] = natTeam(db, sq, pool); M[sq.cc] = chemMod(db, sq); }
    let k = 0;
    const series = (a, b, bo, stage) => {
      const seed = hash(st.seedBase, st.year, "nacoes", k++), rng = E.rngFrom(seed);
      const log = E.autoVeto([T[a], T[b]], bo, rng, pool), plan = E.seriesMaps(log, [T[a], T[b]], rng);
      const res = E.simulateSeries(T[a], T[b], pl, plan, { seed, mods: [M[a], M[b]], lite: true });
      for (const m of res.maps) for (const [pid, x] of Object.entries(m.stats || {})) {
        const s = stats[pid] = stats[pid] || { maps: 0, s: {} }; s.maps++;
        for (const side of ["CT", "T"]) for (const [kk, v] of Object.entries(x[side] || {})) s.s[kk] = (s.s[kk] || 0) + v;
      }
      return { a, b, stage, w: res.wins, maps: res.maps.map(m => ({ m: m.map, s: m.score })) };
    };
    // Potes por força; cada grupo pega um de cada pote (ordem do pote sorteada pela semente).
    const pots = [0, 1, 2, 3].map(i => sqs.slice(i * 4, i * 4 + 4).map(x => x.cc).sort((x, y) => hash(st.seedBase, st.year, "pote", x) - hash(st.seedBase, st.year, "pote", y)));
    const groups = [0, 1, 2, 3].map(g => ({ name: "ABCD"[g], teams: pots.map(p => p[g]) }));
    const PAIRS = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]];
    for (const g of groups) {
      g.series = PAIRS.map(([i, j]) => series(g.teams[i], g.teams[j], 3, "Grupo " + g.name));
      const row = {}; for (const cc of g.teams) row[cc] = { cc, w: 0, l: 0, md: 0, rd: 0 };
      for (const c of g.series) {
        const wa = c.w[0] > c.w[1];
        row[c.a][wa ? "w" : "l"]++; row[c.b][wa ? "l" : "w"]++;
        row[c.a].md += c.w[0] - c.w[1]; row[c.b].md += c.w[1] - c.w[0];
        for (const m of c.maps) { row[c.a].rd += m.s[0] - m.s[1]; row[c.b].rd += m.s[1] - m.s[0]; }
      }
      const h2h = (x, y) => { const c = g.series.find(c => (c.a === x && c.b === y) || (c.a === y && c.b === x)); return c ? ((c.w[0] > c.w[1]) === (c.a === x) ? -1 : 1) : 0; };
      g.rows = Object.values(row).sort((x, y) => y.w - x.w || y.md - x.md || y.rd - x.rd || h2h(x.cc, y.cc));
    }
    const win = c => c.w[0] > c.w[1] ? c.a : c.b;
    const G = n => groups.find(g => g.name === n).rows;
    const qf = [[G("A")[0].cc, G("B")[1].cc], [G("C")[0].cc, G("D")[1].cc], [G("B")[0].cc, G("A")[1].cc], [G("D")[0].cc, G("C")[1].cc]].map(([a, b]) => series(a, b, 3, "Quartas de final"));
    const sf = [series(win(qf[0]), win(qf[1]), 3, "Semifinal"), series(win(qf[2]), win(qf[3]), 3, "Semifinal")];
    const f = series(win(sf[0]), win(sf[1]), 5, "Final");
    const champ = win(f), vice = champ === f.a ? f.b : f.a;
    const cc = {}; for (const sq of sqs) for (const id of sq.ids) cc[id] = sq.cc;
    const rated = Object.entries(stats).filter(([, x]) => x.maps >= 5).map(([pid, x]) => ({ pid, nick: db.players[pid].nick, cc: cc[pid], maps: x.maps, rating: Math.round(E.derive(x.s).rating * 100) / 100 }))
      .sort((a, b) => (b.cc === champ) - (a.cc === champ) || b.rating - a.rating);
    const best = rated.slice().sort((a, b) => b.rating - a.rating);
    const mvp = rated[0];
    const cup = { y: st.year, teams: sqs, groups, ko: { qf, sf, f }, champ, vice, mvp, top: best.slice(0, 10) };
    st.nations[st.year] = cup;
    if (news) news(st, 26, `${cname(champ)} é campeã da Copa das Nações ${st.year}, vencendo ${cname(vice)} por ${Math.max(...f.w)}–${Math.min(...f.w)} na final.${mvp ? ` MVP: ${mvp.nick} (rating ${mvp.rating.toFixed(2)}).` : ""}`, "title");
    return cup;
  }
  return { run, squads, cname };
})();
if (typeof module !== "undefined") module.exports = CSNations;
