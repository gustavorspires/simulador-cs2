// Cenário do zero: catálogo de organizações por época, mundo inicial equilibrado e o estado do cenário
// por região. Ver docs/CENARIO.md. Puro: funciona no navegador (CSScene) e no Node (module.exports).
const CSScene = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const Y = (typeof CSYouth !== "undefined") ? CSYouth : require("./youth.js");
  const O = (typeof CSOrgs !== "undefined") ? CSOrgs : require("./orgs.js");
  const REGIONS = ["Europa", "Américas", "Ásia"];
  // Começo: quantas equipes ativas por região, força média e país das equipes fictícias.
  const START = { "Europa": 16, "Américas": 16, "Ásia": 8 };
  const LEVEL = { "Europa": 66, "Américas": 66, "Ásia": 63 };
  const SCENE0 = { "Europa": 1, "Américas": 1, "Ásia": 0.7 };
  // Começo nas Américas: pelo menos SOUTH_MIN equipes da América do Sul, adiantando as primeiras de lá (os registros de
  // 2001 são quase todos dos Estados Unidos e do Canadá). Os agentes livres saem metade de cada lado.
  const SOUTH_MIN = 6;
  const AM_NORTH = { US: 4, CA: 1 }, AM_SOUTH = { BR: 5, AR: 2, CL: 1, UY: 0.5 };
  const CLAN = ["Kaos", "Rapture", "Overdrive", "Nemesis Five", "Phoenix", "Reason", "Hype", "Frag Machine", "Last Call", "Dynasty", "Wolfpack", "Valkyrie",
    "Nightfall", "Inferno Squad", "Headshot", "Cyclone", "Mortal", "Storm", "Fallout", "Lockdown", "Vortex", "Sniper Elite", "Rampage", "Shadow", "Titans",
    "Rebellion", "Element", "Crimson", "Eclipse", "Outlaws", "Revolution", "Sentinels", "Avalanche", "Black Ice", "Hydra", "Lightning", "Exodus", "Requiem"];
  const ROLES = ["AWPer", "Entry", "Lurker", "Suporte", "Rifler"];
  // Pool do começo: o big 5 do CS 1.6 (WCG e companhia usavam Dust2, Inferno, Nuke, Train e Aztec).
  const POOL = ["dust2", "inferno", "nuke", "train", "aztec"];
  // Mapas por época: quando cada um pode entrar na pool (datas reais de lançamento, ou de quando ficou pronto para o
  // competitivo, em anos com meio ano de precisão: 2013.5 é o 2º semestre de 2013) e em que versões do jogo existe. Um
  // punhado por época: no 1.6 e no Source, Cobblestone, Prodigy, Mirage (o cpl_strike da CPL), Tuscan (a versão livre do
  // cpl_mill) e Forge; no CS:GO, Cache, Overpass, Season, Vertigo (a versão de 2019), Anubis e Ancient; no CS2, Thera,
  // Mills e Grail, que passaram pelo modo Competitivo. Ver docs/CENARIO.md, Mapas por época.
  const OLD = ["cs16", "css"], NEW = ["csgo", "cs2"], ALLV = OLD.concat(NEW);
  const MAP_ERA = {
    dust2: { w: [[1999, null]], v: ALLV }, inferno: { w: [[1999, null]], v: ALLV }, nuke: { w: [[1999, null]], v: ALLV }, train: { w: [[1999, null]], v: ALLV },
    aztec: { w: [[2000, 2017.5]], v: ["cs16", "css", "csgo"] }, cobblestone: { w: [[2000, null]], v: ALLV }, prodigy: { w: [[1999, 2012.5]], v: OLD },
    mirage: { w: [[2004, null]], v: ALLV }, tuscan: { w: [[2005, 2012.5], [2022.5, 2023.5]], v: ALLV }, forge: { w: [[2011, 2012.5]], v: OLD },
    cache: { w: [[2013.5, 2023.5], [2026, null]], v: NEW }, overpass: { w: [[2013.5, null]], v: NEW }, season: { w: [[2013, 2015.5]], v: NEW },
    vertigo: { w: [[2019, null]], v: NEW }, anubis: { w: [[2020, null]], v: NEW }, ancient: { w: [[2020.5, null]], v: NEW },
    thera: { w: [[2024.5, 2024.5]], v: ["cs2"] }, mills: { w: [[2024.5, 2024.5]], v: ["cs2"] }, grail: { w: [[2025, 2025.5]], v: ["cs2"] }
  };
  // Mapas que podem entrar na pool no semestre t (ano + 0,5 no 2º semestre) com a versão ver.
  const mapsAt = (t, ver) => Object.keys(MAP_ERA).filter(m => MAP_ERA[m].v.includes(ver) && MAP_ERA[m].w.some(([a, b]) => t >= a && (b == null || t <= b)));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const gauss = r => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pick = (w, r) => { const tot = Object.values(w).reduce((a, b) => a + b, 0); let x = r() * tot; for (const [k, v] of Object.entries(w)) { x -= v; if (x <= 0) return k; } return Object.keys(w)[0]; };
  const hslHex = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return "#" + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join(""); };

  // Elenco de 5 de uma equipe: força da equipe (lvl), quase todos do país dela, uma função de cada e um IGL.
  function roster(st, db, countries, reg, cc, lvl, key, r) {
    const out = [];
    for (let i = 0; i < 5; i++) {
      const pc = !cc || r() < 0.99 ? cc || pick(Y.ORIGINS[reg], r) : pick(Y.ORIGINS[reg], r);   // elenco do país da equipe (raríssimo: um de fora)
      const ovr = Math.round(clamp(lvl + gauss(r) * 3, 50, 80)), age = 17 + Math.floor(r() * 9);
      const p = Y.adult(st, db, countries, reg, pc, `${key}|${i}`, { role: ROLES[i], igl: i === 3, ovr, age, pa: clamp(ovr + 6 + Math.floor(r() * 12), ovr, 92) });
      out.push(p);
    }
    return out;
  }
  // Catálogo do cenário do zero: as organizações históricas (orgs.js) e as da base, sem filiais nem academies, cada uma
  // com a data em que surge (debut, índice do semestre), sorteada dentro da faixa dela. As faixas são contadas a partir de
  // um começo em 2001; noutro ano inicial andam junto, como a cronologia do jogo.
  function catalogOf(gdb, seedBase, year) {
    const own = Object.values(gdb.teams).filter(t => !O.isAcademy(t.name)), names = new Set(own.map(t => t.name.toLowerCase())), tags = new Set(own.map(t => t.tag.toLowerCase()));
    const old = O.old.filter(o => !names.has(o.name.toLowerCase()) && !tags.has(o.tag.toLowerCase())).map(o => ({ ...o, id: "h-" + o.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), color: hslHex(E.hashStr(o.name) % 360, 55, 52) }));
    return [...own.map(t => ({ ...(O.base[t.tag] || O.OTHER), id: t.id, name: t.name, tag: t.tag, region: t.region, color: t.color })), ...old].map(o => {
      const n = (o.to - o.from + 1) * 2, h = E.hashStr(`${seedBase}|surge|${o.id}`);
      return { ...o, debut: (o.from + year - 2001) * 2 + h % n, tie: E.hashStr(`${o.id}|${seedBase}`) };
    }).sort((a, b) => a.debut - b.debut || a.tie - b.tie);
  }
  // Mundo do zero: as primeiras organizações de cada região entram com elenco gerado; as outras ficam inativas, com a data
  // delas. Faltando organização da época, as seguintes são adiantadas. Equipe fictícia, só se a lista acabar.
  function buildZero(gdb, countries, seedBase, year) {
    const r = E.rngFrom(E.hashStr(`${seedBase}|cenario-zero`));
    const st = { year, sem: 1 }, db = { players: {}, teams: {} };
    const mapsOf = name => Object.fromEntries(Object.keys(MAP_ERA).map(m => [m, 68 + E.hashStr(name + m) % 12]));
    const catalog = catalogOf(gdb, seedBase, year);
    for (const reg of REGIONS) {
      const own = catalog.filter(t => t.region === reg), S0 = year * 2;
      // Primeiro quem já existe no 1º ano; depois, adiantando, quem surge antes (fundação confirmada por último).
      const early = [...own].sort((a, b) => (a.debut > S0 + 1) - (b.debut > S0 + 1) || (a.debut > S0 + 1 ? !!a.fixed - !!b.fixed : 0) || a.debut - b.debut || a.tie - b.tie);
      const south = reg === "Américas" ? early.filter(t => AM_SOUTH[t.country]).slice(0, SOUTH_MIN) : [];
      const first = new Set([...south, ...early.filter(t => !south.includes(t))].slice(0, START[reg]).map(t => t.id));
      own.forEach((t, i) => {
        const active = first.has(t.id);
        db.teams[t.id] = { id: t.id, name: t.name, tag: t.tag, region: reg, home: reg, color: t.color, maps: mapsOf(t.name), players: [], active, order: i, debut: t.debut, ...(t.fixed ? { fixed: 1 } : {}), ...(t.orgless ? { orgless: true } : {}), ...(t.big ? { big: 1 } : {}), src: "catalogo" };
        if (t.country || active) db.teams[t.id].country = t.country || pick(Y.ORIGINS[reg], r);
      });
      // Lista curta demais para o começo da região (base muito mexida no editor): completa com equipes fictícias.
      const need = START[reg] - first.size;
      for (let i = 0; i < need; i++) {
        let base, name;   // nome de clã único (sem "Valkyrie" e "Valkyrie eSports" juntos)
        do { base = CLAN[Math.floor(r() * CLAN.length)]; } while (Object.values(db.teams).some(t => t.base === base));
        name = base + (r() < 0.3 ? " Gaming" : r() < 0.4 ? " eSports" : "");
        const tag = name.replace(/ (Gaming|eSports)$/, "").split(" ").map(w => w[0]).join("").toUpperCase() + (name.split(" ").length === 1 ? name.slice(1, 3).toUpperCase() : "");
        let id = "z-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-"); while (db.teams[id]) id += "-2";
        const cc = reg === "Américas" ? pick(i % 2 ? AM_SOUTH : AM_NORTH, r) : pick(Y.ORIGINS[reg], r);
        db.teams[id] = { id, name, base, tag, region: reg, home: reg, country: cc, color: hslHex(E.hashStr(name) % 360, 55, 52), maps: mapsOf(name), players: [], active: true, src: "ficticia" };
      }
      // Elencos: força de cada equipe em torno da média da região.
      for (const t of Object.values(db.teams).filter(x => x.region === reg && x.active)) {
        const lvl = LEVEL[reg] + gauss(r) * 3.5;
        for (const p of roster(st, db, countries, reg, t.country, lvl, `${seedBase}|z|${t.id}`, r)) { p.team = t.id; t.players.push(p.id); }
      }
      // Agentes livres: dois por equipe, um pouco abaixo do nível médio.
      // Três em cada quatro são dos países das equipes do começo (quem já tem equipe tem gente jogando).
      const homes = Object.values(db.teams).filter(x => x.region === reg && x.active).map(x => x.country);
      for (let i = 0; i < START[reg] * 2; i++) {
        const cc = i % 4 ? homes[Math.floor(r() * homes.length)] : reg === "Américas" ? pick(i % 8 ? AM_SOUTH : AM_NORTH, r) : pick(Y.ORIGINS[reg], r);
        const ovr = Math.round(clamp(LEVEL[reg] - 3 + gauss(r) * 4, 50, 76));
        Y.adult(st, db, countries, reg, cc, `${seedBase}|z|fa|${reg}|${i}`, { role: ROLES[i % 5], igl: r() < 0.1, ovr, age: 17 + Math.floor(r() * 8), pa: clamp(ovr + 5 + Math.floor(r() * 14), ovr, 90) });
      }
    }
    for (const p of Object.values(db.players)) { p.src = "z"; delete p.gen; }
    return db;
  }
  // Estado do cenário no começo: público, dinheiro, base de jogadores e profissionalização por região (1 = Europa).
  function initScene(year) {
    return { mode: "zero", start: year, eco: 0.1, open: Object.fromEntries(REGIONS.map(g => [g, openOf(SCENE0[g])])), orgs: initOrgs({ year, sem: 1 }), hist: [], marcos: [], valve: initValve(), regions: Object.fromEntries(REGIONS.map(g => [g, { pub: SCENE0[g], din: SCENE0[g], base: SCENE0[g], prof: SCENE0[g] }])) };
  }
  // Regras do começo (quando o jogador não personalizou): MR15, poucos eventos, sem Major e a pool clássica.
  function startRules() {
    return {
      match: { half: 15 },
      calendar: { t4: 2, majors: 0 },   // tiers 1 a 3 saem das organizadoras (fase 3); a Ascend começa com 2 etapas; Major ainda não existe
      maps: { pool: POOL.slice(), rotate: false },
      // Imprevistos raros: com as sedes ainda concentradas na Europa, o risco normal de visto dava à Europa quase o dobro
      // de títulos de tier 1 com regiões do mesmo nível (34 a 14 em 6 sementes; com raros, 26 a 22). Sedes locais vêm
      // com as organizadoras da fase 3.
      world: { incidents: 0.4, burnout: true, scrims: true, booms: true, meta: true, rankWindow: 52 }
    };
  }
  // ---------- Fase 2: economia de cada região ----------
  // pub (público), din (dinheiro), base (jogadores) e prof (profissionalização), em unidades em que 1 é a Europa no
  // começo e uns 10 é o cenário grande de hoje. Por semestre:
  //   pub cresce por uma logística (teto da versão do jogo) puxada pelo resultado da região (prêmios ganhos contra o tamanho dela)
  //   e pelos eventos que ela recebe; din segue pub com atraso; base segue pub mais devagar; prof segue din.
  // Efeitos: equipes por região (alvo para o mercado abrir ou fechar organizações), tamanho e potencial das gerações
  // de jovens, quantas equipes de cada região contratam estrelas de fora (migração) e a escala dos prêmios (eco).
  // O ritmo (GROW) varia de 15% para mais ou para menos com a semente.
  const GROW = 0.3;
  // Sorteio fixo da semente para cada decisão (0 a 1): ritmo do público, interesse da Valve e tamanhos que ela espera.
  const luck = (st, k) => E.hashStr(`${st.seedBase}|cenario|${k}`) % 10007 / 10007;
  const TEAM_CAP = { "Europa": 52, "Américas": 40, "Ásia": 28 };
  // Abertura do mercado (0 a 1) por região: quanto se contrata fora do próprio país. Sai da profissionalização (salário,
  // gaming house e torneio internacional é que fazem um elenco misto valer a pena) e do exemplo (S.openAdj): elenco misto
  // ganhando mais títulos de tier 1 do que a fatia dele no top 30 abre; ganhando menos, fecha. Quem usa: CSMarket.eraHiring.
  const openOf = (prof, adj = 0) => +clamp((prof - 1.5) / 7.5 + adj, 0, 1).toFixed(3);
  function openness(st, db) {
    const S = st.scene, mixed = ids => { const c = {}; ids.forEach(id => { const p = db.players[id]; if (p) c[p.country] = (c[p.country] || 0) + 1; }); return Math.max(0, ...Object.values(c)) <= 3 ? 1 : 0; };
    const won = st.events.filter(e => (e.tier === "t1" || e.tier === "major") && e.status === "done" && db.teams[e.winner]), top = [...st.teams].sort((a, b) => st.elo[b] - st.elo[a]).slice(0, 30).filter(id => db.teams[id]);
    if (won.length && top.length) {
      const d = won.reduce((a, e) => a + mixed(db.teams[e.winner].players), 0) / won.length - top.reduce((a, id) => a + mixed(db.teams[id].players), 0) / top.length;
      S.openAdj = +clamp((S.openAdj || 0) * 0.9 + 0.04 * clamp(d / 0.3, -1, 1), -0.12, 0.12).toFixed(3);
    }
    S.open = Object.fromEntries(REGIONS.map(g => [g, openOf(S.regions[g].prof, S.openAdj || 0)]));
  }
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
    // Variedade de campeões no semestre (tier 1): o público cresce mais quando não é sempre o mesmo que ganha.
    const t1 = st.events.filter(e => e.tier === "t1" && e.status === "done" && e.winner);
    const variety = t1.length ? new Set(t1.map(e => e.winner)).size / t1.length : 1;
    // Cenas em alta (st.booms, do mercado): o país em fase de ouro puxa o público da região.
    const Si = st.year * 2 + st.sem - 1, boomPull = Object.fromEntries(REGIONS.map(g => [g, 0]));
    for (const [cc, b] of Object.entries(st.booms || {})) if (Si >= b.from && Si < b.until) { const g = REGIONS.find(x => Y.ORIGINS[x] && Y.ORIGINS[x][cc] != null); if (g) boomPull[g] += 0.1 * (1 - (Si - b.from) / 8); }
    const CAP = verOf((S.valve || initValve()).ver).cap, grow = GROW * (0.85 + 0.3 * luck(st, "ritmo"));
    for (const g of REGIONS) {
      const x = R[g], rel = (won[g] / totWon) / Math.max(0.05, nTeams(g) / totT);       // 1 = ganha o proporcional ao tamanho
      const pull = 0.75 + 0.15 * clamp(rel, 0, 2) + 0.15 * variety + boomPull[g] + 0.03 * hosted[g] + (rng() - 0.5) * 0.2;
      x.pub = +(x.pub * (1 + grow * (1 - x.pub / CAP) * pull)).toFixed(4);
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
    openness(st, db);
    const dinMin = Math.min(...REGIONS.map(g => R[g].din));
    S.intl = Object.fromEntries(REGIONS.map(g => [g, Math.round(clamp(3 * (R[g].din / dinMin - 1), 0, 6) * S.open[g])]));   // com o cenário fechado, ninguém importa
    const ovrs = Object.values(db.players).filter(p => !p.ret && p.team).map(p => E.ovr(p)).sort((a, b) => b - a);
    S.star = ovrs.length ? ovrs[Math.floor(ovrs.length * 0.04)] : 84;
    const lead = [...REGIONS].sort((a, b) => R[b].din - R[a].din)[0];
    if (S.lead && S.lead !== lead) mark(st, ctx, `${lead} passa a ser a região com mais dinheiro no CS; ${S.lead} fica para trás.`, "regiao");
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
  // Estrutura fixa desde o começo: duas organizadoras em cada tier (uma da Europa e uma das Américas), cada uma com um
  // torneio por semestre. O tier 4 é da Ascend (ver applyValve).
  function initOrgs(st) {
    return [newOrgz("ESA", "Europa", "t1", st, "dupla"), newOrgz("MLG", "Américas", "t1", st, "suico"), newOrgz("CTC", "Europa", "t2", st, "dupla"), newOrgz("Pulse", "Américas", "t2", st, "suico"),
      newOrgz("CORTEX", "Europa", "t3", st, "dupla"), newOrgz("Copa Sul", "Américas", "t3", st, "suico")];
  }
  const TIER_MIN = 2;   // organizadoras e torneios por semestre, no mínimo, em cada tier de 1 a 3
  function organizers(st, db, ctx, rng) {
    const S = st.scene, R = S.regions, orgs = S.orgs = S.orgs || initOrgs(st);
    const rank = ctx && ctx.rankList ? ctx.rankList(st, db) : st.teams, top = new Set(rank.slice(0, 10));
    const homeTop = (g, n = 5) => new Set(rank.filter(id => db.teams[id] && (db.teams[id].home || db.teams[id].region) === g).slice(0, n));
    // Nos tiers 2 e 3 a reputação compara o evento com os outros do mesmo tier no semestre: quantas das 30 (tier 2) ou 60
    // (tier 3) melhores jogaram, e quantas das 10 ou 15 melhores da casa, contra a média do tier. Com a régua do tier 1
    // (top 10) para todos, quem fazia tier 2 e 3 caía a zero e nunca subia.
    const REP = { t2: [30, 10], t3: [60, 15] };
    const pull = (e, set, k) => e.teams.filter(id => set.has(id)).length / Math.max(1, Math.min(k, set.size, e.teams.length || 1));
    const qOf = e => { const [kw, kh] = REP[e.tier], g = e.hostReg; return 0.5 * pull(e, new Set(rank.slice(0, kw)), kw) + 0.5 * pull(e, homeTop(g, kh), kh); };
    const avg = {}; for (const t of ["t2", "t3"]) { const L = st.events.filter(e => e.zorg && e.tier === t && e.status === "done"); avg[t] = L.length ? L.reduce((a, e) => a + qOf(e), 0) / L.length : 0; }
    // Só sobe de tier quem deixa pelo menos outra organizadora no tier de onde sai (senão o tier ficava sem torneios).
    const canUp = o => orgs.some(x => x !== o && !x.closed && x.tier === o.tier);
    const liveT = t => orgs.filter(o => !o.closed && o.tier === t);
    const regTxt = g => ({ "Europa": "na Europa", "Américas": "nas Américas", "Ásia": "na Ásia" }[g]);
    const born = (g, t) => { const o = newOrgz(orgName(orgs, g), g, t, st, rng() < 0.5 ? "dupla" : "suico"); orgs.push(o); mark(st, ctx, `Nova organizadora ${regTxt(g)}: ${o.name} anuncia torneios de ${t.replace("t", "tier ")}.`, "org"); return o; };
    const bestOf = t => liveT(t).sort((a, b) => b.rep - a.rep || b.cash - a.cash || a.id.localeCompare(b.id))[0];
    // Subida em cadeia: quem sobe do tier 2 abre a vaga para a melhor do tier 3, e quem sai do tier 3 abre a vaga para uma
    // organizadora nova, da mesma região, no tier 3.
    function raise(o, why) {
      const from = o.tier; o.tier = LV[LV.indexOf(from) + 1]; o.n = 1; o.cash = 0;
      mark(st, ctx, `${o.name} ${why}: passa a organizar torneios de ${o.tier.replace("t", "tier ")}.`, "org");
      if (from === "t2") { const nx = bestOf("t3"); if (nx) raise(nx, "sobe para o lugar dela"); else born(o.region, "t2"); }
      else if (from === "t3") born(o.region, "t3");
    }
    // Torneios que cada tier comporta por semestre, conforme o dinheiro do cenário (o tier 3 só tem o limite do calendário).
    const CAPS = { t1: Math.round(4 + 6 * S.eco), t2: Math.round(3 + 8 * S.eco), t3: 14 };
    const room = t => orgs.reduce((a, o) => a + (!o.closed && o.tier === t ? o.n : 0), 0) < CAPS[t];
    for (const o of orgs.filter(o => !o.closed)) {
      // O Major a Valve paga; organizar um dá reputação.
      if (st.events.some(e => e.zorg === o.id && e.tier === "major" && e.status === "done")) o.rep = clamp(o.rep + 0.1, 0, 1);
      const evs = st.events.filter(e => e.zorg === o.id && e.tier !== "major" && e.status === "done");
      // Receita pelo público da própria região (cresce com ela, não depende das outras) e pela qualidade do evento: metade
      // pelo top 10 mundial presente, metade pelas 5 melhores da região da casa presentes.
      const ht = homeTop(o.region);
      for (const e of evs) {
        // Nos tiers 2 e 3 o público espera outras equipes: vale a régua do tier (qOf).
        const q = REP[e.tier] ? qOf(e) : 0.5 * e.teams.filter(id => top.has(id)).length / Math.min(10, e.teams.length || 1) + 0.5 * e.teams.filter(id => ht.has(id)).length / Math.max(1, Math.min(5, ht.size));
        const rev = e.prize * (0.9 + 0.04 * R[o.region].pub) * (0.85 + 0.45 * q) * (0.9 + 0.3 * rng());
        o.cash += rev - e.prize;
        o.rep = clamp(REP[e.tier] ? o.rep + 0.3 * (qOf(e) - avg[e.tier]) + 0.05 * (0.5 - o.rep) : o.rep + 0.15 * (q - 0.4), 0, 1);
      }
      const ref = PRIZE[o.tier] * S.eco;
      if (o.cash > 1.2 * ref) {
        if (o.n >= 2 && o.tier !== "t1" && o.rep > 0.5 && room(LV[LV.indexOf(o.tier) + 1])) raise(o, "sobe de nível");
        else if (o.n < (o.tier === "t1" ? 3 : 4) && room(o.tier)) { o.n++; o.cash -= 0.5 * ref; if (ctx) ctx.news(st, st.week, `${o.name} vai fazer ${o.n} torneios de ${o.tier.replace("t", "tier ")} por semestre.`, "info"); }
      } else if (o.cash < -1.0 * ref) {
        o.n--; o.cash = -0.3 * ref;
        // A última organizadora de uma região não fecha: segura um evento por semestre.
        if (o.n <= 0 && !orgs.some(x => x !== o && !x.closed && x.region === o.region)) o.n = 1;
        else if (o.n <= 0) { o.closed = { y: st.year, s: st.sem }; mark(st, ctx, `${o.name} encerra os torneios de CS: o público não pagou a premiação.`, "fecha"); }
      }
    }
    // Espaço no topo: o tier 1 comporta 4 + 6 × eco eventos por semestre. Faltando, a organizadora de tier 2 de maior
    // reputação (que não seja da região que já tem mais eventos de tier 1) recebe investimento e sobe.
    const t1n = orgs.filter(o => !o.closed && o.tier === "t1").reduce((a, o) => a + o.n, 0), cap = CAPS.t1;
    if (t1n + 1 < cap) {
      const byReg = {}; for (const o of orgs) if (!o.closed && o.tier === "t1") byReg[o.region] = (byReg[o.region] || 0) + o.n;
      const up = orgs.filter(o => !o.closed && o.tier === "t2" && o.rep >= 0.45).sort((a, b) => (byReg[a.region] || 0) - (byReg[b.region] || 0) || b.rep - a.rep || a.id.localeCompare(b.id))[0];
      if (up) raise(up, "recebe investimento");
    }
    // Espaço no meio: o tier 2 comporta 3 + 8 × eco eventos por semestre. Faltando, a organizadora de tier 3 de maior
    // reputação (preferindo a região com menos tier 2) sobe; sem nenhuma em tier 2 nem quem suba, nasce uma.
    const t2s = orgs.filter(o => !o.closed && o.tier === "t2");
    const evN = t => orgs.reduce((a, o) => a + (!o.closed && o.tier === t ? o.n : 0), 0);
    if (room("t2") && (evN("t2") < 2 || evN("t3") >= evN("t2") / 2)) {   // sem esvaziar a base
      const byReg = {}; for (const o of t2s) byReg[o.region] = (byReg[o.region] || 0) + o.n;
      const up = orgs.filter(o => !o.closed && o.tier === "t3").sort((a, b) => (byReg[a.region] || 0) - (byReg[b.region] || 0) || b.rep - a.rep || a.id.localeCompare(b.id))[0];
      if (up) raise(up, "recebe investimento");
    }
    // Organizadoras novas onde há dinheiro.
    for (const g of REGIONS) {
      const live = orgs.filter(o => !o.closed && o.region === g).length, want = Math.round(0.5 + 1.2 * Math.pow(R[g].din, 0.7));
      if (live >= want || rng() > 0.6) continue;
      const name = orgName(orgs, g), ev = t => orgs.filter(o => !o.closed && o.tier === t).reduce((a, o) => a + o.n, 0);
      // Região rica já começa no tier 2, desde que a base (tier 3) não esteja menor do que ele.
      const o = newOrgz(name, g, R[g].din > 4 && ev("t3") >= ev("t2") ? "t2" : "t3", st, rng() < 0.5 ? "dupla" : "suico"); orgs.push(o);
      mark(st, ctx, `Nova organizadora ${{ "Europa": "na Europa", "Américas": "nas Américas", "Ásia": "na Ásia" }[g]}: ${name} anuncia torneios de ${o.tier.replace("t", "tier ")}.`, "org");
    }
    // Estrutura mínima: pelo menos 2 organizadoras e 2 torneios por semestre em cada tier. Faltando no tier 1 ou 2, a melhor
    // do tier de baixo sobe (em cadeia); faltando no tier 3, nasce uma na região com menos organizadoras.
    const cntO = g => orgs.filter(o => !o.closed && o.region === g).length;
    for (const t of ["t1", "t2", "t3"]) {
      let guard = 0;
      while (liveT(t).length < TIER_MIN && guard++ < 5) {
        const low = t === "t3" ? null : bestOf(LV[LV.indexOf(t) - 1]);
        if (low) raise(low, "recebe investimento"); else born([...REGIONS].sort((a, b) => cntO(a) - cntO(b) || R[b].din - R[a].din)[0], t);
      }
      while (liveT(t).reduce((a, o) => a + o.n, 0) < TIER_MIN) bestOf(t).n++;
    }
  }
  // ---------- Fase 4: a "Valve" ----------
  // Decide três coisas, uma vez por semestre, e grava nas regras da temporada (st.rules) para o semestre seguinte:
  //   versão do jogo: CS 1.6 (MR15, pool fixa) → CS: Source → CS:GO (a pool passa a mudar) → CS2 (MR12), na ordem real e
  //   perto dos anos reais: gap é a distância real da versão anterior, em anos, e win quanto ela pode adiantar ou atrasar
  //   (sorteado a cada semestre, mais cedo com o público perto do teto). Cada versão tem um teto de público, e a troca
  //   encolhe ou aumenta o público na hora;
  //   Major: do CS: Source em diante, a chance de a Valve anunciar o primeiro cresce com o dinheiro do cenário; depois um por
  //   ano (2º semestre) e, maior, dois;
  //   caminho até o Major: "convite" (16 pelo ranking, grupos GSL), "minors" (classificatórios regionais para a fase de
  //   desafiantes e 8 lendas convidadas) e "rmr" (o formato de hoje: três fases suíças, vagas diretas da Valve por
  //   região e RMRs). O caminho muda por pressão: depois de cada Major, a região com menos vagas do que o tamanho dela
  //   justifica acumula pressão; passando de 1, a Valve muda o caminho (se o cenário já comporta o seguinte).
  const VERSIONS = [
    { id: "cs16", name: "CS 1.6", match: { half: 15 }, rotate: false, cap: 4 },
    { id: "css", name: "CS: Source", match: { half: 15 }, rotate: false, cap: 5.5, gap: 3.5, win: 1.5 },
    { id: "csgo", name: "CS:GO", match: { half: 15 }, rotate: true, cap: 9, gap: 8, win: 2 },
    { id: "cs2", name: "CS2", match: { half: 12 }, rotate: true, cap: 12, gap: 11, win: 2.5 }
  ];
  const verOf = id => VERSIONS.find(v => v.id === id) || VERSIONS[0];
  const PATHS = ["convite", "minors", "rmr"];
  const PATH_NAME = { convite: "convites pelo ranking", minors: "Minors regionais", rmr: "RMRs e vagas diretas por região" };
  const PATH_MIN = { convite: 0, minors: 48, rmr: 72 };   // equipes no circuito para o caminho caber
  // Formato do Major: cresce com o cenário, como na vida real, e nunca volta atrás. O caminho (acima) decide de onde vêm
  // as equipes; o formato, quantas são e como jogam.
  const MAJOR_FMTS = [
    { id: "m16g", name: "16 equipes (8 Lendas e 8 classificadas) em quatro grupos GSL e playoffs de 8", min: 0, eco: 0, fmt: { stages: [{ type: "gsl", n: 16, bo: 3, inv: 8 }], po: { n: 8, bo: 3, final: 3 } } },
    { id: "m16s", name: "16 equipes (8 Lendas e 8 classificadas) em suíço e playoffs de 8", min: 64, eco: 0.35, fmt: { stages: [{ type: "suico", n: 16, bo: "misto", inv: 8 }], po: { n: 8, bo: 3, final: 3 } } },
    { id: "m24", name: "24 equipes, com fase de desafiantes, fase de lendas (8 convidados) e playoffs de 8", min: 84, eco: 0.55,
      fmt: { stages: [{ type: "suico", n: 16, bo: "misto", inv: 0 }, { type: "suico", n: 16, bo: 3, inv: 8 }], po: { n: 8, bo: 3, final: 5 } } },
    { id: "m32", name: "32 equipes em três fases suíças e playoffs de 8", min: 104, eco: 0.75, fmt: null }   // o formato de hoje (rules.js: MAJOR_DEFAULT)
  ];
  const splitBy = (total, w, min) => {
    const sum = REGIONS.reduce((a, g) => a + w[g], 0) || 1, out = {};
    let used = 0;
    for (const g of REGIONS) { out[g] = Math.max(min, Math.floor(total * w[g] / sum)); used += out[g]; }
    for (const g of [...REGIONS].sort((a, b) => w[b] / sum * total - out[b] - (w[a] / sum * total - out[a]))) if (used < total) { out[g]++; used++; }
    while (used > total) { const g = [...REGIONS].sort((a, b) => out[b] - out[a])[0]; out[g]--; used--; }
    return out;
  };
  const initValve = () => ({ ver: "cs16", majors: 0, path: "convite", fmt: 0, press: { "Europa": 0, "Américas": 0, "Ásia": 0 }, hosts: [] });
  // Marcos do cenário (linha do tempo da tela Estado do cenário): também viram notícia.
  function mark(st, ctx, t, k = "info") { (st.scene.marcos = st.scene.marcos || []).push({ y: st.year, s: st.sem, t, k }); if (ctx) ctx.news(st, st.week, t, k === "fecha" ? "decline" : "info"); }
  function valve(st, db, ctx) {
    const S = st.scene, V = S.valve = S.valve || initValve(), say = t => mark(st, ctx, t, "valve");
    const rv = E.rngFrom(E.hashStr(`${st.seedBase}|${st.year}|${st.sem}|valve`)), d1 = rv(), d2 = rv(), d3 = rv();
    if (V.fixed) return;   // regras escolhidas pelo usuário ao começar: a Valve não mexe nelas
    const live = st.teams.map(id => db.teams[id]).filter(t => t && !t.disbanded), n = live.length;
    const cnt = Object.fromEntries(REGIONS.map(g => [g, live.filter(t => (t.home || t.region) === g).length]));
    // Pressão do Major que acabou de terminar: fatia de vagas contra fatia de equipes, por região.
    const major = st.events.find(e => e.tier === "major" && e.status === "done");
    if (major && major.teams && major.teams.length) {
      for (const g of REGIONS) {
        const fair = cnt[g] / (n || 1), got = major.teams.filter(id => db.teams[id] && (db.teams[id].home || db.teams[id].region) === g).length / major.teams.length;
        V.press[g] = +(V.press[g] * 0.7 + Math.max(0, fair - got) * 5).toFixed(2);
      }
      V.hosts.push(major.host);
    }
    // Caminho até o Major
    const worst = [...REGIONS].sort((a, b) => V.press[b] - V.press[a])[0], next = PATHS[PATHS.indexOf(V.path) + 1];
    if (V.majors && V.press[worst] >= 1 && next && n >= PATH_MIN[next]) {
      V.path = next; V.press = Object.fromEntries(REGIONS.map(g => [g, 0]));
      say(`A Valve muda o caminho até o Major depois das reclamações ${worst === "Américas" ? "das" : "da"} ${worst}: agora são ${PATH_NAME[next]}.`);
      if (next === "rmr") st.majorSlots = { s3: splitBy(8, cnt, 1), s2: splitBy(8, cnt, 1) };   // primeiras vagas diretas: pelo tamanho das regiões
    }
    // Quantos Majors
    // O primeiro é sorteado a cada semestre: chance de 0 com eco 0,12 a 45% com eco 0,37, vezes o interesse da Valve nesta
    // semente (0,6 a 1,4). O segundo pede um eco que varia com a semente (0,45 a 0,65) e sai em 1 de cada 3 semestres.
    const p1 = (0.6 + 0.8 * luck(st, "major")) * 0.45 * clamp((S.eco - 0.12) / 0.25, 0, 1);
    const want = !V.majors ? (V.ver !== "cs16" && n >= 44 && d1 < p1 ? 1 : 0) : V.majors === 1 && n >= 64 && S.eco >= 0.45 + 0.2 * luck(st, "major2") && d2 < 1 / 3 ? 2 : V.majors;
    if (want > V.majors) {
      say(V.majors ? `A Valve anuncia dois Majors por ano a partir do ano que vem: o cenário cresceu o bastante.` : `A Valve patrocina o primeiro Major de CS: ${st.sem === 2 ? "no 2º semestre do ano que vem" : "no fim do próximo semestre"}, com ${PATH_NAME[V.path]}.`);
      V.majors = want;
    }
    // Formato do Major (só cresce)
    if (V.majors) {
      const fi = MAJOR_FMTS.reduce((b, f, i) => n >= f.min && S.eco >= f.eco * (0.85 + 0.3 * luck(st, f.id)) ? i : b, 0);
      if (fi > (V.fmt || 0)) {
        V.fmt = fi; say(`A Valve aumenta o Major: ${MAJOR_FMTS[fi].name}.`);
        // Formato de hoje: vagas diretas por região (Stages 2 e 3); as primeiras saem do tamanho das regiões.
        if (!MAJOR_FMTS[fi].fmt && !st.majorSlots) st.majorSlots = { s3: splitBy(8, cnt, 1), s2: splitBy(8, cnt, 1) };
      }
    }
    // Versão do jogo
    const vi = Math.max(0, VERSIONS.findIndex(x => x.id === V.ver)), nv = VERSIONS[vi + 1], age = st.year + (st.sem - 1) / 2 - (V.since ?? S.start);
    if (nv) {
      const full = REGIONS.reduce((a, g) => a + S.regions[g].pub, 0) / 3 / verOf(V.ver).cap;
      if (d3 < (age - (nv.gap - nv.win)) / (2 * nv.win) * (0.6 + 0.6 * clamp(full, 0, 1))) launch(st, ctx, nv);
    }
    const t4b = V.t4 || 0;
    applyValve(st, cnt);
    if ((V.t4 || 0) > t4b && t4b) say(`A Ascend abre mais uma etapa no tier 4: agora são ${V.t4} por semestre${V.t4 >= 7 ? ", uma em cada bloco do calendário" : ""}.`);
  }
  // Troca de versão: a recepção do jogo novo muda o público de cada região na hora (de -15% a +15%, com até 4 pontos de
  // diferença entre regiões) e metade disso no dinheiro. O teto maior da versão nova vale dali em diante.
  function launch(st, ctx, nv) {
    const S = st.scene, V = S.valve, r = E.rngFrom(E.hashStr(`${st.seedBase}|recepcao|${nv.id}`)), base = (r() - 0.5) * 0.3;
    const before = REGIONS.reduce((a, g) => a + S.regions[g].pub, 0);
    for (const g of REGIONS) {
      const x = S.regions[g], k = base + (r() - 0.5) * 0.08;
      x.pub = +(x.pub * (1 + k)).toFixed(4); x.din = +(x.din * (1 + k / 2)).toFixed(4);
    }
    const pc = Math.round(100 * (REGIONS.reduce((a, g) => a + S.regions[g].pub, 0) / before - 1));
    V.ver = nv.id; V.since = st.year + (st.sem - 1) / 2 + 0.5; V.recep = { ...(V.recep || {}), [nv.id]: pc };
    const how = pc <= -2 ? `parte do público não troca de jogo e o cenário encolhe ${-pc}%` : pc >= 2 ? `gente nova chega com o jogo e o cenário cresce ${pc}%` : "o público quase todo muda junto e o cenário fica do mesmo tamanho";
    mark(st, ctx, `Sai o ${nv.name}: ${how}. ${nv.match.half === 12 ? "As partidas passam a MR12" : nv.id === "css" ? "A Valve vai mexer na pool de mapas" : nv.id === "cs2" ? "A troca de mapas depois de cada Major passa a ser votada pelas equipes" : "A pool de mapas continua a mesma por enquanto"}.`, "valve");
  }
  // Pool de mapas do cenário do zero, decidida pela Valve na virada do semestre (CSSeason.endSemester chama):
  //   CS 1.6: pool fixa, o big 5;
  //   chegada do CS: Source: a Valve troca 1 ou 2 mapas, mantendo 5;
  //   depois de cada Major: sai um mapa e entra um candidato. Sai por sorteio, com mais chance para o menos jogado do
  //   semestre e para os abaixo da mediana, nunca o que acabou de entrar; entra um dos mapas que a época permite (mapsAt),
  //   com mais chance para quem nunca esteve na pool, fora os 2 últimos que saíram;
  //   CS:GO: nos dois primeiros Majors a pool cresce (entra um mapa e nenhum sai) até 7;
  //   CS2: a troca depois de cada Major vira a votação das equipes do cenário atual (CSSeason.rotateMaps), com os
  //   candidatos da época.
  // Devolve null (nada muda), { vote: true } (CS2: votação) ou { pool, out, in, why } com a pool nova.
  function rotatePool(st, count, py, ps, hadMajor) {
    const V = st.scene.valve, ver = V.ver, pool = (st.pool || POOL).slice(), t = py + (ps - 1) / 2;
    const rng = E.rngFrom(E.hashStr(`${st.seedBase}|${py}|${ps}|pool-z`));
    const seen = V.mapsSeen = V.mapsSeen || [...new Set(pool)];
    const cands = ex => mapsAt(t + 0.5, ver).filter(m => !pool.includes(m) && !ex.includes(m) && !(V.recentOut || []).includes(m));   // quem saiu nas 2 últimas trocas espera
    const pickIn = ex => { const c = cands(ex); if (!c.length) return null; const w = c.map(m => seen.includes(m) ? 1 : 1.5), tot = w.reduce((a, b) => a + b, 0); let x = rng() * tot; for (let i = 0; i < c.length; i++) if ((x -= w[i]) < 0) return c[i]; return c[c.length - 1]; };
    const pickOut = (ex) => {
      const c = pool.filter(m => !ex.includes(m)), n = m => count[m] || 0, sorted = c.slice().sort((a, b) => n(a) - n(b)), med = n(sorted[Math.floor(sorted.length / 2)]);
      const w = c.map(m => 1 + (m === sorted[0] ? 2 : 0) + (n(m) < med ? 0.5 : 0) + (mapsAt(t + 0.5, ver).includes(m) ? 0 : 50)), tot = w.reduce((a, b) => a + b, 0);
      let x = rng() * tot; for (let i = 0; i < c.length; i++) if ((x -= w[i]) < 0) return c[i]; return c[c.length - 1];
    };
    const done = (np, outs, ins, why) => { for (const m of ins) if (!seen.includes(m)) seen.push(m); V.lastIn = ins.slice(); V.recentOut = outs.concat(V.recentOut || []).slice(0, 2); V.poolVer = ver; return { pool: np, out: outs, in: ins, why }; };
    if (V.poolVer == null) V.poolVer = ver;   // save de antes desta regra: segue daqui
    if (V.poolVer !== ver) {
      // Versão nova: sai da pool o mapa que não existe nela (o Prodigy e o Forge não foram para o CS:GO). No CS: Source, a
      // Valve ainda troca 1 ou 2 mapas; o CS:GO e o CS2 chegam com a pool que estava.
      const outs = [], ins = [], gone = pool.filter(m => !mapsAt(t + 0.5, ver).includes(m));
      for (const out of gone) { const inn = pickIn(ins); if (!inn) break; outs.push(out); ins.push(inn); pool[pool.indexOf(out)] = inn; }
      if (ver !== "css") return outs.length ? done(pool, outs, ins, `chegada do ${verOf(ver).name}`) : (V.poolVer = ver, null);
      const k = rng() < 0.5 ? 1 : 2;
      for (let i = 0; i < k; i++) { const inn = pickIn(ins); if (!inn) break; const out = pickOut(outs.concat(ins, V.lastIn || [])); outs.push(out); ins.push(inn); pool[pool.indexOf(out)] = inn; }
      return outs.length ? done(pool, outs, ins, "chegada do CS: Source") : (V.poolVer = ver, null);
    }
    if (!hadMajor || ver === "cs16") return null;
    if (ver === "cs2") return { vote: true };
    if (ver === "csgo" && pool.length < 7) { const inn = pickIn([]); return inn ? done(pool.concat(inn), [], [inn], "a pool cresce") : null; }
    const out = pickOut(V.lastIn || []), inn = pickIn([out]);
    if (!inn) return null;
    pool[pool.indexOf(out)] = inn;
    return done(pool, [out], [inn], "rotação depois do Major");
  }
  // Candidatos da votação do CS2 no cenário do zero: dois dos mapas que a época permite, fora da pool.
  function voteCands(st, py, ps) {
    const V = st.scene.valve, t = py + (ps - 1) / 2, pool = st.pool || POOL;
    if (V.ver !== "cs2" || !(st.events || []).some(e => e.tier === "major")) return [];   // só no semestre com Major
    return mapsAt(t + 0.5, "cs2").filter(m => !pool.includes(m)).sort((a, b) => E.hashStr(`${st.seedBase}|${py}|${ps}|rot-cand|${a}`) - E.hashStr(`${st.seedBase}|${py}|${ps}|rot-cand|${b}`)).slice(0, 2);
  }
  // Grava nas regras da temporada o que a Valve decidiu (objeto novo: as regras normalizadas ficam em cache por objeto).
  function applyValve(st, cnt) {
    const V = st.scene.valve, ver = verOf(V.ver), r = JSON.parse(JSON.stringify(st.rules || startRules()));
    r.match = { ...(r.match || {}), ...ver.match };
    r.maps = { ...(r.maps || {}), rotate: false };   // a pool do cenário do zero é decidida aqui (rotatePool), não pela rotação do cenário atual
    // Ranking com memória de 12 meses (com 6, um semestre ruim de um elenco do topo o jogava para fora do top 20).
    r.world = { ...(r.world || {}), rankWindow: 52 };
    if (r.world.meta == null) r.world.meta = true;   // temporada começada antes de existir o meta
    // Tier 4: a Ascend, única organizadora desde o começo (quem está fora dos tiers 1 a 3 no bloco). Começa com 2 etapas
    // por semestre e vai fechando os blocos do calendário: mais uma a cada 2 anos (ou uma a cada 8 equipes acima de 40, o
    // que for maior), até as 7. Nunca diminui.
    const nT = REGIONS.reduce((a, g) => a + (cnt[g] || 0), 0), yrs = st.year - (st.scene.start || st.year);
    V.t4 = Math.max(V.t4 || 0, Math.min(7, Math.max(2 + Math.floor(yrs / 2), Math.floor((nT - 40) / 8))));
    r.calendar = { ...(r.calendar || {}), majors: V.majors, t4: V.t4 };
    r.formats = { ...(r.formats || {}) };
    const mf = MAJOR_FMTS[V.fmt || 0].fmt;
    if (mf) r.formats.major = mf; else delete r.formats.major;
    // Lendas (as 8 dos playoffs do Major anterior entram direto) em todos os formatos menos o de 32, que tem vagas por região.
    r.major = { rmr: V.path !== "convite", legends: !!mf, slots: splitBy(16, cnt, 2) };
    st.rules = r;
  }
  // Quem organiza o Major: a organizadora de tier 1 de maior reputação, evitando a região do Major anterior.
  function majorHost(st) {
    const V = st.scene.valve || initValve(), orgs = (st.scene.orgs || []).filter(o => !o.closed && o.tier === "t1").sort((a, b) => b.rep - a.rep || a.id.localeCompare(b.id));
    const last = V.hosts[V.hosts.length - 1];
    return orgs.find(o => o.region !== last) || orgs[0] || { name: "Valve", region: "Europa" };
  }
  // Nome livre da lista da região; acabando a lista, os nomes voltam com número ("Dragon LAN II").
  function orgName(orgs, g) {
    for (let k = 0; ; k++) for (const base of ORG_NAMES[g]) { const n = k ? `${base} ${["", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][k] || k + 1}` : base; if (!orgs.some(o => o.id === n)) return n; }
  }
  // Uma vez por semestre, na última semana (antes de a janela abrir): economia, depois organizadoras.
  function update(st, db, ctx) {
    if (!st.scene) return;
    const rng = E.rngFrom(E.hashStr(`${st.seedBase}|${st.year}|${st.sem}|cenario`));
    economy(st, db, ctx, rng);
    openNews(st, ctx);
    organizers(st, db, ctx, rng);
    valve(st, db, ctx);
    const R = st.scene.regions;
    (st.scene.hist = st.scene.hist || []).push({ y: st.year, s: st.sem, eco: st.scene.eco, orgs: st.scene.orgs.filter(o => !o.closed).length,
      ver: st.scene.valve.ver, majors: st.scene.valve.majors, path: st.scene.valve.path, fmt: st.scene.valve.fmt || 0,
      regions: Object.fromEntries(REGIONS.map(g => [g, { pub: R[g].pub, din: R[g].din, base: R[g].base, prof: R[g].prof, rel: R[g].rel, open: st.scene.open[g],
        teams: st.teams.filter(id => db.teams[id] && (db.teams[id].home || db.teams[id].region) === g).length }])) });
  }
  // Notícia da abertura do mercado de cada região: quando a equipe típica dela (CSMarket.hireScope, sorteio do meio)
  // passa a poder contratar de outro país da mesma língua, da sub-região, da região inteira e do mundo. Só anuncia uma vez cada passo.
  function openNews(st, ctx) {
    const S = st.scene; if (!S.open) return;
    const TH = [0.6, 0.8, 1, 1.2];
    if (S.openNews && !S.openNewsV) for (const g of REGIONS) if (S.openNews[g] >= 2) S.openNews[g]++;   // save com 3 passos: entrou o da sub-região
    S.openNewsV = 2;
    if (!S.openNews) { S.openNews = {}; if (st.year > (S.start || st.year)) for (const g of REGIONS) S.openNews[g] = TH.filter(x => (S.open[g] || 0) >= x).length; }   // save antigo: não anuncia o passado
    const ON = S.openNews;
    const TXT = ["passam a contratar jogadores de outros países que falam a mesma língua", "passam a contratar de toda a sub-região", "passam a contratar de toda a região", "passam a contratar do mundo inteiro: o inglês vira a língua de muitos elencos"];
    for (const g of REGIONS) {
      const lv = TH.filter(x => (S.open[g] || 0) >= x).length;
      if (lv > (ON[g] || 0)) { ON[g] = lv; mark(st, ctx, `Mercado ${({ "Europa": "na Europa", "Américas": "nas Américas", "Ásia": "na Ásia" })[g]}: as equipes ${TXT[lv - 1]}.`, "info"); }
    }
  }
  // Calendário do semestre a partir das organizadoras: [{ org, tier }] por tier, no máximo 7 de cada (um por bloco).
  // Calendário do semestre: [{ o, reg }] por tier, até 14 (dois por bloco: eventos simultâneos). reg = região de um
  // evento regional (só equipes da região). O primeiro evento de uma organizadora de tier 1 é sempre internacional; os
  // outros são regionais com chance de 25% (tier 1), 50% (tier 2) e 65% (tier 3), e de 90% enquanto o circuito tem
  // menos de 56 equipes (com poucas equipes não há o que dividir).
  function plan(st) {
    const orgs = (st.scene.orgs = st.scene.orgs || initOrgs(st)).filter(o => !o.closed);
    const out = { t1: [], t2: [], t3: [] }, r = E.rngFrom(E.hashStr(`${st.seedBase}|${st.year}|${st.sem}|plano`)), big = st.teams.length >= 56;
    for (const o of [...orgs].sort((a, b) => b.rep - a.rep || a.id.localeCompare(b.id))) for (let i = 0; i < o.n; i++) {
      const p = { t1: 0.25, t2: 0.5, t3: 0.65 }[o.tier], reg = (o.tier !== "t1" || i > 0) && r() < (big ? p : 0.1) ? o.region : null;
      if (out[o.tier].length < 14) out[o.tier].push({ o, reg });
    }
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
  // ---------- Fase 5: métricas para a tela Estado do cenário ----------
  // Tudo sai do que já está salvo: st.scene (economia, organizadoras, Valve, histórico e marcos) e st.history (campeões
  // de cada semestre e o ranking do fim dele).
  function metrics(st, db) {
    const S = st.scene, V = S.valve || initValve(), H = S.hist || [], hist = st.history || [];
    const regOf = id => { const t = db.teams[id]; return t ? (t.home || t.region) : null; };
    const tn = id => (db.teams[id] && db.teams[id].name) || id, NA = { "Europa": "da Europa", "Américas": "das Américas", "Ásia": "da Ásia" };
    const live = st.teams.map(id => db.teams[id]).filter(t => t && !t.disbanded);
    const titles = []; // { y, s, tier, winner, name, zebra }
    hist.forEach((h, i) => {
      const prev = i ? new Set((hist[i - 1].ranking || []).slice(0, 8).map(x => x.id)) : null;
      for (const c of h.champions || []) if (c.tier === "t1" || c.tier === "major") titles.push({ y: h.y, s: h.s, tier: c.tier, winner: c.winner, name: c.name, zebra: !!prev && c.tier === "t1" && !prev.has(c.winner) });
    });
    const regions = REGIONS.map(g => ({ g, teams: live.filter(t => (t.home || t.region) === g).length, ...S.regions[g],
      t1: titles.filter(x => x.tier === "t1" && regOf(x.winner) === g).length, majors: titles.filter(x => x.tier === "major" && regOf(x.winner) === g).length }));
    // Elencos de hoje: um país (4 ou 5 titulares dele), vários países da mesma região ou gente de outra região.
    const mix = REGIONS.map(g => { const o = { g, nac: 0, reg: 0, intl: 0, n: 0 }; for (const t of live.filter(t => (t.home || t.region) === g && t.players.length >= 5)) { const c = {}; let out = 0; for (const id of t.players.slice(0, 5)) { const p = db.players[id], cc = p && p.country; c[cc] = (c[cc] || 0) + 1; if (!Y.ORIGINS[g][cc]) out++; } o.n++; o[Math.max(...Object.values(c)) >= 4 ? "nac" : out ? "intl" : "reg"]++; } return o; });
    const years = [...new Set(hist.map(h => h.y))].map(y => {
      const t1 = titles.filter(x => x.y === y && x.tier === "t1"), by = {};
      t1.forEach(x => by[x.winner] = (by[x.winner] || 0) + 1);
      const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
      return { y, t1: t1.length, distinct: Object.keys(by).length, top: top ? top[0] : null, topN: top ? top[1] : 0, zebras: t1.filter(x => x.zebra).length,
        byReg: Object.fromEntries(REGIONS.map(g => [g, t1.filter(x => regOf(x.winner) === g).length])),
        majors: titles.filter(x => x.y === y && x.tier === "major").map(x => ({ name: x.name, winner: x.winner, s: x.s })) };
    });
    // Dinastias: semestres seguidos com título de tier 1 ou Major.
    const sems = hist.map(h => `${h.y}.${h.s}`), runs = [];
    for (const id of new Set(titles.map(x => x.winner))) {
      let cur = null;
      sems.forEach((k, i) => {
        const won = titles.filter(x => `${x.y}.${x.s}` === k && x.winner === id);
        if (won.length) { const at = { y: hist[i].y, s: hist[i].s }; if (!cur) cur = { id, from: at, to: at, sems: 0, t1: 0, majors: 0 }; cur.to = at; cur.sems++; cur.t1 += won.filter(x => x.tier === "t1").length; cur.majors += won.filter(x => x.tier === "major").length; }
        else if (cur) { if (cur.sems >= 3) runs.push(cur); cur = null; }
      });
      if (cur && cur.sems >= 3) runs.push(cur);
    }
    runs.sort((a, b) => b.sems - a.sems || (b.t1 + 3 * b.majors) - (a.t1 + 3 * a.majors));
    const firsts = [];
    for (const g of REGIONS) { const f = titles.find(x => x.tier === "t1" && regOf(x.winner) === g); if (f) firsts.push({ y: f.y, s: f.s, t: `Primeiro título de tier 1 ${NA[g]}: ${tn(f.winner)}, no ${f.name}.`, team: f.winner }); }
    const fm = titles.find(x => x.tier === "major"); if (fm) firsts.push({ y: fm.y, s: fm.s, t: `${tn(fm.winner)} ganha o primeiro Major, o ${fm.name}.`, team: fm.winner });
    const timeline = [...(S.marcos || []).map(m => ({ ...m })), ...firsts.map(f => ({ ...f, k: "marco" }))].sort((a, b) => a.y - b.y || a.s - b.s);
    const allT1 = titles.filter(x => x.tier === "t1"), byTeam = {};
    allT1.forEach(x => byTeam[x.winner] = (byTeam[x.winner] || 0) + 1);
    const top5 = Object.values(byTeam).sort((a, b) => b - a).slice(0, 5).reduce((a, b) => a + b, 0);
    return {
      start: S.start, y: st.year, s: st.sem, eco: S.eco, teams: live.length, orgs: (S.orgs || []).filter(o => !o.closed).length,
      ver: verOf(V.ver).name, majors: V.majors, path: PATH_NAME[V.path], fmt: V.majors ? MAJOR_FMTS[V.fmt || 0].name : null,
      majorsPlayed: titles.filter(x => x.tier === "major").length, t1Played: allT1.length, champs: Object.keys(byTeam).length, top5Share: allT1.length ? top5 / allT1.length : 0,
      regions, mix, years, runs: runs.slice(0, 6), timeline,
      series: H.map(h => ({ k: `${h.y}.${h.s}`, y: h.y, s: h.s, eco: h.eco, orgs: h.orgs, r: h.regions }))
    };
  }
  return { rotatePool, voteCands, mapsAt, MAP_ERA, metrics, mark, openOf, catalogOf, START, LEVEL, POOL, PRIZE, VERSIONS, PATHS, PATH_NAME, MAJOR_FMTS, REGIONS, buildZero, initScene, startRules, update, plan, orgFmt, economy, organizers, valve, launch, majorHost };
})();
if (typeof module !== "undefined") module.exports = CSScene;
