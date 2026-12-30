// Cenário franquia: banco de 1 vaga e venda de jogador (e, nas próximas tarefas, as academias).
const { buildWorld, S, E, MK } = require("./world.js");
const base = require("../tests/fixtures/franquia-db.json");
const GM = MK.GM;
const fran = seed => S.newSeason(base, 2027, seed, undefined, { cenario: "franquia" });
const roster = t => [...t.players, ...(t.bench || [])];
const vrsOf = (s, id) => s.vrs && s.vrs.pts[id] != null ? s.vrs.pts[id] : (s.elo[id] || 0);
const saleTxt = /compra .*à venda/;   // venda executada (o anúncio é "põe ... à venda")
const LG = require("../js/core/league.js"), Y = require("../js/core/youth.js"), AC = require("../js/core/academy.js");
const ageOf = (st, p) => st.year - p.born;
// Equipes com vaga na franquia (as que têm academia).
const slotTeams = st => LG.lgs(st).flatMap(lg => st.fr.lg[lg].slots).map(id => st.db.teams[id]).filter(t => t && !t.disbanded && t.active !== false);
const acSum = (db, t) => t.acad.ids.reduce((s, id) => s + ((db.players[id] && db.players[id].asal) || 0), 0);
let SEEN = null;   // ids de jogadores no começo do semestre anterior (processo filho)

// Checagens do começo de cada semestre (depois da semana 0). As próximas tarefas acrescentam aqui.
const CHECKS = [
  (st, db, tag, rep) => {
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || !t.lg || t.disbanded) continue;
      if ((t.bench || []).length > 1) rep.bad.push(`${tag} ${id} com ${t.bench.length} no banco depois da semana 0`);
    }
  },
  // Academias: toda equipe com vaga tem 5, no máximo 1 import, teto de 15%, ninguém de academia num elenco principal.
  (st, db, tag, rep) => {
    if (!AC.on(st)) {
      if (Object.values(db.teams).some(t => t.acad) || Object.values(db.players).some(p => p.acad)) rep.bad.push(`${tag} academia com as academias desligadas`);
      return;
    }
    const own = new Set();
    for (const t of slotTeams(st)) {
      own.add(t.id);
      if (!t.acad || t.acad.ids.length !== 5) { rep.bad.push(`${tag} ${t.id} sem academia de 5 (${t.acad ? t.acad.ids.length : "nenhuma"})`); continue; }
      if (!AC.importsOk(db, t, t.acad.ids)) rep.bad.push(`${tag} ${t.id}: academia com mais de 1 import`);
      if (acSum(db, t) > 0.15 * LG.capOf(st, t.lg) + 1) rep.bad.push(`${tag} ${t.id}: folha da academia ${acSum(db, t)} acima de 15% do teto`);
      for (const id of t.acad.ids) {
        const p = db.players[id];
        if (!p || p.acad !== t.id || p.team) { rep.bad.push(`${tag} ${t.id}: ${id} inconsistente na academia`); continue; }
        if (ageOf(st, p) >= 20 || ageOf(st, p) < 13) rep.bad.push(`${tag} ${t.id}: ${id} com ${ageOf(st, p)} anos na academia`);
      }
    }
    for (const t of Object.values(db.teams)) if (t.acad && !own.has(t.id)) rep.bad.push(`${tag} ${t.id} sem vaga com academia`);
    const roster = new Set(Object.values(db.teams).flatMap(t => [...t.players, ...(t.bench || [])]));
    for (const p of Object.values(db.players)) if (p.acad && (roster.has(p.id) || !db.teams[p.acad].acad || !db.teams[p.acad].acad.ids.includes(p.id))) rep.bad.push(`${tag} ${p.id} de academia num elenco ou fora da lista da academia`);
  },
  // Na franquia com academias, jovem novo só nasce na academia (sem leva nem reposição de aposentado), fora a geração de ouro.
  (st, db, tag, rep) => {
    const ids = Object.keys(db.players);
    if (SEEN && AC.on(st)) for (const id of ids) {
      if (SEEN.has(id)) continue;
      const p = db.players[id], a = ageOf(st, p), h = (p.hist || [])[0];
      if ((a === 16 || a === 17) && h && h.k === "surge" && !p.acad && !p.gold) rep.bad.push(`${tag} jovem novo fora de academia: ${id} (${a} anos)`);
      if (!p.acad || !h || h.k !== "surge") continue;
      const g = (h.s === 2 && h.w >= 26 ? h.y + 1 : h.y) - p.born;   // idade na estreia
      if (p.gold ? g !== 15 && g !== 16 : g !== 14 && g !== 15) rep.bad.push(`${tag} jovem gerado para academia com ${g} anos: ${id}`);
    }
    SEEN = new Set(ids);
  }
];
// Checagens depois de cada semana.
const WEEK_CHECKS = [
  // Depois da semana 26 do 2º semestre: ninguém com 19 ou mais na academia.
  (st, db, rep) => {
    if (st.sem !== 2 || st.week !== 27 || !AC.on(st)) return;
    for (const t of Object.values(db.teams)) if (t.acad) for (const id of t.acad.ids) if (ageOf(st, db.players[id]) >= 19) rep.bad.push(`${st.year}.2 ${t.id}: ${id} com ${ageOf(st, db.players[id])} anos depois da semana 26`);
  }
];

if (process.argv[2] === "--anos") {
  const seed = +process.argv[3], sems = +process.argv[4], opts = JSON.parse(process.argv[5] || "{}");
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", ...opts }), db = st.db;
  if (opts.semSubida) AC.ACAD_BONUS.pot = AC.ACAD_BONUS.sal = -99;
  const rep = { seed, bad: [], vendas: 0, exit: [] }, seen = new Set(), out = new Set(), kids = new Map();
  let lastExit = 0;
  const founders = new Set(Object.keys(db.players));   // a calibração da saída mede só quem entrou depois da fundação
  const week = () => {
    S.advanceWeek(st, db);
    for (const c of WEEK_CHECKS) c(st, db, rep);
    for (const p of Object.values(db.players)) if (p.acad) kids.set(p.id, p);
    if (st.sem === 2 && st.week === 27) lastExit = st.year;
    for (const p of Object.values(db.players)) if (p.yl && p.yl.k === "19" && !out.has(p.id)) { out.add(p.id); if (!founders.has(p.id) && !p.gold && p.gen) rep.exit.push(E.ovr(p)); }
    for (const f of st.mkt.feed) if (f.k === "venda" && saleTxt.test(f.txt) && !seen.has(f.y + f.txt)) { seen.add(f.y + f.txt); rep.vendas++; }
  };
  let sem = st.sem, n = 0;
  week();   // semana 0 da estreia
  SEEN = new Set(Object.keys(db.players));
  while (n < sems) {
    week();
    if (st.sem === sem) continue;
    week();   // semana 0
    sem = st.sem; n++;
    for (const c of CHECKS) c(st, db, `${st.year}.${st.sem}`, rep);
  }
  // Subida e compra: a partir dos 16, só nas semanas 26, 27 e 0 (menos a emergência) e nunca para o VPC.
  const moved = h => h.k === "academia" || h.k === "compra-academia", slot = new Set(slotTeams(st).map(t => t.id));
  let chegou = 0, subiu = 0, antes = 0;
  for (const p of kids.values()) {
    const H = (p.hist || []).filter(moved);
    for (const h of H) {
      if (h.y - p.born < 16) rep.bad.push(`${p.id} subiu com ${h.y - p.born} anos`);
      if (!h.em && h.w !== 26 && h.w !== 0) rep.bad.push(`${p.id} ${h.k} na semana ${h.w}`);
      if (h.k === "compra-academia" && h.y === st.year && h.s === st.sem && !slot.has(h.to)) rep.bad.push(`${p.id} comprado por ${h.to}, sem vaga na franquia`);   // compra deste semestre: o comprador ainda tem vaga
    }
    if (p.born + 19 > lastExit) continue;
    chegou++; if (H.length) subiu++; if (H.some(h => h.y - p.born < 19)) antes++;
  }
  rep.share = { chegou, subiu, antes, compras: [...kids.values()].filter(p => (p.hist || []).some(h => h.k === "compra-academia")).length };
  rep.bad = rep.bad.slice(0, 20);
  rep.gold = (st.mkt.gold || []).length;
  console.log(JSON.stringify(rep));
  process.exit(0);
}

