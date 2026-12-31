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
ids.push(M.nam.fila.concat(M.apac.fila).find(id => d.teams[id].franq));   // a fila da SPL nasce vazia
const free = Object.values(d.players).filter(p => !p.team);
ids.forEach((id, i) => { const p = free[i]; p.team = id; Object.assign(d.teams[id], { name: "Editada " + i, tag: "ED" + i, color: "#123456", custom: true, players: [p.id] }); });
const st = S.newSeason(d, 2027, 7, undefined, { cenario: "franquia", desmonte: false });
ids.forEach((id, i) => {
  const t = st.db.teams[id];
  check(t && t.name === "Editada " + i && t.tag === "ED" + i && t.color === "#123456" && t.players.includes(free[i].id), `franquia usa a edição de ${id}`);
  check(Object.values(st.db.teams).filter(x => x.pyr === t.pyr).length === 1, `sem duplicata de ${id}`);
});
check(!open(d)[ids[0]], "editada e inativa continua fora do cenário atual");
// Elenco salvo numa org da fila: espera com ela e assina quando ela é sorteada para o VPC.
{
  const q = M.eu.fila.find(id => d.teams[id].franq), five = free.slice(3).filter(p => LG.leagueOfCountry(p.country, "piramide") === "eu").slice(0, 5);   // residentes: sem estourar imports
  for (const p of five) p.team = null;
  const t0 = d.teams[q];
  for (const p of five) p.team = q;
  Object.assign(t0, { custom: true, players: five.map(p => p.id) });
  const s = S.newSeason(d, 2027, 8, undefined, { cenario: "franquia" }), db = s.db, mine = () => five.filter(p => db.players[p.id].team === q && !db.players[p.id].ret);
  for (let i = 0; i < 60 && s.sem === 1; i++) S.advanceWeek(s, db);
  const inWait = s.fr.wait.eu.includes(q), n = mine().length;
  if (inWait) {
    check(n === 5 && !db.teams[q].active, `elenco espera com a org na fila (${n}/5)`);
    s.fr.wait.eu = [q];
    LG.drawWait(s, db, "eu", { rankList: S.rankList, provisional: () => {}, news: () => {} });
  }
  const t = db.teams[q];
  check(t.active && five.every(p => t.players.includes(p.id) && db.players[p.id].ct), `entra no VPC com o elenco e contratos (${mine().length}/5)`);
}
console.log(fail ? `franquia-editor: ${fail} falha(s)` : "franquia-editor: ok");
process.exit(fail ? 1 : 0);
