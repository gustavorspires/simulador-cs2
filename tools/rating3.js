// Gera as tabelas do Rating 3.0 dentro de js/core/engine.js (entre @@RATING3-BEGIN e @@RATING3-END).
// Uso: node tools/rating3.js            (as duas etapas)
//  1. Chance de vitória da rodada (WP) e dos duelos por equipamento (DUEL), simulando mapas no próprio motor.
//  2. Com as tabelas no lugar, as médias por rodada que levam cada sub-rating a 1,00 (R3).
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process");
const ENGINE = path.join(__dirname, "../js/core/engine.js");
const MAPS = Number(process.env.R3_MAPS || 6000);

function writeBlock(o) {
  const src = fs.readFileSync(ENGINE, "utf8");
  const re = /(\/\/ @@RATING3-BEGIN\n)[\s\S]*?(\n\s*\/\/ @@RATING3-END)/;
  const body = `  const WP = ${o.WP ? JSON.stringify(o.WP) : "null"};\n  const DUEL = ${o.DUEL ? JSON.stringify(o.DUEL) : "null"};\n  const R3 = ${o.R3 ? JSON.stringify(o.R3) : "null"};`;
  if (!re.test(src)) throw new Error("marcadores não encontrados em engine.js");
  fs.writeFileSync(ENGINE, src.replace(re, `$1${body}$2`));
}
function readBlock() {
  const src = fs.readFileSync(ENGINE, "utf8"), m = /@@RATING3-BEGIN\n([\s\S]*?)\n\s*\/\/ @@RATING3-END/.exec(src);
  const get = k => { const x = new RegExp(`const ${k} = (.*);`).exec(m[1]); return x && x[1] !== "null" ? JSON.parse(x[1]) : null; };
  return { WP: get("WP"), DUEL: get("DUEL"), R3: get("R3") };
}

// Partidas entre equipes do banco inicial, em todos os mapas, com sementes fixas.
function play(onMap, opts = {}) {
  const { buildWorld, E, D } = require("./world.js");
  const db = buildWorld(), ids = Object.keys(db.teams), maps = D.maps.map(m => m.id);
  const rng = E.rngFrom(20261208);
  for (let i = 0; i < MAPS; i++) {
    const a = ids[Math.floor(rng() * ids.length)]; let b = a; while (b === a) b = ids[Math.floor(rng() * ids.length)];
    const ta = db.teams[a], tb = db.teams[b];
    const res = E.simulateMap({ ...ta, players: ta.players }, { ...tb, players: tb.players }, db.players, maps[i % maps.length],
      { seed: 1000 + i, lite: true, startSideA: i % 2 ? "T" : "CT", ...opts });
    if (onMap) onMap(res, E);
  }
}

function stage1() {
  const N = 6 * 6 * 2 * 5, win = new Float64Array(N), cnt = new Float64Array(N);
  const dw = new Float64Array(25), dn = new Float64Array(25);
  const rec = {
    round(states, tWon) { for (const k of states) { cnt[k]++; if (tWon) win[k]++; } },
    duel(a, b, aWon) { dn[a * 5 + b]++; dn[b * 5 + a]++; if (aWon) dw[a * 5 + b]++; else dw[b * 5 + a]++; }
  };
  play(null, { rec });
  // Célula com poucos dados puxa para a vizinha de economia (e, sem nada, para a média do estado sem economia).
  const WP = [];
  for (let tA = 0; tA < 6; tA++) for (let cA = 0; cA < 6; cA++) for (let pl = 0; pl < 2; pl++) {
    let sw = 0, sc = 0; for (let e = 0; e < 5; e++) { const k = ((tA * 6 + cA) * 2 + pl) * 5 + e; sw += win[k]; sc += cnt[k]; }
    const prior = sc ? sw / sc : (tA > cA ? 0.8 : tA < cA ? 0.2 : 0.5);
    for (let e = 0; e < 5; e++) {
      const k = ((tA * 6 + cA) * 2 + pl) * 5 + e, m = 30;   // suavização: 30 rodadas "fantasmas" com a média do estado
      WP.push(Math.round(((win[k] + m * prior) / (cnt[k] + m)) * 1000) / 1000);
    }
  }
  const DUEL = [];
  for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) DUEL.push(a === b ? 0.5 : Math.round(((dw[a * 5 + b] + 10) / (dn[a * 5 + b] + 20)) * 1000) / 1000);
  writeBlock({ WP, DUEL, R3: null });
  const total = cnt.reduce((x, y) => x + y, 0);
  console.log(`etapa 1: ${MAPS} mapas, ${total} estados de rodada, ${dn.reduce((x, y) => x + y, 0) / 2} duelos`);
}

