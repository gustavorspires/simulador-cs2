// Barra superior (navegação, tema, simular) e telas antigas registradas no roteador até serem refeitas.
const NAV = [["inicio", "Início", "/inicio"], ["torneios", "Torneios", "/torneios"], ["calendario", "Calendário", "/calendario"], ["gestao", "Gestão", "/gestao"], ["mercado", "Mercado", "/mercado"]];
const MENUS = [
  ["mundo", "Mundo", [["Equipes", "/equipes"], ["Jogadores", "/jogadores"], ["Técnicos", "/tecnicos"], ["Ranking", "/ranking"], ["Estatísticas", "/estatisticas"], ["Prêmios", "/premios"], ["Histórico", "/historico"], ["Estado do cenário", "/cenario"], ["Ligas", "/ligas"], ["Recordes e hall da fama", "/recordes"], ["Copa das Nações", "/copa"], ["Comparar jogadores", "/comparar"], ["Notícias", "/noticias"]]],
  ["ferramentas", "Ferramentas", [["Regras da temporada", "/regras"], ["Partida avulsa", "/partida"], ["Histórico de partidas", "/partidas"], ["Previsão", "/previsao"], ["Criar e editar", "/criar"], ["Dados e save", "/dados"]]]
];
const SHELL = { menuOpen: false, endSure: false };
function pendingOffers() { const st = SS.st; return st && st.gm && st.gm.inbox ? st.gm.inbox.filter(o => o.status === "pendente").length : 0; }
function simControls() {
  const st = SS.st; if (!st) return "";
  if (SS.busy) return `<span class="sim-prog" id="sb-prog">Simulando…</span><button type="button" class="btn sm" id="sb-stop">Parar</button>`;
  if (st.week > SEMW && !LIVE.gen) return SHELL.endSure
    ? `<span class="sim-prog" id="sb-ask">Encerrar fecha a janela de transferências e vira o semestre. Não dá para desfazer.</span><button type="button" class="btn sm" id="sb-save">Baixar save antes</button><button type="button" class="btn sm" id="sb-cancel">Cancelar</button><button type="button" class="btn primary" id="sb-end-ok">Encerrar semestre</button>`
    : `<button type="button" class="btn primary" id="sb-end">Encerrar semestre</button>`;
  const nx = nextEventName();
  return `<button type="button" class="btn" id="sb-game">Próximo jogo</button><button type="button" class="btn" id="sb-event" title="${nx ? `Joga o resto de ${esc(nx)} nesta semana` : "Joga todos os jogos do próximo torneio nesta semana"}">Torneio</button><button type="button" class="btn" id="sb-week">Semana</button><button type="button" class="btn primary" id="sb-sem">Semestre</button>`;
}
function renderShell() {
  const bar = document.getElementById("app-bar"); if (!bar) return;
  const sec = currentRoute().section, n = pendingOffers();
  bar.innerHTML = `<div class="barin">
    <a class="brand" href="#/inicio">CS2 Sim</a>
    <button type="button" class="btn sm" id="app-menu" aria-expanded="${SHELL.menuOpen}">Menu</button>
    <nav id="app-nav" class="${SHELL.menuOpen ? "open" : ""}">
      ${NAV.map(([k, l, h]) => `<a href="#${h}" data-nav="${k}" class="${sec === k ? "on" : ""}">${l}${k === "gestao" && n ? ` <span class="count">${n}</span>` : ""}</a>`).join("")}
      ${MENUS.map(([k, l, items]) => `<details class="dd"><summary data-nav="${k}" class="${sec === k ? "on" : ""}">${l}</summary><div class="menu">${items.filter(([, h]) => (h !== "/cenario" || (SS.st && (SS.st.scene || SS.st.meta))) && (h !== "/ligas" || (SS.st && SS.st.fr))).map(([il, h]) => `<a href="#${h}">${il}</a>`).join("")}</div></details>`).join("")}
    </nav>
    <button type="button" class="btn sm ghost" id="theme-btn">${getTheme() === "dark" ? "Tema claro" : "Tema escuro"}</button>
    <div id="app-sim" class="${SS.st ? "" : "empty"}">${simControls()}</div>
  </div>`;
}
document.addEventListener("click", ev => {
  const t = ev.target; if (!t.closest || !t.closest("#app-bar")) return;
  if (t.closest("#app-menu")) { SHELL.menuOpen = !SHELL.menuOpen; renderShell(); return; }
  if (t.closest("#theme-btn")) { setTheme(getTheme() === "dark" ? "light" : "dark"); renderShell(); return; }
  if (t.closest("#app-nav a")) { SHELL.menuOpen = false; document.querySelectorAll("#app-bar details[open]").forEach(d => d.removeAttribute("open")); }
  // Semana 0 (pré-temporada) não tem jogo: o mercado dela roda no worker, fora do clique; o jogo seguinte fica para o próximo clique.
  if ((t.closest("#sb-game") || t.closest("#sb-event")) && SS.st && SS.st.week === 0 && !LIVE.gen) { runWeeks(1); return; }
  if (t.closest("#sb-game")) { stepGame(); scheduleSave(); rerender(); }
  else if (t.closest("#sb-event")) { const b = t.closest("#sb-event"); b.disabled = true; b.textContent = "Simulando…"; setTimeout(() => { stepEvent(); scheduleSave(); rerender(); renderShell(); }, 30); }
  else if (t.closest("#sb-end")) { SHELL.endSure = true; renderShell(); }
  else if (t.closest("#sb-cancel")) { SHELL.endSure = false; renderShell(); }
  else if (t.closest("#sb-save")) exportSave().catch(e => toast("Não foi possível exportar: " + e.message));
  else if (t.closest("#sb-end-ok")) { SHELL.endSure = false; runWeeks(1); }
  else if (t.closest("#sb-week")) runWeeks(1);
  else if (t.closest("#sb-sem")) runWeeks("sem");
  else if (t.closest("#sb-stop")) stopSim();
});
document.addEventListener("click", ev => { if (!ev.target.closest || ev.target.closest("#app-bar details")) return; document.querySelectorAll("#app-bar details[open]").forEach(d => d.removeAttribute("open")); });
window.addEventListener("themechange", () => renderShell());
// Telas antigas: mostram a própria <section> e usam o render antigo.
function showSection(id) { document.querySelectorAll("#view > section").forEach(s => s.classList.toggle("on", s.id === id)); }
function legacy(id, render) { return () => { showSection(id); render(); }; }
function seasonView(opts) { return (el, params) => { showSection("v-temporada"); Object.assign(SS, { event: null, team: null, player: null }, typeof opts === "function" ? opts(params) : opts); renderTemporada(); }; }
const _renderTemporada = renderTemporada;
renderTemporada = function () { _renderTemporada(); renderShell(); };
defineView("/partida", legacy("v-partida", renderPartida), { title: "Partida avulsa", section: "ferramentas" });
defineView("/partidas", legacy("v-historico", renderHistorico), { title: "Histórico de partidas", section: "ferramentas" });
defineView("/previsao", legacy("v-previsao", renderPrevisao), { title: "Previsão", section: "ferramentas" });
defineView("/criar", legacy("v-criar", renderCriar), { title: "Criar e editar", section: "ferramentas" });
defineView("/dados", legacy("v-dados", renderDados), { title: "Dados e save", section: "ferramentas" });

