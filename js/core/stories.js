// Histórias: notas curtas do plantão além dos resultados (sequências, atuações, mercado, bastidores, Major).
// Só escreve em st.news e no próprio estado (st.story); não mexe no sorteio da simulação.
const CSStories = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const RU = (typeof CSRules !== "undefined") ? CSRules : require("./rules.js");
  const SEM = RU.SEM_WEEKS;
  const hs = (...a) => { const s = a.join("|"); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rf = r => r.toFixed(2).replace(".", ",");
  const si = st => st.year * 2 + st.sem - 1;
  const list = a => a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1];
  // Franquia: eventos em segundo plano (tier quiet, o VPC) não viram notícia. Equipes que só jogam esses eventos
  // ficam fora das notas que saem de resultados, VRS e estatísticas.
  const quiet = e => !!(RU.T(e).quiet || RU.T(e).acad);
  function quietTeams(st) {
    const q = new Set(), loud = new Set();
    // O playoff de acesso não tira o desafiante do VPC do segundo plano: a série aparece, mas os números do ano dele vêm do VPC.
    for (const e of st.events || []) if (e.kind !== "promo") for (const id of e.teams || []) (quiet(e) ? q : loud).add(id);
    for (const id of loud) q.delete(id);
    return q;
  }
  function S(st) {
    const k = si(st);
    if (!st.story || st.story.si !== k) st.story = { si: k, streak: (st.story && st.story.streak) || {}, blk: {}, done: {}, best: null };
    return st.story;
  }
  const once = (st, key) => { const x = S(st); if (x.done[key]) return false; x.done[key] = 1; return true; };
  const tname = (db, id) => (db.teams[id] && db.teams[id].name) || id;
  const ovr = p => E.ovr(p);
  const MAPN = { dust2: "Dust2", mirage: "Mirage", inferno: "Inferno", nuke: "Nuke", ancient: "Ancient", anubis: "Anubis", train: "Train", overpass: "Overpass", vertigo: "Vertigo", cache: "Cache", cobblestone: "Cobblestone", tuscan: "Tuscan", thera: "Thera", aztec: "Aztec", prodigy: "Prodigy", forge: "Forge", season: "Season", mills: "Mills", grail: "Grail" };
  const mapName = m => MAPN[m] || m;
  // Texto escolhido entre variações, sempre o mesmo para a mesma chave (o save reproduz igual).
  const pick = (st, key, arr) => arr[hs(st.seedBase, key) % arr.length];
  // Equipe que interessa ao plantão: top 30 do VRS ou gerida por alguém.
  function relevant(st, id) {
    if (st.gm && st.gm.teams && st.gm.teams[id]) return true;
    const P = (st.vrs && st.vrs.pts) || st.elo || {}, v = P[id];
    return v != null && Object.values(P).filter(x => x > v).length < 30;
  }
  // Rating de um jogador somando os mapas da série.
  function seriesRating(res, pid) {
    const t = E.blankStats(); let n = 0;
    for (const m of res.maps) { const s = m.stats[pid]; if (!s) continue; n++; E.addStats(t, s.CT); E.addStats(t, s.T); }
    return n && t.rp >= 20 ? { r: E.derive(t).rating, k: t.k, d: t.d, maps: n } : null;
  }
  const leftFrom = (p, id) => (p.hist || []).some(h => h.from === id && h.to !== id);

  // ---------- depois de cada série ----------
  function series(st, db, e, x, news) {
    if (quiet(e)) return;   // sem sequência, recorde ou destaque a partir do VPC
    const z = S(st), big = RU.T(e).spotlight;
    // Sequências de séries (todas as competições)
    if (!x.draw) {
      for (const [id, won] of [[x.win, true], [x.lose, false]]) {
        const v = z.streak[id] || 0, n = won ? (v > 0 ? v + 1 : 1) : (v < 0 ? v - 1 : -1);
        z.streak[id] = n;
        const R = st.records;
        if (won && (!R.streak || n > R.streak.n)) R.streak = { n, team: id, name: tname(db, id), y: st.year, s: st.sem, w: st.week };
        const me = tname(db, id), other = tname(db, won ? x.lose : x.win), k = `${id}|${n}|${si(st)}|${st.week}`;
        if (won && [8, 12, 16, 20].includes(n)) news(st, st.week, pick(st, "sq|" + k, [
          `${me} chega a ${n} séries seguidas sem perder.`,
          `${me} vence a ${other} e estende a sequência para ${n} séries sem derrota.`,
          `Mais uma: ${me} bate a ${other} e chega a ${n} séries seguidas sem perder.`]), "marca");
        // Fase ruim: só para quem está no top 30 ou é gerido, e menos vezes (5, 8 e 11 derrotas seguidas).
        if (!won && [5, 8, 11].includes(-n) && relevant(st, id)) news(st, st.week, pick(st, "ruim|" + k, [
          `Fase ruim: ${me} perde a ${-n}ª série seguida, agora para a ${other}.`,
          `${me} não vence há ${-n} séries, e a derrota para a ${other} aumenta a pressão.`,
          `A ${other} aprofunda a crise da ${me}: são ${-n} séries sem vitória.`]), "bastidores");
        if (!won && v >= 8) news(st, st.week, pick(st, "fim|" + k, [
          `${other} encerra a sequência de ${v} séries invicta da ${me}.`,
          `Acabou a invencibilidade: a ${other} derruba a ${me}, que vinha de ${v} séries sem perder.`,
          `A ${me} perde depois de ${v} séries seguidas sem derrota; quem quebrou a série foi a ${other}.`]), "marca");
      }
    }
    // Atuações por mapa: rating alto e recorde da temporada (fora dos classificatórios; no máximo 2 por semana)
    if (!RU.T(e).minor) x.res.maps.forEach(m => {
      for (const [pid, s] of Object.entries(m.stats)) {
        const t = E.blankStats(); E.addStats(t, s.CT); E.addStats(t, s.T);
        const d = E.derive(t); if (!d.rating || t.rp < 20) continue;
        const opp = s.team === x.a ? x.b : x.a;
        const rec = !z.best || d.rating > z.best.r;
        if (rec) z.best = { r: d.rating, pid, nick: s.nick };
        const R = st.records;
        const where = { pid, nick: s.nick, team: s.team, opp, map: m.map, ev: e.name, y: st.year, s: st.sem, w: st.week };
        if (!R.mapRating || d.rating > R.mapRating.r) R.mapRating = { r: Math.round(d.rating * 100) / 100, ...where };
        if (!R.mapKills || t.k > R.mapKills.k) R.mapKills = { k: t.k, d: t.d, ...where };
        const T = tname(db, s.team), O = tname(db, opp), M = mapName(m.map), rr = rf(d.rating), kd = `${t.k}-${t.d}`;
        const ex = db.players[pid] && leftFrom(db.players[pid], opp), fin = x.fin ? " na final" : "";
        const line = ex ? pick(st, `rl|${pid}|${st.week}|${m.map}`, [
          `${s.nick} brilha contra o ex-time: ${rr} de rating pela ${T} diante da ${O} na ${M}${fin} (${kd})`,
          `Reencontro com a ${O} e noite de ${s.nick}: ${rr} de rating na ${M}${fin} pela ${T} (${kd})`])
          : pick(st, `rl|${pid}|${st.week}|${m.map}`, [
          `${s.nick} (${T}) faz ${rr} de rating na ${M} contra a ${O}${fin}, com ${t.k} abates e ${t.d} mortes`,
          `${s.nick} domina a ${M}${fin}: ${rr} de rating pela ${T} contra a ${O} (${kd})`,
          `Noite de ${s.nick}: ${t.k} abates e ${rr} de rating na ${M}${fin}, pela ${T} contra a ${O}`]);
        const wk = "rt|" + st.week; z.done[wk] = z.done[wk] || 0;
        if ((d.rating >= 2.25 || (big && d.rating >= 2.0)) && z.done[wk] < 2 && ++z.done[wk]) news(st, st.week, `${line}${rec && st.week > 3 ? ", a melhor atuação num mapa no semestre" : ""}. (${e.name})`, "marca");
      }
    });
    // Destaques do bloco: soma por jogador para a nota de "em alta"
    for (const m of x.res.maps) for (const [pid, s] of Object.entries(m.stats)) {
      const b = z.blk[pid] = z.blk[pid] || { team: s.team, nick: s.nick, maps: 0, s: E.blankStats(), major: 0 };
      b.team = s.team; b.maps++; E.addStats(b.s, s.CT); E.addStats(b.s, s.T);
      if (RU.isMajor(e)) b.major++;
    }
    if (!RU.T(e).minor) context(st, db, e, x, news, big);
    if (!x.draw) { const R = st.records, gap = (x.win === x.a ? x.rb - x.ra : x.ra - x.rb); if (gap > 0 && (!R.upset || gap > R.upset.gap)) R.upset = { gap, win: x.win, lose: x.lose, wn: tname(db, x.win), ln: tname(db, x.lose), ev: e.name, y: st.year, s: st.sem }; }
    // Major: zebra menor já vira notícia, e cair cedo sendo favorito também
    if (RU.isMajor(e) && !x.draw) {
      const wE = x.win === x.a ? x.ra : x.rb, lE = x.win === x.a ? x.rb : x.ra;
      if (lE - wE > 60 && lE - wE <= 130) news(st, st.week, `Surpresa no Major: ${tname(db, x.win)} vence a ${tname(db, x.lose)} (${x.stage || "Major"}).`, "major");
      if (x.tp === "playoffs" && (st.topSet || []).slice(0, 3).includes(x.lose) && once(st, "fav|" + x.lose))
        news(st, st.week, `Uma das favoritas, a ${tname(db, x.lose)} cai nos playoffs do Major diante da ${tname(db, x.win)}.`, "major");
    }
  }

  // ---------- contexto da série: ex-time, revanche e retorno ----------
  function context(st, db, e, x, news, big) {
    const k = si(st), W = tname(db, x.win || ""), L = tname(db, x.lose || "");
    const mw = x.res.maps.filter(m => (m.score[0] > m.score[1]) === (x.win === x.a)).length, ml = x.res.maps.length - mw, sc = `${mw}-${ml}`;
    const played = side => Object.entries(x.res.maps[0] ? x.res.maps[0].stats : {}).filter(([, s]) => s.team === side).map(([pid]) => pid);
    // Ex-time: quem saiu da equipe derrotada e decidiu a série contra ela (rating 1,25 ou mais)
    if (!x.draw && (big || relevant(st, x.win) || relevant(st, x.lose))) {
      for (const pid of played(x.win)) {
        const p = db.players[pid]; if (!p || !leftFrom(p, x.lose)) continue;
        const r = seriesRating(x.res, pid); if (!r || r.r < 1.25) continue;
        if (!once(st, `ex|${pid}|${x.lose}|${k}`)) continue;
        news(st, st.week, pick(st, `ex|${pid}|${x.lose}|${k}`, [
          `${p.nick} decide contra o ex-time: ${rf(r.r)} de rating na vitória da ${W} sobre a ${L} por ${sc} (${e.short || e.name}).`,
          `A ${L} sentiu falta de ${p.nick}: o ex-jogador fez ${rf(r.r)} de rating e a ${W} venceu por ${sc} (${e.short || e.name}).`,
          `${p.nick} encara a antiga equipe e vence: ${W} ${sc} ${L}, com ${r.k} abates dele (${e.short || e.name}).`]), "marca");
        break;
      }
    }
    // Revanche: quem perdeu uma final para o mesmo adversário neste semestre e agora venceu
    if (!x.draw && big) {
      const prev = st.events.flatMap(ev => (ev.series || []).filter(c => c.w && c.fin && [c.a, c.b].includes(x.win) && [c.a, c.b].includes(x.lose)).map(c => ({ ev, c })))
        .filter(({ c }) => (c.w[0] > c.w[1] ? c.a : c.b) === x.lose && c.wk < st.week).pop();
      if (prev && once(st, `rev|${x.win}|${x.lose}|${prev.ev.id}`))
        news(st, st.week, pick(st, `rev|${x.win}|${x.lose}|${prev.ev.id}`, [
          `Revanche: a ${W} devolve a derrota da final do ${prev.ev.short || prev.ev.name} e vence a ${L} por ${sc}.`,
          `${W} dá o troco na ${L}, que tinha levado a melhor na final do ${prev.ev.short || prev.ev.name}: ${sc}.`]), "marca");
    }
    // Retorno: quem ficou fora de um evento (visto ou doença) e voltou a jogar pela mesma equipe
    const ab = st.absent || {};
    for (const side of [x.a, x.b]) for (const pid of played(side)) {
      const a = ab[pid]; if (!a) continue;
      delete ab[pid];
      if (a.team !== side || a.ev === (e.short || e.name) || k - a.si > 1) continue;
      const p = db.players[pid], r = seriesRating(x.res, pid), T = tname(db, side);
      const why = a.why === "visto" ? "por causa do visto" : "doente";
      news(st, st.week, r && r.r >= 1.15
        ? pick(st, `ret|${pid}|${k}|${st.week}`, [`${p.nick} volta à ${T} depois de ficar fora do ${a.ev} ${why} e responde com ${rf(r.r)} de rating.`, `De volta depois de perder o ${a.ev} ${why}, ${p.nick} faz ${rf(r.r)} de rating pela ${T}.`])
        : `${p.nick} volta ao time da ${T} depois de ficar fora do ${a.ev} ${why}.`, "info");
    }
  }

  // ---------- fim de cada semana ----------
  function afterWeek(st, db, w, news, MK) {
    const z = S(st), Sx = si(st);
    const active = Object.values(db.players).filter(p => !p.ret);
    // Em alta: fim de cada bloco com torneio e fim do semestre (com Major, os destaques dele).
    const C = RU.calendar(st), endMajor = w === SEM && C.majorEnd === SEM;
    if (C.blockEnds.includes(w) || w === SEM) {
      const rows = Object.entries(z.blk).filter(([, b]) => b.maps >= (w === SEM ? 6 : 8)).map(([pid, b]) => ({ pid, ...b, r: E.derive(b.s).rating })).sort((a, b) => b.r - a.r);
      if (rows.length) {
        const top = rows.slice(0, 3);
        news(st, w, endMajor
          ? `Destaques do Major: ${list(top.map(x => `${x.nick} (${tname(db, x.team)}, ${rf(x.r)} em ${x.maps} mapas)`))}.`
          : `Em alta nas últimas semanas: ${list(top.map(x => `${x.nick} (${tname(db, x.team)}, ${rf(x.r)} em ${x.maps} mapas)`))}.`, endMajor ? "major" : "marca");
        const worst = rows.filter(x => db.players[x.pid] && ovr(db.players[x.pid]) >= 85 && x.r < 0.92)[0];
        if (worst && once(st, "baixa|" + worst.pid)) news(st, w, `${worst.nick} vive fase abaixo do esperado: ${rf(worst.r)} de rating em ${worst.maps} mapas nas últimas semanas.`, "bastidores");
      }
      z.blk = {};
    }
    // Começo do Major: as favoritas, na semana anterior à primeira fase.
    if (C.majorStart && w === C.majorStart - 1) {
      const mj = st.events.find(RU.isMajor);
      if (mj && mj.teams && mj.teams.length) {
        const VP = id => st.vrs && st.vrs.pts[id] != null ? st.vrs.pts[id] : st.elo[id];
        const fav = [...mj.teams].sort((a, b) => VP(b) - VP(a)).slice(0, 3);
        news(st, w, `${mj.name} começa na semana que vem. Favoritas pelo VRS: ${list(fav.map(id => `${tname(db, id)} (${VP(id)})`))}.`, "major");
      }
    }
    // Mercado: contratos no fim (8 semanas antes do fim) e rumores antes da janela (2 semanas antes)
    if (w === SEM - 8) {
      const ending = active.filter(p => p.team && p.ct && p.ct.end <= Sx && !p.ct.talk && ovr(p) >= 78).sort((a, b) => ovr(b) - ovr(a)).slice(0, 6);
      if (ending.length) news(st, w, `Contratos no fim do semestre, sem renovação acertada: ${list(ending.map(p => `${p.nick} (${tname(db, p.team)}, OVR ${ovr(p)})`))}.`, "mercado");
    }
    if (w === 9 || w === 19) {
      const unhappy = active.filter(p => p.team && p.bench && ovr(p) >= 78 && (p.benchSince == null || Sx - p.benchSince >= 0))
        .sort((a, b) => hs(st.seedBase, Sx, w, a.id) - hs(st.seedBase, Sx, w, b.id)).slice(0, 2);
      for (const p of unhappy) if (once(st, "banco|" + p.id)) news(st, w, `${p.nick} (OVR ${ovr(p)}) não está feliz no banco da ${tname(db, p.team)} e quer jogar.`, "mercado");
    }
    if (w === SEM - 2 && MK) {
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
    weekStories(st, db, w, news, MK);
    // Bastidores: pressão no meio do semestre e no fim dos blocos (antes da reta final)
    if ((w === SEM / 2 - 1 || w === (C.lastBlockEnd || SEM - 5)) && MK) {
      const qt = quietTeams(st);
      const hot = st.teams.filter(id => db.teams[id] && !qt.has(id) && db.teams[id].players.length === 5 && MK.pressOf(st, id) >= 1.5).sort((a, b) => MK.pressOf(st, b) - MK.pressOf(st, a)).slice(0, 2);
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

  // ---------- Plantão da semana: 2 ou 3 histórias sorteadas entre as que a semana rendeu ----------
  function weekStories(st, db, w, news, MK) {
    const Sx = si(st), out = [];
    const add = (key, kind, text) => out.push({ key, kind, text });
    const live = st.teams.filter(id => db.teams[id] && !db.teams[id].disbanded && db.teams[id].players.length);
    const qt = quietTeams(st), loud = id => !qt.has(id);
    const series = st.events.filter(e => !quiet(e)).flatMap(e => e.series.map(c => ({ e, c })));
    const thisWeek = series.filter(x => x.c.wk === w);
    // Mapas: quem mais vence em cada mapa no semestre e sequência num mapa
    const mw = {};
    for (const { c } of series) for (const m of c.maps || []) {
      const wa = m.s[0] > m.s[1];
      for (const [id, won] of [[c.a, wa], [c.b, !wa]]) { const k = id + "|" + m.m, x = mw[k] = mw[k] || { id, m: m.m, w: 0, n: 0, run: 0 }; x.n++; if (won) { x.w++; x.run++; } else x.run = 0; }
    }
    const mrows = Object.values(mw);
    for (const x of mrows) if (x.run >= 7) add(`mrun|${x.id}|${x.m}|${Math.floor(x.run / 7)}`, "marca", `${tname(db, x.id)} venceu os últimos ${x.run} mapas que jogou na ${mapName(x.m)}.`);
    for (const m of (st.pool || [])) {
      const best = mrows.filter(x => x.m === m && x.n >= 8).sort((a, b) => b.w / b.n - a.w / a.n || b.n - a.n)[0];
      if (best && best.w / best.n >= 0.75) add(`mbest|${m}|${best.id}`, "marca", `Na ${mapName(m)}, ninguém vence mais que a ${tname(db, best.id)} no semestre: ${best.w} vitórias em ${best.n} mapas.`);
      const tot = mrows.filter(x => x.m === m).reduce((a, x) => a + x.n, 0) / 2;
      if (w >= 4 && w <= 10 && (st.pool || []).length && tot && tot < 0.07 * series.reduce((a, x) => a + (x.c.maps || []).length, 0))
        add(`mpouco|${m}|${Math.floor(w / 3)}`, "bastidores", `A ${mapName(m)} segue pouco escolhida: só ${Math.round(tot)} mapas no semestre até aqui. Se continuar assim, sai da rotação na virada.`);
    }
    // VRS: quem mais subiu e quem mais caiu nas últimas 4 semanas
    const VH = (st.vrs && st.vrs.hist) || {}, VP = id => st.vrs && st.vrs.pts[id] != null ? st.vrs.pts[id] : st.elo[id];
    const d4 = live.filter(loud).map(id => { const h = VH[id] || []; return { id, d: h.length > 4 ? h[h.length - 1] - h[h.length - 5] : 0 }; }).sort((a, b) => b.d - a.d);
    if (d4[0] && d4[0].d >= 80) add(`sobe|${d4[0].id}|${Math.floor(w / 4)}`, "marca", `${tname(db, d4[0].id)} ganha ${d4[0].d} pontos no VRS em quatro semanas e chega a ${VP(d4[0].id)}.`);
    const dn = d4[d4.length - 1];
    if (dn && dn.d <= -80) add(`cai|${dn.id}|${Math.floor(w / 4)}`, "bastidores", `${tname(db, dn.id)} perde ${-dn.d} pontos no VRS em quatro semanas e liga o alerta.`);
    // Reencontros: terceiro confronto ou mais entre as mesmas equipes no semestre
    for (const { c, e } of thisWeek) {
      const vs = series.filter(x => (x.c.a === c.a && x.c.b === c.b) || (x.c.a === c.b && x.c.b === c.a));
      if (vs.length >= 3) {
        const wa = vs.filter(x => (x.c.w[0] > x.c.w[1]) === (x.c.a === c.a)).length, wb = vs.filter(x => x.c.w[0] !== x.c.w[1]).length - wa;
        const lead = wa > wb ? `${tname(db, c.a)} lidera por ${wa} a ${wb}` : wb > wa ? `${tname(db, c.b)} lidera por ${wb} a ${wa}` : `está empatado em ${wa} a ${wb}`;
        const rk = `rival|${[c.a, c.b].sort().join("|")}|${vs.length}`;
        add(rk, "bastidores", pick(st, rk, [
          `${vs.length}º encontro entre ${tname(db, c.a)} e ${tname(db, c.b)} no semestre (${e.name}). No retrospecto, ${lead}.`,
          `${tname(db, c.a)} e ${tname(db, c.b)} já viraram clássico: foram ${vs.length} séries no semestre, a última no ${e.short || e.name}, e ${lead}.`,
          `De novo frente a frente: ${tname(db, c.a)} e ${tname(db, c.b)} se cruzaram pela ${vs.length}ª vez no semestre. No retrospecto, ${lead}.`]));
      }
    }
    // Jovens: até 20 anos com rating alto no ano
    const age = p => st.year - (p.born || st.year - 25);
    for (const [pid, x] of Object.entries(st.pstats || {})) {
      const p = db.players[pid]; if (!p || !p.team || qt.has(p.team) || x.maps < 15 || age(p) > 20 || E.ovr(p) >= 88) continue;   // estrela já não é "jovem promessa"
      const r = E.derive(x.s).rating;
      if (r >= 1.12) add(`jovem|${pid}|${Sx}`, "jovens", `Com ${age(p)} anos, ${p.nick} (${tname(db, p.team)}) tem ${rf(r)} de rating em ${x.maps} mapas no ano.`);
    }
    // Líder de rating do ano (a cada 4 semanas)
    if (w % 4 === 2) {
      const top = Object.entries(st.pstats || {}).filter(([, x]) => x.maps >= 25 && loud(x.team)).map(([pid, x]) => ({ pid, x, r: E.derive(x.s).rating })).sort((a, b) => b.r - a.r)[0];
      if (top && st.story.lider !== top.pid) { st.story.lider = top.pid; add(`lider|${top.pid}|${w}`, "marca", `${top.x.nick} assume a liderança do rating do ano: ${rf(top.r)} em ${top.x.maps} mapas pela ${tname(db, top.x.team)}.`); }
    }
    // Funções e moral
    for (const id of live) for (const pid of db.teams[id].players) {
      const p = db.players[pid]; if (!p) continue;
      if (p.roleAdapt >= 5) add(`funcao|${pid}|${p.role}`, "bastidores", `${p.nick} assume a função de ${p.role.toLowerCase()} na ${tname(db, id)} e ainda se adapta.`);
      if (p.igl && p.iglSince === Sx && w >= 3) add(`igl|${pid}|${Sx}`, "bastidores", `${p.nick} é o novo IGL da ${tname(db, id)}; a equipe tem ${st.vrs && st.vrs.pts[id] != null ? st.vrs.pts[id] : st.elo[id]} pontos no VRS desde que ele assumiu as calls.`);
      if (p.wantsOut) add(`sair|${pid}|${Sx}`, "mercado", `${p.nick} está insatisfeito na ${tname(db, id)} e quer sair na próxima janela.`);
    }
    // Rumores espalhados pela segunda metade do semestre
    if (MK && w >= SEM / 2 && w < SEM && w !== SEM - 2) {
      const ids = live.filter(id => !(st.gm && st.gm.teams && st.gm.teams[id]) && MK.pressOf(st, id) >= 0.8).sort((a, b) => hs(st.seedBase, Sx, w, "r", a) - hs(st.seedBase, Sx, w, "r", b));
      const id = ids[0];
      if (id) {
        const t = db.teams[id], worst = Math.min(...t.players.map(x => ovr(db.players[x])));
        const reg = MK.bigOf(db.players[t.players[0]].country);
        const tgt = Object.values(db.players).filter(p => !p.ret && p.team && p.team !== id && !p.bench && MK.bigOf(p.country) === reg && ovr(p) >= worst + 4 && ovr(p) <= worst + 12)
          .sort((a, b) => hs(st.seedBase, Sx, w, id, a.id) - hs(st.seedBase, Sx, w, id, b.id))[0];
        if (tgt) add(`rumor|${id}|${tgt.id}`, "mercado", `Rumor: a ${t.name} sondou ${tgt.nick} (${tname(db, tgt.team)}) para a próxima janela.`);
      }
    }
    // Sorteia 2 ou 3 das histórias novas da semana
    const fresh = out.filter(x => !S(st).done[x.key]).sort((a, b) => hs(st.seedBase, Sx, w, a.key) - hs(st.seedBase, Sx, w, b.key));
    // Uma por família, e a família que saiu na semana passada descansa (só volta se faltar história).
    const z = S(st), last = new Set(z.lastFam || []), n = 2 + hs(st.seedBase, Sx, w, "n") % 2, used = new Set();
    for (const pass of [0, 1]) for (const x of fresh) {
      if (used.size >= n) break;
      const fam = x.key.split("|")[0]; if (used.has(fam) || (pass === 0 && last.has(fam)) || z.done[x.key]) continue;
      used.add(fam); once(st, x.key); news(st, w, x.text, x.kind);
    }
    z.lastFam = [...used];
  }

  // ---------- virada: quem renovou o elenco ----------
  function afterTurnover(st, db, before, news) {
    const rows = [];
    for (const id of st.teams) {
      const t = db.teams[id], old = before[id]; if (!t || !old) continue;
      const n = t.players.filter(x => !old.includes(x)).length;
      if (n >= 2) rows.push({ id, n });
    }
    rows.sort((a, b) => b.n - a.n || (st.vrs ? (st.vrs.pts[b.id] || 0) - (st.vrs.pts[a.id] || 0) : st.elo[b.id] - st.elo[a.id]));
    for (const r of rows.slice(0, 3)) news(st, 1, `${tname(db, r.id)} faz bootcamp antes do semestre com ${r.n} titulares novos.`, "bastidores");
  }

  // ---------- Carreira, títulos e hall da fama ----------
  const car = (st, pid) => { return st.career[pid] = st.career[pid] || { maps: 0, s: E.blankStats(), titles: 0, t1: 0, majors: 0, mvps: 0, majorMvps: 0, top20: [] }; };
  function champion(st, db, e, champ, mvp) {
    const fin = [...e.series].reverse().find(c => c.a === champ || c.b === champ);
    const ro = fin ? fin.ro[fin.a === champ ? 0 : 1] : (db.teams[champ] ? db.teams[champ].players : []);
    for (const pid of ro) { const c = car(st, pid); c.titles++; if (RU.T(e).elite && !RU.isMajor(e)) c.t1++; if (RU.isMajor(e)) c.majors++; }
    if (mvp && mvp.pid) { const c = car(st, mvp.pid); c.mvps++; if (RU.isMajor(e)) c.majorMvps++; }
  }
  // Fim do ano: os números do ano entram na carreira (antes de zerar as estatísticas do ano).
  function archiveYear(st, db, top20) {
    for (const [pid, x] of Object.entries(st.pstats || {})) { const c = car(st, pid);
      // Ano de estreia na franquia (revelação): o primeiro com 20 mapas ou mais na liga. Save antigo: quem já tinha 20
      // mapas de tier 1 na carreira estreou antes.
      if (!c.lgy) { if ((c.t1m || 0) >= 20 && c.fy == null) c.fy = st.year - 1; c.lgy = true; }
      if ((x.lgm || 0) >= 20 && c.fy == null) c.fy = st.year;
      c.maps += x.maps; c.t1m = (c.t1m || 0) + (x.t1m || 0); E.addStats(c.s, x.s);
      // Critério de estreante da HLTV: vs top 20, vs top 20 em LAN, playoffs de grande evento, playoffs de Major.
      c.vt = (c.vt || 0) + (x.big ? x.big.maps : 0); c.vtl = (c.vtl || 0) + (x.bl || 0); c.bp = (c.bp || 0) + (x.bp || 0); c.mp = (c.mp || 0) + (x.mp || 0); }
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
