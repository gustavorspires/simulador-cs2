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
    if (typeof aid !== "string" || !aid.endsWith("~ac")) return null;
    const t = ownerOf(db, aid) || db.teams[aid.slice(0, -3)];   // academia fechada: o histórico ainda mostra o nome da org
    if (!t) return null;
    return { id: aid, name: `${t.name} Academy`, tag: `${t.tag}A`, color: t.color, region: t.region, lg: t.lg, players: t.acad ? t.acad.ids.slice() : [], maps: t.maps, acadOf: t.id, parent: t };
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
      } else if (rec.scope === "sub") {
        if (rec.pref && rec.pref.length) cc = pick(rec.pref, r);
        else { const L = Object.fromEntries(Object.entries(O).filter(([c]) => MK().subOf(c) === rec.sub)); cc = Object.keys(L).length ? W(L, r) : null; }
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

  // ---------- Geração de ouro ----------
  // Org que recebe a geração: com vaga na região, da IA, liga em que o país é residente e perfil que o aceita. Preferência:
  // perfil do país, depois língua, sub-região, região e mundo; empate pela pior posição.
  function goldTarget(st, db, cc, reg) {
    const M = MK(), pct = M.gmPct(st, db), S = M.si(st), tier = r => r.pref && r.pref[0] === cc ? 0 : r.scope === "sub" ? 1.5 : r.scope === "region" ? 2 : r.scope === "world" ? 3 : 1;
    return owners(st, db).filter(t => t.acad && regOf(t) === reg && !M.GM.isManaged(st, t.id) && LG().resident({ country: cc }, t.lg) && M.recruitFit(db, { ...t }, { country: cc }) >= 0)
      .map(t => ({ t, k: tier(M.recruitOf(db, { ...t })), p: pct[t.id] ?? 0, h: E().hashStr(`${st.seedBase}|${S}|ouro|${t.id}`) }))
      .sort((a, b) => a.k - b.k || a.p - b.p || a.h - b.h).map(x => x.t)[0] || null;
  }
  // Os cinco da academia vão para a lista e a geração entra no lugar (idade contada no semestre de estreia).
  function goldIn(st, db, t, five, ctx) {
    for (const pid of t.acad.ids.slice()) { const p = db.players[pid]; if (p) toList(st, db, p, "ouro"); }
    const S = MK().si(st), shift = debutYear(st) - st.year;
    for (const p of five) {
      p.born += shift; p.gold = S;
      p.hist = [{ y: st.year, s: st.sem, w: Math.min(st.week, SEM), k: "surge", from: null, to: null, fee: 0 }];
      join(st, db, t, p);
    }
  }

  // ---------- Subida, compra e emergência ----------
  // Bônus do jovem na comparação com o mercado: o potencial acima do nível atual e o salário mais baixo.
  const ACAD_BONUS = { pot: 1, sal: 0.05 };
  const bonus = (st, t, p) => ACAD_BONUS.pot * Math.max(0, MK().projScore(st, p) - MK().evalFor(st, t, p)) + ACAD_BONUS.sal;
  const ready = (st, p) => !!p && !p.ret && ageOf(st, p) >= FREE_AGE;
  const newsTop = (st, pct, ctx, t, txt) => { if (ctx && ((pct || {})[t.id] ?? 0) >= 0.67) ctx.news(st, Math.min(st.week, SEM), txt, "transfer"); };
  // Sobe o jovem da própria academia, sem taxa, pelo salário do mercado; out (se vier) e o sexto titular vão ao banco, e a
  // vaga na academia é reposta na hora. why "emergencia": fora da janela (marca no histórico).
  function promote(st, db, t, p, out, pct, ctx, why) {
    const M = MK();
    if (!t.acad || p.acad !== t.id || !ready(st, p) || !M.capFits(st, db, t, p, pct)) return false;
    M.sign(st, db, t, p, 0, "academia", pct);
    if (why === "emergencia") p.hist[p.hist.length - 1].em = 1;
    if (out && t.players.includes(out.id) && t.players.includes(p.id)) M.toBench(st, db, t, out);
    else if (t.players.length > 5) M.toBench(st, db, t, p);
    fill(st, db, t, ctx);
    const txt = `${t.name} sobe ${p.nick} (${ageOf(st, p)} anos) da academia para o time principal${out ? ` no lugar de ${out.nick}` : ""}.`;
    M.feed(st, "academia", txt, { teams: [t.id], pid: p.id });
    newsTop(st, pct, ctx, t, txt);
    return true;
  }
  const price = (st, db, p, pct) => MK().value(st, db, p, pct);
  // Compra de um jovem de academia por outra equipe com vaga: o dono recebe a taxa e repõe a vaga na hora. how: como o
  // comprador assina (o gestor passa o próprio salário e contrato); sem ele, o contrato da IA.
  function buy(st, db, b, p, fee, pct, ctx, how) {
    const M = MK(), o = ownerOf(db, p.id);
    if (!o || o === b || !b.acad || !ready(st, p)) return false;
    if (how) how(); else M.sign(st, db, b, p, fee, "compra-academia", pct, o.id);
    if (fee > 0) { M.ledger(st, o, fee, `Venda de ${p.nick}`); if (o.tb != null) o.tb += Math.round(fee * 0.5); }
    fill(st, db, o, ctx);
    return true;
  }
  // Elenco incompleto fora da janela: chama de graça o melhor da academia que cabe no teto e no limite de imports.
  function emergency(st, db, t, pct, ctx) {
    if (!on(st) || !t.acad || t.players.length >= 5) return false;
    const M = MK(), awp = t.players.some(id => db.players[id] && db.players[id].role === "AWPer");
    const c = t.acad.ids.map(id => db.players[id])
      .filter(p => ready(st, p) && M.regionOk(db, t, [...t.players, p.id], st) && M.capFits(st, db, t, p, pct))
      .sort((a, b) => (awp && a.role === "AWPer") - (awp && b.role === "AWPer") || M.evalFor(st, t, b) - M.evalFor(st, t, a))[0];
    return !!c && promote(st, db, t, c, null, pct, ctx, "emergencia");
  }
  // Passada da janela: cada jovem pronto (do melhor ao pior) contra o titular mais fraco da mesma função. Só sobe se,
  // comparado com o mercado inteiro, ele for o primeiro da lista.
  function windowPass(st, db, pct, locked, ctx, r) {
    if (!on(st)) return 0;
    const M = MK(); let n = 0;
    for (const t of owners(st, db)) {
      if (!t.acad || M.GM.isManaged(st, t.id)) continue;
      const val = p => M.evalFor(st, t, p);
      for (const c of t.acad.ids.map(id => db.players[id]).filter(p => ready(st, p)).sort((a, b) => val(b) - val(a))) {
        if (c.acad !== t.id || t.players.length < 5) continue;
        const out = t.players.map(id => db.players[id]).filter(p => p && p.role === c.role).sort((a, b) => val(a) - val(b))[0];
        if (out && M.search(st, db, t, pct, locked, ctx, r, { outId: out.id, acadOnly: true, offseason: true })) n++;
      }
    }
    return n;
  }

  // ---------- Academia do time gerido ----------
  const gmNo = msg => ({ ok: false, msg });
  function gmFind(st, db, tid, pid) {
    const t = db.teams[tid], p = db.players[pid];
    if (!on(st) || !t || !t.acad || !MK().GM.isManaged(st, tid)) return { err: "Essa equipe gerida não tem academia." };
    return { t, p };
  }
  function acadUp(st, db, tid, pid, ctx) {
    const { t, p, err } = gmFind(st, db, tid, pid), M = MK();
    if (err) return gmNo(err);
    if (!p || p.acad !== tid) return gmNo("O jogador não está mais na academia.");
    if (!M.GM.inWindow(st)) return gmNo("Subida só nas janelas: semana 27 e semana 0.");
    if (ageOf(st, p) < FREE_AGE) return gmNo(`${p.nick} tem ${ageOf(st, p)} anos: só sobe a partir dos ${FREE_AGE}.`);
    if (!M.gmPlace(st, db, t, p)) return gmNo(`Sem lugar no elenco da ${t.name}.`);
    const pct = M.gmPct(st, db), prev = st._win; st._win = true;
    const done = promote(st, db, t, p, null, pct, ctx);
    st._win = prev;
    if (!done) return gmNo(M.capMsg(st, t, p));
    const txt = `${p.nick} sobe da academia para ${p.bench ? "o banco" : "os titulares"} da ${t.name}.`;
    M.gmLog(st, t, txt, { pid });
    return { ok: true, msg: txt };
  }
  function acadRelease(st, db, tid, pid, ctx) {
    const { t, p, err } = gmFind(st, db, tid, pid);
    if (err) return gmNo(err);
    if (!p || p.acad !== tid) return gmNo("O jogador não está mais na academia.");
    toList(st, db, p, "dispensa");
    const pool = lists(st, db);
    for (const k of Object.keys(pool)) pool[k] = pool[k].filter(x => x !== p);   // o dispensado não volta na reposição
    fill(st, db, t, ctx, pool);
    const txt = `${t.name} dispensa ${p.nick} da academia.`;
    MK().gmLog(st, t, txt, { pid });
    return { ok: true, msg: txt };
  }
  function acadPull(st, db, tid, pid, outPid, ctx) {
    const { t, p, err } = gmFind(st, db, tid, pid);
    if (err) return gmNo(err);
    if (!p || !listable(st, p) || p.yl.reg !== regOf(t)) return gmNo("Esse jogador não está na lista de jovens sem academia da região.");
    const out = db.players[outPid];
    if (outPid && (!out || out.acad !== tid)) return gmNo("Esse jogador não está mais na academia.");
    if (!out && t.acad.ids.length >= SIZE) return gmNo("A academia está cheia: escolha quem sai.");
    if (!importsOk(db, t, [...t.acad.ids.filter(x => x !== outPid), pid])) return gmNo(`Limite de ${MAX_IMPORTS} import na academia: ${p.nick} não é residente.`);
    if (out) toList(st, db, out, "dispensa");
    join(st, db, t, p);
    const txt = `${t.name} puxa ${p.nick} para a academia${out ? ` no lugar de ${out.nick}` : ""}.`;
    MK().gmLog(st, t, txt, { pid });
    return { ok: true, msg: txt };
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

  // ---------- Liga de academia (segundo plano) ----------
  // st.fr.acl: uma liga por liga da franquia, fora de st.events, sem motor de rounds, sem VRS, ELO nem notícia.
  // pl guarda só mapas e soma de rating de cada jogador no semestre.
  const aclKey = st => `${st.year}-${st.sem}`;
  // Turno único pelo método do círculo (times ímpares folgam um por rodada).
  function roundRobin(ids) {
    const a = ids.slice(); if (a.length % 2) a.push(null);
    const n = a.length, out = [];
    for (let r = 0; r < n - 1; r++) {
      const list = [];
      for (let i = 0; i < n / 2; i++) { const x = a[i], y = a[n - 1 - i]; if (x && y) list.push(r % 2 ? [y, x] : [x, y]); }
      out.push(list);
      a.splice(1, 0, a.pop());
    }
    return out;
  }
  // Começo do semestre: turno nas semanas 1 a 9 e returno nas 13 a 21.
  function plan(st, db) {
    if (!on(st)) return;
    const lg = {};
    for (const k of LG().lgs(st)) {
      const teams = owners(st, db).filter(t => t.lg === k && t.acad).map(t => t.acad.id);
      if (teams.length < 2) continue;
      const one = roundRobin(teams), n = one.length, w = i => n <= 9 ? i + 1 : 1 + Math.floor(i * 9 / n);
      const sched = [...one, ...one.map(list => list.map(([a, b]) => [b, a]))];
      const wk = [...one.map((_, i) => w(i)), ...one.map((_, i) => 12 + w(i))];
      const tab = Object.fromEntries(teams.map(a => [a, { j: 0, w: 0, l: 0, pts: 0, md: 0 }]));
      lg[k] = { name: `${LG().LEAGUES[k].name} Academy ${st.year}.${st.sem}`, teams, sched, wk, tab, res: [] };
    }
    st.fr.acl = { key: aclKey(st), lg, pl: {}, hist: (st.fr.acl && st.fr.acl.hist) || [] };
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function series(st, db, L, k, rd, a, b) {
    const side = aid => { const t = ownerOf(db, aid); return t ? t.acad.ids.map(pid => db.players[pid]).filter(Boolean) : []; };
    const A = side(a), B = side(b);
    if (!A.length || !B.length) return;   // academia fechada ou vazia no meio do semestre
    const mean = ps => ps.reduce((s, p) => s + E().ovr(p), 0) / ps.length;
    const sA = mean(A), sB = mean(B), mid = (sA + sB) / 2;
    const r = E().rngFrom(E().hashStr(`${st.seedBase}|${st.fr.acl.key}|${k}|${rd}|${a}|${b}`));
    const aw = r() < 1 / (1 + Math.exp(-(sA - sB) / 4)), lose = Math.floor(r() * 12);
    const ma = aw ? 13 : lose, mb = aw ? lose : 13;
    for (const [aid, mine, theirs] of [[a, ma, mb], [b, mb, ma]]) {
      const x = L.tab[aid]; x.j++; x.md += mine - theirs;
      if (mine > theirs) { x.w++; x.pts += 3; } else x.l++;
    }
    for (const [ps, win] of [[A, aw], [B, !aw]]) for (const p of ps) {
      const x = st.fr.acl.pl[p.id] = st.fr.acl.pl[p.id] || [0, 0];
      x[0]++; x[1] = Math.round((x[1] + clamp(1 + (E().ovr(p) - mid) * 0.015 + (win ? 0.1 : -0.1) + (r() - 0.5) * 0.4, 0.2, 2.2)) * 100) / 100;
    }
    L.res.push([a, b, ma, mb, st.week]);
  }
  // Rodadas da semana; fechada a liga, campeão e vice vão para o histórico (28 linhas).
  function week(st, db, w) {
    const C = on(st) && st.fr.acl;
    if (!C || C.key !== aclKey(st)) return;
    for (const k of Object.keys(C.lg)) {
      const L = C.lg[k];
      L.sched.forEach((list, rd) => { if (L.wk[rd] === w) for (const [a, b] of list) series(st, db, L, k, rd, a, b); });
      if (w === Math.max(...L.wk)) {
        const [champ, vice] = table(st, k);
        C.hist.push({ key: C.key, lg: k, champ: champ.id, vice: vice.id });
        if (C.hist.length > 28) C.hist.splice(0, C.hist.length - 28);
      }
    }
  }
  function table(st, k) {
    const L = st.fr && st.fr.acl && st.fr.acl.lg[k];
    if (!L) return [];
    return L.teams.map(id => ({ id, ...L.tab[id] })).sort((x, y) => y.pts - x.pts || y.md - x.md);   // sort estável: ordem de teams
  }
  // Copa: os campeões das ligas do semestre pela ordem do coeficiente e depois os vices pela mesma ordem, até 8.
  function cupField(st, db) {
    const C = on(st) && st.fr.acl;
    if (!C || C.key !== aclKey(st)) return [];
    const h = LG().coefTable(st).map(x => C.hist.find(y => y.key === C.key && y.lg === x.lg)).filter(Boolean);
    return [...h.map(y => y.champ), ...h.map(y => y.vice)].filter(a => ownerOf(db, a)).slice(0, 8);
  }
  const maps = (st, pid) => { const x = st.fr && st.fr.acl && st.fr.acl.key === aclKey(st) && st.fr.acl.pl[pid]; return x ? x[0] : 0; };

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

  return { goldTarget, goldIn, bonus, promote, price, buy, emergency, windowPass, acadUp, acadRelease, acadPull, ACAD_BONUS, on, id, ownerOf, team, open, close, fill, turn, windowOpen, exits, toList, retire, purge, kid, salOf, payroll, importsOk, owners, lists, plan, week, table, cupField, maps,
    SIZE, MAX_IMPORTS, LIST_AGE, FREE_AGE, EXIT_AGE, PROFILE, FLOOR };
})();
if (typeof module !== "undefined") module.exports = CSAcademy;
