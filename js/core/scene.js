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
    return { mode: "zero", start: year, eco: 0.1, orgs: initOrgs({ year, sem: 1 }), hist: [], regions: Object.fromEntries(REGIONS.map(g => [g, { pub: SCENE0[g], din: SCENE0[g], base: SCENE0[g], prof: SCENE0[g] }])) };
  }
  // Regras do começo (quando o jogador não personalizou): MR15, poucos eventos, sem Major e a pool clássica.
  function startRules() {
    return {
      match: { half: 15 },
      calendar: { t4: 0, majors: 0 },   // tiers 1 a 3 saem das organizadoras (fase 3); Ascend e Major ainda não existem
      maps: { pool: POOL.slice(), rotate: false },
      // Imprevistos raros: com as sedes ainda concentradas na Europa, o risco normal de visto dava à Europa quase o dobro
      // de títulos de tier 1 com regiões do mesmo nível (34 a 14 em 6 sementes; com raros, 26 a 22). Sedes locais vêm
      // com as organizadoras da fase 3.
      world: { incidents: 0.4 }
    };
  }
  // ---------- Fase 2: economia de cada região ----------
  // pub (público), din (dinheiro), base (jogadores) e prof (profissionalização), em unidades em que 1 é a Europa no
  // começo e uns 10 é o cenário grande de hoje. Por semestre:
  //   pub cresce por uma logística (teto CAP) puxada pelo resultado da região (prêmios ganhos contra o tamanho dela)
  //   e pelos eventos que ela recebe; din segue pub com atraso; base segue pub mais devagar; prof segue din.
  // Efeitos: equipes por região (alvo para o mercado abrir ou fechar organizações), tamanho e potencial das gerações
  // de jovens, quantas equipes de cada região contratam estrelas de fora (migração) e a escala dos prêmios (eco).
  const CAP = 12, GROW = 0.14;
  const TEAM_CAP = { "Europa": 52, "Américas": 40, "Ásia": 28 };
  function economy(st, db, ctx, rng) {
    const S = st.scene, R = S.regions, teams = st.teams.map(id => db.teams[id]).filter(t => t && !t.disbanded);
    const nTeams = g => teams.filter(t => (t.home || t.region) === g).length;
    // Prêmios ganhos no semestre por região (diferença dos ganhos acumulados).
    const won = Object.fromEntries(REGIONS.map(g => [g, 0])), last = S.earn || {};
    for (const id of Object.keys(st.earnings)) { const t = db.teams[id]; if (!t) continue; const d = (st.earnings[id] || 0) - (last[id] || 0); won[t.home || t.region] += Math.max(0, d); }
    S.earn = { ...st.earnings };
    const totWon = REGIONS.reduce((a, g) => a + won[g], 0) || 1, totT = teams.length || 1;
    const hosted = Object.fromEntries(REGIONS.map(g => [g, 0]));
    for (const e of st.events) if (e.hostReg && e.status === "done") hosted[e.hostReg]++;
    for (const g of REGIONS) {
      const x = R[g], rel = (won[g] / totWon) / Math.max(0.05, nTeams(g) / totT);       // 1 = ganha o proporcional ao tamanho
      const pull = 0.7 + 0.3 * clamp(rel, 0, 2) + 0.03 * hosted[g] + (rng() - 0.5) * 0.2;
      x.pub = +(x.pub * (1 + GROW * (1 - x.pub / CAP) * pull)).toFixed(4);
      x.din = +(x.din + 0.35 * (x.pub - x.din)).toFixed(4);
      x.base = +(x.base + 0.18 * (x.pub - x.base)).toFixed(4);
      x.prof = +Math.max(x.prof * 0.98, x.prof + 0.1 * (x.din - x.prof)).toFixed(4);
      x.rel = +rel.toFixed(2);
    }
    S.eco = +clamp(0.1 * REGIONS.reduce((a, g) => a + R[g].din * nTeams(g), 0) / totT, 0.1, 1.2).toFixed(3);
    // Alvos para o mercado: equipes por região, gerações de jovens e estrelas que vão para onde há dinheiro.
    S.target = Object.fromEntries(REGIONS.map(g => [g, clamp(Math.round(START[g] * Math.pow(R[g].din / SCENE0["Europa"], 0.5)), 6, TEAM_CAP[g])]));
    S.cohort = { sizes: Object.fromEntries(REGIONS.map(g => [g, clamp(Math.round(2 + 1.2 * R[g].base * START[g] / 16), 2, 14)])),
      means: Object.fromEntries(REGIONS.map(g => [g, Math.round(70 + 8 * clamp(R[g].prof / 8, 0, 1))])) };
    const dinMin = Math.min(...REGIONS.map(g => R[g].din));
    S.intl = Object.fromEntries(REGIONS.map(g => [g, clamp(Math.round(3 * (R[g].din / dinMin - 1)), 0, 6)]));
    const ovrs = Object.values(db.players).filter(p => !p.ret && p.team).map(p => E.ovr(p)).sort((a, b) => b - a);
    S.star = ovrs.length ? ovrs[Math.floor(ovrs.length * 0.04)] : 84;
    const lead = [...REGIONS].sort((a, b) => R[b].din - R[a].din)[0];
    if (S.lead && S.lead !== lead && ctx) ctx.news(st, st.week, `${lead} passa a ser a região com mais dinheiro no CS; ${S.lead} fica para trás.`, "info");
    S.lead = lead;
  }

  // ---------- Fase 3: organizadoras de campeonatos ----------
  // Cada organizadora tem região, nível (t1, t2 ou t3), quantos eventos faz por semestre, caixa e reputação. Ganha com
  // o público da região em que joga e com a qualidade das equipes que atrai; paga a premiação. Com caixa sobrando faz
  // mais eventos ou sobe de nível; no vermelho faz menos e, sem eventos, fecha. Regiões com dinheiro ganham organizadoras
  // novas. O calendário do semestre sai delas (ver season.js: planOrgs).
  const ORG_NAMES = {
    "Europa": ["ESA", "CTC", "CORTEX", "Nexus", "Vertex", "CSL", "Nordic LAN", "Baltic Masters", "Iberia Cup", "Alpine Series"],
    "Américas": ["MLG", "Pulse", "Copa Sul", "North Cup", "Andes LAN", "Pacific Coast Series", "Liga Gaúcha"],
    "Ásia": ["Dragon LAN", "Pacific Cup", "Steppe Series", "Orient Masters", "Southern Cross Cup"]
  };
  const PRIZE = { t1: 1000000, t2: 300000, t3: 100000 }, LV = ["t3", "t2", "t1"];
  const newOrgz = (id, region, tier, st, style) => ({ id, name: id, region, tier, n: 1, cash: 0, rep: 0.5, style: style || "dupla", born: { y: st.year, s: st.sem } });
  function initOrgs(st) {
    return [newOrgz("ESA", "Europa", "t1", st, "dupla"), newOrgz("MLG", "Américas", "t1", st, "suico"), newOrgz("CTC", "Europa", "t2", st, "dupla"), newOrgz("Pulse", "Américas", "t2", st, "suico")];
  }
  function organizers(st, db, ctx, rng) {
    const S = st.scene, R = S.regions, orgs = S.orgs = S.orgs || initOrgs(st);
    const meanPub = REGIONS.reduce((a, g) => a + R[g].pub, 0) / REGIONS.length;
    const top = new Set((ctx && ctx.rankList ? ctx.rankList(st, db) : st.teams).slice(0, 10));
    for (const o of orgs.filter(o => !o.closed)) {
      const evs = st.events.filter(e => e.zorg === o.id && e.status === "done");
      for (const e of evs) {
        const q = e.teams.filter(id => top.has(id)).length / Math.min(10, e.teams.length || 1);
        const rev = e.prize * Math.sqrt(R[o.region].pub / meanPub) * (0.95 + 0.45 * q) * (0.9 + 0.3 * rng());
        o.cash += rev - e.prize; o.rep = clamp(o.rep + 0.15 * (q - 0.4), 0, 1);
      }
      const ref = PRIZE[o.tier] * S.eco;
      if (o.cash > 1.2 * ref) {
        if (o.n < 3) { o.n++; o.cash -= 0.5 * ref; if (ctx) ctx.news(st, st.week, `${o.name} vai fazer ${o.n} torneios de ${o.tier.replace("t", "tier ")} por semestre.`, "info"); }
        else if (o.tier !== "t1" && o.rep > 0.55) { o.tier = LV[LV.indexOf(o.tier) + 1]; o.n = 1; o.cash = 0; if (ctx) ctx.news(st, st.week, `${o.name} sobe de nível: passa a organizar torneios de ${o.tier.replace("t", "tier ")}.`, "info"); }
      } else if (o.cash < -1.0 * ref) {
        o.n--; o.cash = -0.3 * ref;
        if (o.n <= 0) { o.closed = { y: st.year, s: st.sem }; if (ctx) ctx.news(st, st.week, `${o.name} encerra os torneios de CS: o público não pagou a premiação.`, "decline"); }
      }
    }
    // Organizadoras novas onde há dinheiro.
    for (const g of REGIONS) {
      const live = orgs.filter(o => !o.closed && o.region === g).length, want = Math.round(0.5 + 1.2 * Math.pow(R[g].din, 0.7));
      if (live >= want || rng() > 0.6) continue;
      const name = ORG_NAMES[g].find(n => !orgs.some(o => o.id === n)); if (!name) continue;
      const o = newOrgz(name, g, R[g].din > 4 ? "t2" : "t3", st, rng() < 0.5 ? "dupla" : "suico"); orgs.push(o);
      if (ctx) ctx.news(st, st.week, `Nova organizadora em ${g}: ${name} anuncia torneios de ${o.tier.replace("t", "tier ")}.`, "info");
    }
  }
  // Uma vez por semestre, na última semana (antes de a janela abrir): economia, depois organizadoras.
  function update(st, db, ctx) {
    if (!st.scene) return;
    const rng = E.rngFrom(E.hashStr(`${st.seedBase}|${st.year}|${st.sem}|cenario`));
    economy(st, db, ctx, rng);
    organizers(st, db, ctx, rng);
    const R = st.scene.regions;
    (st.scene.hist = st.scene.hist || []).push({ y: st.year, s: st.sem, eco: st.scene.eco, orgs: st.scene.orgs.filter(o => !o.closed).length,
      regions: Object.fromEntries(REGIONS.map(g => [g, { pub: R[g].pub, din: R[g].din, base: R[g].base, prof: R[g].prof, rel: R[g].rel,
        teams: st.teams.filter(id => db.teams[id] && (db.teams[id].home || db.teams[id].region) === g).length }])) });
  }
  // Calendário do semestre a partir das organizadoras: [{ org, tier }] por tier, no máximo 7 de cada (um por bloco).
  function plan(st) {
    const orgs = (st.scene.orgs = st.scene.orgs || initOrgs(st)).filter(o => !o.closed);
    const out = { t1: [], t2: [], t3: [] };
    for (const o of [...orgs].sort((a, b) => b.rep - a.rep || a.id.localeCompare(b.id))) for (let i = 0; i < o.n; i++) if (out[o.tier].length < 7) out[o.tier].push(o);
    return out;
  }
  // Formato do evento da organizadora pelo tamanho do cenário: chaves de 8 enquanto há poucas equipes, de 16 depois.
  function orgFmt(o, tier, nTeams) {
    const big = nTeams >= 56;
    if (tier === "t1") return big ? (o.style === "suico" ? { stages: [{ type: "suico", n: 16, bo: "misto", inv: 0 }], po: { n: 8, bo: 3, final: 5 } } : { stages: [{ type: "dupla", n: 16, bo: 3, adv: 3, inv: 0 }], po: { n: 6, bo: 3, final: 5 } })
      : { stages: [{ type: "gsl", n: 8, bo: 3, inv: 0 }], po: { n: 4, bo: 3, final: 3 } };
    return big ? (o.style === "suico" ? { stages: [{ type: "suico", n: 16, bo: "misto", inv: 0 }], po: { n: 8, bo: 3, final: 3 } } : { stages: [{ type: "gsl", n: 16, bo: 3, inv: 0 }], po: { n: 8, bo: 3, final: 3 } })
      : { stages: [], po: { n: 8, bo: tier === "t3" ? 1 : 3, final: 3 } };
  }
  return { GEN1, GEN2, genOf, START, LEVEL, POOL, PRIZE, buildZero, initScene, startRules, update, plan, orgFmt, economy, organizers };
})();
if (typeof module !== "undefined") module.exports = CSScene;