const run = (seed, sems, opts) => new Promise(res => {
  const c = require("child_process").spawn(process.execPath, [__filename, "--anos", String(seed), String(sems), JSON.stringify(opts || {})]);
  let out = ""; c.stdout.on("data", d => { out += d; }); c.stderr.on("data", d => process.stderr.write(d));
  c.on("close", () => { try { res(JSON.parse(out.trim().split("\n").pop())); } catch (e) { res({ seed, bad: ["filho falhou: " + out.slice(-300)], vendas: 0 }); } });
});

let fail = 0; const ok = (c, m) => { if (!c) { console.log("  FALHOU: " + m); fail++; } };
const step = (name, f) => { try { f(); } catch (e) { ok(false, `${name}: ${e.stack.split("\n").slice(0, 3).join(" ")}`); } };
const anos = run(3, 8), semAcad = run(3, 4, { acad: false }), cal = [run(3, 16, { semSubida: 1 }), run(7, 16, { semSubida: 1 })], subida = [run(3, 10), run(7, 10)], longo = run(3, 20);

// Avança até a semana 1 (ou a semana pedida) do semestre atual.
const to = (st, w) => { while (st.week !== w) S.advanceWeek(st, st.db); };
const nextSem = st => { const k = `${st.year}.${st.sem}`; while (`${st.year}.${st.sem}` === k) S.advanceWeek(st, st.db); to(st, 1); };
// Equipe de franquia da IA com 5 titulares.
const aiTeam = (st, not = []) => st.teams.map(id => st.db.teams[id]).find(t => t.lg && t.slot && t.players.length === 5 && !not.includes(t.id) && !GM.isManaged(st, t.id));
// Põe um livre no banco da equipe, com contrato longo.
function addBench(st, t, p, sal = 10000) {
  p.team = t.id; p.bench = true; p.benchSince = MK.si(st); delete p.faSince;
  p.ct = { team: t.id, sal, end: MK.si(st) + 4, since: MK.si(st) - 1 };
  t.bench = [...(t.bench || []), p.id];
  return p;
}
const frees = st => Object.values(st.db.players).filter(p => MK.isFree(st, p) && st.year - p.born >= 18 && st.year - p.born <= 27).sort((a, b) => E.ovr(b) - E.ovr(a));

step("benchMax", () => {
  const f = fran(3);
  ok(MK.benchMax(f) === 1, `benchMax na franquia ${MK.benchMax(f)}`);
  ok(f.rules && f.rules.world.bench === 1, "franquia nova grava rules.world.bench = 1");
  const open = S.newSeason(buildWorld(), 2027, 1);
  ok(MK.benchMax(open) === 3, `benchMax no modo aberto ${MK.benchMax(open)}`);
  ok(!open.rules, "modo aberto segue sem st.rules");
});

step("askPrice com desconto", () => {
  const st = fran(3); to(st, 2);
  const db = st.db, pct = MK.boardPct(st, db, { rv: vrsOf }), t = aiTeam(st);
  for (const id of t.players) {
    const p = db.players[id], a = MK.askPrice(st, db, p, pct);
    p.sale = { si: MK.si(st), k: "gestor" };
    const b = MK.askPrice(st, db, p, pct); delete p.sale;
    ok(b === Math.round(a * 0.9 / 1000) * 1000, `askPrice de ${p.nick} à venda ${b}, sem venda ${a}`);
  }
});

step("toBench com banco cheio", () => {
  const st = fran(3); to(st, 2);
  const db = st.db, t = aiTeam(st);
  t.bench = []; addBench(st, t, frees(st)[0]);
  const out = db.players[t.players[0]], before = roster(t).length;
  MK.toBench(st, db, t, out);
  ok(roster(t).length === before && t.bench.length === 2, `toBench não dispensa na hora (banco ${t.bench.length})`);
  ok(out.sale && out.sale.k === "excesso", `quem desceu fica à venda por excesso ${JSON.stringify(out.sale)}`);
});

step("banco no meio do semestre", () => {
  const st = fran(3); to(st, 5);
  const db = st.db, t = aiTeam(st), LG = require("../js/core/league.js");
  t.bench = []; t.budget = 5e8;
  const imports = frees(st).filter(p => !LG.resident(p, t.lg));
  // 2 imports entre 4 titulares: o 3º assina para o banco.
  for (const id of t.players.slice(0, 5)) { const p = db.players[id]; t.players = t.players.filter(x => x !== id); p.team = null; p.ct = null; p.faSince = MK.si(st); }
  // sem faixa de idade: o titular pode ter subido da academia com 16
  const home = Object.values(db.players).filter(p => MK.isFree(st, p) && LG.resident(p, t.lg)).sort((a, b) => E.ovr(a) - E.ovr(b)).slice(0, 2), pct = MK.boardPct(st, db, { rv: vrsOf });
  for (const p of [...imports.slice(0, 2), ...home]) MK.sign(st, db, t, p, 0, "livre", pct);
  ok(t.players.length === 4 && !t.bench.length, `montagem: 4 titulares, ${t.players.length} e banco ${t.bench.length}`);
  const r1 = imports[2], r2 = imports[3];
  MK.sign(st, db, t, r1, 0, "livre", pct);
  ok(t.bench.length === 1 && !r1.sale, "1º reserva por limite de imports não vai à venda");
  MK.sign(st, db, t, r2, 0, "livre", pct);
  ok(t.bench.length === 2 && r2.sale && r2.sale.k === "excesso", `2º reserva fica à venda ${JSON.stringify(r2.sale)}`);
  ok(st.mkt.feed.some(f => f.k === "venda" && f.pid === r2.id), "anúncio no feed");
  nextSem(st);
  ok((t.bench || []).length <= 1, `semana 1 do semestre seguinte com ${(t.bench || []).length} no banco`);
});

