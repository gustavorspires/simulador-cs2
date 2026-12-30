// Ligas do cenário franquia: a tabela de cada liga, o teto e o piso salarial, o coeficiente com as vagas do Major e a
// fila de cada VPC. Os dados saem de st.fr, de CSLeague e de CSSeason.ligaTable.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const LG = () => CSLeague;
const num = v => (+v).toFixed(1).replace(".", ",");
// Evento de liga (kind "liga") ou de VPC do semestre.
const ligaEv = (st, lg) => st.events.find(e => e.tier === "liga" && e.kind === "liga" && e.lg === lg);
const ascEv = (st, k) => st.events.find(e => e.tier === "asc" && e.pool === k);
// Linhas da tabela (CSFormats.ligaRows): antes da 1ª rodada, as vagas na ordem do sorteio, tudo zerado.
const rows = (st, e, ids) => CSFormats.ligaRows(e, ids, st);
// Teto e piso só quando o teto salarial existe em CSLeague.
function capLine(st, lg) {
  if (typeof LG().capOf !== "function") return "";
  const cap = LG().capOf(st, lg), flo = typeof LG().floorOf === "function" ? LG().floorOf(st, lg) : cap / 2;
  const max = typeof LG().maxSal === "function" ? ` · máximo por jogador ${fmt$(LG().maxSal(st, { slot: true, lg }))} (o designado pode passar disso e conta ${Math.round(100 * LG().DP_SHARE)}% do teto)` : "";
  return `<p class="mute small">Teto salarial ${fmt$(cap)} · piso ${fmt$(flo)}${max}</p>`;
}
// Teto do VPC: um por pool, 40% da média dos tetos das ligas que ele alimenta; máximo por contrato de 20% dele.
function ascCap(st, k) {
  if (typeof LG().poolCap !== "function") return "";
  const cap = LG().poolCap(st, k);
  return `<p class="mute small">Teto salarial do VPC: ${fmt$(cap)} · máximo por jogador ${fmt$(Math.round(cap * LG().VPC_MAX))} (sem designado)</p>`;
}
// Playoff de acesso do semestre: o confronto e o placar, com link para o evento.
function promoLine(st, lg) {
  const e = st.events.find(x => x.kind === "promo" && x.lg === lg); if (!e) return "";
  const db = SD(), nm = id => db.teams[id] ? esc(db.teams[id].name) : esc(id), c = e.series[0];
  const what = e.cancelled ? "suspenso ou sem desafiante" : e.wo ? `${nm(e.teams[0])} perde por W.O. para ${nm(e.teams[1])}`
    : c ? `${nm(c.a)} ${c.w[0]}-${c.w[1]} ${nm(c.b)}` : e.teams.length ? `${nm(e.teams[0])} x ${nm(e.teams[1])}` : "semana 26, depois do Major";
  return `<p class="small lg-promo"><a href="#/torneios/${esc(e.id)}">${esc(e.name)}</a>: ${what}</p>`;
}
// Liga das academias (segundo plano): uma tabela por liga, numa seção recolhida.
function acadLigas(st) {
  const C = CSAcademy.on(st) && st.fr.acl;
  if (!C) return "";
  const body = Object.keys(C.lg).map(k => `<h3>${esc(C.lg[k].name)}</h3><div class="scroll"><table class="table compact"><thead><tr><th class="n">#</th><th>Academia</th><th class="n">J</th><th class="n">V</th><th class="n">D</th><th class="n">Pts</th><th class="n">Saldo</th></tr></thead><tbody>${CSAcademy.table(st, k).map((x, i) => `<tr><td class="n">${i + 1}</td><td>${K.team(x.id)}</td><td class="n">${x.j}</td><td class="n">${x.w}</td><td class="n">${x.l}</td><td class="n">${x.pts}</td><td class="n">${x.md > 0 ? "+" : ""}${x.md}</td></tr>`).join("")}</tbody></table></div>`).join("");
  return `<details class="cen-sec lg-acad"><summary><b>Academias</b></summary>${body}</details>`;
}
function renderLigas(el) {
  showSection("v-page"); const st = SS.st;
  if (!st || !st.fr) {
    el.innerHTML = `<h1>Ligas</h1>${K.empty("Esta tela acompanha uma temporada no cenário franquia: escolha \"Franquia\" no início.", '<a class="btn primary" href="#/inicio">Ir para o início</a>')}`;
    return;
  }
  const L = LG(), db = SD(), alive = id => db.teams[id] && db.teams[id].active !== false && !db.teams[id].disbanded;
  const ligas = L.lgs(st).map(lg => {
    const e = ligaEv(st, lg), ids = st.fr.lg[lg].slots.filter(alive);
    const rd = e && e.liga ? Math.max(0, ...Object.values(e.liga.table).map(r => r.j)) : 0;
    return `<section class="cen-sec lg-liga" data-lg="${esc(lg)}"><h2 title="${esc(L.LEAGUES[lg].full)}">${e ? `<a href="#/torneios/${esc(e.id)}">${esc(L.LEAGUES[lg].name)}</a>` : esc(L.LEAGUES[lg].name)} <span class="mute small">${esc(L.LEAGUES[lg].full)}</span></h2>
      <p class="mute small">${ids.length} vagas · ${rd ? `${rd} ${rd > 1 ? "rodadas jogadas" : "rodada jogada"}` : "nenhuma rodada jogada"}</p>${capLine(st, lg)}${ligaTableHtml(rows(st, e, ids), { legend: true, lc: CSFormats.lcText(e || { tier: "liga", kind: "liga", lg }, st), pr: CSFormats.prText(e || { tier: "liga", kind: "liga", lg }, st) })}${promoLine(st, lg)}</section>`;
  }).join("");
  const slots = L.majorSlots(st);
  const coef = `<section class="cen-sec lg-coef"><h2>Coeficiente das ligas</h2><p class="mute small">Pontos por participante no Valve Premier Cup e no Valve Major dos últimos 4 semestres. A posição define as vagas de cada liga no Major.</p>
    <div class="scroll"><table class="table compact"><thead><tr><th class="n">#</th><th>Liga</th><th class="n">Coeficiente</th><th class="n">Vagas no Major</th></tr></thead>
    <tbody>${L.coefTable(st).map((x, i) => `<tr><td class="n">${i + 1}</td><td title="${esc(L.LEAGUES[x.lg].full)}">${esc(L.LEAGUES[x.lg].name)}</td><td class="n">${num(x.v)}</td><td class="n vg">${slots[x.lg] || 0}</td></tr>`).join("")}</tbody></table></div></section>`;
  // Fila do VPC: a ordem da tabela. Num pool de duas ligas, cada org entra na fila da própria liga. Pirâmide: as orgs em
  // espera de cada liga (st.fr.wait), sem tabela; uma delas é sorteada quando alguém sai do VPC.
  const asc = L.pools(st).map(k => {
    const p = L.POOLS[k], e = ascEv(st, k), ids = e ? e.teams : (st.fr.pools[k] || []).filter(alive), list = rows(st, e, ids);
    const q = p.feeds.length > 1 ? p.feeds.map(lg => { const l = list.filter(x => db.teams[x.id] && db.teams[x.id].lg === lg); return l.length ? `<p class="mute small">Fila da ${esc(L.LEAGUES[lg].name)}: ${l.map(x => esc(db.teams[x.id].name)).join(", ")}</p>` : ""; }).join("")
      : st.fr.wait ? p.feeds.map(lg => { const w = (st.fr.wait[lg] || []).filter(id => db.teams[id]); return `<p class="mute small lg-wait">Em espera: ${w.length ? w.map(id => esc(db.teams[id].name)).join(", ") : "ninguém (a próxima vaga vai para uma org nova da região)"}</p>`; }).join("") : "";
    return `<section class="cen-sec lg-asc" data-pool="${esc(k)}"><h2 title="${esc(p.full)}">${e ? `<a href="#/torneios/${esc(e.id)}">${esc(p.name)}</a>` : esc(p.name)}</h2>
      <p class="mute small">Alimenta ${p.feeds.map(lg => esc(L.LEAGUES[lg].name)).join(" e ")}. A tabela final define quem disputa as vagas da franquia.</p>${ascCap(st, k)}${q}
      ${list.length ? ligaTableHtml(list, { turno: false, pr: e ? CSFormats.prText(e, st) : "" }) : `<p class="mute">Sem equipes neste semestre.</p>`}</section>`;
  }).join("");
  el.innerHTML = `<div class="page-h"><h1>Ligas</h1><p class="mute">Temporada ${st.year} · ${st.sem}º semestre · ${L.lgs(st).length} ligas com vagas fixas e o VPC (Valve Professional Circuit) de cada ${st.fr.wait ? "liga, com a fila de orgs em espera" : "região"}.</p></div>
    ${ligas}${acadLigas(st)}${coef}<h2 style="margin-top:32px">VPC</h2>${asc}`;
}
defineView("/ligas", renderLigas, { title: "Ligas", section: "mundo" });
})();
