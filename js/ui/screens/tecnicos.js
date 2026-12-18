// Técnicos: a lista (Mundo) e a página de cada um. Ver docs/TECNICOS.md.
(() => {
const CO = CSCoach;
const noSeason = (el, title) => { el.innerHTML = `<h1>${esc(title)}</h1>${K.empty("Comece uma temporada para ver os técnicos.", '<a class="btn primary" href="#/inicio">Ir para o início</a>')}`; };
const srcTxt = (c, link) => c.src === "ex" ? (link && SP(c.pid) ? `ex-jogador (${plink(c.pid)})` : "ex-jogador") : "nunca jogou no cenário";
const bar = v => `<span class="cbar"><i style="width:${v}%"></i></span>`;
function renderLista(el) {
  showSection("v-page"); const st = SS.st; if (!st) return noSeason(el, "Técnicos");
  const W = SD(), list = Object.values(W.coaches || {}).filter(c => c.team && W.teams[c.team]).sort((a, b) => CO.ovr(b) - CO.ovr(a));
  const free = Object.values(W.coaches || {}).filter(c => !c.team && !c.ret).sort((a, b) => CO.ovr(b) - CO.ovr(a));
  const row = c => `<tr><td>${ccChip(c.country)} <a href="#/tecnico/${encodeURIComponent(c.id)}"><b>${esc(c.nick)}</b></a></td><td>${c.team ? K.team(c.team) : '<span class="mute">livre</span>'}</td><td class="n">${CO.ageOf(st, c)}</td><td class="n ovr">${CO.ovr(c)}</td>${CO.ATTRS.map(k => `<td class="n">${c.attrs[k]}</td>`).join("")}<td class="small mute">${srcTxt(c)}</td></tr>`;
  const head = `<thead><tr><th>Técnico</th><th>Equipe</th><th class="n">Idade</th><th class="n">Geral</th>${CO.ATTRS.map(k => `<th class="n" title="${esc(CO.LABEL[k])}: ${esc(CO.HINT[k])}">${esc(CO.LABEL[k].split(" ")[0])}</th>`).join("")}<th>Origem</th></tr></thead>`;
  const note = st.scene && !list.length ? "Ninguém tem técnico ainda. As equipes começam a contratar quando o cenário se profissionaliza." : "Preparação e Leitura de jogo mudam a força nos mapas; Gestão ajuda no entrosamento e contra a acomodação; Formação acelera os jovens.";
  el.innerHTML = `<div class="page-h"><h1>Técnicos</h1><p class="mute">${list.length} com equipe e ${free.length} livres. ${note}</p></div>
    <section class="sec"><div class="scroll"><table class="table">${head}<tbody>${list.map(row).join("") || '<tr><td colspan="10" class="mute">Nenhum técnico contratado.</td></tr>'}</tbody></table></div></section>
    ${free.length ? `<section class="sec"><h2>Livres</h2><div class="scroll"><table class="table">${head}<tbody>${free.map(row).join("")}</tbody></table></div></section>` : ""}`;
}
function renderTecnico(el, p) {
  showSection("v-page"); const st = SS.st; if (!st) return noSeason(el, "Técnico");
  const c = (SD().coaches || {})[p.id];
  if (!c) { el.innerHTML = `<h1>Técnico não encontrado</h1>${K.empty("Esse técnico não existe nesta temporada.", '<a class="btn" href="#/tecnicos">Ver técnicos</a>')}`; return; }
  const t = c.team && SD().teams[c.team], tit = CO.titlesOf(st, c);
  const status = c.ret ? `parou em ${c.ret.y}` : t ? `técnico da ${K.team(t.id)}${c.ct ? ` · contrato até o ${c.ct.end % 2 + 1}º semestre de ${Math.floor(c.ct.end / 2)}` : ""}` : "sem equipe";
  const KL = { contrata: "Contratado", sai: "Saiu", demitido: "Demitido", fim: "Fim de contrato", saiu: "Saiu para outra equipe" };
  const pp = v => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1).replace(".", ",")}`;
  const f = CO.fx(c.attrs), n = CO.fx(CO.NONE);
  const eff = [["Força nos mapas", `${pp(f.mod * 17)} pontos percentuais por mapa contra um técnico médio (${pp((f.mod - n.mod) * 17)} contra equipe sem técnico)`],
    ["Meta desfavorável", `${Math.round(f.meta * 100)}% menos prejuízo quando o meta não favorece o estilo da equipe`],
    ["Acomodação e entrosamento", `${Math.round(f.sat * 100)}% menos queda de quem ganhou demais; entrosamento ${Math.round(f.chem * 100)}% mais rápido`],
    ["Jovens", `ambiente de evolução ${pp(f.dev * 100)} pontos (em 100) para quem tem até 23 anos`]];
  const hist = c.hist.slice().reverse().map(h => `<tr><td class="small mute">${h.y} · ${h.s}º sem.</td><td>${KL[h.k] || h.k}${h.why ? ` <span class="mute small">(${esc(h.why)})</span>` : ""}</td><td>${h.team && SD().teams[h.team] ? K.team(h.team) : esc(h.name || "")}</td></tr>`).join("");
  el.innerHTML = `<div class="page-h"><a class="crumb" href="#/tecnicos">Técnicos</a><h1>${ccChip(c.country)} ${esc(c.nick)}</h1>
    <p class="mute">${CO.ageOf(st, c)} anos · ${srcTxt(c, true)} · ${status}</p></div>
    <div class="kpis"><div class="kpi"><div class="v">${CO.ovr(c)}</div><div class="l">nota geral</div></div><div class="kpi"><div class="v">${tit.length}</div><div class="l">títulos de tier 1 e Major</div></div></div>
    <section class="sec"><h2>Notas</h2><table class="table">${CO.ATTRS.map(k => `<tr><td><b>${esc(CO.LABEL[k])}</b><div class="small mute">${esc(CO.HINT[k])}</div></td><td class="n">${c.attrs[k]}</td><td style="width:45%">${bar(c.attrs[k])}</td></tr>`).join("")}</table>
    </section>
    <section class="sec"><h2>Efeito na equipe</h2><table class="table">${eff.map(([k, v]) => `<tr><td><b>${k}</b></td><td>${v}</td></tr>`).join("")}</table></section>
    ${tit.length ? `<section class="sec"><h2>Títulos</h2><ul>${tit.map(x => `<li>${esc(x.name)} <span class="mute small">${x.y} · ${x.s}º sem. · ${esc(SD().teams[x.team] ? SD().teams[x.team].name : "")}</span></li>`).join("")}</ul></section>` : ""}
    <section class="sec"><h2>Carreira</h2><table class="table"><tbody>${hist || '<tr><td class="mute">Ainda não treinou nenhuma equipe.</td></tr>'}</tbody></table></section>`;
}
defineView("/tecnicos", renderLista, { title: "Técnicos", section: "mundo" });
defineView("/tecnico/:id", renderTecnico, { title: "Técnico", section: "mundo" });
})();