function stage2() {
  const by = {};
  play((res, E) => {
    for (const [pid, s] of Object.entries(res.stats)) { const x = by[pid] = by[pid] || E.blankStats(); E.addStats(x, s.CT); E.addStats(x, s.T); }
  });
  const E = require("../js/core/engine.js");
  const P = Object.values(by).filter(s => s.rp >= 500);
  const sum = k => P.reduce((a, s) => a + s[k], 0), RP = sum("rp");
  const mk = P.reduce((a, s) => a + s.mk2 + s.mk3 * 2.2 + s.mk4 * 3.6 + s.mk5 * 5, 0);
  const R3 = { k: sum("ek") / RP, dmg: sum("edm") / RP, d: sum("ed") / RP, kast: sum("kast") / RP, mk: mk / RP, sw: 1, norm: 1, sp: 1 };
  // Escala do Swing: o desvio do sub-rating de Swing entre jogadores igual ao do sub-rating de kills.
  const sd = xs => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); };
  R3.sw = sd(P.map(s => s.sw / s.rp)) / sd(P.map(s => (s.ek / s.rp) / R3.k));
  for (const k in R3) R3[k] = Math.round(R3[k] * 1e5) / 1e5;
  writeBlock({ ...readBlock(), R3 });
  // Normalização: média ponderada por rodadas igual a 1,00 (precisa de um motor recarregado com o R3 novo).
  const r = spawnSync(process.execPath, [__filename, "norm"], { encoding: "utf8", env: { ...process.env, R3_MAPS: String(Math.min(MAPS, 3000)) } });
  process.stdout.write(r.stdout); process.stderr.write(r.stderr);
}

function norm() {
  const by = {};
  play((res, E) => { for (const [pid, s] of Object.entries(res.stats)) { const x = by[pid] = by[pid] || E.blankStats(); E.addStats(x, s.CT); E.addStats(x, s.T); } });
  const E = require("../js/core/engine.js");
  const P = Object.values(by).filter(s => s.rp >= 300);
  // Com norm = 1 e sp = 1 o rating sai cru; a média vira norm e a razão dos desvios (2.0 / 3.0) vira sp.
  let w = 0, a = 0, a2 = 0; const D = P.map(s => E.derive(s)); P.forEach((s, i) => { w += s.rp; a += s.rp * D[i].rating; a2 += s.rp * D[i].rating2; });
  const m = a / w, m2 = a2 / w;
  let v = 0, v2 = 0; P.forEach((s, i) => { v += s.rp * (D[i].rating - m) ** 2; v2 += s.rp * (D[i].rating2 - m2) ** 2; });
  const cur = readBlock(); cur.R3.norm = Math.round(m * 1e5) / 1e5; cur.R3.sp = Math.round(Math.sqrt(v2 / v) * 1e4) / 1e4;
  writeBlock(cur);
  console.log(`etapa 2: média crua 3.0 ${m.toFixed(3)}, média 2.0 ${m2.toFixed(3)}, R3 ${JSON.stringify(cur.R3)}`);
}

const step = process.argv[2];
if (step === "norm") norm();
else if (step === "2") stage2();
else {
  writeBlock({ WP: null, DUEL: null, R3: null });
  stage1();
  const r = spawnSync(process.execPath, [__filename, "2"], { encoding: "utf8", env: process.env });
  process.stdout.write(r.stdout); process.stderr.write(r.stderr);
}