step("venda pelo gestor", () => {
  const st = fran(3); to(st, 2);
  const db = st.db, t = aiTeam(st);
  GM.setTeam(st, db, t.id, "teste", true);
  t.budget = 5e8;
  const best = [...t.players].map(id => db.players[id]).sort((a, b) => E.ovr(b) - E.ovr(a));
  const p = best[0];
  let r = GM.sell(st, db, t.id, p.id, true, S.CTX);
  ok(r.ok && p.sale && p.sale.k === "gestor", `GM.sell liga a venda ${r.msg}`);
  r = GM.sell(st, db, t.id, p.id, false, S.CTX);
  ok(r.ok && !p.sale, `GM.sell desliga a venda ${r.msg}`);
  ok(!GM.sell(st, db, t.id, frees(st)[0].id, true, S.CTX).ok, "não vende quem não é do elenco");
  const open = S.newSeason(buildWorld(), 2027, 1), ot = open.db.teams[open.teams[0]];
  GM.setTeam(open, open.db, ot.id, "teste", true);
  ok(!GM.sell(open, open.db, ot.id, ot.players[0], true, S.CTX).ok, "sem venda no modo aberto");
  // um ano com jogadores à venda: ao menos uma proposta com 10% de desconto
  const k0 = st.year * 2 + st.sem, seen = new Set(); let hit = null;
  while (st.year * 2 + st.sem < k0 + 2 && !hit) {
    for (const id of t.players) if (!db.players[id].sale) GM.sell(st, db, t.id, id, true, S.CTX);
    S.advanceWeek(st, db);
    for (const o of (st.gm.inbox || [])) {
      if (o.to !== t.id || seen.has(o.id)) continue; seen.add(o.id);
      const c = db.players[o.pid];
      if (o.kind !== "proposta" || !c.sale) continue;
      const want = Math.round(MK.value(st, db, c, MK.boardPct(st, db, { rv: vrsOf })) * 0.9 / 1000) * 1000;
      ok(o.fee === want, `proposta por ${c.nick}: ${o.fee}, esperado ${want}`);
      hit = o;
    }
  }
  ok(hit, "jogador à venda de equipe gerida recebe proposta em 1 ano");
});

// Anunciado com a janela já aberta (semana 27 ou semana 0): a proposta chega antes do prazo do banco.
step("venda com a janela aberta", () => {
  for (const when of ["27", "0", "antes"]) {
    const st = fran(3); to(st, when === "antes" ? 20 : 26);
    const db = st.db, t = aiTeam(st);
    GM.setTeam(st, db, t.id, "teste", true);
    t.budget = 5e8;
    if (when === "antes") for (const id of t.players) GM.sell(st, db, t.id, id, true, S.CTX);
    to(st, when === "0" || when === "antes" ? 0 : 27);
    const S0 = st.year * 2 + st.sem - 1;
    if (when !== "antes") for (const id of [...t.players, ...(t.bench || [])]) GM.sell(st, db, t.id, id, true, S.CTX);
    const offers = () => (st.gm.inbox || []).filter(o => o.to === t.id && o.si === S0 && o.status === "pendente");
    const list = offers();
    ok(list.length > 0, `semana ${when}: proposta antes do prazo (${list.length})`);
    ok(new Set(list.map(o => o.id)).size === list.length, `semana ${when}: sem proposta repetida`);
    for (const id of t.players) { GM.sell(st, db, t.id, id, false, S.CTX); GM.sell(st, db, t.id, id, true, S.CTX); }
    ok(new Set(offers().map(o => o.id)).size === offers().length, `semana ${when}: tirar e pôr à venda não repete`);
    if (when === "0") { to(st, 1); ok(!(st.gm.inbox || []).some(o => o.status === "pendente"), "propostas da semana 0 acabam com ela"); }
  }
});

step("proposta sem resposta no prazo", () => {
  const st = fran(3); to(st, 26);
  const db = st.db, t = aiTeam(st);
  GM.setTeam(st, db, t.id, "teste", true);
  to(st, 0);
  t.budget = 5e8;
  const p = t.players.map(id => db.players[id]).sort((a, b) => E.ovr(b) - E.ovr(a))[0];
  t.players = t.players.filter(x => x !== p.id);
  t.bench = []; p.bench = true; t.bench.push(p.id);
  addBench(st, t, frees(st)[40]);
  GM.sell(st, db, t.id, p.id, true, S.CTX);
  const offers = (st.gm.inbox || []).filter(o => o.pid === p.id && o.status === "pendente");
  ok(offers.length > 0, `montagem: ${p.nick} recebe proposta`);
  to(st, 1);
  const sold = offers.find(o => o.status === "aceita");
  ok(sold && p.team === sold.from, `${p.nick} vendido no prazo (${p.team}, ${offers.map(o => o.status).join()})`);
  ok(!t.ledger.some(l => l.txt === `Rescisão de ${p.nick}`), "sem rescisão");
  ok(sold && t.ledger.some(l => l.txt === `Venda de ${p.nick}` && l.amt === sold.fee), "o dinheiro da venda entra no caixa");
  ok((t.bench || []).length <= 1, `gerida com ${(t.bench || []).length} no banco`);
});

step("marca de excesso cai no meio do semestre", () => {
  const st = fran(3); to(st, 5);
  const db = st.db, t = aiTeam(st);
  t.bench = []; t.budget = 5e8;
  const p = addBench(st, t, frees(st)[0]); p.sale = { si: MK.si(st), k: "excesso" };
  S.advanceWeek(st, db);
  ok(!p.sale, "reserva dentro do limite sai da venda");
});

step("gerida não contrata jovem de academia como livre", () => {
  const st = fran(3); to(st, 10);
  const db = st.db, gm = aiTeam(st), other = aiTeam(st, [gm.id]);
  GM.setTeam(st, db, gm.id, "teste", true);
  const kid = db.players[other.acad.ids[0]], n0 = other.acad.ids.length;
  const r = GM.offer(st, db, gm.id, kid.id, { sal: 1000, len: 2 }, S.CTX);
  ok(r && !r.ok && other.acad.ids.length === n0 && !gm.players.includes(kid.id), `proposta por jovem de academia recusada (${r && r.msg})`);
});

step("academia fechada mantém o nome no histórico", () => {
  const db = { teams: { big: { id: "big", name: "BIG", tag: "BIG" } } };
  ok((AC.team(db, "big~ac") || {}).name === "BIG Academy", "visão de academia fechada usa o nome da org");
});

