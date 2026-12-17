// Estado do cenário (cenário do zero): como cada região e o circuito cresceram, quão competitivo está, quem dominou e o
// que mudou (organizadoras, Valve, primeiros títulos). Os números saem de CSScene.metrics.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const CEN = { m: "pub" };
const REG = [["Europa", "eu"], ["Américas", "am"], ["Ásia", "as"]];
const METRICS = [["pub", "Público"], ["din", "Dinheiro"], ["teams", "Equipes"], ["prof", "Profissionalização"]];
const num = (v, d = 1) => (+v).toFixed(d).replace(".", ",");
const pct = v => `${Math.round(v * 100)}%`;
const semL = (y, s) => `${y}.${s}`;
const regDot = k => `<i class="cen-dot ${k}" aria-hidden="true"></i>`;

// Linha por região, nomeada no fim; o passar do mouse mostra os três valores do semestre.
// width: largura disponível; o desenho usa a escala 1:1 para o texto não encolher no celular.
function cenChart(m, key, width) {
  const pts = m.series, W = Math.max(300, Math.min(760, width || 720)), H = W < 500 ? 220 : 250, L = 36, R = W < 500 ? 100 : 118, T = 12, B = 26;
  if (pts.length < 2) return `<p class="mute">O gráfico aparece depois do segundo semestre.</p>`;
  const val = (p, g) => key === "teams" ? p.r[g].teams : p.r[g][key];
  // Escala com passo redondo (1, 2 ou 5 vezes uma potência de 10), até 5 linhas.
  const max = Math.max(1, ...pts.flatMap(p => REG.map(([g]) => val(p, g))));
  const p10 = Math.pow(10, Math.floor(Math.log10(max / 4))), stepY = [1, 2, 5, 10].map(f => f * p10).find(v => max / v <= 4.5) || 10 * p10;
  const top = Math.ceil(max / stepY) * stepY, ticks = Array.from({ length: Math.round(top / stepY) + 1 }, (_, i) => i * stepY);
  const x = i => L + i * (W - L - R) / (pts.length - 1), y = v => T + (H - T - B) * (1 - v / top);
  const grid = ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" class="cen-grid"/><text x="${L - 6}" y="${(y(v) + 4).toFixed(1)}" class="cen-ax" text-anchor="end">${num(v, stepY < 1 ? 1 : 0)}</text>`).join("");
  const step = Math.max(1, Math.ceil(pts.length / 2 / Math.max(2, Math.floor((W - L - R) / 60))));
  const xl = pts.map((p, i) => p.s === 1 && (Math.floor(i / 2) % step === 0) ? `<text x="${x(i).toFixed(1)}" y="${H - 6}" class="cen-ax" text-anchor="middle">${p.y}</text>` : "").join("");
  const lines = REG.map(([g, k]) => `<polyline class="cen-line ${k}" points="${pts.map((p, i) => `${x(i).toFixed(1)},${y(val(p, g)).toFixed(1)}`).join(" ")}"/>`).join("");
  // Rótulos do fim afastados para não se encostarem.
  const ends = REG.map(([g, k]) => ({ g, k, v: val(pts[pts.length - 1], g), yy: y(val(pts[pts.length - 1], g)) })).sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 17) ends[i].yy = ends[i - 1].yy + 17;
  const endL = ends.map(e => `<circle cx="${x(pts.length - 1).toFixed(1)}" cy="${y(e.v).toFixed(1)}" r="4" class="cen-pt ${e.k}"/><text x="${(W - R + 10).toFixed(1)}" y="${(e.yy + 4).toFixed(1)}" class="cen-end">${e.g} ${key === "teams" ? e.v : num(e.v)}</text>`).join("");
  const data = esc(JSON.stringify({ k: pts.map(p => semL(p.y, p.s)), v: REG.map(([g]) => pts.map(p => val(p, g))), x0: L, x1: W - R, W, teams: key === "teams" }));
  return `<div class="cen-chart" data-cen-chart="${data}">
    <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(METRICS.find(x => x[0] === key)[1])} por região, de ${pts[0].y} a ${pts[pts.length - 1].y}">
      ${grid}${xl}${lines}${endL}<line class="cen-cross" x1="0" x2="0" y1="${T}" y2="${H - B}" visibility="hidden"/>
      <rect class="cen-hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></svg>
    <div class="cen-tip" hidden></div></div>`;
}
function cenBindChart(el) {
  const box = el.querySelector("[data-cen-chart]"); if (!box) return;
  const d = JSON.parse(box.dataset.cenChart), svg = box.querySelector("svg"), cross = svg.querySelector(".cen-cross"), tip = box.querySelector(".cen-tip");
  const show = ev => {
    const r = svg.getBoundingClientRect(), sx = (ev.clientX - r.left) * d.W / r.width;
    const i = Math.max(0, Math.min(d.k.length - 1, Math.round((sx - d.x0) / (d.x1 - d.x0) * (d.k.length - 1))));
    const cx = d.x0 + i * (d.x1 - d.x0) / (d.k.length - 1);
    cross.setAttribute("x1", cx); cross.setAttribute("x2", cx); cross.setAttribute("visibility", "visible");
    tip.innerHTML = `<b>${esc(d.k[i])}</b>${REG.map(([g, k], j) => `<span>${regDot(k)}${g}<em>${d.teams ? d.v[j][i] : num(d.v[j][i])}</em></span>`).join("")}`;
    tip.hidden = false;
    const left = cx * r.width / d.W;
    tip.style.left = `${Math.min(Math.max(0, left + 12), r.width - tip.offsetWidth)}px`;
  };
  const hide = () => { cross.setAttribute("visibility", "hidden"); tip.hidden = true; };
  const hit = svg.querySelector(".cen-hit");
  hit.addEventListener("pointermove", show); hit.addEventListener("pointerdown", show); hit.addEventListener("pointerleave", hide);
}