// Links que valem em qualquer tela (os eventos de cada tela ficam no opts.on dela): lance da semana abre a série,
// nome de equipe ou jogador abre a página dele, "ver todos os jogos" expande a lista.
document.addEventListener("click", ev => { const b = ev.target.closest && ev.target.closest(".hl-week [data-mser]"); if (!b) return; ev.preventDefault(); const [e, i] = b.dataset.mser.split("|"); openSeries(e, +i, false); });
document.addEventListener("click", ev => {
  const a = ev.target.closest && ev.target.closest("[data-team]"); if (!a || !(a.matches("a.tl") || a.closest("#v-temporada") || a.closest("#v-page .legacy"))) return;   // a.tl: link de texto (notícias), vale em qualquer tela
  ev.preventDefault(); ev.stopPropagation(); navigate("/equipe/" + a.dataset.team);
}, true);
document.addEventListener("click", ev => {
  const a = ev.target.closest && ev.target.closest("[data-player]"); if (!a || !(a.matches("a.tl") || a.closest("#v-temporada") || a.closest("#v-page .legacy"))) return;   // a.tl: link de texto (notícias), vale em qualquer tela
  ev.preventDefault(); ev.stopPropagation(); navigate("/jogador/" + a.dataset.player);
}, true);
document.addEventListener("click", ev => {
  const b = ev.target.closest && ev.target.closest("[data-wmore]"); if (!b) return;
  const w = b.previousElementSibling; if (w) { w.classList.toggle("open"); b.textContent = w.classList.contains("open") ? "Mostrar menos" : `Ver todos os ${w.children.length} jogos`; }
});
