// Desenho do modelo de CSFormats: chaves com conectores, suíço por campanha, tabela e lista.
function matchBox(m, evId) {
  const row = (id, s, o) => { const st = !m.played ? "p" : s > o ? "w" : s < o ? "l" : "d"; return `<div class="t ${st}">${id ? K.team(id, { link: false }) : '<span class="tbd">A definir</span>'}<span class="s">${m.played ? s : "–"}</span></div>`; };
  return `<div class="m${m.played ? " done" : ""}" data-id="${esc(m.id)}"${m.next ? ` data-next="${esc(m.next)}"` : ""}${m.series != null ? ` data-ser="${m.series}" data-ev="${esc(evId)}" tabindex="0" role="button"` : ""}>${row(m.a, m.wa, m.wb)}${row(m.b, m.wb, m.wa)}</div>`;
}
// Tabela de liga a partir de CSFormats.ligaRows. Usada na tela das ligas, na página do torneio e na tela inicial.
// compact: só #, Equipe, J, Pts e Saldo; a completa tem também V, D, o saldo de rounds e a regra dos pontos. turno: coluna dos pontos na metade 1. legend: quem vai à copa, ao Valve Premier Cup e aos Finals.
// lc: texto do Last Chance (CSFormats.lcText), depois da legenda. pr: texto do playoff de acesso (CSFormats.prText).
// Liga em MD1 (rows[i].md1): vale a vitória, então a tabela mostra V e D no lugar de Pts e do saldo de mapas.
function ligaTableHtml(rows, opts = {}) {
  const c = opts.compact, turno = !c && opts.turno !== false, sgn = v => v > 0 ? `+${v}` : `${v}`, md1 = rows.some(r => r.md1);
  const th = (t, tip) => `<th class="n"${tip ? ` title="${tip}"` : ""}>${t}</th>`;
  const head = md1
    ? `<th class="n">#</th><th>Equipe</th>${th("J", "Jogos")}${th("V", "Vitórias")}${th("D", "Derrotas")}${th("Rounds", "Saldo de rounds")}${turno ? th("Turno", "Vitórias na 1ª metade") : ""}`
    : `<th class="n">#</th><th>Equipe</th>${th("J", "Jogos")}${c ? "" : th("V", "Vitórias") + th("D", "Derrotas")}${th("Pts", "Pontos")}${th("Saldo", "Saldo de mapas")}${c ? "" : th("Rounds", "Saldo de rounds")}${turno ? th("Turno", "Pontos na 1ª metade") : ""}`;
  const cells = r => md1 ? `<td class="n"><b>${r.w}</b></td><td class="n">${r.l}</td><td class="n rr">${sgn(r.rr || 0)}</td>`
    : `${c ? "" : `<td class="n">${r.w}</td><td class="n">${r.l}</td>`}<td class="n"><b>${r.pts}</b></td><td class="n">${sgn(r.rd)}</td>${c ? "" : `<td class="n rr">${sgn(r.rr || 0)}</td>`}`;
  const chips = (msi, lc, q, pr) => `${pr ? ' <span class="chip lg-pr" title="Joga o playoff de acesso">Playoff de acesso</span>' : ""}${msi ? ' <span class="chip major" title="Vaga no Valve Premier Cup pela copa do turno">Premier Cup</span>' : ""}${lc ? ' <span class="chip lg-lc" title="Joga o Last Chance por vaga no Major">Last Chance</span>' : ""}${q ? ' <span class="chip major" title="Vaga no Valve Major pelo Last Chance">Major</span>' : ""}`;
  const tr = ({ id, r, po, cup, msi, lc, q, pr }, i) => `<tr data-id="${esc(id)}"${po || q ? ' class="lg-po"' : ""}><td class="n">${i + 1}</td><td>${K.team(id)}${chips(msi, lc, q, pr)}</td><td class="n j">${r.j}</td>${cells(r)}${turno ? `<td class="n${cup ? " lg-cup" : ""}">${md1 ? r.t.w : r.t.pts}</td>` : ""}</tr>`;
  const leg = (opts.legend ? `<p class="mute small lg-leg">${c ? "Os 4 primeiros vão aos Finals." : "Os 4 primeiros vão aos Finals. Os 4 melhores da 1ª metade, em destaque, jogam a copa do turno. Os finalistas da copa vão ao Valve Premier Cup."}</p>` : "")
    + (opts.lc ? `<p class="mute small lg-lc-leg">${esc(opts.lc)}</p>` : "")
    + (opts.pr ? `<p class="mute small lg-pr-leg">${esc(opts.pr)}</p>` : "");
  const pts = md1 ? '<p class="mute small lg-pts">MD1: vale a vitória.</p>' : c ? "" : '<p class="mute small lg-pts">2-0 vale 3 pontos, 2-1 vale 2 e o perdedor leva 1.</p>';
  return `<div class="scroll"><table class="table compact lg-table"><thead><tr>${head}</tr></thead><tbody>${rows.map(tr).join("")}</tbody></table></div>${pts}${leg}`;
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
  } else if (s.kind === "liga") {
    body = ligaTableHtml(s.liga.rows, { legend: s.liga.zones, turno: s.liga.turno, lc: s.liga.lc, pr: s.liga.pr });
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
