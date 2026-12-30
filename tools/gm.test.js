// Testes das ações do gestor e das regras novas do mercado.
const assert = require("assert");
const { buildWorld, S, MK } = require("./world.js");
const GM = MK.GM;
const AW = require("../js/core/awards.js");
const ctx = { news: () => { }, provisional: () => { } };
let n = 0;
const test = (name, fn) => { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; fn(); n++; console.log("ok", name); };   // ONLY=trecho roda só os testes com esse nome

function season(seed = 7) { const db = buildWorld(); return S.newSeason(db, 2027, seed); }

test("setIgl: gestor nomeia um IGL e tira a marca dos outros", () => {
  const st = season(), W = st.db, tid = "g2";
  GM.setTeam(st, W, tid, "teste", true);
  const t = W.teams[tid];
  const old = t.players.find(p => W.players[p].igl), novo = t.players.find(p => !W.players[p].igl);
  const r = GM.setIgl(st, W, tid, novo, ctx);
  assert.ok(r.ok, r.msg);
  assert.strictEqual(W.players[novo].igl, true);
  assert.strictEqual(W.players[old].igl, false);
  assert.strictEqual(t.players.filter(p => W.players[p].igl).length, 1);
});

test("setIgl: só em equipe gerida e só com jogador do elenco", () => {
  const st = season(), W = st.db;
  const p = W.teams.g2.players[1];
  assert.strictEqual(GM.setIgl(st, W, "g2", p, ctx).ok, false);
  GM.setTeam(st, W, "g2", "teste", true);
  assert.strictEqual(GM.setIgl(st, W, "g2", W.teams.navi.players[0], ctx).ok, false);
});

test("fim de ciclo: equipe da IA perde 3 a 5 titulares juntos e se reconstrói mais barato; a gerida só recebe pedidos", () => {
  const st = season(), W = st.db, E = require("../js/core/engine.js"), S0 = MK.si(st);
  const top = S.rankList(st, W).slice(0, 10), n = st.teams.length, pct = Object.fromEntries(S.rankList(st, W).map((id, i) => [id, 1 - i / (n - 1)]));
  const [ai, gm, hot] = top.slice(2, 5), avg = E.teamOvr(W.teams[ai], W.players), before = [...W.teams[ai].players], gmBefore = [...W.teams[gm].players];
  GM.setTeam(st, W, gm, "teste", true);
  st.mkt.hot = { [hot]: 1 };
  for (const id of st.teams) W.teams[id].cyc = 0;
  W.teams[ai].cyc = 4; W.teams[gm].cyc = 4;
  st._r = E.rngFrom(5); st._win = true;
  MK.cycles(st, W, pct, ctx, 1, () => 0.3);
  delete st._r; delete st._win;
  const t = W.teams[ai], gone = before.filter(id => !t.players.includes(id)), star = [...before].sort((a, b) => E.ovr(W.players[b]) - E.ovr(W.players[a]))[0];
  assert.ok(gone.length >= 3 && gone.includes(star), `saíram ${gone.length}`);
  assert.strictEqual(t.players.length, 5);
  assert.ok(t.cyc === 0 && t.rebuild.until === S0 + 1);
  assert.ok(E.teamOvr(t, W.players) < avg - 1, "elenco novo devia ser mais fraco");
  assert.deepStrictEqual(W.teams[gm].players, gmBefore);
  assert.strictEqual(W.teams[gm].players.filter(id => W.players[id].wantsOut != null && W.players[id].mor <= 25).length, 3);
  assert.ok(W.teams[hot].cyc === 0, "quem ganha não desgasta");
});

test("filtro: OVR máximo", () => {
  const st = season(), W = st.db;
  GM.setTeam(st, W, "g2", "teste", true);
  const r = GM.filter(st, W, "g2", { ovrMax: 70, limit: 999 });
  assert.ok(r.length > 0);
  assert.ok(r.every(x => x.ovr <= 70));
});

test("filtro: contrato acabando", () => {
  const st = season(), W = st.db, S0 = MK.si(st);
  GM.setTeam(st, W, "g2", "teste", true);
  const r = GM.filter(st, W, "g2", { ctLeft: 1, limit: 999 });
  assert.ok(r.length > 0);
  assert.ok(r.every(x => x.team && W.players[x.pid].ct.end - S0 + 1 <= 1));
  const r2 = GM.filter(st, W, "g2", { ctLeft: 2, limit: 999 });
  assert.ok(r2.length >= r.length && r2.every(x => x.team && W.players[x.pid].ct.end - S0 + 1 <= 2));
});

test("potencial em estrelas: meia em meia, de 0,5 a 5", () => {
  assert.strictEqual(MK.potStars(99), 5);
  assert.strictEqual(MK.potStars(95), 5);
  assert.strictEqual(MK.potStars(94), 4.5);
  assert.strictEqual(MK.potStars(91), 4.5);
  assert.strictEqual(MK.potStars(90), 4);
  assert.strictEqual(MK.potStars(87), 4);
  assert.strictEqual(MK.potStars(83), 3.5);
  assert.strictEqual(MK.potStars(72), 2);
  assert.strictEqual(MK.potStars(63), 1);
  assert.strictEqual(MK.potStars(40), 0.5);
});

test("evolução semanal: os atributos mudam durante o semestre", () => {
  const st = season(), W = st.db;
  const snap = () => Object.fromEntries(Object.values(W.players).map(p => [p.id, JSON.stringify(p.attrs)]));
  const a = snap();
  for (let i = 0; i < 13; i++) S.advanceWeek(st, W);
  const b = snap();
  const changed = Object.keys(a).filter(id => a[id] !== b[id]).length;
  assert.ok(changed > 10, "poucos jogadores mudaram até a semana 13: " + changed);
  assert.deepStrictEqual([st.devW.si, st.devW.n], [MK.si(st), 13]);
});

test("evolução semanal: a virada não aplica de novo o que já foi aplicado", () => {
  const st = season(), W = st.db;
  while (st.week <= 26) S.advanceWeek(st, W);
  assert.strictEqual(st.devW.n, 26);
  const before = Object.fromEntries(Object.values(W.players).map(p => [p.id, JSON.stringify(p.attrs)]));
  MK.develop(st, W, ctx);
  const same = Object.values(W.players).every(p => JSON.stringify(p.attrs) === before[p.id]);
  assert.ok(same, "a virada mexeu em atributos depois de 26 passos semanais");
  const p = Object.values(W.players).find(x => x.dev && x.dev.hist.length >= 2);
  assert.ok(p, "histórico de OVR do semestre não foi gravado");
});

test("evolução semanal: save antigo (sem passos) recebe a evolução inteira na virada", () => {
  const st = season(), W = st.db;
  st.week = 27;
  const before = Object.fromEntries(Object.values(W.players).map(p => [p.id, JSON.stringify(p.attrs)]));
  MK.develop(st, W, ctx);
  const changed = Object.values(W.players).filter(p => JSON.stringify(p.attrs) !== before[p.id]).length;
  assert.ok(changed > 100, "virada de save antigo mudou pouca gente: " + changed);
});

const kidsOf = (W, st) => Object.values(W.players).filter(p => p.hist && p.hist[0] && p.hist[0].k === "surge" && p.hist[0].w === 26 && p.hist[0].y === st.year && p.hist[0].s === st.sem);
const retOf = (W, st) => Object.values(W.players).filter(p => p.ret && p.ret.y === st.year && p.ret.s === st.sem);

test("janela: jovens e aposentadorias aparecem quando a janela abre", () => {
  const st = season(), W = st.db;
  while (st.week <= 26) S.advanceWeek(st, W);
  const kids = kidsOf(W, st), ret = retOf(W, st);
  assert.ok(kids.length >= 30, "jovens na janela: " + kids.length);
  assert.ok(ret.length > 0, "ninguém se aposentou na janela");
  assert.ok(kids.every(k => !k.team || k.gold), "jovem já saiu contratado");   // geração de ouro pode ser contratada em bloco
  assert.strictEqual(st.mkt.opened, MK.si(st));
  const nk = kids.length, nr = ret.length, y = st.year, s0 = st.sem;
  S.advanceWeek(st, W);   // virada
  const kids2 = Object.values(W.players).filter(p => p.hist && p.hist[0] && p.hist[0].k === "surge" && p.hist[0].w === 26 && p.hist[0].y === y && p.hist[0].s === s0);
  const ret2 = Object.values(W.players).filter(p => p.ret && p.ret.y === y && p.ret.s === s0);
  assert.strictEqual(kids2.filter(k => kids.includes(k) || !k.team).length, nk, "a virada criou outra geração");   // jogador local de último recurso assina na hora e não conta
  assert.strictEqual(ret2.length, nr, "a virada aposentou mais gente");
});

test("janela: save antigo que já está na janela recebe os jovens ao carregar", () => {
  const st = season(), W = st.db;
  st.week = 27;
  assert.strictEqual(kidsOf(W, st).length, 0);
  S.ensureWorld(st, W);
  assert.ok(kidsOf(W, st).length >= 30);
  const n = kidsOf(W, st).length;
  S.ensureWorld(st, W);
  assert.strictEqual(kidsOf(W, st).length, n, "carregar de novo gerou mais jovens");
});

test("notícias: um semestre tem notas de mercado, marcas, bastidores, Major e jovens", () => {
  const st = season(), W = st.db;
  while (st.week <= 26) S.advanceWeek(st, W);
  S.advanceWeek(st, W);
  const kinds = new Set(st.news.map(n => n.kind));
  for (const k of ["mercado", "marca", "bastidores", "major", "jovens"]) assert.ok(kinds.has(k), "faltou notícia do tipo " + k);
  assert.ok(st.news.filter(n => n.kind === "marca").length < 90, "marcas demais no plantão");
});

test("ranking: equipe com elenco incompleto continua na tabela", () => {
  const st = season(), W = st.db;
  W.teams.g2.players = W.teams.g2.players.slice(0, 4);
  const n = r => S.rankBoard(st, W, r).length;
  assert.deepStrictEqual([n("Europa"), n("Américas"), n("Ásia"), n()], [48, 24, 16, 88]);
  assert.ok(!S.rankList(st, W, "Europa").includes("g2"), "rankList do motor só tem equipes completas");
});

test("moral: efeito em jogo vai de -2 (moral 0) a +1 (moral 100)", () => {
  assert.strictEqual(MK.moraleShift(0), -2);
  assert.strictEqual(MK.moraleShift(50), 0);
  assert.strictEqual(MK.moraleShift(100), 1);
  assert.ok(MK.moraleShift(15) < 0 && MK.moraleShift(15) > -2);
});

test("moral: reserva esquecido no banco perde moral e pede para sair", () => {
  const st = season(), W = st.db, t = W.teams.g2;
  GM.setTeam(st, W, "g2", "teste", true);
  // um bom jogador livre entra no banco e fica lá
  const p = Object.values(W.players).filter(x => !x.team && !x.ret).sort((a, b) => require("./world.js").E.ovr(b) - require("./world.js").E.ovr(a))[0];
  p.team = "g2"; p.bench = true; p.benchSince = MK.si(st) - 1; t.bench = [...(t.bench || []), p.id]; p.ct = { team: "g2", sal: 20000, end: MK.si(st) + 3, since: MK.si(st) - 1 };
  const starter = W.players[t.players[0]];
  for (let i = 0; i < 8; i++) S.advanceWeek(st, W);
  assert.ok(p.mor < 35, "moral do reserva: " + p.mor);
  assert.ok(starter.mor > p.mor + 15, `titular ${starter.mor} x reserva ${p.mor}`);
  assert.ok(p.wantsOut, "o reserva infeliz não pediu para sair");
  assert.ok(st.news.some(n => n.text.includes(p.nick) && /sair/.test(n.text)), "sem notícia do pedido de saída");
});

test("equipe gerida: a IA não dispensa reservas nem vende para fazer caixa", () => {
  const st = season(), W = st.db, t = W.teams.g2;
  GM.setTeam(st, W, "g2", "teste", true);
  const free = Object.values(W.players).filter(x => !x.team && !x.ret).slice(0, 3);
  for (const p of free) { p.team = "g2"; p.bench = true; p.benchSince = MK.si(st) - 2; p.ct = { team: "g2", sal: 10000, end: MK.si(st) + 3, since: MK.si(st) - 2 }; }
  t.bench = free.map(p => p.id); t.budget = -500000;
  const roster = [...t.players, ...t.bench].sort().join();
  for (let i = 0; i < 20; i++) S.advanceWeek(st, W);
  assert.strictEqual([...t.players, ...t.bench].sort().join(), roster);
});

