// Cenário franquia: tabelas das ligas e do Ascend, e a transformação da base (buildFranchise).
require("./world.js");   // informa os países ao mercado (bigOf)
const LG = require("../js/core/league.js"), base = require("../tests/fixtures/franquia-db.json");
// 10 anos (20 semestres) por seed, num processo filho (as duas seeds rodam em paralelo com o resto do teste).
// A cada virada: toda equipe ativa com elenco tem liga, nenhuma liga fica menor que a fundadora, todo time do Ascend
// começa o semestre (antes da 1ª rodada) com 5 e nenhuma checagem de teto vê equipe sem liga. No fim: top 60 em vagas.
if (process.argv[2] === "--dez") {
  const { S, E } = require("./world.js"), seed = +process.argv[3], sems = +process.argv[4] || 20;
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", layout: "classico" }), db = st.db, bad = [];
  // Auditoria do teto (task 27): todo contrato novo, renovado ou emprestado cabe no teto (capOk, banco incluído) e no
  // máximo por contrato, menos o local de emergência (gerado, a LOCAL_MIN, para um elenco com menos de 5 titulares).
  const MK = require("../js/core/market.js"), audit = [];
  MK.capAudit(audit);
  // Ninguém aparece duas vezes no elenco (titulares e banco): o capLoad contaria o salário duas vezes. Checado depois de
  // cada semana, a 27 incluída (o betOnYouth roda nela e o preMarket da semana 0 limparia a repetição).
  const dups = new Set();
  const week = () => {
    S.advanceWeek(st, db); MK.capAuditFlush();
    for (const id of st.teams) { const t = db.teams[id], r = t ? [...t.players, ...(t.bench || [])] : []; if (new Set(r).size !== r.length && dups.size < 8) dups.add(`${st.year}.${st.sem} sem ${st.week} jogador repetido no elenco: ${id} (banco ${(t.bench || []).join(", ")})`); }
  };
  let sem = st.sem, n = 0; const kPrev = {};
  while (n < sems) {
    week();
    if (st.sem === sem) continue;
    week();   // semana 0: o mercado livre fecha os elencos antes da 1ª rodada
    for (const id of st.teams) { const t = db.teams[id]; if (t && t.lg && (t.bench || []).length > 1 && bad.length < 20) bad.push(`${st.year}.${st.sem} ${id} com ${t.bench.length} no banco depois da semana 0`); }
    sem = st.sem; n++;
    const tag = `${st.year}.${st.sem}`;
    for (const id of st.teams) { const t = db.teams[id]; if (t && t.players.length && !t.lg) bad.push(`${tag} sem liga: ${id}`); }
    for (const [lg, L] of Object.entries(st.fr.lg)) if (L.slots.length + (L.open || 0) < LG.FOUNDING[lg].length) bad.push(`${tag} ${lg} com ${L.slots.length} vagas`);
    for (const e of st.events.filter(x => x.tier === "asc")) for (const id of e.teams) if (db.teams[id].players.length < 5) bad.push(`${tag} Ascend ${id} com ${db.teams[id].players.length}`);
    for (const id of (LG.stateErrors || []).splice(0)) bad.push(`${tag} teto/import sem liga: ${id}`);
    // Task 28: faixa de teto em toda virada e passo de 3% (ou parado nos limites de 0,6 e 1,6).
    const mean = LG.capMean(st), r1k = v => Math.round(v / 1000) * 1000;
    for (const lg of Object.keys(st.fr.lg)) {
      const c = LG.capOf(st, lg), L = st.fr.lg[lg], k0 = kPrev[lg];
      if (c < r1k(0.6 * mean) || c > r1k(1.3 * mean)) bad.push(`${tag} ${lg} teto ${c} fora da faixa (média ${Math.round(mean)})`);
      if (k0 != null) { const d = L.k / k0; if (![1, 1.03, 0.97].some(x => Math.abs(d - x) < 1e-6) && !(L.k === 1.6 || L.k === 0.6)) bad.push(`${tag} ${lg} fator ${k0} -> ${L.k}`); }
      kPrev[lg] = L.k;
    }
  }
  MK.capAudit(null);
  bad.push(...dups);
  for (const r of audit.filter(r => (r.overCap || r.overMax) && !r.emerg).slice(0, 5)) bad.push(`teto: ${r.kind} ${r.pid} na ${r.tid} (${r.lg}${r.slot ? "" : ", VPC"}) em ${r.y}.${r.s} sem ${r.w}: salário ${r.sal}, folha ${r.pre}, teto ${r.cap}, máximo ${r.max}${r.bench ? ", banco" : ""} (${r.trace.slice(1, 4).join(" < ")})`);
  const nBad = audit.filter(r => (r.overCap || r.overMax) && !r.emerg).length;
  if (nBad > 5) bad.push(`teto: +${nBad - 5} contratos acima do teto`);
  if (audit.length < 3000) bad.push(`auditoria do teto viu só ${audit.length} contratos`);
  for (const k of ["livre", "transfer", "renova", ...(st.fr.acad ? [] : ["aposta"])]) if (!audit.some(r => r.kind === k)) bad.push(`auditoria do teto não viu contrato do tipo ${k}`);
  const inSlot = top => top.filter(p => p.team && db.teams[p.team] && db.teams[p.team].slot && st.teams.includes(p.team)).length;
  const byOvr = l => l.sort((a, b) => E.ovr(b) - E.ovr(a)).slice(0, 60);
  const slot = inSlot(byOvr(Object.values(db.players).filter(p => !p.ret))), slotAll = inSlot(byOvr(Object.values(db.players)));   // slotAll: medida da task 10 (aposentados inclusos)
  const open = Object.values(st.fr.lg).reduce((a, L) => a + (L.open || 0), 0);
  const emerg = audit.filter(r => r.emerg && (r.overCap || r.overMax)).length, benchN = audit.filter(r => r.bench && r.kind !== "renova").length;
  console.log(JSON.stringify({ seed, bad, slot, slotAll, open, audit: audit.length, emerg, benchN }));
  process.exit(0);
}
// 10 anos com um gestor que pega e empresta jogadores em toda janela (task 27): todo empréstimo feito tem contrato até o
// fim dele (loanOk), checado na auditoria e em cada semana, e nenhum contrato passa do teto.
if (process.argv[2] === "--emp") {
  const { S } = require("./world.js"), MK = S.MK, seed = +process.argv[3], sems = +process.argv[4] || 20;
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", layout: "classico" }), db = st.db, bad = [], audit = [];
  const gm = "fur"; MK.GM.setTeam(st, db, gm, "teste", true);
  MK.capAudit(audit);
  let sem = st.sem, n = 0, tried = 0, refused = 0, lent = 0, wkWin = null;
  const check = () => { for (const p of Object.values(db.players)) if (p.loan && !(p.ct && p.ct.end > p.loan.until)) bad.push(`${st.year}.${st.sem} sem ${st.week}: ${p.id} emprestado até ${p.loan.until} com contrato até ${p.ct ? p.ct.end : "nenhum"}`); };
  while (n < sems) {
    S.advanceWeek(st, db); MK.capAuditFlush(); check();
    if (st.sem !== sem) { sem = st.sem; n++; }
    if (!MK.GM.inWindow(st) || wkWin === `${st.year}.${st.sem}.${st.week}`) continue;
    wkWin = `${st.year}.${st.sem}.${st.week}`;
    const t = db.teams[gm]; t.budget = 9e9;
    const cands = Object.values(db.players).filter(p => p.team && p.team !== gm && p.bench && !p.loan && p.ct && !p.ret && !MK.GM.isManaged(st, p.team)).slice(0, 4);
    for (const p of cands) {
      const short = p.ct.end <= MK.si(st) + 1;
      let r; for (let i = 0; i < 4 && !(r && r.ok); i++) { r = MK.GM.loan(st, db, gm, p.id, { fee: 5e6 }, S.CTX); if (st.gm.block) delete st.gm.block["loan|" + gm + "|" + p.id]; }
      tried++; if (short && r.ok) bad.push(`empréstimo com contrato curto aceito: ${p.id}`); if (!r.ok && short) refused++;
    }
    let mine = (t.bench || []).map(id => db.players[id]).find(p => p && !p.loan && p.ct && p.ct.end > MK.si(st) + 1);
    if (!mine && t.players.length >= 5) {   // sem reserva da casa: o titular mais fraco vai para o banco e é emprestado
      const q = t.players.map(id => db.players[id]).filter(p => !p.loan && p.ct && p.ct.end > MK.si(st) + 1).sort((a, b) => a.level - b.level)[0];
      if (q) { t.players = t.players.filter(x => x !== q.id); t.bench = [...(t.bench || []), q.id]; q.bench = true; mine = q; }
    }
    if (mine) { const r = MK.GM.lendOut(st, db, gm, mine.id, S.CTX); if (r.ok) lent++; }
    MK.capAuditFlush(); check();
  }
  MK.capAudit(null);
  const loans = audit.filter(r => r.kind === "emprestimo");
  for (const r of loans) if (!(r.until != null && r.end > r.until)) bad.push(`auditoria: empréstimo ${r.pid} com contrato até ${r.end}, empréstimo até ${r.until}`);
  for (const r of audit.filter(r => (r.overCap || r.overMax) && !r.emerg).slice(0, 5)) bad.push(`teto: ${r.kind} ${r.pid} na ${r.tid}: salário ${r.sal}, folha ${r.pre}, teto ${r.cap}, máximo ${r.max}`);
  if (loans.length < 10) bad.push(`só ${loans.length} empréstimos em 10 anos`);
  console.log(JSON.stringify({ seed, bad: bad.slice(0, 10), loans: loans.length, tried, refused, lent }));
  process.exit(0);
}
// Pirâmide (layout novo, o padrão da temporada nova): 10 anos por seed. Em toda virada: franquia <= 12 e VPC <= 8 em toda
// liga; todo time do VPC estava no VPC, na franquia ou na fila da liga no semestre anterior, ou é org gerada pela fila
// vazia (t.gen); a fila só tem orgs inativas e sem elenco; nenhuma org ativa da liga fica sem vaga e fora do VPC.
if (process.argv[2] === "--pir") {
  const { S } = require("./world.js"), seed = +process.argv[3], sems = +process.argv[4] || 20;
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia" }), db = st.db, bad = [];
  const snap = () => Object.fromEntries(LG.lgs(st).map(lg => [lg, { slots: [...st.fr.lg[lg].slots], vpc: [...st.fr.pools[LG.poolOf(lg, st)]], wait: [...st.fr.wait[lg]] }]));
  let sem = st.sem, n = 0, prev = snap(), draws = 0, gens = 0, dropped = 0;
  const maxN = { fr: 0, vpc: 0 }, exp = Object.fromEntries(LG.lgs(st).map(lg => [lg, 0])), vagas = {};
  while (n < sems) {
    S.advanceWeek(st, db);
    if (st.sem === sem) continue;
    S.advanceWeek(st, db);   // semana 0
    sem = st.sem; n++;
    const tag = `${st.year}.${st.sem}`;
    for (const lg of LG.lgs(st)) {
      { const prior = prev[lg].slots.length; if (st.fr.lg[lg].slots.length > prior) exp[lg]++; vagas[lg] = st.fr.lg[lg].slots.length; }
      const L = st.fr.lg[lg], P = st.fr.pools[LG.poolOf(lg, st)], W = st.fr.wait[lg], p = prev[lg];
      maxN.fr = Math.max(maxN.fr, L.slots.length); maxN.vpc = Math.max(maxN.vpc, P.length);
      if (L.slots.length > 12) bad.push(`${tag} ${lg} franquia com ${L.slots.length}`);
      if (P.length > 8) bad.push(`${tag} ${lg} VPC com ${P.length}`);
      if (P.length !== 8) bad.push(`${tag} ${lg} VPC com ${P.length}, não 8`);   // toda virada completa o VPC
      for (const id of P) {
        const t = db.teams[id];
        if (!t || t.lg !== lg || t.slot || t.active === false) bad.push(`${tag} ${lg} VPC com ${id} fora do lugar`);
        if (!p.vpc.includes(id) && !p.slots.includes(id) && !p.wait.includes(id) && !(t && t.gen)) bad.push(`${tag} ${lg} VPC com ${id}, que não veio da fila`);
        if (p.wait.includes(id)) draws++;
        if (t && t.gen && !p.vpc.includes(id)) gens++;
      }
      for (const id of p.vpc) if (W.includes(id)) dropped++;
      for (const id of W) { const t = db.teams[id]; if (!t || t.active !== false || t.players.length || st.teams.includes(id)) bad.push(`${tag} ${lg} fila com ${id} ativa ou com elenco`); }
      for (const id of st.teams) { const t = db.teams[id]; if (t && t.lg === lg && !t.slot && !t.disbanded && !P.includes(id)) bad.push(`${tag} ${lg}: ${id} ativa sem vaga e fora do VPC`); }
    }
    for (const id of st.teams) { const t = db.teams[id]; if (t && !t.disbanded && t.players.length < 5) bad.push(`${tag} ${id} com ${t.players.length} depois da semana 0`); }
    for (const id of st.teams) { const t = db.teams[id]; if (t && t.players.length && !t.lg) bad.push(`${tag} sem liga: ${id}`); }
    for (const id of (LG.stateErrors || []).splice(0)) bad.push(`${tag} teto/import sem liga: ${id}`);
    { const on = new Set(st.teams); for (const p of Object.values(db.players)) if (p.team && !on.has(p.team) && bad.length < 40) bad.push(`${tag} ${p.id} preso na ${p.team}, fora do circuito`); }
    prev = snap();
  }
  console.log(JSON.stringify({ seed, bad: bad.slice(0, 20), nBad: bad.length, draws, gens, dropped, maxN, exp, vagas }));
  process.exit(0);
}
const emp = new Promise(res => {
  const c = require("child_process").spawn(process.execPath, [__filename, "--emp", "11"]);
  let out = ""; c.stdout.on("data", d => { out += d; }); c.stderr.on("data", d => process.stderr.write(d));
  c.on("close", () => { try { res(JSON.parse(out.trim().split("\n").pop())); } catch (e) { res({ seed: 11, bad: ["filho falhou: " + out.slice(-300)] }); } });
});
const pir = [3, 7].map(seed => new Promise(res => {
  const c = require("child_process").spawn(process.execPath, [__filename, "--pir", String(seed)]);
  let out = ""; c.stdout.on("data", d => { out += d; }); c.stderr.on("data", d => process.stderr.write(d));
  c.on("close", () => { try { res(JSON.parse(out.trim().split("\n").pop())); } catch (e) { res({ seed, bad: ["filho falhou: " + out.slice(-300)] }); } });
}));
const dez = [3, 7].map(seed => new Promise(res => {
  const c = require("child_process").spawn(process.execPath, [__filename, "--dez", String(seed)]);
  let out = ""; c.stdout.on("data", d => { out += d; }); c.stderr.on("data", d => process.stderr.write(d));
  c.on("close", () => { try { res(JSON.parse(out.trim().split("\n").pop())); } catch (e) { res({ seed, bad: ["filho falhou: " + out.slice(-300)], slot: 0 }); } });
}));
let fail = 0; const ok = (c, m) => { if (!c) { console.log("  FALHOU: " + m); fail++; } };
const g = LG.buildFranchise(base), T = Object.values(g.teams).filter(t => t.active !== false);
const inLg = lg => T.filter(t => t.lg === lg && t.slot).map(t => t.id).sort();
ok(T.filter(t => t.slot).length === 62, "62 vagas");
for (const lg of Object.keys(LG.FOUNDING)) ok(JSON.stringify(inLg(lg)) === JSON.stringify([...LG.FOUNDING[lg]].sort()), `fundadoras da ${lg}`);
ok(T.filter(t => !t.slot).length === 44, "44 orgs no Ascend");
ok(g.teams.f3.name === "PARIVISION" && g.teams.win.name === "1win" && g.teams.gods.name === "BC.Game" && g.teams.gmb.name === "BetBoom Team", "renomes");
ok(g.teams.faze.region === "Américas" && g.teams.depo.region === "Europa" && g.teams.sashi.region === "Europa", "regiões");
ok(["hellraisers", "avangar", "k23", "00nation"].every(id => g.teams[id] && g.teams[id].players.length === 0 && g.teams[id].lg), "orgs novas sem elenco");
ok(g.teams.bh.lg === "lat" && g.teams.monte.lg === "cei" && g.teams.nms.lg === "ru", "liga de cada org do Ascend");
ok(base.teams.f3.name === "FlipSid3 Tactics", "a base original não muda");
ok(LG.leagueOfCountry("BR") === "br" && LG.leagueOfCountry("RU") === "ru" && LG.leagueOfCountry("UA") === "cei" && LG.leagueOfCountry("DE") === "eu" && LG.leagueOfCountry("MN") === "apac", "liga por país");
// Temporada nova no cenário franquia.
{
  const { buildWorld, S } = require("./world.js");
  const st = S.newSeason(base, 2027, 5, undefined, { cenario: "franquia", layout: "classico" }), db = st.db;
  ok(st.fr && Object.keys(st.fr.lg).length === 8, "estado da franquia");
  ok(st.teams.length === 106, `106 equipes ativas (${st.teams.length})`);
  S.advanceWeek(st, db);   // task 23: a franquia começa na semana 0, com o desmonte feito; os elencos fecham nela
  ok(st.teams.every(id => db.teams[id].players.length === 5), "todas com 5 jogadores depois da semana 0");
  ok(!st.scene, "sem estado do cenário do zero");
  const b2 = JSON.parse(JSON.stringify(base)); delete b2.teams.big;
  const s2 = S.newSeason(b2, 2027, 5, undefined, { cenario: "franquia", layout: "classico" });
  ok(s2.fr.lg.eu.slots.length === 10 && s2.fr.lg.eu.slots.includes("gl") && !s2.fr.lg.eu.slots.includes("big"), "fundadora excluída: vaga para a 1ª do Ascend");
  const s3 = S.newSeason(buildWorld(), 2027, 5);
  ok(!s3.fr, "cenário atual sem franquia");
  // Virada do semestre: a franquia não recria orgs do mercado (addFranchise) que faltam na base.
  const b4 = JSON.parse(JSON.stringify(base)); delete b4.teams.complexity;
  const s4 = S.newSeason(b4, 2027, 5, undefined, { cenario: "franquia", layout: "classico" });
  while (s4.sem === 1) S.advanceWeek(s4, s4.db);
  ok(!Object.values(s4.db.teams).some(t => t.name === "Complexity"), "org excluída não volta na virada");
  ok(s4.teams.every(id => s4.db.teams[id] && s4.db.teams[id].lg), "toda equipe ativa tem liga depois da virada");
}
// Imports e residência.
{
  const { S } = require("./world.js");
  const h = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico", desmonte: false }), hb = h.db, fur = hb.teams.fur;   // elencos da base inteiros (sem o desmonte da task 23)
  h.fr.lg.br.cap0 = 1.5e6;   // teto folgado (a FURIA começa acima do teto real): aqui o teste é dos imports
  ok(LG.importCount(hb, fur) === 2, "FURIA: 2 imports (KZ e LV)");
  const ru = Object.values(hb.players).find(p => !p.team && p.country === "RU");
  const br = fur.players.filter(id => hb.players[id].country === "BR"), fora = fur.players.filter(id => hb.players[id].country !== "BR");
  ok(!LG.importsOk(hb, fur, [...br.slice(0, 2), ru.id, ...fora]), "trocar um brasileiro por um russo gera o 3º import e é recusado");
  ok(LG.importCount(hb, hb.teams.navi) === 3 && LG.importsOk(hb, hb.teams.navi, hb.teams.navi.players), "NaVi em transição mantém o elenco");
  const pl = hb.players[fur.players.find(id => hb.players[id].country === "KZ")];
  pl.res = { br: 4 }; pl.resAge = { br: 19 }; ok(!LG.resident(pl, "br"), "formado em casa: 4 semestres não bastam");
  pl.res = { br: 6 }; ok(LG.resident(pl, "br"), "formado em casa: 6 semestres chegando com 19 viram residência");
  pl.resAge = { br: 21 }; ok(!LG.resident(pl, "br"), "chegou com 21: import");
  delete pl.resAge;
  // Task 28: quem não é da região da liga não é residente. Nórdico é só da NMCS; na EPL é import (salvo a residência por tempo).
  ok(LG.resident({ country: "DK" }, "nor") && !LG.resident({ country: "DK" }, "eu") && !LG.resident({ country: "SE" }, "eu") && !LG.resident({ country: "RU" }, "eu") && !LG.resident({ country: "UA" }, "eu"), "nórdico é residente só da nor; russo e ucraniano não são da eu");
  ok(LG.resident({ country: "DK", res: { eu: 6 }, resAge: { eu: 19 } }, "eu") && !LG.resident({ country: "DK", res: { eu: 4 }, resAge: { eu: 19 } }, "eu"), "dinamarquês formado na EPL (6 semestres, chegou com 19) é residente da eu");
  for (const [lay, lgs] of Object.entries(LG.LAYOUTS)) {   // em cada layout (as chaves br/lat/na e sa/nam não convivem)
    const lists = lgs.filter(lg => Array.isArray(LG.LEAGUES[lg].res)).map(lg => [lg, LG.LEAGUES[lg]]);
    const two = lists.flatMap(([lg, L]) => L.res.flatMap(cc => lgs.filter(o => o !== lg && LG.resident({ country: cc }, o)).map(o => `${cc} ${lg}+${o}`)));
    ok(!two.length, `${lay}: país de uma liga não é residente de outra pela regra de país (${two.join(", ")})`); }
  ok(LG.resident({ country: "MN" }, "apac") && !LG.resident({ country: "KZ" }, "apac") && !LG.resident({ country: "BR" }, "na"), "regra da apac e listas");
  pl.res = {};
  // Transição: equipe acima do limite mantém os imports, mas não troca um import por outro.
  const navi = hb.teams.navi, ro = Object.values(hb.players).find(p => !p.team && p.country === "RO");
  const nImp = navi.players.find(id => !LG.resident(hb.players[id], "cei"));
  ok(!LG.importsOk(hb, navi, [...navi.players.filter(x => x !== nImp), ro.id]), "NaVi não troca um import por um romeno livre");
  ok(!LG.importsOk(hb, fur, [...fur.players, ru.id]), "6º nome anexado também conta no limite");
  // Review Focus 4 (imports): o gestor contrata o import para o banco, mas não o põe entre os titulares.
  h.gm = { teams: { fur: {} } };
  const T = S.MK.GM.renewTerms(h, hb, "fur", ru.id);
  const r = S.MK.GM.offer(h, hb, "fur", ru.id, { fee: 0, sal: Math.round(T.sal * 1.3), len: 2 }, S.CTX);
  ok(r && r.ok && ru.team === "fur" && fur.bench.includes(ru.id) && !fur.players.includes(ru.id), "gestor: import contratado vai para o banco");
  const antes = JSON.stringify(fur.players), brOut = fur.players.find(id => hb.players[id].country === "BR");
  const r2 = S.MK.GM.swap(h, hb, "fur", brOut, ru.id, S.CTX);
  ok(r2 && r2.ok === false && /Limite de imports: com .+ a FURIA teria 3 titulares de fora da CBCS/.test(r2.msg), "gestor: subir o 3º import é recusado com mensagem");
  ok(JSON.stringify(fur.players) === antes && fur.bench.includes(ru.id), "gestor: recusa não muda nada");
  // Residência: credita na abertura da janela (semana 26), titulares e reservas; quem chega na janela não conta.
  const k = hb.players[fur.players[0]], n0 = (k.res || {}).br || 0;
  h.week = 26; S.MK.windowOpen(h, hb, S.CTX);
  ok(k.res.br === n0 + 1 && ru.res && ru.res.br === 1, "residência soma 1 semestre para titular e reserva");
  const ru2 = Object.values(hb.players).find(p => !p.team && !p.ret && p.country === "RU");
  h.week = 27; const T2 = S.MK.GM.renewTerms(h, hb, "fur", ru2.id);
  S.MK.GM.offer(h, hb, "fur", ru2.id, { fee: 0, sal: Math.round(T2.sal * 1.3), len: 2 }, S.CTX);
  S.MK.semesterEnd(h, hb, S.CTX);
  ok(ru2.team === "fur" && !(ru2.res && ru2.res.br), "contratado na janela não ganha o semestre");
  ok(k.res.br === n0 + 1, "residência só uma vez por semestre");
  const s0 = { teams: [] }; LG.residency(s0, hb); ok(k.res.br === n0 + 1, "sem st.fr, residência não roda");
}
// Task 15: residência só para o "formado em casa" (chegou na liga com até 20 anos e tem 6 semestres nela).
{
  const { S } = require("./world.js");
  const h = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico", desmonte: false }), hb = h.db, fur = hb.teams.fur;
  const pl = id => hb.players[id], kz = pl(fur.players.find(id => pl(id).country === "KZ")), lv = pl(fur.players.find(id => !["BR", "KZ"].includes(pl(id).country)));
  delete kz.res; delete kz.resAge; delete lv.res; delete lv.resAge;
  kz.born = h.year - 19; lv.born = h.year - 22;
  const sems = (n, f) => { for (let i = 0; i < n; i++) { LG.residency(h, hb); if (f) f(i + 1); h.sem = h.sem === 1 ? 2 : 1; if (h.sem === 1) h.year++; } };
  let at4 = null, at6 = null, lvEver = false;
  sems(10, i => { if (i === 4) at4 = LG.resident(kz, "br"); if (i === 6) at6 = LG.resident(kz, "br"); lvEver = lvEver || LG.resident(lv, "br"); });
  ok(kz.resAge && kz.resAge.br === 19 && lv.resAge && lv.resAge.br === 22, `idade de chegada gravada no 1º semestre (${JSON.stringify(kz.resAge)}, ${JSON.stringify(lv.resAge)})`);
  ok(at4 === false && at6 === true, `chegou com 19: residente com 6 semestres, não com 4 (${at4}, ${at6})`);
  ok(!lvEver && lv.res.br === 10, `chegou com 22: import mesmo com 10 semestres (${lv.res.br})`);
  ok(LG.resident({ country: "DE" }, "eu") && LG.resident({ country: "BR" }, "br"), "regra por país não muda");
  // save antigo (p.res sem resAge): idade de chegada = idade atual menos floor(res / 2), gravada na 1ª residency
  const h2 = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico", desmonte: false }), hb2 = h2.db, f2 = hb2.teams.fur;
  const [a, b] = f2.players.filter(id => hb2.players[id].country !== "BR").map(id => hb2.players[id]);
  a.res = { br: 6 }; delete a.resAge; a.born = h2.year - 22;   // 22 - 3 = 19: formado em casa
  b.res = { br: 6 }; delete b.resAge; b.born = h2.year - 25;   // 25 - 3 = 22: import
  h2.week = 26; S.MK.windowOpen(h2, hb2, S.CTX);
  ok((a.resAge || {}).br === 19 && (b.resAge || {}).br === 22 && a.res.br === 7, `save antigo: estimativa da idade de chegada (${JSON.stringify(a.resAge)}, ${JSON.stringify(b.resAge)})`);
  ok(LG.resident(a, "br") && !LG.resident(b, "br"), "save antigo: chegou com 19 é residente, com 22 não");
  ok(LG.importsOk(hb2, f2, f2.players), "quem perde a residência vira import existente: o elenco segue válido");
}
// Task 15 e 23: teto do VPC = 40% da média dos tetos das ligas do pool; quem sobe usa o teto cheio; quem cai não dispensa
// ninguém e só não soma salário.
{
  const { S } = require("./world.js");
  const c = S.newSeason(base, 2027, 4, undefined, { cenario: "franquia", layout: "classico" }), cb = c.db, ag = cb.teams.gl, vit = cb.teams.vit;
  S.advanceWeek(c, cb);
  const pay = t => LG.capLoad(c, cb, t), full = LG.capOf(c, "eu"), asc = LG.capOf(c, "eu", ag);
  ok(asc === LG.poolCap(c, "eu") && asc === Math.round(0.4 * full / 1000) * 1000 && asc < full, `teto do VPC Europe: 40% do teto da EPL (${asc}/${full})`);
  ok(LG.capOf(c, "eu", vit) === full, "franquia com vaga: teto cheio");
  ok(pay(ag) > asc || (LG.capOk(c, cb, ag, asc - pay(ag)) && !LG.capOk(c, cb, ag, asc - pay(ag) + 1000)) || asc - pay(ag) > LG.maxSal(c, ag), `capOk do VPC usa o teto do pool (${pay(ag)}/${asc})`);
  ag.slot = true; ok(LG.capOf(c, "eu", ag) === full, "org que sobe: teto cheio na hora"); ag.slot = false;
  const fa = Object.values(cb.players).find(p => !p.team && !p.ret);
  ok(!S.MK.renewOk(c, cb, ag, fa, LG.maxSal(c, ag) + 500), "market: no VPC, nada acima de 20% do teto do pool");
  c.gm = { teams: { gl: {} } };
  const star = Object.values(cb.players).find(p => !p.team && !p.ret && LG.resident(p, "eu"));
  const r = S.MK.GM.offer(c, cb, "gl", star.id, { fee: 0, sal: asc, len: 2 }, S.CTX);
  ok(r && r.ok === false && r.msg.includes(`$${LG.maxSal(c, ag).toLocaleString("pt-BR")}`) && r.msg.includes("VPC Europe"), `mensagem do teto do VPC mostra o máximo por contrato (${r && r.msg})`);
  delete c.gm;
  // venda da vaga: quem cai com a folha entre o teto do pool e o da liga não dispensa ninguém e não soma salário.
  // Liga em MD3 (opção interna): em MD1, nesta seed, a Galorys sorteia o disband aleatório da organização (0,4% por
  // semestre) e o teste perde o caso; o formato da liga não muda a regra do teto.
  const v = S.newSeason(base, 2027, 6, undefined, { cenario: "franquia", layout: "classico", ligaBo: 3 }), vb = v.db;
  while (v.week <= 26) S.advanceWeek(v, vb);
  const gal = vb.teams.gal; gal.budget = -1e6;
  const ids = [...gal.players, ...(gal.bench || [])], Sx = S.MK.si(v), full0 = LG.capOf(v, "br");
  const each = Math.floor(0.8 * full0 / ids.length / 500) * 500;   // folha em 80% do teto da liga
  for (const id of ids) { Object.assign(vb.players[id].ct, { sal: each, end: Sx + 6 }); delete vb.players[id].ct.dp; }
  const q0 = LG.queue(v, "br")[0]; vb.teams[q0].budget = Math.max(vb.teams[q0].budget || 0, 5e6);   // a 1ª da fila tem caixa para comprar
  S.endSemester(v, vb);
  const gPay = S.MK.payroll(vb, gal), gCap = LG.capOf(v, "br", gal), gFull = LG.capOf(v, "br");
  ok(!gal.slot && gCap === LG.poolCap(v, "brl"), `quem vende vai ao teto do VPC LatAm (${gCap})`);
  ok(gPay > gCap && gPay <= gFull, `quem cai: folha entre o teto do pool e o da liga (${gPay}, ${gCap}, ${gFull})`);
  ok(LG.capOf(v, "br", vb.teams[q0]) === LG.capOf(v, "br"), "comprador: teto cheio");
  const xi = JSON.stringify(gal.players), xb = JSON.stringify(gal.bench || []);
  while (v.week <= 26) S.advanceWeek(v, vb);
  S.endSemester(v, vb);
  // Venda paga (o caixa negativo do teste leva a org a vender) não é dispensa: fica de fora da conta e do elenco comparado.
  const sold = new Set(v.mkt.feed.filter(x => x.k === "contrata" && x.fee > 0 && (x.teams || []).includes("gal") && x.teams[0] !== "gal").map(x => x.pid));
  // Quem entra para repor um vendido (o reforço do mercado local) não conta: os que ficaram seguem titulares ou banco.
  // Contrato que acaba sem espaço no teto para renovar (aviso "fim" do mercado) também não é dispensa.
  const fim = new Set(v.mkt.feed.filter(x => x.k === "fim" && (x.teams || []).includes("gal")).map(x => x.pid));
  const solto = ids.map(id => vb.players[id]).filter(p => p.team !== "gal" && !sold.has(p.id) && !fim.has(p.id)), keep = l => JSON.parse(l).filter(id => !sold.has(id) && !fim.has(id));
  ok(!solto.length && keep(xi).every(id => gal.players.includes(id) || (gal.bench || []).includes(id)) && keep(xb).every(id => gal.players.includes(id) || (gal.bench || []).includes(id)), `quem cai não dispensa ninguém (${solto.map(p => `${p.nick}->${p.team}`).join(", ")})`);
  ok(S.MK.payroll(vb, gal) <= gCap || !LG.capOk(v, vb, gal, 1000), "quem cai acima do teto do VPC: contratação que soma salário recusada");
}
// C1: a venda forçada respeita o limite de imports do comprador.
{
  const { S } = require("./world.js");
  for (const cc of ["BR", "PT"]) {
    const h = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico", desmonte: false }), hb = h.db, fur = hb.teams.fur, sel = hb.teams.navi, p = hb.players[sel.players[0]];
    p.country = cc; for (const a of Object.keys(p.attrs)) p.attrs[a] = 99; p.born = 2002;
    fur.players.forEach((id, i) => { hb.players[id].role = i === 0 ? p.role : p.role === "Lurker" ? "Entry" : "Lurker"; });
    for (const t of Object.values(hb.teams)) if (t !== fur) t.budget = 0;
    h.fr.lg.br.cap0 = 1.5e6;   // teto folgado (a FURIA começa acima do teto real): aqui o teste é dos imports
    fur.budget = 5e7; sel.budget = -1e6; sel.debt = 1; sel.debtSi = -1;
    h.week = 26; S.MK.windowOpen(h, hb, S.CTX);
    if (cc === "BR") ok(p.team === "fur", "venda forçada: residente vai para a FURIA (controle)");
    else ok(p.team !== "fur" && LG.importCount(hb, fur) <= 2, "venda forçada: a FURIA não compra o 3º import");
  }
}
// fillStart e stock: nenhuma equipe começa com import novo acima do limite (só quem já vinha assim na base).
{
  const { S } = require("./world.js");
  const st = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), db = st.db;
  S.advanceWeek(st, db);   // os elencos fecham na semana 0
  const bad = st.teams.map(id => db.teams[id]).filter(t => t.lg && LG.importCount(db, t) > 2
    && t.players.slice(0, 5).some(id => !LG.resident(db.players[id], t.lg) && !(base.teams[t.id] && base.teams[t.id].players.includes(id))));
  ok(!bad.length, `elenco montado no começo respeita o limite de imports (${bad.map(t => t.id).join(", ")})`);
}
// Calendário da franquia: ligas, copa do turno, MSI, playoffs e Major.
{
  const { S } = require("./world.js");
  const f = S.newSeason(base, 2027, 9, undefined, { cenario: "franquia", layout: "classico" });
  const ev = f.events, of = t => ev.filter(e => e.tier === t);
  ok(of("liga").length === 40 && ev.filter(e => e.kind === "promo").length === 8 && of("asc").length === 6 && of("msi").length === 1 && of("major").length === 1, "eventos do semestre (32 da liga e 8 playoffs de acesso)");
  ok(!ev.some(e => ["t1", "t2", "t3", "t4", "qual", "rmr"].includes(e.tier)), "sem organizadoras nem RMR");
  ok(ev.filter(e => e.kind === "liga" && e.lg).every(e => JSON.stringify(e.teams) === JSON.stringify(f.fr.lg[e.lg].slots)), "times da liga = vagas");
  const br = ev.find(e => e.lg === "br" && e.kind === "liga"), eu = ev.find(e => e.lg === "eu" && e.kind === "liga");
  const wk = e => { const c = {}; for (const p of e.phases) c[p.week] = (c[p.week] || 0) + 1; return c; };
  ok(eu.phases.length === 36 && [1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 15, 16, 17, 18, 19, 20, 21].every(w => wk(eu)[w] === 2), "liga de 10: 2 turnos por metade, 2 rodadas por semana");
  ok(br.phases.length === 28 && [1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 15, 16, 17, 18, 19, 20, 21].every(w => wk(br)[w] >= 1 && wk(br)[w] <= 2), "liga de 8: 14 rodadas por metade, sem semana parada");
  ok(ev.find(e => e.kind === "copa" && e.lg === "br").name === "Copa CBCS 2027.1" && br.name === "CBCS 2027.1", "nomes");
  ok(of("major")[0].phases.map(p => p.week).join() === "24,25,26" && of("msi")[0].phases.map(p => p.week).join() === "11,12", "semanas do MSI e do Major");
  while (f.week <= 12) S.advanceWeek(f, f.db);
  const msi = of("msi")[0];
  ok(msi.teams.length === 16 && LG.LAYOUTS.classico.every(lg => msi.teams.filter(id => f.db.teams[id].lg === lg).length === 2), "MSI: 2 por liga");
  ok(LG.LAYOUTS.classico.every(lg => { const c = ev.find(e => e.kind === "copa" && e.lg === lg); return c.status === "done" && msi.teams.includes(c.order[0]) && msi.teams.includes(c.order[1]); }), "MSI: finalistas das copas");
  ok(msi.status === "done", "MSI jogado");
  // Review Focus 1: salvar e carregar no meio
  const mid = JSON.parse(JSON.stringify(f)); while (mid.week <= 21) S.advanceWeek(mid, mid.db);
  ok(mid.events.filter(e => e.kind === "liga" && e.lg).every(e => Object.values(e.liga.table).every(x => x.j === 2 * LG.legsPerHalf(e.teams.length) * (e.teams.length - 1))), "carregado no meio: as duas metades completas, sem rodada repetida");
  ok(mid.events.filter(e => e.kind === "liga").every(e => e.status === "done"), "carregado no meio: ligas e Ascend encerrados");
  // Review Focus 3: time com 4 na semana de rodada
  const g4 = S.newSeason(base, 2027, 9, undefined, { cenario: "franquia", layout: "classico" }); S.advanceWeek(g4, g4.db);   // depois da semana 0
  const lt = g4.db.teams[g4.fr.lg.br.slots[0]];
  const out = lt.players.pop(); g4.db.players[out].team = null;
  // Marcas para ver que completar o elenco no meio do semestre não refaz o núcleo nem o tamanho das regiões.
  g4.mkt.regionCount = { ...g4.mkt.regionCount, marca: 7 };
  const cores = JSON.stringify(g4.teams.map(id => g4.db.teams[id].core)), lcore = JSON.stringify(lt.core);
  const fillStart0 = S.MK.fillStart; let starts = 0; S.MK.fillStart = (...a) => { starts++; return fillStart0(...a); };
  const g = S.weekGen(g4, g4.db); let r; do { r = g.next(); } while (!r.done && !g4.events.find(e => e.lg === "br" && e.kind === "liga").series.length);
  ok(lt.players.length === 5 && g4.events.find(e => e.lg === "br" && e.kind === "liga").series.length, "time com 4 completado antes da 1ª série da liga");
  ok(!starts && g4.mkt.regionCount.marca === 7 && JSON.stringify(g4.teams.map(id => g4.db.teams[id].core)) === cores && JSON.stringify(lt.core) === lcore, "meio do semestre: núcleo e tamanho das regiões intactos");
  do { r = g.next(); } while (!r.done);
  S.MK.fillStart = fillStart0;
  ok(g4.events.find(e => e.lg === "br" && e.kind === "liga").series.some(c => c.a === lt.id || c.b === lt.id), "time com 4 completa e joga");
  while (f.week <= 23) S.advanceWeek(f, f.db);
  const slotsMj = LG.majorSlots(f);   // vagas na hora de montar o Major (o resultado dele mexe no coeficiente)
  while (f.week <= 26) S.advanceWeek(f, f.db);
  ok(of("major")[0].teams.length === 24 && of("major")[0].status === "done", "Major de 24 jogado");
  ok(of("msi")[0].fmt.po.n === 8 && of("major")[0].fmt.po.n === 8, "playoffs de 8 no MSI e no Major");
  ok(ev.filter(e => e.kind === "playoffs").every(e => e.status === "done" && e.teams.length === 4), "playoffs finais com 4");
  const mj = of("major")[0], picks = lg => mj.teams.filter(id => f.db.teams[id].lg === lg);
  ok(LG.LAYOUTS.classico.every(lg => picks(lg).length === slotsMj[lg]), "Major: vagas por liga");
  ok(LG.LAYOUTS.classico.every(lg => picks(lg).includes(ev.find(e => e.kind === "playoffs" && e.lg === lg).winner)), "Major: campeões dos playoffs dentro");
  // Ascend em segundo plano: nada do evento nem das séries dele no noticiário, nas pautas ou nos lances da semana.
  {
    const PR = require("../js/core/press.js"), asc = of("asc"), ascIds = new Set(asc.map(e => e.id));
    const qt = new Set(asc.flatMap(e => e.teams)), qn = [...qt].map(id => f.db.teams[id].name);
    const texts = [...f.news.map(n => n.text), ...f.press.map(a => [a.title, a.lead, ...(a.body || [])].join(" "))];
    ok(!texts.some(t => asc.some(e => t.includes(e.name) || t.includes(e.short) || t.includes(e.id))), "nenhum texto cita um evento do Ascend");
    // O playoff de acesso é visível (task 26): lances dele podem citar a equipe do VPC que desafia a liga.
    const bg = n => ["marca", "upset", "title"].includes(n.kind) && qn.some(x => n.text.includes(x)) && !/Promotion/.test(n.text);   // o playoff de acesso, com ou sem o semestre no nome
    ok(!f.news.some(bg), "resultados, marcas e títulos sem equipes do Ascend: " + (f.news.find(bg) || {}).text);
    ok(!f.press.some(a => a.kind === "pauta" && a.tag !== "Mercado" && (a.teams || []).some(id => qt.has(id))), "pautas sem equipes do Ascend");
    ok(Array.from({ length: 26 }, (_, i) => PR.highlights(f, i + 1, 50)).flat().every(h => !ascIds.has(h.ev)), "lances da semana sem séries do Ascend");
    ok(asc.every(e => e.series.length > 0), "o Ascend jogou as séries dele");
  }
  // Virada: o semestre 2 também usa o calendário da franquia.
  while (f.sem === 1) S.advanceWeek(f, f.db);
  ok(f.events.filter(e => e.tier === "liga").length === 40 && f.events.some(e => e.tier === "major" && e.name === `Valve Major ${e.city} 2027`), "2º semestre com o calendário da franquia");
  // Sem st.fr, plan e entrants não fazem nada.
  const s0 = { teams: [], events: [] };
  ok(!LG.plan(s0, f.db).length && !LG.entrants(s0, f.db, { src: { type: "msi" } }).length, "sem st.fr, plan e entrants vazios");
  ok(!LG.leagueOrder(s0, f.db, "br").length && !LG.majorField(s0, f.db, { br: ["fur"] }).length && !Object.keys(LG.majorSlots(s0)).length, "sem st.fr, leagueOrder, majorField e majorSlots vazios");
}
// Task 18: nomes dos campeonatos, cidades em inglês e LAN na copa e nos Finals.
{
  const { S } = require("./world.js");
  const f = S.newSeason(base, 2027, 9, undefined, { cenario: "franquia", layout: "classico" }), ev = f.events;
  const want = { eu: ["EPL", "European Premier League", "EPL Cup"], ru: ["VLCS", "Vysshaya Liga po Counter-Strike", "Kubok VLCS"], cei: ["SPL", "SND Premier-liha", "Kubok SPL"],
    nor: ["NMCS", "Nordiska Mästerskapsserien i Counter-Strike", "NMCS-cupen"], br: ["CBCS", "Campeonato Brasileiro de Counter-Strike", "Copa CBCS"],
    lat: ["LLCS", "Liga Latinoamericana de Counter-Strike", "Copa LLCS"], na: ["CSPL", "Counter-Strike Professional League", "CSPL Cup"], apac: ["PPL", "Pacific Professional League", "PPL Cup"] };
  for (const [lg, [sig, full, cup]] of Object.entries(want)) {
    ok(LG.LEAGUES[lg].name === sig && LG.LEAGUES[lg].full === full, `liga ${lg}: ${LG.LEAGUES[lg].name} / ${LG.LEAGUES[lg].full}`);
    const L = ev.find(e => e.kind === "liga" && e.lg === lg), C = ev.find(e => e.kind === "copa" && e.lg === lg), P = ev.find(e => e.kind === "playoffs" && e.lg === lg);
    ok(L.name === `${sig} 2027.1` && L.short === sig, `evento da liga ${lg}: ${L.name}`);
    ok(C.name === `${cup} 2027.1` && C.short === cup, `copa ${lg}: ${C.name}`);
    ok(P.name === `${sig} Finals 2027.1` && P.short === `${sig} Finals`, `Finals ${lg}: ${P.name}`);
  }
  const pools = { eu: "Europe", ruc: "CIS", nor: "Nordic", brl: "LatAm", na: "North America", apac: "APAC" };
  for (const [k, r] of Object.entries(pools)) {
    ok(LG.POOLS[k].name === `VPC ${r}` && LG.POOLS[k].full === `Valve Professional Circuit - ${r}`, `pool ${k}: ${LG.POOLS[k].name}`);
    const e = ev.find(x => x.tier === "asc" && x.pool === k);
    ok(e && e.name === `VPC ${r} 2027.1` && e.org === "VPC", `evento do VPC ${k}: ${e && e.name}`);
  }
  const msi = ev.find(e => e.tier === "msi"), mj = ev.find(e => e.tier === "major");
  ok(msi.name === `Valve Premier Cup ${msi.city} 2027` && msi.short === `Valve Premier Cup ${msi.city}` && msi.org === "Valve" && msi.city === "Seoul", `Premier Cup: ${msi.name}`);
  ok(mj.name === `Valve Major ${mj.city} 2027` && mj.short === `Valve Major ${mj.city}` && mj.org === "Valve" && mj.city === "Cologne", `Major: ${mj.name}`);
  // Rodízio: 10 semestres de Major passam por 10 sedes (Moscow inclusa); o Premier Cup passa pelas 6.
  const at = (y, s) => LG.plan({ ...f, year: y, sem: s, firstYear: 2027 }, f.db);
  const sems = Array.from({ length: 10 }, (_, i) => at(2027 + Math.floor(i / 2), 1 + i % 2));
  const mjc = sems.map(l => l.find(e => e.tier === "major").city), msc = sems.map(l => l.find(e => e.tier === "msi").city);
  ok(new Set(mjc).size === 10 && mjc.includes("Moscow"), `Major: 10 sedes em 10 semestres, com Moscow (${mjc.join(", ")})`);
  ok(new Set(msc.slice(0, 6)).size === 6 && ["Seoul", "Berlin", "São Paulo", "Los Angeles", "Almaty", "Singapore"].every(c => msc.includes(c)), `Premier Cup: 6 sedes (${msc.join(", ")})`);
  ok(sems.flat().filter(e => e.tier === "msi" || e.tier === "major").every(e => !/[ÀÁÂÃÇÉÊÍÓÔÕÚ]/.test(e.city.replace("São Paulo", "")) && !["Seul", "Berlim", "Colônia", "Moscou", "Xangai"].includes(e.city)), "cidades em inglês");
  // Copa e Finals em LAN na cidade da liga; liga e VPC online.
  const home = { eu: "Berlin", ru: "Moscow", cei: "Almaty", nor: "Stockholm", br: "São Paulo", lat: "Buenos Aires", na: "New York", apac: "Shanghai" };
  for (const [lg, city] of Object.entries(home)) {
    const C = ev.find(e => e.kind === "copa" && e.lg === lg), P = ev.find(e => e.kind === "playoffs" && e.lg === lg);
    ok(C.city === city && C.cc && C.venue.p.city === city && C.venue.p.studio && C.venue.p.name === `${want[lg][0]} Studio` && C.venue.g.city === city, `copa ${lg} em estúdio LAN em ${city} (${C.city}, ${C.venue.p.name})`);
    ok(P.city === city && P.venue.p.city === city && !P.venue.p.studio && P.venue.p.cap >= 3500 && P.venue.g.city === city, `Finals ${lg} em arena em ${city} (${P.venue.p.name})`);
    ok(S.isLan(C, true) && S.isLan(P, true), `copa e Finals de ${lg} contam como LAN`);
  }
  ok(ev.filter(e => e.kind === "liga").every(e => e.city === "Online" && !S.isLan(e, false)), "liga e VPC continuam online");
  // CSTV: a parte LAN não conta evento online (liga e VPC); copa e Finals contam.
  while (f.week <= 23) S.advanceWeek(f, f.db);
  const onl = f.hl.log.filter(x => x.on), n = f.events.filter(e => e.kind === "liga" && e.status === "done").reduce((a, e) => a + e.order.length, 0);
  ok(n > 0 && onl.length === n, `CSTV: entradas online = times das ligas e do VPC (${onl.length}/${n})`);
  ok(f.hl.log.filter(x => !x.on && x.tier === "liga").length === 8 * 4 * 3, "CSTV: copa, Finals e Last Chance como LAN");
  // Notícias e textos do semestre sem "Ascend" nem "MSI".
  const texts = [...f.news.map(x => x.text), ...f.press.map(a => [a.title, a.lead, ...(a.body || [])].join(" "))];
  ok(!texts.some(t => /Ascend|\bMSI\b|Liga Europeia|Liga Brasileira/.test(t)), "noticiário sem Ascend nem MSI: " + (texts.find(t => /Ascend|\bMSI\b|Liga Europeia|Liga Brasileira/.test(t)) || "").slice(0, 160));
}
// Coeficiente das ligas e vagas do Major.
{
  const { S } = require("./world.js");
  const f2 = S.newSeason(base, 2027, 8, undefined, { cenario: "franquia", layout: "classico" });
  const slots = LG.majorSlots(f2);
  ok(Object.values(slots).reduce((a, b) => a + b, 0) === 24 && Object.values(slots).every(n => n >= 2), "24 vagas, pelo menos 2 por liga");
  ok(JSON.stringify(Object.values(slots).sort((a, b) => b - a)) === "[6,4,3,3,2,2,2,2]", "tabela de vagas");
  const seed = f2.fr.coef.seed;
  ok(LG.LAYOUTS.classico.every(lg => typeof seed[lg] === "number" && isFinite(seed[lg])), "semente de cada liga");
  const top4 = lg => { const v = f2.fr.lg[lg].slots.map(id => f2.vrs.pts[id]).sort((a, b) => b - a).slice(0, 4); return (v.reduce((a, b) => a + b, 0) / 4 - 1000) / 25; };
  ok(Math.abs(seed.eu - top4("eu")) < 1e-9, "semente = média do VRS dos 4 melhores, na escala do coeficiente");
  const t0 = LG.coefTable(f2);
  ok(t0.length === 8 && t0.every((x, i) => !i || t0[i - 1].v >= x.v), "tabela do coeficiente em ordem");
  ok(slots[t0[0].lg] === 6 && slots[t0[1].lg] === 4 && slots[t0[7].lg] === 2, "vagas pela posição no coeficiente");
  // Semestre jogado até o corte do Major: o MSI soma pontos no semestre atual.
  while (f2.week <= 24) S.advanceWeek(f2, f2.db);
  const h0 = f2.fr.coef.hist[0], msi = f2.events.find(e => e.tier === "msi");
  ok(h0 && LG.LAYOUTS.classico.every(lg => h0[lg] && h0[lg].n === 2 && h0[lg].pts >= 0), "MSI: pontos e participantes por liga no semestre 0");
  const wins = msi.series.filter(c => c.w[0] !== c.w[1]).length, draws = msi.series.length - wins;
  const total = Object.values(h0).reduce((a, x) => a + x.pts, 0);
  ok(Math.abs(total - 0.75 * (2 * wins + 2 * draws + 8 * 2 + 4 * 2 + 2 * 2 + 4)) < 1e-9, "MSI: vitórias, bônus de fase e peso 0,75");
  // Potes: a ordem dos inscritos segue o coeficiente
  const order = LG.entrants(f2, f2.db, { src: { type: "franquia" } });
  ok(order.length === 24, "24 inscritos no Major");
  ok(order.slice(0, 8).every(id => order.indexOf(id) < 8) && new Set(order.slice(0, 8).map(id => f2.db.teams[id].lg)).size === 8, "os 8 primeiros são um campeão de cada liga");
  const ct = LG.coefTable(f2).map(x => x.lg);
  ok(order.slice(0, 8).map(id => f2.db.teams[id].lg).join() === ct.join(), "campeões na ordem do coeficiente");
  ok(order.slice(0, 8).every(id => LG.leagueOrder(f2, f2.db, f2.db.teams[id].lg)[0] === id), "os 8 primeiros são os campeões das ligas");
  ok(order[8] === LG.leagueOrder(f2, f2.db, ct[0])[1], "o 9º é o vice da liga mais bem colocada");
  const mj = f2.events.find(e => e.tier === "major");
  ok(JSON.stringify(mj.teams) === JSON.stringify(order), "Major usa os potes do coeficiente");
  // média por participante: 2 times com 4 pontos valem o mesmo que 1 time com 2
  f2.fr.coef.seed = {}; f2.fr.coef.hist = [{ eu: { pts: 4, n: 2 }, br: { pts: 2, n: 1 } }];
  const v = lg => LG.coefTable(f2).find(x => x.lg === lg).v;
  ok(v("eu") === 2 && v("br") === 2, "média por participante");
  // semente: inteira no 1º semestre, zerada depois de 4 encerrados
  f2.fr.coef.hist = []; f2.fr.coef.seed = { eu: 8 };
  ok(v("eu") === 8, "semente inteira no começo");
  f2.sem = 2; ok(v("eu") === 6, "semente perde 1/4 por semestre");
  f2.sem = 1; f2.year += 2; ok(v("eu") === 0, "semente zerada no 5º semestre");
  // só os últimos 4 semestres contam
  f2.fr.coef.seed = {}; f2.fr.coef.hist = [{ eu: { pts: 9, n: 1 } }, null, {}, { eu: { pts: 1, n: 1 } }, { eu: { pts: 0, n: 0 } }];
  ok(v("eu") === 1, "semestre de fora da janela não conta; n = 0 vale 0");
  // parcelas (tela do ranking): mesma ordem e mesmo valor de coefTable; semente mais semestres dá o total
  f2.year -= 2; f2.sem = 2; f2.fr.coef.seed = { eu: 8, br: 3 }; f2.fr.coef.hist = [{ eu: { pts: 7, n: 3 }, br: { pts: 2, n: 3 } }, { br: { pts: 5, n: 7 } }];
  const bk = LG.coefBreak(f2), tb = LG.coefTable(f2);
  ok(bk.length === 8 && bk.every((x, i) => x.lg === tb[i].lg && x.v === tb[i].v), "coefBreak bate com coefTable");
  ok(bk.every(x => x.sems.reduce((a, s) => a + s.v, x.seed) === x.v), "semente mais semestres dá o coeficiente");
  ok(bk[0].sems.map(s => s.key).join() === "2027.1,2027.2", "um semestre por coluna da janela");
  f2.year += 2; ok(LG.coefBreak(f2).every(x => x.seed === null) && !LG.coefBreak({ teams: [] }).length, "semente vencida é null; sem st.fr, vazio");
  ok(!LG.coefTable({ teams: [] }).length && !Object.keys(LG.majorSlots({ teams: [] })).length, "sem st.fr, coeficiente vazio");
  const s0 = { teams: [], events: [] }; LG.coefAdd(s0, f2.db, msi); ok(!s0.fr, "sem st.fr, coefAdd não faz nada");
}
// Teto, piso e cota da liga.
{
  const { S, E } = require("./world.js");
  // Fórmulas do teto e do piso com a folha da base (desmonte: false deixa os elencos da base inteiros; os tetos saem dessa
  // folha também com o desmonte, que vem depois).
  // band: false: as fórmulas de partida sem a faixa de teto (a faixa tem o bloco da task 28).
  const c = S.newSeason(base, 2027, 4, undefined, { cenario: "franquia", layout: "classico", desmonte: false, band: false }), cb = c.db;
  // teto: 1,1 vez o p90 da folha das fundadoras; piso: metade da mediana
  const fol = lg => c.fr.lg[lg].slots.map(id => S.MK.payroll(cb, cb.teams[id])).sort((a, b) => b - a);
  const med = v => { const a = [...v].sort((x, y) => x - y), n = a.length; return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2; };
  { const c3 = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico", band: false });   // a medição do pedido usou a seed 3
    ok(LG.capOf(c3, "br") === 500000, `teto da br na seed 3: 500 mil (${LG.capOf(c3, "br")})`);
    ok(LG.capOk(c3, c3.db, c3.db.teams.fur, 0), "FURIA desmontada começa dentro do teto"); }
  ok(LG.LAYOUTS.classico.every(lg => LG.capOf(c, lg) >= fol(lg)[1]), `teto de cada liga >= 2ª maior folha (${LG.LAYOUTS.classico.map(lg => `${lg} ${LG.capOf(c, lg)}/${fol(lg)[1]}`).join(", ")})`);
  ok(LG.floorOf(c, "br") === med(fol("br")) / 2, `piso da br: metade da mediana (${LG.floorOf(c, "br")}/${med(fol("br"))})`);
  ok(LG.LAYOUTS.classico.every(lg => LG.capOf(c, lg) > 0 && LG.floorOf(c, lg) > 0 && LG.floorOf(c, lg) < LG.capOf(c, lg)), "teto e piso de cada liga");
  ok(LG.LAYOUTS.classico.every(lg => LG.capOf(c, lg) % 1000 === 0), "teto arredondado a 1000");
  const vit = cb.teams.vit; ok(!LG.capOk(c, cb, vit, LG.capOf(c, "eu")), "contratar uma folha inteira passa do teto");
  ok(LG.capOk(c, cb, vit, LG.capOf(c, "eu") * 0.3, [...vit.players, ...(vit.bench || [])]), "sem a folha atual, cabe");
  // VPC: teto do pool (task 23)
  const ag = cb.teams.gl, glPay = LG.capLoad(c, cb, ag), glCap = LG.capOf(c, ag.lg, ag), glMax = LG.maxSal(c, ag);
  ok(!LG.capOk(c, cb, ag, 1e9), "VPC com teto");
  ok(glPay > glCap || glCap - glPay > glMax || (LG.capOk(c, cb, ag, glCap - glPay) && !LG.capOk(c, cb, ag, glCap - glPay + 1000)), `VPC: teto do pool da ${ag.lg} (${glPay}/${glCap})`);
  ok(LG.capOk({ teams: [] }, cb, vit, 1e9), "sem st.fr, sem teto");
  // fator de dinheiro: 3 sobem 5%, 3 caem 5%, entre 0,6 e 1,6, uma vez por semestre
  const m = JSON.parse(JSON.stringify(c)), ks = () => LG.LAYOUTS.classico.map(lg => m.fr.lg[lg].k);
  LG.money(m); const k1 = ks();
  ok(k1.filter(k => Math.abs(k - 1.05) < 1e-9).length === 3 && k1.filter(k => Math.abs(k - 0.95) < 1e-9).length === 3 && k1.filter(k => k === 1).length === 2, "fator: 3 sobem e 3 caem");
  LG.money(m); ok(JSON.stringify(ks()) === JSON.stringify(k1), "fator: uma vez por semestre");
  for (const lg of LG.LAYOUTS.classico) m.fr.lg[lg].k = 1.6;
  m.year++; LG.money(m); ok(ks().every(k => k <= 1.6 && k >= 0.6) && ks().filter(k => k === 1.6).length === 5, "fator: limite de 1,6");
  ok(LG.capOf(m, "eu") === Math.round(m.fr.lg.eu.cap0 * m.fr.lg.eu.k / 1000) * 1000, "teto acompanha o fator");
  const s0 = { teams: [] }; LG.money(s0); ok(!s0.fr, "sem st.fr, fator não roda");
  // multa do piso acompanha o fator (e o teto mínimo)
  { const L = m.fr.lg.br, raw = Math.round(L.cap0 * L.k / 1000) * 1000; ok(LG.floorOf(m, "br") === Math.round(L.med0 * L.k / 2 * LG.capOf(m, "br") / raw), "piso acompanha o fator"); }
  // Task 23: sem a exceção de +20% na renovação. A renovação segue o teto e o máximo por contrato; a oferta da IA sai do
  // espaço no teto (frOffer), o designado renova acima de 30%, e sem espaço nem para o mínimo o contrato acaba.
  {
    const h = S.newSeason(base, 2027, 4, undefined, { cenario: "franquia", layout: "classico", band: false, home: false }), hb = h.db; S.advanceWeek(h, hb);   // trajetória de antes da task 28
    const t = hb.teams.vit, Sx = S.MK.si(h), L = h.fr.lg.eu, max = () => LG.maxSal(h, t), cap = () => LG.capOf(h, "eu");
    h.gm = { teams: { vit: {} } };
    const nd = t.players.map(id => hb.players[id]).filter(p => !p.ct.dp), p = nd[0]; p.wantsOut = false; p.mor = 90; p.ct.end = Sx;
    const fill = cap() - LG.capLoad(h, hb, t);   // folha exatamente no teto
    p.ct.sal += Math.min(fill, max() - p.ct.sal);
    const rest = cap() - LG.capLoad(h, hb, t); if (rest > 0) { const q = nd[1]; q.ct.sal += rest; }
    ok(LG.capLoad(h, hb, t) >= cap() && !S.MK.renewOk(h, hb, t, p, Math.round(p.ct.sal * 1.2)), "renovação: +20% acima do teto recusado (sem a exceção)");
    const old = p.ct.sal, r20 = S.MK.GM.renew(h, hb, "vit", p.id, { sal: Math.round(old * 1.2), len: 2 }, S.CTX);
    ok(r20 && r20.ok === false && /^Teto salarial: /.test(r20.msg) && p.ct.sal === old, `gestor: renovação com +20% acima do teto barrada (${r20 && r20.msg})`);
    delete h.gm;
    // IA: a oferta de renovação cabe no teto e no máximo por contrato
    const off = S.MK.salaryFor(h, hb, p, t, {});
    ok(off <= old && off <= max() && S.MK.renewOk(h, hb, t, p, off), `IA: oferta de renovação dentro do teto (${off} <= ${old})`);
    p.ct.talk = undefined; delete p.ct.talk;
    S.MK.renewalTalk(h, hb, t, p, {}, S.CTX, () => 0);
    ok(p.ct.end > Sx && p.ct.sal <= max() && !p.ct.dp && LG.capOk(h, hb, t, 0), `IA: renova dentro do teto e do máximo (${old} -> ${p.ct.sal})`);
    // sem espaço nem para o mínimo: o contrato acaba
    const q = hb.players[t.players.find(id => id !== p.id && !hb.players[id].ct.dp)]; q.wantsOut = false; q.mor = 90; q.ct.end = Sx; delete q.ct.talk;
    const qs = q.ct.sal; L.k = 1; for (const x of Object.values(h.fr.lg)) x.cap0 = 1000;   // a faixa (e o teto mínimo) baixos também
    const nf = h.mkt.feed.length;
    S.MK.renewalTalk(h, hb, t, q, {}, S.CTX, () => 0);
    ok(q.ct.talk === "out" && q.ct.sal === qs && h.mkt.feed.slice(nf).some(x => x.k === "fim" && /teto salarial/.test(x.txt)), `sem espaço no teto: o contrato acaba (${q.ct.talk})`);
  }
  // Designado renova acima de 30%; o desconto para ficar (fase vencedora, 28 anos ou mais) decide entre ficar e sair.
  {
    const mk = (age, hot) => {
      const h = S.newSeason(base, 2027, 4, undefined, { cenario: "franquia", layout: "classico" }), hb = h.db; S.advanceWeek(h, hb);
      const t = hb.teams.vit, q = t.players.map(id => hb.players[id]).sort((a, b) => E.ovr(b) - E.ovr(a))[0];
      q.born = h.year - age; h.mkt.hot = hot ? { vit: 1 } : {};
      q.wantsOut = false; q.mor = 90; q.ct.end = S.MK.si(h); delete q.ct.talk;
      for (const id of t.players) if (id !== q.id) delete hb.players[id].ct.dp;
      q.ct.sal = Math.round(S.MK.fairSal(h, q) * 1.6 / 500) * 500; q.ct.dp = true;   // ganha bem acima do que a vit oferece agora
      const off = S.MK.salaryFor(h, hb, q, t, {}), P = S.MK.renewP(h, hb, q, t, {}, off);
      const talk = x => { S.MK.renewalTalk(h, hb, t, q, {}, S.CTX, () => x); return q.ct; };
      return { h, t, q, off, P, talk, Sx: S.MK.si(h) };
    };
    let c1 = mk(26, true);
    ok(c1.off > LG.maxSal(c1.h, c1.t) && c1.off < c1.q.ct.sal, `designado: oferta acima de 30% e abaixo do atual (${c1.off}, máximo ${LG.maxSal(c1.h, c1.t)})`);
    let ct = c1.talk(c1.P + 0.07); ok(ct.end > c1.Sx && ct.sal === c1.off && ct.dp, `designado renova acima de 30% com o desconto da fase vencedora (${ct.sal})`);
    c1 = mk(26, false); ct = c1.talk(c1.P + 0.07); ok(ct.talk === "refused" && ct.end === c1.Sx, "sem desconto: a mesma rng recusa");
    c1 = mk(29, false); ct = c1.talk(c1.P + 0.05); ok(ct.end > c1.Sx && ct.sal === c1.off, "29 anos: desconto para ficar");
  }
  // Task 16: desgaste pela liga. Time em 1º ou 2º da tabela da sua liga, fora do top 10 mundial, acumula topRun; o 3º não.
  {
    const h = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), hb = h.db;
    while (h.week < 6) S.advanceWeek(h, hb);
    const e = h.events.find(x => x.tier === "liga" && x.kind === "liga" && x.lg === "lat"), o = S.ligaTable(e, "total");
    const [a, b, c] = o.slice(0, 3).map(id => hb.teams[id]);
    for (const t of [a, b, c]) delete t.topRun;
    for (let i = 0; i < 5; i++) S.MK.orgWear(h, hb, {}, S.CTX);   // pct vazio: ninguém no top 10 mundial
    ok(a.topRun === 5 && b.topRun === 5, `desgaste: 1º e 2º da liga acumulam topRun fora do top 10 (${a.topRun}, ${b.topRun})`);
    ok(!c.topRun, `desgaste: 3º da liga não acumula (${c.topRun})`);
    const s0 = S.newSeason(base, 2027, 3), t0 = s0.db.teams[s0.teams[0]]; delete t0.topRun;
    S.MK.orgWear(s0, s0.db, {}, S.CTX); ok(!t0.topRun, "desgaste: sem franquia, só o top 10 mundial conta");
  }
  // Review Focus 4 (teto), depois da semana 0
  {
    const g = S.newSeason(base, 2027, 4, undefined, { cenario: "franquia", layout: "classico" }), gb = g.db, gv = gb.teams.vit; S.advanceWeek(g, gb);
    g.gm = { teams: { vit: {} } }; const star = Object.values(gb.players).find(p => !p.team && !p.ret && LG.resident(p, "eu"));
    const antes = JSON.stringify(gv.players) + JSON.stringify(gv.bench || []);
    const r = S.MK.GM.offer(g, gb, "vit", star.id, { fee: 0, sal: LG.capOf(g, "eu"), len: 2 }, S.CTX);
    ok(r && r.ok === false && /^Teto salarial: /.test(r.msg), `gestor: acima do teto recusado com mensagem (${r && r.msg})`);
    const d = LG.dpOf(gb, gv);
    ok(r && (d ? r.msg === `Teto salarial: só o designado pode ganhar mais de $${LG.maxSal(g, gv).toLocaleString("pt-BR")} (30% do teto da EPL), e a ${gv.name} já tem o dela (${gb.players[d].nick}).`
      : r.msg === `Teto salarial: com ${star.nick} a folha da ${gv.name} passaria do teto da EPL ($${LG.capOf(g, "eu").toLocaleString("pt-BR")}).`), `gestor: texto da mensagem do teto (${r && r.msg})`);
    ok(!star.team && JSON.stringify(gv.players) + JSON.stringify(gv.bench || []) === antes, "gestor: recusa do teto não muda nada");
    const busca = S.MK.GM.filter(g, gb, "vit", { status: "livre" });
    ok(busca.length && busca.every(x => !x.blocked || /^Teto salarial: /.test(x.blocked)) && busca.every(x => typeof x.dp === "boolean"), "gestor: busca marca quem passa do teto e a vaga de designado");
    const sub = S.MK.GM.filter(g, gb, "vit", { replace: gv.players[0] });
    ok(sub.every(x => LG.capOk(g, gb, gv, S.MK.salaryFor(g, gb, gb.players[x.pid], gv, {}))), "gestor: substituto que passa do teto não aparece");
    // empréstimo: quem pega emprestado paga o salário, então vale o teto
    const wk = g.week; g.week = 0;
    const lp = Object.values(gb.players).find(p => p.team && p.team !== "vit" && !p.loan && p.ct && p.ct.end >= S.MK.si(g) + 1 && !LG.capOk(g, gb, gv, p.ct.sal));
    const rl = S.MK.GM.loan(g, gb, "vit", lp.id, { fee: 1e7 }, S.CTX);
    ok(rl && rl.ok === false && /^Teto salarial: /.test(rl.msg) && lp.team !== "vit", `gestor: empréstimo acima do teto recusado (${rl && rl.msg})`);
    g.week = wk; delete g.gm;
  }
  // semestre inteiro, com a virada e a janela: nenhuma franquia soma salário acima do teto; ninguém com capFill nem contrato abaixo de $500.
  for (const seed of [3, 4, 7]) {
    const s = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", layout: "classico" }), sb = s.db;
    while (s.week <= 26) S.advanceWeek(s, sb);
    const before = Object.fromEntries(s.teams.map(id => [id, LG.capLoad(s, sb, sb.teams[id])]));
    while (s.sem === 1) S.advanceWeek(s, sb);
    S.advanceWeek(s, sb);   // semana 0 do 2º semestre
    const bad = s.teams.filter(id => { const t = sb.teams[id]; return t.slot && LG.capLoad(s, sb, t) > LG.capOf(s, t.lg) && LG.capLoad(s, sb, t) > (before[id] || 0); });
    ok(!bad.length, `seed ${seed}: nenhuma franquia soma salário acima do teto na janela (${bad.map(id => `${id} ${LG.capLoad(s, sb, sb.teams[id])}/${LG.capOf(s, sb.teams[id].lg)}`).join(", ")})`);
    const over = s.teams.flatMap(id => { const t = sb.teams[id]; return [...t.players, ...(t.bench || [])].map(x => sb.players[x]).filter(p => p && p.ct && p.ct.since === S.MK.si(s) && !p.ct.dp && p.ct.sal > LG.maxSal(s, t)).map(p => `${id}:${p.nick}`); });
    ok(!over.length, `seed ${seed}: contrato novo de não designado acima do máximo (${over.join(", ")})`);
    ok(!Object.values(sb.players).some(p => p.capFill || (p.ct && p.ct.sal < 500)), `seed ${seed}: sem capFill e sem contrato abaixo de $500`);
    ok(s.teams.every(id => { const t = sb.teams[id]; return !t.slot || [...t.players, ...(t.bench || [])].filter(x => sb.players[x] && sb.players[x].ct && sb.players[x].ct.dp).length <= 1; }), `seed ${seed}: no máximo 1 designado por time`);
  }
  // 2 anos (seeds 3 e 7): os melhores jogadores ficam nas vagas e nenhum titular de franquia sai por falta de espaço no teto
  for (const seed of [3, 7]) {
    const s = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", layout: "classico" }), sb = s.db;
    const visto = new Set(), semTeto = new Set();
    while (s.year < 2029) {
      S.advanceWeek(s, sb);
      for (const x of s.mkt.feed) if (!visto.has(x)) { visto.add(x); if (x.k === "fim" && /teto salarial/.test(x.txt) && x.teams && sb.teams[x.teams[0]] && sb.teams[x.teams[0]].slot) semTeto.add(x.pid); }
    }
    ok(s.teams.every(id => !sb.teams[id].players.length || sb.teams[id].lg), `seed ${seed}: 2 anos sem time sem liga`);
    ok(semTeto.size <= 3, `seed ${seed}: ${semTeto.size} jogadores de franquia perdidos no fim do contrato por falta de espaço no teto`);
    const top = Object.values(sb.players).filter(p => !p.ret).sort((a, b) => E.ovr(b) - E.ovr(a)).slice(0, 60);
    const nv = top.filter(p => p.team && sb.teams[p.team] && sb.teams[p.team].slot).length;
    ok(nv >= 45, `seed ${seed}: ${nv} dos 60 melhores em vagas depois de 2 anos`);
    ok(!Object.values(sb.players).some(p => p.capFill), `seed ${seed}: sem capFill depois de 2 anos`);
  }
  // equipe acima do teto (o teto caiu) não é obrigada a dispensar ninguém: só não soma salário
  {
    const g3 = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), gb = g3.db, fur = gb.teams.fur; S.advanceWeek(g3, gb);
    const Sx = S.MK.si(g3), ids = [...fur.players, ...(fur.bench || [])];
    for (const id of ids) gb.players[id].ct.end = Sx + 6;
    fur.budget = 1e9;
    for (const lg of LG.LAYOUTS.classico) g3.fr.lg[lg].cap0 = Math.round(g3.fr.lg[lg].cap0 * 0.4);   // todos os tetos caem
    ok(!LG.capOk(g3, gb, fur, 0), `FURIA acima do teto depois da queda (${LG.capLoad(g3, gb, fur)}/${LG.capOf(g3, "br")})`);
    while (g3.sem === 1) S.advanceWeek(g3, gb);
    const solto = ids.map(id => gb.players[id]).filter(p => !p.team && !p.ret);
    ok(!solto.length, `acima do teto: ninguém dispensado por causa do teto (${solto.map(p => p.nick).join(", ")})`);
  }
  // cota da liga e multa do piso na janela
  const f = S.newSeason(base, 2027, 4, undefined, { cenario: "franquia", layout: "classico" }), fb = f.db, fur = fb.teams.fur;
  for (const id of [...fur.players, ...(fur.bench || [])]) fb.players[id].ct.sal = 1000;
  f.week = 26; S.MK.windowOpen(f, fb, S.CTX);
  const cota = (fur.ledger || []).find(x => x.txt === "Cota da liga"), multa = (fur.ledger || []).find(x => x.txt === "Multa do piso salarial");
  ok(cota && cota.amt === Math.round(0.4 * LG.capOf(f, "br")), "cota da liga: 40% do teto");
  ok(multa && multa.amt < 0 && multa.amt > -LG.floorOf(f, "br"), "multa do piso: paga a diferença");
  const gl = fb.teams.gl;
  ok(!(gl.ledger || []).some(x => x.txt === "Cota da liga" || x.txt === "Multa do piso salarial"), "Ascend sem cota nem piso");
}
// Vagas mudam de dono: venda, fila do Ascend e expansão
{
  const { S } = require("./world.js");
  const v = S.newSeason(base, 2027, 6, undefined, { cenario: "franquia", layout: "classico" }), vb = v.db;
  while (v.week <= 26) S.advanceWeek(v, vb);
  const asc = v.events.find(e => e.tier === "asc" && e.pool === "brl");
  const fila = LG.queue(v, "br");
  ok(fila.length && fila.every(id => vb.teams[id].lg === "br" && !vb.teams[id].slot), "fila: só orgs do Ascend da liga");
  ok(JSON.stringify(fila) === JSON.stringify(S.ligaTable(asc, "total").filter(id => vb.teams[id].lg === "br")), "fila: ordem da tabela final do Ascend");
  ok(JSON.stringify(LG.queue({ teams: [] }, "br")) === "[]", "fila: sem st.fr, vazia");
  const seller = vb.teams.gal; seller.budget = -1e6;   // caixa negativo na janela
  const fq = LG.queue(v, "br"), slot0 = v.fr.lg.br.slots.indexOf("gal"); for (const id of fq.slice(0, 2)) vb.teams[id].budget = Math.max(vb.teams[id].budget || 0, 5e6);   // as 2 primeiras da fila têm caixa para comprar
  S.endSemester(v, vb);
  // Quem subiu pelo playoff de acesso nesta virada não compra: a vaga vendida vai para a 1ª da fila que não subiu.
  const up = new Set((v.fr.sale[`2027-1`] || []).filter(x => x.promo).map(x => x.to)), q0 = fq.find(id => !up.has(id));
  ok(!v.fr.lg.br.slots.includes("gal") && v.fr.lg.br.slots.includes(q0) && v.fr.lg.br.slots.length === 8, "vaga vendida vai para a 1ª da fila");
  ok(v.fr.lg.br.slots.indexOf(q0) === slot0 && vb.teams[q0].slot === true && vb.teams[q0].lg === "br", "comprador entra na vaga");
  ok(vb.teams.gal.slot === false && v.fr.pools.brl.includes("gal") && !v.fr.pools.brl.includes(q0), "quem vende vai para o Ascend");
  ok(v.news.some(n => n.w === 27 && /vaga/i.test(n.text) && n.text.includes(vb.teams.gal.name)), "notícia da venda");
  ok(v.events.some(e => e.tier === "liga" && e.kind === "liga" && e.lg === "br" && e.teams.includes(q0) && !e.teams.includes("gal")), "calendário novo com o comprador");
  // Expansão pelo nível da liga: as 2 melhores do VPC com VRS >= 60% da mediana da franquia, 3 viradas seguidas (com playoff),
  // anunciam; a virada seguinte dá +2 vagas, mesmo com a liga fora do top 2 do coeficiente.
  const strong = lg => { const P = v.vrs.pts; for (const id of v.fr.lg[lg].slots) P[id] = 1000; for (const id of LG.queue(v, lg)) P[id] = 500; for (const id of LG.queue(v, lg).slice(-2)) P[id] = 1500; };
  v.fr.lg.nor.expRun = 2;
  const before = v.fr.lg.nor.slots.length;
  while (v.week <= 26) S.advanceWeek(v, vb);
  strong("nor"); for (const id of LG.queue(v, "nor")) vb.teams[id].budget = 1e8;
  S.endSemester(v, vb);
  ok(v.fr.lg.nor.slots.length === before && v.fr.lg.nor.expAt === `${v.year}-${v.sem}`, `expansão: anunciada, ainda sem vagas novas (${v.fr.lg.nor.slots.length}, ${v.fr.lg.nor.expAt})`);
  ok(v.news.some(n => /NMCS terá \d+ vagas a partir de \d{4}\.\d\. As 2 vagas novas vão para a fila do VPC no fim de \d{4}\.\d/.test(n.text)), "expansão: notícia do anúncio");
  const qn = LG.queue(v, "nor");
  while (v.week <= 26) S.advanceWeek(v, vb);
  for (const id of LG.queue(v, "nor")) vb.teams[id].budget = 1e8;
  const fq2 = LG.queue(v, "nor");
  S.endSemester(v, vb);
  const qn2 = fq2.filter(id => !vb.teams[id].disbanded && !vb.teams[id].orgless).slice(0, 2);   // org que fecha na virada não paga a taxa
  ok(v.fr.lg.nor.slots.length === before + 2, "expansão: +2 vagas");
  ok(qn.length >= 2 && qn2.every(id => v.fr.lg.nor.slots.includes(id) && vb.teams[id].slot), "expansão: vagas para as 2 primeiras da fila");
  ok(v.fr.lg.nor.expRun === 0, "expansão: contador volta a 0");
  const extra = LG.queue(v, "nor").slice(-1)[0]; vb.teams[extra].slot = true; v.fr.lg.nor.slots.push(extra); v.fr.lg.nor.expAt = `${v.year}-${v.sem}`;   // 11 vagas, expansão anunciada
  while (v.week <= 26) S.advanceWeek(v, vb);
  for (const id of LG.queue(v, "nor")) vb.teams[id].budget = 1e8;
  const n12 = v.fr.lg.nor.slots.length; S.endSemester(v, vb);
  ok(n12 === 11 && v.fr.lg.nor.slots.length === 12, `expansão: até 12 vagas (${n12} > ${v.fr.lg.nor.slots.length})`);
  const s0 = { teams: [] }; LG.semesterEnd(s0, { teams: {}, players: {} }, S.CTX); ok(!s0.fr, "sem st.fr, semesterEnd não roda");
}
// Vaga é da org: franquia que fechou ou saiu do CS libera a vaga; elenco sem organização não entra na fila
{
  const { S } = require("./world.js");
  const w = S.newSeason(base, 2027, 7, undefined, { cenario: "franquia", layout: "classico", promo: false }), wb = w.db;   // sem o playoff de acesso: só a regra da vaga que reabre
  while (w.week <= 26) S.advanceWeek(w, wb);
  const ql = LG.queue(w, "br"), ex = ql[0];
  S.MK.goOrgless(w, wb, wb.teams[ex], S.CTX, "teste");
  ok(wb.teams[ex].orgless && !LG.queue(w, "br").includes(ex), "fila: elenco sem organização fica fora");
  const nEu = w.fr.lg.eu.slots.length, nNa = w.fr.lg.na.slots.length, qEu = LG.queue(w, "eu")[0], qNa = LG.queue(w, "na")[0];
  for (const id of [qEu, qNa]) { wb.teams[id].budget = Math.max(wb.teams[id].budget || 0, 5e6); delete wb.teams[id].crisis; }   // a 1ª da fila pode herdar
  const dead = w.fr.lg.eu.slots[3], ol = w.fr.lg.na.slots[2], budOl = wb.teams[ol].budget;
  S.MK.leaveCS(w, wb, wb.teams[dead], S.CTX, "teste");
  S.MK.goOrgless(w, wb, wb.teams[ol], S.CTX, "teste");
  const budOl2 = wb.teams[ol].budget, nL = (wb.teams[ol].ledger || []).length;
  const sales = t => (t.ledger || []).slice(nL).filter(x => /^Venda de /.test(x.txt)).reduce((a, x) => a + x.amt, 0);   // venda de jogador na janela não é pagamento pela vaga
  S.endSemester(w, wb);
  ok(!w.fr.lg.eu.slots.includes(dead) && w.fr.lg.eu.slots[3] === qEu && w.fr.lg.eu.slots.length === nEu, "franquia que fechou: vaga para a 1ª da fila, liga do mesmo tamanho");
  ok(!wb.teams[dead].slot && !w.fr.pools.eu.includes(dead), "franquia que fechou: não vai para o Ascend");
  ok(!w.fr.lg.na.slots.includes(ol) && w.fr.lg.na.slots.includes(qNa) && w.fr.lg.na.slots.length === nNa, "sem organização: perde a vaga");
  ok(wb.teams[ol].slot === false && w.fr.pools.na.includes(ol) && !(wb.teams[ol].ledger || []).some(x => /Venda da vaga/.test(x.txt)) && budOl >= 0 && wb.teams[ol].budget <= budOl2 + 1 + sales(wb.teams[ol]), "sem organização: elenco no Ascend, ninguém recebe pela vaga");
  ok(Object.values(w.fr.lg).every(L => L.slots.every(id => wb.teams[id] && !wb.teams[id].disbanded && !wb.teams[id].orgless)), "nenhuma vaga com org fechada ou sem organização");
}
// Vencedores do playoff de acesso do semestre (a vaga é aplicada na virada).
const promoted = w => new Set(Object.values((w.fr.promo && w.fr.promo.res[`${w.year}-${w.sem}`]) || {}).filter(x => x.win === x.up).map(x => x.up));
// Quem cai no playoff de acesso perde a vaga na própria virada: não serve de org que fecha.
const falls = w => new Set(Object.values((w.fr.promo && w.fr.promo.res[`${w.year}-${w.sem}`]) || {}).filter(x => x.win === x.up).map(x => x.down));
const stays = w => w.fr.lg.lat.slots.find(id => !falls(w).has(id));
// Liga encolhendo: fila do Ascend vazia quando a vaga reabre. A vaga vai para a org sem vaga mais bem ranqueada (VRS)
// da mesma região; sem ninguém, fica aberta (L.open) e entra na virada seguinte.
{
  const { S } = require("./world.js");
  const w = S.newSeason(base, 2027, 7, undefined, { cenario: "franquia", layout: "classico" }), wb = w.db, V = require("../js/core/vrs.js");
  while (w.week <= 26) S.advanceWeek(w, wb);
  for (const id of w.teams) { const t = wb.teams[id]; if (t.lg === "lat" && !t.slot) t.lg = "br"; }
  ok(!LG.queue(w, "lat").length, "lat sem fila no Ascend");
  const n0 = w.fr.lg.lat.slots.length, dead = stays(w);
  const up = promoted(w);   // quem sobe pelo playoff de acesso nesta virada já tem vaga
  const best = w.teams.filter(id => { const t = wb.teams[id]; return !t.slot && !t.orgless && t.region === "Américas" && t.players.length && !up.has(id); }).sort((a, b) => V.pts(w, b) - V.pts(w, a))[0];
  S.MK.leaveCS(w, wb, wb.teams[dead], S.CTX, "teste");
  LG.semesterEnd(w, wb, S.CTX);   // só a virada da liga: o mercado da virada pode criar uma org nova na fila da lat
  ok(w.fr.lg.lat.slots.length === n0 && w.fr.lg.lat.slots.includes(best) && wb.teams[best].lg === "lat", `fila vazia: a vaga vai para a melhor org sem vaga da região (${w.fr.lg.lat.slots[1]} / ${best})`);
  ok(!Object.values(w.fr.pools).some(P => P.includes(best)), "quem entra sai de todos os pools");
  // Ninguém na região: a vaga fica aberta e não some.
  const w2 = S.newSeason(base, 2027, 7, undefined, { cenario: "franquia", layout: "classico" }), wb2 = w2.db;
  while (w2.week <= 26) S.advanceWeek(w2, wb2);
  const am = w2.teams.filter(id => { const t = wb2.teams[id]; return !t.slot && t.region === "Américas"; });
  for (const id of am) { wb2.teams[id].region = "Ásia"; if (wb2.teams[id].lg === "lat") wb2.teams[id].lg = "br"; }
  const d2 = stays(w2), n2 = w2.fr.lg.lat.slots.length;
  S.MK.leaveCS(w2, wb2, wb2.teams[d2], S.CTX, "teste");
  LG.semesterEnd(w2, wb2, S.CTX);
  ok(w2.fr.lg.lat.slots.length === n2 - 1 && w2.fr.lg.lat.open === 1, "sem ninguém na região: a vaga fica aberta");
  for (const id of am) wb2.teams[id].region = "Américas";
  while (w2.sem === 1 || w2.week <= 26) S.advanceWeek(w2, wb2);
  S.endSemester(w2, wb2);
  ok(w2.fr.lg.lat.slots.length === n2 && !w2.fr.lg.lat.open, "a vaga aberta entra na virada seguinte");
}
// Revisão da task 13 (rodada 1).
{
  const { S } = require("./world.js"), V = require("../js/core/vrs.js");
  // o: opções da temporada. B-I1 e B-I2 usam acad: false: sem academias, a leva de jovens livres dá os estrangeiros e os
  // brasileiros livres que eles precisam (com academias, o jovem fica na academia até os 19).
  const turn = (o = {}) => { const w = S.newSeason(base, 2027, 7, undefined, { cenario: "franquia", layout: "classico", ...o }); while (w.week <= 26) S.advanceWeek(w, w.db); return w; };
  const Si = w => w.year * 2 + w.sem - 1;
  const cands = (w, wb) => w.teams.filter(id => { const t = wb.teams[id]; return !t.slot && !t.orgless && t.region === "Américas" && t.players.length && !promoted(w).has(id); }).sort((a, b) => V.pts(w, b) - V.pts(w, a) || (a < b ? -1 : 1));
  const emptyLat = (w, wb) => { for (const id of w.teams) { const t = wb.teams[id]; if (t.lg === "lat" && !t.slot) t.lg = "br"; if (t.region === "Américas") { delete t.crisis; if ((t.budget || 0) < 0) t.budget = 0; } } };
  // A-I1: sem fila, a vaga é da mais bem ranqueada da região, mesmo sem caixa (entra o investidor e o feed avisa).
  {
    const w = turn(), wb = w.db; emptyLat(w, wb);
    const [best, second] = cands(w, wb), dead = stays(w);
    wb.teams[best].budget = 0; wb.teams[second].budget = 5e7;
    S.MK.leaveCS(w, wb, wb.teams[dead], S.CTX, "teste");
    LG.semesterEnd(w, wb, S.CTX);
    const e = w.fr.sale[`${w.year}-${w.sem}`].find(x => x.from === dead);
    ok(w.fr.lg.lat.slots.includes(best) && e && e.to === best && e.inv && e.fee === 0, `A-I1: vaga para a mais bem ranqueada sem caixa (${e && e.to} / ${best}), com investidor`);
    ok(w.news.some(n => n.y === w.year && n.s === w.sem && n.text.includes(wb.teams[best].name) && /não tem caixa/.test(n.text)), "A-I1: o feed diz que ela não tinha caixa");
  }
  // A-I3: org em crise ou com caixa negativo não herda a vaga.
  {
    const w = turn(), wb = w.db; emptyLat(w, wb);
    const [a, b, c] = cands(w, wb), dead = stays(w);
    wb.teams[a].crisis = { si: Si(w), until: Si(w) + 2, k: "teste" }; wb.teams[b].budget = -1000;
    S.MK.leaveCS(w, wb, wb.teams[dead], S.CTX, "teste");
    LG.semesterEnd(w, wb, S.CTX);
    ok(w.fr.lg.lat.slots.includes(c), `A-I3: crise (${a}) e caixa negativo (${b}) ficam fora; entra ${c} (${w.fr.lg.lat.slots[1]})`);
  }
  // A-I2 / B-I3: checagem de import numa equipe sem liga com st.fr vira erro de estado.
  {
    const w = S.newSeason(base, 2027, 7, undefined, { cenario: "franquia", layout: "classico" }), wb = w.db, t = { ...wb.teams.fur, id: "sem-liga-teste" };
    delete t.lg; LG.stateErrors.splice(0);
    S.MK.regionOk(wb, t, t.players, w);
    ok(LG.stateErrors.includes("sem-liga-teste"), "A-I2: regionOk sem t.lg com st.fr fica em stateErrors");
    LG.stateErrors.splice(0);
  }
  // B-I1: equipe criada no editor no meio da corrida entra no Ascend da liga dela.
  {
    const w = turn({ acad: false }), wb = w.db, fa = Object.values(wb.players).filter(p => S.MK.isFree(w, p) && p.country === "BR").slice(0, 5);
    wb.teams.editada = { id: "editada", name: "Editada", tag: "EDT", region: "Américas", color: "#123456", custom: true, active: true, maps: { ...wb.teams.fur.maps }, players: fa.map(p => p.id), bench: [], budget: 300000, ledger: [] };
    for (const p of fa) p.team = "editada";
    const SI = S.MK.si(w); for (const p of fa) p.ct = { team: "editada", sal: 20000, end: SI + 4, since: SI };   // com contrato: o bônus de casa não os leva
    S.endSemester(w, wb);
    const t = wb.teams.editada, asc = w.events.find(e => e.tier === "asc" && e.pool === "brl");
    ok(w.teams.includes("editada") && t.lg === "br" && t.slot === false && w.fr.pools.brl.includes("editada"), `B-I1: equipe do editor ganha liga e pool (${t.lg})`);
    ok(asc && asc.teams.includes("editada"), "B-I1: e joga o Ascend no semestre seguinte");
  }
  // B-I2: org que volta mantém só os da casa que cabem no teto e no limite de imports, os melhores primeiro.
  {
    const w = turn({ acad: false }), wb = w.db, X = S.MK.nextInactive(w, wb, "Europa");
    const foreign = Object.values(wb.players).filter(p => S.MK.isFree(w, p) && S.MK.bigOf(p.country) !== "Europa").sort((a, b) => require("./world.js").E.ovr(b) - require("./world.js").E.ovr(a)).slice(0, 5);
    X.players = foreign.map(p => p.id); for (const p of foreign) p.team = X.id;
    const pct = S.MK.rankPct(w, wb, S.CTX);
    ok(S.MK.createOrgFor(w, wb, "Europa", pct, S.CTX) && X.active, `B-I2: ${X.id} volta`);
    ok(X.lg && LG.importCount(wb, X) <= 2, `B-I2: no máximo 2 imports entre os titulares (${X.lg}: ${LG.importCount(wb, X)})`);
    ok(LG.capOk(w, wb, X, 0), `B-I2: folha dentro do teto (${S.MK.payroll(wb, X)}/${LG.capOf(w, X.lg)})`);
    const out = foreign.filter(p => p.team !== X.id);
    ok(out.length && out.every(p => !p.team), "B-I2: quem não cabe fica livre");
  }
}
// Tabela da liga (CSFormats.ligaRows): o desempate pelo VRS pode mudar o top 4 do turno depois da copa montada, mas o
// destaque segue os times que a copa tem. Seed 4, apac, semana 22 (a diferença é forçada na tabela do turno: com o
// confronto direto e o saldo de rounds antes do VRS, ela quase nunca acontece sozinha).
{
  const { S } = require("./world.js"), F = require("../js/ui/formats.js");
  const st = S.newSeason(base, 2027, 4, undefined, { cenario: "franquia", layout: "classico" });
  while (st.week < 22) S.advanceWeek(st, st.db);
  const srt = l => [...l].sort().join(), e = st.events.find(x => x.tier === "liga" && x.kind === "liga" && x.lg === "apac");
  const copa = st.events.find(x => x.kind === "copa" && x.lg === "apac"), rows = F.ligaRows(e, null, st);
  const fora = e.teams.find(id => !copa.teams.includes(id)), t0 = e.liga.table[fora].t.pts;
  e.liga.table[fora].t.pts = 999;
  ok(srt(S.ligaTable(e, "turno").slice(0, 4)) !== srt(copa.teams), "top 4 do turno de agora difere da copa (caso coberto)");
  ok(srt(rows.filter(r => r.cup).map(r => r.id)) === srt(copa.teams), "destaque da copa do turno = times da copa");
  ok(srt(rows.filter(r => r.msi).map(r => r.id)) === srt(copa.order.slice(0, 2)), "MSI = finalistas da copa");
  for (const L of st.events.filter(x => x.tier === "liga" && x.kind === "liga")) {
    const po = st.events.find(x => x.kind === "playoffs" && x.lg === L.lg), r = F.ligaRows(L, null, st).filter(x => x.po).map(x => x.id);
    ok(srt(r) === srt(po.teams.length ? po.teams : S.ligaTable(L, "total").slice(0, 4)), `${L.lg}: destaque dos playoffs`);
  }
  e.liga.table[fora].t.pts = t0;
  while (st.week <= 22) S.advanceWeek(st, st.db);
  const po = st.events.find(x => x.kind === "playoffs" && x.lg === "apac");
  ok(po.teams.length === 4 && srt(F.ligaRows(e, null, st).filter(x => x.po).map(x => x.id)) === srt(po.teams), "depois dos playoffs, o destaque segue os times deles");
}
// Pontuação do vôlei e desempates da liga: série vencida sem perder mapa 3/0, com mapa perdido 2/1. Desempate: pontos,
// confronto direto (mini-tabela entre os empatados), saldo de mapas, saldo de rounds e VRS.
{
  const { S } = require("./world.js");
  // Liga forjada: rows = { id: [pts, rd, rr] }; games = rodadas de [a, b, mapas de a, mapas de b].
  const liga = (rows, games = [], { turn = 9, vrs = {} } = {}) => {
    const series = [], rounds = games.map(g => ({ list: g.map(([a, b, wa, wb]) => ({ a, b, idx: series.push({ a, b, w: [wa, wb], maps: [] }) - 1 })) }));
    const row = ([pts, rd, rr]) => ({ j: 0, w: 0, l: 0, pts, rd, ...(rr == null ? {} : { rr }), t: { j: 0, w: 0, pts, rd, ...(rr == null ? {} : { rr }) } });
    return { teams: Object.keys(rows), series, rounds, liga: { turn, vrs, table: Object.fromEntries(Object.entries(rows).map(([id, v]) => [id, row(v)])) } };
  };
  const eq = (e, want, m, from) => { const got = S.ligaTable(e, from).join(); ok(got === want, `${m} (${got})`); };
  eq(liga({ x: [6, 5], y: [6, 1] }, [[["y", "x", 2, 1]]]), "y,x", "confronto direto vence o saldo de mapas");
  eq(liga({ x: [6, 1], y: [6, 5] }, [[["x", "y", 2, 1]], [["y", "x", 2, 0]]]), "y,x", "confronto direto em pontos, não em vitórias (2+0 x 1+3)");
  // 3 empatados: mini-tabela a 2 pts + 0, b 1 + 3, c 3 + 0 ... só entre eles (o 2-0 de a sobre z não conta).
  eq(liga({ a: [9, 9], b: [9, 0], c: [9, 5], z: [0, 0] }, [[["a", "b", 2, 1]], [["b", "c", 2, 0]], [["c", "a", 2, 1], ["a", "z", 2, 0]]]), "b,a,c,z", "3 empatados: mini-tabela entre eles (b 4, a 3, c 2)");
  eq(liga({ x: [6, 1, 30], y: [6, 3, -5] }), "y,x", "sem confronto: saldo de mapas");
  eq(liga({ x: [6, 2, -4], y: [6, 2, 7] }), "y,x", "mesmo saldo de mapas: saldo de rounds");
  eq(liga({ x: [6, 2], y: [6, 2, 1] }), "y,x", "save antigo sem rr conta como 0");
  eq(liga({ x: [6, 2, 3], y: [6, 2, 3] }, [], { vrs: { y: 10 } }), "y,x", "tudo igual: VRS");
  eq(liga({ x: [6, 2, 3], y: [6, 2, 3] }), "x,y", "tudo igual: ordem de e.teams");
  const volta = liga({ x: [6, 1], y: [6, 5] }, [[["x", "y", 2, 1]], [["y", "x", 2, 0]]], { turn: 1 });
  eq(volta, "x,y", "no turno, só o confronto do turno", "turno");
  eq(volta, "y,x", "no total, os dois confrontos");
}
// Liga jogada: pontos, saldo de mapas e de rounds conferem com as séries (turno e total).
{
  const { S } = require("./world.js");
  const st = S.newSeason(base, 2027, 6, undefined, { cenario: "franquia", layout: "classico", ligaBo: 3 });   // MD3 com pontos do vôlei (opção interna)
  while (st.week < 14) S.advanceWeek(st, st.db);
  let v21 = 0;
  for (const e of st.events.filter(x => x.kind === "liga" && x.lg)) {
    for (const [from, rds] of [["total", e.rounds], ["turno", e.rounds.slice(0, e.liga.turn)]]) {
      const T = Object.fromEntries(e.teams.map(id => [id, { pts: 0, rd: 0, rr: 0 }]));
      let n = 0;
      for (const rd of rds) for (const slot of rd.list) {
        const c = e.series[slot.idx], wa = c.w[0] > c.w[1], lw = Math.min(...c.w);
        const W = T[wa ? c.a : c.b], L = T[wa ? c.b : c.a];
        W.pts += lw ? 2 : 3; L.pts += lw ? 1 : 0; n++; if (lw) v21++;
        for (const m of c.maps) { T[c.a].rr += m.s[0] - m.s[1]; T[c.b].rr += m.s[1] - m.s[0]; }
        T[c.a].rd += c.w[0] - c.w[1]; T[c.b].rd += c.w[1] - c.w[0];
      }
      const row = id => from === "turno" ? e.liga.table[id].t : e.liga.table[id];
      const bad = e.teams.filter(id => ["pts", "rd", "rr"].some(k => row(id)[k] !== T[id][k]));
      ok(n && !bad.length, `${e.id} (${from}): pontos e saldos conferem com as séries: ${bad.slice(0, 3).map(id => `${id} ${JSON.stringify(row(id))} x ${JSON.stringify(T[id])}`).join("; ")}`);
      ok(e.teams.reduce((a, id) => a + row(id).pts, 0) === 3 * n, `${e.id} (${from}): soma dos pontos = 3 x séries`);
    }
  }
  ok(v21 > 0, "houve série 2-1 (caso coberto)");
}
// Task 19: cada metade do semestre é um todos contra todos completo, k turnos (legsPerHalf), em 9 semanas, 1 ou 2
// rodadas por semana. MD3 (vôlei) ou MD1 (só vitória) pela opção do cenário (st.fr.bo, opts.ligaBo).
{
  const { S } = require("./world.js");
  const want = { 4: 4, 5: 3, 6: 3, 7: 2, 8: 2, 9: 2, 10: 2, 11: 1, 12: 1, 13: 1, 14: 1, 15: 1, 16: 1 };
  ok(Object.entries(want).every(([n, k]) => LG.legsPerHalf(+n) === k), `legsPerHalf de 4 a 16 (${Object.keys(want).map(n => LG.legsPerHalf(+n)).join()})`);
  for (let n = 4; n <= 16; n++) {
    const W = LG.ligaWeeks(n), r = n % 2 ? n : n - 1, k = LG.legsPerHalf(n), c = {};
    for (const w of W) c[w] = (c[w] || 0) + 1;
    const weeks = [1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 15, 16, 17, 18, 19, 20, 21];
    ok(W.length === 2 * k * r && Object.keys(c).every(w => weeks.includes(+w)) && weeks.every(w => c[w] >= 1 && c[w] <= 2), `ligaWeeks(${n}): ${2 * k * r} rodadas, 1 ou 2 por semana, sem semana parada`);
    const dbl = weeks.slice(0, 9).filter(w => c[w] === 2);
    ok(dbl.length < 2 || dbl.length === 9 || dbl.join() !== weeks.slice(0, dbl.length).join(), `ligaWeeks(${n}): semanas duplas espalhadas, não todas no começo (${dbl})`);
  }
  const d0 = S.newSeason(base, 2027, 5, undefined, { cenario: "franquia", layout: "classico" });
  ok(d0.fr.bo === 1 && d0.events.filter(e => e.kind === "liga").every(e => S.ligaBo(e) === 1), "franquia é MD1 por padrão (ligaBo: 3 só como opção interna)");
  for (const bo of [3, 1]) {
    const st = S.newSeason(base, 2027, 5, undefined, { cenario: "franquia", layout: "classico", ligaBo: bo });
    ok(st.fr.bo === bo, `st.fr.bo = ${bo}`);
    const ligas = st.events.filter(e => e.kind === "liga");
    ok(ligas.every(e => e.fmt.stages[0].bo === bo), `MD${bo}: a liga e o VPC jogam MD${bo}`);
    for (const e of ligas) {
      const W = e.phases.map(p => p.week);
      const okw = [1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 15, 16, 17, 18, 19, 20, 21].every(w => W.filter(x => x === w).length >= 1 && W.filter(x => x === w).length <= 2);
      if (e.teams.length >= 3) ok(okw, `MD${bo} ${e.name}: rodada em toda semana de 1-9 e 13-21, no máximo 2`);
    }
    while (st.week <= 10) S.advanceWeek(st, st.db);
    const top4 = Object.fromEntries(ligas.filter(e => e.tier === "liga").map(e => [e.lg, S.ligaTable(e, "turno").slice(0, 4)]));   // logo depois da copa
    while (st.week <= 22) S.advanceWeek(st, st.db);
    for (const e of ligas) {
      const k = LG.legsPerHalf(e.teams.length), L = e.liga, half = (a, b) => L.sched.slice(a, b).flat();
      const meets = (rs, x, y) => rs.filter(([a, b]) => (a === x && b === y) || (a === y && b === x)).length;
      const pairs = e.teams.flatMap((x, i) => e.teams.slice(i + 1).map(y => [x, y]));
      const h1 = half(0, L.turn), h2 = half(L.turn);
      ok(L.turn === L.sched.length / 2 && pairs.every(([x, y]) => meets(h1, x, y) === k && meets(h2, x, y) === k), `MD${bo} ${e.name}: cada metade, cada par se enfrenta ${k} vez(es)`);
      ok(e.teams.every(id => L.table[id].t.j === k * (e.teams.length - 1) && L.table[id].j === 2 * L.table[id].t.j), `MD${bo} ${e.name}: tabela t = metade 1 completa`);
      if (e.tier === "liga") {
        const cup = st.events.find(x => x.kind === "copa" && x.lg === e.lg);
        ok(cup.teams.length === 4 && [...cup.teams].sort().join() === [...top4[e.lg]].sort().join(), `MD${bo} ${e.name}: copa com exatamente os 4 primeiros da metade 1`);
      }
      if (bo === 1) {
        ok(e.series.every(c => Math.max(...c.w) === 1), `${e.name}: séries MD1`);
        ok(e.teams.every(id => L.table[id].pts === L.table[id].w && L.table[id].t.pts === L.table[id].t.w), `${e.name}: MD1 vale 1 ponto por vitória`);
        const o = S.ligaTable(e, "total");
        ok(o.every((id, i) => !i || L.table[o[i - 1]].w >= L.table[id].w), `${e.name}: MD1 ordena por vitórias`);
      }
    }
    if (bo === 1) {
      const fin = st.events.filter(x => x.kind === "playoffs" || x.kind === "copa" || x.kind === "lc" || x.tier === "msi");
      ok(fin.every(x => x.series.every(c => Math.max(...c.w) >= 2)), "MD1: copa, Finals, Last Chance e Premier Cup seguem MD3/MD5");
    }
  }
  // MD1, desempate: vitórias, confronto direto, saldo de rounds (o saldo de mapas não conta), VRS.
  const md1 = (rows, games = []) => {
    const series = [], rounds = games.map(g => ({ list: g.map(([a, b, wa, wb]) => ({ a, b, idx: series.push({ a, b, w: [wa, wb], maps: [] }) - 1 })) }));
    const row = ([w, rd, rr]) => ({ j: 0, w, l: 0, pts: w, rd, rr, t: { j: 0, w, pts: w, rd, rr } });
    return { teams: Object.keys(rows), series, rounds, fmt: { stages: [{ type: "liga", bo: 1 }] }, liga: { turn: 9, vrs: {}, table: Object.fromEntries(Object.entries(rows).map(([id, v]) => [id, row(v)])) } };
  };
  ok(S.ligaTable(md1({ x: [3, 5, 0], y: [3, 1, 9] })).join() === "y,x", "MD1: saldo de rounds antes do saldo de mapas");
  ok(S.ligaTable(md1({ x: [3, 1, 9], y: [3, 1, 0] }, [[["y", "x", 1, 0]]])).join() === "y,x", "MD1: confronto direto antes do saldo de rounds");
  const F = require("../js/ui/formats.js");
  const st1 = S.newSeason(base, 2027, 5, undefined, { cenario: "franquia", layout: "classico" });
  S.advanceWeek(st1, st1.db);
  const e1 = st1.events.find(x => x.kind === "liga" && x.lg === "br"), r1 = F.ligaRows(e1, null, st1);
  ok(r1.length && r1.every(r => r.md1), "ligaRows marca MD1");
}
// Task 23: teto mínimo, teto do VPC por pool, jogador designado, desmonte na fundação e mercado livre na semana 0.
{
  const { S, E } = require("./world.js");
  const st = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), db = st.db, LGS = LG.LAYOUTS.classico;
  // Task 28: faixa de teto. Todo teto entre 60% e 130% da média dos tetos brutos (cap0 vezes o fator) das 8 ligas.
  const r1k = v => Math.round(v / 1000) * 1000, raw = lg => r1k(st.fr.lg[lg].cap0 * st.fr.lg[lg].k);
  const band = (s, rw) => { const mean = LGS.reduce((a, lg) => a + rw(lg), 0) / LGS.length; return lg => Math.min(r1k(1.3 * mean), Math.max(rw(lg), r1k(0.6 * mean))); };
  ok(JSON.stringify(st.fr.band) === JSON.stringify({ max: 1.3, min: 0.6, step: 0.03 }), `faixa de teto ligada por padrão (${JSON.stringify(st.fr.band)})`);
  // Bônus de casa (15%): na liga em que é residente, a oferta conta 15% a mais (acceptP e renewP); fora dela, nada muda.
  ok(st.fr.home === 0.15, `bônus de casa de 15% por padrão (${st.fr.home})`);
  { const db = st.db, MK = S.MK, t = db.teams.fur, pct = {};
    st.fr.home = 0; const br = Object.values(db.players).find(p => p.team && p.team !== "fur" && !p.ret && p.country === "BR" && MK.acceptP(st, db, p, t, pct) > 0.1 && MK.acceptP(st, db, p, t, pct) < 0.85); st.fr.home = 0.15;
    const ar = Object.values(db.players).find(p => p.team && p.team !== "fur" && !p.ret && p.country === "AR");
    const with_ = [MK.acceptP(st, db, br, t, pct), MK.acceptP(st, db, ar, t, pct)], rb = MK.renewP(st, db, br, t, pct, 50000);
    st.fr.home = 0; const without = [MK.acceptP(st, db, br, t, pct), MK.acceptP(st, db, ar, t, pct)], rb0 = MK.renewP(st, db, br, t, pct, 50000); st.fr.home = 0.15;
    ok(with_[0] > without[0] && rb > rb0, `bônus de casa: brasileiro na CBCS aceita mais fácil (${with_[0].toFixed(3)} > ${without[0].toFixed(3)}; renovação ${rb.toFixed(3)} > ${rb0.toFixed(3)})`);
    ok(with_[1] === without[1], `bônus de casa: argentino na CBCS não ganha (${with_[1]} = ${without[1]})`); }
  { const f = band(st, raw); ok(LGS.every(lg => LG.capOf(st, lg) === f(lg)), `faixa: teto = bruto preso entre 60% e 130% da média (${LGS.map(lg => `${lg} ${raw(lg)}>${LG.capOf(st, lg)}`).join(", ")})`);
    ok(LGS.some(lg => raw(lg) !== LG.capOf(st, lg)), "faixa: alguma liga presa (caso coberto)"); }
  { const o = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico", band: false }), m0 = LGS.reduce((a, lg) => a + o.fr.lg[lg].cap0, 0) / LGS.length;
    ok(!o.fr.band && LGS.every(lg => st.fr.lg[lg].cap0 === r1k((o.fr.lg[lg].cap0 + m0) / 2)), `faixa: teto de partida na metade do caminho para a média (${LGS.map(lg => `${lg} ${o.fr.lg[lg].cap0}>${st.fr.lg[lg].cap0}`).join(", ")})`); }
  ok(LGS.every(lg => { const L = st.fr.lg[lg]; return LG.floorOf(st, lg) === Math.round(L.med0 * L.k / 2 * LG.capOf(st, lg) / raw(lg)); }), "piso acompanha o teto novo");
  { const m = JSON.parse(JSON.stringify(st)); for (const lg of LGS) m.fr.lg[lg].k = lg === "eu" ? 1.6 : 0.6; const f = band(m, lg => r1k(m.fr.lg[lg].cap0 * m.fr.lg[lg].k));
    ok(LGS.every(lg => LG.capOf(m, lg) === f(lg)), "faixa recalculada com o fator de dinheiro");
    // passo de 3% por semestre
    for (const lg of LGS) m.fr.lg[lg].k = 1; m.year++; LG.money(m); const k = LGS.map(lg => m.fr.lg[lg].k);
    ok(k.filter(x => Math.abs(x - 1.03) < 1e-9).length === 3 && k.filter(x => Math.abs(x - 0.97) < 1e-9).length === 3, `faixa: o fator anda 3% por semestre (${k.join(", ")})`); }
  // Save antigo (sem st.fr.band): ganha a faixa ao carregar, valendo da próxima virada; o teto de partida não é refeito;
  // a notícia sai na virada.
  { const o = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico", band: false }), cap0 = LGS.map(lg => o.fr.lg[lg].cap0), cap = LGS.map(lg => LG.capOf(o, lg));
    delete o.fr.band; delete o.fr.home;   // como um save de antes da task 28
    LG.ensure(o);
    ok(o.fr.home === 0.15, `save antigo: bônus de casa de 15% ao carregar (${o.fr.home})`);
    ok(o.fr.band && o.fr.band.max === 1.3 && o.fr.band.min === 0.6 && o.fr.band.step === 0.03 && o.fr.band.from === S.MK.si(o) + 1, `save antigo: faixa ao carregar (${JSON.stringify(o.fr.band)})`);
    ok(JSON.stringify(LGS.map(lg => o.fr.lg[lg].cap0)) === JSON.stringify(cap0) && JSON.stringify(LGS.map(lg => LG.capOf(o, lg))) === JSON.stringify(cap), "save antigo: teto de partida e teto do semestre não mudam");
    const ob = o.db, s0 = o.sem;
    while (o.sem === s0 || o.week !== 0) S.advanceWeek(o, ob);
    const f = band(o, lg => r1k(o.fr.lg[lg].cap0 * o.fr.lg[lg].k)), hits = o.news.filter(x => /Novo regulamento financeiro: tetos entre 60% e 130% da média/.test(x.text));
    ok(hits.length === 1 && !o.fr.bandNews, `save antigo: uma notícia do regulamento na virada (${hits.length})`);
    ok(LGS.every(lg => LG.capOf(o, lg) === f(lg)), "save antigo: faixa vale depois da virada"); }
  for (const k of LG.pools(st)) { const P = LG.POOLS[k];
    const want = Math.round(0.4 * P.feeds.reduce((a, lg) => a + LG.capOf(st, lg), 0) / P.feeds.length / 1000) * 1000;
    ok(LG.poolCap(st, k) === want && P.feeds.every(lg => LG.capOf(st, lg, { slot: false, lg }) === want), `teto do VPC ${k}: 40% da média dos tetos que ele alimenta (${LG.poolCap(st, k)}/${want})`);
    ok(P.feeds.every(lg => LG.maxSal(st, { slot: false, lg }) === Math.round(0.2 * want)), `máximo por contrato no VPC ${k}: 20% do teto do pool`);
  }
  ok(LGS.every(lg => LG.maxSal(st, { slot: true, lg }) === Math.round(0.3 * LG.capOf(st, lg))), "máximo do não designado: 30% do teto");
  // Começo: semana 0, elencos da base (vazio fica vazio), desmonte feito.
  ok(st.week === 0, `franquia começa na semana 0 (${st.week})`);
  const empty = Object.values(base.teams).filter(t => !t.players.length && db.teams[t.id] && st.teams.includes(t.id)).map(t => t.id);
  ok(empty.includes("faze") && empty.every(id => db.teams[id].players.length === 0 && !(db.teams[id].bench || []).length), `equipe vazia na base segue vazia até a semana 0 (${empty.filter(id => db.teams[id].players.length).join(", ")})`);
  ok(["og", "ence", "havu"].every(id => db.teams[id] && db.teams[id].active && !db.teams[id].players.length), "orgs do VPC inativas na base entram vazias");
  const slotT = st.teams.map(id => db.teams[id]).filter(t => t.slot), vpcT = st.teams.map(id => db.teams[id]).filter(t => t.lg && !t.slot);
  const sal = p => (p && p.ct && p.ct.sal) || 0, roster = t => [...t.players, ...(t.bench || [])].map(id => db.players[id]).filter(Boolean);
  const badT = slotT.filter(t => {
    const b = base.teams[t.id] ? base.teams[t.id].players : [], pl = roster(t), max = LG.maxSal(st, t);
    return pl.length > 3 || pl.some(p => !LG.resident(p, t.lg)) || (b.length >= 5 && b.length - pl.length < 2) || pl.filter(p => p.ct.dp).length > 1
      || pl.some(p => !p.ct.dp && sal(p) > max) || pl.some(p => p.ct.dp && sal(p) <= max) || !LG.capOk(st, db, t, 0) || pl.some(p => !b.includes(p.id));
  });
  ok(!badT.length, `desmonte: núcleo de até 3 residentes, 2+ dispensados, 1 designado no máximo, folha no teto (${badT.map(t => t.id).join(", ")})`);
  const rel = Object.values(db.players).filter(p => !p.team && slotT.some(t => base.teams[t.id] && base.teams[t.id].players.includes(p.id)));
  ok(rel.length >= 2 * slotT.filter(t => base.teams[t.id] && base.teams[t.id].players.length >= 5).length && rel.every(p => !p.ct && !p.retired), `desmonte: dispensados viram livres (${rel.length})`);
  ok(!slotT.some(t => (t.ledger || []).some(x => /Rescisão/.test(x.txt))), "desmonte: sem multa");
  ok(slotT.filter(t => roster(t).some(p => p.ct.dp)).length > 0, "algum time começa com designado (caso coberto)");
  const mg = db.teams.mglz, mgl = roster(mg), mgDp = mgl.find(p => p.ct.dp);
  ok(mgDp && mgDp.nick === "910" && mgl.length === 3 && mgl.filter(p => p !== mgDp).every(p => sal(p) <= LG.maxSal(st, mg)), `MongolZ: 910 designado e 2 residentes abaixo do máximo (${mgl.map(p => `${p.nick} ${sal(p)}${p.ct.dp ? " D" : ""}`).join(", ")})`);
  const vbad = vpcT.flatMap(t => roster(t).filter(p => sal(p) > LG.maxSal(st, t)).map(p => `${t.id}:${p.nick}`));
  ok(!vbad.length, `desmonte do VPC: ninguém acima de 20% do teto do pool (${vbad.join(", ")})`);
  ok(Object.values(db.players).every(p => !p.ct || p.ct.sal >= 500), "desmonte: nenhum contrato abaixo de $500");
  // Veteranos de partida (revelação, awards.js): os craques da base contam mesmo com os elencos desmontados.
  { const v = new Set(st.vet0), top = Object.values(base.players).filter(p => p.team && base.teams[p.team] && base.teams[p.team].active !== false).sort((a, b) => E.ovr(b) - E.ovr(a)).slice(0, 10);
    ok(top.every(p => v.has(p.id)), `vet0 tem os 10 melhores da base (${top.filter(p => !v.has(p.id)).map(p => p.nick).join(", ")})`); }
  // Jogador do cenário local gerado para fechar o elenco: o maior salário que cabe no teto, nunca abaixo de $500. Exceção de
  // emergência: com $200 de espaço, os dois locais assinam por $500 e a equipe fica acima do teto, com 5. Nenhum gerado
  // sobra no banco de dados, e um 2º fillTeam não gera mais ninguém.
  {
    const w = JSON.parse(JSON.stringify(st)), wd = w.db, t = wd.teams[slotT.find(x => x.players.length === 3 && !x.players.some(id => db.players[id].ct.dp)).id];
    for (const p of Object.values(wd.players)) if (!p.team && !p.ret) p.ret = true;   // nenhum livre: só o cenário local
    const cap = LG.capOf(w, t.lg), [a, b2, c3] = t.players.map(id => wd.players[id]);
    a.ct.sal = b2.ct.sal = Math.floor(0.3 * cap / 1000) * 1000; c3.ct.sal = cap - a.ct.sal - b2.ct.sal - 200;   // sobram $200
    const n0 = Object.keys(wd.players).length;
    S.MK.fillTeam(w, wd, t.id, S.CTX);
    const gen = t.players.map(id => wd.players[id]).filter(p => p.gen);
    ok(t.players.length === 5 && gen.length === 2 && gen.every(p => p.ct.sal === 500), `local de emergência: 5 jogadores, os locais por $500 (${t.players.length}, ${gen.map(p => p.ct.sal).join(", ")})`);
    ok(LG.capLoad(w, wd, t) === cap + 800 && !LG.capOk(w, wd, t, 0), `local de emergência: a folha conta e passa do teto (${LG.capLoad(w, wd, t)}/${cap})`);
    ok(Object.keys(wd.players).length - n0 <= 2, `nenhum gerado sobra no banco de dados (${Object.keys(wd.players).length - n0})`);
    ok(!Object.values(wd.players).some(p => p.ct && p.ct.sal < 500), "nenhum contrato abaixo de $500");
    const n1 = Object.keys(wd.players).length; S.MK.fillTeam(w, wd, t.id, S.CTX);
    ok(Object.keys(wd.players).length === n1, "equipe completa: fillTeam não gera ninguém");
  }
  // Designado conta 30% do teto; não designado nunca passa de 30%.
  {
    const w = JSON.parse(JSON.stringify(st)), wd = w.db, wT = slotT.map(t => wd.teams[t.id]), wr = t => [...t.players, ...(t.bench || [])].map(id => wd.players[id]).filter(Boolean);   // cópia: o estado mexido aqui não vaza
    const t = wT.find(x => wr(x).length === 3 && !wr(x).some(p => p.ct.dp)), cap = LG.capOf(w, t.lg), max = LG.maxSal(w, t), [a, b2] = wr(t);
    const load0 = LG.capLoad(w, wd, t);
    a.ct.sal = Math.round(cap * 0.9); a.ct.dp = true;
    ok(LG.capLoad(w, wd, t) === max + wr(t).filter(p => p !== a).reduce((s, p) => s + sal(p), 0), `designado conta 30% do teto (${LG.capLoad(w, wd, t)}, antes ${load0})`);
    ok(!LG.capOk(w, wd, t, max + 1000), "com designado, contrato acima de 30% não cabe");
    ok(LG.capOk(w, wd, t, max + 1000, [a.id]), "sem o designado, a vaga de designado abre");
    ok(!S.MK.renewOk(w, wd, t, b2, max + 1000), "renovação de não designado acima de 30%: não");
    ok(S.MK.renewOk(w, wd, t, a, Math.round(cap * 0.95)), "renovação do designado pode passar de 30%");
    const c3 = wr(t).find(p => p !== a && p !== b2), keep = [b2.ct.sal, c3.ct.sal];
    b2.ct.sal = Math.round(0.25 * cap); c3.ct.sal = cap - max - b2.ct.sal;   // folha (designado a 30%) exatamente no teto
    ok(LG.capLoad(w, wd, t) === cap && !S.MK.renewOk(w, wd, t, b2, Math.round(b2.ct.sal * 1.2)), "sem a exceção de +20% na renovação");
  }
  // Oferta pelo espaço no teto: um time do fundo com a vaga de designado livre bate a oferta do topo pelo mesmo craque.
  {
    const w = JSON.parse(JSON.stringify(st)), wd = w.db, wT = slotT.map(t => wd.teams[t.id]), wr = t => [...t.players, ...(t.bench || [])].map(id => wd.players[id]).filter(Boolean);   // cópia: o estado mexido aqui não vaza
    const pct = S.MK.boardPct(w, wd, S.CTX), lg = "apac", ap = wT.filter(t => t.lg === lg).sort((x, y) => (pct[y.id] ?? 0) - (pct[x.id] ?? 0));
    const top = ap.find(t => wr(t).some(p => p.ct.dp));
    const star = Object.values(wd.players).find(p => !p.team && !p.ret && LG.resident(p, lg) && E.ovr(p) >= 70);
    const at0 = { ...star.attrs };
    while (S.MK.fairSal(w, star) < 1.4 * LG.maxSal(w, top)) for (const a of Object.keys(star.attrs)) star.attrs[a] = Math.min(99, star.attrs[a] + 1);
    star.born = w.year - 24;
    const bottoms = ap.slice(Math.floor(ap.length / 2)).filter(t => !wr(t).some(p => p.ct.dp)); for (const t of bottoms) t.budget = 5e6;
    const fair = S.MK.fairSal(w, star), so = t => S.MK.salaryFor(w, wd, star, t, pct), aP = t => S.MK.acceptP(w, wd, star, t, pct);
    ok(fair > LG.maxSal(w, top), `craque vale mais que 30% do teto (${fair}/${LG.maxSal(w, top)})`);
    ok(top && so(top) <= LG.maxSal(w, top), `topo com designado oferece no máximo 30% (${top && top.id} ${top && so(top)})`);
    const win = bottoms.find(t => so(t) > so(top) && aP(t) > aP(top));
    ok(win, `um time do fundo (OVR ${E.ovr(star)}) bate a oferta do topo (${bottoms.map(t => `${t.id} ${so(t)} ${aP(t).toFixed(2)}`).join(", ")} x ${top.id} ${so(top)} ${aP(top).toFixed(2)})`);
  }
  // Geração de ouro: os cinco salários somam no teto (sem a line antiga), e só um pode passar do máximo, como designado.
  {
    const w = JSON.parse(JSON.stringify(st)), wd = w.db, t = wd.teams[slotT.find(x => !roster(x).some(p => p.ct.dp)).id];
    for (const id of t.bench || []) wd.players[id].ct.sal = 0;
    const cap = LG.capOf(w, t.lg), max = LG.maxSal(w, t), f = s => S.MK.goldFits(w, wd, t, s), r5 = k => Array(5).fill(Math.floor(k * cap / 500) * 500);
    ok(!f(r5(0.25)), "ouro: cinco a 25% do teto não cabem");
    ok(f(r5(0.15)), "ouro: cinco a 15% do teto cabem");
    ok(!f([max + 1000, max + 1000, 1000, 1000, 1000]), "ouro: dois acima do máximo, não");
    ok(f([max + 1000, ...r5(0.1).slice(1)]), "ouro: um acima do máximo, como designado, cabe");
    t.slot = false; ok(!f([LG.maxSal(w, t) + 1000, 1000, 1000, 1000, 1000]), "ouro: no VPC, ninguém acima do máximo");
  }
  // Marca do designado: sai quando a org perde a vaga, quando o teto sobe acima do salário dele e não vai junto no empréstimo.
  {
    const w = JSON.parse(JSON.stringify(st)), wd = w.db, d = Object.values(wd.players).find(p => p.ct && p.ct.dp), t = wd.teams[d.team];
    t.slot = false; LG.adopt(w, wd, t); ok(!d.ct.dp, "designado: a marca sai quando a org fica sem vaga");
    t.slot = true; LG.dpRefresh(w, wd, t); ok(d.ct.dp, "designado: a marca volta com a vaga, se o salário passa do máximo");
    d.ct.sal = LG.maxSal(w, t) + 500; w.fr.moneyAt = null; for (const L of Object.values(w.fr.lg)) L.k = 1.5; LG.money(w, wd);
    ok(LG.maxSal(w, t) >= d.ct.sal ? !d.ct.dp : d.ct.dp, `designado: o teto que sobe revê a marca (${d.ct.sal}/${LG.maxSal(w, t)}, ${!!d.ct.dp})`);
  }
  // Semana 0: mercado livre e preenchimento. Todo time com vaga fecha com 5 e respeita as regras.
  const nFeed = st.mkt.feed.length;
  S.advanceWeek(st, db);
  ok(st.week === 1, "depois da semana 0, semana 1");
  const rules = t => { const pl = roster(t), max = LG.maxSal(st, t); return t.players.length === 5 && LG.capOk(st, db, t, 0) && LG.importsOk(db, t, t.players) && pl.filter(p => p.ct.dp).length <= (t.slot ? 1 : 0) && pl.every(p => p.ct.dp || sal(p) <= max); };
  const bad2 = st.teams.map(id => db.teams[id]).filter(t => t.lg && !rules(t));
  ok(!bad2.length, `semana 1: todo time com 5 e dentro das regras (${bad2.map(t => `${t.id} ${t.players.length} ${LG.capLoad(st, db, t)}/${LG.capOf(st, t.lg, t)}`).join(", ")})`);
  ok(db.teams.faze.players.length === 5, "FaZe completa na semana 0");
  ok(st.mkt.feed.slice(nFeed).some(x => /designado/i.test(x.txt)), "feed cita contratação de designado");
  ok(st.events.filter(e => e.kind === "liga").every(e => e.teams.every(id => db.teams[id].players.length === 5)), "ligas e VPC com 5 antes da 1ª rodada");
  ok(Object.values(db.players).every(p => !p.ct || p.ct.sal >= 500), "nenhum contrato abaixo de $500 depois da semana 0");
  const s0 = { teams: [] }; LG.teardown(s0, db); ok(!s0.fr, "sem st.fr, desmonte não roda");
}
// Virada do semestre: na franquia, quem fica com menos de 5 (fim de contrato, aposentadoria, venda) espera o mercado livre
// da semana 0; a emergência vem depois dele. A equipe gerida não é completada na virada nem na semana 0: o aviso sai nas
// notícias e a emergência só entra quando a semana 1 começa. Três viradas, sem cortes à mão.
{
  const { S } = require("./world.js");
  const s = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), sb = s.db;
  s.gm = { teams: { fur: {} } };
  const per = [];
  for (let k = 0; k < 3; k++) {
    while (s.week <= 26) S.advanceWeek(s, sb);
    if (k === 0) { const t = sb.teams.fur, p = sb.players[t.players[0]]; t.players = t.players.slice(1); p.team = null; p.ct = null; p.bench = false; p.faSince = S.MK.si(s); }
    S.advanceWeek(s, sb);   // virada
    ok(s.week === 0, `virada ${k + 1}: semana 0`);
    const short = s.teams.filter(id => id !== "fur" && sb.teams[id].lg && sb.teams[id].active !== false && sb.teams[id].players.length < 5);
    ok(short.length > 0, `virada ${k + 1}: equipes da IA incompletas esperam a semana 0 (${short.length})`);
    const nFur = sb.teams.fur.players.length;
    if (k === 0) {
      ok(nFur < 5, `virada: equipe gerida não é completada (${nFur})`);
      ok(s.news.some(n => n.w === 0 && n.text.includes(`seu elenco tem ${nFur} jogador`) && n.text.includes("semana 1")), "virada: aviso da equipe gerida com elenco incompleto");
    }
    S.advanceWeek(s, sb);   // semana 0
    ok(s.week === 1 && short.every(id => sb.teams[id].players.length === 5), `semana 0 (virada ${k + 1}): equipes da IA completas (${short.filter(id => sb.teams[id].players.length < 5).join(", ")})`);
    const fd = s.mkt.feed.filter(x => x.y === s.year && x.s === s.sem && x.w === 0), mkt = fd.filter(x => /na pré-temporada/.test(x.txt)).length, loc = fd.filter(x => /cenário local/.test(x.txt)).length;
    per.push(`${s.year}.${s.sem} ${mkt} mercado/${loc} locais/${short.length} incompletas`);
    ok(mkt > 0, `semana 0 (virada ${k + 1}): contratações pelo mercado livre (${mkt} no mercado, ${loc} locais)`);
    if (k === 0) {
      ok(sb.teams.fur.players.length === nFur, `semana 0: equipe gerida segue com ${nFur} (${sb.teams.fur.players.length})`);
      S.advanceWeek(s, sb);   // semana 1
      ok(sb.teams.fur.players.length === 5, `semana 1: emergência completa a equipe gerida (${sb.teams.fur.players.length})`);
    }
  }
  console.log(`  preMarket por semestre (seed 3): ${per.join("; ")}`);
}
// Task 25: Last Chance de cada liga (quadrangular na semana 23, 1 ou 2 vagas do Major).
{
  const { S } = require("./world.js");
  ok(JSON.stringify([6, 4, 3, 2].map(n => LG.lcSplit(n))) === JSON.stringify([{ d: 4, q: 2 }, { d: 2, q: 2 }, { d: 2, q: 1 }, { d: 1, q: 1 }]), "Last Chance: diretas e vagas do quadrangular por N");
  const f = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), db = f.db;
  const lcs = f.events.filter(e => e.kind === "lc");
  ok(lcs.length === 8 && lcs.every(e => e.tier === "liga" && e.name === `${LG.LEAGUES[e.lg].name} Last Chance 2027.1` && e.short === `${LG.LEAGUES[e.lg].name} Last Chance`), "Last Chance: um por liga, nome com a sigla");
  ok(lcs.every(e => e.phases.length === 3 && e.phases.every(p => p.week === 23) && e.fmt.stages[0].type === "liga" && e.fmt.stages[0].bo === 3 && e.fmt.stages[0].legs === 1), "Last Chance: 3 rodadas na semana 23, MD3, turno único");
  ok(lcs.every(e => S.isLan(e, true) && S.isLan(e, false) && e.venue.p.studio && e.city === LG.LG_HOME[e.lg][0]), "Last Chance: LAN em estúdio na sede da liga");
  ok(lcs.every(e => e.prize === Math.round(100000 * f.fr.lg[e.lg].k * S.R(f).world.prize)), "Last Chance: prêmio pequeno");
  while (f.week <= 22) S.advanceWeek(f, db);
  const N = LG.majorSlots(f), pre = {};
  for (const lg of LG.LAYOUTS.classico) {
    const o = LG.leagueOrder(f, db, lg), { d, q } = LG.lcSplit(N[lg]), po = f.events.find(e => e.kind === "playoffs" && e.lg === lg);
    const L = LG.lastChance(f, db, lg);
    pre[lg] = { o, d, q };
    // Esperado montado à mão: finalistas, semifinalistas pela tabela somada, depois a tabela.
    const tab = S.ligaTable(f.events.find(e => e.kind === "liga" && e.lg === lg), "total"), semis = po.order.slice(2, 4).sort((a, b) => tab.indexOf(a) - tab.indexOf(b));
    const exp = [...po.order.slice(0, 2), ...semis, ...tab.filter(id => !po.order.includes(id))];
    ok(L.n === N[lg] && L.d === d && L.q === q && JSON.stringify(L.teams) === JSON.stringify(exp.slice(d, d + 4)), `Last Chance ${lg} (N=${N[lg]}): os 4 seguintes aos ${d} diretos`);
    if (N[lg] === 6) ok(o.slice(0, 4).every(id => po.teams.includes(id)) && L.teams.every(id => !po.teams.includes(id)), `N=6 (${lg}): os 4 do Finals diretos, 5º a 8º no quadrangular`);
    if (N[lg] === 4 || N[lg] === 3) ok(po.order.slice(2, 4).every(id => L.teams.includes(id)) && po.order.slice(0, 2).every(id => !L.teams.includes(id)), `N=${N[lg]} (${lg}): finalistas diretos, semifinalistas no quadrangular`);
    if (N[lg] === 2) ok(L.teams[0] === po.order[1] && po.order.slice(1, 4).every(id => L.teams.includes(id)) && !L.teams.includes(po.order[0]), `N=2 (${lg}): campeão direto, vice e semifinalistas no quadrangular`);
  }
  const liga = () => JSON.stringify(Object.values(f.titles).flat().filter(x => x.tier !== "acad"));   // a copa das academias também fecha na semana 23
  const titles0 = liga(), honors0 = JSON.stringify(f.honors), earn0 = { ...f.earnings };
  S.advanceWeek(f, db);   // semana 23
  // Classificatório: sem título, sem MVP/EVPs, sem "é campeã"; o prêmio paga e a notícia fala da vaga.
  ok(liga() === titles0 && JSON.stringify(f.honors) === honors0, "Last Chance não dá título nem honrarias");
  ok(lcs.every(e => !e.winner && !e.mvp && !(e.evps || []).length), "Last Chance sem campeã, MVP nem EVPs");
  ok(!f.news.some(n => n.w === 23 && /é campeã/.test(n.text) && !n.text.includes("Valve Academy League")), "Last Chance sem notícia de campeã");
  ok(lcs.every(e => f.news.some(n => n.w === 23 && n.text.includes(`para o Valve Major pelo ${e.short}`))), "notícia das vagas do Last Chance");
  ok(lcs.every(e => e.order.every(id => (f.earnings[id] || 0) > (earn0[id] || 0))), "Last Chance paga o prêmio");
  for (const e of lcs) {
    const p = pre[e.lg];
    ok(e.status === "done" && e.teams.length === 4 && e.series.length === 6 && e.series.every(c => Math.max(...c.w) === 2), `Last Chance ${e.lg}: 6 séries MD3`);
    const pairs = new Set(e.series.map(c => [c.a, c.b].sort().join()));
    ok(pairs.size === 6 && JSON.stringify([...e.teams].sort()) === JSON.stringify(p.o.slice(p.d, p.d + 4).sort()), `Last Chance ${e.lg}: todos contra todos entre os 4`);
    ok(JSON.stringify(e.qualified) === JSON.stringify(e.order.slice(0, p.q)), `Last Chance ${e.lg}: os ${p.q} primeiros classificados`);
  }
  // Direto que sai do CS entre a semana 23 e a 24: a vaga vai ao seguinte do Last Chance, não a um time dele que virou "direto".
  {
    const c = JSON.parse(JSON.stringify(f)), lg = Object.keys(N).find(k => pre[k].q === 1), e = c.events.find(x => x.kind === "lc" && x.lg === lg);
    c.db.teams[pre[lg].o[0]].active = false;
    const pk = LG.majorPicks(c, c.db, lg), want = [...pre[lg].o.slice(1, pre[lg].d), e.order[0], e.order[1]];
    ok(JSON.stringify(pk) === JSON.stringify(want), `direto fora do CS (${lg}): vaga para o 2º do Last Chance (${pk} / ${want})`);
  }
  // Legenda: posições limitadas ao tamanho da liga.
  {
    const c = JSON.parse(JSON.stringify(f)), lg = Object.keys(N).find(k => N[k] === 6);
    ok(LG.lcLegend(c, lg) === "Os 4 primeiros do Finals vão ao Major; do 5º ao 8º jogam o Last Chance por 2 vagas.", `legenda N=6: ${LG.lcLegend(c, lg)}`);
    c.fr.lg[lg].slots = c.fr.lg[lg].slots.slice(0, 6);
    ok(LG.lcLegend(c, lg) === "Os 4 primeiros do Finals vão ao Major; o 5º e o 6º jogam o Last Chance por 2 vagas.", `legenda N=6 em liga de 6: ${LG.lcLegend(c, lg)}`);
    c.fr.lg[lg].slots = c.fr.lg[lg].slots.slice(0, 5);
    ok(LG.lcLegend(c, lg) === "As 6 vagas no Major vão pela ordem da liga.", `legenda N=6 em liga de 5: ${LG.lcLegend(c, lg)}`);
    const l2 = Object.keys(N).find(k => N[k] === 2), l4 = Object.keys(N).find(k => N[k] === 4);
    ok(LG.lcLegend(c, l2) === "O campeão do Finals vai ao Major; o vice, os 2 semifinalistas e o 5º jogam o Last Chance por 1 vaga." && LG.lcLegend(c, l4) === "Os 2 finalistas do Finals vão ao Major; os 2 semifinalistas, o 5º e o 6º jogam o Last Chance por 2 vagas.", "legenda N=2 e N=4");
  }
  // Save antigo (sem Last Chance): a cópia sem os quadrangulares cai na ordem da liga.
  const old = JSON.parse(JSON.stringify(f)); old.events = old.events.filter(e => e.kind !== "lc");
  const oldIn = LG.entrants(old, old.db, { src: { type: "franquia" } });
  ok(LG.LAYOUTS.classico.every(lg => { const mine = oldIn.filter(id => old.db.teams[id].lg === lg); return mine.length === N[lg] && mine.every(id => pre[lg].o.slice(0, N[lg]).includes(id)); }), "save antigo sem Last Chance: Major pela ordem da liga");
  S.advanceWeek(f, db);   // semana 24: Major monta os times
  const mj = f.events.find(e => e.tier === "major");
  ok(mj.teams.length === 24, `Major com 24 (${mj.teams.length})`);
  for (const lg of LG.LAYOUTS.classico) {
    const p = pre[lg], e = lcs.find(x => x.lg === lg), mine = mj.teams.filter(id => db.teams[id].lg === lg), want = [...p.o.slice(0, p.d), ...e.qualified];
    ok(mine.length === p.d + p.q && want.every(id => mine.includes(id)), `Major: ${lg} com ${p.d} diretos e ${p.q} do Last Chance`);
  }
  ok(!f.fr.coef.hist[0] || Object.values(f.fr.coef.hist[0]).every(x => x.n === 2), "Last Chance não conta no coeficiente");
  // Liga pequena: menos de D+4 vivos joga com os que houver; com menos de 2, sem quadrangular e o Major pela ordem.
  const g = S.newSeason(base, 2027, 4, undefined, { cenario: "franquia", layout: "classico" }), gd = g.db, lg6 = Object.keys(N).find(k => LG.majorSlots(g)[k] === 6), sl = g.fr.lg[lg6].slots;
  for (const id of sl.slice(6)) gd.teams[id].active = false;
  const L6 = LG.lastChance(g, gd, lg6), E6 = g.events.find(e => e.kind === "lc" && e.lg === lg6);
  ok(L6.teams.length === 2 && JSON.stringify(LG.entrants(g, gd, E6)) === JSON.stringify(L6.teams), `liga com 6 vivos e N=6: quadrangular com 2 (${L6.teams.length})`);
  gd.teams[sl[5]].active = false;
  ok(!LG.lastChance(g, gd, lg6).teams.length && !LG.entrants(g, gd, E6).length, "liga com 5 vivos e N=6: sem quadrangular");
  const gi = LG.entrants(g, gd, { src: { type: "franquia" } }).filter(id => gd.teams[id].lg === lg6);
  ok(gi.length === 5, `sem quadrangular: as vagas vão pela ordem (${gi.length})`);
  ok(!LG.lastChance({ teams: [] }, gd, "br").teams.length, "sem st.fr, lastChance vazio");
}
// Playoff de acesso e descenso (task 26): no fim de cada semestre, MD5 com a franquia começando 1-0.
{
  const { S } = require("./world.js");
  const a = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), ad = a.db;
  ok(a.fr.promo && a.fr.promo.bo === 5 && a.fr.promo.adv && !a.fr.promo.anual, "acesso: ligado por padrão (MD5, 1-0, todo semestre)");
  const pe = a.events.filter(e => e.kind === "promo");
  ok(pe.length === 8 && pe.every(e => e.tier === "liga" && e.phases.length === 1 && e.phases[0].week === 26 && e.name === `${LG.LEAGUES[e.lg].name} Promotion 2027.1`), `acesso: um evento por liga na semana 26 do 1º semestre (${pe.map(e => e.name).join(", ")})`);
  while (a.week < 26) S.advanceWeek(a, ad);
  // desafiante sem 5 titulares é pulado
  const q0 = LG.queue(a, "br").find(id => a.events.find(e => e.tier === "asc" && e.pool === "brl").teams.includes(id)), keep = ad.teams[q0].players;
  ad.teams[q0].players = keep.slice(0, 4);
  const brPool = a.events.find(e => e.tier === "asc" && e.pool === "brl").teams, q1 = LG.queue(a, "br").find(id => id !== q0 && brPool.includes(id) && ad.teams[id].players.length >= 5);
  ok(LG.promoPair(a, ad, "br").up === q1 && q1, `acesso: desafiante sem 5 é pulado e vem o seguinte da fila (${q1})`);
  ad.teams[q0].players = keep;
  // liga com expansão anunciada para esta virada: playoff suspenso
  a.fr.lg.apac.expAt = `${a.year}-${a.sem}`;
  const pre = {};
  for (const lg of LG.LAYOUTS.classico) pre[lg] = LG.promoPair(a, ad, lg);
  S.advanceWeek(a, ad);   // semana 26: Major e playoffs de acesso
  const ap = a.events.find(e => e.kind === "promo" && e.lg === "apac");
  ok(ap.status === "done" && ap.cancelled && !ap.series.length && a.news.some(n => /PPL/.test(n.text) && /suspenso/.test(n.text)), "acesso: suspenso na liga com expansão anunciada");
  delete a.fr.lg.apac.expAt;
  const played = a.events.filter(e => e.kind === "promo" && !e.cancelled);
  ok(played.length >= 5, `acesso: playoffs jogados (${played.length})`);
  for (const e of played) {
    const x = pre[e.lg], c = e.series[0];
    ok(e.status === "done" && e.teams[0] === x.down && e.teams[1] === x.up, `acesso ${e.lg}: último da liga contra o desafiante`);
    if (x.wo) continue;
    ok(c && c.a === x.down && c.bo === 5 && Math.max(...c.w) === 3 && c.maps.length === c.w[0] + c.w[1] - 1, `acesso ${e.lg}: MD5 com a franquia começando 1-0 (${c && c.w}, ${c && c.maps.length} mapas)`);
    ok(e.winner === (c.w[0] > c.w[1] ? c.a : c.b), `acesso ${e.lg}: vencedor`);
  }
  ok(a.news.some(n => n.w === 26 && /Promotion/.test(n.text)), "acesso: notícia do resultado");
  // A vaga troca de dono antes das renovações da virada: o rebaixado já renova pela regra do VPC. Um titular de cada
  // rebaixado chega ao fim do contrato sem conversa e ganhando bem acima do máximo do VPC: renova no máximo (20% do teto do
  // pool, sem marca de designado) e dentro do teto do pool, ou sai.
  const down = played.filter(e => e.winner === e.teams[1]).map(e => {
    const t = ad.teams[e.teams[0]], pid = t.players[0], p = ad.players[pid], lg = t.lg;
    const vmax = Math.round(0.2 * LG.capOf(a, lg, { slot: false })), pcap = LG.capOf(a, lg, { slot: false });
    p.ct.end = a.year * 2 + a.sem - 1; delete p.ct.talk; p.ct.sal = 3 * vmax; p.ct.dp = true;
    return { t, pid, vmax, pcap };
  });
  ok(down.length >= 1, `acesso: rebaixados com renovação no fim (${down.length})`);
  S.advanceWeek(a, ad);   // virada
  let renewed = 0;
  for (const { t, pid, vmax, pcap } of down) {
    const p = ad.players[pid], stay = p.team === t.id && !!p.ct;   // já no semestre novo: quem não renovou saiu
    if (stay) renewed++;
    ok(!stay || (p.ct.sal <= vmax && !p.ct.dp), `rebaixado ${t.id}: ${p.nick} renova no máximo do VPC ou sai (${p.ct && p.ct.sal} <= ${vmax})`);
    // a renovação vem antes do mercado; depois dela só entra quem cabe, ou um local de emergência (LOCAL_MIN) se faltar titular
    const load = LG.capLoad(a, ad, t), slack = 500 * Math.max(0, 5 - t.players.filter(id => id !== pid).length);
    ok(!stay || load <= pcap + slack, `rebaixado ${t.id}: renovação de ${p.nick} cabe no teto do pool (folha ${load}, teto ${pcap})`);
  }
  console.log(`  rebaixados: ${renewed} de ${down.length} titulares no fim do contrato renovaram`);
  ok(renewed > 0, `rebaixados: algum titular no fim do contrato renovou (${renewed} de ${down.length})`);
  for (const e of played) {
    const L = a.fr.lg[e.lg], lose = e.teams.find(id => id !== e.winner);
    ok(L.slots.includes(e.winner) && ad.teams[e.winner].slot && !L.slots.includes(lose) && !ad.teams[lose].slot && a.fr.pools[LG.poolOf(e.lg)].includes(lose), `acesso ${e.lg}: vencedor com a vaga, perdedor no VPC`);
  }
  // 2º semestre: de novo um playoff por liga
  ok(a.events.filter(e => e.kind === "promo").length === 8 && a.events.some(e => e.kind === "promo" && /Promotion 2027\.2$/.test(e.name)), "acesso: playoff também no fim do 2º semestre");
  while (a.week < 26) S.advanceWeek(a, ad);
  // W.O.: franquia sem 5 titulares perde
  const xb = LG.promoPair(a, ad, "na"); ad.teams[xb.down].players = ad.teams[xb.down].players.slice(0, 4);
  ok(LG.promoPair(a, ad, "na").wo, "acesso: franquia sem 5 marcada para W.O.");
  S.advanceWeek(a, ad);
  const eb = a.events.find(e => e.kind === "promo" && e.lg === "na");
  ok(eb.status === "done" && eb.winner === xb.up && !eb.series.length && eb.wo, "acesso: W.O. da franquia");
  ok(a.events.filter(e => e.kind === "promo" && e.lg !== "na").every(e => e.status === "done"), "acesso: 2º semestre jogado");
  // Save antigo sem st.fr.promo: ganha o padrão ao carregar; o 1º playoff só no fim do próximo semestre
  const old = JSON.parse(JSON.stringify(a)); delete old.fr.promo;
  LG.ensure(old);
  ok(old.fr.promo && old.fr.promo.bo === 5 && old.fr.promo.adv && old.fr.promo.from === old.year * 2 + old.sem, `save antigo: st.fr.promo ao carregar (from ${old.fr.promo && old.fr.promo.from})`);
  ok(!LG.promoPair(old, old.db, "br"), "save antigo: sem playoff no semestre em que carregou");
  ok(/LG\.ensure\(st\)/.test(require("fs").readFileSync(require("path").join(__dirname, "../js/core/season.js"), "utf8")), "ensureWorld chama LG.ensure");
}
// Rebaixado pelo playoff não volta a uma liga na mesma virada: com caixa de sobra e uma vaga à venda na própria liga,
// ele não compra nem herda.
{
  const { S } = require("./world.js");
  const a = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), ad = a.db;
  while (a.week < 27) S.advanceWeek(a, ad);
  const e = a.events.find(x => x.kind === "promo" && !x.cancelled && x.winner === x.teams[1]);
  const lg = e.lg, R = e.teams[0], L = a.fr.lg[lg];
  const F = L.slots.find(id => id !== R && ad.teams[id] && !ad.teams[id].disbanded);
  ad.teams[R].budget = 1e9;
  for (const id of LG.queue(a, lg)) if (id !== R) ad.teams[id].budget = 0;
  ad.teams[F].budget = -1e8;
  S.advanceWeek(a, ad);   // virada
  const sale = (a.fr.sale[`2027-1`] || []).find(x => x.lg === lg && x.from === F);
  ok(sale, `rebaixado na virada: a vaga da ${F} na ${lg} foi vendida`);
  ok(!ad.teams[R].slot && !Object.values(a.fr.lg).some(x => x.slots.includes(R)) && (!sale || sale.to !== R), `rebaixado na virada: ${R} não compra nem herda vaga (foi para ${sale && sale.to})`);
}
// Task 27: limpeza do banco repetido (saves de antes do fix) e reserva do empréstimo no teto do dono.
{
  const { S } = require("./world.js"), MK = S.MK;
  const st = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), db = st.db;
  S.advanceWeek(st, db);
  // Sem banco nenhum depois da semana 0 (acontece com o bônus de casa), um livre vai para o banco de uma equipe.
  if (!Object.values(db.teams).some(x => x.lg && (x.bench || []).length)) {
    const tb = Object.values(db.teams).find(x => x.lg && x.players.length === 5), fa = Object.values(db.players).find(p => !p.team && !p.ret), SI = MK.si(st);
    fa.team = tb.id; fa.bench = true; fa.ct = { team: tb.id, sal: 500, end: SI + 2, since: SI }; tb.bench = [fa.id];
  }
  const t = Object.values(db.teams).find(x => x.lg && (x.bench || []).length), dup = t.bench[0];
  t.bench = [...t.bench, dup]; const t2 = Object.values(db.teams).find(x => x !== t && x.lg && x.players.length), d2 = t2.players[0];
  t2.bench = [...(t2.bench || []), d2];   // titular repetido no banco
  st.week = 0; MK.preMarket(st, db, S.CTX); st.week = 1;
  ok(t.bench.filter(x => x === dup).length === 1 && !(t2.bench || []).includes(d2) && t2.players.includes(d2), "semana 0: preMarket tira a repetição do banco (e do titular no banco)");
  t.bench = [...t.bench, dup];
  ok(MK.rosterFix(st, db) === 1 && t.bench.filter(x => x === dup).length === 1, "carga do save: rosterFix tira a repetição do banco");
  t.bench = [...t.bench, dup]; MK.capPotential(st, db);
  ok(t.bench.filter(x => x === dup).length === 1, "carga do save: capPotential (ensureWorld) chama o rosterFix");
}
{
  // Cenário da revisão: gestor na wc com 3 no elenco pega um jogador da pa emprestado, a pa repõe na hora e, na volta,
  // a pa fica dentro do teto, porque a folha dela reservou o salário do emprestado. Trajetória de antes da task 28.
  const { S } = require("./world.js"), MK = S.MK;
  const st = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico", band: false, home: false }), db = st.db;
  S.advanceWeek(st, db); st.week = 0;
  const wc = db.teams.wc, pa = db.teams.pa;
  wc.players.slice(3).concat(wc.bench || []).forEach(id => { const p = db.players[id]; wc.players = wc.players.filter(x => x !== id); wc.bench = (wc.bench || []).filter(x => x !== id); p.team = null; p.ct = null; p.bench = false; });
  wc.budget = 9e9; MK.GM.setTeam(st, db, "wc", "teste", true);
  // Reserva afastada (pause) no banco: a pa pode emprestar o titular, mas tem de contratar a reposição no mercado.
  const fa = Object.values(db.players).find(p => !p.team && !p.ret && p.ct == null);
  pa.bench = [...(pa.bench || []), fa.id]; fa.team = "pa"; fa.bench = true; fa.pause = 1; fa.ct = { team: "pa", sal: 500, end: MK.si(st) + 3, since: MK.si(st) };
  for (const id of pa.bench) db.players[id].pause = 1;
  const lp = db.players.deem0 && db.players.deem0.team === "pa" ? db.players.deem0 : pa.players.map(id => db.players[id]).find(p => p.ct && p.ct.end > MK.si(st) + 1);
  const audit = []; MK.capAudit(audit);
  let r; for (let i = 0; i < 8 && !(r && r.ok); i++) { r = MK.GM.loan(st, db, "wc", lp.id, { fee: 5e6 }, S.CTX); if (st.gm.block) delete st.gm.block["loan|wc|" + lp.id]; }
  MK.capAuditFlush();
  ok(r && r.ok && lp.loan && lp.loan.from === "pa", `empréstimo da pa para a wc (${r && r.msg})`);
  const cap = LG.capOf(st, pa.lg, pa);
  ok(MK.capLoadR(st, db, pa) === LG.capLoad(st, db, pa) + lp.ct.sal && MK.capLoadR(st, db, pa) <= cap, `empréstimo: a folha da pa reserva o salário de ${lp.nick} (${MK.capLoadR(st, db, pa)} de ${cap})`);
  ok(pa.players.length === 5 && audit.some(x => x.tid === "pa" && x.kind !== "emprestimo"), `empréstimo: a pa contrata a reposição (${pa.players.length})`);
  ok(audit.some(x => x.kind === "emprestimo") && !audit.some(x => (x.overCap || x.overMax) && !x.emerg), "empréstimo: auditoria vê o empréstimo e nenhum contrato acima do teto");
  MK.capAudit(null);
  lp.loan.until = MK.si(st); MK.loanReturns(st, db, S.CTX);
  ok(lp.team === "pa" && !lp.loan, "empréstimo: o jogador volta para a pa");
  ok(LG.capLoad(st, db, pa) <= cap && LG.capOk(st, db, pa, 0), `empréstimo: na volta a pa fica dentro do teto (${LG.capLoad(st, db, pa)} de ${cap})`);
  ok(MK.loanRes(st, db, pa).v === 0, "empréstimo: depois da volta não há reserva");
}
// Task 27, revisões 2 e 3: ninguém renova o contrato de um emprestado (nem quem pegou emprestado, nem o dono); o contrato
// dura até a volta. Se ele acabar no meio do empréstimo (só com o estado forçado), o jogador sai livre e o empréstimo acaba.
{
  const { S } = require("./world.js"), MK = S.MK;
  const setup = () => {
    const st = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), db = st.db;
    S.advanceWeek(st, db); st.week = 0;
    const v = db.teams.vks, k = db.players.kye;
    MK.GM.setTeam(st, db, "vks", "teste", true);
    v.players = v.players.filter(x => x !== k.id); v.bench = [...(v.bench || []), k.id]; k.bench = true;
    k.ct.end = MK.si(st); k.ct.sal = 2000;
    const r0 = MK.GM.lendOut(st, db, "vks", k.id, S.CTX);
    k.ct.end = MK.si(st) + 1;   // acaba junto com o empréstimo: também recusado (o dono não teria quando renovar)
    const rEq = MK.GM.lendOut(st, db, "vks", k.id, S.CTX);
    k.ct.end = MK.si(st) + 2;
    const r = MK.GM.lendOut(st, db, "vks", k.id, S.CTX);
    return { st, db, v, k, r0, rEq, r };
  };
  {
    const { st, db, v, k, r0, rEq, r } = setup();
    ok(!r0.ok, `empréstimo: contrato que acaba antes do fim do empréstimo é recusado (${r0.msg})`);
    ok(!rEq.ok && /junto com ele/.test(rEq.msg), `empréstimo: contrato que acaba junto com o empréstimo é recusado (${rEq.msg})`);
    ok(r.ok && k.loan && k.loan.from === "vks" && k.ct.end > k.loan.until, `renovação do emprestado: kye emprestado (${r.msg})`);
    k.ct.end = MK.si(st);   // estado forçado: o contrato acaba no semestre do empréstimo (o empréstimo vai até o seguinte)
    const by = k.team, ct0 = JSON.stringify(k.ct);
    st.week = 22; MK.weekly(st, db, S.CTX);
    ok(JSON.stringify(k.ct) === ct0 && k.team === by, "renovação do emprestado: quem pegou emprestado não conversa nem renova");
    MK.GM.setTeam(st, db, by, "outro", true);
    const rb = MK.GM.renew(st, db, by, k.id, { sal: 3000, len: 2 }, S.CTX);
    ok(!rb.ok && rb.msg === "Renove quando ele voltar do empréstimo." && JSON.stringify(k.ct) === ct0, `renovação do emprestado: gestor de quem pegou emprestado não renova (${rb.msg})`);
    MK.GM.setTeam(st, db, by, "outro", false); MK.GM.setTeam(st, db, "vks", "teste", false);   // dono da IA: também não renova
    st.week = 27; MK.semesterEnd(st, db, S.CTX);
    const fim = (k.hist || []).find(h => h.k === "fim" && h.from === by);   // livre, ele pode assinar com outra equipe na mesma janela
    ok(fim && !k.loan && k.team !== by && k.team !== "vks" && ![...db.teams[by].players, ...(db.teams[by].bench || [])].includes(k.id), `renovação do emprestado: o contrato acaba, sai livre e o empréstimo acaba (${k.team})`);
    ok(MK.capLoadR(st, db, v) <= LG.capOf(st, v.lg, v), "renovação do emprestado: o dono fica dentro do teto");
  }
  {
    const { st, db, k } = setup(), ct0 = JSON.stringify(k.ct);
    const T = MK.GM.renewTerms(st, db, "vks", k.id);
    const r1 = MK.GM.renew(st, db, "vks", k.id, { sal: T.sal, len: T.len }, S.CTX);
    ok(!r1.ok && r1.msg === "Renove quando ele voltar do empréstimo." && JSON.stringify(k.ct) === ct0, `renovação do emprestado: o dono também não renova no meio do empréstimo (${r1.msg})`);
  }
}
// Reserva do designado só quando a vaga está livre (ninguém do elenco é designado), e a mensagem cita o emprestado.
{
  const { S } = require("./world.js"), MK = S.MK;
  const st = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" }), db = st.db;
  S.advanceWeek(st, db); st.week = 0;
  const t = Object.values(db.teams).find(x => x.slot && x.lg && LG.dpOf(db, x) && x.players.length === 5), max = LG.maxSal(st, t);
  const q = t.players.map(id => db.players[id]).find(p => !p.ct.dp), to = Object.values(db.teams).find(x => x.lg && x !== t);
  q.ct.sal = max + 20000;
  t.players = t.players.filter(x => x !== q.id); q.team = to.id; q.bench = true; to.bench = [...(to.bench || []), q.id];
  q.loan = { from: t.id, to: to.id, until: MK.si(st) + 1, fee: 0 }; MK.loansDirty();
  const R1 = MK.loanRes(st, db, t);
  ok(R1.v === q.ct.sal && !R1.dp, `designado no elenco: o emprestado acima do máximo reserva o salário inteiro (${R1.v} de ${q.ct.sal})`);
  const d = db.players[LG.dpOf(db, t)]; delete d.ct.dp; d.ct.sal = Math.min(d.ct.sal, max);
  const R2 = MK.loanRes(st, db, t);
  ok(R2.v === max && R2.dp && R2.pid === q.id, `vaga de designado livre: o emprestado a reserva e conta o máximo (${R2.v})`);
  MK.GM.setTeam(st, db, t.id, "teste", true); t.budget = 9e9;
  const fa = Object.values(db.players).find(p => MK.isFree(st, p) && LG.resident(p, t.lg)) || Object.values(db.players).find(p => MK.isFree(st, p));
  const r = MK.GM.offer(st, db, t.id, fa.id, { sal: max + 1000, len: 2 }, S.CTX);
  ok(!r.ok && r.msg.includes(q.nick) && /reservada/.test(r.msg), `mensagem do teto cita o designado emprestado (${r.msg})`);
}
// Pirâmide: temporada nova no cenário franquia (layout "piramide", o padrão). 7 ligas, cada uma com franquia (até 12), VPC
// próprio (até 8) e fila sem jogos, fundadas pela lista do usuário (docs/superpowers/specs/2026-12-29-piramide-lista.json).
{
  const { S } = require("./world.js"), MK = S.MK, LISTA = require("../docs/superpowers/specs/2026-12-29-piramide-lista.json");
  const P7 = ["eu", "ru", "cei", "nor", "sa", "nam", "apac"], baseNames = new Set(Object.values(base.teams).map(t => t.name.toLowerCase()));
  const st = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia" }), db = st.db, nm = id => db.teams[id] && db.teams[id].name;
  ok(st.fr.layout === "piramide", `pirâmide: temporada nova no layout piramide (${st.fr.layout})`);
  ok(JSON.stringify(LG.lgs(st)) === JSON.stringify(P7) && Object.keys(st.fr.lg).length === 7, `pirâmide: 7 ligas (${LG.lgs(st).join(", ")})`);
  ok(!st.fr.lg.lat && !st.fr.lg.br && !st.fr.lg.na, "pirâmide: sem br, lat e na");
  ok(JSON.stringify(LG.pools(st)) === JSON.stringify(P7) && P7.every(lg => LG.poolOf(lg, st) === lg && LG.POOLS[lg].feeds.length === 1 && LG.POOLS[lg].feeds[0] === lg), `pirâmide: um VPC por liga (${LG.pools(st).join(", ")})`);
  ok(LG.LEAGUES.sa.name === "CBCS" && LG.LEAGUES.sa.full === "Campeonato Brasileiro de Counter-Strike" && LG.CUP_NAME.sa === "Copa CBCS" && LG.LEAGUES.nam.name === "CSPL" && LG.CUP_NAME.nam === "CSPL Cup", "pirâmide: nomes da CBCS fundida e da CSPL");
  ok(["Europe", "Russia", "CIS", "Nordic", "South America", "North America", "APAC"].every((r, i) => LG.POOLS[P7[i]].name === `VPC ${r}`), `pirâmide: nomes dos VPCs (${P7.map(k => LG.POOLS[k].name).join(", ")})`);
  for (const lg of P7) {
    const want = k => JSON.stringify(LISTA[lg][k].map(x => x[0]));
    ok(JSON.stringify(st.fr.lg[lg].slots.map(nm)) === want("franquia"), `pirâmide: franquia da ${lg} igual à lista (${st.fr.lg[lg].slots.map(nm).join(", ")})`);
    ok(JSON.stringify(st.fr.pools[lg].map(nm)) === want("vpc"), `pirâmide: VPC da ${lg} igual à lista (${st.fr.pools[lg].map(nm).join(", ")})`);
    ok(JSON.stringify(st.fr.wait[lg].map(nm)) === want("fila"), `pirâmide: fila da ${lg} igual à lista (${st.fr.wait[lg].map(nm).join(", ")})`);
    ok(st.fr.wait[lg].every(id => db.teams[id].active === false && !db.teams[id].players.length && !st.teams.includes(id) && db.teams[id].lg === lg), `pirâmide: fila da ${lg} inativa e sem elenco`);
    ok([...st.fr.lg[lg].slots, ...st.fr.pools[lg]].every(id => st.teams.includes(id) && db.teams[id].lg === lg && db.teams[id].region === LG.LEAGUES[lg].region), `pirâmide: franquia e VPC da ${lg} ativos, na liga e na região dela`);
  }
  ok(st.fr.pools.nam.length === 8 && st.fr.wait.nam.length === 7, `pirâmide: VPC da CSPL com 8 e fila com 7 (${st.fr.pools.nam.length}, ${st.fr.wait.nam.length})`);
  const seated = new Set(P7.flatMap(lg => [...st.fr.lg[lg].slots, ...st.fr.pools[lg], ...st.fr.wait[lg]]));
  ok(Object.values(db.teams).every(t => seated.has(t.id) || (t.active === false && !t.players.length && !st.teams.includes(t.id))), "pirâmide: equipe fora da lista fica inativa e sem elenco");
  ok(st.teams.length === 114, `pirâmide: 114 equipes ativas (58 na franquia, 56 no VPC) (${st.teams.length})`);
  ok(!Object.values(db.players).some(p => p.team && !st.teams.includes(p.team)), "pirâmide: nenhum jogador preso numa equipe fora do circuito");
  // Residência por chave: MX e América Central na CSPL (nam), AR e BR na CBCS fundida (sa). No clássico, MX segue na LLCS.
  ok(LG.resident({ country: "MX" }, "nam") && !LG.resident({ country: "MX" }, "sa") && LG.resident({ country: "AR" }, "sa") && LG.resident({ country: "BR" }, "sa") && LG.resident({ country: "CR" }, "nam") && LG.resident({ country: "US" }, "nam"), "pirâmide: residência de MX, CR e US na nam; AR e BR na sa");
  ok(LG.leagueOfCountry("MX", st) === "nam" && LG.leagueOfCountry("AR", st) === "sa" && LG.leagueOfCountry("BR", st) === "sa" && LG.leagueOfCountry("DE", st) === "eu", "pirâmide: liga por país só entre as ligas ativas");
  ok(LG.resident({ country: "MX" }, "lat") && LG.leagueOfCountry("MX") === "lat" && LG.leagueOfCountry("BR") === "br", "clássico: MX na LLCS, BR na CBCS antiga");
  ok(LG.homeLeague(db, { players: [], region: "Américas" }, st) === "nam" && LG.homeLeague(db, { players: [], region: "Américas" }) === "na", "pirâmide: região Américas sem país cai na CSPL nova");
  const lum = st.fr.lg.eu.slots.find(id => nm(id) === "Luminosity"), jjh = st.fr.lg.apac.slots.find(id => nm(id) === "JiJieHao");
  ok(lum && jjh && db.teams[jjh].lg === "apac" && !db.teams[jjh].players.length, "pirâmide: Luminosity na franquia da eu; JiJieHao na apac, sem o elenco europeu");
  // Vagas do Major com 7 ligas: 6, 4, 4, 3, 3, 2, 2 pela ordem do coeficiente.
  { const ms = LG.majorSlots(st), v = LG.coefTable(st).map(x => ms[x.lg]);
    ok(JSON.stringify(v) === JSON.stringify([6, 4, 4, 3, 3, 2, 2]) && v.reduce((a, b) => a + b, 0) === 24, `pirâmide: vagas do Major ${v.join(", ")}`); }
  { const by = n => st.fr.pools.nam.map(id => db.teams[id]).find(t => t.name === n);
    ok(by("Rainbow7") && by("SportsBetExpert") && by("SportsBetExpert").tag === "SBE" && by("LAG") && by("LAG").tag === "LAG" && ["SportsBetExpert", "LAG"].every(n => by(n).country === undefined && by(n).recruit.pref[0] === "US"), "pirâmide: Rainbow7, SportsBetExpert (SBE) e LAG no VPC da CSPL"); }
  S.advanceWeek(st, db);   // semana 0
  ok(st.teams.every(id => db.teams[id].players.length === 5), "pirâmide: todas com 5 depois da semana 0");
  { const jp = db.teams[jjh].players.map(id => db.players[id]);
    ok(jp.length === 5 && jp.every(p => MK.bigOf(p.country) !== "Europa"), `pirâmide: JiJieHao sem titular europeu depois da semana 0 (${jp.map(p => p.country).join(", ")})`); }
  ok(LG.lgs(st).every(lg => st.events.some(e => e.tier === "asc" && e.pool === lg && e.teams.length === st.fr.pools[lg].length)), "pirâmide: um evento de VPC por liga, com o VPC inteiro");
  const top2 = LG.coefTable(st).slice(0, 2).map(x => x.lg);   // antes da Premier Cup somar pontos
  while (st.week <= 26) S.advanceWeek(st, db);
  const msi = st.events.find(e => e.tier === "msi"), mj = st.events.find(e => e.tier === "major");
  { const cup = lg => st.events.find(e => e.kind === "copa" && e.lg === lg);
    ok(msi.teams.length === 16 && new Set(msi.teams).size === 16, `pirâmide: Premier Cup com 16 (${msi.teams.length})`);
    ok(P7.every(lg => cup(lg).order.slice(0, 2).every(id => msi.teams.includes(id))), "pirâmide: Premier Cup com os 2 finalistas de cada copa");
    ok(top2.every(lg => msi.teams.filter(id => db.teams[id].lg === lg).length === 3 && msi.teams.includes(cup(lg).order[2])), "pirâmide: Premier Cup com o 3º da copa das 2 primeiras do coeficiente");
    ok(mj.teams.length === 24 && new Set(mj.teams).size === 24, `pirâmide: Major com 24 (${mj.teams.length})`);
    ok(!msi.teams.concat(mj.teams).some(id => !db.teams[id].slot), "pirâmide: time do VPC fora do Premier Cup e do Major"); }
  // Saiu uma, entra uma: uma org do VPC da EPL fecha; a SPL fica com a fila vazia e também perde uma org do VPC.
  const before = Object.fromEntries(P7.map(lg => [lg, { slots: [...st.fr.lg[lg].slots], vpc: [...st.fr.pools[lg]], wait: [...st.fr.wait[lg]] }]));
  const gone = before.eu.vpc[3], goneC = before.cei.vpc[5];
  MK.leaveCS(st, db, db.teams[gone], S.CTX, "teste"); MK.leaveCS(st, db, db.teams[goneC], S.CTX, "teste");
  st.fr.wait.cei = [];
  S.advanceWeek(st, db);   // virada
  ok(st.sem === 2 && st.week === 0, "pirâmide: virada feita");
  for (const lg of ["eu", "cei"]) {
    const P = st.fr.pools[lg], b = before[lg], fresh = P.filter(id => !b.vpc.includes(id));
    ok(P.length === b.vpc.length, `pirâmide: saiu uma, entra uma no VPC da ${lg} (${b.vpc.length} -> ${P.length})`);
    ok(fresh.every(id => b.wait.includes(id) || b.slots.includes(id) || db.teams[id].gen), `pirâmide: quem entrou no VPC da ${lg} veio da fila ou da franquia (${fresh.map(nm).join(", ")})`);
  }
  ok(!st.fr.pools.eu.includes(gone) && st.fr.pools.eu.some(id => before.eu.wait.includes(id)), "pirâmide: a EPL repõe pela fila");
  { const gen = st.fr.pools.cei.filter(id => db.teams[id].gen);
    ok(gen.length >= 1 && gen.every(id => !baseNames.has(nm(id).toLowerCase()) && db.teams[id].lg === "cei" && db.teams[id].active !== false), `pirâmide: fila vazia da SPL gera org nova (${gen.map(nm).join(", ")})`); }
  ok(P7.every(lg => st.fr.lg[lg].slots.length <= 12 && st.fr.pools[lg].length <= 8), "pirâmide: franquia <= 12 e VPC <= 8 depois da virada");
  // Quem caiu da franquia para um VPC cheio: o último da tabela do VPC no semestre volta para a fila, sem elenco.
  { const back = P7.flatMap(lg => before[lg].vpc.filter(id => st.fr.wait[lg].includes(id)));
    ok(back.every(id => db.teams[id].active === false && !db.teams[id].players.length && !st.teams.includes(id)), `pirâmide: quem volta à fila fica sem elenco (${back.map(nm).join(", ")})`); }
  S.advanceWeek(st, db);   // semana 0 do 2º semestre: a sorteada monta elenco
  ok(st.teams.every(id => db.teams[id].players.length === 5), "pirâmide: sorteadas com 5 depois da semana 0");
  // Fila vazia várias vezes: nomes sempre novos.
  { const names = new Set(Object.values(db.teams).map(t => t.name.toLowerCase())), made = [];
    st.fr.wait.cei = [];
    for (let i = 0; i < 12; i++) { const id = LG.drawWait(st, db, "cei", S.CTX); made.push(db.teams[id].name); }
    ok(new Set(made.map(x => x.toLowerCase())).size === 12 && made.every(x => !names.has(x.toLowerCase())), `pirâmide: orgs geradas sem repetir nome (${made.join(", ")})`); }
  // Determinismo: a mesma seed sorteia a mesma org.
  { const a = S.newSeason(base, 2027, 5, undefined, { cenario: "franquia" }), b = S.newSeason(base, 2027, 5, undefined, { cenario: "franquia" });
    const da = [LG.drawWait(a, a.db, "eu", S.CTX), LG.drawWait(a, a.db, "nor", S.CTX)], dbb = [LG.drawWait(b, b.db, "eu", S.CTX), LG.drawWait(b, b.db, "nor", S.CTX)];
    ok(JSON.stringify(da) === JSON.stringify(dbb), `pirâmide: sorteio determinístico pela seed (${da.join(", ")})`);
    ok(da.every((id, i) => a.fr.pools[["eu", "nor"][i]].includes(id) && a.teams.includes(id) && a.db.teams[id].active !== false), "pirâmide: a sorteada entra no VPC e no circuito"); }
  // Org criada ou reativada pelo mercado no meio da corrida: vai para o fim da fila, sem elenco, não para o VPC.
  { const a = S.newSeason(base, 2027, 6, undefined, { cenario: "franquia" }), ad = a.db; S.advanceWeek(a, ad);
    const t = { id: "org-teste", name: "Org Teste", tag: "OTS", region: "Américas", country: "BR", color: "#123456", maps: { ...ad.teams.fur.maps }, players: [], bench: [] };
    ad.teams[t.id] = t;
    const fas = Object.values(ad.players).filter(p => !p.team && !p.ret).slice(0, 5);
    for (const p of fas) { p.team = t.id; t.players.push(p.id); }
    a.teams.push(t.id); LG.adopt(a, ad, t);
    ok(t.lg === "sa" && !a.fr.pools.sa.includes(t.id) && a.fr.wait.sa[a.fr.wait.sa.length - 1] === t.id && t.active === false && !t.players.length && !a.teams.includes(t.id) && fas.every(p => !p.team), `pirâmide: org do mercado vai para o fim da fila da sa, sem elenco (${t.lg}, ${a.fr.wait.sa.slice(-2).join(", ")})`);
    ok(!S.MK.createOrgFor(a, ad, "Europa", {}, S.CTX), "pirâmide: o mercado não cria org nova (a fila repõe)"); }
}
// Expansão pelo nível da liga (pirâmide), chamando semesterEnd direto, com o VRS montado à mão.
{
  const { S } = require("./world.js");
  const make = (opts = {}) => {
    const st = S.newSeason(base, 2027, 9, undefined, { cenario: "franquia", ...opts }), db = st.db;
    S.advanceWeek(st, db);
    // Liga fora do top 2 do coeficiente: a última.
    const lg = LG.coefTable(st).slice(-1)[0].lg, L = st.fr.lg[lg], news = [];
    const vpc = () => LG.queue(st, lg);
    // Um semestre: hold diz se as 2 melhores do VPC alcançam 60% da mediana da franquia. money: caixa de cada org do VPC.
    const turn = (hold, money = () => 1e8, after) => {
      const q = vpc();
      for (const id of L.slots) { st.vrs.pts[id] = 1000; db.teams[id].budget = 1e8; db.teams[id].crisis = null; }
      for (const id of q) { st.vrs.pts[id] = 500; db.teams[id].budget = money(id); }
      if (hold) for (const id of q.slice(-2)) st.vrs.pts[id] = 600;   // 60% da mediana: vale
      if (after) after();
      const r = { q, slots: [...L.slots], budget: Object.fromEntries([...L.slots, ...q].map(id => [id, db.teams[id].budget])) };
      news.length = 0;
      LG.semesterEnd(st, db, { ...S.CTX, news: (s, w, text) => news.push(text) });
      if (st.sem === 1) st.sem = 2; else { st.sem = 1; st.year++; }
      r.added = L.slots.filter(id => !r.slots.includes(id));
      return r;
    };
    return { st, db, lg, L, news, turn, vpc };
  };
  const taxa = (db, id, lg) => (db.teams[id].ledger || []).filter(x => x.txt === `Taxa de expansão da ${LG.LEAGUES[lg].name}`);
  const cotaDe = (db, id, lg) => (db.teams[id].ledger || []).filter(x => x.txt === `Cota da expansão da ${LG.LEAGUES[lg].name}`);
  {
    // Logo abaixo de 60% da mediana: não conta.
    const { L, turn, vpc, st } = make();
    turn(true, undefined, () => { for (const id of vpc().slice(-2)) st.vrs.pts[id] = 599; });
    ok(L.expRun === 0, `expansão: 59,9% da mediana não soma (${L.expRun})`);
    turn(true);
    ok(L.expRun === 1, `expansão: 60% da mediana soma (${L.expRun})`);
  }
  {
    const { st, db, lg, L, news, turn } = make(), sig = LG.LEAGUES[lg].name, n0 = L.slots.length;
    ok(!LG.coefTable(st).slice(0, 2).some(x => x.lg === lg), `expansão: ${lg} fora do top 2 do coeficiente`);
    L.top2 = 9;   // save antigo: o contador da regra velha não vale
    turn(true); turn(true);
    ok(!L.expAt && L.expRun === 2 && L.slots.length === n0, `expansão: 2 viradas ainda não anunciam (${L.expRun}, ${L.expAt})`);
    turn(true);
    ok(L.expAt === `${st.year}-${st.sem}` && L.slots.length === n0 && news.some(t => t.includes(`A ${sig} terá ${n0 + 2} vagas`)), `expansão: anunciada na 3ª virada (${L.expAt})`);
    const r = turn(false);   // o anúncio vale mesmo que a condição caia
    const fee = Math.round(1.5 * LG.capOf(st, lg)), share = Math.round(2 * fee / r.slots.length);
    ok(L.slots.length === n0 + 2 && r.added.length === 2 && JSON.stringify(r.added) === JSON.stringify(r.q.slice(0, 2)) && !L.expAt && L.expRun === 0, `expansão: +2 na virada anunciada (${r.added.join(", ")})`);
    ok(r.added.every(id => db.teams[id].budget === r.budget[id] - fee && taxa(db, id, lg).some(x => x.amt === -fee)), `expansão: quem entra paga a taxa de ${fee}`);
    ok(r.slots.every(id => db.teams[id].budget === r.budget[id] + share && cotaDe(db, id, lg).length === 1 && cotaDe(db, id, lg)[0].amt === share), `expansão: taxa dividida entre os donos (${share} cada)`);
    ok(r.added.every(id => !cotaDe(db, id, lg).length), "expansão: quem entra não recebe cota");
  }
  {
    const { L, turn } = make(), n0 = L.slots.length;
    turn(true); turn(true); turn(false);
    ok(L.expRun === 0 && !L.expAt, `expansão: condição quebrada zera o contador (${L.expRun})`);
    turn(true); turn(true);
    ok(L.expRun === 2 && !L.expAt && L.slots.length === n0, "expansão: sem 3 seguidas não anuncia");
  }
  {
    const { db, lg, L, news, turn, vpc } = make();
    turn(true); turn(true); turn(true);
    const poor = vpc()[0];
    const r = turn(true, id => id === poor ? 0 : 1e8);
    ok(!r.added.includes(poor) && JSON.stringify(r.added) === JSON.stringify(r.q.filter(id => id !== poor).slice(0, 2)) && !taxa(db, poor, lg).length, `expansão: sem caixa é pulado e entra o seguinte (${r.added.join(", ")})`);
    ok(news.some(t => t.includes(db.teams[poor].name) && /não tem caixa/.test(t)), "expansão: notícia de quem não paga");
    ok(!L.expAt && L.expRun === 0, "expansão: feita");
  }
  {
    const { st, db, lg, L, news, turn, vpc } = make(), n0 = L.slots.length, MK = S.MK;
    turn(true); turn(true); turn(true);
    const rich = vpc()[1];
    MK.GM.setTeam(st, db, rich, "teste", true);
    const r = turn(true, id => id === rich ? 1e8 : 0);
    ok(L.slots.length === n0 + 1 && r.added[0] === rich && !L.expAt && L.expRun === 0, `expansão: só quem paga entra, o resto cai (${L.slots.length - n0})`);
    ok(cotaDe(db, r.slots[0], lg)[0].amt === Math.round(Math.round(1.5 * LG.capOf(st, lg)) / n0), "expansão: cota de uma taxa só");
    ok(news.some(t => t.includes(db.teams[rich].name) && /paga/.test(t) && /taxa de expansão/.test(t)), "expansão: a equipe gerida entra pagando, com notícia");
  }
  {
    const { L, turn, vpc, db } = make(), add = n => { while (L.slots.length < n) { const id = vpc()[0] || null; db.teams[id].slot = true; L.slots.push(id); } };
    add(11);
    turn(true); turn(true); turn(true); const r = turn(true);
    ok(r.added.length === 1 && L.slots.length === 12, `expansão: de 11 para 12 (${L.slots.length})`);
    turn(true); turn(true); turn(true); turn(true);
    ok(L.slots.length === 12 && !L.expAt, `expansão: nunca acima de 12 (${L.slots.length}, ${L.expAt})`);
  }
  {
    // Org sem pontos de VRS (nunca ranqueada) não conta: o ELO dela é outra escala.
    const { st, L, turn, vpc } = make(), semVrs = () => { for (const id of vpc().slice(-2)) { delete st.vrs.pts[id]; st.elo[id] = 5000; } };
    turn(false, undefined, semVrs);
    ok(L.expRun === 0, `expansão: org sem VRS não conta (${L.expRun})`);
  }
  {
    const { L, turn } = make({ promo: false }), n0 = L.slots.length;
    turn(true); turn(true); turn(true);
    ok(L.slots.length === n0 && !L.expAt, "expansão sem playoff: 3 viradas não bastam");
    turn(true);
    ok(L.slots.length === n0 + 2 && L.expRun === 0, `expansão sem playoff: na 4ª seguida (${L.slots.length - n0})`);
  }
}
// Pirâmide: org que vai para a fila com um jogador emprestado a outra equipe. O empréstimo acaba e ele fica livre, sem
// contrato com a org da fila (revisão da task 1).
{
  const { S } = require("./world.js"), MK = S.MK;
  const st = S.newSeason(base, 2027, 4, undefined, { cenario: "franquia" }), db = st.db, sgl = db.teams.sgl, nv = db.teams.nv;
  S.advanceWeek(st, db); st.week = 0;   // elencos fechados na semana 0
  const q = db.players[sgl.players[0]];
  sgl.players = sgl.players.filter(x => x !== q.id); q.team = nv.id; q.bench = true; nv.bench = [...(nv.bench || []), q.id];
  q.loan = { from: sgl.id, to: nv.id, until: MK.si(st) + 1, fee: 0 }; MK.loansDirty();
  LG.adopt(st, db, sgl);
  ok(!q.loan && !q.team && !q.ct && !(nv.bench || []).includes(q.id), `pirâmide: emprestado da org que vai para a fila fica livre (${q.team}, ${JSON.stringify(q.loan)})`);
  const s0 = st.sem; while (st.sem === s0) S.advanceWeek(st, db);
  ok(q.team !== "sgl" && !(q.ct && q.ct.team === "sgl") && st.fr.wait.eu.includes("sgl"), `pirâmide: um semestre depois, sem contrato com a org da fila (${q.team}, ${q.ct && q.ct.team})`);
}
// Pirâmide: o VPC completa 8 na virada; acima de 8, o último volta para a fila. Equipe do
// usuário (editor) entra direto no VPC com o elenco se houver vaga; cheio, vai para a fila. Cada caso tem notícia.
{
  const { S } = require("./world.js"), MK = S.MK;
  const st = S.newSeason(base, 2027, 8, undefined, { cenario: "franquia" }), db = st.db;
  ok(st.week === 0 && st.fr.pools.nam.length === 8, `pirâmide: CSPL com 8 na semana 0 (${st.fr.pools.nam.length})`);
  MK.leaveCS(st, db, db.teams[st.fr.pools.nam[0]], S.CTX, "teste");   // abre uma vaga no VPC da CSPL
  // low: os 5 livres de menor OVR (a janela da IA não leva nenhum deles antes da virada)
  const mk = (id, lg, cc, low) => {
    const t = { id, name: `Teste ${id}`, tag: id.slice(0, 4).toUpperCase(), region: LG.LEAGUES[lg].region, country: cc, lg, color: "#334455", maps: { ...db.teams[st.teams[0]].maps }, players: [], bench: [] };
    db.teams[id] = t;
    const E = require("../js/core/engine.js"), fa = Object.values(db.players).filter(p => MK.isFree(st, p));
    for (const p of (low ? fa.sort((a, b) => E.ovr(a) - E.ovr(b)) : fa).slice(0, 5)) { p.team = id; t.players.push(p.id); }
    return t;
  };
  const said = [], t1 = mk("ed-nam", "nam", "US"), roster = [...t1.players];
  st.teams.push(t1.id); LG.adopt(st, db, t1, { user: true, news: m => said.push(m) });
  ok(st.fr.pools.nam.includes(t1.id) && t1.active !== false && JSON.stringify(t1.players) === JSON.stringify(roster) && roster.every(id => db.players[id].team === t1.id), `pirâmide: equipe do editor entra no VPC da CSPL com o elenco (${st.fr.pools.nam.length})`);
  ok(said.length === 1 && /entra direto no VPC North America/.test(said[0]), `pirâmide: notícia da equipe do editor no VPC (${said[0]})`);
  const s0 = st.sem; while (st.sem === s0) S.advanceWeek(st, db);
  ok(LG.pools(st).every(k => st.fr.pools[k].length === 8), `pirâmide: todo VPC com 8 depois da primeira virada (${LG.pools(st).map(k => k + " " + st.fr.pools[k].length).join(", ")})`);
  ok(st.fr.pools.nam.includes(t1.id), "pirâmide: a equipe do editor segue no VPC depois da virada");
  // Equipe do editor com o VPC cheio (8 vivos): vai para o fim da fila, sem elenco.
  const t2 = mk("ed-eu", "eu", "DE"), r2 = [...t2.players];
  st.teams.push(t2.id); LG.adopt(st, db, t2, { user: true, news: m => S.CTX.news(st, 0, m, "mercado") });
  ok(st.fr.wait.eu[st.fr.wait.eu.length - 1] === t2.id && t2.active === false && !t2.players.length && r2.every(id => !db.players[id].team || db.players[id].team !== t2.id), `pirâmide: equipe do editor com o VPC cheio vai para o fim da fila (${st.fr.wait.eu.slice(-2).join(", ")})`);
  ok(st.news.some(x => /Teste ed-eu, equipe nova, vai para o fim da fila da EPL/.test(x.text)), "pirâmide: notícia da equipe do editor que foi para a fila");
  // Equipe do editor que aparece na virada numa liga com o VPC abaixo de 8 antes do sorteio: pega a vaga com o elenco,
  // e a fila completa o resto até 8.
  // A equipe nasce na última semana do semestre: fora do circuito, os jogadores dela seguem livres para o mercado.
  const late = () => { const s = st.sem; while (st.sem === s && st.week < 26) S.advanceWeek(st, db); };
  late();
  S.MK.leaveCS(st, db, db.teams[st.fr.pools.cei[0]], S.CTX, "teste");   // fecha uma org do VPC da CEI: 7 antes do sorteio
  const t3 = mk("ed-cei", "cei", "UA", true), r3 = [...t3.players], s2 = st.sem;
  while (st.sem === s2) S.advanceWeek(st, db);
  ok(st.fr.pools.cei.includes(t3.id) && t3.active !== false && st.teams.includes(t3.id) && r3.every(id => t3.players.includes(id) && db.players[id].team === t3.id), `pirâmide: equipe do editor na virada entra no VPC da CEI com o elenco (${st.fr.pools.cei.join(", ")})`);
  ok(st.fr.pools.cei.length === 8, `pirâmide: o VPC da CEI termina com 8 (${st.fr.pools.cei.length})`);
  ok(st.news.some(x => /Teste ed-cei, equipe nova, entra direto no VPC CIS/.test(x.text)), "pirâmide: notícia da equipe do editor que entrou no VPC na virada");
  ok(st.elo[t3.id] === 1400, `pirâmide: equipe do editor que entrou na virada começa com ELO 1400 (${st.elo[t3.id]})`);
  { const nw = st.news.find(x => /Teste ed-cei, equipe nova/.test(x.text)); ok(nw && nw.w === 27, `pirâmide: notícia da equipe do editor na semana 27 da virada (${nw && nw.w})`); }
  // VPC cheio que abre uma vaga na virada (vaga aberta na franquia, o 1º do VPC sobe): a equipe do editor pega a vaga
  // com o elenco, e o VPC termina com 8.
  { const lg = LG.lgs(st).find(x => !["cei", "nam", "eu"].includes(x) && st.fr.lg[x].slots.length < 12 && st.fr.pools[LG.poolOf(x, st)].length === 8), k = LG.poolOf(lg, st);
    ok(!!lg, "pirâmide: liga com VPC cheio e franquia abaixo de 12 para o teste da vaga aberta");
    late(); st.fr.lg[lg].open = 1;
    const t4 = mk("ed-open", lg, LG.LEAGUES[lg].cc || "SE", true), r4 = [...t4.players], s3 = st.sem;
    while (st.sem === s3) S.advanceWeek(st, db);
    ok(st.fr.pools[k].includes(t4.id) && t4.active !== false && r4.every(id => t4.players.includes(id) && db.players[id].team === t4.id), `pirâmide: VPC cheio com vaga aberta na virada recebe a equipe do editor com o elenco (${lg}: ${st.fr.pools[k].join(", ")}; fila ${st.fr.wait[lg].slice(-2).join(", ")})`);
    ok(st.fr.pools[k].length === 8, `pirâmide: o VPC da ${lg} termina com 8 depois da vaga aberta (${st.fr.pools[k].length})`); }
  // Corte: VPC com 9 na virada perde um para a fila e volta a 8.
  const extra = db.teams[st.fr.wait.nor[0]];
  MK.enlist(st, db, extra, S.CTX); st.fr.wait.nor = st.fr.wait.nor.filter(x => x !== extra.id); st.fr.pools.nor.push(extra.id);
  // Só o corte: sem expansão da liga nesta virada (quem sobe por expansão também sai do VPC, sem ir para a fila).
  delete st.fr.lg.nor.expAt; st.fr.lg.nor.expRun = 0;
  const before = [...st.fr.pools.nor], w0 = st.fr.wait.nor.length, sl0 = JSON.stringify(st.fr.lg.nor.slots);
  ok(before.length === 9, `pirâmide: VPC Nordic com 9 antes do corte (${before.length})`);
  LG.semesterEnd(st, db, S.CTX);
  const out = before.filter(id => !st.fr.pools.nor.includes(id));
  ok(JSON.stringify(st.fr.lg.nor.slots) === sl0, "pirâmide: as vagas da liga Nordic não mudam na virada do corte");
  ok(st.fr.pools.nor.length === 8 && out.length === 1 && st.fr.wait.nor[st.fr.wait.nor.length - 1] === out[0] && st.fr.wait.nor.length === w0 + 1, `pirâmide: corte acima de 8 manda um para o fim da fila (${st.fr.pools.nor.length}, ${out.join(", ")})`);
}
// Pirâmide na base real (tools/world.js, não a fixture): nenhuma org da lista vira duplicata de uma equipe da base.
{
  const { buildWorld } = require("./world.js"), w = buildWorld(), g = LG.buildFranchise(w, "piramide");
  const n = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const dup = Object.values(g.teams).filter(t => !w.teams[t.id]).filter(t => Object.values(w.teams).some(b => n(b.name) === n(t.name) || n(b.tag) === n(t.name) || (n(t.name).length >= 3 && n(b.name).includes(n(t.name)))));
  ok(!dup.length, `pirâmide na base real: org da lista duplicada (${dup.map(t => t.name).join(", ")})`);
  ok(g.teams.koi && g.teams.koi.name === "KOI" && g.teams.koi.lg === "eu" && g.teams.koi.active !== false, "pirâmide na base real: KOI é a Movistar KOI da base");
}
// Save clássico (layout "classico", e save antigo sem st.fr.layout): 8 ligas, VPCs compartilhados, vagas antigas do Major.
{
  const { S } = require("./world.js");
  const st = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia", layout: "classico" });
  ok(!st.fr.layout && LG.lgs(st).length === 8 && JSON.stringify(LG.lgs(st)) === JSON.stringify(LG.LAYOUTS.classico), `clássico: 8 ligas (${LG.lgs(st).join(", ")})`);
  ok(LG.poolOf("ru", st) === "ruc" && LG.poolOf("cei", st) === "ruc" && LG.poolOf("lat", st) === "brl" && LG.poolOf("br", st) === "brl" && LG.poolOf("ru") === "ruc", "clássico: poolOf devolve ruc e brl");
  ok(JSON.stringify(Object.keys(st.fr.pools)) === JSON.stringify(["eu", "ruc", "nor", "brl", "na", "apac"]) && !st.fr.wait, `clássico: os 6 pools de antes, sem fila (${Object.keys(st.fr.pools).join(", ")})`);
  const ms = LG.majorSlots(st), v = LG.coefTable(st).map(x => ms[x.lg]);
  ok(JSON.stringify(v) === JSON.stringify([6, 4, 3, 3, 2, 2, 2, 2]), `clássico: vagas do Major ${v.join(", ")}`);
  const old = JSON.parse(JSON.stringify(st)); LG.ensure(old);
  ok(!old.fr.layout && !old.fr.wait && LG.lgs(old).length === 8, "save antigo: LG.ensure não converte para a pirâmide");
}
Promise.all([emp, Promise.all(pir), ...dez]).then(([em, ps, ...rs]) => {
  for (const r of ps) {
    ok(!r.bad.length, `pirâmide, seed ${r.seed}, 10 anos: ${r.bad.slice(0, 8).join("; ")}${r.nBad > 8 ? ` (+${r.nBad - 8})` : ""}`);
    ok(r.draws > 0, `pirâmide, seed ${r.seed}: a fila roda (${r.draws} sorteadas, ${r.dropped} de volta à fila)`);   // saldo zero no acesso: ninguém precisa voltar à fila
    console.log(`  pirâmide, seed ${r.seed}, 10 anos: ${r.draws} orgs sorteadas da fila, ${r.gens} geradas, ${r.dropped} de volta à fila, maior franquia ${r.maxN.fr}, maior VPC ${r.maxN.vpc}`);
    console.log(`  pirâmide, seed ${r.seed}, expansões por liga: ${Object.entries(r.exp || {}).map(([lg, n]) => `${lg} ${n} (${r.vagas[lg]} vagas)`).join(", ")}`);
  }
  ok(!em.bad.length, `seed ${em.seed}, 10 anos com empréstimos do gestor: ${em.bad.join("; ")}`);
  console.log(`  seed ${em.seed}, empréstimos do gestor em 10 anos: ${em.loans} feitos, ${em.tried} pedidos, ${em.refused} recusados por contrato curto, ${em.lent} emprestados pelo gestor`);
  for (const r of rs) {
    ok(!r.bad.length, `seed ${r.seed}, 10 anos: ${r.bad.slice(0, 8).join("; ")}${r.bad.length > 8 ? ` (+${r.bad.length - 8})` : ""}`);
    console.log(`  seed ${r.seed}, ano 10: top 60 em times com vaga ${r.slot} (meta 48) (com aposentados ${r.slotAll}), vagas abertas ${r.open}`);
    console.log(`  seed ${r.seed}, auditoria do teto: ${r.audit} contratos, ${r.emerg} locais de emergência acima do teto, ${r.benchN} contratos novos para o banco`);
    // Meta da task 13: >= 48. Só registrado: a foto do começo do semestre pega os fins de ciclo da semana 26 (craques
    // livres por poucas semanas) e varia muito por seed (task 10: 45 e 43).
  }
  console.log(fail ? `franquia: ${fail} falha(s)` : "franquia: ok");
  process.exit(fail ? 1 : 0);
});
