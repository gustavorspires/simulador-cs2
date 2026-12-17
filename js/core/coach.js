// Técnicos: pessoas geradas (nenhum é real), com país, idade, quatro notas e histórico. Ver docs/TECNICOS.md.
// Fase 1: existem, são contratados e aparecem nas telas e notícias, mas ainda não mudam nenhuma partida.
// Puro: funciona no navegador (CSCoach) e no Node (module.exports). Sorteios próprios: não mexem nos da temporada.
const CSCoach = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const Y = (typeof CSYouth !== "undefined") ? CSYouth : require("./youth.js");
  const MK = () => (typeof CSMarket !== "undefined") ? CSMarket : require("./market.js");
  const ATTRS = ["prep", "read", "mgmt", "dev"];
  const LABEL = { prep: "Preparação", read: "Leitura de jogo", mgmt: "Gestão", dev: "Formação" };
  const HINT = { prep: "veto e estudo do adversário", read: "timeouts e ajustes durante o mapa", mgmt: "entrosamento, moral e crises", dev: "evolução dos jovens" };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const rngOf = (...k) => E.rngFrom(E.hashStr(k.join("|")));
  const gauss = r => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / Math.sqrt(0.5); };
  const si = st => st.year * 2 + st.sem - 1;
  const ovr = c => Math.round(0.3 * c.attrs.prep + 0.3 * c.attrs.read + 0.25 * c.attrs.mgmt + 0.15 * c.attrs.dev);
  const ageOf = (st, c) => st.year - c.born;
  const all = db => Object.values(db.coaches || {});

  function add(st, db, c) {
    let id = "c-" + (c.nick.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "t"); while ((db.coaches || {})[id]) id += "-2";
    c.id = id; (db.coaches = db.coaches || {})[id] = c; return c;
  }
  // Técnico que nunca jogou no cenário: nick do país, 26 a 45 anos, notas em torno de lvl.
  function fresh(st, db, cc, lvl, key) {
    const r = rngOf(st.seedBase, "tecnico", key), used = new Set([...Object.values(db.players), ...all(db)].map(x => x.nick.toLowerCase()));
    let nick, g = 0; do nick = Y.makeNick(cc, r); while ((used.has(nick.toLowerCase()) || nick.length < 3) && g++ < 30);
    const attrs = Object.fromEntries(ATTRS.map(a => [a, Math.round(clamp(lvl + gauss(r) * 7, 35, 95))]));
    return add(st, db, { nick, country: cc, born: st.year - 26 - Math.floor(r() * 20), attrs, src: "novo", team: null, hist: [], since: si(st) });
  }
  // Ex-jogador: as notas saem das dele (leitura de jogo e liderança pesam mais; IGL leva vantagem na leitura).
  function fromPlayer(st, db, p) {
    const r = rngOf(st.seedBase, "tecnico-ex", p.id), a = p.attrs, igl = p.igl ? 6 : 0;
    const attrs = { prep: a.gamesense * 0.6 + a.utility * 0.3 + 6, read: a.gamesense * 0.5 + a.leadership * 0.4 + igl + 4, mgmt: a.leadership * 0.6 + a.teamwork * 0.3 + 4, dev: 50 + (a.leadership - 60) * 0.4 };
    for (const k of ATTRS) attrs[k] = Math.round(clamp(attrs[k] + gauss(r) * 5, 35, 95));
    const c = add(st, db, { nick: p.nick, country: p.country, born: p.born, attrs, src: "ex", pid: p.id, team: null, hist: [], since: si(st) });
    p.coach = c.id; return c;
  }
  // Quem pode treinar a equipe. Cenário do zero: o mesmo escopo dos jogadores (CSMarket.hireScope: país, língua, região,
  // mundo). Cenário atual: a mesma língua da maioria do elenco (inglês aceita a região), ou qualquer um num
  // elenco sem maioria.
  function fits(st, db, t, c) {
    const M = MK(), cc = M.homeCountry(db, t), home = t.home || t.region;
    if (st.scene && st.scene.open) {
      const k = cc ? M.hireScope(st, t) : 2;
      return k <= 0 ? c.country === cc : k === 1 ? M.langOf(c.country) === M.langOf(cc) : k === 2 ? M.bigOf(c.country) === home : true;
    }
    const cul = M.culture(db, t.players);
    return cul.n >= 3 ? M.langOf(c.country) === cul.lang || (cul.lang === "en" && M.bigOf(c.country) === home) : true;
  }
  // País de um técnico novo para a equipe: o do elenco ou, sem maioria, o de um titular.
  function countryFor(st, db, t, r) {
    const M = MK(), cc = M.homeCountry(db, t); if (cc) return cc;
    const ps = t.players.map(id => db.players[id]).filter(Boolean); return ps.length ? ps[Math.floor(r() * ps.length)].country : t.country || "US";
  }
  // Contrata: o livre de melhor nota que serve; sem ninguém (ou só gente bem abaixo do nível da equipe), surge um novo.
  function hire(st, db, t, ctx, why) {
    const r = rngOf(st.seedBase, si(st), "contrata", t.id, (t.coachN = (t.coachN || 0) + 1));
    const lvl = clamp(50 + ((E.teamOvr(t, db.players) || 70) - 70) * 1.2, 40, 85);
    const free = all(db).filter(c => !c.team && !c.ret && fits(st, db, t, c)).sort((a, b) => ovr(b) - ovr(a));
    const c = free.length && ovr(free[0]) >= lvl - 8 ? free[0] : fresh(st, db, countryFor(st, db, t, r), lvl, `${si(st)}|${t.id}|${t.coachN}`);
    c.team = t.id; c.ct = { since: si(st), end: si(st) + 2 + Math.floor(r() * 3) }; c.hist.push({ y: st.year, s: st.sem, k: "contrata", team: t.id, name: t.name });
    t.coach = c.id;
    if (ctx && ctx.feed) ctx.feed(st, "tecnico", c.src === "ex" && c.hist.length === 1 ? `${c.nick}, que se aposentou como jogador, vira técnico da ${t.name}.` : `${t.name} contrata o técnico ${c.nick}${c.src === "novo" && c.hist.length === 1 ? ", que nunca jogou no cenário" : ""}${why ? ` (${why})` : ""}.`, { teams: [t.id] });
    return c;
  }
  function leave(st, db, t) { const c = t.coach && db.coaches && db.coaches[t.coach]; if (c) { c.team = null; delete c.ct; c.hist.push({ y: st.year, s: st.sem, k: "sai", team: t.id, name: t.name }); } delete t.coach; }
  // Chance por semestre de uma equipe sem técnico contratar um. Cenário do zero: nenhuma com profissionalização até 1,5,
  // todas a partir de 4,5. Cenário atual: sempre.
  function wantP(st, t) {
    if (!st.scene) return 1;
    const z = st.scene.regions && st.scene.regions[t.home || t.region]; if (!z) return 1;
    return clamp((z.prof - 1.5) / 3, 0, 1);
  }
  // Janela: equipe que saiu do circuito libera o técnico; quem não tem, contrata (no cenário do zero, conforme a época);
  // técnico livre velho ou parado há muito tempo para.
  function windowStep(st, db, ctx) {
    db.coaches = db.coaches || {};
    for (const c of all(db)) if (c.team && (!db.teams[c.team] || db.teams[c.team].disbanded || db.teams[c.team].coach !== c.id)) { const t = db.teams[c.team]; c.team = null; delete c.ct; c.hist.push({ y: st.year, s: st.sem, k: "sai", team: t ? t.id : null, name: t ? t.name : "" }); }
    const r = rngOf(st.seedBase, si(st), "tecnicos");
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || t.disbanded || t.players.length < 5) continue;
      if (t.coach && !(db.coaches[t.coach] && db.coaches[t.coach].team === id)) delete t.coach;
      if (!t.coach && r() < wantP(st, t)) hire(st, db, t, ctx);
    }
    for (const c of all(db)) if (!c.team && !c.ret && (ageOf(st, c) >= 60 || (c.idle = (c.idle || 0) + 1) >= 8)) c.ret = { y: st.year, s: st.sem };
    for (const c of all(db)) if (c.team) delete c.idle;
  }
  // Aposentados: quem tem liderança e leitura de jogo altas, sobretudo IGL, pode virar técnico (fica livre esperando equipe).
  function retirees(st, db, list) {
    const out = [];
    for (const p of list) {
      if (p.coach || p.ret && p.ret.job) continue;
      const a = p.attrs, sc = (a.leadership + a.gamesense) / 2 + (p.igl ? 8 : 0), ch = clamp((sc - 66) / 30, 0, 0.6);
      if (ch && rngOf(st.seedBase, "vira-tecnico", p.id)() < ch) out.push(fromPlayer(st, db, p));
    }
    return out;
  }
  // Mundo sem técnicos (temporada nova ou save antigo): no cenário atual, cada equipe do circuito ganha um. No cenário do
  // zero, ninguém começa com técnico.
  function ensure(st, db, ctx) {
    if (db.coaches) return;
    db.coaches = {};
    if (st.scene) return;
    for (const id of st.teams) { const t = db.teams[id]; if (t && !t.disbanded && t.players.length >= 5) hire(st, db, t, null); }
  }
  // Títulos de tier 1 e Major das equipes enquanto ele estava lá (st.titles não guarda a semana: conta o semestre inteiro).
  function titlesOf(st, c) {
    const spans = []; let open = null;
    for (const h of c.hist) { const s = h.y * 2 + h.s - 1; if (h.k === "contrata") open = { team: h.team, from: s }; else if (open && h.team === open.team) { spans.push({ ...open, to: s }); open = null; } }
    if (open) spans.push({ ...open, to: Infinity });
    return spans.flatMap(sp => ((st.titles || {})[sp.team] || []).filter(x => { if (x.tier !== "t1" && x.tier !== "major") return false; const s = x.y * 2 + x.s - 1; return s >= sp.from && s <= sp.to; }).map(x => ({ ...x, team: sp.team })));
  }
  return { ATTRS, LABEL, HINT, ovr, ageOf, fresh, fromPlayer, fits, hire, leave, wantP, windowStep, retirees, ensure, titlesOf };
})();
if (typeof module !== "undefined") module.exports = CSCoach;