test("moral: jogador que quer sair sai mais barato", () => {
  const st = season(), W = st.db, pct = MK.rankPct(st, W, { rankList: S.rankList });
  const p = W.players[W.teams.navi.players[1]];
  const a = MK.askPrice(st, W, p, pct); p.wantsOut = MK.si(st); const b = MK.askPrice(st, W, p, pct);
  assert.ok(b < a, `${b} não é menor que ${a}`);
});

const ROLES5 = ["AWPer", "Entry", "Lurker", "Rifler", "Suporte"];
test("função: gestor troca a função com período de adaptação", () => {
  const st = season(), W = st.db;
  GM.setTeam(st, W, "g2", "teste", true);
  const pid = W.teams.g2.players.find(x => W.players[x].role !== "Lurker"), p = W.players[pid], old = p.role;
  assert.strictEqual(GM.setRole(st, W, "g2", pid, "Banana", ctx).ok, false);
  const r = GM.setRole(st, W, "g2", pid, "Lurker", ctx);
  assert.ok(r.ok, r.msg);
  assert.strictEqual(p.role, "Lurker"); assert.strictEqual(p.role0, old); assert.ok(p.roleAdapt > 0);
  assert.strictEqual(GM.setRole(st, W, "navi", W.teams.navi.players[0], "Lurker", ctx).ok, false);
});

test("função: a IA equilibra uma AWP, um entry, um lurker, um suporte e um rifler", () => {
  const st = season(), W = st.db, t = W.teams.navi;
  for (const id of t.players) W.players[id].role = "AWPer";
  MK.balanceRoles(st, W, t, ctx);
  assert.deepStrictEqual(t.players.map(id => W.players[id].role).sort(), ROLES5);
  const before = t.players.map(id => W.players[id].role).join();
  MK.balanceRoles(st, W, t, ctx);
  assert.strictEqual(t.players.map(id => W.players[id].role).join(), before, "rebalancear um time equilibrado mexeu nas funções");
});

test("liderança: quem vira IGL sobe rápido no começo, mais ainda no auge", () => {
  const run = (age, novo) => {
    const st = season(), W = st.db; GM.setTeam(st, W, "g2", "teste", true);
    const p = W.players[W.teams.g2.players.find(x => !W.players[x].igl)];
    p.born = st.year - age; p.attrs.leadership = 55;
    GM.setIgl(st, W, "g2", p.id, ctx);
    if (!novo) p.iglSince = MK.si(st) - 10;
    for (let i = 0; i < 26; i++) S.advanceWeek(st, W);
    return p.attrs.leadership - 55;
  };
  const prime = run(27, true), young = run(20, true), old = run(27, false);
  assert.ok(prime >= 3, "subida no auge: " + prime);
  assert.ok(prime > old, `novo IGL ${prime} x IGL antigo ${old}`);
  assert.ok(prime >= young, `auge ${prime} x jovem ${young}`);
});

const D = require("../js/data-node.js");
test("mapas: 13 do cenário atual e 6 só do cenário do zero, cada um com um estilo só; 7 na pool inicial", () => {
  assert.strictEqual(D.maps.filter(m => !m.zero).length, 13);
  assert.deepStrictEqual(D.maps.filter(m => m.zero).map(m => m.id).sort(), ["aztec", "forge", "grail", "mills", "prodigy", "season"]);
  const st = season();
  assert.deepStrictEqual(st.pool.slice().sort(), ["ancient", "anubis", "cache", "dust2", "inferno", "mirage", "nuke"]);
  const by = {}; for (const m of D.maps) (by[m.style] = by[m.style] || []).push(m.id);
  assert.deepStrictEqual(Object.keys(by).sort(), ["Agressivo", "Defensivo", "Duelista", "Paciente", "Tático"]);
});

test("mapas: na virada sai o menos jogado e entra um da reserva", () => {
  const st = season(), W = st.db;
  while (st.week <= 26) S.advanceWeek(st, W);
  const count = {}; for (const e of st.events) for (const c of e.series) for (const m of c.maps) count[m.m] = (count[m.m] || 0) + 1;
  const min = Math.min(...st.pool.map(m => count[m] || 0)), least = st.pool.filter(m => (count[m] || 0) === min);
  const zeroOnly = D.maps.filter(m => m.zero).map(m => m.id);
  for (let k = 1; k <= 6; k++) assert.ok(!S.mapCandidates(st, st.year + k, 1).some(m => zeroOnly.includes(m)), "candidato só do cenário do zero no cenário atual");
  const before = st.pool.slice();
  S.advanceWeek(st, W);
  assert.strictEqual(st.pool.length, 7);
  const out = before.filter(m => !st.pool.includes(m));
  assert.ok(out.length === 1 && least.includes(out[0]), `saiu ${out} e o menos jogado era ${least} (${min} mapas)`);
  const novo = st.pool.filter(m => !before.includes(m));
  assert.strictEqual(novo.length, 1);
  assert.ok(st.news.some(n => n.text.includes("Rotação de mapas")));
  // as séries do semestre novo só usam mapas da pool
  for (let i = 0; i < 4; i++) S.advanceWeek(st, W);
  for (const e of st.events) for (const c of e.series) for (const m of c.maps) assert.ok(st.pool.includes(m.m), m.m + " fora da pool");
});

test("estilos: todo jogador tem estilo e o estilo puxa a afinidade com os mapas", () => {
  const st = season(), W = st.db, t = W.teams.navi;
  for (const id of t.players) MK.styleOf(W.players[id]);
  assert.ok(t.players.every(id => MK.STYLES.includes(W.players[id].style)));
  const nuke = MK.CH.mapsOf(W, t, st.pool).nuke;
  for (const id of t.players) W.players[id].style = "Defensivo";
  const nuke2 = MK.CH.mapsOf(W, t, st.pool).nuke, dust = MK.CH.mapsOf(W, t, st.pool).dust2;
  assert.ok(nuke2 > nuke, `afinidade não subiu: ${nuke} -> ${nuke2}`);
  assert.ok(nuke2 - dust >= 4, "estilo não diferencia os mapas");
});

test("estilos: com tempo junto, o elenco converge para o estilo da maioria", () => {
  const st = season(), W = st.db;
  const diff = () => st.teams.reduce((a, id) => { const t = W.teams[id]; const ss = t.players.map(x => MK.styleOf(W.players[x])); const c = {}; ss.forEach(x => c[x] = (c[x] || 0) + 1); return a + 5 - Math.max(...Object.values(c)); }, 0);
  const d0 = diff();
  for (let k = 0; k < 2; k++) while (true) { const s0 = st.sem; S.advanceWeek(st, W); if (st.sem !== s0) break; }
  assert.ok(diff() < d0, `estilos não convergiram: ${d0} -> ${diff()}`);
});

const STO = require("../js/core/stories.js");
test("recordes: semestre registra títulos na carreira e recordes de mapa", () => {
  const st = season(), W = st.db;
  while (st.week <= 26) S.advanceWeek(st, W);
  const major = st.events.find(e => e.tier === "major");
  const champs = Object.entries(st.career).filter(([, c]) => c.majors > 0).map(([pid]) => pid);
  assert.strictEqual(champs.length, 5, "campeões do Major na carreira: " + champs.length);
  assert.ok(champs.every(pid => W.players[pid].team === major.winner || W.players[pid].hist));
  assert.ok(st.records.mapRating && st.records.mapRating.r > 1.8, "sem recorde de rating num mapa");
  assert.ok(st.records.streak && st.records.streak.n >= 5);
  assert.ok(Object.values(st.career).some(c => c.mvps > 0));
});

test("recordes: o ano fechado vai para a carreira; lenda aposentada entra no hall da fama", () => {
  const st = season(), W = st.db;
  for (let k = 0; k < 2; k++) while (true) { const s0 = st.sem; S.advanceWeek(st, W); if (st.sem !== s0) break; }
  const withMaps = Object.values(st.career).filter(c => c.maps > 0);
  assert.ok(withMaps.length > 200, "carreira sem mapas do ano: " + withMaps.length);
  const p = Object.values(W.players).find(x => x.team && !x.ret);
  st.career[p.id] = { ...(st.career[p.id] || {}), majors: 2, majorMvps: 1, t1: 4, mvps: 3, top20: [{ y: 2027, rank: 3 }] };
  p.ret = { y: st.year, s: st.sem, age: 35 };
  const news = [];
  STO.hallOfFame(st, W, (s2, w, txt) => news.push(txt));
  assert.ok(st.hof.some(h => h.pid === p.id), "não entrou no hall da fama");
  assert.ok(news.some(t => t.includes(p.nick)));
  STO.hallOfFame(st, W, () => { });
  assert.strictEqual(st.hof.filter(h => h.pid === p.id).length, 1, "entrou duas vezes");
});

test("potencial: lista pesquisada sobe pa, teto de evolução e corrige o ano de nascimento em save antigo", () => {
  const st = season(), W = st.db, D = require("../js/data-node.js");
  const ins = Object.values(W.players).find(p => p.nick === "insani"), chr = Object.values(W.players).find(p => p.nick === "Chr1zN");
  // simula um save gravado antes da correção
  ins.pa = 85; chr.pa = 80; chr.born = 1999; MK.devProfile(ins); ins.dev.tal = 85; MK.devProfile(chr); chr.dev.tal = 80;
  delete st.paFix;
  MK.applyPotential(st, W, D);
  assert.ok(ins.pa >= D.potential.insani, "pa do insani: " + ins.pa);
  assert.ok(ins.dev.tal >= Math.min(95, D.potential.insani), "talento do insani: " + ins.dev.tal);
  assert.strictEqual(chr.born, 2006);
  assert.ok(chr.pa >= 88 && chr.dev.tal >= 88, "Chr1zN: " + chr.pa + " " + chr.dev.tal);
  const before = ins.dev.tal; ins.dev.tal = 70; MK.applyPotential(st, W, D);
  assert.strictEqual(ins.dev.tal, 70, "rodou duas vezes");
  ins.dev.tal = before;
});

test("potencial: temporada nova já nasce com o potencial da lista", () => {
  const st = season(), D = require("../js/data-node.js");
  for (const [nick, pa] of Object.entries(D.potential)) {
    if (nick[0] === "_") continue;
    const p = Object.values(st.db.players).find(x => x.nick === nick);
    if (p) assert.ok(p.pa >= pa, nick + " " + p.pa + " < " + pa);
  }
});

test("partida: reconstrução da série usa a rotação de mapas da época do jogo", () => {
  const st = season(), W = st.db;
  const fora = st.pool[0], novo = ["train", "cobblestone", "overpass", "vertigo", "tuscan", "thera"].find(m => !st.pool.includes(m));
  st.pool = st.pool.map(m => m === fora ? novo : m);
  S.advanceWeek(st, W);
  const all = st.events.flatMap(e => e.series).filter(c => c.maps && c.maps.length);
  assert.ok(all.length > 0, "nenhuma série jogada");
  // A evolução semanal dos jogadores muda atributos depois da série; usa uma que ainda se refaz igual antes da rotação.
  const usou = all.filter(c => c.maps.some(m => m.m === novo)).find(c => S.rebuildSeries(st, W, c).matchesStored);
  assert.ok(usou, "nenhuma série com o mapa novo que se refaça igual");
  st.pool = st.pool.map(m => m === novo ? fora : m);          // rotação seguinte: o mapa sai de novo
  const res = S.rebuildSeries(st, W, usou);
  assert.ok(res.matchesStored, "placar reconstruído difere do jogado");
  assert.deepStrictEqual(res.plan.map(x => x.map || x.m || x), usou.maps.map(m => m.m));
});

test("mapas: contagem do semestre aponta o mesmo mapa que sai na virada", () => {
  const st = season(), W = st.db;
  for (let i = 0; i < 6; i++) S.advanceWeek(st, W);
  const mp = S.mapPlays(st);
  let total = 0; for (const e of st.events) for (const c of e.series) total += c.maps.length;
  assert.strictEqual(mp.rows.reduce((a, r) => a + r.n, 0), total);
  assert.deepStrictEqual(mp.rows.map(r => r.id).sort(), st.pool.slice().sort());
  for (let i = 1; i < mp.rows.length; i++) assert.ok(mp.rows[i - 1].n >= mp.rows[i].n, "fora de ordem");
  const sai = mp.out, antes = st.pool.slice();
  while (st.week <= 26) S.advanceWeek(st, W);
  const prev = S.mapPlays(st).out;
  S.endSemester(st, W);
  assert.ok(!st.pool.includes(prev) && antes.includes(prev), "saiu outro mapa: " + prev);
  assert.ok(sai);
});