step("save antigo de banco", () => {
  const st = fran(3); to(st, 10);
  const db = st.db, ai = aiTeam(st), gm = aiTeam(st, [ai.id]);
  GM.setTeam(st, db, gm.id, "teste", true);
  delete st.rules;   // save de antes: sem regra de banco
  const fa = frees(st);
  ai.bench = []; gm.bench = [];
  ai.budget = gm.budget = 5e8;
  const A = [0, 1, 2].map(i => addBench(st, ai, fa[i * 12]));
  const G = [0, 1, 2].map(i => addBench(st, gm, fa[i * 12 + 1], 10000 * (i + 1)));
  const pct = MK.boardPct(st, db, { rv: vrsOf }), top = [...A].sort((a, b) => MK.value(st, db, b, pct) - MK.value(st, db, a, pct))[0];
  nextSem(st);
  ok((ai.bench || []).length <= 1, `IA com ${(ai.bench || []).length} no banco na semana 1`);
  ok((gm.bench || []).length <= 1, `gerida com ${(gm.bench || []).length} no banco na semana 1`);
  ok(roster(ai).includes(top.id), `IA ficou com o reserva de maior valor (${top.nick})`);
  ok(!roster(gm).includes(G[2].id), "gerida perdeu o reserva de maior salário");
});

// ---------- Academias ----------
step("franquia nova com academias", () => {
  const st = fran(3), db = st.db, own = slotTeams(st);
  ok(st.fr.acad && st.fr.acad.v === 1, `st.fr.acad ligado ${JSON.stringify(st.fr.acad)}`);
  ok(own.length >= 50, `equipes com vaga ${own.length}`);
  for (const t of own) {
    ok(t.acad && t.acad.id === `${t.id}~ac` && t.acad.ids.length === 5, `${t.id}: academia de 5 (${t.acad ? t.acad.ids.length : "nenhuma"})`);
    if (!t.acad) continue;
    for (const id of t.acad.ids) { const p = db.players[id]; ok(p && p.acad === t.id && p.team === null, `${t.id}: ${id} (acad ${p && p.acad}, team ${p && p.team})`); }
    ok(t.acad.ids.map(id => ageOf(st, db.players[id])).sort().join() === "14,15,16,17,18", `${t.id}: fundação com idades de 14 a 18 (${t.acad.ids.map(id => ageOf(st, db.players[id])).join()})`);
    ok(AC.importsOk(db, t, t.acad.ids), `${t.id}: no máximo 1 import`);
    ok(acSum(db, t) > 0 && acSum(db, t) <= 0.15 * LG.capOf(st, t.lg), `${t.id}: folha da academia ${acSum(db, t)}, teto ${LG.capOf(st, t.lg)}`);
  }
  for (const t of Object.values(db.teams)) if (!t.slot) ok(!t.acad, `${t.id} sem vaga com academia`);
  const t = own[0], v = AC.team(db, t.acad.id);
  ok(v && v.name === `${t.name} Academy` && v.tag === `${t.tag}A` && v.acadOf === t.id && v.lg === t.lg && v.players.length === 5, `visão da academia ${JSON.stringify(v && { ...v, maps: undefined })}`);
  ok(AC.id(t.id) === t.acad.id && AC.ownerOf(db, t.acad.id) === t && AC.ownerOf(db, t.acad.ids[0]) === t, "ownerOf por academia e por jogador");
  ok(AC.ownerOf(db, frees(st)[0].id) === null && AC.team(db, "nada~ac") === null, "ownerOf de quem não é de academia");
  to(st, 1);
  for (const x of slotTeams(st)) for (const id of x.acad.ids) ok(!db.players[id].team, `semana 0 não contrata ${id} da academia`);
  ok(MK.payroll(db, t) === [...t.players, ...(t.bench || [])].reduce((s, id) => s + db.players[id].ct.sal, 0), "academia fora da folha do time principal");
});

step("país do jovem", () => {
  const st = fran(3), db = st.db;
  const fur = slotTeams(st).find(t => t.tag === "FUR");
  const reg = slotTeams(st).find(t => MK.recruitOf(db, { ...t }).scope === "region");
  ok(fur && reg, `FURIA (${!!fur}) e org de perfil região (${!!reg})`);
  for (const [t, k] of [[fur, "country"], [reg, "region"]]) {
    if (!t) continue;
    const keep = t.acad.ids; t.acad.ids = [];
    const kids = []; for (let i = 0; i < 200; i++) kids.push(AC.kid(st, db, t));
    t.acad.ids = keep;
    const R = t.home || t.region;
    if (k === "country") { const n = kids.filter(p => p.country === "BR").length; ok(n >= 120, `FURIA: ${n} de 200 do Brasil`); }
    else ok(kids.every(p => Y.ORIGINS[R][p.country] != null || LG.homeCC(t.lg, null) === p.country), `${t.id}: todos da região (${[...new Set(kids.map(p => p.country))].join(",")})`);
    ok(kids.every(p => [14, 15].includes(ageOf(st, p)) && !p.team && !p.acad), "jovens gerados com 14 ou 15, sem equipe");
    for (const p of kids) AC.purge(st, db, p.id);
  }
});

step("MK.isFree e a lista", () => {
  const st = fran(3), db = st.db, own = slotTeams(st), t = own[0], p = db.players[t.acad.ids[0]];
  ok(!MK.isFree(st, p), "jogador de academia não é livre");
  AC.toList(st, db, p, "teste");
  ok(p.yl && p.yl.reg === (t.home || t.region) && p.yl.si === MK.si(st) && p.faSince === MK.si(st) && !p.acad && !t.acad.ids.includes(p.id), `lista ${JSON.stringify(p.yl)}`);
  p.born = st.year - 15; ok(!MK.isFree(st, p), "15 anos na lista não é livre");
  p.born = st.year - 16; ok(MK.isFree(st, p), "16 anos na lista é livre");
  p.born = st.year - 15;
  // tentações: o jovem da lista e um de academia viram craques
  const q = db.players[own[1].acad.ids[0]];
  for (const x of [p, q]) x.attrs = require("../js/core/engine.js").genAttrs(90, x.role, x.igl, "teste|" + x.id);
  to(st, 1);
  ok(!p.team && !q.team, `pré-temporada não contrata quem não é livre (${p.team}, ${q.team})`);
  to(st, 5);
  const ai = aiTeam(st), out = db.players[ai.players[0]];
  ai.players = ai.players.filter(x => x !== out.id); out.team = null; out.ct = null; out.faSince = MK.si(st);
  MK.fillTeam(st, db, ai.id, S.CTX);
  ok(!p.team && !q.team && ai.players.every(id => MK.isFree(st, db.players[id]) || db.players[id].team === ai.id), "fillGap não contrata quem não é livre");
});

