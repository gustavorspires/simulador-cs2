// Carrega o banco (data/*.json) e depois os scripts do simulador, nesta ordem.
(() => {
  const DATA = { "meta": null, "maps": "maps", "teams": "teams", "bio": "bio", "prospects": "prospects", "free-agents": "freeAgents", "countries": "countries", "ovr-fix": "ovrFix", "potential": "potential" };
  const SCRIPTS = ["js/core/lz.js", "js/core/engine.js", "js/core/rules.js", "js/core/youth.js", "js/core/meta.js", "js/core/orgs.js", "js/core/scene.js", "js/core/chem.js", "js/core/market.js", "js/core/league.js", "js/core/academy.js", "js/core/coach.js", "js/core/awards.js", "js/core/press.js", "js/core/stories.js", "js/core/hltv.js", "js/core/nations.js", "js/core/vrs.js", "js/core/season.js", "js/core/ovrcalc.js", "js/app/router.js", "js/app/persist.js", "js/app/sim.js", "js/ui/base.js", "js/ui/temporada.js", "js/ui/kit.js", "js/ui/formats.js", "js/ui/bracket.js", "js/ui/shell.js", "js/ui/screens/inicio.js", "js/ui/screens/torneios.js", "js/ui/screens/calendario.js", "js/ui/screens/gestao.js", "js/ui/screens/mercado.js", "js/ui/screens/mundo.js", "js/ui/screens/recordes.js", "js/ui/screens/jogador.js", "js/ui/screens/tecnicos.js", "js/ui/screens/nacoes.js", "js/ui/screens/regras.js", "js/ui/screens/cenario.js", "js/ui/screens/ligas.js", "js/ui/main.js"];
  const VERSION = "202612302100"; window.CS_VERSION = VERSION;   // muda a cada geração para o navegador não usar cache velho
  const fail = msg => { document.querySelector("main").innerHTML = `<div class="panel" style="margin-top:20px"><h2>Não foi possível abrir o simulador</h2><p class="mute">${msg}</p></div>`; };
  Promise.all(Object.keys(DATA).map(f => fetch(`data/${f}.json?v=${VERSION}`).then(r => { if (!r.ok) throw new Error(`data/${f}.json: HTTP ${r.status}`); return r.json(); })))
    .then(parts => {
      const CS = {};
      Object.keys(DATA).forEach((f, i) => { if (DATA[f]) CS[DATA[f]] = parts[i]; else Object.assign(CS, parts[i]); });
      window.CS_DATA = CS;
      const next = i => {
        if (i >= SCRIPTS.length) return;
        const s = document.createElement("script");
        s.src = `${SCRIPTS[i]}?v=${VERSION}`;
        s.onload = () => next(i + 1);
        s.onerror = () => fail(`Falhou ao carregar ${SCRIPTS[i]}.`);
        document.body.appendChild(s);
      };
      next(0);
    })
    .catch(e => fail(location.protocol === "file:" ? "Aberto direto do disco o navegador bloqueia a leitura dos JSON. Rode um servidor local na pasta (veja o README) ou use o site no Netlify." : `Erro ao ler o banco: ${e.message}`));
})();
