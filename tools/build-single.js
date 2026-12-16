// Junta tudo num único HTML (dist/simulador.html), que abre direto do disco e serve de backup offline.
// Uso: node tools/build-single.js
const fs = require("fs"), path = require("path");
const R = p => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const DATA = require("../js/data-node.js");
const boot = R("js/boot.js"), SCRIPTS = JSON.parse(boot.match(/const SCRIPTS = (\[.*?\]);/)[1]);
const LOGOS = {}; const LD = path.join(__dirname, "..", "assets", "logos");
for (const f of fs.readdirSync(LD)) LOGOS[f.replace(/\.webp$/, "")] = "data:image/webp;base64," + fs.readFileSync(path.join(LD, f)).toString("base64");
const strip = s => s.replace(/^if \(typeof module !== "undefined"\) module\.exports = .*$/gm, "");
let html = R("index.html")
  .replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g, (m, f) => `<style>\n${R(f)}</style>`)
  .replace(/<script src="(js\/app\/(?:store|theme)\.js)"><\/script>/g, (m, f) => `<script>\n${R(f)}</script>`)
  .replace('<script src="js/boot.js"></script>', () => `<script>\nwindow.CS_LOGOS = ${JSON.stringify(LOGOS)};\nwindow.CS_DATA = ${JSON.stringify(DATA).replace(/</g, "\\u003c")};\n// arquivo único: sem os workers (eles são arquivos separados); simula e salva na thread da tela\nwindow.__noWorker = true;\n</script>\n` +
    SCRIPTS.map(f => `<script>\n${strip(R(f))}\n</script>`).join("\n"));
fs.mkdirSync(path.join(__dirname, "..", "dist"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "..", "dist", "simulador.html"), html);
console.log("dist/simulador.html", Math.round(html.length / 1024), "KB");
