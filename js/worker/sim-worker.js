// Simula semanas fora da thread da tela (lógica em js/core/simrun.js).
function init(data) {
  self.CS_DATA = data;
  importScripts(...["../core/lz.js", "../core/engine.js", "../core/rules.js", "../core/youth.js", "../core/meta.js", "../core/orgs.js", "../core/scene.js", "../core/chem.js", "../core/market.js", "../core/league.js", "../core/academy.js", "../core/coach.js", "../core/awards.js", "../core/press.js", "../core/stories.js", "../core/hltv.js", "../core/nations.js", "../core/vrs.js", "../core/season.js", "../core/simrun.js"].map(f => f + self.location.search));
  CSEngine.setMaps(data.maps); CSMarket.setCountries(data.countries);
}
onmessage = ev => {
  const m = ev.data;
  if (m.type === "init") return init(m.data);
  if (m.type !== "run") return;
  try {
    const st = JSON.parse(m.snap);
    const { ended } = CSSimRun.run(CSSeason, st, m, week => postMessage({ type: "progress", week }));
    postMessage({ type: "done", st: JSON.stringify(st), ended });
  } catch (e) { postMessage({ type: "error", message: String(e && e.stack || e) }); }
};
