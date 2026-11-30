// Barra superior (navegação, tema, simular) e telas antigas registradas no roteador até serem refeitas.
const NAV = [["inicio", "Início", "/inicio"], ["torneios", "Torneios", "/torneios"], ["calendario", "Calendário", "/calendario"], ["gestao", "Gestão", "/gestao"], ["mercado", "Mercado", "/mercado"]];
const MENUS = [
  ["mundo", "Mundo", [["Equipes", "/equipes"], ["Jogadores", "/jogadores"], ["Ranking", "/ranking"], ["Estatísticas", "/estatisticas"], ["Prêmios", "/premios"], ["Histórico", "/historico"], ["Notícias", "/noticias"]]],
  ["ferramentas", "Ferramentas", [["Partida avulsa", "/partida"], ["Histórico de partidas", "/partidas"], ["Previsão", "/previsao"], ["Criar e editar", "/criar"], ["Dados e save", "/dados"]]]
];
const SHELL = { menuOpen: false };
function pendingOffers() { const st = SS.st; return st && st.gm && st.gm.inbox ? st.gm.inbox.filter(o => o.status === "pendente").length : 0; }
function simControls() {
  const st = SS.st; if (!st) return "";
  if (SS.busy) return `<span class="sim-prog" id="sb-prog">Simulando…</span><button type="button" class="btn sm" id="sb-stop">Parar</button>`;
  if (st.week > 26 && !LIVE.gen) return `<button type="button" class="btn primary" id="sb-end">Encerrar semestre</button>`;
  return `<button type="button" class="btn" id="sb-game">Próximo jogo</button><button type="button" class="btn" id="sb-week">Semana</button><button type="button" class="btn primary" id="sb-sem">Semestre</button>`;
}
function renderShell() {
  const bar = document.getElementById("app-bar"); if (!bar) return;
  const sec = currentRoute().section, n = pendingOffers();
  bar.innerHTML = `<div class="barin">
    <a class="brand" href="#/inicio">CS2 Sim</a>
    <button type="button" class="btn sm" id="app-menu" aria-expanded="${SHELL.menuOpen}">Menu</button>
    <nav id="app-nav" class="${SHELL.menuOpen ? "open" : ""}">
      ${NAV.map(([k, l, h]) => `<a href="#${h}" data-nav="${k}" class="${sec === k ? "on" : ""}">${l}${k === "gestao" && n ? ` <span class="count">${n}</span>` : ""}</a>`).join("")}
      ${MENUS.map(([k, l, items]) => `<details class="dd"><summary data-nav="${k}" class="${sec === k ? "on" : ""}">${l}</summary><div class="menu">${items.map(([il, h]) => `<a href="#${h}">${il}</a>`).join("")}</div></details>`).join("")}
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
  if (t.closest("#sb-game")) { stepGame(); scheduleSave(); rerender(); }
  else if (t.closest("#sb-week") || t.closest("#sb-end")) runWeeks(1);
  else if (t.closest("#sb-sem")) runWeeks("sem");
  else if (t.closest("#sb-stop")) stopSim();
});
document.addEventListener("click", ev => { if (!ev.target.closest || ev.target.closest("#app-bar details")) return; document.querySelectorAll("#app-bar details[open]").forEach(d => d.removeAttribute("open")); });
window.addEventListener("themechange", () => renderShell());
// Telas antigas: mostram a própria <section> e usam o render antigo.
function showSection(id) { document.querySelectorAll("#view > section").forEach(s => s.classList.toggle("on", s.id === id)); }
function legacy(id, render) { return () => { showSection(id); render(); }; }
function seasonView(opts) { return params => { showSection("v-temporada"); Object.assign(SS, { event: null, team: null, player: null }, typeof opts === "function" ? opts(params) : opts); renderTemporada(); }; }
const _renderTemporada = renderTemporada;
renderTemporada = function () { _renderTemporada(); renderShell(); };
defineView("/torneios", seasonView({ tab: "calendario" }), { title: "Torneios", section: "torneios" });
defineView("/torneios/:id", seasonView(p => ({ event: p.id })), { title: "Torneio", section: "torneios" });
defineView("/calendario", seasonView({ tab: "calendario" }), { title: "Calendário", section: "calendario" });
defineView("/gestao", seasonView({ tab: "gestao" }), { title: "Gestão", section: "gestao" });
defineView("/gestao/:id", seasonView(p => ({ tab: "gestao", gmTeam: p.id })), { title: "Gestão", section: "gestao" });
defineView("/mercado", seasonView({ tab: "mercado" }), { title: "Mercado", section: "mercado" });
defineView("/ranking", seasonView({ tab: "ranking" }), { title: "Ranking", section: "mundo" });
defineView("/estatisticas", seasonView({ tab: "stats" }), { title: "Estatísticas", section: "mundo" });
defineView("/premios", seasonView({ tab: "premios" }), { title: "Prêmios", section: "mundo" });
defineView("/historico", seasonView({ tab: "hist" }), { title: "Histórico", section: "mundo" });
defineView("/noticias", seasonView({ tab: "news" }), { title: "Notícias", section: "mundo" });
defineView("/equipes", legacy("v-equipes", renderEquipes), { title: "Equipes", section: "mundo" });
defineView("/equipe/:id", p => { if (SS.st) seasonView({ team: p.id })(p); else { showSection("v-equipes"); renderEquipes(); } }, { title: "Equipe", section: "mundo" });
defineView("/jogadores", legacy("v-jogadores", renderJogadores), { title: "Jogadores", section: "mundo" });
defineView("/jogador/:id", p => { if (SS.st) seasonView({ player: p.id })(p); else { showSection("v-jogadores"); J.open = p.id; renderJogadores(); } }, { title: "Jogador", section: "mundo" });
defineView("/partida", legacy("v-partida", renderPartida), { title: "Partida avulsa", section: "ferramentas" });
defineView("/partidas", legacy("v-historico", renderHistorico), { title: "Histórico de partidas", section: "ferramentas" });
defineView("/previsao", legacy("v-previsao", renderPrevisao), { title: "Previsão", section: "ferramentas" });
defineView("/criar", legacy("v-criar", renderCriar), { title: "Criar e editar", section: "ferramentas" });
defineView("/dados", legacy("v-dados", renderDados), { title: "Dados e save", section: "ferramentas" });
