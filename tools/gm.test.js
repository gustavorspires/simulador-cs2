// Testes das ações do gestor e das regras novas do mercado.
const assert = require("assert");
const { buildWorld, S, MK } = require("./world.js");
const GM = MK.GM;
const ctx = { news: () => { }, provisional: () => { } };
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok", name); };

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
  assert.ok(kids.every(k => !k.team), "jovem já saiu contratado");
  assert.strictEqual(st.mkt.opened, MK.si(st));
  const nk = kids.length, nr = ret.length, y = st.year, s0 = st.sem;
  S.advanceWeek(st, W);   // virada
  const kids2 = Object.values(W.players).filter(p => p.hist && p.hist[0] && p.hist[0].k === "surge" && p.hist[0].w === 26 && p.hist[0].y === y && p.hist[0].s === s0);
  const ret2 = Object.values(W.players).filter(p => p.ret && p.ret.y === y && p.ret.s === s0);
  assert.strictEqual(kids2.length, nk, "a virada criou outra geração");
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
  assert.ok(st.news.filter(n => n.kind === "marca").length < 80, "marcas demais no plantão");
});

test("ranking: equipe com elenco incompleto continua na tabela", () => {
  const st = season(), W = st.db;
  W.teams.g2.players = W.teams.g2.players.slice(0, 4);
  const n = r => S.rankBoard(st, W, r).length;
  assert.deepStrictEqual([n("Europa"), n("Américas"), n("Ásia"), n()], [48, 24, 16, 88]);
  assert.ok(!S.rankList(st, W, "Europa").includes("g2"), "rankList do motor só tem equipes completas");
});

module.exports = { season, test };
if (require.main === module) console.log(n, "testes ok");
