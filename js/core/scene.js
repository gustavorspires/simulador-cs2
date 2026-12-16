// Cenário do zero: catálogo de organizações por geração, mundo inicial fictício e equilibrado e o estado do cenário
// por região. Ver docs/CENARIO.md. Puro: funciona no navegador (CSScene) e no Node (module.exports).
const CSScene = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const Y = (typeof CSYouth !== "undefined") ? CSYouth : require("./youth.js");
  const REGIONS = ["Europa", "Américas", "Ásia"];
  // Geração de cada organização (pela tag): 1 = já existia no começo; 2 = meio do caminho; o resto é 3.
  const GEN1 = { NIP: "SE", FNC: "SE", SK: "SE", MOUZ: "DE", NAVI: "UA", VP: "PL", CPHW: "DK", MIBR: "BR", COL: "US", EG: "CA", paiN: "BR", TYL: "CN" };
  const GEN2 = new Set(["AST", "FaZe", "G2", "TL", "C9", "FUR", "GMB", "F3", "NV", "LG", "NORTH", "HER", "ENCE", "BIG", "RNG", "VKS", "SHK", "TSM", "GODS",
    "ISU", "forZe", "HAVU", "SPR", "WIN", "GR", "MF", "GRAY", "CHF", "ATK", "BTRG", "LVG", "OG", "IMP", "KRU", "RED", "LEV", "FLX", "VIT", "ALL", "SPRT", "ECLOT"]);
  const genOf = t => GEN1[t.tag] ? 1 : GEN2.has(t.tag) ? 2 : 3;
  // Começo: quantas equipes ativas por região, força média e país das equipes fictícias.
  const START = { "Europa": 16, "Américas": 16, "Ásia": 8 };
  const LEVEL = { "Europa": 66, "Américas": 66, "Ásia": 63 };
  const SCENE0 = { "Europa": 1, "Américas": 1, "Ásia": 0.7 };
  // Nas Américas, metade das equipes fictícias é da América do Norte e metade da América do Sul (as duas cenas
  // brigavam de igual para igual no começo).
  const AM_NORTH = { US: 4, CA: 1 }, AM_SOUTH = { BR: 5, AR: 2, CL: 1, UY: 0.5 };
  const CLAN = ["Kaos", "Rapture", "Overdrive", "Nemesis Five", "Phoenix", "Reason", "Hype", "Frag Machine", "Last Call", "Dynasty", "Wolfpack", "Valkyrie",
    "Nightfall", "Inferno Squad", "Headshot", "Cyclone", "Mortal", "Storm", "Fallout", "Lockdown", "Vortex", "Sniper Elite", "Rampage", "Shadow", "Titans",
    "Rebellion", "Element", "Crimson", "Eclipse", "Outlaws", "Revolution", "Sentinels", "Avalanche", "Black Ice", "Hydra", "Lightning", "Exodus", "Requiem"];
  const ROLES = ["AWPer", "Entry", "Lurker", "Suporte", "Rifler"];
  const POOL = ["dust2", "inferno", "nuke", "train", "mirage", "cobblestone", "overpass"];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const gauss = r => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pick = (w, r) => { const tot = Object.values(w).reduce((a, b) => a + b, 0); let x = r() * tot; for (const [k, v] of Object.entries(w)) { x -= v; if (x <= 0) return k; } return Object.keys(w)[0]; };
  const hslHex = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return "#" + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join(""); };

  // Elenco de 5 de uma equipe: força da equipe (lvl), quase todos do país dela, uma função de cada e um IGL.
  function roster(st, db, countries, reg, cc, lvl, key, r) {
    const out = [];
    for (let i = 0; i < 5; i++) {
      const pc = r() < 0.85 ? cc : pick(Y.ORIGINS[reg], r);
      const ovr = Math.round(clamp(lvl + gauss(r) * 3, 50, 80)), age = 17 + Math.floor(r() * 9);
      const p = Y.adult(st, db, countries, reg, pc, `${key}|${i}`, { role: ROLES[i], igl: i === 3, ovr, age, pa: clamp(ovr + 6 + Math.floor(r() * 12), ovr, 92) });
      out.push(p);
    }
    return out;
  }
  // Mundo do zero a partir da base atual: as organizações viram o catálogo (sem os jogadores reais); as de geração 1
  // entram com elenco gerado, o resto fica inativo na fila da região; equipes fictícias completam o começo.
  function buildZero(gdb, countries, seedBase, year) {
    const r = E.rngFrom(E.hashStr(`${seedBase}|cenario-zero`));
    const st = { year, sem: 1 }, db = { players: {}, teams: {} };
    const mapsOf = name => Object.fromEntries(POOL.concat(["ancient", "cache", "anubis", "vertigo"]).map(m => [m, 68 + E.hashStr(name + m) % 12]));
    const catalog = Object.values(gdb.teams).map(t => ({ ...t, gen: genOf(t) })).sort((a, b) => a.gen - b.gen || (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
    const order = {};
    for (const reg of REGIONS) {
      const own = catalog.filter(t => t.region === reg), first = own.filter(t => t.gen === 1);
      for (const t of own) {
        const id = t.id, active = t.gen === 1;
        db.teams[id] = { id, name: t.name, tag: t.tag, region: reg, home: reg, color: t.color, maps: mapsOf(t.name), players: [], gen: t.gen, active, order: order[reg] = (order[reg] ?? -1) + 1, src: "catalogo" };
        if (active) db.teams[id].country = GEN1[t.tag];
      }
      // Equipes fictícias até completar o começo da região.
      const need = START[reg] - first.length;
      for (let i = 0; i < need; i++) {
        let base, name;   // nome de clã único (sem "Valkyrie" e "Valkyrie eSports" juntos)
        do { base = CLAN[Math.floor(r() * CLAN.length)]; } while (Object.values(db.teams).some(t => t.base === base));
        name = base + (r() < 0.3 ? " Gaming" : r() < 0.4 ? " eSports" : "");
        const tag = name.replace(/ (Gaming|eSports)$/, "").split(" ").map(w => w[0]).join("").toUpperCase() + (name.split(" ").length === 1 ? name.slice(1, 3).toUpperCase() : "");
        let id = "z-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-"); while (db.teams[id]) id += "-2";
        const cc = reg === "Américas" ? pick(i % 2 ? AM_SOUTH : AM_NORTH, r) : pick(Y.ORIGINS[reg], r);
        db.teams[id] = { id, name, base, tag, region: reg, home: reg, country: cc, color: hslHex(E.hashStr(name) % 360, 55, 52), maps: mapsOf(name), players: [], gen: 0, active: true, src: "ficticia" };
      }
      // Elencos: força de cada equipe em torno da média da região.
      for (const t of Object.values(db.teams).filter(x => x.region === reg && x.active)) {
        const lvl = LEVEL[reg] + gauss(r) * 3.5;
        for (const p of roster(st, db, countries, reg, t.country, lvl, `${seedBase}|z|${t.id}`, r)) { p.team = t.id; t.players.push(p.id); }
      }
      // Agentes livres: dois por equipe, um pouco abaixo do nível médio.
      for (let i = 0; i < START[reg] * 2; i++) {
        const cc = reg === "Américas" ? pick(i % 2 ? AM_SOUTH : AM_NORTH, r) : pick(Y.ORIGINS[reg], r);
        const ovr = Math.round(clamp(LEVEL[reg] - 3 + gauss(r) * 4, 50, 76));
        Y.adult(st, db, countries, reg, cc, `${seedBase}|z|fa|${reg}|${i}`, { role: ROLES[i % 5], igl: r() < 0.1, ovr, age: 17 + Math.floor(r() * 8), pa: clamp(ovr + 5 + Math.floor(r() * 14), ovr, 90) });
      }
    }
    for (const p of Object.values(db.players)) { p.src = "z"; delete p.gen; }
    return db;
  }
  // Estado do cenário no começo: público, dinheiro, base de jogadores e profissionalização por região (1 = Europa).
  function initScene(year) {
    return { mode: "zero", start: year, eco: 0.1, regions: Object.fromEntries(REGIONS.map(g => [g, { pub: SCENE0[g], din: SCENE0[g], base: SCENE0[g], prof: SCENE0[g] }])) };
  }
  // Regras do começo (quando o jogador não personalizou): MR15, poucos eventos, sem Major e a pool clássica.
  function startRules() {
    return {
      match: { half: 15 },
      formats: { t1: { stages: [{ type: "gsl", n: 8, bo: 3, inv: 0 }], po: { n: 4, bo: 3, final: 3 } }, t2: { stages: [], po: { n: 8, bo: 1, final: 3 } } },
      calendar: { t1: 2, t2: 2, t3: 0, t4: 0, majors: 0 },
      maps: { pool: POOL.slice(), rotate: false },
      // Imprevistos raros: com as sedes ainda concentradas na Europa, o risco normal de visto dava à Europa quase o dobro
      // de títulos de tier 1 com regiões do mesmo nível (34 a 14 em 6 sementes; com raros, 26 a 22). Sedes locais vêm
      // com as organizadoras da fase 3.
      world: { incidents: 0.4 }
    };
  }
  return { GEN1, GEN2, genOf, START, LEVEL, POOL, buildZero, initScene, startRules };
})();
if (typeof module !== "undefined") module.exports = CSScene;
