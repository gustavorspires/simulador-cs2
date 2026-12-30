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
  // Aviso no Mercado (feed) e, quando envolve equipe do terço de cima do ranking (ctx.pct) ou big, também nas notícias.
  function say(st, ctx, txt, teams, big) {
    if (!ctx) return;
    if (ctx.feed) ctx.feed(st, "tecnico", txt, { teams });
    if (ctx.news && (big || (ctx.pct && teams.some(id => (ctx.pct[id] ?? 0) >= 0.66)))) ctx.news(st, 26, txt, "mercado");
  }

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
  // Quem pode treinar a equipe. Cenário do zero: o mesmo escopo dos jogadores (CSMarket.hireScope: país, língua, sub-região,
  // região, mundo). Cenário atual: a mesma língua da maioria do elenco (inglês aceita a região), ou qualquer um num
  // elenco sem maioria.
  function fits(st, db, t, c) {
    const M = MK(), cc = M.homeCountry(db, t), home = t.home || t.region;
    if (st.scene && st.scene.open) {
      const k = cc ? M.hireScope(st, t) : 3;
      return k <= 0 ? c.country === cc : k === 1 ? M.langOf(c.country) === M.langOf(cc) && (M.langOf(cc) !== "en" || M.subOf(c.country) === M.subOf(cc)) : k === 2 ? M.subOf(c.country) === M.subOf(cc) : k === 3 ? M.bigOf(c.country) === home : true;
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
    say(st, ctx, c.src === "ex" && c.hist.length === 1 ? `${c.nick}, que se aposentou como jogador, vira técnico da ${t.name}.` : `${t.name} contrata o técnico ${c.nick}${c.src === "novo" && c.hist.length === 1 ? ", que nunca jogou no cenário" : ""}${why ? ` (${why})` : ""}.`, [t.id]);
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
  // ctx: { feed, pct (percentil no ranking), pressOf(id), managed(id) }. Equipe gerida não demite nem é assediada pela IA,
  // mas contrata sozinha se ficar sem técnico. Equipe sem organização não tem como pagar técnico.
  function windowStep(st, db, ctx) {
    db.coaches = db.coaches || {};
    const managed = (ctx && ctx.managed) || (() => false), press = (ctx && ctx.pressOf) || (() => 0);
    if (ctx && ctx.pct) { contracts(st, db, ctx, press, managed); poach(st, db, ctx, ctx.pct, managed); }
    for (const c of all(db)) if (c.team && (!db.teams[c.team] || db.teams[c.team].disbanded || db.teams[c.team].coach !== c.id)) { const t = db.teams[c.team]; c.team = null; delete c.ct; c.hist.push({ y: st.year, s: st.sem, k: "sai", team: t ? t.id : null, name: t ? t.name : "" }); }
    const r = rngOf(st.seedBase, si(st), "tecnicos");
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || t.disbanded || t.players.length < 5) continue;
      if (t.coach && !(db.coaches[t.coach] && db.coaches[t.coach].team === id)) delete t.coach;
      if (t.orgless) { if (t.coach) leave(st, db, t); continue; }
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
    for (const h of c.hist) { const s = h.y * 2 + h.s - 1; if (h.k === "contrata") open = { team: h.team, from: s }; else if (open && h.team === open.team && h.k !== "contrata") { spans.push({ ...open, to: s }); open = null; } }
    if (open) spans.push({ ...open, to: Infinity });
    return spans.flatMap(sp => ((st.titles || {})[sp.team] || []).filter(x => { if (x.tier !== "t1" && x.tier !== "major") return false; const s = x.y * 2 + x.s - 1; return s >= sp.from && s <= sp.to; }).map(x => ({ ...x, team: sp.team })));
  }
  // ---------- Fase 2: efeito nas partidas ----------
  // Sem técnico, a equipe joga como se tivesse um de nota 50 em tudo. A média dos técnicos fica perto de 62.
  const NONE = { prep: 50, read: 50, mgmt: 50, dev: 60 };   // sem técnico, os jovens evoluem como antes dos técnicos
  function of(db, t) { const c = t && t.coach && db.coaches && db.coaches[t.coach]; return c && c.team === t.id ? c : null; }
  const att = (db, t) => { const c = of(db, t); return c ? c.attrs : NONE; };
  // Força no mapa: Preparação (veto e estudo) e Leitura (timeouts e ajustes), 0,06 cada para 30 pontos de diferença da
  // nota 62. 1 ponto de força vale uns 17 pontos percentuais por mapa entre equipes iguais: o melhor técnico possível dá
  // uns 2 pontos a mais que um médio, e uns 4 a mais que o pior.
  // Efeitos de um conjunto de notas (a): força no mapa (mod), fatia do prejuízo do meta que some (meta), fatia da
  // saciedade que some (sat), entrosamento a mais por semana (chem) e ambiente de evolução dos jovens (dev).
  function fx(a) {
    return { mod: Math.round((0.06 * (a.prep - 62) / 30 + 0.06 * (a.read - 62) / 30) * 1000) / 1000,
      meta: 0.3 * clamp((a.read - 50) / 45, 0, 1), sat: 0.35 * clamp((a.mgmt - 50) / 45, 0, 1),
      chem: Math.round(0.5 * clamp((a.mgmt - 55) / 40, 0, 1) * 100) / 100, dev: Math.round(0.08 * clamp((a.dev - 60) / 35, -1, 1) * 1000) / 1000 };
  }
  const matchMod = (db, t) => fx(att(db, t)).mod;
  const metaShield = (db, t) => fx(att(db, t)).meta;
  const satShield = (db, t) => fx(att(db, t)).sat;
  const chemExtra = (db, t) => fx(att(db, t)).chem;
  const devEnv = (db, t) => fx(att(db, t)).dev;

  // ---------- Fase 3: mercado ----------
  const MKS = st => MK().si(st);
  function sack(st, db, t, ctx, why) {
    const c = of(db, t); if (!c) return null;
    leave(st, db, t); c.hist[c.hist.length - 1].k = "demitido"; c.hist[c.hist.length - 1].why = why;
    say(st, ctx, `${t.name} demite o técnico ${c.nick} (${why}).`, [t.id], ctx && ctx.pct && (ctx.pct[t.id] ?? 0) >= 0.5);
    return c;
  }
  // Pressão (CSMarket.pressOf de 0,6 para cima): a diretoria demite o técnico antes de mexer no elenco. Só depois de um ano
  // de trabalho; chance de 35% por ponto de pressão acima de 0,3, até 50%. Devolve true se demitiu (o desmonte fica
  // menos provável nessa janela).
  function pressure(st, db, t, ctx, press) {
    const c = of(db, t), S = MKS(st); if (!c || press < 0.6 || !c.ct || S - c.ct.since < 2) return false;
    if (rngOf(st.seedBase, S, "pressao-tecnico", t.id)() >= clamp(0.35 * (press - 0.3), 0, 0.5)) return false;
    sack(st, db, t, ctx, "resultados abaixo do esperado"); hire(st, db, t, ctx, "depois da demissão"); return true;
  }
  // Fim de contrato: renova se a equipe vai bem (75%, menos 25% por ponto de pressão); senão, ele sai.
  function contracts(st, db, ctx, pressOf, managed) {
    const S = MKS(st);
    for (const c of all(db)) {
      const t = c.team && db.teams[c.team]; if (!t || !c.ct || c.ct.end >= S || managed(t.id)) continue;
      const r = rngOf(st.seedBase, S, "renova-tecnico", c.id);
      if (r() < clamp(0.75 - 0.25 * pressOf(t.id), 0.15, 0.85)) { c.ct.end = S + 2 + Math.floor(r() * 3); continue; }
      leave(st, db, t); c.hist[c.hist.length - 1].k = "fim";
      say(st, ctx, `${c.nick} deixa a ${t.name} ao fim do contrato.`, [t.id]);
    }
  }
  // Equipe de cima (terço superior) vai atrás de um técnico melhor: livre ou de uma equipe bem abaixo dela, com pelo
  // menos 6 de nota a mais que o dela. 25% de chance por janela.
  function poach(st, db, ctx, pct, managed) {
    const S = MKS(st), took = new Set();
    for (const id of st.teams.slice().sort((a, b) => (pct[b] ?? 0) - (pct[a] ?? 0))) {
      const t = db.teams[id], pc = pct[id] ?? 0; if (!t || t.disbanded || t.orgless || pc < 0.66 || managed(id)) continue;
      const cur = of(db, t), base = cur ? ovr(cur) : 50;
      const r = rngOf(st.seedBase, S, "busca-tecnico", id); if (r() >= 0.25) continue;
      const pick = all(db).filter(c => !c.ret && !took.has(c.id) && c.id !== t.coach && ovr(c) >= base + 6 && fits(st, db, t, c)
        && (!c.team || ((pct[c.team] ?? 0) < pc - 0.25 && !managed(c.team) && db.teams[c.team]))).sort((a, b) => ovr(b) - ovr(a))[0];
      if (!pick) continue;
      const from = pick.team && db.teams[pick.team];
      if (from) { leave(st, db, from); pick.hist[pick.hist.length - 1].k = "saiu"; }
      if (cur) { leave(st, db, t); cur.hist[cur.hist.length - 1].k = "demitido"; }
      took.add(pick.id);
      pick.team = t.id; pick.ct = { since: S, end: S + 3 + Math.floor(r() * 3) }; pick.hist.push({ y: st.year, s: st.sem, k: "contrata", team: t.id, name: t.name }); t.coach = pick.id;
      say(st, ctx, from ? `${t.name} tira o técnico ${pick.nick} da ${from.name}${cur ? ` e dispensa ${cur.nick}` : ""}.` : `${t.name} troca de técnico: sai ${cur ? cur.nick : "ninguém"}, chega ${pick.nick}.`, [t.id].concat(from ? [from.id] : []), true);
      if (from) hire(st, db, from, ctx, "depois de perder o técnico");
    }
  }
  // Compra do core (CSMarket.coreSale): o técnico do elenco vai junto (a org compradora fica com o objeto da equipe do
  // core). Se o técnico da compradora for melhor (5 de nota ou mais), ela fica com o dela e o do core vai para o outro lado.
  function coreSwap(st, db, s, b, ctx) {
    const cs = of(db, s), cb = of(db, b);
    if (!cb || (cs && ovr(cb) < ovr(cs) + 5)) return false;
    s.coach = cb.id; cb.team = s.id; if (cs) { b.coach = cs.id; cs.team = b.id; } else delete b.coach;
    cb.hist.push({ y: st.year, s: st.sem, k: "contrata", team: s.id, name: s.name }); if (cs) cs.hist.push({ y: st.year, s: st.sem, k: "contrata", team: b.id, name: b.name });
    say(st, ctx, `${cb.nick} segue como técnico da ${s.name} com o elenco comprado${cs ? `; ${cs.nick} fica na ${b.name}` : ""}.`, [s.id, b.id], true);
    return true;
  }
  // ---------- Gestão (equipes geridas por pessoas) ----------
  // Candidatos: livres que servem à equipe (pela regra de nacionalidade da época), da maior nota para a menor.
  function candidates(st, db, tid) { const t = db.teams[tid]; return t ? all(db).filter(c => !c.team && !c.ret && fits(st, db, t, c)).sort((a, b) => ovr(b) - ovr(a)) : []; }
  // Procurar no mercado: surgem 3 técnicos novos que servem à equipe (uma vez por semestre).
  function scout(st, db, tid) {
    const t = db.teams[tid], S = MKS(st); if (!t) return { msg: "Equipe não encontrada." };
    if (t.coachScout === S) return { msg: "A busca por técnicos novos já foi feita neste semestre." };
    t.coachScout = S; const r = rngOf(st.seedBase, S, "busca-gestor", tid), lvl = clamp(50 + ((E.teamOvr(t, db.players) || 70) - 70) * 1.2, 40, 85);
    const out = [0, 1, 2].map(i => { const c = fresh(st, db, countryFor(st, db, t, r), lvl + (i - 1) * 4, `${S}|${tid}|gestor|${i}`); c.idle = 0; return c; });
    return { ok: true, msg: `Apareceram ${out.map(c => c.nick).join(", ")}.` };
  }
  function gmHire(st, db, tid, cid, ctx) {
    const t = db.teams[tid], c = db.coaches && db.coaches[cid], S = MKS(st);
    if (!t || !c || c.team || c.ret) return { msg: "Esse técnico não está livre." };
    if (!fits(st, db, t, c)) return { msg: `${c.nick} não serve à equipe nesta época (nacionalidade ou idioma).` };
    const old = of(db, t); if (old) { leave(st, db, t); old.hist[old.hist.length - 1].k = "demitido"; }
    c.team = t.id; c.ct = { since: S, end: S + 3 }; c.hist.push({ y: st.year, s: st.sem, k: "contrata", team: t.id, name: t.name }); t.coach = c.id; delete c.idle;
    if (ctx && ctx.news) ctx.news(st, st.week, `${t.name} anuncia ${c.nick} como técnico${old ? `, no lugar de ${old.nick}` : ""}.`, "transfer");
    return { ok: true, msg: `${c.nick} é o novo técnico da ${t.name}.` };
  }
  function gmFire(st, db, tid, ctx) {
    const t = db.teams[tid], c = of(db, t); if (!c) return { msg: "A equipe está sem técnico." };
    leave(st, db, t); c.hist[c.hist.length - 1].k = "demitido";
    if (ctx && ctx.news) ctx.news(st, st.week, `${t.name} demite o técnico ${c.nick}.`, "transfer");
    return { ok: true, msg: `${c.nick} foi demitido. A equipe joga sem técnico até contratar outro.` };
  }
  return { ATTRS, LABEL, HINT, ovr, ageOf, fresh, fromPlayer, fits, hire, leave, wantP, windowStep, retirees, ensure, titlesOf, of, fx, NONE, matchMod, metaShield, satShield, chemExtra, devEnv,
    sack, pressure, contracts, poach, coreSwap, candidates, scout, gmHire, gmFire };
})();
if (typeof module !== "undefined") module.exports = CSCoach;