// Largura útil da página (sem o recuo lateral).
const cenWidth = el => { const cs = getComputedStyle(el); return el.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0) - 4; };
// Meta do jogo: o que está forte agora (barra para a direita) ou fraco (para a esquerda) e as últimas mudanças.
function cenMeta(st) {
  const M = st.meta; if (!M || !S.R(st).world.meta) return "";
  const ME = CSMeta, row = (a, l) => { const v = M.x[a] || 0, w = Math.round(Math.abs(v) * 50); return `<li><span>${esc(l)}</span><i class="cen-bar" aria-hidden="true"><b class="${a === "ct" ? (v >= 0 ? "ctb" : "trb") : v >= 0 ? "up" : "down"}" style="width:${w}%;${v >= 0 ? "left:50%" : "right:50%"}"></b></i><em>${esc(ME.word(a, v))}</em></li>`; };
  const col = (t, l) => `<div><h3>${t}</h3><ul class="cen-axes">${l.join("")}</ul></div>`;
  const hist = [...M.hist].reverse().slice(0, 8).map(h => `<li><b>${semL(h.y, h.s)}</b><span>${esc(h.t || "")}</span></li>`).join("");
  return `<section class="cen-sec"><h2>Meta do jogo</h2><p class="mute small">${esc(ME.NAMES[ME.gameOf(st).ver])}. Muda com as atualizações do jogo e quando as equipes copiam ou aprendem a responder ao que dá certo.</p>
    <div class="cen-meta">${col("Jogo", ["ct", "awp", "smg", "pistol"].map(a => row(a, ME.LABEL[a])))}${col("Funções", ME.ROLES.map(a => row(a, a)))}${col("Estilos", ME.STYLES.map(a => row(a, a)))}</div>
    ${hist ? `<h3>Últimas mudanças</h3><ul class="cen-mh">${hist}</ul>` : `<p class="mute">Nenhuma mudança ainda.</p>`}</section>`;
}
function renderCenario(el) {
  showSection("v-page"); const st = SS.st;
  if (st && !st.scene && cenMeta(st)) { el.innerHTML = `<h1>Estado do cenário</h1>${cenMeta(st)}`; return; }
  if (!st || !st.scene) {
    el.innerHTML = `<h1>Estado do cenário</h1>${K.empty("Esta tela acompanha uma temporada começada do zero: escolha \"Do zero\" no início.", '<a class="btn primary" href="#/inicio">Ir para o início</a>')}`;
    return;
  }
  const m = CSScene.metrics(st, SD());
  const head = `${m.start} a ${m.y} · ${m.ver} · ${m.majors ? `${m.majors === 2 ? "dois Majors" : "um Major"} por ano, ${m.path}` : "ainda sem Major"}`;
  const kpis = [[m.teams, "equipes no circuito"], [m.orgs, "organizadoras"], [m.t1Played, "títulos de tier 1"], [m.champs, "campeões diferentes"],
    [m.t1Played ? pct(m.top5Share) : "–", "dos títulos de tier 1 com 5 equipes"], [m.majorsPlayed, "Majors jogados"]];
  const regRows = m.regions.map((r, i) => `<tr><td>${regDot(REG[i][1])}${r.g}</td><td class="n">${r.teams}</td><td class="n">${num(r.pub)}</td><td class="n">${num(r.din)}</td><td class="n">${num(r.base)}</td><td class="n">${num(r.prof)}</td><td class="n">${r.t1}</td><td class="n">${r.majors}</td></tr>`).join("");
  const yrs = [...m.years].reverse().map(y => `<tr><td>${y.y}</td><td class="n">${y.t1}</td><td class="n">${y.distinct}</td>
    <td>${y.top ? `${K.team(y.top)} <span class="mute">${y.topN}</span>` : "–"}</td><td class="n">${y.zebras}</td>
    <td class="n">${REG.map(([g]) => y.byReg[g]).join(" / ")}</td>
    <td>${y.majors.length ? y.majors.map(x => K.team(x.winner)).join(" ") : '<span class="mute">–</span>'}</td></tr>`).join("");
  const runs = m.runs.length ? `<ul class="cen-runs">${m.runs.map(r => `<li>${K.team(r.id)} <span>${r.sems} semestres seguidos com título, de ${semL(r.from.y, r.from.s)} a ${semL(r.to.y, r.to.s)}: ${r.t1} de tier 1${r.majors ? ` e ${r.majors} Major${r.majors > 1 ? "s" : ""}` : ""}</span></li>`).join("")}</ul>`
    : `<p class="mute">Ninguém ganhou título em três semestres seguidos ainda.</p>`;
  const byYear = {};
  for (const x of m.timeline) (byYear[x.y] = byYear[x.y] || []).push(x);
  const tl = Object.keys(byYear).sort((a, b) => b - a).map(y => `<li><b>${y}</b><ul>${byYear[y].map(x => `<li class="k-${esc(x.k)}">${esc(x.t)}</li>`).join("")}</ul></li>`).join("");
  const table = `<details class="cen-raw"><summary>Ver os números de cada semestre</summary><div class="scroll"><table class="table"><thead><tr><th>Semestre</th>${REG.map(([g]) => `<th class="n">${g}</th>`).join("")}</tr></thead><tbody>
    ${[...m.series].reverse().map(p => `<tr><td>${semL(p.y, p.s)}</td>${REG.map(([g]) => `<td class="n">${CEN.m === "teams" ? p.r[g].teams : num(p.r[g][CEN.m])}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;
  el.innerHTML = `<div class="page-h"><h1>Estado do cenário</h1><p class="mute">${esc(head)}</p>${m.fmt ? `<p class="mute small">Major: ${esc(m.fmt)}.</p>` : ""}</div>
    <div class="kpis">${kpis.map(([v, l]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`).join("")}</div>
    <section class="cen-sec"><h2>Regiões</h2><p class="mute small">Público, dinheiro, base de jogadores e profissionalização em unidades em que 1 é a Europa no começo.</p>
      <div class="scroll"><table class="table"><thead><tr><th>Região</th><th class="n">Equipes</th><th class="n">Público</th><th class="n">Dinheiro</th><th class="n">Base</th><th class="n">Profissionalização</th><th class="n">Tier 1</th><th class="n">Majors</th></tr></thead><tbody>${regRows}</tbody></table></div></section>
    <section class="cen-sec"><h2>Elencos</h2><p class="mute small">De um país: 4 ou 5 titulares do mesmo. De fora: com gente de outra região. No começo quase todos são assim; o mercado se abre com a profissionalização e com o sucesso dos mistos.</p>
      <div class="scroll"><table class="table"><thead><tr><th>Região</th><th class="n">De um país</th><th class="n">Da região</th><th class="n">De fora</th></tr></thead><tbody>${m.mix.map((x, i) => `<tr><td>${regDot(REG[i][1])}${x.g}</td>${["nac", "reg", "intl"].map(k => `<td class="n">${x.n ? pct(x[k] / x.n) : "–"}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>
    ${cenMeta(st)}
    <section class="cen-sec"><h2>Crescimento</h2>${K.seg(METRICS, CEN.m, "data-cen-m")}${cenChart(m, CEN.m, cenWidth(el))}${table}</section>
    <section class="cen-sec"><h2>Competitividade</h2><p class="mute small">Zebra: título de tier 1 de quem não estava no top 8 do ranking no fim do semestre anterior.</p>
      ${m.years.length ? `<div class="scroll"><table class="table"><thead><tr><th>Ano</th><th class="n">Tier 1</th><th class="n">Campeões</th><th>Quem mais ganhou</th><th class="n">Zebras</th><th class="n">EU / AM / AS</th><th>Major</th></tr></thead><tbody>${yrs}</tbody></table></div>` : `<p class="mute">A tabela começa quando o primeiro semestre terminar.</p>`}</section>
    <section class="cen-sec"><h2>Dinastias</h2>${runs}</section>
    <section class="cen-sec"><h2>Linha do tempo</h2>${tl ? `<ul class="cen-tl">${tl}</ul>` : `<p class="mute">Ainda nada para contar.</p>`}</section>`;
  cenBindChart(el);
}
function CEN_CLICK(ev) {
  const b = ev.target.closest("[data-cen-m]"); if (!b) return;
  CEN.m = b.dataset.cenM; rerender();
}
defineView("/cenario", renderCenario, { title: "Estado do cenário", section: "mundo", on: { click: CEN_CLICK } });
})();
