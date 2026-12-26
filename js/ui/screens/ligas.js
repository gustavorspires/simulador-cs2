// Ligas do cenário franquia: a tabela de cada liga, o teto e o piso salarial, o coeficiente com as vagas do Major e a
// fila de cada Ascend. Os dados saem de st.fr, de CSLeague e de CSSeason.ligaTable.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const LG = () => CSLeague;
const num = v => (+v).toFixed(1).replace(".", ",");
const sgn = v => v > 0 ? `+${v}` : `${v}`;
// Evento de liga (kind "liga") ou de Ascend do semestre.
const ligaEv = (st, lg) => st.events.find(e => e.tier === "liga" && e.kind === "liga" && e.lg === lg);
const ascEv = (st, k) => st.events.find(e => e.tier === "asc" && e.pool === k);
// Ordem da tabela e linha de cada time. Antes da 1ª rodada, as vagas na ordem do sorteio, tudo zerado.
function rows(st, e, ids) {
  const z = { j: 0, w: 0, l: 0, pts: 0, rd: 0, t: { pts: 0 } };
  if (!e || !e.liga) return ids.map(id => ({ id, r: z }));
  return S.ligaTable(e, "total").map(id => ({ id, r: e.liga.table[id] || z }));
}
function tableHtml(list, opts = {}) {
  return `<div class="scroll"><table class="table compact"><thead><tr><th class="n">#</th><th>Equipe</th><th class="n">J</th><th class="n">V</th><th class="n">D</th><th class="n">Pts</th><th class="n">Saldo</th>${opts.turno ? `<th class="n" title="Pontos no turno">Turno</th>` : ""}</tr></thead>
    <tbody>${list.map(({ id, r }, i) => `<tr><td class="n">${i + 1}</td><td>${K.team(id)}</td><td class="n j">${r.j}</td><td class="n">${r.w}</td><td class="n">${r.l}</td><td class="n"><b>${r.pts}</b></td><td class="n">${sgn(r.rd)}</td>${opts.turno ? `<td class="n">${r.t.pts}</td>` : ""}</tr>`).join("")}</tbody></table></div>`;
}
// Teto e piso só quando o teto salarial existe em CSLeague.
function capLine(st, lg) {
  if (typeof LG().capOf !== "function") return "";
  const cap = LG().capOf(st, lg), flo = typeof LG().floorOf === "function" ? LG().floorOf(st, lg) : cap / 2;
  return `<p class="mute small">Teto salarial ${fmt$(cap)} · piso ${fmt$(flo)}</p>`;
}
function renderLigas(el) {
  showSection("v-page"); const st = SS.st;
  if (!st || !st.fr) {
    el.innerHTML = `<h1>Ligas</h1>${K.empty("Esta tela acompanha uma temporada no cenário franquia: escolha \"Franquia\" no início.", '<a class="btn primary" href="#/inicio">Ir para o início</a>')}`;
    return;
  }
  const L = LG(), db = SD(), alive = id => db.teams[id] && db.teams[id].active !== false && !db.teams[id].disbanded;
  const ligas = Object.keys(L.LEAGUES).filter(lg => st.fr.lg[lg]).map(lg => {
    const e = ligaEv(st, lg), ids = st.fr.lg[lg].slots.filter(alive);
    const rd = e && e.liga ? Math.max(0, ...Object.values(e.liga.table).map(r => r.j)) : 0;
    return `<section class="cen-sec lg-liga" data-lg="${esc(lg)}"><h2>${e ? `<a href="#/torneios/${esc(e.id)}">${esc(L.LEAGUES[lg].name)}</a>` : esc(L.LEAGUES[lg].name)}</h2>
      <p class="mute small">${ids.length} vagas · ${rd ? `${rd} ${rd > 1 ? "rodadas jogadas" : "rodada jogada"}` : "nenhuma rodada jogada"}</p>${capLine(st, lg)}${tableHtml(rows(st, e, ids), { turno: true })}</section>`;
  }).join("");
  const slots = L.majorSlots(st);
  const coef = `<section class="cen-sec lg-coef"><h2>Coeficiente das ligas</h2><p class="mute small">Pontos por participante no MSI e no Major dos últimos 4 semestres. A posição define as vagas de cada liga no Major.</p>
    <div class="scroll"><table class="table compact"><thead><tr><th class="n">#</th><th>Liga</th><th class="n">Coeficiente</th><th class="n">Vagas no Major</th></tr></thead>
    <tbody>${L.coefTable(st).map((x, i) => `<tr><td class="n">${i + 1}</td><td>${esc(L.LEAGUES[x.lg].name)}</td><td class="n">${num(x.v)}</td><td class="n vg">${slots[x.lg] || 0}</td></tr>`).join("")}</tbody></table></div></section>`;
  // Fila do Ascend: a ordem da tabela. Num pool de duas ligas, cada org entra na fila da própria liga.
  const asc = Object.entries(L.POOLS).map(([k, p]) => {
    const e = ascEv(st, k), ids = e ? e.teams : (st.fr.pools[k] || []).filter(alive), list = rows(st, e, ids);
    const q = p.feeds.length > 1 ? p.feeds.map(lg => { const l = list.filter(x => db.teams[x.id] && db.teams[x.id].lg === lg); return l.length ? `<p class="mute small">Fila da ${esc(L.LEAGUES[lg].name)}: ${l.map(x => esc(db.teams[x.id].name)).join(", ")}</p>` : ""; }).join("") : "";
    return `<section class="cen-sec lg-asc" data-pool="${esc(k)}"><h2>${e ? `<a href="#/torneios/${esc(e.id)}">${esc(p.name)}</a>` : esc(p.name)}</h2>
      <p class="mute small">Alimenta ${p.feeds.map(lg => esc(L.LEAGUES[lg].name)).join(" e ")}. A tabela final é a fila para as vagas.</p>${q}
      ${list.length ? tableHtml(list) : `<p class="mute">Sem equipes neste semestre.</p>`}</section>`;
  }).join("");
  el.innerHTML = `<div class="page-h"><h1>Ligas</h1><p class="mute">Temporada ${st.year} · ${st.sem}º semestre · 8 ligas com vagas fixas e o Ascend de cada região.</p></div>
    ${ligas}${coef}<h2 style="margin-top:32px">Ascend</h2>${asc}`;
}
defineView("/ligas", renderLigas, { title: "Ligas", section: "mundo" });
})();
