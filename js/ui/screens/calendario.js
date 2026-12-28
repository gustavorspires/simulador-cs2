// Calendário: grade das 26 semanas com uma linha por tipo de torneio; cada torneio é uma barra nas semanas que ocupa.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const CAL_ROWS = [["t1", "Tier 1"], ["t2", "Tier 2"], ["t3", "Tier 3"], ["t4", "Tier 4"], ["rmr", "RMR"], ["major", "Major"]];
// Franquia: ligas, os eventos de cada liga em LAN (copa, Finals e Last Chance), Premier Cup e Major.
const CAL_FR = [["liga", "Ligas", e => e.kind === "liga"], ["liga", "Copas, Finals e Last Chance", e => e.kind !== "liga"], ["msi", "Premier Cup"], ["major", "Major"]];
// Distribui barras em sublinhas para não se sobreporem.
function calLanes(evs) {
  const lanes = [];
  for (const x of evs.sort((a, b) => a.w0 - b.w0)) { let i = lanes.findIndex(l => l[l.length - 1].w1 < x.w0); if (i < 0) { lanes.push([]); i = lanes.length - 1; } lanes[i].push(x); x.lane = i; }
  return lanes.length;
}
const RMR_AB = { "Europa": "EU", "Américas": "AM", "Ásia": "AS" };
const calName = e => CSRules.isRmr(e) ? (RMR_AB[e.rmr] || e.rmr || "RMR") : (e.short || e.name);
function renderCalendario(el) {
  showSection("v-page"); const st = SS.st;
  if (!st) { el.innerHTML = `<h1>Calendário</h1>${K.empty("Comece uma temporada para ver o calendário.", '<a class="btn primary" href="#/inicio">Ir para o início</a>')}`; return; }
  const now = st.week > SEMW ? null : st.week;
  const head = `<div class="cal-row cal-head"><div class="cal-lab"></div><div class="cal-track">${Array.from({ length: SEMW }, (_, i) => `<span class="cal-wk${now === i + 1 ? " on" : ""}" style="grid-column:${i + 1}">${i + 1}</span>`).join("")}</div></div>`;
  const rows = (st.fr ? CAL_FR : CAL_ROWS).map(([tier, label, only]) => {
    const evs = st.events.filter(e => e.tier === tier && !CSRules.T(e).quiet && (!only || only(e))).map(e => {
      // Torneios de bloco ocupam as 3 semanas do bloco (a 1ª é a dos classificatórios).
      if (e.block) return { e, w0: 3 * (e.block - 1) + 1, w1: 3 * e.block };
      const ws = (e.phases || []).map(p => p.week).filter(Boolean); return { e, w0: Math.min(...ws), w1: Math.max(...ws) };
    }).filter(x => isFinite(x.w0));
    const n = Math.max(1, calLanes(evs));
    return `<div class="cal-row"><div class="cal-lab">${label}</div><div class="cal-track" style="grid-template-rows:repeat(${n},50px)">
      ${now ? `<span class="cal-now" data-week="${now}" style="grid-column:${now};grid-row:1/${n + 1}"></span>` : ""}
      ${evs.map(({ e, w0, w1, lane }) => `<a class="cal-bar ${e.status}${w1 === w0 ? " narrow" : ""}" data-ev="${esc(e.id)}" href="#/torneios/${esc(e.id)}" title="${esc(e.name)}" style="grid-column:${w0}/${w1 + 1};grid-row:${lane + 1}"><span class="nm">${esc(calName(e))}</span><span class="sub">${e.winner ? K.team(e.winner, { link: false }) : esc(evStatus(e))}</span></a>`).join("")}</div></div>`;
  }).join("");
  el.innerHTML = `<div class="page-h"><h1>Calendário</h1><p class="mute">Temporada ${st.year} · ${st.sem}º semestre · ${now ? `semana ${now} de 26` : "semestre encerrado"}</p></div>
    <div class="scroll"><div class="cal">${head}${rows}</div></div>
    <p class="mute small cal-note">Cada barra vai da semana de início à de fim do torneio, já contando os classificatórios. Clique para abrir.</p>`;
}
defineView("/calendario", renderCalendario, { title: "Calendário", section: "calendario" });
})();
