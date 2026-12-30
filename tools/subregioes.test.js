// Sub-regiões: divisão dos países, perfil de contratação, cenário do zero e filtro do mercado.
const assert = require("assert");
const { buildWorld, MK, S } = require("./world.js");
assert.strictEqual(MK.subOf("BR"), "Brasil");
assert.strictEqual(MK.subOf("AR"), "América do Sul hispânica");
assert.deepStrictEqual([MK.bigOf("BR"), MK.bigOf("AR")], ["Américas", "Américas"]);
assert.ok(MK.subsOf("Ásia").includes("Oceania") && !MK.subsOf("Ásia").includes("Brasil"));

const roster = ccs => ({ db: { players: Object.fromEntries(ccs.map((c, i) => [i, { id: i, country: c }])), teams: {} }, t: { tag: "zz", region: "Europa", players: ccs.map((c, i) => i) } });
const auto = ccs => { const { db, t } = roster(ccs); return MK.recruitOf(db, t); };
assert.deepStrictEqual(auto(["SE", "DK", "SE", "FI", "DE"]), { scope: "sub", sub: "Nórdicos", pref: ["SE", "DK", "FI"] });
assert.strictEqual(auto(["US", "US", "AU", "AU", "GB"]).scope, "world", "inglês não junta sub-regiões");
assert.strictEqual(auto(["BR", "PT", "BR", "PT", "CN"]).lang, "pt");
assert.strictEqual(auto(["BR", "BR", "BR", "BR", "AR"]).scope, "country");
assert.strictEqual(MK.recruitOf({ players: {} }, { tag: "zz", region: "Europa", country: "PL", players: [] }).sub, "Europa Central e Oriental");

const sashi = { tag: "SASHI", region: "Ásia", players: [] }, fit = cc => MK.recruitFit({ players: {} }, sashi, { country: cc });
assert.ok(fit("AU") > fit("DK") && fit("DK") < 0, "Sashi não prefere dinamarquês a australiano");
assert.ok(fit("CN") < 0 && fit("CN") > fit("DK"), "fora da sub-região, a mesma região pesa menos");
assert.strictEqual(MK.recruitLabel({ players: {} }, sashi), "sub-região: Oceania (pref. AU, NZ)");

// Cenário do zero: cinco níveis (país, língua, sub-região, região, mundo).
const z = S.newSeason(buildWorld(), 2001, 6, undefined, { cenario: "zero" }), seen = new Map();
for (const g of ["Europa", "Américas", "Ásia"]) for (let o = 0; o <= 1.0001; o += 0.05) {
  z.scene.open[g] = o; MK.eraHiring(z, z.db);
  for (const id of z.teams) {
    const t = z.db.teams[id]; if (!t.recruit || !t.recruit.era) continue;
    const k = MK.hireScope(z, t);
    const cc = MK.homeCountry(z.db, t);
    if (cc) assert.strictEqual(t.recruit.scope, MK.SCOPES[k === 1 && MK.langOf(cc) === "en" ? 2 : k]);   // inglês pula o nível da língua
    assert.strictEqual(t.maxf, k < 4 ? 0 : undefined);
    seen.set(k, t.recruit);
  }
}
assert.deepStrictEqual([...seen.keys()].sort(), [0, 1, 2, 3, 4]);
assert.ok(seen.get(2).sub && seen.get(2).pref.length, "perfil de sub-região da época sem sub ou países");

// O perfil é parede: fora dele o candidato não entra, mesmo como o melhor livre.
{ const g = S.newSeason(buildWorld(), 2027, 3), db = g.db, P = (country, extra) => ({ id: "x", country, team: null, attrs: {}, ...extra });
  const wall = (recruit, cc) => MK.langWall(g, db, { id: "t", tag: "zz", region: "Europa", players: [], recruit }, P(cc));
  const nord = { scope: "sub", sub: "Nórdicos", pref: ["SE"] };
  assert.ok(wall(nord, "FR") && wall(nord, "BR") && !wall(nord, "FI"));
  assert.ok(wall({ scope: "country", pref: ["US"], lang: "en" }, "AU") && !wall({ scope: "country", pref: ["US"], lang: "en" }, "CA"));
  assert.ok(wall({ scope: "country", pref: ["BR"], lang: "pt" }, "AR") && !wall({ scope: "country", pref: ["BR"], lang: "pt" }, "PT"));
  assert.ok(wall({ scope: "lang", lang: "en", pref: ["US", "CA"] }, "GB") && !wall({ scope: "lang", lang: "en", pref: ["GB"] }, "IE"));
  assert.ok(wall({ scope: "region", region: "Europa" }, "BR") && !wall({ scope: "lang", lang: "scan", soft: true, pref: ["SE"] }, "FR"));
  assert.ok(wall({ scope: "set", pref: ["KR", "JP"], ok: ["CN"] }, "AU") && !wall({ scope: "set", pref: ["KR", "JP"], ok: ["CN"] }, "CN"));
  const col = MK.FRANCHISE_NEW.find(o => o.tag === "COL");
  assert.ok(wall(col.recruit, "AU") && wall(col.recruit, "GB") && !wall(col.recruit, "CA"), "Complexity toma anglófono de fora da América do Norte"); }

// A parede não deixa equipe incompleta: perfil sem ninguém no mercado completa com gente gerada dentro dele.
for (const recruit of [{ scope: "country", pref: ["GT"] }, { scope: "sub", sub: "África", pref: [] }]) {
  const g = S.newSeason(buildWorld(), 2027, 4), db = g.db, t = db.teams[g.teams.find(id => db.teams[id].players.length === 5)];
  t.recruit = { ...recruit, fixed: 1, user: 1 };
  for (const id of t.players.splice(0)) db.players[id].team = null;
  MK.fillGap(g, db, t, MK.gmPct(g, db), S.CTX, null);
  const cs = t.players.map(id => db.players[id].country);
  assert.ok(cs.length === 5 && cs.every(c => !MK.langWall(g, db, t, { country: c })), `incompleta ou fora do perfil: ${cs}`);
}
// E num semestre inteiro ninguém fica com menos de 5, em nenhum cenário.
for (const mk of [() => S.newSeason(buildWorld(), 2027, 11), () => S.newSeason(require("../tests/fixtures/franquia-db.json"), 2027, 11, undefined, { cenario: "franquia" })]) {
  const g = mk(); while (g.history.length < 1 || g.week !== 1) S.advanceWeek(g, g.db);
  const short = g.teams.map(id => g.db.teams[id]).filter(t => t && !t.disbanded && t.players.length < 5).map(t => t.id);
  assert.deepStrictEqual(short, [], "equipes incompletas");
}

// Filtro de sub-região do mercado.
const st = S.newSeason(buildWorld(), 2027, 3), tid = st.teams[0];
const all = MK.GM.filter(st, st.db, tid, {}), br = MK.GM.filter(st, st.db, tid, { sub: "Brasil" });
assert.ok(br.length && br.length < all.length && br.every(x => x.country === "BR"));
assert.strictEqual(MK.GM.filter(st, st.db, tid, { sub: "" }).length, all.length);
console.log("subregioes: ok");