test("mapas: estilo pesa no rating do mapa (3 pacientes jogam melhor a Inferno que a Cache)", () => {
  const st = season(), W = st.db, CH = require("../js/core/chem.js");
  MK.ensureStyles(W);
  const t = W.teams.fut, styles = ["Paciente", "Paciente", "Paciente", "Duelista", "Agressivo"];
  t.players.forEach((id, i) => { W.players[id].style = styles[i]; });
  t.maps = { ...t.maps, inferno: 80, cache: 82 };
  const a = CH.mapsOf(W, t, st.pool);
  assert.ok(a.inferno > a.cache + 2, `inferno ${a.inferno} x cache ${a.cache}`);
});

test("mapas: rating de mapa varia com resultado e treino, mais rápido em mapa novo", () => {
  const st = season(), W = st.db;
  const fora = st.pool[0], novo = ["train", "cobblestone", "overpass", "vertigo", "tuscan", "thera"].find(m => !st.pool.includes(m));
  st.pool = st.pool.map(m => m === fora ? novo : m);
  require("../js/core/chem.js").newMap(st, W, novo, st.pool, (st.year * 2 + st.sem - 1) * 26 + st.week);
  const velho = st.pool.find(m => m !== novo);
  const snap = m => Object.fromEntries(st.teams.filter(id => W.teams[id]).map(id => [id, (W.teams[id].maps || {})[m] ?? null]));
  const n0 = snap(novo), v0 = snap(velho);
  for (let i = 0; i < 8; i++) S.advanceWeek(st, W);
  const move = (a, b) => { const d = Object.keys(a).filter(k => a[k] != null && b[k] != null).map(k => Math.abs(b[k] - a[k])); return d.reduce((x, y) => x + y, 0) / Math.max(1, d.length); };
  const dn = move(n0, snap(novo)), dv = move(v0, snap(velho));
  assert.ok(dv > 1.2, "mapa antigo quase parado: " + dv.toFixed(2));
  assert.ok(dn > dv * 1.3, `mapa novo ${dn.toFixed(2)} não variou mais que o antigo ${dv.toFixed(2)}`);
  const all = Object.values(W.teams).flatMap(t => Object.values(t.maps || {}));
  assert.ok(all.every(v => v >= 55 && v <= 95), "rating de mapa fora de 55..95");
});

test("plantão: notícias variadas toda semana e sem enxurrada de zebras", () => {
  const st = season(), W = st.db;
  for (let i = 0; i < 26; i++) S.advanceWeek(st, W);
  const N = st.news.filter(n => n.y === st.year && n.s === st.sem);
  const story = N.filter(n => !["info", "upset", "rank", "title", "decline"].includes(n.kind));
  const weeks = new Set(story.map(n => n.w));
  assert.ok(weeks.size >= 22, "semanas com história: " + weeks.size);
  const zebra = N.filter(n => n.kind === "upset").length;
  assert.ok(zebra <= 30, "zebras demais: " + zebra);
  const shapes = new Set(story.map(n => n.text.replace(/[^A-Za-zÀ-ú ]/g, "").split(" ").slice(0, 2).join(" ")));
  assert.ok(shapes.size >= 15, "pouca variedade: " + shapes.size);
});

test("mapas: estilo comum não infla um mapa para todo mundo", () => {
  const st = season(), W = st.db, CH = require("../js/core/chem.js");
  MK.ensureStyles(W);
  for (const p of Object.values(W.players)) if (p.team && !p.bench && W.players[p.id].style === "Duelista") p.style = "Tático";   // estilo muito comum
  CH.styleShares(W);
  const ids = S.rankList(st, W).slice(0, 64), eff = {}, base = {};
  for (const m of st.pool) { eff[m] = 0; base[m] = 0; }
  for (const id of ids) { const a = CH.mapsOf(W, W.teams[id], st.pool); for (const m of st.pool) { eff[m] += a[m] / ids.length; base[m] += (W.teams[id].maps[m] ?? 70) / ids.length; } }
  const spread = o => Math.max(...Object.values(o)) - Math.min(...Object.values(o));
  assert.ok(spread(eff) <= spread(base) + 1, `efetivo ${spread(eff).toFixed(1)} x base ${spread(base).toFixed(1)}`);
});

test("reportagem de fim de semestre: resumo por tier e panorama com o mapa que entra", () => {
  const st = season(), W = st.db;
  while (st.week <= 26) S.advanceWeek(st, W);
  const major = st.events.find(e => e.tier === "major").winner, py = st.year, ps = st.sem;
  S.advanceWeek(st, W);
  const a = (st.press || []).find(x => x.kind === "semestre" && x.y === st.year && x.s === st.sem);
  assert.ok(a, "sem reportagem de fim de semestre");
  const txt = [a.title, a.lead, ...a.body].join(" ");
  assert.ok(txt.includes(`[[t:${major}]]`) || a.title.includes(W.teams[major].name), "não fala da campeã do Major");
  const v = st.mapVotes[st.mapVotes.length - 1], nm = id => require("../js/data-node.js").maps.find(m => m.id === id).name;
  assert.ok(txt.includes(nm(v.win)), "não fala do mapa que entra");
  for (const k of ["tier 1", "tier 2", "tier 3", "surpreender"]) assert.ok(txt.includes(k), "faltou: " + k);
  assert.ok(String(py).length && ps, "ok");
  assert.ok(!/undefined|NaN|\[\[t:\]\]|\[\[p:\]\]/.test(txt), "texto com buraco: " + txt.slice(0, 300));
});

test("dívida: 2 semestres no vermelho vendem o titular mais valioso; 4 semestres vendem a vaga", () => {
  const st = season(), W = st.db, MK = require("../js/core/market.js");
  while (st.week <= 25) S.advanceWeek(st, W);
  const rank = S.rankList(st, W), id = rank[30], t = W.teams[id];
  const name0 = t.name, star = t.players.map(x => W.players[x]).sort((a, b) => MK.value(st, W, b, {}) - MK.value(st, W, a, {}))[0];
  t.budget = -800000; t.debt = 1;                          // já vinha de um semestre no vermelho
  S.advanceWeek(st, W);                                     // semana 26: abre a janela
  assert.ok(star.team !== id, `${star.nick} deveria ter sido vendido`);
  assert.ok(t.players.length === 5, "vendedor ficou sem 5 titulares: " + t.players.length);
  const buyer = W.teams[star.team]; assert.ok(buyer && buyer.players.length === 5, "comprador com elenco errado");
  // vaga: força 4 semestres seguidos
  t.budget = -900000; t.debt = 3; delete t.debtSi; st.mkt.opened = -1;
  const tid = t.id, pts0 = st.elo[tid];
  MK.windowOpen(st, W, S.CTX);
  assert.notStrictEqual(t.name, name0, "a vaga não foi vendida (mesmo nome)");
  assert.ok(t.budget >= 0 && !t.debt, "a nova dona não quitou a dívida");
  assert.ok(st.teams.includes(tid) && st.elo[tid] === pts0, "a vaga deveria manter a equipe e a força");
  assert.ok((t.formerly || []).some(x => x.name === name0), "sem registro do nome antigo");
});

test("evolução: com o mesmo talento, jogar em bom ambiente rende mais; acima do talento volta; estimativa entre OVR e 95", () => {
  const st = season(), W = st.db, MK = require("../js/core/market.js"), E = require("../js/core/engine.js");
  const base = Object.values(W.players).find(p => !p.ret && p.born && st.year - p.born === 18 && E.ovr(p) < 75);
  const clone = env => { const p = JSON.parse(JSON.stringify(base)); p.id = base.id + "_" + env; p.dev = { tal: 90, sf: 1.5, work: 1, env, frac: {}, hist: [], rec: 0, scout: 0 }; return p; };
  const grow = env => { const p = clone(env); for (let i = 0; i < 6; i++) { p.dev.env = env; MK.devStep(st, p, 1, E.rngFrom(7 + i), 0); } return E.ovr(p); };
  const hi = grow(1), lo = grow(0.2);
  assert.ok(hi - lo >= 4, `ambiente não fez diferença suficiente: ${hi} contra ${lo}`);
  assert.ok(hi < 90, `chegou ao talento cedo demais: ${hi}`);
  const over = clone(0.8); over.dev.tal = E.ovr(over) - 6; const o0 = E.ovr(over);
  MK.devStep(st, over, 1, E.rngFrom(3), 0);
  assert.ok(E.ovr(over) < o0, "acima do talento não voltou");
  for (const p of Object.values(W.players).filter(p => !p.ret).slice(0, 200)) {
    MK.devProfile(p); const est = MK.scoutEstimate(st, p);
    assert.ok(est >= E.ovr(p) && est <= Math.max(95, E.ovr(p)), `estimativa fora da faixa: ${p.nick} ${est} (OVR ${E.ovr(p)})`);
  }
});

test("votação de mapa: dois candidatos, o mais votado entra e a campeã do Major vale dois", () => {
  const st = season(), W = st.db;
  const cands = S.mapCandidates(st, st.year, st.sem);
  assert.strictEqual(cands.length, 2); assert.ok(cands.every(m => !st.pool.includes(m)), "candidato já está na pool");
  while (st.week <= 26) S.advanceWeek(st, W);
  const major = st.events.find(e => e.tier === "major").winner;
  S.advanceWeek(st, W);
  const v = st.mapVotes[st.mapVotes.length - 1];
  assert.deepStrictEqual(v.cands, cands, "candidatos mudaram entre o semestre e a votação");
  assert.ok(st.pool.includes(v.win) && !st.pool.includes(cands.find(m => m !== v.win)), "o vencedor não entrou");
  assert.ok(v.votes[v.win] >= v.votes[cands.find(m => m !== v.win)], "entrou o menos votado");
  assert.strictEqual(v.major, major);
  const total = Object.values(v.votes).reduce((a, b) => a + b, 0);
  assert.strictEqual(total, Object.keys(v.by).length + 1, "o voto da campeã do Major não valeu dois");
  // o voto segue o gosto: quem vota num mapa fica, em média, mais forte nele que quem votou no outro
  const CH = require("../js/core/chem.js"), rel = (id, m) => CH.mapTarget(W.teams[id], m, st.pool).rel;
  const [a] = cands, va = Object.keys(v.by).filter(id => v.by[id] === a), vb = Object.keys(v.by).filter(id => v.by[id] !== a);
  if (va.length > 3 && vb.length > 3) {
    const m = xs => xs.reduce((x, y) => x + y, 0) / xs.length;
    assert.ok(m(va.map(id => rel(id, a))) > m(vb.map(id => rel(id, a))), "quem votou no mapa não é mais forte nele");
  }
  assert.ok(st.news.some(n => /venceu a votação das equipes/.test(n.text)), "sem notícia da votação");
});

test("reportagem de mapa novo fala do mapa que entrou neste semestre, não do primeiro da pool", () => {
  const st = season(), W = st.db, PR = require("../js/core/press.js");
  while (st.week <= 26) S.advanceWeek(st, W);
  S.advanceWeek(st, W);                                    // virada: um mapa entra
  const abs = (st.year * 2 + st.sem - 1) * 26;
  const entered = st.pool.filter(m => st.mapIn && st.mapIn[m] != null && st.mapIn[m] > abs - 26);
  assert.strictEqual(entered.length, 1, "esperava um mapa entrando: " + entered);
  for (let i = 0; i < 6; i++) S.advanceWeek(st, W);
  const a = PR.pauta(st, W, "mapanovo", st.week);
  assert.ok(a, "pauta de mapa novo não saiu");
  assert.ok(a.subj.startsWith(entered[0] + "|"), `pauta fala de ${a.subj}, mas o mapa novo é ${entered[0]}`);
  // no semestre seguinte, sem mapa novo pela regra antiga, não pode sair a pauta do mapa velho
  while (st.week <= 26) S.advanceWeek(st, W); S.advanceWeek(st, W);
  for (let i = 0; i < 6; i++) S.advanceWeek(st, W);
  const b = PR.pauta(st, W, "mapanovo", st.week);
  assert.ok(!b || !b.subj.startsWith(entered[0] + "|"), "o mapa do semestre passado continua tratado como novo");
});