step("lista: puxada antes de gerar", () => {
  const st = fran(3), db = st.db, own = slotTeams(st), t = own[0], reg = t.home || t.region;
  const other = own.find(x => x !== t && (x.home || x.region) === reg && x.acad.ids.some(id => LG.resident(db.players[id], t.lg)));
  const k = db.players[other.acad.ids.find(id => LG.resident(db.players[id], t.lg))];
  AC.toList(st, db, k, "teste"); k.born = st.year - 15;
  AC.purge(st, db, t.acad.ids[0]);
  const n0 = Object.keys(db.players).length, got = AC.fill(st, db, t);
  ok(got === 1 && t.acad.ids.includes(k.id) && k.acad === t.id && !k.yl, `academia puxa da lista (${got}, ${t.acad.ids.includes(k.id)})`);
  ok(Object.keys(db.players).length === n0, "nenhum jovem gerado");
  const n1 = Object.keys(db.players).length;
  ok(AC.fill(st, db, other) === 1 && Object.keys(db.players).length === n1 + 1 && other.acad.ids.length === 5, "lista vazia: gera um jovem");
  const q = db.players[other.acad.ids[0]];
  AC.toList(st, db, q, "teste"); q.born = st.year - 16;
  const vpc = st.teams.map(id => db.teams[id]).find(x => x && x.lg && !x.slot && x.active !== false && !x.disbanded);
  ok(vpc && !vpc.acad, "equipe do VPC sem academia");
  MK.sign(st, db, vpc, q, 0, "livre", MK.boardPct(st, db, { rv: vrsOf }));
  ok(q.team === vpc.id && !q.yl && !q.acad, "equipe do VPC contrata o jovem de 16 da lista como livre");
});

step("fechamento da academia", () => {
  const st = fran(3); to(st, 27);
  const db = st.db, t = aiTeam(st), ids = t.acad.ids.slice(), S0 = MK.si(st);
  t.budget = -1e8;   // caixa negativo: vende a vaga (t.crisis é sobrescrito pelo entrosamento, chem.js)
  S.advanceWeek(st, db);   // virada
  ok(!t.slot, `${t.id} vendeu a vaga`);
  ok(!t.acad, "a academia some");
  ok(ids.every(id => { const p = db.players[id]; return p && (p.acad ? p.acad !== t.id : p.yl && p.yl.reg === (t.home || t.region) && p.faSince === S0); }), `os 5 vão para a lista ou para outra academia ${JSON.stringify(ids.map(id => db.players[id] && [db.players[id].acad, db.players[id].yl, db.players[id].faSince]))}`);
});

step("residência na academia", () => {
  const st = fran(3), db = st.db, t = slotTeams(st)[0], p = db.players[t.acad.ids[0]];
  to(st, 27);
  ok(((p.res || {})[t.lg] || 0) === 1, `semestre de academia soma residência (${JSON.stringify(p.res)})`);
  to(st, 1);
  ok(((p.res || {})[t.lg] || 0) === 1, `uma vez por semestre (${JSON.stringify(p.res)})`);
  p.country = ["BR", "DE", "CN"].find(c => !LG.resident({ country: c }, t.lg));
  ok(!LG.resident(p, t.lg), "estrangeiro com 1 semestre não é residente");
  p.res[t.lg] = 6; p.resAge[t.lg] = 15;
  ok(LG.resident(p, t.lg), "6 semestres chegando com 15: residente");
});

step("aposentadoria e exclusão do save", () => {
  const st = fran(3); to(st, 1);
  const db = st.db, own = slotTeams(st), [a, b] = own[0].acad.ids.map(id => db.players[id]);
  AC.toList(st, db, a, "teste"); AC.toList(st, db, b, "teste"); b.pro = 1;
  for (const k of ["pstats", "pev", "tmaps", "career"]) st[k][a.id] = { x: 1 };
  st.fr.acl = { pl: { [a.id]: { m: 1 } } };
  ok(AC.retire(st, db, a) === true && !db.players[a.id], "nunca jogou: sai do save");
  ok(["pstats", "pev", "tmaps", "career"].every(k => !(a.id in st[k])) && !(a.id in st.fr.acl.pl), "e os registros dele");
  ok(AC.retire(st, db, b) === false && db.players[b.id], "quem jogou fica");
  delete st.fr.acl;
  AC.fill(st, db, own[0]);
  const kids = own.slice(1, 17).map(t => db.players[t.acad.ids[0]]);
  kids.forEach((k, i) => { AC.toList(st, db, k, "teste"); k.born = st.year - 19; k.faSince = MK.si(st) - 6; if (i % 2) k.pro = 1; });
  to(st, 27);
  const gone = kids.filter(k => !db.players[k.id]), ret = kids.filter(k => db.players[k.id] && k.ret);
  ok(gone.length >= 1 && gone.every(k => !k.pro), `regra dos livres apaga quem nunca jogou (${gone.length})`);
  ok(ret.length >= 1 && ret.every(k => k.pro), `quem jogou vira aposentado (${ret.length})`);
  ok(Object.values(db.teams).every(t => !t.acad || t.acad.ids.every(id => db.players[id])), "academias sem jogador apagado");
});

step("save antigo de academia", () => {
  // save do 2º semestre, semana 10: já tem a leva de jovens livres da janela do 1º
  const st0 = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", acad: false }); nextSem(st0); to(st0, 10);
  ok(st0.fr.acad === false && !Object.values(st0.db.teams).some(t => t.acad), "acad: false sem academias");
  delete st0.fr.acad;
  const st = JSON.parse(JSON.stringify(st0)); S.ensureWorld(st, base);
  const db = st.db, young = Object.values(db.players).filter(p => !p.team && !p.ret && ageOf(st, p) <= 17).map(p => p.id);
  ok(young.length > 0, `jovens livres de antes (${young.length})`);
  ok(!AC.on(st), "save antigo sem academias até a virada");
  nextSem(st);
  ok(st.fr.acad && st.fr.acad.v === 1, `virada liga as academias ${JSON.stringify(st.fr.acad)}`);
  for (const t of slotTeams(st)) ok(t.acad && t.acad.ids.length === 5, `${t.id}: academia de 5 depois da virada`);
  const upped = t => Object.values(db.players).some(p => (p.hist || []).some(h => h.k === "academia" && h.to === t.id));   // ou já subiu na semana 0
  ok(slotTeams(st).every(t => t.acad && (t.acad.ids.some(id => ageOf(st, db.players[id]) >= 16) || upped(t))), "save antigo: academias com idades espalhadas (alguém com 16 ou mais)");
  for (const id of young) { const p = db.players[id]; if (p && !p.ret && !p.team) ok(!p.acad && !p.yl && MK.isFree(st, p), `${id} segue livre`); }
});

