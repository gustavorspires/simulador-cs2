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
    if (MK.homeCountry(z.db, t)) assert.strictEqual(t.recruit.scope, MK.SCOPES[k]);
    assert.strictEqual(t.maxf, k < 4 ? 0 : undefined);
    seen.set(k, t.recruit);
  }
}
assert.deepStrictEqual([...seen.keys()].sort(), [0, 1, 2, 3, 4]);
assert.ok(seen.get(2).sub && seen.get(2).pref.length, "perfil de sub-região da época sem sub ou países");

// Filtro de sub-região do mercado.
const st = S.newSeason(buildWorld(), 2027, 3), tid = st.teams[0];
const all = MK.GM.filter(st, st.db, tid, {}), br = MK.GM.filter(st, st.db, tid, { sub: "Brasil" });
assert.ok(br.length && br.length < all.length && br.every(x => x.country === "BR"));
assert.strictEqual(MK.GM.filter(st, st.db, tid, { sub: "" }).length, all.length);
console.log("subregioes: ok");