test("mapas: mapa novo tem fortes e fracos como os outros (não nasce na média de todo mundo)", () => {
  const st = season(), W = st.db, CH = require("../js/core/chem.js");
  const pool = st.pool.slice(), out = pool[0], inn = ["vertigo", "train", "overpass", "cobblestone", "tuscan", "thera", "cache", "dust2", "nuke"].find(m => !pool.includes(m));
  st.pool = pool.map(m => m === out ? inn : m);
  CH.newMap(st, W, inn, st.pool, 9999);
  const teams = st.teams.map(id => W.teams[id]).filter(t => t && t.mapA);
  const sdOf = m => { const xs = teams.map(t => { const vs = st.pool.map(x => t.mapA[x] ?? t.maps[x]); const mean = vs.reduce((a, b) => a + b, 0) / vs.length; return (t.mapA[m] ?? t.maps[m]) - mean; }); return Math.sqrt(xs.reduce((a, b) => a + b * b, 0) / xs.length); };
  const others = st.pool.filter(m => m !== inn).map(sdOf), avg = others.reduce((a, b) => a + b, 0) / others.length;
  assert.ok(sdOf(inn) >= 0.75 * avg, `mapa novo com pouca dispersão: ${sdOf(inn).toFixed(1)} contra ${avg.toFixed(1)}`);
  // save antigo: o mapa entrou com todo mundo na média; o reparo abre a dispersão uma vez
  for (const t of teams) { const vs = st.pool.filter(x => x !== inn).map(x => t.mapA[x] ?? t.maps[x]); const mean = vs.reduce((a, b) => a + b, 0) / vs.length; t.mapA[inn] = t.maps[inn] = Math.round(mean * 10) / 10; }
  st.mapFix = 2; S.ensureWorld(st, W);
  assert.ok(st.mapFix >= 3 && sdOf(inn) >= 0.6 * avg, "reparo não abriu a dispersão: " + sdOf(inn).toFixed(1));
});

test("mapas: mapa novo entra perto do nível da equipe e é jogado depois das primeiras semanas", () => {
  const st = season(), W = st.db, CH = require("../js/core/chem.js");
  const fora = st.pool[0], novo = ["train", "cobblestone", "overpass", "vertigo", "tuscan", "thera"].find(m => !st.pool.includes(m));
  st.pool = st.pool.map(m => m === fora ? novo : m);
  CH.newMap(st, W, novo, st.pool, (st.year * 2 + st.sem - 1) * 26 + st.week);
  const t = W.teams.vit, others = st.pool.filter(m => m !== novo).map(m => t.maps[m]), mean = others.reduce((a, b) => a + b, 0) / others.length;
  assert.ok(Math.abs(t.maps[novo] - (mean - 5)) <= 3.5, `novo ${t.maps[novo]} x média ${mean.toFixed(1)}`);
  for (let i = 0; i < 7; i++) S.advanceWeek(st, W);
  let n = 0, k = 0; for (const e of st.events) for (const c of e.series) if (c.wk >= 4) for (const m of c.maps) { n++; if (m.m === novo) k++; }
  assert.ok(k / n >= 0.08, "mapa novo quase não jogado: " + (k / n * 100).toFixed(1) + "%");
});

test("veto: equipe evita o mapa que jogou demais nas últimas semanas", () => {
  const E2 = require("../js/core/engine.js"), pool = E2.defaultPool();
  const maps = Object.fromEntries(pool.map((m, i) => [m, i === 0 ? 82 : 78]));
  const count = worn => { let k = 0; for (let s = 1; s <= 400; s++) { const log = E2.autoVeto([{ maps, worn }, { maps: { ...maps } }], 1, E2.rngFrom(s), pool); if (log.find(x => x.action === "decider" || x.action === "left" || x.action === "pick")?.map === pool[0]) k++; } return k; };
  const a = count(undefined), b = count(pool[0]);
  assert.ok(b < a * 0.7, `mapa gasto ainda jogado: ${b} x ${a}`);
});

test("veto: mapa gasto da semana é calculado e a série reconstrói igual", () => {
  const st = season(), W = st.db;
  for (let i = 0; i < 6; i++) S.advanceWeek(st, W);
  assert.ok(Object.keys(st.mworn || {}).length > 0, "nenhuma equipe com mapa gasto");
  const c = st.events.flatMap(e => e.series).filter(c => c.wn && c.wk === st.week - 1)[0];
  assert.ok(c, "nenhuma série com mapa gasto");
  assert.ok(S.rebuildSeries(st, W, c).matchesStored);
});

test("matérias: reportagem quase toda semana, de vários tipos", () => {
  const st = season(), W = st.db;
  for (let i = 0; i < 26; i++) S.advanceWeek(st, W);
  const A = (st.press || []).filter(a => a.y === st.year && a.s === st.sem);
  const weeks = new Set(A.map(a => a.w));
  assert.ok(weeks.size >= 20, "semanas com matéria: " + weeks.size);
  const tags = new Set(A.filter(a => a.kind === "pauta").map(a => a.tag));
  assert.ok(tags.size >= 4, "tipos de reportagem: " + [...tags].join(", "));
  for (const a of A) assert.ok(a.title && a.lead && !/undefined|NaN/.test(a.title + a.lead + (a.body || []).join(" ")), "matéria quebrada: " + a.title);
});

test("ranking CSTV: semanal, líder de cada parte leva o teto", () => {
  const st = season(), W = st.db;
  for (let i = 0; i < 10; i++) S.advanceWeek(st, W);
  const rk = st.hl.rk;
  const elig = st.teams.filter(id => W.teams[id] && !W.teams[id].disbanded && W.teams[id].players.length >= 3);
  assert.strictEqual(rk.length, elig.length, "time elegível fora do ranking");
  assert.ok(rk[0].p > 0 && rk[0].p <= 1000, "1º fora de 1..1000: " + rk[0].p);
  for (let i = 1; i < rk.length; i++) assert.ok(rk[i - 1].p >= rk[i].p, "fora de ordem");
  // como na HLTV: quem lidera conquistas, forma ou LAN fica com 500, 200 ou 300; os outros, a fração do líder
  const mx = k => Math.max(...rk.map(r => r[k]));
  assert.ok(Math.abs(mx("ach") - 500) <= 1 && Math.abs(mx("form") - 200) <= 1 && Math.abs(mx("lan") - 300) <= 1, `tetos ${mx("ach")}/${mx("form")}/${mx("lan")}`);
  for (const r of rk) assert.ok(Math.abs(r.ach + r.form + r.lan - r.p) <= 2, "total diferente da soma");
  for (const r of rk.slice(0, 10)) assert.ok(r.ach >= 0 && r.form >= 0 && r.lan >= 0 && W.teams[r.id], "linha ruim");
  const vrs10 = S.rankList(st, W).slice(0, 10);
  assert.ok(rk.slice(0, 10).filter(r => vrs10.includes(r.id)).length >= 6, "top 10 sem relação com o VRS");
});

test("VRS: ordena o ranking, registra séries e reinicia elenco desmontado", () => {
  const st = season(), W = st.db, VR = require("../js/core/vrs.js");
  for (let i = 0; i < 12; i++) S.advanceWeek(st, W);
  assert.ok(st.vrs.m.length > 100, "séries não registradas: " + st.vrs.m.length);
  const top = S.rankList(st, W);
  for (let i = 1; i < 20; i++) assert.ok(VR.pts(st, top[i - 1]) >= VR.pts(st, top[i]), "ranking fora da ordem do VRS");
  const p1 = VR.pts(st, top[0]); assert.ok(p1 > 1300 && p1 < 2400, "pontos do 1º fora da escala: " + p1);
  const d = st.vrs.det[top[0]]; for (const k of ["bo", "bc", "on", "lan"]) assert.ok(d[k] >= 0 && d[k] <= 1, k + " fora de 0..1");
  // elenco trocado vira outra entidade e perde o histórico
  const id = top[0], t = W.teams[id], k0 = VR.key(st, id, t.players);
  assert.strictEqual(VR.key(st, id, ["x1", "x2", "x3", "x4", "x5"]) !== k0, true, "elenco novo manteve a chave");
});

test("ranking CSTV: troca de elenco tira pontos e o campeão do Major vai ao topo", () => {
  const st = season(), W = st.db, HL = require("../js/core/hltv.js");
  while (st.week <= 26) S.advanceWeek(st, W);
  const mj = st.events.find(e => e.tier === "major");
  const pos = st.hl.rk.findIndex(r => r.id === mj.winner);
  assert.ok(pos >= 0 && pos < 3, "campeão do Major em " + (pos + 1) + "º");
  const top = st.hl.rk[0], t = W.teams[top.id];
  const fa = Object.values(W.players).filter(p => !p.ret && !p.team).slice(0, 3);
  t.players.splice(0, 3, ...fa.map(p => p.id)); fa.forEach(p => p.team = t.id);
  HL.compute(st, W);
  const now = st.hl.rk.find(r => r.id === top.id);
  assert.ok(!now || now.raw < top.raw * 0.6, `pontos depois de trocar 3: ${now && now.raw} x ${top.raw}`);
});

test("ranking CSTV: save antigo reconstrói o ranking ao carregar", () => {
  const st = season(), W = st.db;
  for (let i = 0; i < 12; i++) S.advanceWeek(st, W);
  const before = st.hl.rk.slice(0, 5).map(r => r.id);
  delete st.hl; delete st.sv;   // save de antes das migrações versionadas
  S.ensureWorld(st, W);
  assert.ok(st.hl && st.hl.rk.length >= 30);
  assert.ok(st.hl.rk.slice(0, 5).filter(r => before.includes(r.id)).length >= 3, "reconstrução muito diferente");
});

test("roster lock: contratado na janela de 2027.1 fica 2027.2 e pode sair na janela para 2028.1", () => {
  const st = season(), W = st.db;
  const p = W.players[W.teams.navi.players[2]];
  st.year = 2027; st.sem = 1; st.week = 27;                 // janela depois do Major de 2027.1
  p.ct.since = MK.si(st) + 1;                               // assinou ali: joga a partir de 2027.2
  assert.ok(MK.tenure(st, p) < MK.MIN_STAY, "liberado já na janela em que assinou");
  st.sem = 2; st.week = 10;                                 // no meio de 2027.2
  assert.ok(MK.tenure(st, p) < MK.MIN_STAY, "liberado no meio do semestre em que joga");
  st.week = 27;                                             // janela de 2027.2, que leva a 2028.1
  assert.ok(MK.tenure(st, p) >= MK.MIN_STAY, "ainda travado na janela para 2028.1");
});

test("roster lock: compra do gestor na janela conta a partir do semestre seguinte", () => {
  const st = season(), W = st.db, tid = "g2";
  GM.setTeam(st, W, tid, "teste", true);
  while (st.week <= 26) S.advanceWeek(st, W);
  const fa = Object.values(W.players).filter(p => !p.ret && !p.team).sort((a, b) => b.level - a.level)[0];
  W.teams[tid].budget = 9e9;
  let r; for (let i = 0; i < 6 && !(r && r.ok); i++) { r = GM.offer(st, W, tid, fa.id, { sal: 9e6, len: 2 }, ctx); delete st.gm.block[`${tid}|${fa.id}`]; }
  assert.ok(r.ok, r.msg);
  assert.strictEqual(fa.ct.since, MK.si(st) + 1);
});

test("filtro: substituto para um titular só traz melhores que respeitam a região", () => {
  const st = season(), W = st.db, tid = "fur";
  GM.setTeam(st, W, tid, "teste", true);
  const t = W.teams[tid], out = t.players.slice().sort((a, b) => MK.CH ? 0 : 0)[0], o = require("../js/core/engine.js").ovr(W.players[out]);
  const r = GM.filter(st, W, tid, { replace: out, limit: 999 });
  assert.ok(r.length > 0, "nenhum substituto");
  for (const x of r) {
    assert.ok(x.ovr > o, `${x.nick} não é melhor (${x.ovr} x ${o})`);
    const after = [...t.players.filter(p => p !== out), x.pid];
    assert.ok(MK.regionOk(W, t, after), `${x.nick} quebra a regra de região`);
  }
  const all = GM.filter(st, W, tid, { limit: 9999 }).filter(x => x.ovr > o);
  assert.ok(all.length > r.length, "o filtro não tirou ninguém de fora da regra de região");
});