step("save antigo completo", () => {
  const st0 = S.newSeason(base, 2027, 7, undefined, { cenario: "franquia", acad: false });
  for (let i = 0; i < 3; i++) nextSem(st0);
  to(st0, 10);
  const d0 = st0.db, ai = aiTeam(st0), gm = aiTeam(st0, [ai.id]);
  GM.setTeam(st0, d0, gm.id, "teste", true);
  delete st0.rules; gm.budget = 5e8; gm.bench = [];
  const fa = frees(st0);
  for (const i of [0, 1, 2]) addBench(st0, gm, fa[i * 12]);
  MK.goldenGeneration(st0, d0, MK.gmPct(st0, d0), S.CTX, { force: true, cc: "BR" });
  const gold = Object.values(d0.players).filter(p => p.gold && !p.team);
  ok(gold.length >= 5, `geração de ouro livre (${gold.length})`);
  const kids = fa.slice(40, 44); kids.forEach((p, i) => { p.born = st0.year - 16 - i % 2; });
  ok(kids.every(p => !p.team && !p.ret), "jovens livres de 16 e 17");
  delete st0.fr.acad;
  for (const p of Object.values(d0.players)) { delete p.pro; delete p.sale; }
  const st = JSON.parse(JSON.stringify(st0)); S.ensureWorld(st, base);
  const db = st.db, before = Object.keys(db.players), listed = new Set(), bad = [];
  let opened = 0;
  for (let sem = 1; sem <= 4; sem++) {
    const k = `${st.year}.${st.sem}`;
    while (`${st.year}.${st.sem}` === k) {
      S.advanceWeek(st, db);
      for (const p of Object.values(db.players)) if (p.yl) listed.add(p.id);
    }
    to(st, 1);
    if (AC.on(st) && !opened) opened = sem;
    for (const id of st.teams) { const t = db.teams[id]; if (t && t.lg && !t.disbanded && (t.bench || []).length > 1) bad.push(`${st.year}.${st.sem} ${id}: ${t.bench.length} no banco`); }
    if (sem > 1) continue;
    for (const t of slotTeams(st)) ok(t.acad && t.acad.ids.length === 5, `${t.id}: academia de 5 na 1ª virada`);
    ok(st.fr.acl && st.fr.acl.key === `${st.year}-${st.sem}` && Object.keys(st.fr.acl.lg).length === LG.lgs(st).length, "liga de academia no semestre seguinte");
    ok(st.events.some(e => e.tier === "acad"), "copa das academias no semestre seguinte");
  }
  ok(opened === 1, `academias abertas na 1ª virada (${opened})`);
  ok(!bad.length, bad.slice(0, 5).join("; "));
  const gone = before.filter(id => !db.players[id] && !listed.has(id));
  ok(!gone.length, `jogadores de antes apagados sem passar pela lista: ${gone.slice(0, 5)}`);
});

step("liga de academia em segundo plano", () => {
  const st = fran(3), db = st.db, key = `${st.year}-${st.sem}`, on = LG.lgs(st);
  const C = st.fr.acl;
  ok(C && C.key === key && on.every(lg => C.lg[lg]) && Object.keys(C.lg).length === on.length, `uma liga por liga ativa (${C && Object.keys(C.lg)})`);
  for (const lg of on) {
    const L = C.lg[lg], n = L.teams.length, want = st.fr.lg[lg].slots.filter(id => db.teams[id].acad).map(AC.id);
    ok(L.name === `${LG.LEAGUES[lg].name} Academy ${st.year}.${st.sem}`, `nome ${L.name}`);
    ok(JSON.stringify([...L.teams].sort()) === JSON.stringify(want.sort()), `${lg}: academias das equipes com vaga`);
    const half = L.sched.length / 2, pairs = L.sched.flatMap(l => l.map(([a, b]) => a + "|" + b));
    ok(pairs.length === n * (n - 1) && new Set(pairs).size === pairs.length, `${lg}: turno e returno (${pairs.length} de ${n})`);
    ok(L.wk.every((w, i) => i < half ? w >= 1 && w <= 9 : w >= 13 && w <= 21), `${lg}: semanas ${L.wk}`);
  }
  to(st, 22);
  for (const lg of on) {
    const L = st.fr.acl.lg[lg], n = L.teams.length, T = AC.table(st, lg);
    ok(L.res.length === n * (n - 1), `${lg}: ${L.res.length} séries jogadas`);
    ok(L.res.every(s => s.length === 5 && Math.max(s[2], s[3]) === 13 && Math.min(s[2], s[3]) < 12), `${lg}: placares MD1`);
    ok(T.length === n && T.every((x, i) => x.j === 2 * (n - 1) && x.pts === 3 * x.w && (!i || T[i - 1].pts > x.pts || (T[i - 1].pts === x.pts && T[i - 1].md >= x.md))), `${lg}: tabela ordenada`);
    const h = st.fr.acl.hist.find(x => x.lg === lg && x.key === key);
    ok(h && h.champ === T[0].id && h.vice === T[1].id, `${lg}: campeão no histórico`);
  }
  for (const t of slotTeams(st)) for (const id of t.acad.ids) {
    const x = st.fr.acl.pl[id];
    ok(x && x.length === 2 && x[0] === AC.maps(st, id) && x[0] > 0 && x[1] / x[0] >= 0.2 && x[1] / x[0] <= 2.2, `${id}: mapas e rating ${JSON.stringify(x)}`);
  }
  ok(!JSON.stringify(st.events).includes("~ac"), "nada em st.events com academia");
  for (const [k, v] of [["elo", st.elo], ["vrs", st.vrs && st.vrs.pts], ["pstats", st.pstats], ["titles", st.titles]]) ok(!JSON.stringify(v || {}).includes("~ac"), `sem academia em ${k}`);
  const news = JSON.stringify([st.news, st.mkt.feed]);
  ok(!/Academy (EPL|20\d\d)|(EPL|VLCS|SPL|NMCS|CBCS|CSPL|PPL) Academy|~ac/.test(news), "nenhuma notícia da academia");
});

// Copa das academias: um semestre completo na pirâmide (seed 3) e no clássico.
const cupOf = st => st.events.find(e => e.tier === "acad");
step("copa das academias", () => {
  const st = fran(3); to(st, 22);
  const db = st.db, champs = st.fr.acl.hist.filter(h => h.key === st.fr.acl.key), lead = LG.coefTable(st)[0].lg;
  const want = [...champs.map(h => h.champ), champs.find(h => h.lg === lead).vice];
  S.advanceWeek(st, db);
  const e = cupOf(st);
  ok(e && e.teams.length === 8 && want.every(a => e.teams.includes(a)), `copa com os 7 campeões e o vice da 1ª: ${e && e.teams}`);
  const coef = JSON.stringify(LG.coefTable(st));
  S.advanceWeek(st, db);
  ok(e.status === "done" && AC.ownerOf(db, e.winner) && e.mvp, `copa decidida (${e.status}, ${e.winner})`);
  const ps = Object.values(e.pstats);
  ok(ps.length >= 40 && ps.every(x => x.maps && x.s.rp > 0 && x.team.endsWith("~ac")), "estatística completa da copa");
  ok(JSON.stringify(LG.coefTable(st)) === coef, "coeficiente igual antes e depois");
  for (const [k, v] of [["elo", st.elo], ["vrs", st.vrs.pts], ["pstats", st.pstats], ["titles", st.titles], ["earnings", st.earnings]]) ok(!JSON.stringify(v).includes("~ac"), `sem academia em ${k}`);
  const own = AC.ownerOf(db, e.winner);
  ok(own.ledger.some(x => JSON.stringify(x).includes("Valve Academy League")), "prêmio no caixa da dona");
  ok((st.titles[own.id] || []).some(x => x.tier === "acad"), "título na dona");
  for (const pid of Object.keys(e.pstats)) {
    ok(db.players[pid].pro, `${pid} sem p.pro`);
    ok(!(st.career[pid] || {}).titles && !(st.honors[pid] || []).some(h => h.tier === "acad"), `${pid} ganhou título de carreira ou honraria`);
  }
  const name = AC.team(db, e.winner).name, feed = JSON.stringify([st.news, st.mkt.feed]);
  ok(feed.includes(`${name} é campeã de Valve Academy League`), "notícia do campeão da copa");
  const rest = JSON.stringify([st.press, st.story, st.hl.log, st.hl.ser]);
  ok(!rest.includes("~ac") && !rest.includes("Valve Academy League"), "sem pauta, lance ou sequência da copa");
  ok(e.series.every(c => !c.hl && S.rebuildSeries(st, db, c).matchesStored), "séries da copa reconstruídas");
});
step("copa das academias no clássico", () => {
  const st = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }); to(st, 23);
  const e = cupOf(st), champs = st.fr.acl.hist.filter(h => h.key === st.fr.acl.key).map(h => h.champ);
  ok(champs.length === 8 && e.teams.length === 8 && champs.every(a => e.teams.includes(a)), `8 campeões (${champs.length})`);
});

