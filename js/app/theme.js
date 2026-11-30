// Tema escuro/claro. Carregado no <head> para aplicar antes da primeira pintura.
const THEME_KEY = "cssim-theme";
function systemTheme() { return window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"; }
function getTheme() { try { const t = localStorage.getItem(THEME_KEY); if (t === "dark" || t === "light") return t; } catch (e) { } return systemTheme(); }
// t: "dark" | "light" | null (null volta a seguir o sistema).
function setTheme(t) {
  try { if (t === "dark" || t === "light") localStorage.setItem(THEME_KEY, t); else localStorage.removeItem(THEME_KEY); } catch (e) { }
  document.documentElement.setAttribute("data-theme", getTheme());
  window.dispatchEvent(new Event("themechange"));
}
document.documentElement.setAttribute("data-theme", getTheme());