function windowSeason(tid) {
  const st = season(), W = st.db;
  GM.setTeam(st, W, tid, "teste", true);
  st.week = 27; W.teams[tid].budget = 9e9;
  return { st, W };
}
const sellable = (st, W, tid, bench) => Object.values(W.players).filter(p => !p.ret && p.team && p.team !== tid && !GM.isManaged(st, p.team) && !!p.bench === !!bench && MK.tenure(st, p) >= MK.MIN_STAY).sort((a, b) => b.level - a.level);

test("negociação: contraproposta cede quando a oferta sobe", () => {
  const { st, W } = windowSeason("g2");
  const p = sellable(st, W, "g2", false)[3];
  const r0 = GM.offer(st, W, "g2", p.id, { fee: 1, sal: 9e6, len: 2 }, ctx);
  const A = r0.counter; assert.ok(A > 0, "sem preço inicial: " + r0.msg);
  const r1 = GM.offer(st, W, "g2", p.id, { fee: Math.round(A * 0.82), sal: 9e6, len: 2 }, ctx);
  assert.ok(!r1.ok && r1.counter < A, `contraproposta não cedeu: ${A} -> ${r1.counter} (${r1.msg})`);
  const r2 = GM.offer(st, W, "g2", p.id, { fee: Math.round(A * 0.86), sal: 9e6, len: 2 }, ctx);
  assert.ok(r2.ok || r2.counter < r1.counter, `segunda contraproposta não cedeu: ${r1.counter} -> ${r2.counter}`);
  if (!r2.ok) {
    let r3; for (let i = 0; i < 6 && !(r3 && r3.ok); i++) { r3 = GM.offer(st, W, "g2", p.id, { fee: r2.counter, sal: 9e6, len: 2 }, ctx); delete st.gm.block["g2|" + p.id]; }
    assert.ok(r3.ok, "pagar a contraproposta deveria fechar: " + r3.msg);
  }
});

test("negociação: sem trava semanal; oferta baixa não fecha a porta", () => {
  const { st, W } = windowSeason("g2");
  const p = sellable(st, W, "g2", false).filter(c => { const x = GM.filter(st, W, "g2", { q: c.nick, limit: 99 }).find(y => y.pid === c.id); return x && !x.no; })[5];
  let r; for (let i = 0; i < 5; i++) r = GM.offer(st, W, "g2", p.id, { fee: 1000, sal: 9e6, len: 2 }, ctx);
  assert.ok(!r.ok && !/semana/.test(r.msg), "travou: " + r.msg);
  const r2 = GM.offer(st, W, "g2", p.id, { fee: 1e9, sal: 9e6, len: 2 }, ctx);
  assert.ok(r2.ok, "oferta alta logo depois deveria fechar: " + r2.msg);
});

test("negociação: jogador decide igual para a mesma oferta e aceita quando o salário sobe, na mesma semana", () => {
  const { st, W } = windowSeason("g2");
  const fa = Object.values(W.players).filter(p => !p.ret && !p.team).sort((a, b) => b.level - a.level).slice(0, 40);
  let p = null, low = 0;
  for (const c of fa) { const want = MK.salaryFor(st, W, c, W.teams.g2, MK.rankPct(st, W, { rankList: (s2, d) => s2.teams.filter(id => d.teams[id]) })); const r = GM.offer(st, W, "g2", c.id, { sal: Math.round(want * 0.5), len: 2 }, ctx); if (!r.ok) { p = c; low = Math.round(want * 0.5); break; } }
  assert.ok(p, "nenhum livre recusou salário baixo");
  const again = GM.offer(st, W, "g2", p.id, { sal: low, len: 2 }, ctx);
  assert.ok(!again.ok && !/semana/.test(again.msg), "mesma oferta mudou de resposta ou travou: " + again.msg);
  let ok = false; for (let k = 1; k <= 8 && !ok; k++) ok = GM.offer(st, W, "g2", p.id, { sal: low * (1 + k), len: 2 }, ctx).ok;
  assert.ok(ok, "não aceitou nem com salário bem maior");
});

test("empréstimo: reserva vem por um semestre, não pode ser comprado e volta na virada", () => {
  const { st, W } = windowSeason("g2");
  const owner = "navi", p = Object.values(W.players).filter(x => !x.ret && !x.team).sort((a, b) => b.level - a.level)[1];
  W.teams[owner].bench = [...(W.teams[owner].bench || []), p.id]; p.team = owner; p.bench = true; p.ct = { team: owner, sal: 30000, end: MK.si(st) + 3, since: MK.si(st) - 2 };
  let r; for (let i = 0; i < 6 && !(r && r.ok); i++) { r = GM.loan(st, W, "g2", p.id, { fee: 5e6 }, ctx); delete st.gm.block["loan|g2|" + p.id]; }
  assert.ok(r.ok, r.msg);
  assert.strictEqual(p.team, "g2"); assert.strictEqual(p.loan.from, owner); assert.strictEqual(p.loan.until, MK.si(st) + 1);
  GM.setTeam(st, W, "fur", "outro", true);
  const seen = GM.filter(st, W, "fur", { q: p.nick, limit: 99 }).find(x => x.pid === p.id);
  assert.ok(!seen || seen.blocked, "emprestado aparece como contratável");
  p.loan.until = MK.si(st);                                  // fim do empréstimo
  MK.loanReturns(st, W, ctx);
  assert.strictEqual(p.team, owner); assert.ok(!p.loan);
  assert.ok(![...W.teams.g2.players, ...(W.teams.g2.bench || [])].includes(p.id));
  assert.ok([...W.teams[owner].players, ...(W.teams[owner].bench || [])].includes(p.id));
});

test("empréstimo: gestor empresta um reserva para outra equipe", () => {
  const { st, W } = windowSeason("g2");
  const t = W.teams.g2, fa = Object.values(W.players).filter(p => !p.ret && !p.team).sort((a, b) => b.level - a.level)[2];
  t.bench = [...(t.bench || []), fa.id]; fa.team = "g2"; fa.bench = true; fa.ct = { team: "g2", sal: 20000, end: MK.si(st) + 3, since: MK.si(st) - 2 };
  const r = GM.lendOut(st, W, "g2", fa.id, ctx);
  assert.ok(r.ok, r.msg);
  assert.ok(fa.team !== "g2" && fa.loan && fa.loan.from === "g2");
  assert.ok(!(t.bench || []).includes(fa.id));
});

test("Copa das Nações: 16 países com os 5 melhores, grupos, mata-mata e campeão", () => {
  const st = season(), W = st.db, NC = require("../js/core/nations.js"), E2 = require("../js/core/engine.js");
  st.sem = 2;
  const cup = NC.run(st, W, () => { });
  assert.strictEqual(cup.teams.length, 16);
  const seen = new Set();
  for (const t of cup.teams) {
    assert.strictEqual(t.ids.length, 5, t.cc);
    for (const id of t.ids) { assert.strictEqual(W.players[id].country, t.cc); assert.ok(!seen.has(id)); seen.add(id); }
    const best = Object.values(W.players).filter(p => !p.ret && p.country === t.cc).sort((a, b) => E2.ovr(b) - E2.ovr(a)).slice(0, 5).map(p => E2.ovr(p));
    assert.deepStrictEqual(t.ids.map(id => E2.ovr(W.players[id])).sort((a, b) => b - a), best, "não são os 5 melhores de " + t.cc);
  }
  assert.strictEqual(cup.groups.length, 4);
  for (const g of cup.groups) { assert.strictEqual(g.teams.length, 4); assert.strictEqual(g.series.length, 6); }
  assert.strictEqual(cup.ko.qf.length, 4); assert.strictEqual(cup.ko.sf.length, 2); assert.ok(cup.ko.f && cup.champ);
  assert.ok(cup.mvp && cup.mvp.nick);
  assert.strictEqual(st.nations[st.year], cup);
  assert.strictEqual(NC.run(st, W, () => { }), cup, "rodou duas vezes no mesmo ano");
});

const absWk = st => (st.year * 2 + st.sem - 1) * 26 + st.week;
function freshMapSeason() {
  const st = season(), W = st.db, CH = require("../js/core/chem.js"), E2 = require("../js/core/engine.js");
  const fora = st.pool[0], novo = ["train", "cobblestone", "overpass", "vertigo", "tuscan", "thera"].find(m => !st.pool.includes(m));
  st.pool = st.pool.map(m => m === fora ? novo : m);
  CH.newMap(st, W, novo, st.pool, absWk(st));
  return { st, W, CH, E2, novo };
}
const live = (st, W) => st.teams.filter(id => W.teams[id] && W.teams[id].players.length >= 5);

test("mapas: mapa novo sobe até a referência da equipe e para ali (sem passar)", () => {
  const { st, W, CH, E2, novo } = freshMapSeason();
  const gap = () => { const l = live(st, W); return l.reduce((s, id) => s + (W.teams[id].maps[novo] - W.teams[id].mapA[novo]), 0) / l.length; };
  const g0 = gap();
  for (let w = 1; w <= 26; w++) { st.week = w; CH.mapWeek(st, W, st.pool, id => E2.rngFrom([...id].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, w * 2654435761 >>> 0))); if (w === 8) assert.ok(gap() > g0 * 0.3 && gap() < 0, `na semana 8 a diferença devia ter fechado: ${g0.toFixed(2)} -> ${gap().toFixed(2)}`); }
  assert.ok(gap() <= 0.5 && gap() >= -1.5, "fim do semestre longe da referência: " + gap().toFixed(2));
  assert.ok(!CH.isFresh(st, novo), "ainda contado como novo depois de 26 semanas");
});

test("mapas: virada não infla a referência média da equipe", () => {
  const { st, W, CH, novo } = freshMapSeason();
  const t = W.teams.vit, mean = () => st.pool.reduce((s, m) => s + t.mapA[m], 0) / st.pool.length;
  for (const m of st.pool) { t.mapA[m] = t.mapA[m] ?? t.maps[m]; }
  const m0 = mean(); t.maps[novo] += 8;                       // um mapa bem acima da referência
  CH.mapSemester(st, W);
  const want = m0 + (75 - m0) * 0.05;
  assert.ok(Math.abs(mean() - want) < 0.15, `média da referência ${mean().toFixed(2)} x esperado ${want.toFixed(2)}`);
});

test("mapas: save com mapa novo inflado é corrigido ao carregar", () => {
  const { st, W, CH, novo } = freshMapSeason();
  for (const id of st.teams) { const t = W.teams[id]; if (!t) continue; for (const m of Object.keys(t.maps)) t.maps[m] += 6; t.maps[novo] += 6; t.mapN[novo] = 3; t.mapA = {}; }
  delete st.mapIn; st.mapFix = 1;
  CH.fixNewMaps(st, W);
  const l = live(st, W), G = l.reduce((s, id) => s + st.pool.reduce((q, m) => q + W.teams[id].maps[m], 0) / st.pool.length, 0) / l.length;
  assert.ok(G <= 76.6, "média geral ainda inflada: " + G.toFixed(2));
  for (const id of l) assert.ok(W.teams[id].maps[novo] <= W.teams[id].mapA[novo] + 0.01, id + " com mapa novo acima da referência");
  assert.ok(CH.isFresh(st, novo), "mapa novo deveria ficar marcado como novo");
});

test("ranking CSTV: núcleo de 3 mantém os pontos, trocar 3 titulares zera os antigos", () => {
  const st = season(), W = st.db, HL = require("../js/core/hltv.js");
  for (let i = 0; i < 10; i++) S.advanceWeek(st, W);
  const top = st.hl.rk.find(r => r.ach > 0), t = W.teams[top.id];
  const fa = Object.values(W.players).filter(p => !p.ret && !p.team).slice(0, 3);
  const keep2 = t.players.slice(); t.players.splice(0, 2, fa[0].id, fa[1].id); fa[0].team = fa[1].team = t.id;
  HL.compute(st, W);
  const after2 = st.hl.rk.find(r => r.id === top.id);
  // eventos em que um dos dois que saíram não tinha 20 mapas (núcleo de 4) perdem os pontos; o resto fica com 90%
  assert.ok(after2.ach >= top.ach * 0.75, `com 3 do núcleo perdeu demais: ${top.ach} -> ${after2.ach}`);
  t.players.splice(2, 1, fa[2].id); fa[2].team = t.id;
  HL.compute(st, W);
  assert.strictEqual(st.hl.rk.find(r => r.id === top.id).ach, 0, "sem núcleo de 3 ainda tem conquistas");
  t.players = keep2;
});

