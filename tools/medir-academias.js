// Mede o custo das academias na franquia: jogadores no save, tamanho do save e tempo do semestre, com as academias
// ligadas e desligadas. Uso: node tools/medir-academias.js [seed] [anos]. Saída: tabela em markdown.
const { S } = require("./world.js");
const base = require("../tests/fixtures/franquia-db.json");
const seed = +(process.argv[2] || 3), years = +(process.argv[3] || 5);
const marks = [0, 1, 3, 5].filter(y => y < years).concat(years);
const num = (x, d = 0) => x.toFixed(d).replace(".", ",");
function measure(acad) {
  const st = S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", ...(acad ? {} : { acad: false }) }), db = st.db, rows = [];
  const snap = y => { const P = Object.values(db.players), ret = P.filter(p => p.ret).length; rows.push({ y, ativos: P.length - ret, ret, total: P.length, mb: Buffer.byteLength(JSON.stringify(st)) / 1e6 }); };
  snap(0);
  let ms = 0;
  for (let n = 1; n <= years * 2; n++) {
    const k = `${st.year}.${st.sem}`, t0 = process.hrtime.bigint();
    while (`${st.year}.${st.sem}` === k) S.advanceWeek(st, db);
    ms += Number(process.hrtime.bigint() - t0) / 1e6;
    if (n % 2 === 0 && marks.includes(n / 2)) snap(n / 2);
  }
  return { rows, sem: ms / (years * 2) / 1000 };
}
const on = measure(true), off = measure(false);
console.log(`Semente ${seed}, ${years} anos.\n`);
console.log("| Ano | Academias | Ativos | Aposentados | Total | Save (MB) |\n|---|---|---|---|---|---|");
on.rows.forEach((r, i) => { for (const [name, x] of [["ligadas", r], ["desligadas", off.rows[i]]]) console.log(`| ${x.y} | ${name} | ${x.ativos} | ${x.ret} | ${x.total} | ${num(x.mb, 2)} |`); });
console.log(`\nTempo médio do semestre: ${num(on.sem, 2)} s ligadas, ${num(off.sem, 2)} s desligadas (${num(on.sem / off.sem, 2)} vezes).`);
const at = (m, y) => m.rows.find(r => r.y === y);
if (at(on, 3)) console.log(`Ano 3: ${at(on, 3).total - at(off, 3).total} jogadores a mais; save ${num(at(on, 3).mb / at(off, 3).mb, 2)} vezes.`);
if (at(on, 3) && at(on, 5)) console.log(`Crescimento do total do ano 3 ao 5: ${at(on, 5).total - at(on, 3).total} ligadas, ${at(off, 5).total - at(off, 3).total} desligadas.`);
