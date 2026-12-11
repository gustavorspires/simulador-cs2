// Calculadora de OVR pelo HLTV (js/core/ovrcalc.js).
const assert = require("assert");
const OC = require("../js/core/ovrcalc.js"), E = require("../js/core/engine.js");
let n = 0; const test = (name, f) => { f(); n++; console.log("ok", name); };

test("FalleN (IGL, 0.90 vs top 30 em 221 mapas): o rating dele quase sozinho decide, com a correção de IGL", () => {
  const r = OC.calc({ r20: 0.90, m20: 198, r30: 0.90, m30: 221, r50: 0.91, m50: 236, r: 0.91, m: 240, role: "Rifler", igl: true, rank: 15 });
  assert.ok(Math.abs(r.base - 0.90) < 0.025, "rating equivalente " + r.base);
  assert.ok(r.weight > 0.85, "peso do jogador " + r.weight);
  assert.ok(r.ovr >= 74 && r.ovr <= 79, "OVR " + r.ovr);
});

test("donk (1.39 vs top 20 em 142 mapas) fica no topo, sem passar de 97", () => {
  const r = OC.calc({ r20: 1.39, m20: 142, r30: 1.39, m30: 150, r50: 1.40, m50: 160, r: 1.41, m: 170, role: "Entry", igl: false, rank: 3 });
  assert.ok(r.ovr >= 93 && r.ovr <= 97, "OVR " + r.ovr);
});

test("PoKeMon (2 mapas vs top 30, rating geral alto em time fraco): puxado para o nível do time, sem inflar", () => {
  const r = OC.calc({ r20: 0, m20: 0, r30: 1.20, m30: 2, r50: 1.15, m50: 6, r: 1.18, m: 80, role: "Rifler", igl: false, rank: 70 });
  const forte = OC.calc({ r30: 1.18, m30: 80, role: "Rifler", igl: false, rank: 70 });
  assert.ok(r.ovr < forte.ovr - 3, `amostra fraca ${r.ovr} x mesma nota contra top 30 ${forte.ovr}`);
  assert.ok(r.weight < 0.6);
});

test("sem nenhum mapa contra o top 50, usa o rating total com desconto", () => {
  const r = OC.calc({ r: 1.10, m: 60, role: "AWPer", igl: false, rank: 120 });
  assert.ok(r.base < 1.10 && r.ovr > 60 && r.ovr < 85, `${r.base} ${r.ovr}`);
});

test("nível base: gerar atributos com o nível devolvido dá exatamente o OVR calculado", () => {
  for (const [role, igl, ovr] of [["Rifler", false, 85], ["AWPer", false, 91], ["Suporte", true, 76], ["Entry", false, 70]]) {
    const { level, attrs } = OC.levelFor(ovr, role, igl, "teste" + role);
    assert.strictEqual(E.ovr({ role, igl, attrs }), ovr, `${role} nível ${level}`);
  }
});

test("os 7 números da HLTV mudam o perfil, não o OVR", () => {
  const sc = { firepower: 20, entrying: 67, trading: 47, opening: 32, closing: 47, sniping: 21, utility: 90 };
  const { attrs } = OC.levelFor(80, "Rifler", true, "fallen", sc);
  const plain = OC.levelFor(80, "Rifler", true, "fallen").attrs;
  assert.strictEqual(E.ovr({ role: "Rifler", igl: true, attrs }), 80);
  assert.ok(attrs.utility - attrs.aim > plain.utility - plain.aim + 6, "utilitário não subiu em relação à mira");
});
console.log(n + " testes ok");
