// Desenho do modelo de CSFormats: chaves com conectores, suíço por campanha, tabela e lista.
function matchBox(m, evId) {
  const row = (id, s, o) => { const st = !m.played ? "p" : s > o ? "w" : s < o ? "l" : "d"; return `<div class="t ${st}">${id ? K.team(id, { link: false }) : '<span class="tbd">A definir</span>'}<span class="s">${m.played ? s : "–"}</span></div>`; };
  return `<div class="m${m.played ? " done" : ""}" data-id="${esc(m.id)}"${m.next ? ` data-next="${esc(m.next)}"` : ""}${m.series != null ? ` data-ser="${m.series}" data-ev="${esc(evId)}" tabindex="0" role="button"` : ""}>${row(m.a, m.wa, m.wb)}${row(m.b, m.wb, m.wa)}</div>`;
}
function renderSection(s, evId) {
  let body = "";
  if (s.kind === "bracket") {
    body = s.lanes.map(l => `<div class="lane">${l.title ? `<div class="lane-h">${esc(l.title)}</div>` : ""}<div class="scroll"><div class="br" style="grid-template-columns:repeat(${l.cols.length},minmax(220px,1fr))">${l.cols.map(c => `<div class="col"><div class="colh">${esc(c.title)}</div><div class="colm">${c.matches.map(m => matchBox(m, evId)).join("")}</div></div>`).join("")}<svg class="links" aria-hidden="true"></svg></div></div></div>`).join("");
    if (s.standing) body += `<div class="standing"><span class="h">Classificados</span>${s.standing.map(x => `<span class="q"><span class="pos">${x.pos}</span>${K.team(x.team)}<span class="to">${esc(x.dest)}</span></span>`).join("")}</div>`;
  } else if (s.kind === "swiss") {
    const sw = s.swiss;
    body = `<div class="scroll"><div class="swiss" style="grid-template-columns:repeat(${sw.rounds.length},minmax(220px,1fr))">${sw.rounds.map(r => `<div class="col"><div class="colh">${esc(r.title)}</div>${r.pools.map(p => `<div class="pool"><div class="rec">${esc(p.record)}</div>${p.matches.map(m => matchBox(m, evId)).join("")}</div>`).join("")}</div>`).join("")}</div></div>`;
    if (sw.advanced.length || sw.eliminated.length) body += `<div class="standing"><span class="h">Classificados</span>${sw.advanced.map(t => `<span class="q">${K.team(t)}<span class="to">${sw.rec[t].join("–")}</span></span>`).join("") || '<span class="mute">ninguém ainda</span>'}</div>
      <div class="standing out"><span class="h">Eliminados</span>${sw.eliminated.map(t => `<span class="q">${K.team(t)}<span class="to">${sw.rec[t].join("–")}</span></span>`).join("") || '<span class="mute">ninguém ainda</span>'}</div>`;
  } else if (s.kind === "table") {
    body = `<div class="scroll"><table class="table"><thead><tr><th>#</th><th>Equipe</th><th class="n">V</th><th class="n">D</th><th class="n">Pontos</th></tr></thead><tbody>${s.table.rows.map((r, i) => `<tr><td class="n">${i + 1}</td><td>${K.team(r.team)}</td><td class="n">${r.w ?? ""}</td><td class="n">${r.l ?? ""}</td><td class="n">${r.pts ?? ""}</td></tr>`).join("")}</tbody></table></div>`;
  } else {
    body = `<div class="mlist">${s.list.map(m => matchBox(m, evId)).join("")}</div>`;
  }
  return `<section class="fmt fmt-${s.kind}"><h3>${esc(s.title)}</h3>${body}</section>`;
}
function renderLayout(layout, evId) { return layout.sections.map(s => renderSection(s, evId)).join(""); }
// Desenha os conectores das chaves e redesenha quando o tamanho muda.
const BR_RO = typeof ResizeObserver !== "undefined" ? new ResizeObserver(es => es.forEach(x => drawLinks(x.target))) : null;
function drawLinks(br) {
  const svg = br.querySelector("svg.links"); if (!svg) return;
  const R = br.getBoundingClientRect(); let d = "";
  br.querySelectorAll(".m[data-next]").forEach(m => {
    const nx = br.querySelector(`.m[data-id="${CSS.escape(m.dataset.next)}"]`); if (!nx) return;
    const a = m.getBoundingClientRect(), b = nx.getBoundingClientRect();
    const x1 = a.right - R.left, y1 = a.top + a.height / 2 - R.top, x2 = b.left - R.left, y2 = b.top + b.height / 2 - R.top, xm = (x1 + x2) / 2;
    d += `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}H${xm.toFixed(1)}V${y2.toFixed(1)}H${x2.toFixed(1)}"/>`;
  });
  svg.innerHTML = d;
}
function wireBracket(root) { root.querySelectorAll(".br").forEach(br => { drawLinks(br); if (BR_RO) BR_RO.observe(br); }); }
