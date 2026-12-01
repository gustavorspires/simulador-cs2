// Histórias: notas curtas do plantão além dos resultados (sequências, atuações, mercado, bastidores, Major).
// Só escreve em st.news e no próprio estado (st.story); não mexe no sorteio da simulação.
const CSStories = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const hs = (...a) => { const s = a.join("|"); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rf = r => r.toFixed(2).replace(".", ",");
  const si = st => st.year * 2 + st.sem - 1;
  const list = a => a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1];
  function S(st) {
    const k = si(st);
    if (!st.story || st.story.si !== k) st.story = { si: k, streak: (st.story && st.story.streak) || {}, blk: {}, done: {}, best: null };
    return st.story;
  }
  const once = (st, key) => { const x = S(st); if (x.done[key]) return false; x.done[key] = 1; return true; };
  const tname = (db, id) => (db.teams[id] && db.teams[id].name) || id;
  const ovr = p => E.ovr(p);
  const MAPN = { dust2: "Dust2", mirage: "Mirage", inferno: "Inferno", nuke: "Nuke", ancient: "Ancient", anubis: "Anubis", train: "Train", overpass: "Overpass", vertigo: "Vertigo", cache: "Cache" };
  const mapName = m => MAPN[m] || m;

  // ---------- depois de cada série ----------
  function series(st, db, e, x, news) {
    const z = S(st), big = e.tier === "t1" || e.tier === "major" || e.tier === "rmr";
    // Sequências de séries (todas as competições)
    if (!x.draw) {
      for (const [id, won] of [[x.win, true], [x.lose, false]]) {
        const v = z.streak[id] || 0, n = won ? (v > 0 ? v + 1 : 1) : (v < 0 ? v - 1 : -1);
        z.streak[id] = n;
        const R = st.records = st.records || {};
        if (won && (!R.streak || n > R.streak.n)) R.streak = { n, team: id, name: tname(db, id), y: st.year, s: st.sem, w: st.week };
        if (won && [8, 12, 16, 20].includes(n)) news(st, st.week, `${tname(db, id)} chega a ${n} séries seguidas sem perder.`, "marca");
        if (!won && [6, 9, 12].includes(-n)) news(st, st.week, `Fase ruim: ${tname(db, id)} perde a ${-n}ª série seguida.`, "bastidores");
        if (!won && v >= 8) news(st, st.week, `${tname(db, x.win)} encerra a sequência de ${v} séries invicta da ${tname(db, id)}.`, "marca");
      }
    }
    // Atuações por mapa: rating alto e recorde da temporada (fora dos classificatórios; no máximo 2 por semana)
    if (e.tier !== "qual") x.res.maps.forEach(m => {
      for (const [pid, s] of Object.entries(m.stats)) {
        const t = E.blankStats(); E.addStats(t, s.CT); E.addStats(t, s.T);
        const d = E.derive(t); if (!d.rating || t.rp < 20) continue;
        const opp = s.team === x.a ? x.b : x.a;
        const rec = !z.best || d.rating > z.best.r;
        if (rec) z.best = { r: d.rating, pid, nick: s.nick };
        const R = st.records = st.records || {};
        const where = { pid, nick: s.nick, team: s.team, opp, map: m.map, ev: e.name, y: st.year, s: st.sem, w: st.week };
        if (!R.mapRating || d.rating > R.mapRating.r) R.mapRating = { r: Math.round(d.rating * 100) / 100, ...where };
        if (!R.mapKills || t.k > R.mapKills.k) R.mapKills = { k: t.k, d: t.d, ...where };
        const line = `${s.nick} (${tname(db, s.team)}) faz ${rf(d.rating)} de rating na ${mapName(m.map)} contra a ${tname(db, opp)}, com ${t.k} abates e ${t.d} mortes`;
        const wk = "rt|" + st.week; z.done[wk] = z.done[wk] || 0;
        if ((d.rating >= 2.2 || (big && d.rating >= 1.95)) && z.done[wk] < 2 && ++z.done[wk]) news(st, st.week, `${line}${rec && st.week > 3 ? ", a melhor atuação num mapa no semestre" : ""}. (${e.name})`, "marca");
      }
    });
    // Destaques do bloco: soma por jogador para a nota de "em alta"
    for (const m of x.res.maps) for (const [pid, s] of Object.entries(m.stats)) {
      const b = z.blk[pid] = z.blk[pid] || { team: s.team, nick: s.nick, maps: 0, s: E.blankStats(), major: 0 };
      b.team = s.team; b.maps++; E.addStats(b.s, s.CT); E.addStats(b.s, s.T);
      if (e.tier === "major") b.major++;
    }
    if (!x.draw) { const R = st.records = st.records || {}, gap = (x.win === x.a ? x.rb - x.ra : x.ra - x.rb); if (gap > 0 && (!R.upset || gap > R.upset.gap)) R.upset = { gap, win: x.win, lose: x.lose, wn: tname(db, x.win), ln: tname(db, x.lose), ev: e.name, y: st.year, s: st.sem }; }
    // Major: zebra menor já vira notícia, e cair cedo sendo favorito também
    if (e.tier === "major" && !x.draw) {
      const wE = x.win === x.a ? x.ra : x.rb, lE = x.win === x.a ? x.rb : x.ra;
      if (lE - wE > 60 && lE - wE <= 130) news(st, st.week, `Surpresa no Major: ${tname(db, x.win)} vence a ${tname(db, x.lose)} (${x.stage || "Major"}).`, "major");
      if (/Playoffs/.test(x.stage || "") && (st.topSet || []).slice(0, 3).includes(x.lose) && once(st, "fav|" + x.lose))
        news(st, st.week, `Uma das favoritas, a ${tname(db, x.lose)} cai nos playoffs do Major diante da ${tname(db, x.win)}.`, "major");
    }
  }

  // ---------- fim de cada semana ----------
  function afterWeek(st, db, w, news, MK) {
    const z = S(st), Sx = si(st);
    const active = Object.values(db.players).filter(p => !p.ret);
    // Em alta: fim de cada bloco de 3 semanas e fim do Major
    if (w % 3 === 0 && w <= 21 || w === 26) {
      const rows = Object.entries(z.blk).filter(([, b]) => b.maps >= (w === 26 ? 6 : 8)).map(([pid, b]) => ({ pid, ...b, r: E.derive(b.s).rating })).sort((a, b) => b.r - a.r);
      if (rows.length) {
        const top = rows.slice(0, 3);
        news(st, w, w === 26
          ? `Destaques do Major: ${list(top.map(x => `${x.nick} (${tname(db, x.team)}, ${rf(x.r)} em ${x.maps} mapas)`))}.`
          : `Em alta nas últimas semanas: ${list(top.map(x => `${x.nick} (${tname(db, x.team)}, ${rf(x.r)} em ${x.maps} mapas)`))}.`, w === 26 ? "major" : "marca");
        const worst = rows.filter(x => db.players[x.pid] && ovr(db.players[x.pid]) >= 85 && x.r < 0.92)[0];
        if (worst && once(st, "baixa|" + worst.pid)) news(st, w, `${worst.nick} vive fase abaixo do esperado: ${rf(worst.r)} de rating em ${worst.maps} mapas nas últimas semanas.`, "bastidores");
      }
      z.blk = {};
    }
    // Começo do Major: as favoritas
    if (w === 22) {
      const mj = st.events.find(e => e.tier === "major");
      if (mj && mj.teams && mj.teams.length) {
        const fav = [...mj.teams].sort((a, b) => st.elo[b] - st.elo[a]).slice(0, 3);
        news(st, w, `${mj.name} começa na semana que vem. Favoritas pelo ranking: ${list(fav.map(id => `${tname(db, id)} (${st.elo[id]})`))}.`, "major");
      }
    }
    // Mercado: contratos no fim (semana 18) e rumores antes da janela (semana 24)
    if (w === 18) {
      const ending = active.filter(p => p.team && p.ct && p.ct.end <= Sx && !p.ct.talk && ovr(p) >= 78).sort((a, b) => ovr(b) - ovr(a)).slice(0, 6);
      if (ending.length) news(st, w, `Contratos no fim do semestre, sem renovação acertada: ${list(ending.map(p => `${p.nick} (${tname(db, p.team)}, OVR ${ovr(p)})`))}.`, "mercado");
    }
    if (w === 9 || w === 19) {
      const unhappy = active.filter(p => p.team && p.bench && ovr(p) >= 78 && (p.benchSince == null || Sx - p.benchSince >= 0))
        .sort((a, b) => hs(st.seedBase, Sx, w, a.id) - hs(st.seedBase, Sx, w, b.id)).slice(0, 2);
      for (const p of unhappy) if (once(st, "banco|" + p.id)) news(st, w, `${p.nick} (OVR ${ovr(p)}) não está feliz no banco da ${tname(db, p.team)} e quer jogar.`, "mercado");
    }
    if (w === 24 && MK) {
      const ai = st.teams.filter(id => db.teams[id] && !(st.gm && st.gm.teams && st.gm.teams[id]) && MK.pressOf(st, id) >= 1)
        .sort((a, b) => hs(st.seedBase, Sx, "rum", a) - hs(st.seedBase, Sx, "rum", b)).slice(0, 3);
      for (const id of ai) {
        const t = db.teams[id], worst = Math.min(...t.players.map(x => ovr(db.players[x])));
        const reg = MK.bigOf(db.players[t.players[0]].country);
        const tgt = active.filter(p => p.team && p.team !== id && !p.bench && MK.bigOf(p.country) === reg && ovr(p) >= worst + 5 && ovr(p) <= worst + 12)
          .sort((a, b) => hs(st.seedBase, Sx, id, a.id) - hs(st.seedBase, Sx, id, b.id))[0];
        if (tgt) news(st, w, `Rumor: a ${t.name} estaria de olho em ${tgt.nick} (${tname(db, tgt.team)}) para a janela.`, "mercado");
      }
    }
    // Bastidores: pressão no meio e no fim do semestre
    if ((w === 12 || w === 21) && MK) {
      const hot = st.teams.filter(id => db.teams[id] && db.teams[id].players.length === 5 && MK.pressOf(st, id) >= 1.5).sort((a, b) => MK.pressOf(st, b) - MK.pressOf(st, a)).slice(0, 2);
      for (const id of hot) {
        if (!once(st, "press|" + w + "|" + id)) continue;
        const t = db.teams[id], igl = t.players.map(x => db.players[x]).find(p => p.igl);
        const r = igl && st.pstats[igl.id] && st.pstats[igl.id].maps >= 10 ? E.derive(st.pstats[igl.id].s).rating : null;
        news(st, w, igl && r != null && r < 0.95
          ? `Pressão na ${t.name}: a equipe rende abaixo do elenco que tem, e as calls de ${igl.nick} (${rf(r)} de rating) são questionadas.`
          : `Pressão na ${t.name}: o desempenho está abaixo do esperado e mudanças no elenco não são descartadas.`, "bastidores");
      }
    }
  }

  // ---------- virada: quem renovou o elenco ----------
  function afterTurnover(st, db, before, news) {
    const rows = [];
    for (const id of st.teams) {
      const t = db.teams[id], old = before[id]; if (!t || !old) continue;
      const n = t.players.filter(x => !old.includes(x)).length;
      if (n >= 2) rows.push({ id, n });
    }
    rows.sort((a, b) => b.n - a.n || st.elo[b.id] - st.elo[a.id]);
    for (const r of rows.slice(0, 3)) news(st, 1, `${tname(db, r.id)} faz bootcamp antes do semestre com ${r.n} titulares novos.`, "bastidores");
  }

  // ---------- Carreira, títulos e hall da fama ----------
  const car = (st, pid) => { st.career = st.career || {}; return st.career[pid] = st.career[pid] || { maps: 0, s: E.blankStats(), titles: 0, t1: 0, majors: 0, mvps: 0, majorMvps: 0, top20: [] }; };
  function champion(st, db, e, champ, mvp) {
    const fin = [...e.series].reverse().find(c => c.a === champ || c.b === champ);
    const ro = fin ? fin.ro[fin.a === champ ? 0 : 1] : (db.teams[champ] ? db.teams[champ].players : []);
    for (const pid of ro) { const c = car(st, pid); c.titles++; if (e.tier === "t1") c.t1++; if (e.tier === "major") c.majors++; }
    if (mvp && mvp.pid) { const c = car(st, mvp.pid); c.mvps++; if (e.tier === "major") c.majorMvps++; }
  }
  // Fim do ano: os números do ano entram na carreira (antes de zerar as estatísticas do ano).
  function archiveYear(st, db, top20) {
    for (const [pid, x] of Object.entries(st.pstats || {})) { const c = car(st, pid); c.maps += x.maps; E.addStats(c.s, x.s); }
    for (const x of top20 || []) car(st, x.pid).top20.push({ y: st.year, rank: x.rank });
  }
  // Aposentados com carreira de destaque entram no hall da fama (uma vez).
  function hofScore(st, db, p) {
    const c = (st.career || {})[p.id] || {};
    const peak = Math.max(E.ovr(p), ...((p.dev && p.dev.hist) || []).map(h => h.o));
    const t20 = (c.top20 || []).reduce((a, x) => a + (x.rank <= 10 ? 4 : 2), 0);
    // carreira de antes do simulador: veterano que chegou ao fim ainda em bom nível
    const age = p.ret ? p.ret.age : 0, legacy = age >= 30 && peak >= 82 ? (age - 28) * 1.5 : 0;
    return (c.majors || 0) * 8 + (c.majorMvps || 0) * 6 + (c.t1 || 0) * 3 + (c.mvps || 0) * 2 + t20 + Math.max(0, peak - 84) * 2 + legacy;
  }
  function hallOfFame(st, db, news) {
    st.hof = st.hof || [];
    for (const p of Object.values(db.players)) {
      if (!p.ret || p.hofChecked) continue;
      p.hofChecked = 1;
      const sc = hofScore(st, db, p);
      if (sc < 18) continue;
      const c = (st.career || {})[p.id] || {};
      st.hof.push({ pid: p.id, nick: p.nick, country: p.country, y: p.ret.y, s: p.ret.s, age: p.ret.age, score: sc, majors: c.majors || 0, t1: c.t1 || 0, titles: c.titles || 0, mvps: c.mvps || 0, majorMvps: c.majorMvps || 0, top20: (c.top20 || []).length });
      news(st, 26, `${p.nick} entra para o hall da fama${c.majors ? `: ${c.majors} Major${c.majors > 1 ? "s" : ""}` : ""}${c.titles ? `${c.majors ? "," : ":"} ${c.titles} títulos` : ""}${c.mvps ? ` e ${c.mvps} MVP${c.mvps > 1 ? "s" : ""}` : ""}.`, "jovens");
    }
  }

  return { series, afterWeek, afterTurnover, champion, archiveYear, hallOfFame, hofScore };
})();
if (typeof module !== "undefined") module.exports = CSStories;