// Franquia na semana 27, com uma equipe de franquia gerida (ou não).
const win27 = seed => { const st = fran(seed); to(st, 1); to(st, 27); return st; };
const managed = st => { const t = aiTeam(st); GM.setTeam(st, st.db, t.id, "Teste", true); return t; };
const kidsOf = (st, t) => t.acad.ids.map(id => st.db.players[id]);
const age = (st, p, a) => { p.born = st.year - a; return p; };
const ctx = { news() {}, provisional() {} };

step("compra de jovem de academia", () => {
  const st = win27(3), db = st.db, t = managed(st), o = aiTeam(st, [t.id]), p = age(st, kidsOf(st, o)[0], 17);
  t.budget = 3e7; t.tb = 3e7; st.fr.lg[t.lg].money = 3;
  for (const id of t.players.slice(0, 2)) GM.release(st, db, t.id, id, ctx);
  const pct = MK.boardPct(st, db, { rv: vrsOf }), fee = AC.price(st, db, p, pct), before = o.ledger.length;
  const x = GM.filter(st, db, t.id, { q: p.nick }).find(y => y.pid === p.id);
  ok(x && x.acad === o.id && x.fee > 0, `jovem aparece no mercado ${JSON.stringify(x)}`);
  const low = GM.offer(st, db, t.id, p.id, { sal: 1000, fee: 0 }, ctx);
  ok(!low.ok && low.counter === fee, `sem taxa: ${low.msg}`);
  let r;
  for (let i = 0; i < 3; i++) { r = GM.offer(st, db, t.id, p.id, { sal: x.sal * (1 + i * 0.3), fee, len: x.len }, ctx); if (r.ok) break; }
  ok(r.ok, `compra: ${r.msg}`);
  if (!r.ok) return;
  ok(p.team === t.id && !p.acad, "jogador comprado está no elenco");
  ok(o.ledger.slice(before).some(l => l.amt === fee), "o dono recebe a taxa");
  ok(o.acad.ids.length === 5 && !o.acad.ids.includes(p.id), "a academia volta a ter 5");
});

step("emergência pela academia", () => {
  for (const gm of [false, true]) {
    const st = fran(3); to(st, 1); to(st, 5);
    const db = st.db, t = gm ? managed(st) : aiTeam(st), k = age(st, kidsOf(st, t)[0], 16);
    for (const p of kidsOf(st, t)) { p.country = db.players[t.players[0]].country; if (p !== k) age(st, p, 15); }
    st.fr.lg[t.lg].money = 3;
    const fas = () => Object.values(db.players).filter(p => p.team === t.id).length;
    const drop = () => { const id = t.players[t.players.length - 1], p = db.players[id]; t.players.pop(); p.team = null; p.ct = null; p.faSince = MK.si(st); t.bench = []; return id; };
    const call = () => { if (gm) GM.ensure(st, db, t, ctx); else MK.fillGap(st, db, t, MK.boardPct(st, db, { rv: vrsOf }), ctx, null); };
    drop(); call();
    ok(t.players.includes(k.id) && t.players.length === 5 && fas() === 5, `${gm ? "gerida" : "IA"}: sobe o jovem de 16 (${t.players.length})`);
    ok(t.acad.ids.length === 5, "academia reposta");
    for (const p of kidsOf(st, t)) age(st, p, 15);
    const gone = drop(); call();
    const novo = db.players[t.players[4]];
    ok(t.players.length === 5 && novo.id !== gone && !t.acad.ids.includes(novo.id) && st.year - novo.born >= 16 && !(novo.hist || []).some(h => h.k === "academia"), `${gm ? "gerida" : "IA"}: sem jovem pronto, contrata livre`);
  }
});

step("academia do gestor", () => {
  const st = fran(3); to(st, 2);
  const db = st.db, t = managed(st);
  st.fr.lg[t.lg].money = 3;
  const p = age(st, kidsOf(st, t)[0], 16);
  let r = GM.acadUp(st, db, t.id, p.id, ctx);
  ok(!r.ok && /janelas/.test(r.msg), `fora da janela: ${r.msg}`);
  to(st, 27);
  const q = age(st, kidsOf(st, t)[0], 15);
  r = GM.acadUp(st, db, t.id, q.id, ctx);
  ok(!r.ok && /16/.test(r.msg), `15 anos: ${r.msg}`);
  age(st, q, 16); q.country = db.players[t.players[0]].country;
  r = GM.acadUp(st, db, t.id, q.id, ctx);
  ok(r.ok && q.team === t.id && !q.acad && t.acad.ids.length === 5, `sobe: ${r.msg}`);
  const d = kidsOf(st, t)[0];
  r = GM.acadRelease(st, db, t.id, d.id, ctx);
  ok(r.ok && d.yl && !d.acad && !t.acad.ids.includes(d.id) && t.acad.ids.length === 5, `dispensa: ${r.msg}`);
  // import cheio
  const abroad = c => !LG.resident({ country: c }, t.lg), cc = ["CN", "BR", "US", "DE"].find(abroad);
  const [a, b] = kidsOf(st, t);
  for (const k of kidsOf(st, t)) k.country = LG.homeCC(t.lg, null);
  a.country = cc;
  d.country = cc; d.yl.reg = t.home || t.region; age(st, d, 16);
  r = GM.acadPull(st, db, t.id, d.id, b.id, ctx);
  ok(!r.ok && /import/.test(r.msg), `import cheio: ${r.msg}`);
  r = GM.acadPull(st, db, t.id, d.id, a.id, ctx);
  ok(r.ok && t.acad.ids.includes(d.id) && a.yl && t.acad.ids.length === 5, `puxa: ${r.msg}`);
});

