// Cenário franquia: ligas com vagas fixas e um Ascend por liga. Aqui ficam as tabelas do cenário e a transformação
// da base. Puro: funciona no navegador (CSLeague) e no Node (module.exports).
const CSLeague = (() => {
  const MK = (typeof CSMarket !== "undefined") ? CSMarket : require("./market.js");   // os países vêm de MK.setCountries
  // Ligas: região, número de vagas e residentes (lista de países; "eu" e "apac" são regras, ver leagueOfCountry).
  const LEAGUES = {
    eu: { name: "Liga Europeia", region: "Europa", slots: 10, res: "eu" },
    ru: { name: "Liga Russa", region: "Europa", slots: 8, res: ["RU"] },
    cei: { name: "Liga CEI", region: "Europa", slots: 6, res: ["UA", "KZ", "BY", "UZ", "KG", "TJ", "TM", "AM", "GE", "AZ", "MD"] },
    nor: { name: "Liga Nórdica", region: "Europa", slots: 8, res: ["DK", "SE", "NO", "FI", "IS"] },
    br: { name: "Liga Brasileira", region: "Américas", slots: 8, res: ["BR"] },
    lat: { name: "Liga Latina", region: "Américas", slots: 6, res: ["AR", "CL", "UY", "MX", "PE", "CO", "VE", "EC", "BO", "PY", "GT", "CR"] },
    na: { name: "Liga Norte-americana", region: "Américas", slots: 8, res: ["US", "CA"] },
    apac: { name: "Liga Ásia-Pacífico", region: "Ásia", slots: 8, res: "apac" }
  };
  // Pools de Ascend e as ligas que cada um alimenta.
  const POOLS = {
    eu: { name: "Ascend Europeu", feeds: ["eu"] },
    ruc: { name: "Ascend Russo e CEI", feeds: ["ru", "cei"] },
    nor: { name: "Ascend Nórdico", feeds: ["nor"] },
    brl: { name: "Ascend Brasileiro e Latino", feeds: ["br", "lat"] },
    na: { name: "Ascend Norte-americano", feeds: ["na"] },
    apac: { name: "Ascend Ásia-Pacífico", feeds: ["apac"] }
  };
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
  // Orgs do Ascend, pela liga que cada uma disputa.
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
  const BY_REGION = { "Europa": "eu", "Américas": "na", "Ásia": "apac" };

  // Liga de um país, ou null. As listas vêm antes das regras da Europeia e da Ásia-Pacífico.
  function leagueOfCountry(cc) {
    if (!cc) return null;
    const lg = Object.keys(LEAGUES).find(k => Array.isArray(LEAGUES[k].res) && LEAGUES[k].res.includes(cc));
    if (lg) return lg;
    const big = MK.bigOf(cc);
    return big === "Europa" ? "eu" : big === "Ásia" ? "apac" : null;
  }
  // Regra geral, para org fora das tabelas: país da org, país de 3 ou mais titulares e, por fim, a região.
  function homeLeague(db, t) {
    const own = leagueOfCountry(t.country || (t.recruit && t.recruit.pref && t.recruit.pref[0]));
    if (own) return own;
    const n = {};
    for (const id of t.players.slice(0, 5)) { const p = db.players[id]; if (p && p.country) n[p.country] = (n[p.country] || 0) + 1; }
    const cc = Object.keys(n).find(c => n[c] >= 3);
    return leagueOfCountry(cc) || BY_REGION[t.region] || "eu";
  }
  // Cópia da base com renomes, regiões, orgs de volta e orgs novas. Cada equipe ativa ganha a liga (lg) e
  // a vaga (slot: true na liga, false no Ascend).
  function buildFranchise(gdb) {
    const db = JSON.parse(JSON.stringify(gdb));
    const mapKeys = Object.keys((Object.values(db.teams)[0] || {}).maps || {});
    for (const [id, [name, tag, cc, color]] of Object.entries(NEW_ORGS)) {
      if (db.teams[id]) continue;
      const maps = Object.fromEntries(mapKeys.map((m, i) => [m, 70 + (id.length + i * 5) % 12]));
      db.teams[id] = { id, name, tag, region: "Europa", color, maps, players: [], recruit: { scope: "country", pref: [cc], fixed: 1 } };
    }
    for (const [id, [name, tag]] of Object.entries(RENAMES)) if (db.teams[id]) Object.assign(db.teams[id], { name, tag });
    for (const [id, region] of Object.entries(MOVES)) if (db.teams[id]) db.teams[id].region = region;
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
  // Ascend daquela liga, na ordem de ASCEND. O teto (cap0) e o coeficiente inicial (coef.seed) vêm em tarefas próprias.
  function initState(st, db) {
    const lg = {}, taken = new Set();
    for (const [k, ids] of Object.entries(FOUNDING)) {
      const slots = [];
      for (const id of ids) {
        let pick = db.teams[id] ? id : Object.keys(ASCEND).find(a => ASCEND[a] === k && db.teams[a] && db.teams[a].active !== false && !taken.has(a));
        if (!pick) continue;
        taken.add(pick); slots.push(pick); db.teams[pick].slot = true;
      }
      lg[k] = { slots, cap0: 0, k: 1, top2: 0 };
    }
    const pools = {};
    for (const [k, p] of Object.entries(POOLS)) pools[k] = st.teams.filter(id => { const t = db.teams[id]; return t && !t.slot && p.feeds.includes(t.lg); });
    st.fr = { lg, pools, coef: { hist: [], seed: {} }, sale: {} };
  }

  // Residente de uma liga: país da lista da liga (regras "eu" e "apac" inclusas) ou 4 semestres jogando nela.
  // Nórdico é residente da nor e também da eu.
  function resident(p, lg) {
    if (!p || !LEAGUES[lg]) return false;
    if (((p.res || {})[lg] || 0) >= 4) return true;
    const res = LEAGUES[lg].res, cc = p.country;
    if (Array.isArray(res)) return res.includes(cc);
    const big = MK.bigOf(cc);
    if (res === "eu") return big === "Europa" && !LEAGUES.ru.res.includes(cc) && !LEAGUES.cei.res.includes(cc);
    if (res === "apac") return big === "Ásia" && !LEAGUES.cei.res.includes(cc);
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
  // 1 semestre de residência nela. Quem chega na janela não conta esse semestre.
  function residency(st, db) {
    if (!st.fr) return;
    const key = st.year + "-" + st.sem;
    if (st.fr.resAt === key) return;
    st.fr.resAt = key;
    for (const t of Object.values(db.teams)) {
      if (!t.lg || t.active === false) continue;
      for (const id of [...t.players, ...(t.bench || [])]) {
        const p = db.players[id]; if (!p) continue;
        p.res = p.res || {};
        p.res[t.lg] = (p.res[t.lg] || 0) + 1;
      }
    }
  }

  return { LEAGUES, POOLS, FOUNDING, ASCEND, buildFranchise, homeLeague, leagueOfCountry, initState, resident, importCount, importsOk, homeCC, residency };
})();
if (typeof module !== "undefined") module.exports = CSLeague;