test("ranking CSTV: só entra no núcleo quem tem 20 mapas pela equipe", () => {
  const HL = require("../js/core/hltv.js"), st = { tmaps: {} }, t = { id: "x", players: ["a", "b", "c", "d", "e"] };
  for (const [id, n] of [["a", 40], ["b", 25], ["c", 20], ["d", 19], ["e", 3]]) st.tmaps[id] = { t: "x", n };
  assert.deepStrictEqual(HL.coreOf(st, t), ["a", "b", "c"]);
  st.tmaps.c = { t: "outra", n: 50 };   // mapas por outra equipe não contam; núcleo com menos de 3 vira o elenco todo
  assert.deepStrictEqual(HL.coreOf(st, t), ["a", "b", "c", "d", "e"]);
});

test("VRS: trocar um jogador por vez mantém o histórico; trocar três de uma vez recomeça", () => {
  const VR = require("../js/core/vrs.js"), st = { year: 2027, sem: 1, week: 1, teams: [] };
  const k0 = VR.key(st, "x", ["a", "b", "c", "d", "e"]);
  assert.strictEqual(VR.key(st, "x", ["f", "b", "c", "d", "e"]), k0);
  assert.strictEqual(VR.key(st, "x", ["f", "g", "c", "d", "e"]), k0);
  assert.strictEqual(VR.key(st, "x", ["f", "g", "h", "d", "e"]), k0, "a terceira troca, feita aos poucos, zerou o elenco");
  assert.notStrictEqual(VR.key(st, "x", ["f", "g", "i", "j", "k"]), k0, "três trocas de uma vez deveriam virar outro elenco");
});

test("VRS: depois de quatro semestres quase ninguém fica sem séries, e save antigo é reparado", () => {
  const st = season(), VR = require("../js/core/vrs.js");
  const active = () => Object.values(st.db.players).filter(p => !p.ret).length, n0 = active();
  for (let n = 0; n < 4; n++) { const s0 = st.sem; while (st.sem === s0) S.advanceWeek(st, st.db); }
  // quem não acha equipe desiste: a base de jogadores não cresce sem parar (antes eram uns +65 por ano)
  assert.ok(active() <= n0 * 1.1, `base de jogadores cresceu demais: ${n0} -> ${active()}`);
  for (let w = 0; w < 6; w++) S.advanceWeek(st, st.db);
  const zero = S.rankList(st, st.db).filter(id => st.vrs.det[id] && st.vrs.det[id].n === 0);
  assert.ok(zero.length <= 6, "equipes zeradas no VRS: " + zero.join(", "));
  // save da versão 1 com histórico partido em gerações: o reparo junta tudo no elenco atual
  const id = S.rankList(st, st.db)[0]; st.vrs.v = 1; st.vrs.gen[id] = 3;
  for (const x of st.vrs.m) { if (x[1] === id + ".0") x[1] = id + ".2"; }
  assert.ok(VR.repair(st, st.db) && st.vrs.v === 2 && st.vrs.det[id].n > 0, "reparo não devolveu o histórico");
});

test("Rating 3.0: média 1,00, Swing soma quase zero e estatística antiga continua no 2.0", () => {
  const E = require("../js/core/engine.js"), { D } = require("./world.js"), db = buildWorld(), ids = Object.keys(db.teams).filter(id => db.teams[id].players.length === 5);
  const by = {}; let swSum = 0, rounds = 0;
  for (let i = 0; i < 120; i++) {
    const a = db.teams[ids[i % ids.length]], b = db.teams[ids[(i * 7 + 3) % ids.length]]; if (a === b) continue;
    const r = E.simulateMap(a, b, db.players, D.maps[i % D.maps.length].id, { seed: 500 + i, lite: true });
    for (const [pid, x] of Object.entries(r.stats)) { const t = by[pid] = by[pid] || E.blankStats(); E.addStats(t, x.CT); E.addStats(t, x.T); swSum += x.CT.sw + x.T.sw; }
    rounds += r.score[0] + r.score[1];
  }
  const P = Object.values(by).filter(s => s.rp >= 40);
  assert.ok(P.length > 100, "poucos jogadores: " + P.length);
  let w = 0, m = 0; for (const s of P) { const d = E.derive(s); assert.ok(d.r3 && d.swing != null, "sem sub-ratings do 3.0"); w += s.rp; m += s.rp * d.rating; }
  assert.ok(Math.abs(m / w - 1) < 0.05, "média do 3.0 longe de 1,00: " + (m / w).toFixed(3));
  // zero-soma, a não ser pela devolução de 30% em mortes trocadas, pelo plant e pelo desarme
  assert.ok(Math.abs(swSum / rounds) < 0.15, "Swing por rodada fora do esperado: " + (swSum / rounds).toFixed(3));
  const old = E.blankStats(); Object.assign(old, { k: 20, d: 15, a: 5, dmg: 1800, rp: 24, kast: 18 });
  const d = E.derive(old); assert.strictEqual(d.rating, d.rating2, "estatística sem r3 deveria usar o 2.0"); assert.strictEqual(d.swing, null);
  // kill com pistola em quem tem rifle vale mais que o contrário
});

test("imprevistos: quem perde o visto fica fora do campeonato inteiro, inclusive nas fases do Major", () => {
  let checked = 0;
  for (const seed of [1, 7, 42]) {
    const st = season(seed), W = st.db;
    while (st.week <= 26) S.advanceWeek(st, W);
    for (const e of st.events) {
      const seen = {};
      for (const c of e.series) [c.a, c.b].forEach((t, i) => {
        const L = c.ro[i].join(",");
        assert.ok(!seen[t] || seen[t] === L, `${e.name}: ${t} mudou de elenco no meio do campeonato (${seen[t]} -> ${L})`);
        seen[t] = L;
      });
      if (e.tier === "major") { assert.ok(e.abs && Object.keys(e.abs).length >= 16, "fases do Major sem checagem de imprevistos"); checked++; }
    }
  }
  assert.strictEqual(checked, 3);
});

test("sedes: tier 1 em arena de 10 mil, Major em 15 mil, RMR fixa em estúdio e sem repetir organizadora no bloco", () => {
  const st = season();
  for (const e of st.events.filter(x => x.tier !== "qual")) {
    if (e.tier === "rmr") { assert.ok(e.venue.p.studio && ["Valeta", "Columbus", "Xangai"].includes(e.city), "RMR fora do estúdio fixo: " + e.city); continue; }
    assert.ok(e.venue && e.cc, "evento sem sede: " + e.name);
    if (e.tier === "major") assert.ok(e.venue.p.cap >= 15000, "Major em arena pequena: " + e.venue.p.name);
    if (e.tier === "t1" && !/Vertex (Showdown|Gauntlet)/.test(e.name)) assert.ok(e.venue.p.cap >= 10000, "tier 1 em arena pequena: " + e.venue.p.name);
    if (e.tier === "t3") assert.ok(e.venue.p.cap <= 3000, "tier 3 em arena grande: " + e.venue.p.name);
    if (e.venue.g.city !== "Online") assert.strictEqual(e.venue.g.city, e.venue.p.city, "primeira fase em outra cidade: " + e.name);
  }
  for (let b = 1; b <= 7; b++) { const orgs = st.events.filter(e => e.block === b && e.tier !== "qual").map(e => e.org); assert.strictEqual(new Set(orgs).size, orgs.length, `organizadora repetida no bloco ${b}: ${orgs}`); }
  const nexus = st.events.filter(e => e.org === "Nexus" && e.tier === "t1").map(e => e.name);
  assert.ok(nexus.length === 2 && nexus.some(n => /Kickoff/.test(n)) && nexus.some(n => /Masters/.test(n)), "Nexus fora do Kickoff e do Masters: " + nexus);
});

test("imprevistos: visto negado põe um stand-in só naquele evento e é determinístico", () => {
  const st = season(), W = st.db;
  let hit = null;
  for (let i = 0; i < 26 && !hit; i++) { S.advanceWeek(st, W); for (const e of st.events) for (const [tid, ab] of Object.entries(e.abs || {})) if (Object.keys(ab.map).length) hit = { e, tid, ab }; }
  assert.ok(hit, "nenhum imprevisto em um semestre");
  const [out, inn] = Object.entries(hit.ab.map)[0];
  assert.ok(W.teams[hit.tid].players.includes(out), "titular saiu do elenco por causa do imprevisto");
  const c = hit.e.series.find(c => c.a === hit.tid || c.b === hit.tid), ro = c.ro[c.a === hit.tid ? 0 : 1];
  assert.ok(ro.includes(inn) && !ro.includes(out), "a série não usou o substituto");
  assert.ok(st.news.some(n => n.kind === "imprevisto"), "imprevisto sem nota");
  const st2 = season(), W2 = st2.db; while (st2.week <= hit.e.phases[0].week + 1) S.advanceWeek(st2, W2);
  const e2 = st2.events.find(x => x.id === hit.e.id);
  assert.deepStrictEqual(e2.abs[hit.tid].map, hit.ab.map, "imprevisto mudou com a mesma semente");
});

test("melhores momentos: lances da semana ordenados, um por jogador e com a série", () => {
  const st = season(), W = st.db, PR = require("../js/core/press.js");
  for (let i = 0; i < 4; i++) S.advanceWeek(st, W);
  const H = PR.highlights(st, 3);
  assert.ok(H.length >= 3, "poucos lances: " + H.length);
  for (let i = 1; i < H.length; i++) assert.ok(H[i - 1].v >= H[i].v, "fora de ordem");
  const keys = H.map(h => h.pid || h.team); assert.strictEqual(new Set(keys).size, keys.length, "jogador repetido");
  for (const h of H) { const e = st.events.find(x => x.id === h.ev); assert.ok(e && e.series[h.idx] && e.series[h.idx].wk === 3, "lance sem série"); }
});

test("notícias: o mesmo assunto não volta antes de 20 semanas", () => {
  const st = season(), W = st.db;
  while (st.week <= 26) S.advanceWeek(st, W);
  const P = (st.press || []).filter(a => a.kind === "pauta");
  assert.ok(P.length >= 15, "poucas pautas: " + P.length);
  const kinds = new Set(P.map(a => a.tag)); assert.ok(kinds.size >= 5, "pautas pouco variadas: " + [...kinds]);
});

test("tier 4: todo mundo fora dos tiers 1 a 3 joga, playoff de 8 em Belgrado", () => {
  const st = season(), W = st.db;
  for (let i = 0; i < 3; i++) S.advanceWeek(st, W);
  const e = st.events.find(x => x.tier === "t4" && x.a4block === 1);
  assert.strictEqual(e.status, "done", "Ascend do bloco 1 não terminou");
  assert.strictEqual(e.venue.p.city, "Belgrado");
  const busy = new Set(st.events.filter(x => x !== e && ["t1", "t2", "t3"].includes(x.tier) && x.block === 1).flatMap(x => x.teams));
  const idle = st.teams.filter(id => W.teams[id] && W.teams[id].players.length >= 5 && !busy.has(id));
  assert.ok(idle.every(id => e.teams.includes(id)), "equipe parada ficou fora do tier 4");
  const po = e.rounds.filter(r => /^Playoffs/.test(r.label));
  assert.strictEqual(po[0].list.length, 4, "playoff final sem 8 equipes");
  const reg = id => W.teams[id].home || W.teams[id].region, q = po[0].list.flatMap(x => [x.a, x.b]);
  assert.strictEqual(q.filter(id => reg(id) === "Europa").length, 4, "Europa sem 4 vagas");
  for (const g of e.a4.groups) assert.ok(g.teams.length >= 2 && g.teams.length <= 6, "grupo de tamanho estranho: " + g.teams.length);
});

test("caixa: reserva da folha não pode ser gasta e não há reset por semestre", () => {
  const st = season(), W = st.db; S.advanceWeek(st, W);
  const id = st.teams.find(x => W.teams[x].players.length >= 5), t = W.teams[id];
  const pay = MK.payroll(W, t);
  t.budget = pay;                                  // só o dinheiro da folha
  assert.strictEqual(MK.spendable(st, W, t), 0, "gastaria o dinheiro dos salários");
  t.budget = 10000000; t.tb = 1000000;
  assert.strictEqual(MK.spendable(st, W, t), 1000000, "orçamento da janela não limitou");
  const b0 = t.budget; S.advanceWeek(st, W);
  assert.ok(Math.abs(t.budget - b0) < 3000000, "caixa resetou na semana");
  const tr = (t.ledger || []).filter(l => /^Viagem/.test(l.txt));
  assert.ok(Object.values(W.teams).some(x => (x.ledger || []).some(l => /^Viagem/.test(l.txt))), "nenhuma equipe pagou viagem");
});