step("proposta velha e proposta por jovem", () => {
  const st = win27(3), db = st.db, t = managed(st);
  st.fr.lg[t.lg].money = 3;
  for (const p of kidsOf(st, t)) { age(st, p, 17); p.pa = 97; for (const k of Object.keys(p.attrs)) p.attrs[k] = 90; }
  for (const id of st.teams) { const o = db.teams[id]; if (o.lg) { o.budget = 3e7; o.tb = 3e7; } }
  GM.incoming(st, db, ctx);
  const offs = () => st.gm.inbox.filter(o => o.acad && o.status === "pendente");
  ok(offs().length >= 1, `proposta por jovem da academia (${offs().length})`);
  if (!offs().length) return;
  const o = offs()[0], p = db.players[o.pid];
  const save = JSON.stringify(st);
  p.country = db.players[t.players[0]].country;
  const up = GM.acadUp(st, db, t.id, p.id, ctx);
  ok(up.ok, `sobe antes de responder: ${up.msg}`);
  let r = GM.respond(st, db, o.id, "aceitar", 0, ctx);
  ok(!r.ok && /academia/.test(r.msg) && o.status === "jogador já saiu" && p.team === t.id, `proposta velha: ${r.msg}`);
  const s2 = JSON.parse(save), d2 = s2.db, o2 = s2.gm.inbox.find(x => x.id === o.id), t2 = d2.teams[t.id];
  o2.ap = 1;
  const led = t2.ledger.length;
  r = GM.respond(s2, d2, o2.id, "aceitar", 0, ctx);
  ok(r.ok && d2.players[o2.pid].team === o2.from && t2.ledger.slice(led).some(l => l.amt === o2.fee) && t2.acad.ids.length === 5, `venda de jovem: ${r.msg}`);
});

step("geração de ouro na academia", () => {
  const st = fran(3); to(st, 2);
  const db = st.db, ctx = S.CTX, before = new Map(slotTeams(st).map(t => [t.id, t.acad.ids.slice()]));
  st.rules = { ...st.rules, world: { ...st.rules.world, booms: true } };
  MK.goldenGeneration(st, db, MK.gmPct(st, db), ctx, { force: true, cc: "DK" });
  const five = Object.values(db.players).filter(p => p.gold);
  const t = five[0] && db.teams[five[0].acad];
  ok(five.length === 5 && t && t.lg === "nor" && five.every(p => p.acad === t.id && p.country === "DK") && t.acad.ids.length === 5 && five.every(p => t.acad.ids.includes(p.id)), `geração na academia (${five.length}, ${t && t.id} ${t && t.lg})`);
  if (!t) return;
  ok(five.every(p => [15, 16].includes(ageOf(st, p))), `idades ${five.map(p => ageOf(st, p))}`);
  ok(before.get(t.id).every(id => db.players[id].yl && !db.players[id].acad), "os 5 de antes na lista");
  ok(st.news.some(n => n.text.includes(`A academia da ${t.name} tirou a sorte grande`)) || JSON.stringify(st).includes(`A academia da ${t.name} tirou a sorte grande`), "notícia");
  ok(st.booms && st.booms.DK, "fase de ouro");
  ok(AC.goldTarget(st, db, "DK", "Europa"), "há alvo");
  st.gm = st.gm || {}; st.gm.teams = st.gm.teams || {};
  const geridas = [];
  for (let c; (c = AC.goldTarget(st, db, "DK", "Europa"));) { st.gm.teams[c.id] = {}; geridas.push(c.id); }
  ok(geridas.includes(t.id) && geridas.every(id => st.gm.teams[id]), "gerida nunca é alvo");
});
step("geração de ouro sem org que aceite", () => {
  const st = fran(3); to(st, 2);
  const db = st.db, mine = slotTeams(st);
  for (const t of mine) t.recruit = { scope: "country", pref: ["FI"], fixed: 1 };
  for (const t of Object.values(db.teams)) t.budget = 0;
  const before = JSON.stringify(mine.map(t => t.acad.ids));
  MK.goldenGeneration(st, db, MK.gmPct(st, db), S.CTX, { force: true, cc: "BR" });
  const five = Object.values(db.players).filter(p => p.gold);
  ok(five.length === 5 && five.every(p => !p.acad && !p.team && ageOf(st, p) >= 17 && ageOf(st, p) <= 19), `5 livres ${five.map(p => ageOf(st, p))}`);
  ok(JSON.stringify(mine.map(t => t.acad.ids)) === before, "nenhuma academia mudou");
});

Promise.all([anos, semAcad, ...cal, ...subida, longo]).then(([r, r0, c3, c7, s3, s7, l]) => {
  ok(l.gold >= 2 && l.gold <= 9, `raridade da geração de ouro em 20 semestres: ${l.gold}`);
  ok(!l.bad.length, `20 semestres (seed 3): ${l.bad.join("; ")}`);
  // saída aos 19 (só quem entrou com 14 ou 15 depois da fundação) perto do OVR de quem hoje surge com 17
  const st = fran(3), K = Y.cohort(st, st.db, MK.countries(), "calibra", { sizes: { "Europa": 200 }, age: 17 }), avg = a => a.reduce((s, x) => s + x, 0) / a.length;
  const B = avg(K.map(p => E.ovr(p)));
  for (const c of [c3, c7]) {
    const m = avg(c.exit || []);
    console.log(`  saída aos 19 (seed ${c.seed}): ${m.toFixed(1)} em ${(c.exit || []).length}; B = ${B.toFixed(1)}`);
    ok((c.exit || []).length && m >= B && m <= B + 3, `calibração seed ${c.seed}: ${m.toFixed(1)} fora de ${B.toFixed(1)} +3`);
    ok(!c.bad.length, `semestres (seed ${c.seed}): ${c.bad.join("; ")}`);
  }
  for (const c of [s3, s7]) {
    const s = c.share || { chegou: 0 };
    console.log(`  subida (seed ${c.seed}): ${s.subiu}/${s.chegou} que chegaram ao ano da saída (${s.antes} antes de fazer 19), ${s.compras} compras`);
    ok(s.chegou && s.subiu / s.chegou >= 0.2 && s.subiu / s.chegou <= 0.7, `subida seed ${c.seed}: ${s.subiu}/${s.chegou}`);
  }
  for (const c of [s3, s7]) ok(!c.bad.length, `10 semestres com subida (seed ${c.seed}): ${c.bad.join("; ")}`);
  ok(!r.bad.length, `8 semestres (seed 3): ${r.bad.join("; ")}`);
  ok(r.vendas >= 1, `ao menos uma venda de jogador posto à venda (${r.vendas})`);
  ok(!r0.bad.length, `4 semestres sem academias (seed 3): ${r0.bad.join("; ")}`);
  if (fail) process.exit(1);
  console.log("academia: ok");
});
