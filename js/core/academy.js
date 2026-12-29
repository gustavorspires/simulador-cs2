// Academias da franquia: toda equipe com vaga numa liga tem uma academia de 5 jovens (t.acad), alimentada por jovens de
// 14 e 15 anos gerados por demanda e pela lista de jovens sem academia (p.yl). A academia é da org, não é uma equipe de
// db.teams: AC.team monta uma visão dela para a copa e a interface. Tudo aqui só vale com AC.on(st) (st.fr.acad).
// Puro: funciona no navegador (CSAcademy) e no Node (module.exports).
const CSAcademy = (() => {
  // Os outros módulos do core são pedidos na hora de usar (league.js e market.js também pedem este módulo assim).
  const MK = () => (typeof CSMarket !== "undefined") ? CSMarket : require("./market.js");
  const LG = () => (typeof CSLeague !== "undefined") ? CSLeague : require("./league.js");
  const Y = () => (typeof CSYouth !== "undefined") ? CSYouth : require("./youth.js");
  const E = () => (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  // Academia de 5, sem banco, no máximo 1 import; teto de 15% do teto da liga (3% por jogador); a lista serve a academia
  // até os 18; menor de 16 só vai para academia; sai aos 19; 70% dos jovens pelo perfil de contratação da org.
  const SIZE = 5, MAX_IMPORTS = 1, SAL_MAX = 0.03, LIST_AGE = 18, FREE_AGE = 16, EXIT_AGE = 19, PROFILE = 0.7, FLOOR = 45;
  const SEM = 26;
  const on = st => !!(st && st.fr && st.fr.acad);
  const id = org => `${org}~ac`;
  const ageOf = (st, p) => p.born ? st.year - p.born : 25;   // a mesma idade do mercado
  const regOf = t => t.home || t.region;
  const round500 = v => Math.round(v / 500) * 500;
  const live = t => !!t && !t.disbanded && t.active !== false;
  // Ano do semestre que vem a seguir: na janela do 2º semestre (semana 26) e na virada, o próximo semestre já é do ano
  // seguinte. O jovem gerado ali estreia com 14 ou 15 anos nesse ano.
  const debutYear = st => st.sem === 2 && st.week >= SEM ? st.year + 1 : st.year;

  // Orgs com vaga numa liga da franquia, na ordem das ligas e das vagas.
  function owners(st, db) {
    const out = [], seen = new Set();
    for (const lg of LG().lgs(st)) for (const tid of ((st.fr.lg[lg] || {}).slots || [])) {
      const t = db.teams[tid];
      if (live(t) && t.slot && !seen.has(tid)) { seen.add(tid); out.push(t); }
    }
    return out;
  }
  // Dono de uma academia (x: "<org>~ac") ou de um jogador de academia (x: id do jogador).
  function ownerOf(db, x) {
    if (typeof x !== "string") return null;
    if (x.endsWith("~ac")) { const t = db.teams[x.slice(0, -3)]; return t && t.acad && t.acad.id === x ? t : null; }
    const p = db.players[x], t = p && p.acad && db.teams[p.acad];
    return t && t.acad ? t : null;
  }
  // Visão da academia como equipe (não guardada): nome "<org> Academy", sigla "<sigla>A".
  function team(db, aid) {
    const t = typeof aid === "string" && aid.endsWith("~ac") ? ownerOf(db, aid) : null;
    if (!t) return null;
    return { id: t.acad.id, name: `${t.name} Academy`, tag: `${t.tag}A`, color: t.color, region: t.region, lg: t.lg, players: t.acad.ids.slice(), maps: t.maps, acadOf: t.id };
  }
  const isImport = (db, t, pid) => { const p = db.players[pid]; return !!p && !LG().resident(p, t.lg); };
  function importsOk(db, t, ids) { return ids.filter(pid => isImport(db, t, pid)).length <= MAX_IMPORTS; }
  // Salário de academia: pela idade e pelo OVR, de 1% a 3% do teto da liga, revisto a cada janela.
  function salOf(st, t, p) {
    const cap = LG().capOf(st, t.lg), a = ageOf(st, p), o = E().ovr(p);
    return round500(cap * Math.min(SAL_MAX, 0.01 + 0.002 * Math.max(0, a - 14) + 0.0004 * Math.max(0, o - 55)));
  }
  function payroll(st, db, t) {
    if (!t || !t.acad) return 0;
    return t.acad.ids.reduce((s, pid) => s + ((db.players[pid] && db.players[pid].asal) || 0), 0);
  }
  function salaries(st, db, t) { for (const pid of t.acad.ids) { const p = db.players[pid]; if (p) p.asal = salOf(st, t, p); } }

  // ---------- Abrir e fechar ----------
  function open(st, db, t) { if (!t.acad) t.acad = { id: id(t.id), ids: [], since: MK().si(st) }; }
  // Fecha a academia: os 5 vão para a lista de jovens sem academia da região.
  function close(st, db, t) {
    if (!t.acad) return;
    for (const pid of t.acad.ids.slice()) { const p = db.players[pid]; if (p) toList(st, db, p, "fechou"); }
    delete t.acad;
  }
  // Jogador sai da academia para a lista da região (why: "fechou", "19", ...). Conta o tempo parado a partir daqui.
  function toList(st, db, p, why) {
    const t = p.acad && db.teams[p.acad];
    if (t && t.acad) t.acad.ids = t.acad.ids.filter(x => x !== p.id);
    const S = MK().si(st);
    delete p.acad; delete p.asal;
    p.team = null; p.bench = false;
    p.yl = { reg: t ? regOf(t) : MK().bigOf(p.country), si: S };
    if (why) p.yl.k = why;
    p.faSince = S;
  }
  // Jogador entra na academia (da lista ou gerado agora).
  function join(st, db, t, p) {
    delete p.yl; delete p.faSince; delete p.ct; delete p.mor; delete p.wear; delete p.sale;
    p.acad = t.id; p.team = null; p.bench = false;
    t.acad.ids.push(p.id);
    p.asal = salOf(st, t, p);
  }
  // Quem não está mais de fato na academia (aposentou, assinou, sumiu) sai da lista de ids; import acima do limite (a org
  // mudou de liga) vai para a lista da região, o de menor potencial primeiro.
  function prune(st, db, t) {
    t.acad.ids = t.acad.ids.filter(pid => { const p = db.players[pid]; if (p && p.team && p.acad === t.id) { delete p.acad; delete p.asal; } return !!p && !p.ret && !p.team && p.acad === t.id; });   // com equipe: saiu da academia
    while (!importsOk(db, t, t.acad.ids)) {
      const p = t.acad.ids.filter(pid => isImport(db, t, pid)).map(pid => db.players[pid]).sort((a, b) => (a.pa || 0) - (b.pa || 0))[0];
      toList(st, db, p, "import");
    }
  }

  // ---------- Lista de jovens sem academia ----------
  // Quem a academia pode puxar: na lista da região, sem equipe, até 18 anos. pool: as listas por região, montadas uma
  // vez por rodada de preenchimento.
  const listable = (st, p) => !!p.yl && !p.ret && !p.team && !p.acad && ageOf(st, p) <= LIST_AGE;
  function lists(st, db) {
    const out = {};
    for (const p of Object.values(db.players)) if (listable(st, p)) (out[p.yl.reg] = out[p.yl.reg] || []).push(p);
    return out;
  }

  // ---------- Geração ----------
  function nickSet(db) { return new Set(Object.values(db.players).map(p => p.nick.toLowerCase())); }
  // Momento das cenas para a geração da rodada (o mesmo potencial dos jovens de hoje).
  function genCtx(st, db) {
    const bm = MK().booms(st);
    return { means: MK().regionMeans(st, db), mom: MK().momentum(st), boom: Object.keys(bm).length ? bm : undefined, used: nickSet(db) };
  }
  const pick = (a, r) => a[Math.floor(r() * a.length)];
  // País do jovem: 70% pelo perfil de contratação da org, 30% pelos pesos da região com o momento de cada país. Academia
  // que já tem 1 import: um país não residente na liga da org é trocado por um residente da região.
  function countryFor(st, db, t, r, g) {
    const reg = regOf(t), O = Y().ORIGINS[reg] || Y().ORIGINS["Europa"], W = Y().weighted;
    let cc = null;
    if (r() < PROFILE) {
      const rec = MK().recruitOf(db, { ...t });   // cópia: sem gravar o perfil na org
      if (rec.scope === "country") cc = rec.pref && rec.pref[0];
      else if (rec.scope === "lang") {
        if (rec.pref && rec.pref.length) cc = pick(rec.pref, r);
        else { const L = Object.fromEntries(Object.entries(O).filter(([c]) => MK().langOf(c) === rec.lang)); cc = Object.keys(L).length ? W(L, r) : null; }
      } else if (rec.scope === "set") cc = rec.pref && rec.pref.length ? pick(rec.pref, r) : null;
      else cc = W(O, r);
    } else cc = W(Y().momWeights(reg, g.mom || {}, g.boom), r);
    if (!cc) cc = W(O, r);
    const imp = t.acad ? t.acad.ids.filter(pid => isImport(db, t, pid)).length : 0;
    if (imp >= MAX_IMPORTS && !LG().resident({ country: cc }, t.lg)) {
      const R = Object.fromEntries(Object.entries(O).filter(([c]) => LG().resident({ country: c }, t.lg)));
      cc = Object.keys(R).length ? W(R, r) : LG().homeCC(t.lg, null);
    }
    return cc;
  }
  // Um jovem novo para a academia da org (não entra nela: quem chama decide).
  // age: idade pedida (academia da fundação ou de save antigo); sem ela, 14 ou 15.
  function kid(st, db, t, ctx, g, age) {
    g = g || genCtx(st, db);
    const A = st.fr.acad && typeof st.fr.acad === "object" ? st.fr.acad : { n: 0 };
    const S = MK().si(st), n = A.n = (A.n || 0) + 1, key = `${st.seedBase}|${S}|academia|${t.id}|${n}`;
    const cc = countryFor(st, db, t, E().rngFrom(E().hashStr(key + "|pais")), g);
    const p = Y().kid(st, db, MK().countries(), regOf(t), key, { country: cc, age, floor: FLOOR, means: g.means, mom: g.mom, boom: g.boom, used: g.used, year: debutYear(st) });
    p.hist = [{ y: st.year, s: st.sem, w: Math.min(st.week, SEM), k: "surge", from: null, to: null, fee: 0 }];
    MK().devProfile(p); MK().scoutEstimate(st, p);
    return p;
  }
  // Completa a academia: primeiro a lista da região (pelo perfil da org e depois pelo potencial, sem barrar ninguém pelo
  // perfil), depois jovem gerado. Respeita o limite de import. Devolve quantas vagas preencheu. spread: academia da
  // fundação ou de save antigo, com os gerados de 14 a 18 anos (um por idade), para haver jovem no mercado desde cedo.
  function fill(st, db, t, ctx, pool, g, spread) {
    if (!t.acad) return 0;
    prune(st, db, t);
    pool = pool || lists(st, db);
    const L = pool[regOf(t)] = pool[regOf(t)] || [], tv = { ...t };
    let n = 0;
    while (t.acad.ids.length < SIZE) {
      const c = L.filter(p => listable(st, p) && importsOk(db, t, [...t.acad.ids, p.id]))
        .map(p => ({ p, f: MK().recruitFit(db, tv, p) }))
        .sort((a, b) => b.f - a.f || (b.p.pa || 0) - (a.p.pa || 0) || (a.p.id < b.p.id ? -1 : 1))[0];
      let p;
      if (c) { p = c.p; L.splice(L.indexOf(p), 1); }
      else p = kid(st, db, t, ctx, g = g || genCtx(st, db), spread ? 14 + t.acad.ids.length % SIZE : undefined);
      join(st, db, t, p); n++;
    }
    return n;
  }

  // ---------- Janela, virada e saída aos 19 ----------
  // Janela do 2º semestre (semana 26): quem faz 19 no ano vai para a lista. Devolve quantos saíram.
  function exits(st, db) {
    if (st.sem !== 2) return 0;
    let n = 0;
    for (const t of Object.values(db.teams)) {
      if (!t.acad) continue;
      for (const pid of t.acad.ids.slice()) { const p = db.players[pid]; if (p && ageOf(st, p) >= EXIT_AGE) { toList(st, db, p, "19"); n++; } }
    }
    return n;
  }
  // Janela (MK.windowOpen): saída aos 19, vagas repostas e salários revistos.
  function windowOpen(st, db, ctx) {
    if (!on(st)) return;
    exits(st, db, ctx);
    const pool = lists(st, db), g = genCtx(st, db);
    for (const t of owners(st, db)) if (t.acad) { fill(st, db, t, ctx, pool, g); salaries(st, db, t); }
  }
  // Virada (fim de CSLeague.semesterEnd; na fundação, fim de initState): save antigo ganha as academias; quem perdeu a
  // vaga fecha; quem tem vaga e não tem academia abre; as novas escolhem primeiro na lista e depois todas completam.
  // o.spread (fundação) e save antigo: as academias novas nascem com idades de 14 a 18.
  function turn(st, db, ctx, o = {}) {
    if (!st.fr || st.fr.acad === false) return;
    const old = st.fr.acad === undefined || st.fr.acad === null || st.fr.acad === true, spread = !!o.spread || old;
    if (old) st.fr.acad = { v: 1 };
    const own = owners(st, db), mine = new Set(own.map(t => t.id));
    for (const t of Object.values(db.teams)) if (t.acad && !mine.has(t.id)) close(st, db, t, ctx);
    // jogador marcado numa academia que não o tem (estado velho): vai para a lista
    for (const p of Object.values(db.players)) if (p.acad && !p.ret) {
      const t = db.teams[p.acad];
      if (p.team) { if (t && t.acad) t.acad.ids = t.acad.ids.filter(x => x !== p.id); delete p.acad; delete p.asal; }   // posto num elenco por fora do sign
      else if (!t || !t.acad || !t.acad.ids.includes(p.id)) toList(st, db, p, "fechou");
    }
    const fresh = own.filter(t => !t.acad);
    for (const t of fresh) open(st, db, t);
    const pool = lists(st, db), g = genCtx(st, db);
    for (const t of fresh) fill(st, db, t, ctx, pool, g, spread);
    for (const t of own.filter(t => !fresh.includes(t))) fill(st, db, t, ctx, pool, g);
    for (const t of own) salaries(st, db, t);
  }

  // ---------- Aposentadoria e exclusão ----------
  // Jovem da lista que nunca jogou série oficial da franquia sai do save (true); quem jogou segue a regra de hoje (false).
  function retire(st, db, p) {
    if (!p || !p.yl || p.pro) return false;
    purge(st, db, p.id);
    return true;
  }
  // Apaga o jogador e os registros dele.
  function purge(st, db, pid) {
    const p = db.players[pid];
    if (p && p.acad) { const t = db.teams[p.acad]; if (t && t.acad) t.acad.ids = t.acad.ids.filter(x => x !== pid); }
    delete db.players[pid];
    for (const k of ["pstats", "pev", "tmaps", "career"]) if (st[k]) delete st[k][pid];
    if (st.fr && st.fr.acl && st.fr.acl.pl) delete st.fr.acl.pl[pid];
  }

  return { on, id, ownerOf, team, open, close, fill, turn, windowOpen, exits, toList, retire, purge, kid, salOf, payroll, importsOk, owners, lists,
    SIZE, MAX_IMPORTS, LIST_AGE, FREE_AGE, EXIT_AGE, PROFILE, FLOOR };
})();
if (typeof module !== "undefined") module.exports = CSAcademy;