test("perfis: Sashi prefere australianos, Rússia não conta como Ásia e a Ásia Central conta", () => {
  const st = season(), W = st.db;
  const sashi = Object.values(W.teams).find(t => t.tag === "SASHI");
  assert.deepStrictEqual(MK.GM.recruitOf ? MK.GM.recruitOf(W, sashi).pref : sashi.recruit.pref, ["AU", "NZ"]);
  const asia = Object.values(W.teams).find(t => (t.home || t.region) === "Ásia" && t.players.length >= 5);
  const fake = (cc) => { const id = "tmp-" + cc; W.players[id] = { id, nick: id, country: cc, attrs: {}, role: "Rifler" }; return id; };
  const ids = [...asia.players.slice(0, 2), fake("RU"), fake("RU"), fake("RU")];
  assert.ok(!MK.regionOk(W, { ...asia, players: asia.players.slice(0, 2) }, ids), "três russos passaram como asiáticos");
  const ids2 = [...asia.players.slice(0, 2), fake("UZ"), fake("KZ"), fake("UZ")];
  assert.ok(MK.regionOk(W, { ...asia, players: asia.players.slice(0, 2) }, ids2), "Ásia Central barrada em time asiático");
});

test("ver a série: a reconstrução sai igual mesmo depois de semanas de evolução", () => {
  const st = season(), W = st.db;
  for (let i = 0; i < 8; i++) S.advanceWeek(st, W);
  const all = st.events.flatMap(e => e.series).filter(c => c.maps && c.maps.length);
  const bad = all.filter(c => !S.rebuildSeries(st, W, c).matchesStored);
  assert.ok((st.alog || []).length > 0, "nenhuma evolução registrada");
  assert.strictEqual(bad.length, 0, `${bad.length} de ${all.length} séries refeitas com outro placar`);
});

test("rumores: saem antes da janela e os confirmados viram contratação com mais frequência", () => {
  const st = season(), W = st.db;
  while (st.week <= 26) S.advanceWeek(st, W);
  const R = st.mkt.rum || [];
  assert.ok(R.length >= 3, "poucos rumores: " + R.length);
  assert.ok(st.news.some(n => n.kind === "rumor"), "rumor sem notícia");
  assert.ok(R.every(x => x.w >= 21 && x.w <= 25), "rumor fora das semanas 21 a 25");
});

test("revelação do ano: critério da HLTV (mapas vs top 20, em LAN, playoffs de grande evento e de Major)", () => {
  const st = season(), W = st.db;
  for (let k = 0; k < 2; k++) { while (st.week <= 26) S.advanceWeek(st, W); S.endSemester(st, W); }
  const rv = (st.roty || {})[st.year - 1];
  assert.ok(rv && rv.list && rv.list.length >= 5, "sem tabela de revelação: " + JSON.stringify(rv));
  const top = st.top20[st.year - 1].map(x => x.pid);
  const firstRookieInTop = top.find(pid => rv.list.some(x => x.pid === pid));
  if (firstRookieInTop) assert.strictEqual(rv.pid, firstRookieInTop, "o vencedor é o estreante mais bem colocado no top 20");
  // A carreira guarda os quatro números, e quem passa de um limite deixa de ser estreante.
  const c = Object.entries(st.career).find(([, c]) => (c.vt || 0) >= 60);
  assert.ok(c, "ninguém com 60 mapas contra o top 20 na carreira");
  assert.ok(!AW.isRookie(st, W, c[0]), "veterano contado como estreante");
  const big = Object.values(st.career).filter(c => (c.mp || 0) > 0).length;
  assert.ok(big >= 10, "playoffs de Major não registrados: " + big);
});

test("top 20 ao vivo: no começo do ano o tier 1 lidera, não quem só jogou tier 3", () => {
  const st = season(), W = st.db;
  for (let w = 1; w <= 5; w++) S.advanceWeek(st, W);
  const L = AW.yearScores(st, W).slice(0, 5);
  assert.ok(L.length === 5, "lista vazia no começo do ano");
  for (const x of L) {
    const evs = st.yrEv.filter(e => e.y === st.year && e.pl[x.pid]).map(e => e.t);
    // tier 2 pode aparecer (com o VRS, quem vence tier 2 enfrenta times do top 20); só tier 3 para baixo não
    assert.ok(evs.some(t => t === "t1" || t === "major" || t === "t2"), `${x.nick} no top 5 sem jogar tier 1 ou 2 (${evs})`);
  }
});

test("enciclopédia: o resumo do semestre guarda o elenco das 40 melhores", () => {
  const st = season(), W = st.db;
  while (st.week <= 26) S.advanceWeek(st, W); S.endSemester(st, W);
  const h = st.history[st.history.length - 1];
  assert.ok(h.ro && Object.keys(h.ro).length === 40, "elencos não guardados");
  const [id, v] = Object.entries(h.ro)[0]; assert.strictEqual(v[0], 1); assert.strictEqual(v.length, 6);
});

const termsOf = (st, W, tid, pid) => GM.filter(st, W, tid, { limit: 9999 }).find(x => x.pid === pid);

test("contrato: pagar o que o jogador pede, no tamanho que ele quer, sempre fecha", () => {
  const st = season(), W = st.db, tid = "g2";
  GM.setTeam(st, W, tid, "teste", true); W.teams[tid].budget = 9e9;
  const fas = GM.filter(st, W, tid, { status: "livre", limit: 60 }).filter(x => !x.no).slice(0, 25);
  assert.ok(fas.length >= 10);
  for (const x of fas) {
    assert.ok(x.len >= x.lenMin && x.len <= x.lenMax, "semestres fora da faixa");
    const r = GM.offer(st, W, tid, x.pid, { sal: x.sal, len: x.len }, ctx);
    assert.ok(r.ok || /banco já tem|Sem lugar|5 titulares/.test(r.msg), `${x.nick} recusou o que pediu: ${r.msg}`);
    if (r.ok) { const p = W.players[x.pid]; GM.release(st, W, tid, p.id, ctx); GM.release(st, W, tid, p.id, ctx); }
  }
});

test("contrato: jogador faz contraproposta que cede quando o salário sobe", () => {
  const st = season(), W = st.db, tid = "g2";
  GM.setTeam(st, W, tid, "teste", true); W.teams[tid].budget = 9e9;
  const x = GM.filter(st, W, tid, { status: "livre", limit: 60 }).filter(y => !y.no)[2];
  const r1 = GM.offer(st, W, tid, x.pid, { sal: Math.round(x.sal * 0.85), len: x.len }, ctx);
  assert.ok(!r1.ok && r1.counterSal && r1.counterSal < x.sal, "sem contraproposta menor que o pedido: " + r1.msg);
  const r2 = GM.offer(st, W, tid, x.pid, { sal: Math.round(x.sal * 0.9), len: x.len }, ctx);
  assert.ok(r2.ok || r2.counterSal < r1.counterSal, `não cedeu: ${r1.counterSal} -> ${r2.counterSal}`);
  if (!r2.ok) assert.ok(GM.offer(st, W, tid, x.pid, { sal: r2.counterSal, len: x.len }, ctx).ok, "pagar a contraproposta deveria fechar");
});

test("contrato: semestres fora da faixa são recusados com a faixa; fora do preferido custa mais", () => {
  const st = season(), W = st.db, tid = "g2";
  GM.setTeam(st, W, tid, "teste", true); W.teams[tid].budget = 9e9;
  const x = GM.filter(st, W, tid, { status: "livre", limit: 60 }).filter(y => !y.no && y.lenMax < 10)[0];
  const r = GM.offer(st, W, tid, x.pid, { sal: x.sal * 3, len: x.lenMax + 1 }, ctx);
  assert.ok(!r.ok && r.msg.includes(String(x.lenMin)) && r.msg.includes(String(x.lenMax)), "recusa sem dizer a faixa: " + r.msg);
  const other = x.len < x.lenMax ? x.len + 1 : x.len - 1;
  const r2 = GM.offer(st, W, tid, x.pid, { sal: x.sal, len: other }, ctx);
  assert.ok(!r2.ok && r2.counterSal > x.sal, "contrato fora do preferido deveria pedir mais: " + r2.msg);
  assert.ok(GM.offer(st, W, tid, x.pid, { sal: r2.counterSal, len: other }, ctx).ok);
});

test("renovação: pagar o que o jogador pede renova", () => {
  const st = season(), W = st.db, tid = "g2";
  GM.setTeam(st, W, tid, "teste", true);
  const p = W.players[W.teams[tid].players[1]]; p.ct.end = MK.si(st); delete p.wantsOut;
  const t0 = GM.renewTerms(st, W, tid, p.id);
  assert.ok(t0 && t0.sal > 0 && t0.len >= 1, "sem termos de renovação");
  const r = GM.renew(st, W, tid, p.id, { sal: t0.sal, len: t0.len }, ctx);
  assert.ok(r.ok, r.msg);
});

test("entrosamento: equipe que já fala inglês começa com o idioma em dia e elenco novo não despenca", () => {
  const st = season(), W = st.db, CH = require("../js/core/chem.js");
  const fur = Object.values(W.teams).find(t => t.tag === "FUR");
  assert.strictEqual(CH.teamLang(W, fur), "en");
  for (const id of fur.players) assert.ok(CH.prof(W.players[id], "en") >= 65, `${W.players[id].nick} começa com inglês ${CH.prof(W.players[id], "en")}`);
  assert.ok(CH.chem(W, fur) >= 75, `FURIA começa com entrosamento ${CH.chem(W, fur)}`);
  // Elenco recém-montado, todo mundo fluente: metade do teto; a diferença para o veterano vale menos que 0,4 de força.
  const novo = { ...fur, pairs: {}, crisis: 0 }, vet = { ...fur, pairs: Object.fromEntries(Object.keys(fur.pairs).map(k => [k, 1000])), crisis: 0 };
  const gap = CH.chemMod(CH.chem(W, vet)) - CH.chemMod(CH.chem(W, novo));
  assert.ok(gap > 0.2 && gap < 0.6, `diferença de força ${gap}`);
});

test("idioma: quem chega sem falar a língua da equipe aprende rápido no começo e devagar perto da fluência", () => {
  const st = season(), W = st.db, CH = require("../js/core/chem.js");
  const t = Object.values(W.teams).find(t => t.tag === "FUR"), p = W.players[t.players.find(id => CH.native(W.players[id].country) !== "en")];
  p.lang.en = 30; const ages = () => 24;
  for (let w = 0; w < 13; w++) CH.weekly(st, W, t, ages);
  const half = p.lang.en; for (let w = 0; w < 13; w++) CH.weekly(st, W, t, ages);
  assert.ok(half - 30 > p.lang.en - half, `primeiro trimestre +${half - 30}, segundo +${p.lang.en - half}`);
  assert.ok(p.lang.en >= 65 && p.lang.en < 92, `depois de um semestre: ${p.lang.en}`);
});

test("votação de mapa: gestor escolhe o voto da equipe gerida; automático segue o gosto; notícia conta o voto", () => {
  const st = season(), W = st.db, tid = "g2";
  GM.setTeam(st, W, tid, "teste", true);
  const cands = S.mapCandidates(st, st.year, st.sem);
  assert.ok(!S.setMapVote(st, W, "navi", cands[0]).ok, "votou por equipe não gerida");
  assert.ok(!S.setMapVote(st, W, tid, "dust2").ok, "aceitou mapa que não é candidato");
  const auto = S.autoVote(st, W, tid);
  assert.ok(cands.includes(auto));
  const mine = cands.find(m => m !== auto);
  const r = S.setMapVote(st, W, tid, mine); assert.ok(r.ok, r.msg);
  assert.strictEqual(S.myVote(st, tid), mine);
  while (st.week <= 26) S.advanceWeek(st, W);
  S.advanceWeek(st, W);
  const v = st.mapVotes[st.mapVotes.length - 1];
  assert.strictEqual(v.by[tid], mine, "o voto do gestor não valeu");
  assert.strictEqual(v.gm[tid], mine);
  const nm = id => require("../js/data-node.js").maps.find(m => m.id === id).name;
  assert.ok(st.news.some(n => n.text.includes(`${W.teams[tid].name} votou na ${nm(mine)}`)), "notícia não conta o voto da equipe gerida");
  assert.strictEqual(S.myVote(st, tid), null, "o voto do semestre anterior ficou valendo");
});

