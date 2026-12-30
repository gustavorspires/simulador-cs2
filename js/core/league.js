// Cenário franquia: ligas com vagas fixas e um VPC (Valve Professional Circuit, a segunda divisão) por região. Aqui ficam as tabelas do cenário e a transformação
// da base. Puro: funciona no navegador (CSLeague) e no Node (module.exports).
const CSLeague = (() => {
  const MK = (typeof CSMarket !== "undefined") ? CSMarket : require("./market.js");   // os países vêm de MK.setCountries
  const RU = (typeof CSRules !== "undefined") ? CSRules : require("./rules.js");
  const E = () => (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  // VRS e temporada carregam depois deste módulo (ver js/boot.js): a referência só é pedida na hora de usar.
  const SS = () => (typeof CSSeason !== "undefined") ? CSSeason : require("./season.js");
  const ACm = () => typeof CSAcademy !== "undefined" ? CSAcademy : require("./academy.js");   // academias (carrega depois)
  const vrs = (st, id) => ((typeof CSVrs !== "undefined") ? CSVrs : require("./vrs.js")).pts(st, id);
  // Ligas: sigla (name, o que listas e tabelas mostram), nome completo (full), região, número de vagas e residentes
  // (lista de países; "eu" e "apac" são regras, ver leagueOfCountry).
  const LEAGUES = {
    eu: { name: "EPL", full: "European Premier League", region: "Europa", slots: 10, res: "eu" },
    ru: { name: "VLCS", full: "Vysshaya Liga po Counter-Strike", region: "Europa", slots: 8, res: ["RU"] },
    cei: { name: "SPL", full: "SND Premier-liha", region: "Europa", slots: 6, res: ["UA", "KZ", "BY", "UZ", "KG", "TJ", "TM", "AM", "GE", "AZ", "MD"] },
    nor: { name: "NMCS", full: "Nordiska Mästerskapsserien i Counter-Strike", region: "Europa", slots: 8, res: ["DK", "SE", "NO", "FI", "IS"] },
    br: { name: "CBCS", full: "Campeonato Brasileiro de Counter-Strike", region: "Américas", slots: 8, res: ["BR"] },
    lat: { name: "LLCS", full: "Liga Latinoamericana de Counter-Strike", region: "Américas", slots: 6, res: ["AR", "CL", "UY", "MX", "PE", "CO", "VE", "EC", "BO", "PY", "GT", "CR"] },
    na: { name: "CSPL", full: "Counter-Strike Professional League", region: "Américas", slots: 8, res: ["US", "CA"] },
    // Pirâmide: a CBCS fundida (CBCS + LLCS) e a CSPL com o México e a América Central. As chaves br, lat e na ficam para
    // os saves do layout clássico.
    sa: { name: "CBCS", full: "Campeonato Brasileiro de Counter-Strike", region: "Américas", slots: 10, res: ["BR", "AR", "CL", "UY", "PY", "BO", "PE", "CO", "VE", "EC"] },
    nam: { name: "CSPL", full: "Counter-Strike Professional League", region: "Américas", slots: 8, res: ["US", "CA", "MX", "GT", "BZ", "HN", "SV", "NI", "CR", "PA", "CU", "DO", "PR", "JM"] },
    apac: { name: "PPL", full: "Pacific Professional League", region: "Ásia", slots: 8, res: "apac" }
  };
  // Copa do turno de cada liga, no idioma da região.
  const CUP_NAME = { eu: "EPL Cup", ru: "Kubok VLCS", cei: "Kubok SPL", nor: "NMCS-cupen", br: "Copa CBCS", lat: "Copa LLCS", na: "CSPL Cup", sa: "Copa CBCS", nam: "CSPL Cup", apac: "PPL Cup" };
  // Pools do VPC (Valve Professional Circuit, a segunda divisão) e as ligas que cada um alimenta. No clássico, o CIS alimenta
  // VLCS e SPL e o LatAm alimenta CBCS e LLCS; na pirâmide, cada liga tem o seu (chave igual à da liga).
  const VPC = r => ({ name: `VPC ${r}`, full: `Valve Professional Circuit - ${r}` });
  const POOLS = {
    eu: { ...VPC("Europe"), feeds: ["eu"] },
    ruc: { ...VPC("CIS"), feeds: ["ru", "cei"] },
    ru: { ...VPC("Russia"), feeds: ["ru"] },
    cei: { ...VPC("CIS"), feeds: ["cei"] },
    nor: { ...VPC("Nordic"), feeds: ["nor"] },
    brl: { ...VPC("LatAm"), feeds: ["br", "lat"] },
    sa: { ...VPC("South America"), feeds: ["sa"] },
    na: { ...VPC("North America"), feeds: ["na"] },
    nam: { ...VPC("North America"), feeds: ["nam"] },
    apac: { ...VPC("APAC"), feeds: ["apac"] }
  };
  // Layouts: as ligas e os pools de cada um, na ordem das tabelas. Temporada nova é "piramide"; save sem st.fr.layout é
  // "classico" (8 ligas, VPCs compartilhados). opts.layout = "classico" fica como opção interna, para os testes.
  const LAYOUTS = { classico: ["eu", "ru", "cei", "nor", "br", "lat", "na", "apac"], piramide: ["eu", "ru", "cei", "nor", "sa", "nam", "apac"] };
  const POOL_KEYS = { classico: ["eu", "ruc", "nor", "brl", "na", "apac"], piramide: ["eu", "ru", "cei", "nor", "sa", "nam", "apac"] };
  const pyr = st => !!(st && st.fr && st.fr.layout === "piramide");
  // Layout de um save (st) ou pelo nome; sem nada, o clássico.
  const layoutOf = x => typeof x === "string" ? (LAYOUTS[x] ? x : "classico") : pyr(x) ? "piramide" : "classico";
  // Ligas ativas: as de st.fr.lg, na ordem de LEAGUES (no clássico, a ordem de sempre). Sem save, as do layout.
  function lgs(x) { return x && x.fr && x.fr.lg ? Object.keys(LEAGUES).filter(lg => x.fr.lg[lg]) : LAYOUTS[layoutOf(x)]; }
  // Pools ativos: os de st.fr.pools, na ordem de POOLS. Sem save, os do layout.
  function pools(x) { return x && x.fr && x.fr.pools ? Object.keys(POOLS).filter(k => x.fr.pools[k]) : POOL_KEYS[layoutOf(x)]; }
  const FOUNDING = {
    eu: ["mouz", "vit", "aur", "flc", "fut", "g2", "ef", "big", "sin", "jjh"],
    ru: ["spr", "gmb", "nmg", "win", "f3", "hotu", "vp", "k27"],
    cei: ["navi", "fnc", "b8", "ic", "depo", "passion-ua"],
    nor: ["ast", "nip", "her", "100t", "north", "fks", "mtz", "eye"],
    br: ["fur", "lgc", "mibr", "ddl", "imp", "pain", "loud", "gal"],
    lat: ["9z", "bst", "shd", "isu", "kru-esports", "leviatan"],
    na: ["tl", "m80", "nrg", "tsm", "eg", "faze", "complexity", "wc"],
    apac: ["mglz", "fly", "cw", "lvg", "tyl", "prx", "secret", "huns"]
  };
  // Orgs do VPC, pela liga que cada uma disputa.
  const BY_LEAGUE = {
    eu: ["gl", "lg", "nv", "sgl", "ill", "phn", "saw", "unt", "koi", "og"],
    ru: ["nms", "mgc", "forze", "nt"],
    cei: ["monte", "hellraisers", "avangar", "k23"],
    nor: ["all", "ence", "havu", "ecs", "cphw", "apeks", "gods", "sk-gaming", "sashi", "00nation"],
    br: ["vks", "fla", "red-canids", "flx", "oddik"],
    lat: ["bh"],
    na: ["nouns", "c9", "pa", "elv"],
    apac: ["ra", "chf", "rng", "ae", "vg", "t1"]
  };
  const ASCEND = Object.fromEntries(Object.entries(BY_LEAGUE).flatMap(([lg, ids]) => ids.map(id => [id, lg])));
  const RENAMES = { f3: ["PARIVISION", "PARI"], win: ["1win", "1WIN"], gods: ["BC.Game", "BCG"], gmb: ["BetBoom Team", "BB"] };
  const MOVES = { faze: "Américas", depo: "Europa", sashi: "Europa" };
  // Orgs novas, sem elenco: [nome, tag, país, cor].
  const NEW_ORGS = {
    hellraisers: ["HellRaisers", "HR", "UA", "#c8102e"],
    avangar: ["AVANGAR", "AVG", "KZ", "#00a3c4"],
    k23: ["K23", "K23", "KZ", "#e0a100"],
    "00nation": ["00 Nation", "00N", "SE", "#3a3a8c"]
  };
  const BY_REGION = { classico: { "Europa": "eu", "Américas": "na", "Ásia": "apac" }, piramide: { "Europa": "eu", "Américas": "nam", "Ásia": "apac" } };

  // Liga de um país, ou null, entre as ligas do layout (x: o save ou o nome do layout; sem nada, o clássico). As listas
  // vêm antes das regras da Europeia e da Ásia-Pacífico.
  function leagueOfCountry(cc, x) {
    if (!cc) return null;
    const lg = lgs(x).find(k => Array.isArray(LEAGUES[k].res) && LEAGUES[k].res.includes(cc));
    if (lg) return lg;
    const big = MK.bigOf(cc);
    return big === "Europa" ? "eu" : big === "Ásia" ? "apac" : null;
  }
  // Regra geral, para org fora das tabelas: país da org, país de 3 ou mais titulares e, por fim, a região.
  function homeLeague(db, t, x) {
    const own = leagueOfCountry(t.country || (t.recruit && t.recruit.pref && t.recruit.pref[0]), x);
    if (own) return own;
    const n = {};
    for (const id of (t.players || []).slice(0, 5)) { const p = db.players[id]; if (p && p.country) n[p.country] = (n[p.country] || 0) + 1; }
    const cc = Object.keys(n).find(c => n[c] >= 3);
    return leagueOfCountry(cc, x) || BY_REGION[layoutOf(x)][t.region] || "eu";
  }
  // ---------- Pirâmide: fundação pela lista do usuário ----------
  // Corte final da planilha "Pirâmide: organizações por liga" (docs/superpowers/specs/2026-12-29-piramide-lista.json):
  // franquia, VPC e fila de cada liga, como [nome, país da org]. A ordem do VPC e da fila é a da planilha.
  const PYRAMID = {
    eu: {
      franquia: [["MOUZ", "DE"], ["Team Vitality", "FR"], ["Aurora", "RS"], ["Falcons", "SA"], ["FUT Esports", "TR"], ["G2 Esports", "DE"], ["BIG", "DE"], ["Eternal Fire", "TR"], ["SINNERS", "CZ"], ["Luminosity", "CA"]],
      vpc: [["Sangal", "TR"], ["Envy", "US"], ["GamerLegion", "DE"], ["SAW", "PT"], ["Phantom", null], ["UNiTY", null], ["OG", "MT"], ["KOI", "ES"]],
      fila: [["BBL Esports", "TR"], ["Betclic Apogee", "FR"], ["Nexus Gaming", "RO"], ["Rebels Gaming", "ES"], ["9INE", "PL"], ["GenOne", "FR"], ["Fire Flux", "TR"], ["Budapest Honvéd", "HU"], ["Illuminar Gaming", "PL"], ["Partizan", "RS"], ["Sprout", "DE"], ["Into the Breach", "GB"], ["Permitta", "PL"], ["Dynamo Eclot", "CZ"], ["ATK", "ZA"]]
    },
    ru: {
      franquia: [["BetBoom Team", "RU"], ["Team Spirit", "RU"], ["Nemiga", "BY"], ["1win", "RU"], ["PARIVISION", "RU"], ["HOTU", "RU"], ["Virtus.pro", "RU"], ["K27", "RU"]],
      vpc: [["magic", "RU"], ["Nemesis", "RU"], ["forZe", "RU"], ["Nuclear TigeRES", "RU"], ["LUNTIKI", "RU"], ["INFINITE", "RU"], ["CYBERSHOKE Esports", "RU"], ["QUAZAR", "RU"]],
      fila: [["Lazer Cats", "RU"], ["BAKS", "RU"], ["Lunacy", "RU"], ["DONSTU", "RU"], ["AMKAL", "RU"]]
    },
    cei: {
      franquia: [["Natus Vincere", "UA"], ["fnatic", "GB"], ["B8", "UA"], ["Inner Circle", "UA"], ["DEPO", "UZ"], ["Passion UA", "UA"]],
      vpc: [["WBT", "UA"], ["Omega", "KZ"], ["ZOTIX", "UA"], ["SNITKO Esports", "UA"], ["Monte", "UA"], ["HellRaisers", "UA"], ["AVANGAR", "KZ"], ["K23", "KZ"]],
      fila: [["BASEMENT BOYS", "UA"], ["KLG", "UA"], ["The Golden Horde", "KZ"], ["ALTAY", "KZ"]]
    },
    nor: {
      franquia: [["Ninjas in Pyjamas", "SE"], ["Astralis", "DK"], ["100 Thieves", "US"], ["HEROIC", "DK"], ["Metizport", "SE"], ["FOKUS", null], ["EYEBALLERS", "SE"], ["North", "DK"]],
      vpc: [["Alliance", "SE"], ["BC.Game", null], ["Sashi", "DK"], ["ENCE", "FI"], ["HAVU", "FI"], ["Apeks", "NO"], ["ECSTATIC", "DK"], ["Copenhagen Wolves", "DK"]],
      fila: [["STATE", "DK"], ["Johnny Speeds", "SE"], ["Spectre", "DK"], ["MASONIC", "DK"], ["KUUSAMO", "FI"], ["00 Nation", "NO"], ["JANO Esports", "FI"], ["Tricked Esport", "DK"], ["SK Gaming", "DE"]]
    },
    sa: {
      franquia: [["FURIA", "BR"], ["Legacy", "BR"], ["MIBR", "BR"], ["DENDELE", "BR"], ["Imperial Esports", "BR"], ["paiN Gaming", "BR"], ["9z Team", "AR"], ["BESTIA", "AR"], ["ShindeN", "AR"], ["Isurus", "AR"]],
      vpc: [["Galorys", "BR"], ["LOUD", "BR"], ["Fluxo", "BR"], ["KRÜ Esports", "AR"], ["Leviatán", "AR"], ["Bounty Hunters", null], ["Vivo Keyd Stars", "BR"], ["Boca Juniors Gaming", "AR"]],
      fila: [["RED Canids", "BR"], ["Flamengo Esports", "BR"], ["ODDIK", "BR"], ["Sharks Esports", "BR"], ["2GAME Esports", "BR"], ["Grêmio Esports", "BR"], ["W7M Esports", "BR"], ["INTZ", "BR"], ["Black Dragons", "BR"], ["Furious Gaming", "AR"], ["Coscu Army", "AR"], ["River Plate Gaming", "AR"], ["Nocturns Gaming", "AR"], ["Dusty Roots", "AR"]]
    },
    nam: {
      franquia: [["Team Liquid", "US"], ["M80", "US"], ["FaZe Clan", "US"], ["Wildcard", "US"], ["NRG", "US"], ["TSM", "US"], ["Evil Geniuses", "US"], ["Complexity", "US"]],
      vpc: [["Voca", "US"], ["Cloud9", "US"], ["Nouns Esports", "US"], ["Party Astronauts", "US"], ["Elevate", "US"], ["Rainbow7", "MX"], ["SportsBetExpert", "US"], ["LAG", "US"]],
      fila: [["Hacha", "MX"], ["Six Karma", "MX"], ["Estral Esports", "MX"], ["Marsborne", "US"], ["DETONATE", "US"], ["BLUEJAYS", "US"], ["OpTic Gaming", "US"]]
    },
    apac: {
      franquia: [["The MongolZ", "MN"], ["FlyQuest", "US"], ["Lynn Vision", "CN"], ["Chinggis Warriors", "MN"], ["TYLOO", "CN"], ["The Huns", "MN"], ["Paper Rex", "SG"], ["JiJieHao", "CN"]],
      vpc: [["Team Secret", null], ["NEXVOID", "MN"], ["5star", "CN"], ["Alter Ego", "ID"], ["Rare Atom", "CN"], ["Chiefs Esports Club", "AU"], ["Renegades", "AU"], ["Vici Gaming", "CN"]],
      fila: [["T1", "KR"], ["Ground Zero", "AU"], ["Rooster", "AU"], ["Kaleido Gaming", "CN"], ["MindFreak", "AU"], ["IHC", "MN"], ["Gods Reign", "IN"], ["Grayhound", "AU"], ["Bleed Esports", "SG"], ["Talon", "HK"], ["ATOX", "SG"]]
    }
  };
  // Nome da lista que não bate com o nome da base: o id da equipe na base.
  const ALIAS = { "Rebels Gaming": "rbls", "Sharks Esports": "shk", "2GAME Esports": "2game", "KOI": "koi" };   // KOI: "Movistar KOI" na base real
  // Sigla de org nova da lista que não sai das iniciais do nome.
  const TAGS = { SportsBetExpert: "SBE" };
  // Fundadoras da pirâmide que dispensam o elenco da base na fundação (a semana 0 monta o elenco pela regra da liga).
  const DISMISS = ["JiJieHao"];
  // Orgs fictícias para a fila vazia, no idioma da região. Nunca repetem nome de equipe que já existe; acabando a lista,
  // o nome ganha um número.
  const FICT = {
    eu: ["Eisenwolf", "Lumière Esports", "Corsari Gaming", "Halcones de Madrid", "Vltava Esports", "Orzeł Esports", "Sturmfront", "Atlas Lisboa"],
    ru: ["Severnye Volki", "Krasnaya Zvezda", "Sibir Gaming", "Medved Esports", "Ural Esports", "Baltika Gaming", "Vostok", "Neva Esports"],
    cei: ["Dnipro Esports", "Steppe Wolves", "Kozak Gaming", "Tengri Esports", "Karpaty", "Samruk Gaming", "Lviv Lions", "Turan Esports"],
    nor: ["Fjordulv", "Vikingarna", "Nordlys Esports", "Stormkråka", "Revontulet", "Isbjørn Gaming", "Valhalla Esport", "Skjold"],
    sa: ["Onça Pintada", "Tempestade Gaming", "Cóndor Esports", "Pampa Gaming", "Jaguares del Sur", "Trovão Esports", "Andes Gaming", "Garra Charrúa"],
    nam: ["Lone Star Esports", "Northern Lights", "Águilas MX", "Bay City Esports", "Coyotes Gaming", "Liberty Esports", "Tormenta Esports", "Great Lakes Gaming"],
    apac: ["Jade Dragon", "Sakura Esports", "Southern Cross", "Garuda Esports", "Tiger Lily Gaming", "Lotus Esports", "Hanuman Esports", "Kiwi Strike"]
  };
  const norm = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const slug = x => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "org";
  const hslHex = (h, sat, l) => {
    sat /= 100; l /= 100;
    const k = n => (n + h / 30) % 12, a = sat * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    return "#" + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
  };
  // Sigla de uma org nova: as iniciais (sem Esports, Gaming, Team...) ou as 4 primeiras letras; já em uso, ganha um número.
  const GENERIC = new Set(["esports", "esport", "gaming", "team", "club", "the"]);
  function tagOf(db, name) {
    const w = String(name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/\s+/).map(x => x.replace(/[^A-Za-z0-9]/g, "")).filter(Boolean);
    const core = w.filter(x => !GENERIC.has(x.toLowerCase())), use = core.length ? core : w;
    const t0 = (use.length > 1 ? use.map(x => x[0]).join("") : (use[0] || "ORG").slice(0, 4)).toUpperCase().slice(0, 5);
    const tags = new Set(Object.values(db.teams).map(t => t.tag));
    let tag = t0; for (let i = 2; tags.has(tag); i++) tag = t0.slice(0, 4) + i;
    return tag;
  }
  // Org nova, inativa e sem elenco, numa liga: nome, sigla, país da org (o da lista ou o padrão da liga), cor e mapas.
  function newOrg(db, name, cc, lg) {
    let id = slug(name); while (db.teams[id]) id += "-p";
    const mapKeys = Object.keys((Object.values(db.teams)[0] || {}).maps || {}), h = s => E().hashStr(s);
    db.teams[id] = { id, name, tag: TAGS[name] || tagOf(db, name), region: LEAGUES[lg].region, color: hslHex(h(name) % 360, 60, 52),
      maps: Object.fromEntries(mapKeys.map(m => [m, 70 + h(name + "|" + m) % 12])), players: [], bench: [], active: false, lg, slot: false,
      recruit: { scope: "country", pref: [cc || homeCC(lg)], fixed: 1 } };
    return db.teams[id];
  }
  // Ids das orgs da lista, por liga e parte (franquia, vpc, fila): pelo nome (sem acento nem caixa) e pelos apelidos.
  // create: quem não existe na base é criada (newOrg). Cada equipe da base casa com uma só org da lista.
  function matchList(db, create) {
    const byName = {}, byPyr = {}, used = new Set(), out = {};
    for (const t of Object.values(db.teams)) { if (!(norm(t.name) in byName)) byName[norm(t.name)] = t.id; if (t.pyr) byPyr[t.pyr] = t.id; }   // pyr: vale mesmo renomeada no editor
    for (const lg of LAYOUTS.piramide) {
      out[lg] = {};
      for (const part of ["franquia", "vpc", "fila"]) out[lg][part] = PYRAMID[lg][part].map(([name, cc]) => {
        let id = byPyr[name] || (ALIAS[name] && db.teams[ALIAS[name]] && !used.has(ALIAS[name]) ? ALIAS[name] : byName[norm(name)]);
        if (id && (used.has(id) || (db.teams[id].pyr && db.teams[id].pyr !== name))) id = null;
        if (!id && create) id = newOrg(db, name, cc, lg).id;
        if (id) used.add(id);
        return id || null;
      });
    }
    return out;
  }
  // Base da pirâmide: franquia e VPC ativos, com liga (t.lg) e vaga (t.slot); fila inativa, com a liga, sem elenco;
  // equipe da base fora da lista inativa, sem liga e sem elenco. O nome e a região passam a ser os da lista e da liga.
  // Quem sai de um elenco aqui vira agente livre (MK.init).
  function buildPyramid(db) {
    const drop = t => { for (const id of [...(t.players || []), ...(t.bench || [])]) { const p = db.players[id]; if (p && p.team === t.id) p.team = null; } t.players = []; t.bench = []; };
    const M = matchList(db, true), seen = new Set();
    for (const lg of LAYOUTS.piramide) for (const part of ["franquia", "vpc", "fila"]) M[lg][part].forEach((id, i) => {
      const t = db.teams[id], name = PYRAMID[lg][part][i][0];
      seen.add(id);
      const mine = t.own && t.custom, keep = mine && t.players.length;   // org fora dos dados reais, editada no editor
      Object.assign(t, { name: mine ? t.name : name, region: LEAGUES[lg].region, lg, slot: part === "franquia", active: part !== "fila" });
      if (part === "fila" && !keep) drop(t);
      // Dispensa o elenco e passa a contratar no país da org (o da lista): a semana 0 monta o elenco pela regra da liga.
      if (DISMISS.includes(name) && !mine) { drop(t); t.recruit = { scope: "country", pref: [PYRAMID[lg][part][i][1] || homeCC(lg)], fixed: 1 }; }
    });
    for (const t of Object.values(db.teams)) if (!seen.has(t.id)) { t.active = false; delete t.lg; delete t.slot; drop(t); }
    return db;
  }

  // Base do editor: as orgs da pirâmide que faltam, inativas e sem elenco (franq: só existem na franquia). Toda equipe da
  // lista ganha pyr (o nome na lista); fora dos dados reais (real: siglas dos dados), ganha own: a edição dela vale na franquia.
  function editorOrgs(db, real) {
    const built = buildFranchise(db, "piramide"), M = matchList(built, false), out = [];
    for (const lg of LAYOUTS.piramide) for (const part of ["franquia", "vpc", "fila"]) M[lg][part].forEach((id, i) => {
      if (!id) return;
      const old = db.teams[id], t = old || built.teams[id];
      t.pyr = PYRAMID[lg][part][i][0];
      if (!old) { Object.assign(t, { franq: 1, active: false, players: [], bench: [] }); delete t.lg; delete t.slot; out.push(t); }
      if (!old || !real.has(t.tag)) t.own = 1;
    });
    return out;
  }
  // Fora da franquia, as orgs que só ela cria não entram no mundo (quem estiver nelas fica livre).
  function noFranchiseOnly(gdb) {
    const out = Object.values(gdb.teams).filter(t => t.franq && t.active === false);
    if (!out.length) return gdb;
    const teams = { ...gdb.teams }, players = { ...gdb.players };
    for (const t of out) { delete teams[t.id]; for (const id of t.players) if (players[id]) players[id] = { ...players[id], team: null }; }
    return { ...gdb, teams, players };
  }

  // Cópia da base com renomes, regiões, orgs de volta e orgs novas. Cada equipe ativa ganha a liga (lg) e
  // a vaga (slot: true na liga, false no VPC). layout "piramide": a fundação sai da lista (buildPyramid).
  function buildFranchise(gdb, layout = "classico") {
    const db = JSON.parse(JSON.stringify(gdb));
    const mapKeys = Object.keys((Object.values(db.teams)[0] || {}).maps || {});
    for (const [id, [name, tag, cc, color]] of Object.entries(NEW_ORGS)) {
      if (db.teams[id]) continue;
      const maps = Object.fromEntries(mapKeys.map((m, i) => [m, 70 + (id.length + i * 5) % 12]));
      db.teams[id] = { id, name, tag, region: "Europa", color, maps, players: [], recruit: { scope: "country", pref: [cc], fixed: 1 } };
    }
    for (const [id, [name, tag]] of Object.entries(RENAMES)) if (db.teams[id]) Object.assign(db.teams[id], { name, tag });
    for (const [id, region] of Object.entries(MOVES)) if (db.teams[id]) db.teams[id].region = region;
    if (layout === "piramide") return buildPyramid(db);
    const founding = {};
    for (const [lg, ids] of Object.entries(FOUNDING)) for (const id of ids) founding[id] = lg;
    for (const t of Object.values(db.teams)) {
      const lg = founding[t.id] || ASCEND[t.id];
      if (lg) t.active = true;
      else if (t.active === false) continue;
      t.lg = lg || homeLeague(db, t);
      t.slot = !!founding[t.id];
    }
    return db;
  }

  // Estado do cenário numa temporada nova (st.fr). Fundadora que não existe na base cede a vaga para a 1ª org do
  // VPC daquela liga, na ordem de ASCEND. O teto (cap0) sai de capInit; a semente do coeficiente (coef.seed)
  // sai em coefSeed, depois do VRS inicial.
  // opts.desmonte = false (opção interna, para os testes de outras regras): sem o desmonte da fundação; os elencos da base
  // ficam inteiros e a semana 0 só completa quem estiver incompleto.
  // st.fr.bo: formato das séries de liga e do VPC. MD1, vale a vitória (o padrão, o único na interface); opts.ligaBo = 3
  // (MD3 com pontos do vôlei) fica como opção interna, para os testes.
  // opts.layout = "piramide" (a base veio de buildFranchise(gdb, "piramide")): franquia, VPC e fila da lista (matchList),
  // st.fr.layout, st.fr.wait (fila de cada liga) e st.fr.vpc0 (o VPC de cada liga, para a reposição na virada).
  function initState(st, db, opts = {}) {
    const lg = {}, taken = new Set(), pools = {}, P = opts.layout === "piramide";
    if (P) {
      const M = matchList(db, false), wait = {};
      for (const k of LAYOUTS.piramide) {
        const slots = M[k].franquia.filter(id => db.teams[id]);
        for (const id of slots) db.teams[id].slot = true;
        lg[k] = { slots, cap0: 0, k: 1, expRun: 0 };
        pools[k] = M[k].vpc.filter(id => id && st.teams.includes(id));
        wait[k] = M[k].fila.filter(id => id && db.teams[id]);
      }
      st.fr = { layout: "piramide", lg, pools, wait, vpc0: JSON.parse(JSON.stringify(pools)), coef: { hist: [], seed: {} }, sale: {}, bo: opts.ligaBo === 3 ? 3 : 1 };
    } else {
      for (const [k, ids] of Object.entries(FOUNDING)) {
        const slots = [];
        for (const id of ids) {
          let pick = db.teams[id] ? id : Object.keys(ASCEND).find(a => ASCEND[a] === k && db.teams[a] && db.teams[a].active !== false && !taken.has(a));
          if (!pick) continue;
          taken.add(pick); slots.push(pick); db.teams[pick].slot = true;
        }
        lg[k] = { slots, cap0: 0, k: 1, expRun: 0 };
      }
      for (const k of POOL_KEYS.classico) pools[k] = st.teams.filter(id => { const t = db.teams[id]; return t && !t.slot && POOLS[k].feeds.includes(t.lg); });
      st.fr = { lg, pools, coef: { hist: [], seed: {} }, sale: {}, bo: opts.ligaBo === 3 ? 3 : 1 };
    }
    // Acesso e descenso (task 26): ligado por padrão, { bo: 5, adv: true } (MD5, a franquia começa 1-0, todo semestre).
    // opts.promo = false desliga (medição e testes de outras regras); um objeto troca o formato (bo 3, adv, anual: só no
    // semestre 2; bonus e para: fração do teto paga ao promovido e ao rebaixado, opções do estudo).
    if (opts.promo !== false) st.fr.promo = promoState(typeof opts.promo === "object" ? opts.promo : PROMO);
    // Faixa de teto (task 28): ligada por padrão (BAND); opts.band = false desliga (medição e testes das regras antigas),
    // um objeto { max, min, step, pull } troca a faixa (estudo). Bônus de casa (st.fr.home): HOME por padrão; opts.home =
    // false desliga, um número troca.
    const B = opts.band;
    st.fr.band = B === false ? false : B && typeof B === "object" ? { max: B.max || BAND.max, min: B.min || BAND.min, step: B.step || BAND.step } : { ...BAND };
    st.fr.home = opts.home === false ? 0 : typeof opts.home === "number" ? opts.home : HOME;
    capInit(st, db, !!st.fr.band && !(B && B.pull === false));
    teardown(st, db, opts.desmonte === false);
    // Academias: ligadas por padrão ({ v: 1 }); opts.acad = false desliga (testes e medição). As da fundação nascem aqui.
    st.fr.acad = opts.acad === false ? false : { v: 1 };
    ACm().turn(st, db, null, { spread: true });   // fundação: idades de 14 a 18
  }

  // Residente de uma liga: país da lista da liga (regras "eu" e "apac" inclusas) ou "formado em casa": chegou na liga
  // com até RES_AGE anos (p.resAge, idade no 1º semestre creditado) e tem RES_SEM semestres nela. Quem chegou mais velho
  // é import para sempre naquela liga. Nórdico é residente da nor e também da eu.
  const RES_AGE = 20, RES_SEM = 6;
  const ageOf = (st, p) => p.born ? st.year - p.born : 25;   // a mesma idade do mercado (market.js)
  const listed = cc => Object.values(LEAGUES).some(L => Array.isArray(L.res) && L.res.includes(cc));   // as listas dos dois layouts
  function resident(p, lg) {
    if (!p || !LEAGUES[lg]) return false;
    if (((p.res || {})[lg] || 0) >= RES_SEM && ((p.resAge || {})[lg] ?? 99) <= RES_AGE) return true;
    const res = LEAGUES[lg].res, cc = p.country;
    if (Array.isArray(res)) return res.includes(cc);
    const big = MK.bigOf(cc);
    // Regras "eu" e "apac": a região, menos os países das listas das outras ligas (task 28: nórdico não é residente da EPL).
    if (listed(cc)) return false;
    if (res === "eu") return big === "Europa";
    if (res === "apac") return big === "Ásia";
    return false;
  }
  // Imports: titulares (os 5 primeiros) não residentes na liga da equipe.
  function importCount(db, t, ids = t.players) {
    return ids.slice(0, 5).map(id => db.players[id]).filter(p => p && !resident(p, t.lg)).length;
  }
  // Limite de 2 imports entre os titulares que vão jogar (after inteiro: um 6º nome anexado também conta).
  // Equipe acima do limite (transição) mantém os imports que já são titulares, mas não põe nenhum import novo.
  function importsOk(db, t, after) {
    const fora = after.map(id => db.players[id]).filter(p => p && !resident(p, t.lg));
    if (fora.length <= 2) return true;
    const now = new Set(t.players.slice(0, 5));
    return fora.every(p => now.has(p.id));
  }
  // País de jogador gerado para uma equipe da liga: o país pedido, se for residente, ou um país da liga.
  const HOME_CC = { eu: "DE", apac: "CN" };
  function homeCC(lg, cc) {
    if (!LEAGUES[lg] || (cc && resident({ country: cc }, lg))) return cc;
    return Array.isArray(LEAGUES[lg].res) ? LEAGUES[lg].res[0] : HOME_CC[lg];
  }
  // Fim do semestre jogado (semana 26, antes da janela abrir): titulares e reservas de equipe com liga somam
  // 1 semestre de residência nela, e o 1º semestre grava a idade de chegada (p.resAge). Quem chega na janela não conta
  // esse semestre. Save antigo (p.res sem resAge): a idade de chegada é estimada como a idade atual menos metade dos semestres.
  function residency(st, db) {
    if (!st.fr) return;
    for (const p of Object.values(db.players)) {
      if (!p || !p.res) continue;
      for (const lg of Object.keys(p.res)) if (((p.resAge = p.resAge || {})[lg]) == null) p.resAge[lg] = ageOf(st, p) - Math.floor(p.res[lg] / 2);
    }
    const key = st.year + "-" + st.sem;
    if (st.fr.resAt === key) return;
    st.fr.resAt = key;
    for (const t of Object.values(db.teams)) {
      if (!t.lg || t.active === false) continue;
      for (const id of [...t.players, ...(t.bench || []), ...(t.acad ? t.acad.ids : [])]) {   // o semestre na academia também conta
        const p = db.players[id]; if (!p) continue;
        p.res = p.res || {}; p.resAge = p.resAge || {};
        if (!p.res[t.lg]) p.resAge[t.lg] = ageOf(st, p);
        p.res[t.lg] = (p.res[t.lg] || 0) + 1;
      }
    }
  }

  // ---------- Dinheiro: teto, piso e fator ----------
  // Teto de partida (cap0) de cada liga: 1,1 vez o percentil 90 da folha das fundadoras, arredondado para cima a 1000
  // (o p90 de 8 times é a 2ª maior folha; de 6, a maior). Base do piso (med0): a mediana dessas folhas. A folha é a da
  // base como veio (equipe vazia conta 0), antes do desmonte.
  const round1k = v => Math.round(v / 1000) * 1000;
  function capInit(st, db, pull) {
    if (!st.fr) return;
    for (const [lg, L] of Object.entries(st.fr.lg)) {
      const v = L.slots.filter(id => db.teams[id]).map(id => MK.payroll(db, db.teams[id])).sort((a, b) => a - b), n = v.length;
      L.cap0 = n ? Math.ceil(1.1 * v[Math.round(0.9 * (n - 1))] / 1000) * 1000 : 0;
      L.med0 = n ? (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2) : 0;
    }
    // Faixa de teto: o teto de partida vai até a metade do caminho para a média das ligas (só em temporada nova).
    const all = Object.values(st.fr.lg);
    if (pull && all.length) { const m0 = all.reduce((a, L) => a + L.cap0, 0) / all.length; for (const L of all) L.cap0 = round1k((L.cap0 + m0) / 2); }
  }
  // Teto da liga: cap0 vezes o fator de dinheiro, preso entre min e max da média dos tetos brutos das ligas (st.fr.band).
  // Save sem faixa (band: false, ou antes de band.from): nunca abaixo do 3º menor teto entre as ligas. Com a equipe (team), o teto dela: org do VPC (sem vaga) tem o teto do pool.
  // Teto do pool (poolCap): POOL_SHARE da média dos tetos das ligas que ele alimenta, um teto só por pool.
  // Máximo por contrato (maxSal): DP_SHARE do teto na liga (o designado passa disso) e VPC_MAX do teto do pool no VPC.
  // Piso: metade da mediana de partida vezes o fator, na mesma proporção do teto mínimo (save sem med0: metade do teto).
  const POOL_SHARE = 0.4, DP_SHARE = 0.3, VPC_MAX = 0.2, MIN_RANK = 3;
  const rawCap = (st, lg) => { const L = st.fr && st.fr.lg[lg]; return L ? round1k((L.cap0 || 0) * (L.k || 1)) : 0; };
  // Faixa de teto (st.fr.band, task 28): todo teto fica entre min (60%) e max (130%) vezes a média dos tetos brutos (cap0
  // vezes o fator) das 8 ligas, no lugar do teto mínimo do 3º menor. Save antigo: a faixa vale a partir de band.from.
  // Sem faixa (band false, opção dos testes e da medição): o teto mínimo é o 3º menor teto (MIN_RANK).
  const BAND = { max: 1.3, min: 0.6, step: 0.03 }, HOME = 0.15;
  const bandOn = st => { const B = st.fr && st.fr.band; return !!B && (B.from == null || MK.si(st) >= B.from); };
  const capMean = st => { const v = Object.keys(st.fr.lg).map(lg => rawCap(st, lg)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
  function capMin(st) {
    if (!st.fr) return 0;
    if (bandOn(st)) return round1k(st.fr.band.min * capMean(st));
    const v = Object.keys(st.fr.lg).map(lg => rawCap(st, lg)).sort((a, b) => a - b);
    return v.length ? v[Math.min(MIN_RANK, v.length) - 1] : 0;
  }
  function poolCap(st, k) {
    const P = POOLS[k]; if (!st.fr || !P) return 0;
    const f = P.feeds.filter(lg => st.fr.lg[lg]);
    return f.length ? round1k(POOL_SHARE * f.reduce((a, lg) => a + capOf(st, lg), 0) / f.length) : 0;
  }
  function capOf(st, lg, team) {
    const L = st.fr && st.fr.lg[lg];
    if (!L) return 0;
    if (team && !team.slot) return poolCap(st, poolOf(lg, st));
    if (bandOn(st)) return Math.min(round1k(st.fr.band.max * capMean(st)), Math.max(rawCap(st, lg), capMin(st)));
    return Math.max(rawCap(st, lg), capMin(st));
  }
  function floorOf(st, lg) {
    const L = st.fr && st.fr.lg[lg];
    if (!L) return 0;
    const raw = rawCap(st, lg), up = raw > 0 ? capOf(st, lg) / raw : 1;
    return L.med0 != null ? Math.round(L.med0 * (L.k || 1) / 2 * up) : capOf(st, lg) / 2;
  }
  // Máximo por contrato da equipe: o do não designado (franquia com vaga) ou o do VPC.
  function maxSal(st, t) {
    if (!st.fr || !t || !t.lg || !st.fr.lg[t.lg]) return Infinity;
    return Math.round((t.slot ? DP_SHARE : VPC_MAX) * capOf(st, t.lg, t));
  }
  // Designado da equipe (só franquia com vaga): o jogador do elenco com contrato marcado (p.ct.dp), fora os dropIds.
  const roster = (db, t) => [...t.players, ...(t.bench || [])];
  function dpOf(db, t, dropIds = []) {
    if (!t || !t.slot) return null;
    return roster(db, t).find(id => !dropIds.includes(id) && db.players[id] && db.players[id].ct && db.players[id].ct.dp) || null;
  }
  // Folha que conta no teto: o designado vale DP_SHARE do teto, qualquer que seja o salário; os outros, o salário.
  function capLoad(st, db, t, dropIds = []) {
    if (!st.fr || !t || !t.lg || !st.fr.lg[t.lg]) return MK.payroll(db, t);
    const max = maxSal(st, t);
    return roster(db, t).filter(id => !dropIds.includes(id)).reduce((s, id) => { const p = db.players[id], v = (p && p.ct && p.ct.sal) || 0; return s + (t.slot && p && p.ct && p.ct.dp ? max : v); }, 0);
  }
  // Um contrato de addSal cabe na equipe sem os dropIds? Acima do máximo, só como designado: franquia com vaga e sem outro
  // designado; aí conta DP_SHARE do teto. No VPC não há designado. Cenários sem franquia: sim.
  function capOk(st, db, t, addSal, dropIds = []) {
    if (st.fr && t && !t.lg) stateError(t);
    if (!st.fr || !t || !t.lg || !st.fr.lg[t.lg]) return true;
    const max = maxSal(st, t), add = addSal || 0;
    let count = add;
    if (add > max) { if (!t.slot || dpOf(db, t, dropIds)) return false; count = max; }
    return capLoad(st, db, t, dropIds) + count <= capOf(st, t.lg, t);
  }
  // Marca do designado depois de um contrato novo ou renovado: acima do máximo numa franquia com vaga.
  function dpMark(st, db, t, p) {
    if (!st.fr || !p || !p.ct) return;
    if (t && t.slot && t.lg && st.fr.lg[t.lg] && p.ct.sal > maxSal(st, t)) p.ct.dp = true; else delete p.ct.dp;
  }
  // Revisão do designado da equipe quando a vaga, o teto ou o elenco mudam (venda da vaga, fator de dinheiro, empréstimo).
  // Sem vaga, ninguém é designado. Com vaga, fica designado no máximo um jogador acima do máximo: o que já era, se ainda
  // passa dele, ou o de maior salário. Quem ficou abaixo do máximo perde a marca e conta o salário.
  function dpRefresh(st, db, t) {
    if (!st.fr || !t) return;
    const pl = roster(db, t).map(id => db.players[id]).filter(p => p && p.ct);
    const max = t.slot && t.lg && st.fr.lg[t.lg] ? maxSal(st, t) : Infinity, over = pl.filter(p => p.ct.sal > max);
    const keep = over.find(p => p.ct.dp) || over.sort((a, b) => b.ct.sal - a.ct.sal)[0] || null;
    for (const p of pl) if (p === keep) p.ct.dp = true; else delete p.ct.dp;
  }
  // Desmonte na fundação (depois dos tetos, que saem da folha da base): cada franquia fica com o núcleo, até 3 residentes
  // pelo nível, no máximo 1 acima do máximo (vira o designado; um 2º acima do máximo sai e entra o próximo residente) e a
  // folha (designado a DP_SHARE) dentro do teto. Os outros saem livres, sem multa e sem corte de salário. No VPC, sai quem
  // ganha mais que o máximo do pool. Quem sai fica em st.fr.pre.out (por equipe); equipe vazia fica vazia até a semana 0.
  const CORE_N = 3;
  function teardown(st, db, none) {
    if (!st.fr) return;
    const S = MK.si(st), pre = st.fr.pre = { out: {}, empty: [] };
    const free = (t, p) => {
      t.players = t.players.filter(x => x !== p.id); t.bench = (t.bench || []).filter(x => x !== p.id);
      (p.hist = p.hist || []).push({ y: st.year, s: st.sem, w: 0, k: "dispensa", from: t.id, to: null, fee: 0 });
      p.team = null; p.ct = null; p.bench = false; p.faSince = S;
      (pre.out[t.id] = pre.out[t.id] || []).push(p.id);
    };
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || !t.lg || !st.fr.lg[t.lg] || t.active === false) continue;
      const pl = roster(db, t).map(x => db.players[x]).filter(p => p && p.ct);
      if (!pl.length) { pre.empty.push(id); continue; }
      if (none) continue;
      const C = capOf(st, t.lg, t), max = maxSal(st, t);
      let keep;
      if (t.slot) {
        const res = t.players.map(x => db.players[x]).filter(p => p && p.ct && resident(p, t.lg)).sort((a, b) => E().ovr(b) - E().ovr(a));
        keep = []; let dp = null, fold = 0;
        for (const p of res) {
          if (keep.length >= CORE_N) break;
          const over = p.ct.sal > max;
          if (over && dp) continue;
          const v = over ? max : p.ct.sal;
          if (fold + v > C) continue;
          keep.push(p); fold += v; if (over) dp = p;
        }
        for (const p of pl) if (p.ct) delete p.ct.dp;
        if (dp) dp.ct.dp = true;
      } else keep = pl.filter(p => p.ct.sal <= max);
      for (const p of pl) if (!keep.includes(p)) free(t, p);
      t.core = [...t.players];
    }
  }
  // Ordem das ligas para o fator de dinheiro: o coeficiente, quando existe; senão o VRS médio das 4 melhores de cada liga.
  function moneyOrder(st) {
    if (typeof coefTable === "function") return coefTable(st).map(x => x.lg);
    const avg = lg => { const v = ((st.fr.lg[lg] || {}).slots || []).map(id => vrs(st, id)).sort((a, b) => b - a).slice(0, 4); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };
    return lgs(st).map(lg => ({ lg, v: avg(lg) })).sort((a, b) => b.v - a.v || (a.lg < b.lg ? -1 : 1)).map(x => x.lg);
  }
  // Virada do semestre: o fator k das 3 primeiras do coeficiente sobe 3% e o das 3 últimas cai 3% (5% sem a faixa de teto),
  // entre 0,6 e 1,6.
  // Uma vez por semestre. Quem passa do teto só porque ele caiu não dispensa ninguém: só não soma salário (capOk).
  function money(st, db) {
    if (!st.fr) return;
    const key = st.year + "-" + st.sem;
    if (st.fr.moneyAt === key) return;
    st.fr.moneyAt = key;
    const ord = moneyOrder(st).filter(lg => st.fr.lg[lg]), step = st.fr.band ? st.fr.band.step : 0.05;
    ord.forEach((lg, i) => {
      const L = st.fr.lg[lg], d = i < 3 ? 1 + step : i >= ord.length - 3 ? 1 - step : 1;
      L.k = Math.min(1.6, Math.max(0.6, Math.round((L.k || 1) * d * 1e6) / 1e6));
    });
    // O teto mudou: o designado é revisto (quem ficou abaixo do máximo perde a marca).
    if (db) for (const t of Object.values(db.teams)) if (t.lg && st.fr.lg[t.lg]) dpRefresh(st, db, t);
  }


  // ---------- Calendário do semestre ----------
  // Sedes do Valve Premier Cup (tier msi) e do Major, em rodízio por semestre: [cidade, país, arena, lugares].
  // Cidades em inglês; o Major alterna regiões.
  const HOSTS = {
    msi: [["Seoul", "KR", "Jamsil Arena", 12000], ["Berlin", "DE", "Uber Arena", 17000], ["São Paulo", "BR", "Ginásio do Ibirapuera", 10000],
      ["Los Angeles", "US", "Crypto.com Arena", 19000], ["Almaty", "KZ", "Almaty Arena", 12000], ["Singapore", "SG", "Singapore Indoor Stadium", 12000]],
    major: [["Cologne", "DE", "LANXESS Arena", 18500], ["Rio de Janeiro", "BR", "Farmasi Arena", 19000], ["Moscow", "RU", "VTB Arena", 12000],
      ["Austin", "US", "Moody Center", 16000], ["Copenhagen", "DK", "Royal Arena", 15000], ["Shanghai", "CN", "Mercedes-Benz Arena", 18000],
      ["Paris", "FR", "Accor Arena", 20000], ["Sydney", "AU", "Qudos Bank Arena", 21000], ["Stockholm", "SE", "Avicii Arena", 16000],
      ["Buenos Aires", "AR", "Movistar Arena", 15000]]
  };
  // Sede fixa de cada liga, para a copa do turno (estúdio) e os Finals (arena): [cidade, país, arena dos Finals, lugares].
  const LG_HOME = {
    eu: ["Berlin", "DE", "Max-Schmeling-Halle", 8500], ru: ["Moscow", "RU", "Megasport Arena", 13000], cei: ["Almaty", "KZ", "Almaty Arena", 12000],
    nor: ["Stockholm", "SE", "Hovet", 8000], br: ["São Paulo", "BR", "Ginásio do Ibirapuera", 10000], lat: ["Buenos Aires", "AR", "Movistar Arena", 15000],
    na: ["New York", "US", "Hammerstein Ballroom", 3500], sa: ["São Paulo", "BR", "Ginásio do Ibirapuera", 10000], nam: ["New York", "US", "Hammerstein Ballroom", 3500], apac: ["Shanghai", "CN", "Oriental Sports Center", 18000]
  };
  // Online: city "Online". studio: true só diz que é estúdio (sem público); a copa é estúdio e LAN.
  const ONLINE = () => ({ g: { name: "Online", city: "Online", cc: "" }, p: { name: "Online", city: "Online", cc: "" } });
  const lanAt = (lg, kind) => {
    const [city, cc, arena, cap] = LG_HOME[lg];
    const p = kind === "copa" ? { name: `${LEAGUES[lg].name} Studio`, city, cc, cap: 500, studio: true } : { name: arena, city, cc, cap };
    return { city, cc, venue: { g: { ...p }, p } };
  };
  // Turnos por metade do semestre: cada metade é um todos contra todos completo, repetido k vezes, para dar perto de 18
  // rodadas em 9 semanas. r = rodadas de um turno (n - 1, ou n com n ímpar). 6 times: 3; 8 e 10: 2; 12 a 16: 1; 4: 4.
  const legsPerHalf = n => { const r = n % 2 ? n : n - 1; return Math.max(1, Math.min(4, Math.floor(18 / Math.max(1, r)))); };
  // Semanas das rodadas de uma liga de n times: metade 1 nas semanas 1-9, metade 2 nas 13-21. Com 9 rodadas ou mais
  // por metade, toda semana tem 1 ou 2 rodadas, as duplas espalhadas por igual; com menos (2 ou 3 times), folga no fim.
  function ligaWeeks(n) {
    const t = (n % 2 ? n : n - 1) * legsPerHalf(n), w = i => t <= 9 ? i + 1 : 1 + Math.floor(i * 9 / t), idx = Array.from({ length: t }, (_, i) => i);
    return [...idx.map(w), ...idx.map(i => 12 + w(i))];
  }
  const alive = (db, id) => { const t = db.teams[id]; return !!t && t.active !== false && !t.disbanded; };
  // Times do VPC de um pool: os do começo que seguem ativos e quem entrou depois sem vaga numa das ligas dele.
  // Até 12, pelo VRS. Pirâmide: só os do VPC da liga (st.fr.pools), que nunca passa de 8.
  function poolTeams(st, db, k) {
    if (!st.fr) return [];
    if (pyr(st)) return (st.fr.pools[k] || []).filter(id => alive(db, id) && !db.teams[id].slot);
    const feeds = POOLS[k].feeds, l = (st.fr.pools[k] || []).filter(id => alive(db, id) && !db.teams[id].slot);
    for (const id of st.teams) { const t = db.teams[id]; if (alive(db, id) && !t.slot && feeds.includes(t.lg) && !l.includes(id)) l.push(id); }
    return l.length > 12 ? [...l].sort((a, b) => vrs(st, b) - vrs(st, a)).slice(0, 12) : l;
  }
  // Eventos do semestre, já com id e os campos que a temporada espera (status, séries, times, colocações).
  function plan(st, db) {
    if (!st.fr) return [];
    const { year, sem } = st, ev = [], wp = SS().R(st).world.prize;
    const nSem = (year - (st.firstYear || year)) * 2 + sem - 1, tag = `${year}.${sem}`;
    const add = o => { o.id = `${year}-${sem}-${ev.length}`; o.status = "upcoming"; o.series = []; o.declined = []; o.place = {}; o.pstats = {}; o.teams = o.teams || []; ev.push(o); return o; };
    const money = lg => (st.fr.lg[lg] && st.fr.lg[lg].k) || 1;   // fator de dinheiro da liga
    const ligaEv = (o, teams) => add({ ...o, kind: "liga", size: teams.length, teams: [...teams], city: "Online", cc: "", venue: ONLINE(), inviteWeek: -1,
      fmt: { stages: [{ type: "liga", n: teams.length, bo: st.fr.bo === 1 ? 1 : 3, legs: 2 * legsPerHalf(teams.length) }], po: { n: 0 } }, phases: ligaWeeks(teams.length).map((week, rd) => ({ week, run: "stage", k: 0, rd })) });
    const on = lgs(st).filter(lg => st.fr.lg[lg].slots.filter(id => alive(db, id)).length >= 4);
    for (const lg of on) {
      const name = `${LEAGUES[lg].name} ${tag}`;
      ligaEv({ name, short: LEAGUES[lg].name, tier: "liga", lg, org: LEAGUES[lg].name, prize: Math.round(300000 * money(lg) * wp), src: { type: "liga", lg } }, st.fr.lg[lg].slots.filter(id => alive(db, id)));
    }
    for (const k of pools(st)) {
      const teams = poolTeams(st, db, k);
      if (teams.length < 2) continue;
      ligaEv({ name: `${POOLS[k].name} ${tag}`, short: POOLS[k].name, tier: "asc", pool: k, org: "VPC", prize: Math.round(50000 * wp), src: { type: "liga", pool: k } }, teams);
    }
    // Copa do turno e Finals: LAN na sede da liga (lanAt).
    const mata = (o, lg, week, from, prize) => add({ ...o, tier: "liga", lg, org: LEAGUES[lg].name, size: 4, ...lanAt(lg, o.kind), inviteWeek: -1,
      prize: Math.round(prize * money(lg) * wp), fmt: { stages: [], po: { n: 4, bo: 3, final: 5 } }, phases: [{ week, run: "po" }], src: { type: "tabela", lg, from, n: 4 } });
    for (const lg of on) mata({ name: `${CUP_NAME[lg]} ${tag}`, short: CUP_NAME[lg], kind: "copa" }, lg, 10, "turno", 100000);
    // Internacionais: "Valve Premier Cup Seoul 2027", "Valve Major Cologne 2027" (o ano sem o semestre).
    const host = (k, label) => {
      const h = HOSTS[k][nSem % HOSTS[k].length];
      return { name: `${label} ${h[0]} ${year}`, short: `${label} ${h[0]}`, city: h[0], cc: h[1],
        venue: { g: { name: "Centro de eventos (fases iniciais)", city: h[0], cc: h[1], cap: 2000 }, p: { name: h[2], city: h[0], cc: h[1], cap: h[3] } } };
    };
    add({ ...host("msi", "Valve Premier Cup"), tier: "msi", kind: "msi", org: "Valve", size: 16, prize: Math.round(1000000 * wp), inviteWeek: -1,
      fmt: { stages: [{ type: "gsl", n: 16, bo: 3, inv: 0 }], po: { n: 8, bo: 3, final: 5 } }, phases: [{ week: 11, run: "stage", k: 0 }, { week: 12, run: "po" }], src: { type: "msi" } });
    for (const lg of on) mata({ name: `${LEAGUES[lg].name} Finals ${tag}`, short: `${LEAGUES[lg].name} Finals`, kind: "playoffs" }, lg, 22, "total", 300000);
    const fmt = RU.clone(RU.PRESETS.major.find(p => p.id === "duas").r);
    add({ ...host("major", "Valve Major"), tier: "major", kind: "major", org: "Valve", size: 24, invSize: 8, keepOrder: true, prize: Math.round(2000000 * wp), inviteWeek: -1,
      fmt, phases: [{ week: 24, run: "stage", k: 0 }, { week: 25, run: "stage", k: 1 }, { week: 26, run: "po" }], src: { type: "franquia" } });
    // Last Chance: quadrangular de cada liga na semana 23, LAN no estúdio da sede (como a copa), todos contra todos em MD3.
    // Vem no fim da lista para não mudar o id dos outros eventos.
    for (const lg of on) add({ name: `${LEAGUES[lg].name} Last Chance ${tag}`, short: `${LEAGUES[lg].name} Last Chance`, kind: "lc", tier: "liga", lg, org: LEAGUES[lg].name, size: 4,
      ...lanAt(lg, "copa"), inviteWeek: -1, prize: Math.round(100000 * money(lg) * wp), fmt: { stages: [{ type: "liga", n: 4, bo: 3, legs: 1 }], po: { n: 0 } },
      phases: [0, 1, 2].map(rd => ({ week: 23, run: "stage", k: 0, rd })), src: { type: "lc", lg } });
    // Playoff de acesso: semana 26, depois do Major (vem depois dele na lista, então joga depois), LAN no estúdio da sede.
    // Os dois times saem na hora (CSLeague.promoPair). Sem prêmio.
    if (promoOn(st)) for (const lg of on) add({ name: `${LEAGUES[lg].name} Promotion ${tag}`, short: `${LEAGUES[lg].name} Promotion`, kind: "promo", tier: "liga", lg, org: LEAGUES[lg].name, size: 2,
      ...lanAt(lg, "copa"), inviteWeek: -1, prize: 0, fmt: { stages: [], po: { n: 2, bo: st.fr.promo.bo, final: st.fr.promo.bo } }, phases: [{ week: 26, run: "promo" }], src: { type: "promo", lg } });
    // Copa das academias: semana 22 (grupos) e 23 (playoffs), LAN na sede do Major. Também no fim, para não mudar ids.
    if (st.fr.acad) {
      const h = host("major", "Valve Major");
      add({ name: `Valve Academy League ${tag}`, short: "Valve Academy League", city: h.city, cc: h.cc, venue: h.venue, kind: "acad", tier: "acad", org: "Valve", size: 8, inviteWeek: -1,
        prize: Math.round(20000 * wp), fmt: RU.clone(RU.PRESETS.evento.find(p => p.id === "gsl8").r), phases: [{ week: 22, run: "stage", k: 0 }, { week: 23, run: "po" }], src: { type: "acad" } });
    }
    return ev;
  }
  // ---------- Coeficiente das ligas e vagas do Major ----------
  // Vagas do Major pela posição no coeficiente: 8 ligas (clássico) e 7 (pirâmide). Soma 24 nos dois.
  const MAJOR_SLOTS = [6, 4, 3, 3, 2, 2, 2, 2], MAJOR_SLOTS_7 = [6, 4, 4, 3, 3, 2, 2];
  const semIdx = st => (st.year - (st.firstYear || st.year)) * 2 + st.sem - 1;   // índice do semestre (0 = o primeiro)
  // Semente: VRS médio dos 4 melhores times de cada liga, na escala do coeficiente. Roda depois do VRS inicial.
  function coefSeed(st, db) {
    if (!st.fr) return;
    const seed = {};
    for (const [lg, L] of Object.entries(st.fr.lg)) {
      const v = L.slots.filter(id => alive(db, id)).map(id => vrs(st, id)).sort((a, b) => b - a).slice(0, 4);
      seed[lg] = v.length ? (v.reduce((a, b) => a + b, 0) / v.length - 1000) / 25 : 0;
    }
    st.fr.coef.seed = seed;
  }
  // Pontos de um evento internacional (Premier Cup ou Major) no semestre atual: 2 por vitória, 1 por empate, +2 playoffs,
  // +2 semifinal, +2 final, +4 título. A Premier Cup vale 0,75. n soma os times de cada liga no evento.
  function coefAdd(st, db, e) {
    if (!st.fr || !e) return;
    const C = st.fr.coef, si = semIdx(st), k = e.tier === "msi" ? 0.75 : 1;
    while (C.hist.length <= si) C.hist.push({});
    const H = C.hist[si] = C.hist[si] || {}, lgOf = id => db.teams[id] && db.teams[id].lg, add = (id, p) => { const lg = lgOf(id); if (H[lg]) H[lg].pts += p * k; };
    for (const id of e.teams || []) { const lg = lgOf(id); if (!LEAGUES[lg]) continue; H[lg] = H[lg] || { pts: 0, n: 0 }; H[lg].n++; }
    for (const c of e.series || []) {
      if (c.w[0] === c.w[1]) { add(c.a, 1); add(c.b, 1); } else add(c.w[0] > c.w[1] ? c.a : c.b, 2);
    }
    const o = e.order || [], po = Math.min(8, (e.fmt && e.fmt.po && e.fmt.po.n) || 8);
    o.slice(0, po).forEach(id => add(id, 2)); o.slice(0, Math.min(4, po)).forEach(id => add(id, 2));
    o.slice(0, 2).forEach(id => add(id, 2)); if (o[0]) add(o[0], 4);
  }
  // Coeficiente: média por participante nos últimos 4 semestres, mais a semente (perde 1/4 por semestre encerrado).
  // Do maior para o menor; empate pelo id da liga. coefBreak dá as parcelas: seed (null quando já não conta) e sems
  // (um por semestre da janela, key "2027.1", v null sem dado); v é a soma delas.
  function coefBreak(st) {
    if (!st.fr) return [];
    const C = st.fr.coef, si = semIdx(st), w = Math.max(0, 1 - si / 4), base = st.firstYear || st.year;
    return lgs(st).map(lg => {
      const seed = w > 0 ? ((C.seed || {})[lg] || 0) * w : null, sems = [];
      let v = seed || 0;
      for (let i = Math.max(0, si - 3); i <= si; i++) {
        const x = (C.hist[i] || {})[lg], m = x && x.n ? x.pts / x.n : null;
        v += m || 0; sems.push({ key: `${base + Math.floor(i / 2)}.${i % 2 + 1}`, v: m });
      }
      return { lg, v, seed, sems };
    }).sort((a, b) => (b.v - a.v) || (a.lg < b.lg ? -1 : 1));
  }
  function coefTable(st) { return coefBreak(st).map(({ lg, v }) => ({ lg, v })); }
  // Vagas de cada liga no Major pela posição no coeficiente.
  function majorSlots(st) {
    if (!st.fr) return {};
    const V = pyr(st) ? MAJOR_SLOTS_7 : MAJOR_SLOTS;
    return Object.fromEntries(coefTable(st).map((x, i) => [x.lg, V[i] || 0]));
  }
  // Potes do Major: os campeões das ligas na ordem do coeficiente, depois os vices, e assim por diante. Os 8 primeiros
  // (os campeões; com 7 ligas, os 7 campeões e o vice da 1ª do coeficiente) vão direto à fase 2; os outros 16 jogam a fase 1.
  function majorField(st, db, picks) {
    if (!st.fr) return [];
    const lgs = coefTable(st).map(x => x.lg).filter(lg => picks[lg]), out = [];
    for (let k = 0; lgs.some(lg => picks[lg].length > k); k++) for (const lg of lgs) if (picks[lg][k]) out.push(picks[lg][k]);
    return out;
  }
  // Ordem da liga para as vagas do Major: campeão dos playoffs finais, vice, os dois semifinalistas pela tabela e
  // depois a tabela. Sem playoffs jogados, só a tabela.
  function leagueOrder(st, db, lg) {
    if (!st.fr) return [];
    const L = (st.events || []).find(x => x.tier === "liga" && x.kind === "liga" && x.lg === lg);
    const table = (L ? SS().ligaTable(L, "total") : (st.fr.lg[lg] || { slots: [] }).slots).filter(id => alive(db, id));
    const po = (st.events || []).find(x => x.kind === "playoffs" && x.lg === lg);
    if (!po || po.status !== "done" || !po.order || po.order.length < 2) return table;
    const semis = po.order.slice(2, 4).sort((a, b) => table.indexOf(a) - table.indexOf(b));
    const top = [...po.order.slice(0, 2), ...semis].filter(id => alive(db, id));
    return [...top, ...table.filter(id => !top.includes(id))];
  }
  // Last Chance: com N vagas no Major, Q = 2 se N >= 4, senão 1; D = N - Q vão direto, na ordem da liga.
  const lcSplit = n => { const q = n >= 4 ? 2 : n > 0 ? 1 : 0; return { d: n - q, q }; };
  // N, D e Q de uma liga agora (as vagas do Major pelo coeficiente).
  const lcOf = (st, lg) => { const n = (st.fr && majorSlots(st)[lg]) || 0; return { n, ...lcSplit(n) }; };
  // Quem joga o Last Chance de uma liga: os 4 seguintes aos D diretos na ordem da liga (os que houver; com menos de 2,
  // ninguém, e as vagas vão pela ordem).
  function lastChance(st, db, lg) {
    if (!st.fr) return { n: 0, d: 0, q: 0, teams: [] };
    const { n, d, q } = lcOf(st, lg), t = q ? leagueOrder(st, db, lg).slice(d, d + 4) : [];
    return { n, d, q, teams: t.length >= 2 ? t : [] };
  }
  // Vagas da liga no Major: os D diretos e os Q primeiros do Last Chance. Sem quadrangular jogado (save antigo, quadrangular
  // cancelado), a ordem da liga. Quem saiu do CS no meio do caminho dá a vaga ao seguinte na ordem do quadrangular (time
  // do quadrangular nunca vira direto); sem ninguém lá, ao seguinte da liga.
  function majorPicks(st, db, lg) {
    const { n, d, q } = lcOf(st, lg), o = leagueOrder(st, db, lg);
    const e = (st.events || []).find(x => x.kind === "lc" && x.lg === lg);
    if (!e || e.status !== "done" || e.cancelled || !e.order) return o.slice(0, n);
    const out = o.slice(0, d).filter(id => !e.order.includes(id)), lc = e.qualified || e.order.slice(0, q);
    for (const id of [...lc, ...e.order, ...o]) if (out.length < n && alive(db, id) && !out.includes(id)) out.push(id);
    return out;
  }
  // Legenda da tabela da liga: quem vai direto ao Major e quem joga o Last Chance, conforme as vagas e o tamanho da liga
  // (posições que não existem não entram).
  const LC_DIRECT = { 1: "O campeão do Finals vai", 2: "Os 2 finalistas do Finals vão", 3: "O campeão, o vice e o melhor semifinalista do Finals vão", 4: "Os 4 primeiros do Finals vão" };
  function lcLegend(st, lg) {
    if (!st.fr || !st.fr.lg[lg]) return "";
    const { n, d, q } = lcOf(st, lg); if (!q) return "";
    const size = st.db ? st.fr.lg[lg].slots.filter(id => alive(st.db, id)).length : st.fr.lg[lg].slots.length, m = Math.min(4, size - d);
    if (m < 2) return `As ${n} vagas no Major vão pela ordem da liga.`;
    const pos = Array.from({ length: m }, (_, i) => d + 1 + i), semis = pos.filter(p => p === 3 || p === 4).length, tab = pos.filter(p => p >= 5), who = [];
    if (pos.includes(2)) who.push("o vice");
    if (semis) who.push(semis > 1 ? "os 2 semifinalistas" : "o outro semifinalista");
    if (tab.length >= 3) who.push(`do ${tab[0]}º ao ${tab[tab.length - 1]}º`); else who.push(...tab.map(p => `o ${p}º`));
    const list = who.length > 1 ? `${who.slice(0, -1).join(", ")} e ${who[who.length - 1]}` : who[0];
    return `${d ? `${LC_DIRECT[d] || `Os ${d} primeiros vão`} ao Major; ` : ""}${d ? list : list[0].toUpperCase() + list.slice(1)} jogam o Last Chance por ${q} ${q > 1 ? "vagas" : "vaga"}.`;
  }
  // Quem joga um evento que sai das ligas: "tabela" (top n do turno ou da tabela somada), "msi" (os dois finalistas da
  // copa do turno de cada liga; com menos de 8 ligas, as vagas que sobram dos 16 vão ao 3º da copa das primeiras do
  // coeficiente) e "franquia" (o Major, pelas vagas de cada liga).
  function entrants(st, db, e) {
    if (!st.fr || !e || !e.src) return [];
    const evs = st.events || [], src = e.src;
    const byV = l => [...l].sort((a, b) => vrs(st, b) - vrs(st, a));
    const table = (lg, from) => {
      const L = evs.find(x => x.tier === "liga" && x.kind === "liga" && x.lg === lg);
      return (L ? SS().ligaTable(L, from) : ((st.fr.lg[lg] || {}).slots || [])).filter(id => alive(db, id));
    };
    if (src.type === "tabela") return table(src.lg, src.from).slice(0, src.n);
    if (src.type === "lc") return lastChance(st, db, src.lg).teams;
    if (src.type === "acad") return ACm().cupField(st, db);
    if (src.type === "msi") {
      const cup = lg => { const c = evs.find(x => x.kind === "copa" && x.lg === lg); return c && c.status === "done" && c.order && c.order.length >= 2 ? c.order : table(lg, "turno"); };
      const out = lgs(st).flatMap(lg => cup(lg).slice(0, 2).filter(id => alive(db, id)));
      for (const lg of coefTable(st).map(x => x.lg).slice(0, Math.max(0, 16 - 2 * lgs(st).length))) { const id = cup(lg)[2]; if (id && alive(db, id) && !out.includes(id)) out.push(id); }
      return byV(out);
    }
    if (src.type === "franquia") {
      const picks = {};
      for (const lg of lgs(st)) picks[lg] = majorPicks(st, db, lg);
      return majorField(st, db, picks);
    }
    return [];
  }

  // Erro de estado: checagem de teto ou import numa equipe sem liga com o cenário franquia ligado (toda equipe ativa tem
  // t.lg, ver adopt). Não muda a resposta da checagem; os testes leem stateErrors e falham.
  const stateErrors = [];
  function stateError(t) { if (!stateErrors.includes(t.id)) stateErrors.push(t.id); return true; }
  // Org que o mercado cria ou reativa no meio da corrida: ganha a liga pela regra geral (homeLeague), fica sem vaga e
  // vai para o fim do pool do VPC da liga. Joga o VPC a partir do próximo calendário (CSLeague.plan).
  // Pirâmide: vai para o fim da fila da liga (st.fr.wait), sem elenco; só entra no VPC pelo sorteio (drawWait).
  // Pirâmide: org nova vai para o fim da fila. Equipe do usuário (opts.user, a do editor) entra direto no VPC da liga
  // com o elenco se ele tiver menos de 8; cheio, vai para a fila. opts.news(msg) recebe a notícia de cada caso.
  function adopt(st, db, t, opts = {}) {
    if (!st.fr || !t) return;
    if (!LEAGUES[t.lg] || !st.fr.lg[t.lg]) t.lg = homeLeague(db, t, st);
    t.slot = false; dpRefresh(st, db, t);
    if (pyr(st)) {
      const k = poolOf(t.lg, st), P = st.fr.pools[k] = st.fr.pools[k] || [], say = opts.news || (() => {});
      const seats = P.filter(id => id !== t.id && alive(db, id) && !db.teams[id].slot && !db.teams[id].orgless).length;   // quem fecha ou fica sem organização sai na virada
      if (opts.user && seats < VPC_N) {
        if (!P.includes(t.id)) P.push(t.id);
        say(`A ${t.name}, equipe nova, entra direto no ${POOLS[k].name} com o elenco dela.`);
        return;
      }
      shelve(st, db, t);
      if (opts.user) say(`Com o ${POOLS[k].name} cheio, a ${t.name}, equipe nova, vai para o fim da fila da ${LEAGUES[t.lg].name} e o elenco fica livre.`);
      return;
    }
    const k = poolOf(t.lg, st), P = st.fr.pools[k] = st.fr.pools[k] || [];
    if (!P.includes(t.id)) P.push(t.id);
  }

  // ---------- Pirâmide: fila de cada liga ----------
  // A fila (st.fr.wait[lg]) não joga: orgs inativas, sem elenco, fora de st.teams. VPC_N: o VPC nunca passa disso.
  const VPC_N = 8;
  // Org vai para o fim da fila da liga: o elenco vira agente livre e ela sai do circuito e do VPC.
  function shelve(st, db, t) {
    MK.shelve(st, db, t);
    for (const k of Object.keys(st.fr.pools)) st.fr.pools[k] = st.fr.pools[k].filter(x => x !== t.id);
    const W = st.fr.wait[t.lg] = (st.fr.wait[t.lg] || []).filter(x => x !== t.id);
    W.push(t.id);
  }
  const waiting = (st, id) => pyr(st) && Object.values(st.fr.wait || {}).some(W => W.includes(id));
  // Org fictícia da liga para a fila vazia: o 1º nome da lista (FICT) que não existe na base; sem nenhum, o nome ganha um
  // número (Eisenwolf II, III...).
  function fictOrg(db, lg) {
    const names = new Set(Object.values(db.teams).map(t => norm(t.name))), L = FICT[lg] || FICT.eu;
    let name = L.find(n => !names.has(norm(n)));
    for (let i = 2; !name; i++) name = L.map(n => `${n} ${["", "", "II", "III", "IV", "V"][i] || i}`).find(n => !names.has(norm(n)));
    const t = newOrg(db, name, null, lg);
    t.gen = { lg };
    return t;
  }
  // Sorteio da fila: uma org da fila da liga, com o RNG da temporada (a mesma seed sorteia a mesma org), entra no VPC sem
  // elenco (MK.enlist; o mercado da semana 0 monta o elenco). Fila vazia: org fictícia da região. Devolve o id.
  function drawWait(st, db, lg, ctx) {
    if (!pyr(st) || !st.fr.lg[lg]) return null;
    const W = st.fr.wait[lg] = (st.fr.wait[lg] || []).filter(id => { const t = db.teams[id]; return !!t && t.active === false && !t.disbanded; });
    const n = st.fr.drawN = (st.fr.drawN || 0) + 1, r = E().rngFrom(E().hashStr([st.seedBase, MK.si(st), lg, n, "fila"].join("|")));
    const t = W.length ? db.teams[W.splice(Math.floor(r() * W.length), 1)[0]] : fictOrg(db, lg);
    if (t.gen) t.gen = { lg, y: st.year, s: st.sem };
    Object.assign(t, { lg, slot: false, region: LEAGUES[lg].region });
    MK.enlist(st, db, t, ctx);
    const k = poolOf(lg, st), P = st.fr.pools[k] = st.fr.pools[k] || [];
    if (!P.includes(t.id)) P.push(t.id);
    if (ctx && ctx.news) ctx.news(st, 27, t.gen ? `Fila vazia na ${LEAGUES[lg].name}: a ${t.name}, org nova, entra no ${POOLS[k].name}.` : `A ${t.name} é sorteada na fila da ${LEAGUES[lg].name} e entra no ${POOLS[k].name}.`, "mercado");
    return t.id;
  }
  // Virada da pirâmide (fim de semesterEnd): o VPC de cada liga perde quem saiu do CS, ficou sem organização (o elenco se
  // desfaz) ou subiu, e ganha quem caiu da franquia. Depois sorteia na fila (org gerada, se ela esvaziar) até ter 8; acima
  // de 8, o último da tabela final do VPC no semestre volta para a fila. Org ativa da liga sem vaga e fora do VPC (não deveria haver) vai para a fila.
  function pyramidTurn(st, db, ctx) {
    const prev = st.fr.vpc0 || {}, managed = id => !!(MK.GM && MK.GM.isManaged && MK.GM.isManaged(st, id));
    if (ctx && ctx.joinNew) ctx.joinNew(st, db);   // equipe do editor: depois de vendas, expansão e saídas, antes do sorteio
    for (const lg of lgs(st)) {
      const k = poolOf(lg, st);
      for (const id of st.fr.pools[k] || []) { const t = db.teams[id]; if (alive(db, id) && t.orgless && !t.slot) MK.leaveCS(st, db, t, ctx, "o elenco sem organização se desfaz"); }
      let P = (st.fr.pools[k] || []).filter(id => alive(db, id) && !db.teams[id].slot && db.teams[id].lg === lg);
      for (const id of [...st.teams]) { const t = db.teams[id]; if (alive(db, id) && t.lg === lg && !t.slot && !P.includes(id)) shelve(st, db, t); }
      st.fr.pools[k] = P;
      const size = VPC_N;   // o VPC sempre completa 8, venha a vaga de onde vier
      for (let i = P.length; i < size; i++) drawWait(st, db, lg, ctx);
      P = st.fr.pools[k];
      if (P.length > size) {
        const e = (st.events || []).find(x => x.tier === "asc" && x.pool === k), tb = e ? SS().ligaTable(e, "total") : [];
        const cand = [...tb].reverse().filter(id => P.includes(id) && !managed(id));
        const rest = (prev[k] || []).filter(id => P.includes(id) && !cand.includes(id) && !managed(id)).sort((a, b) => vrs(st, a) - vrs(st, b));
        for (const id of [...cand, ...rest]) {
          if (st.fr.pools[k].length <= size) break;
          const t = db.teams[id];
          shelve(st, db, t);
          if (ctx && ctx.news) ctx.news(st, 27, `Com o ${POOLS[k].name} cheio, a ${t.name}, última da tabela, volta para a fila da ${LEAGUES[lg].name}.`, "mercado");
        }
      }
    }
    st.fr.vpc0 = JSON.parse(JSON.stringify(st.fr.pools));
  }

  // ---------- Vagas mudam de dono ----------
  // Pool do VPC que alimenta a liga, entre os pools do save (st); sem save, os do clássico (ruc, brl...).
  const poolOf = (lg, st) => pools(st).find(k => POOLS[k].feeds.includes(lg)) || POOL_KEYS.classico.find(k => POOLS[k].feeds.includes(lg));
  // Fila de compra de vagas de uma liga: orgs do VPC dela (elenco sem organização fica fora), na ordem da tabela final do pool no semestre. Quem ficou
  // fora do VPC (pool com mais de 12) vem depois, pelo VRS.
  function queue(st, lg) {
    if (!st.fr || !LEAGUES[lg]) return [];
    const db = st.db || { teams: {} }, k = poolOf(lg, st), mine = id => { const t = db.teams[id]; return !!t && t.lg === lg && !t.slot && !t.orgless && t.active !== false && !t.disbanded; };   // elenco sem organização não compra vaga
    const e = (st.events || []).find(x => x.tier === "asc" && x.pool === k);
    const out = e ? SS().ligaTable(e, "total").filter(mine) : [];
    const rest = [...new Set([...(st.fr.pools[k] || []), ...(st.teams || [])])].filter(id => mine(id) && !out.includes(id)).sort((a, b) => vrs(st, b) - vrs(st, a));
    return [...out, ...rest];
  }
  // Preço de uma vaga na liga: o da venda de vaga e o da taxa de expansão.
  const slotPrice = (st, lg) => Math.round(1.5 * capOf(st, lg));
  // Condição de expansão: as 2 melhores do VPC (cands) pelo VRS alcançam 60% da mediana do VRS das franquias da liga
  // (EXP_RATIO; o VPC só joga o VPC e soma menos VRS). Org nunca ranqueada fica de fora: sem pontos, vrs() devolve o ELO,
  // que é outra escala.
  const EXP_RATIO = 0.6;
  function expReady(st, db, lg, cands) {
    const ranked = id => !st.vrs || st.vrs.pts[id] != null;
    const v = st.fr.lg[lg].slots.filter(id => alive(db, id) && ranked(id)).map(id => vrs(st, id)).sort((a, b) => a - b), n = v.length;
    const best = cands.filter(ranked).map(id => vrs(st, id)).sort((a, b) => b - a);
    return n > 0 && best.length >= 2 && best[1] >= EXP_RATIO * (n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2);
  }
  // Org entra na liga: ganha a vaga e sai do pool do VPC.
  function enter(st, db, lg, id, at) {
    const L = st.fr.lg[lg], k = poolOf(lg, st), t = db.teams[id];
    if (at >= 0) L.slots[at] = id; else L.slots.push(id);
    t.slot = true; t.lg = lg; dpRefresh(st, db, t);
    for (const j of Object.keys(st.fr.pools)) st.fr.pools[j] = st.fr.pools[j].filter(x => x !== id);   // quem vem de outra região sai do pool dela
    if (!st.fr.pools[k]) st.fr.pools[k] = [];
  }
  // ---------- Acesso e descenso (task 26; só com st.fr.promo) ----------
  const PROMO = { bo: 5, adv: true };
  const promoState = o => ({ bo: o.bo === 3 ? 3 : 5, adv: !!o.adv, ...(o.anual ? { anual: true } : {}), ...(o.bonus ? { bonus: o.bonus } : {}), ...(o.para ? { para: o.para } : {}), res: {}, hist: [] });
  // Save antigo: ganha o playoff de acesso, a faixa de teto e o bônus de casa ao carregar. O playoff e a faixa valem a partir
  // do semestre seguinte (from); o teto de partida não é refeito. A notícia da faixa sai na próxima virada (bandNews).
  function ensure(st) {
    if (!st || !st.fr) return;
    if (!st.fr.promo) st.fr.promo = { ...promoState(PROMO), from: MK.si(st) + 1 };
    if (st.fr.band === undefined) { st.fr.band = { ...BAND, from: MK.si(st) + 1 }; st.fr.bandNews = true; }
    if (st.fr.home === undefined) st.fr.home = HOME;
  }
  // O playoff vale neste semestre? (formato anual: só no 2º; save antigo: só a partir de from)
  const promoOn = st => { const P = st.fr && st.fr.promo; return !!P && !(P.anual && st.sem !== 2) && !(P.from != null && MK.si(st) < P.from); };
  // Chave do semestre seguinte (a expansão é anunciada um semestre antes).
  const keyOf = st => st.year + "-" + st.sem, nextKey = st => st.sem === 1 ? `${st.year}-2` : `${st.year + 1}-1`;
  // Peças do confronto, as mesmas para o playoff (promoPair) e para a tabela (promoMarks):
  // lastOf: o último da tabela somada entre os vivos com vaga; challenger: a 1ª org da fila da liga (queue) que joga o pool
  // neste semestre e tem 5 titulares.
  const ligaOf = (st, lg) => (st.events || []).find(x => x.tier === "liga" && x.kind === "liga" && x.lg === lg);
  const poolEv = (st, lg) => (st.events || []).find(x => x.tier === "asc" && x.pool === poolOf(lg, st));
  function lastOf(st, db, lg, ev) {
    const L = st.fr.lg[lg], t = ev ? SS().ligaTable(ev, "total").filter(id => alive(db, id) && L.slots.includes(id)) : [];
    return t[t.length - 1] || null;
  }
  function challenger(st, db, lg) {
    const pe = poolEv(st, lg); if (!pe) return null;
    return queue(st, lg).find(id => pe.teams.includes(id) && alive(db, id) && db.teams[id].players.length >= 5) || null;
  }
  // Confronto de uma liga no fim do semestre: o último da tabela somada contra o melhor da região no VPC. "Melhor da
  // região": a 1ª org da fila da liga (queue) que jogou o pool neste semestre, com 5 titulares. No pool que alimenta duas
  // ligas, a fila já separa pela liga de casa (t.lg): cada liga recebe o melhor dos seus. Em semestre de expansão
  // anunciada (L.expAt), o playoff fica suspenso. Sem confronto possível: null.
  function promoPair(st, db, lg) {
    const P = st.fr && st.fr.promo, L = st.fr && st.fr.lg[lg];
    if (!P || !L || !promoOn(st)) return null;
    if (L.expAt === keyOf(st)) return { lg, susp: true };
    const ev = ligaOf(st, lg);
    if (!ev || ev.status !== "done") return null;
    const down = lastOf(st, db, lg, ev), up = challenger(st, db, lg);
    if (!down || !up) return null;
    return { lg, down, up, wo: db.teams[down].players.length < 5 };
  }
  // Quem está na zona do playoff agora (para a tabela): na liga, o último; no VPC, o desafiante de cada liga que o pool
  // alimenta. Com o playoff montado, os times dele; playoff cancelado (sem desafiante ou suspenso): ninguém.
  function promoMarks(st, db, e) {
    if (!st.fr || !e || !e.liga || !promoOn(st)) return [];
    const ev = lg => (st.events || []).find(x => x.kind === "promo" && x.lg === lg);
    const zone = lg => { const L = st.fr.lg[lg], p = ev(lg); return !!L && L.expAt !== keyOf(st) && !(p && p.cancelled); };
    if (e.tier === "liga" && e.kind === "liga") {
      if (!zone(e.lg)) return [];
      const p = ev(e.lg); if (p && p.teams.length) return [p.teams[0]];
      const d = lastOf(st, db, e.lg, e); return d ? [d] : [];
    }
    if (e.tier !== "asc" || !POOLS[e.pool]) return [];
    return POOLS[e.pool].feeds.filter(zone).map(lg => { const p = ev(lg); return p && p.teams.length ? p.teams[1] : challenger(st, db, lg); }).filter(Boolean);
  }
  // Resultado do playoff: guarda em st.fr.promo.res[chave] (aplicado na virada, em promoTurn). O histórico guarda até 160
  // confrontos (10 anos de 8 ligas).
  function promoRecord(st, x) {
    if (!st.fr || !st.fr.promo) return;
    const P = st.fr.promo, k = keyOf(st);
    for (const old of Object.keys(P.res)) if (old !== k) delete P.res[old];   // só o semestre atual é aplicado
    (P.res[k] = P.res[k] || {})[x.lg] = x;
    P.hist.push({ k, ...x });
    if (P.hist.length > 160) P.hist.splice(0, P.hist.length - 160);
  }
  // Aplica os resultados no começo da virada, antes do mercado do fim do semestre (MK.semesterEnd), para as renovações
  // já seguirem a divisão nova: a org do VPC que venceu herda a vaga (mesma posição na lista), sem custo; a perdedora vai
  // ao pool com o elenco e os contratos (perde a marca de designado; acima do teto do VPC não é forçada a dispensar).
  // Vencedor que fechou ou ficou sem organização não entra; perdedor que fechou não vai ao pool. Uma vez por semestre; o
  // que foi aplicado fica em P.done[chave] para semesterEnd (registro da virada, quem não herda outra vaga).
  function promoTurn(st, db, ctx) {
    const P = st.fr && st.fr.promo; if (!P) return;
    const key = keyOf(st); if (P.turnAt === key) return;
    P.turnAt = key;
    const R = P.res[key] || {}, done = P.done = { [key]: [] }, say = txt => ctx && ctx.news && ctx.news(st, 27, txt, "mercado");
    for (const [lg, x] of Object.entries(R)) {
      const L = st.fr.lg[lg]; if (!L || x.susp || x.win !== x.up) continue;
      const t = db.teams[x.down], at = L.slots.indexOf(x.down), u = db.teams[x.up];
      if (at < 0 || !alive(db, x.up) || u.orgless || u.slot) continue;
      if (t) { t.slot = false; dpRefresh(st, db, t); const k = poolOf(lg, st); if (alive(db, x.down) && !st.fr.pools[k].includes(x.down)) st.fr.pools[k].push(x.down); }
      enter(st, db, lg, x.up, at);
      if (P.bonus) MK.ledger(st, u, Math.round(P.bonus * capOf(st, lg)), `Bônus de acesso na ${LEAGUES[lg].name}`);
      if (P.para && alive(db, x.down)) MK.ledger(st, t, Math.round(P.para * capOf(st, lg)), `Paraquedas da ${LEAGUES[lg].name}`);
      done[key].push({ lg, from: x.down, to: x.up, fee: 0, promo: true });
      say(`${u.name} vence o playoff de acesso e entra na ${LEAGUES[lg].name}. ${t ? t.name : x.down} cai para o VPC.`);
    }
  }
  // Virada do semestre, depois do mercado e antes do calendário novo: residência, fator de dinheiro, vendas e expansão.
  // Uma vez por semestre.
  function semesterEnd(st, db, ctx) {
    if (!st.fr) return;
    residency(st, db);
    money(st, db);
    const key = st.year + "-" + st.sem;
    if (st.fr.endAt === key) return;
    st.fr.endAt = key;
    const S = MK.si(st), say = txt => ctx && ctx.news && ctx.news(st, 27, txt, "mercado");
    if (st.fr.bandNews) { delete st.fr.bandNews; say(`Novo regulamento financeiro: tetos entre ${Math.round(BAND.min * 100)}% e ${Math.round(BAND.max * 100)}% da média das ligas, e o fator de dinheiro anda ${Math.round(BAND.step * 100)}% por semestre.`); }
    const log = st.fr.sale[key] = [], used = new Set();
    // Org que perde a vaga vai ao teto do VPC: acima dele não é forçada a dispensar ninguém (só não soma salário).
    // Quem não pode herdar vaga: quem já ganhou uma nesta virada, quem vendeu a sua nesta virada, org em crise e org com
    // caixa negativo.
    const sold = new Set(), crisis = t => !!t.crisis && typeof t.crisis === "object" && t.crisis.until >= S;
    const fit = id => { const t = db.teams[id]; return !!t && !used.has(id) && !sold.has(id) && !down.has(id) && !crisis(t) && (t.budget || 0) >= 0; };
    // Rebaixado pelo playoff de acesso nesta virada (down): não entra em liga nenhuma nesta virada, nem herdando, nem
    // comprando, nem pela expansão.
    const down = new Set(), next = lg => queue(st, lg).filter(id => !used.has(id) && !down.has(id));
    if (st.fr.promo) {
      promoTurn(st, db, ctx);   // normalmente já aplicado antes do mercado (CSSeason.endSemester)
      for (const x of (st.fr.promo.done || {})[key] || []) { log.push(x); used.add(x.to); sold.add(x.from); down.add(x.from); }
    }
    // Vaga que reabre (org que fechou ou saiu do CS, vaga aberta): a 1ª da fila do VPC que pode herdar; sem fila, a org
    // sem vaga mais bem ranqueada (VRS) da mesma região (fb: veio dessa regra).
    const spare = lg => {
      const q = next(lg).filter(fit); if (q.length) return { q, fb: false };
      const reg = LEAGUES[lg].region, ok = id => { const t = db.teams[id]; return fit(id) && !t.slot && !t.orgless && t.active !== false && !t.disbanded && t.players.length > 0 && t.region === reg && (!pyr(st) || t.lg === lg); };   // pirâmide: só da própria liga
      return { q: (st.teams || []).filter(ok).sort((a, b) => vrs(st, b) - vrs(st, a) || (a < b ? -1 : 1)), fb: true };
    };
    // Vagas que ficaram abertas na virada anterior: entram agora, sem custo.
    for (const lg of lgs(st)) {
      const L = st.fr.lg[lg]; if (!L || !L.open) continue;
      while (L.open > 0) {
        const b = spare(lg).q[0]; if (!b) break;
        L.open--; enter(st, db, lg, b, -1); used.add(b);
        log.push({ lg, to: b, fee: 0, inv: true, open: true });
        say(`A vaga aberta da ${LEAGUES[lg].name} fica com a ${db.teams[b].name}.`);
      }
      if (!L.open) delete L.open;
    }
    // Vendas: a vaga é da org. Franquia em crise nova ou com caixa negativo vende; org que fechou ou saiu do CS (elenco
    // sem organização) libera a vaga sem receber nada. A 1ª da fila com caixa paga; sem ninguém, entra um investidor.
    for (const lg of lgs(st)) {
      const L = st.fr.lg[lg]; if (!L) continue;
      for (const id of [...L.slots]) {
        const t = db.teams[id], gone = !t || t.disbanded || t.active === false, orgless = !gone && !!t.orgless;
        if (!gone && !orgless && !((t.crisis && t.crisis.si === S) || (t.budget || 0) < 0)) continue;
        const sp = gone || orgless ? spare(lg) : { q: next(lg), fb: false }, q = sp.q, at = L.slots.indexOf(id), name = t ? (t.orgless && t.orgless.from) || t.name : id, liga = LEAGUES[lg].name;
        if (gone || orgless) {
          if (t) { t.slot = false; dpRefresh(st, db, t); }
          if (orgless) { const k = poolOf(lg, st); if (!st.fr.pools[k].includes(id)) st.fr.pools[k].push(id); }
          if (!q.length) { L.slots.splice(at, 1); L.open = (L.open || 0) + 1; say(`A vaga da ${name} na ${liga} fica aberta: ninguém da região para assumir agora.`); continue; }   // a liga não encolhe: a vaga espera a próxima virada
        } else if (!q.length) continue;
        // Fila do VPC: a 1ª com caixa paga. Regra da região (fb): a vaga é da mais bem ranqueada; sem caixa, entra o investidor.
        const price = slotPrice(st, lg), pays = x => MK.freeCash(st, db, db.teams[x]) >= price;
        const buyer = sp.fb ? (pays(q[0]) ? q[0] : null) : q.find(pays), inv = !buyer, b = db.teams[buyer || q[0]];
        if (buyer) MK.ledger(st, b, -price, `Compra da vaga na ${liga}`);
        if (sp.fb && inv) say(`A ${b.name} é a mais bem ranqueada da região sem vaga, mas não tem caixa para os $${price.toLocaleString("pt-BR")} da vaga na ${liga}.`);
        if (!gone && !orgless) { sold.add(id); MK.ledger(st, t, price, `Venda da vaga na ${liga}`); t.slot = false; dpRefresh(st, db, t); const k = poolOf(lg, st); if (!st.fr.pools[k].includes(id)) st.fr.pools[k].push(id); }
        enter(st, db, lg, b.id, at);
        used.add(b.id);
        log.push({ lg, from: id, to: b.id, fee: buyer ? price : 0, inv, gone: !!(gone || orgless) });
        const how = inv ? `Um investidor assume e entrega a vaga para a ${b.name}.` : `A ${b.name} compra a vaga por $${price.toLocaleString("pt-BR")}.`;
        say(gone ? `A ${name} fechou e deixa a vaga na ${liga}. ${how}`
          : orgless ? `A ${name} saiu do CS e perde a vaga na ${liga}. ${how} ${pyr(st) ? `O elenco, como ${t.name}, se desfaz.` : `O elenco, como ${t.name}, vai para o VPC.`}`
          : inv ? `A ${name} vende a vaga na ${liga}. ${how} A ${name} vai para o VPC.`
          : `A ${b.name} compra a vaga da ${name} na ${liga} por $${price.toLocaleString("pt-BR")}. A ${name} vai para o VPC.`);
      }
    }
    // Expansão pelo nível da própria liga (o coeficiente não conta): 2 vagas, até 12. Em cada virada a liga soma 1 em
    // L.expRun se as 2 melhores do VPC alcançam 60% da mediana das franquias (expReady), senão volta a 0. Com o playoff de
    // acesso (st.fr.promo), 3 seguidas anunciam a expansão, feita na virada seguinte (o playoff daquele semestre fica
    // suspenso, ver promoPair); sem ele (opts.promo = false), a 4ª seguida já expande. Entra, na ordem da fila, quem tem
    // caixa para a taxa (slotPrice), dividida entre os donos das vagas. (L.top2 de save antigo não é lido.)
    for (const lg of lgs(st)) {
      const L = st.fr.lg[lg]; if (!L) continue;
      const room = Math.max(0, Math.min(2, 12 - L.slots.length - (L.open || 0))), liga = LEAGUES[lg].name;
      if (L.expAt === key) delete L.expAt;
      else {
        if (L.expAt) continue;
        L.expRun = expReady(st, db, lg, next(lg)) ? (L.expRun || 0) + 1 : 0;
        if (L.expRun < (st.fr.promo ? 3 : 4) || !room) continue;
        if (st.fr.promo) {
          L.expAt = nextKey(st);
          say(`A ${liga} terá ${L.slots.length + room} vagas a partir de ${MK.semLabel(S + 2)}. ${room > 1 ? "As 2 vagas novas vão" : "A vaga nova vai"} para a fila do VPC no fim de ${MK.semLabel(S + 1)}, para quem pagar a taxa de expansão, e o playoff de acesso da ${liga} desse semestre fica suspenso.`);
          continue;
        }
      }
      L.expRun = 0;
      const fee = slotPrice(st, lg), price = `$${fee.toLocaleString("pt-BR")}`, owners = L.slots.filter(id => alive(db, id)), add = [];
      for (const id of next(lg)) {
        if (add.length >= room) break;
        const t = db.teams[id];
        if (MK.freeCash(st, db, t) < fee) { say(`A ${t.name} não tem caixa para a taxa de expansão de ${price} e fica fora da expansão da ${liga}.`); continue; }
        MK.ledger(st, t, -fee, `Taxa de expansão da ${liga}`);
        enter(st, db, lg, id, -1); used.add(id); add.push(t); log.push({ lg, to: id, fee, exp: true });
      }
      if (!add.length) continue;
      for (const id of owners) MK.ledger(st, db.teams[id], Math.round(fee * add.length / owners.length), `Cota da expansão da ${liga}`);
      const many = add.length > 1;
      say(`A ${liga} cresce para ${L.slots.length} vagas: ${add.map(t => t.name).join(" e ")} ${many ? "pagam" : "paga"} a taxa de expansão de ${price}${many ? " cada" : ""} e ${many ? "entram" : "entra"} na liga.`);
    }
    if (pyr(st)) pyramidTurn(st, db, ctx);   // pirâmide: o VPC repõe quem saiu pela fila e não passa de 8
    ACm().turn(st, db, ctx);   // academias: fecha as de quem perdeu a vaga, abre as de quem entrou e completa todas
  }

  return { LEAGUES, POOLS, LAYOUTS, POOL_KEYS, PYRAMID, FICT, editorOrgs, noFranchiseOnly, lgs, pools, drawWait, waiting, matchList, MAJOR_SLOTS, MAJOR_SLOTS_7, VPC_N, CUP_NAME, HOSTS, LG_HOME, FOUNDING, ASCEND, buildFranchise, homeLeague, leagueOfCountry, initState, resident, importCount, importsOk, homeCC, residency,
    plan, entrants, majorSlots, lcSplit, lcOf, lastChance, majorPicks, lcLegend, majorField, leagueOrder, ligaWeeks, legsPerHalf, coefSeed, coefAdd, coefTable, coefBreak, capOf, floorOf, capOk, money, RES_AGE, RES_SEM, queue,
    capMin, capMean, BAND, HOME, poolCap, maxSal, dpOf, capLoad, dpMark, dpRefresh, teardown, POOL_SHARE, DP_SHARE, VPC_MAX, poolOf, semesterEnd, adopt, stateErrors, stateError, promoPair, promoRecord, promoMarks, promoOn, promoTurn, ensure, PROMO };
})();
if (typeof module !== "undefined") module.exports = CSLeague;
