// Roteador por hash: "#/caminho/:param?chave=valor". Cada tela registra um render(el, params).
const ROUTER = { views: [], cur: null, scroll: {} };
// path aceita parâmetros, ex.: "/torneios/:id". opts: { title, section, on } (section marca o item ativo da barra;
// on: { click, change, input, keydown }, cada um uma função ou lista de funções (ev, params) que só recebe eventos
// enquanto esta tela está aberta).
function defineView(path, render, opts = {}) {
  const keys = []; const re = new RegExp("^" + path.replace(/:([a-z]+)/gi, (m, k) => { keys.push(k); return "([^/]+)"; }) + "$");
  ROUTER.views.push({ path, re, keys, render, opts });
}
const LEGACY_HASH = { temporada: "/inicio", partida: "/partida", equipes: "/equipes", jogadores: "/jogadores", criar: "/criar", historico: "/partidas", previsao: "/previsao", dados: "/dados" };
function parseHash() {
  const h = location.hash.replace(/^#/, "");
  if (!h.startsWith("/")) return null;
  const [path, qs] = h.split("?");
  const query = {}; new URLSearchParams(qs || "").forEach((v, k) => { query[k] = v; });
  return { path: path || "/inicio", query };
}
function matchRoute(path) {
  for (const v of ROUTER.views) { const m = v.re.exec(path); if (m) { const params = {}; v.keys.forEach((k, i) => params[k] = decodeURIComponent(m[i + 1])); return { v, params }; } }
  return null;
}
function currentRoute() { return ROUTER.cur ? { path: ROUTER.cur.path, params: ROUTER.cur.params, section: ROUTER.cur.v.opts.section || null } : { path: null, params: {}, section: null }; }
function route() {
  const h = location.hash.replace(/^#/, "");
  if (!h.startsWith("/")) { location.replace("#" + (LEGACY_HASH[h] || "/inicio")); return; }
  const r = parseHash(), m = matchRoute(r.path);
  if (!m) { location.replace("#/inicio"); return; }
  if (ROUTER.cur) ROUTER.scroll[ROUTER.cur.key] = window.scrollY;
  const key = location.hash;
  const same = ROUTER.cur && ROUTER.cur.key === key;
  ROUTER.cur = { key, path: r.path, params: { ...m.params, ...r.query }, v: m.v };
  rerender();
  if (!same) window.scrollTo(0, ROUTER.scroll[key] || 0);
}
// Desenha de novo a tela atual (e a barra).
function rerender() {
  if (!ROUTER.cur) return;
  const c = ROUTER.cur, el = document.getElementById("v-page");
  document.title = (c.v.opts.title ? c.v.opts.title + " · " : "") + "CS2 Sim";
  c.v.render(el, c.params);
  if (typeof renderShell === "function") renderShell();
}
function navigate(path) { const h = "#" + path; if (location.hash === h) route(); else location.hash = h; }
// Compatibilidade: telas antigas chamam go("partida").
const go = v => navigate(LEGACY_HASH[v] || "/" + v);
// Um ouvinte por tipo de evento para o app todo: entrega à tela aberta (opts.on). Nenhuma tela pendura o seu no document.
for (const type of ["click", "change", "input", "keydown"]) document.addEventListener(type, ev => {
  const c = ROUTER.cur, h = c && c.v.opts.on && c.v.opts.on[type];
  if (h) for (const f of [].concat(h)) f(ev, c.params);
});
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
window.addEventListener("hashchange", route);
