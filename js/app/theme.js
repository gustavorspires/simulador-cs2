// Tema escuro/claro. Carregado no <head> para aplicar antes da primeira pintura.
const THEME_KEY = "cssim-theme";
function systemTheme() { return window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"; }
function getTheme() { const t = store.getRaw(THEME_KEY); return t === "dark" || t === "light" ? t : systemTheme(); }
// t: "dark" | "light" | null (null volta a seguir o sistema).
function setTheme(t) {
  if (t === "dark" || t === "light") store.setRaw(THEME_KEY, t); else store.remove(THEME_KEY);
  document.documentElement.setAttribute("data-theme", getTheme());
  window.dispatchEvent(new Event("themechange"));
}
document.documentElement.setAttribute("data-theme", getTheme());