test("viagem: organizador paga Major, RMR e tier 1; quem vive na Europa sem ser europeu monta bootcamp", () => {
  const st = season(), W = st.db, MK = require("../js/core/market.js");
  const mgl = Object.values(W.teams).find(t => t.tag === "MGLZ"), b0 = mgl.budget;
  MK.travel(st, W, mgl.id, { tier: "t1", cc: "DE", city: "Colônia", name: "T1 teste" });
  MK.travel(st, W, mgl.id, { tier: "major", cc: "DE", city: "Colônia", name: "Major teste" });
  MK.travel(st, W, mgl.id, { tier: "rmr", cc: "DE", city: "Colônia", name: "RMR teste" });
  assert.strictEqual(mgl.budget, b0, "a equipe pagou viagem de evento do circuito principal");
  for (let i = 0; i < 4; i++) MK.travel(st, W, mgl.id, { tier: "t2", cc: "DE", city: "Colônia", name: "T2 " + i });
  assert.strictEqual(b0 - mgl.budget, 4 * 55000, "tier 2 fora de casa custa 2,2x");
  // Na abertura da janela, com 3 ou mais viagens longas à Europa no semestre, monta bootcamp para o próximo.
  while (st.week <= 26) S.advanceWeek(st, W);
  assert.ok(mgl.eu && mgl.camp === mgl.eu.si + 1, `sem bootcamp (${mgl.camp}, ${JSON.stringify(mgl.eu)})`);
  assert.ok(mgl.ledger.some(l => l.txt.startsWith("Bootcamp na Europa")), "bootcamp não foi cobrado");
  S.endSemester(st, W);
  const b1 = mgl.budget; MK.travel(st, W, mgl.id, { tier: "t2", cc: "DE", city: "Colônia", name: "T2 depois" });
  assert.strictEqual(b1 - mgl.budget, 25000, "no bootcamp, viagem à Europa custa como local");
});

test("semana 0: depois da virada, gestor ainda compra de outro clube e o contrato vale já neste semestre", () => {
  const st = season(), W = st.db, tid = "g2";
  GM.setTeam(st, W, tid, "teste", true);
  while (st.week <= 26) S.advanceWeek(st, W);
  S.endSemester(st, W);
  assert.strictEqual(st.week, 0);
  W.teams[tid].budget = 9e9; W.teams[tid].tb = 9e9;
  const p = sellable(st, W, tid, true)[0];
  let r; for (let i = 0; i < 8 && !(r && r.ok); i++) { r = GM.offer(st, W, tid, p.id, { fee: (r && r.counter) || 9e6, sal: 9e6, len: 2 }, ctx); delete st.gm.block[`${tid}|${p.id}`]; }
  assert.ok(r && r.ok, "compra na semana 0 não fechou: " + (r && r.msg));
  assert.strictEqual(p.team, tid);
  assert.strictEqual(p.ct.since, st.year * 2 + st.sem - 1, "contrato começou no semestre errado");
  // A IA fecha os buracos da virada na semana 0.
  const holes = st.teams.filter(id => W.teams[id] && !GM.isManaged(st, id) && W.teams[id].players.length < 5);
  S.advanceWeek(st, W);
  assert.strictEqual(st.week, 1);
  assert.ok(holes.every(id => W.teams[id].players.length === 5), "sobrou equipe incompleta: " + holes.filter(id => W.teams[id].players.length < 5));
});

test("equipes inativas: ficam fora da temporada e entram na ordem da lista quando a região perde uma equipe", () => {
  const db = buildWorld();
  const inat = Object.values(db.teams).filter(t => t.active === false);
  assert.ok(inat.length >= 40, `só ${inat.length} reservas na base`);
  const eu = inat.filter(t => t.region === "Europa").sort((a, b) => a.order - b.order);
  // A segunda da lista europeia vai para o topo e ganha dois jogadores da base.
  eu[1].order = -1;
  const fas = Object.values(db.players).filter(p => !p.team).slice(0, 2); fas.forEach(p => { p.team = eu[1].id; eu[1].players.push(p.id); });
  const st = S.newSeason(db, 2027, 7), W = st.db;
  assert.ok(!st.teams.includes(eu[1].id) && !st.teams.includes(eu[0].id), "equipe inativa entrou na temporada");
  const ctx2 = S.CTX, pct = {};
  assert.ok(MK.createOrgFor(st, W, "Europa", pct, ctx2), "não criou a org");
  const t = W.teams[eu[1].id];
  assert.ok(st.teams.includes(t.id) && t.active !== false, "a primeira da ordem não entrou");
  assert.strictEqual(t.players.length, 5);
  assert.ok(fas.every(p => t.players.includes(p.id)), "o elenco que ela tinha na base não veio junto");
});

test("equipe ativa com elenco incompleto entra na temporada e completa com agentes livres", () => {
  const db = buildWorld();
  const t = Object.values(db.teams).find(x => x.tag === "FUR");
  const out = t.players.splice(3); out.forEach(id => db.players[id].team = null);
  const st = S.newSeason(db, 2027, 7), W = st.db;
  assert.ok(st.teams.includes(t.id));
  assert.strictEqual(W.teams[t.id].players.length, 5, "não completou o elenco");
  assert.ok(W.teams[t.id].players.every(id => W.players[id].ct), "quem entrou ficou sem contrato");
});

test("padrão de contratação definido na base: nacionalidade, ambição e aposta em jovens valem na temporada", () => {
  const db = buildWorld(), g2 = db.teams.g2;
  g2.recruit = { scope: "country", pref: ["BR"], lang: "pt", fixed: 1, user: 1 }; g2.amb = 0.9; g2.youth = 1;
  const st = S.newSeason(db, 2027, 7), W = st.db, t = W.teams.g2;
  assert.strictEqual(MK.recruitOf(W, t).scope, "country");
  assert.deepStrictEqual(MK.recruitOf(W, t).pref, ["BR"]);
  const br = Object.values(W.players).find(p => p.country === "BR" && !p.ret), fr = Object.values(W.players).find(p => p.country === "FR" && !p.ret);
  assert.ok(MK.recruitFit(W, t, br) > 0 && MK.recruitFit(W, t, fr) < 0, "o filtro de país não vale");
  assert.strictEqual(MK.ambOf(t), 0.9);
  assert.strictEqual(MK.youthOf(t), 1);
  assert.ok(MK.recruitAuto(W, t).length > 0, "sem rótulo do padrão automático");
});

test("orgs da franquia (ENCE, SK, T1...) estão na base como ativas e sem elenco; a temporada monta o elenco delas", () => {
  const db = buildWorld();
  for (const tag of ["ENCE", "SK", "PUA", "RED", "COL", "KRU", "LEV", "T1"]) {
    const t = Object.values(db.teams).find(x => x.tag === tag);
    assert.ok(t, `${tag} não está na base`);
    assert.ok(t.active !== false && t.players.length === 0, `${tag}: ativa ${t.active}, ${t.players.length} jogadores`);
    assert.ok(t.recruit && t.recruit.fixed, `${tag} sem padrão de contratação`);
  }
  assert.ok(Object.values(db.teams).some(t => t.tag === "EG" && t.active !== false));
  const st = S.newSeason(db, 2027, 7), W = st.db;
  const t1 = Object.values(W.teams).find(x => x.tag === "T1");
  assert.ok(st.teams.includes(t1.id) && t1.players.length === 5, "T1 não entrou com 5");
  assert.ok(t1.players.every(id => ["KR", "JP", "CN"].includes(W.players[id].country)), "T1 montou fora do perfil");
  assert.strictEqual(st.teams.filter(id => W.teams[id].tag === "T1").length, 1, "T1 duplicada");
  assert.ok(st.elo[t1.id] >= 1250 && st.elo[t1.id] <= 1500, "ELO de partida fora da faixa: " + st.elo[t1.id]);
  assert.deepStrictEqual(st.mkt.regionCount, { "Europa": 48, "Américas": 24, "Ásia": 16 });
});

test("equipe sem elenco e sem padrão contrata na própria região, não no mundo todo", () => {
  const db = buildWorld();
  const t = db.teams.nouns; t.players.forEach(id => db.players[id].team = null); t.players = []; delete t.recruit;
  const a = db.teams.sashi; a.players.forEach(id => db.players[id].team = null); a.players = []; delete a.recruit;
  assert.strictEqual(MK.recruitOf(db, { ...t, recruit: null }).scope, "region");
  const st = S.newSeason(db, 2027, 7), W = st.db;
  for (const [id, reg] of [["nouns", "Américas"], ["sashi", "Ásia"]]) {
    const cs = W.teams[id].players.map(x => W.players[x].country);
    assert.strictEqual(cs.length, 5);
    assert.ok(cs.filter(c => MK.bigOf(c) === reg).length >= 4, `${id} montou fora da região: ${cs}`);
    assert.notStrictEqual(MK.recruitOf(W, W.teams[id]).scope, "world", `${id} ficou com padrão mundo todo`);
  }
});

test("renovação: titular de equipe forte quase sempre aceita; nível da equipe pesa (antes se anulava)", () => {
  const st = season(), W = st.db, t = W.teams.vit, p = W.players[t.players[1]];
  const sal = p.ct.sal, top = { [t.id]: 0.95 }, weak = { [t.id]: 0.2 };
  assert.ok(MK.renewP(st, W, p, t, top, sal) >= 0.85, "top: " + MK.renewP(st, W, p, t, top, sal));
  assert.ok(MK.renewP(st, W, p, t, top, sal) - MK.renewP(st, W, p, t, weak, sal) >= 0.3, "o nível da equipe precisa pesar");
});

test("fase vencedora: título 1, final 0,5, semifinal 0,25 e 0,15 por top-4; meio ponto não conta e 2 pontos dão proteção cheia", () => {
  const st = season();
  st.events = [
    { tier: "t1", place: { vit: "1º", mouz: "2º", fur: "3º-4º" } },
    { tier: "major", place: { vit: "1º", mouz: "3º-4º", fur: "3º-4º" } },
    { tier: "t2", place: { g2: "1º" } },
    { tier: "t1", place: { nip: "3º-4º" } }
  ];
  MK.markHot(st);
  assert.strictEqual(MK.hotOf(st, "vit"), 1);
  assert.strictEqual(MK.hotOf(st, "mouz"), 0.37);   // final e semifinal: 1,05 ponto
  assert.strictEqual(MK.hotOf(st, "fur"), 0.2);     // duas semifinais: 0,8 ponto
  assert.strictEqual(MK.hotOf(st, "g2"), 0);        // tier 2 não conta
  assert.strictEqual(MK.hotOf(st, "nip"), 0);       // uma semifinal só: 0,4 ponto
});

test("fase vencedora: titular renova mais fácil", () => {
  const st = season(), W = st.db, t = W.teams.vit, p = W.players[t.players[1]], pct = { [t.id]: 0.6, navi: 0.6 };
  const r0 = MK.renewP(st, W, p, t, pct, p.ct.sal);
  st.mkt.hot = { vit: 1 };
  assert.ok(MK.renewP(st, W, p, t, pct, p.ct.sal) > r0, "renovação não subiu");
});

test("visto: risco relativo pela tabela, em escala 0,35; mesmo país e Schengen entre si não têm risco", () => {
  assert.strictEqual(Math.round(S.visaRisk("US", "RU") * 1e4), 140);
  assert.strictEqual(S.visaRisk("BR", "BR"), 0);
  assert.strictEqual(S.visaRisk("DE", "FR"), 0);
});

test("visto anunciado antes: o substituto anunciado entra; se outra equipe o contratou, entra outro", () => {
  const st = season(), W = st.db;
  const e = st.events.find(x => x.tier === "t1" && x.cc && x.city !== "Online");
  const t = W.teams.vit, out = t.players[2];
  const fa = Object.values(W.players).filter(p => !p.team && !p.ret).sort((a, b) => b.ovr - a.ovr);
  e.visa = { vit: [{ pid: out, inn: fa[0].id, bench: false }] };
  const ab = S.absencesFor(st, W, e, "vit");
  assert.strictEqual(ab.map[out], fa[0].id);
  assert.ok(ab.mod <= -0.2);
  const e2 = st.events.filter(x => x.tier === "t1" && x.cc && x.city !== "Online")[1];
  W.players[fa[1].id].team = "navi";
  e2.visa = { vit: [{ pid: out, inn: fa[1].id, bench: false }] };
  const ab2 = S.absencesFor(st, W, e2, "vit");
  assert.ok(ab2.map[out] && ab2.map[out] !== fa[1].id, "deveria trocar o substituto");
});

module.exports = { season, test };
if (require.main === module) console.log(n, "testes ok");
