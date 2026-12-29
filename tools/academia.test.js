// Cenário franquia: banco de 1 vaga e venda de jogador (e, nas próximas tarefas, as academias).
const { buildWorld, S, E, MK } = require("./world.js");
const base = require("../tests/fixtures/franquia-db.json");
const GM = MK.GM;
const fran = seed => S.newSeason(base, 2027, seed, undefined, { cenario: "franquia" });
const roster = t => [...t.players, ...(t.bench || [])];
const vrsOf = (s, id) => s.vrs && s.vrs.pts[id] != null ? s.vrs.pts[id] : (s.elo[id] || 0);
const saleTxt = /compra .*à venda/;   // venda executada (o anúncio é "põe ... à venda")

// Checagens do começo de cada semestre (depois da semana 0). As próximas tarefas acrescentam aqui.
const CHECKS = [
  (st, db, tag, rep) => {
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || !t.lg || t.disbanded) continue;
      if ((t.bench || []).length > 1) rep.bad.push(`${tag} ${id} com ${t.bench.length} no banco depois da semana 0`);
    }
  }
];

if (process.argv[2] === "--anos") {
  const seed = +process.argv[3], sems = +process.argv[4], opts = JSON.parse(process.argv[5] || "{}");
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", ...opts }), db = st.db;
  const rep = { seed, bad: [], vendas: 0 }, seen = new Set();
  const week = () => {
    S.advanceWeek(st, db);
    for (const f of st.mkt.feed) if (f.k === "venda" && saleTxt.test(f.txt) && !seen.has(f.y + f.txt)) { seen.add(f.y + f.txt); rep.vendas++; }
  };
  let sem = st.sem, n = 0;
  week();   // semana 0 da estreia
  while (n < sems) {
    week();
    if (st.sem === sem) continue;
    week();   // semana 0
    sem = st.sem; n++;
    for (const c of CHECKS) c(st, db, `${st.year}.${st.sem}`, rep);
  }
  rep.bad = rep.bad.slice(0, 20);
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
const anos = run(3, 4);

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
const frees = st => Object.values(st.db.players).filter(p => !p.team && !p.ret && st.year - p.born >= 18 && st.year - p.born <= 27).sort((a, b) => E.ovr(b) - E.ovr(a));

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
  const home = frees(st).filter(p => LG.resident(p, t.lg)).slice(-2), pct = MK.boardPct(st, db, { rv: vrsOf });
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

anos.then(r => {
  ok(!r.bad.length, `4 semestres (seed 3): ${r.bad.join("; ")}`);
  ok(r.vendas >= 1, `ao menos uma venda de jogador posto à venda (${r.vendas})`);
  if (fail) process.exit(1);
  console.log("academia: ok");
});
