// Copa das Nações: resultado de cada ano (grupos, mata-mata, convocados e destaques).
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const NCV = { y: null };
function renderNacoes(el) {
  showSection("v-page");
  const st = SS.st;
  const head = `<div class="page-h"><h1>Copa das Nações</h1><p class="mute">Depois do fim do 2º semestre, os 16 países mais fortes convocam os 5 melhores jogadores da bandeira. Grupos de 4 em MD3 (os 2 primeiros passam), quartas e semis em MD3, final em MD5. Não conta para o VRS, para a força em jogo nem para as estatísticas dos clubes.</p></div>`;
  const years = st && st.nations ? Object.keys(st.nations).map(Number).sort((a, b) => b - a) : [];
  if (!years.length) { el.innerHTML = head + K.empty("A primeira Copa das Nações acontece quando você encerrar o 2º semestre do ano."); return; }
  const y = years.includes(NCV.y) ? NCV.y : years[0], cup = st.nations[y], W = SD();
  const nm = cc => `${ccChip(cc)} ${esc(CSNations.cname(cc))}`;
  const sc = c => `${c.w[0]}–${c.w[1]}`, maps = c => c.maps.map(m => `${esc((mapById(m.m) || { name: m.m }).name)} ${m.s[0]}–${m.s[1]}`).join(" · ");
  const ser = c => `<tr><td>${nm(c.a)}</td><td class="n"><b>${sc(c)}</b></td><td>${nm(c.b)}</td><td class="small mute">${maps(c)}</td></tr>`;
  const sgn = v => v > 0 ? "+" + v : String(v);
  const groups = cup.groups.map(g => `<div class="panel"><h3 style="margin-bottom:6px">Grupo ${g.name}</h3><table class="table"><thead><tr><th>País</th><th class="n">V–D</th><th class="n">Mapas</th><th class="n">Rounds</th></tr></thead><tbody>${g.rows.map((r, i) => `<tr${i < 2 ? ' class="z-up"' : ""}><td>${nm(r.cc)}</td><td class="n">${r.w}–${r.l}</td><td class="n">${sgn(r.md)}</td><td class="n small">${sgn(r.rd)}</td></tr>`).join("")}</tbody></table>
    <details><summary class="small mute" style="cursor:pointer">Jogos</summary><table class="table"><tbody>${g.series.map(ser).join("")}</tbody></table></details></div>`).join("");
  const ko = [["Quartas de final", cup.ko.qf], ["Semifinais", cup.ko.sf], ["Final", [cup.ko.f]]].map(([t, l]) => `<h3 style="margin:12px 0 6px">${t}</h3><table class="table"><tbody>${l.map(ser).join("")}</tbody></table>`).join("");
  const squads = cup.teams.map(t => `<div class="panel"><div class="row sp"><b>${nm(t.cc)}</b><span class="mute small">OVR médio ${String(t.str).replace(".", ",")}</span></div><div class="small" style="margin-top:4px">${t.ids.map(id => K.player(id)).join(" · ")}</div></div>`).join("");
  const top = (cup.top || []).map((x, i) => `<tr><td class="n">${i + 1}</td><td>${ccChip(x.cc)} ${K.player(x.pid)}</td><td class="n">${x.maps}</td><td class="n rt ${ratingCls(x.rating)}">${f2(x.rating)}</td></tr>`).join("");
  el.innerHTML = `${head}
    ${years.length > 1 ? `<div class="row" style="margin-bottom:12px"><label>Ano${seg("nc-y", y, years.map(v => [v, String(v)]))}</label></div>` : ""}
    <div class="panel" style="margin-bottom:12px"><div class="mute small">Campeã de ${y}</div><h2 style="margin:4px 0">${nm(cup.champ)}</h2><p style="margin:0">Venceu ${nm(cup.vice)} por ${Math.max(...cup.ko.f.w)}–${Math.min(...cup.ko.f.w)} na final.${cup.mvp ? ` MVP: ${ccChip(cup.mvp.cc)} ${K.player(cup.mvp.pid)} (rating ${f2(cup.mvp.rating)}).` : ""}</p></div>
    <section class="sec"><h2>Fase de grupos</h2><div class="grid2" style="gap:12px">${groups}</div></section>
    <section class="sec"><h2>Mata-mata</h2>${ko}</section>
    <section class="sec"><h2>Melhores da Copa</h2><table class="table"><thead><tr><th class="n">#</th><th>Jogador</th><th class="n">Mapas</th><th class="n">Rating</th></tr></thead><tbody>${top}</tbody></table></section>
    <section class="sec"><h2>Convocados</h2><div class="grid2" style="gap:10px">${squads}</div></section>`;
}
const NAC_CLICK1 = (ev => {
  const b = ev.target.closest && ev.target.closest("#nc-y button"); if (!b) return;
  NCV.y = +b.dataset.v; rerender();
});
defineView("/copa", renderNacoes, { title: "Copa das Nações", section: "mundo", on: { click: NAC_CLICK1 } });
})();
