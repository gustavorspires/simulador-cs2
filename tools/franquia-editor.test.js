// Orgs que só a franquia cria, na base do editor: inativas, sem efeito fora da franquia e com as edições valendo nela.
const { S } = require("./world.js");
const LG = require("../js/core/league.js"), base = require("../tests/fixtures/franquia-db.json");
let fail = 0;
const check = (c, m) => { if (!c) { fail++; console.log("FALHOU:", m); } };
const d = JSON.parse(JSON.stringify(base)), real = new Set(Object.values(d.teams).map(t => t.tag));
const out = LG.editorOrgs(d, real);
for (const t of out) d.teams[t.id] = t;
check(out.length && out.every(t => t.active === false && t.franq && t.own && !t.players.length), "orgs novas entram inativas e sem elenco");
check(!LG.editorOrgs(d, real).length, "não duplica");
const open = db => S.newSeason(db, 2027, 7).db.teams;
check(JSON.stringify(Object.keys(open(d))) === JSON.stringify(Object.keys(open(base))), "cenário atual não muda");
// Edita uma org da fila e uma da liga: nome, sigla, cor e um jogador.
const M = LG.matchList(d, false), ids = [M.eu.fila, M.eu.franquia].map(l => l.find(id => d.teams[id].franq) || null).filter(Boolean);
ids.push(M.cei.fila.find(id => d.teams[id].franq));
const free = Object.values(d.players).filter(p => !p.team);
ids.forEach((id, i) => { const p = free[i]; p.team = id; Object.assign(d.teams[id], { name: "Editada " + i, tag: "ED" + i, color: "#123456", custom: true, players: [p.id] }); });
const st = S.newSeason(d, 2027, 7, undefined, { cenario: "franquia", desmonte: false });
ids.forEach((id, i) => {
  const t = st.db.teams[id];
  check(t && t.name === "Editada " + i && t.tag === "ED" + i && t.color === "#123456" && t.players.includes(free[i].id), `franquia usa a edição de ${id}`);
  check(Object.values(st.db.teams).filter(x => x.pyr === t.pyr).length === 1, `sem duplicata de ${id}`);
});
check(!open(d)[ids[0]], "editada e inativa continua fora do cenário atual");
console.log(fail ? `franquia-editor: ${fail} falha(s)` : "franquia-editor: ok");
process.exit(fail ? 1 : 0);
