// Revelação do ano na franquia: estreante é quem tem menos de 21 anos e está no primeiro ano com pelo menos 20 mapas
// na liga da franquia. No modo aberto continua o critério da HLTV.
require("./world.js");
const assert = require("assert");
const AW = require("../js/core/awards.js"), ST = require("../js/core/stories.js");

const db = { players: {
  novo: { id: "novo", nick: "novo", src: "g", born: 2009 },
  veio: { id: "veio", nick: "veio", src: "g", born: 2005 },
  repete: { id: "repete", nick: "repete", src: "g", born: 2009 },
  vpc: { id: "vpc", nick: "vpc", src: "g", born: 2009 },
  antigo: { id: "antigo", nick: "antigo", src: "g", born: 2009 }
}, teams: {} };
const fr = (career) => ({ fr: { lg: {} }, year: 2028, firstYear: 2027, sem: 2, career, vet0: [], topSet: [] });

// Franquia: idade e primeiro ano de franquia.
{
  const st = fr({ repete: { fy: 2027, lgy: true }, vpc: { lgy: true, t1m: 0 }, antigo: { t1m: 90 } });
  assert.ok(AW.isRookie(st, db, "novo"), "19 anos sem ano de franquia: estreante");
  assert.ok(!AW.isRookie(st, db, "veio"), "23 anos: fora pela idade");
  assert.ok(!AW.isRookie(st, db, "repete"), "já teve o ano de franquia em 2027: não repete");
  assert.ok(AW.isRookie(st, db, "vpc"), "ano anterior só no VPC: ainda estreante");
  assert.ok(!AW.isRookie(st, db, "antigo"), "save antigo sem o registro novo: 20+ mapas de tier 1 contam como ano de franquia");
}
// Fim do ano: o ano de franquia só é gravado com 20 mapas ou mais na liga, e não é sobrescrito.
{
  const st = { year: 2027, career: {}, pstats: {
    a: { maps: 40, lgm: 25, s: {} }, b: { maps: 40, lgm: 19, s: {} } } };
  ST.archiveYear(st, { players: {} }, []);
  assert.strictEqual(st.career.a.fy, 2027, "25 mapas de liga: ano de franquia gravado");
  assert.strictEqual(st.career.b.fy, undefined, "19 mapas de liga: não conta");
  assert.ok(st.career.b.lgy, "registro novo marcado");
  st.year = 2028; st.pstats = { a: { maps: 40, lgm: 30, s: {} } };
  ST.archiveYear(st, { players: {} }, []);
  assert.strictEqual(st.career.a.fy, 2027, "o primeiro ano não muda");
}
// Modo aberto: critério da HLTV, sem idade.
{
  const st = { year: 2028, firstYear: 2027, career: { veio: { vt: 10 }, novo: { vt: 70 } }, vet0: [], topSet: [] };
  assert.ok(AW.isRookie(st, db, "veio"), "aberto: idade não conta");
  assert.ok(!AW.isRookie(st, db, "novo"), "aberto: 60 mapas contra o top 20 tiram");
}
console.log("revelacao: ok");
