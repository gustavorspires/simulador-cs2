// Cenário franquia: ligas com vagas fixas e um VPC (Valve Professional Circuit, a segunda divisão) por região. Aqui ficam as tabelas do cenário e a transformação
// da base. Puro: funciona no navegador (CSLeague) e no Node (module.exports).
const CSLeague = (() => {
  const MK = (typeof CSMarket !== "undefined") ? CSMarket : require("./market.js");   // os países vêm de MK.setCountries
  const RU = (typeof CSRules !== "undefined") ? CSRules : require("./rules.js");
  const E = () => (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  // VRS e temporada carregam depois deste módulo (ver js/boot.js): a referência só é pedida na hora de usar.
  const SS = () => (typeof CSSeason !== "undefined") ? CSSeason : require("./season.js");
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
    apac: { name: "PPL", full: "Pacific Professional League", region: "Ásia", slots: 8, res: "apac" }
  };
  // Copa do turno de cada liga, no idioma da região.
  const CUP_NAME = { eu: "EPL Cup", ru: "Kubok VLCS", cei: "Kubok SPL", nor: "NMCS-cupen", br: "Copa CBCS", lat: "Copa LLCS", na: "CSPL Cup", apac: "PPL Cup" };
  // Pools do VPC (Valve Professional Circuit, a segunda divisão) e as ligas que cada um alimenta.
  const VPC = r => ({ name: `VPC ${r}`, full: `Valve Professional Circuit - ${r}` });
  const POOLS = {
    eu: { ...VPC("Europe"), feeds: ["eu"] },
    ruc: { ...VPC("CIS"), feeds: ["ru", "cei"] },
    nor: { ...VPC("Nordic"), feeds: ["nor"] },
    brl: { ...VPC("LatAm"), feeds: ["br", "lat"] },
    na: { ...VPC("North America"), feeds: ["na"] },
    apac: { ...VPC("APAC"), feeds: ["apac"] }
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
  // a vaga (slot: true na liga, false no VPC).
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
  // VPC daquela liga, na ordem de ASCEND. O teto (cap0) sai de capInit; a semente do coeficiente (coef.seed)
  // sai em coefSeed, depois do VRS inicial.
  // opts.desmonte = false (opção interna, para os testes de outras regras): sem o desmonte da fundação; os elencos da base
  // ficam inteiros e a semana 0 só completa quem estiver incompleto.
  // st.fr.bo: formato das séries de liga e do VPC. MD1, vale a vitória (o padrão, o único na interface); opts.ligaBo = 3
  // (MD3 com pontos do vôlei) fica como opção interna, para os testes.
  function initState(st, db, opts = {}) {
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
    st.fr = { lg, pools, coef: { hist: [], seed: {} }, sale: {}, bo: opts.ligaBo === 3 ? 3 : 1 };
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
  }

  // Residente de uma liga: país da lista da liga (regras "eu" e "apac" inclusas) ou "formado em casa": chegou na liga
  // com até RES_AGE anos (p.resAge, idade no 1º semestre creditado) e tem RES_SEM semestres nela. Quem chegou mais velho
  // é import para sempre naquela liga. Nórdico é residente da nor e também da eu.
  const RES_AGE = 20, RES_SEM = 6;
  const ageOf = (st, p) => p.born ? st.year - p.born : 25;   // a mesma idade do mercado (market.js)
  const listed = cc => Object.values(LEAGUES).some(L => Array.isArray(L.res) && L.res.includes(cc));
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
      for (const id of [...t.players, ...(t.bench || [])]) {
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
  // Teto da liga: cap0 vezes o fator de dinheiro, nunca abaixo do teto mínimo (o 3º menor teto entre as ligas, recalculado
  // a cada consulta, então anda com o fator). Com a equipe (team), o teto dela: org do VPC (sem vaga) tem o teto do pool.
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
    if (team && !team.slot) return poolCap(st, poolOf(lg));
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
    return Object.keys(LEAGUES).map(lg => ({ lg, v: avg(lg) })).sort((a, b) => b.v - a.v || (a.lg < b.lg ? -1 : 1)).map(x => x.lg);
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
    na: ["New York", "US", "Hammerstein Ballroom", 3500], apac: ["Shanghai", "CN", "Oriental Sports Center", 18000]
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
  // Até 12, pelo VRS.
  function poolTeams(st, db, k) {
    if (!st.fr) return [];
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
    const lgs = Object.keys(LEAGUES).filter(lg => st.fr.lg[lg] && st.fr.lg[lg].slots.filter(id => alive(db, id)).length >= 4);
    for (const lg of lgs) {
      const name = `${LEAGUES[lg].name} ${tag}`;
      ligaEv({ name, short: LEAGUES[lg].name, tier: "liga", lg, org: LEAGUES[lg].name, prize: Math.round(300000 * money(lg) * wp), src: { type: "liga", lg } }, st.fr.lg[lg].slots.filter(id => alive(db, id)));
    }
    for (const k of Object.keys(POOLS)) {
      const teams = poolTeams(st, db, k);
      if (teams.length < 2) continue;
      ligaEv({ name: `${POOLS[k].name} ${tag}`, short: POOLS[k].name, tier: "asc", pool: k, org: "VPC", prize: Math.round(50000 * wp), src: { type: "liga", pool: k } }, teams);
    }
    // Copa do turno e Finals: LAN na sede da liga (lanAt).
    const mata = (o, lg, week, from, prize) => add({ ...o, tier: "liga", lg, org: LEAGUES[lg].name, size: 4, ...lanAt(lg, o.kind), inviteWeek: -1,
      prize: Math.round(prize * money(lg) * wp), fmt: { stages: [], po: { n: 4, bo: 3, final: 5 } }, phases: [{ week, run: "po" }], src: { type: "tabela", lg, from, n: 4 } });
    for (const lg of lgs) mata({ name: `${CUP_NAME[lg]} ${tag}`, short: CUP_NAME[lg], kind: "copa" }, lg, 10, "turno", 100000);
    // Internacionais: "Valve Premier Cup Seoul 2027", "Valve Major Cologne 2027" (o ano sem o semestre).
    const host = (k, label) => {
      const h = HOSTS[k][nSem % HOSTS[k].length];
      return { name: `${label} ${h[0]} ${year}`, short: `${label} ${h[0]}`, city: h[0], cc: h[1],
        venue: { g: { name: "Centro de eventos (fases iniciais)", city: h[0], cc: h[1], cap: 2000 }, p: { name: h[2], city: h[0], cc: h[1], cap: h[3] } } };
    };
    add({ ...host("msi", "Valve Premier Cup"), tier: "msi", kind: "msi", org: "Valve", size: 16, prize: Math.round(1000000 * wp), inviteWeek: -1,
      fmt: { stages: [{ type: "suico", n: 16, bo: 3, inv: 0 }], po: { n: 8, bo: 3, final: 5 } }, phases: [{ week: 11, run: "stage", k: 0 }, { week: 12, run: "po" }], src: { type: "msi" } });
    for (const lg of lgs) mata({ name: `${LEAGUES[lg].name} Finals ${tag}`, short: `${LEAGUES[lg].name} Finals`, kind: "playoffs" }, lg, 22, "total", 300000);
    const fmt = RU.clone(RU.PRESETS.major.find(p => p.id === "duas").r);
    add({ ...host("major", "Valve Major"), tier: "major", kind: "major", org: "Valve", size: 24, invSize: 8, keepOrder: true, prize: Math.round(2000000 * wp), inviteWeek: -1,
      fmt, phases: [{ week: 24, run: "stage", k: 0 }, { week: 25, run: "stage", k: 1 }, { week: 26, run: "po" }], src: { type: "franquia" } });
    // Last Chance: quadrangular de cada liga na semana 23, LAN no estúdio da sede (como a copa), todos contra todos em MD3.
    // Vem no fim da lista para não mudar o id dos outros eventos.
    for (const lg of lgs) add({ name: `${LEAGUES[lg].name} Last Chance ${tag}`, short: `${LEAGUES[lg].name} Last Chance`, kind: "lc", tier: "liga", lg, org: LEAGUES[lg].name, size: 4,
      ...lanAt(lg, "copa"), inviteWeek: -1, prize: Math.round(100000 * money(lg) * wp), fmt: { stages: [{ type: "liga", n: 4, bo: 3, legs: 1 }], po: { n: 0 } },
      phases: [0, 1, 2].map(rd => ({ week: 23, run: "stage", k: 0, rd })), src: { type: "lc", lg } });
    // Playoff de acesso: semana 26, depois do Major (vem depois dele na lista, então joga depois), LAN no estúdio da sede.
    // Os dois times saem na hora (CSLeague.promoPair). Sem prêmio.
    if (promoOn(st)) for (const lg of lgs) add({ name: `${LEAGUES[lg].name} Promotion ${tag}`, short: `${LEAGUES[lg].name} Promotion`, kind: "promo", tier: "liga", lg, org: LEAGUES[lg].name, size: 2,
      ...lanAt(lg, "copa"), inviteWeek: -1, prize: 0, fmt: { stages: [], po: { n: 2, bo: st.fr.promo.bo, final: st.fr.promo.bo } }, phases: [{ week: 26, run: "promo" }], src: { type: "promo", lg } });
    return ev;
  }
  // ---------- Coeficiente das ligas e vagas do Major ----------
  const MAJOR_SLOTS = [6, 4, 3, 3, 2, 2, 2, 2];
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
    return Object.keys(LEAGUES).filter(lg => st.fr.lg[lg]).map(lg => {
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
    return Object.fromEntries(coefTable(st).map((x, i) => [x.lg, MAJOR_SLOTS[i] || 0]));
  }
  // Potes do Major: os campeões das ligas na ordem do coeficiente, depois os vices, e assim por diante. Os 8 primeiros
  // (os campeões) vão direto à fase 2; os outros 16 jogam a fase 1.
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
  // copa do turno de cada liga) e "franquia" (o Major, pelas vagas de cada liga).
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
    if (src.type === "msi") return byV(Object.keys(LEAGUES).flatMap(lg => {
      const c = evs.find(x => x.kind === "copa" && x.lg === lg);
      return (c && c.status === "done" && c.order && c.order.length >= 2 ? c.order.slice(0, 2) : table(lg, "turno").slice(0, 2)).filter(id => alive(db, id));
    }));
    if (src.type === "franquia") {
      const picks = {};
      for (const lg of Object.keys(LEAGUES)) picks[lg] = majorPicks(st, db, lg);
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
  function adopt(st, db, t) {
    if (!st.fr || !t) return;
    if (!LEAGUES[t.lg]) t.lg = homeLeague(db, t);
    t.slot = false; dpRefresh(st, db, t);
    const k = poolOf(t.lg), P = st.fr.pools[k] = st.fr.pools[k] || [];
    if (!P.includes(t.id)) P.push(t.id);
  }

  // ---------- Vagas mudam de dono ----------
  const poolOf = lg => Object.keys(POOLS).find(k => POOLS[k].feeds.includes(lg));
  // Fila de compra de vagas de uma liga: orgs do VPC dela (elenco sem organização fica fora), na ordem da tabela final do pool no semestre. Quem ficou
  // fora do VPC (pool com mais de 12) vem depois, pelo VRS.
  function queue(st, lg) {
    if (!st.fr || !LEAGUES[lg]) return [];
    const db = st.db || { teams: {} }, k = poolOf(lg), mine = id => { const t = db.teams[id]; return !!t && t.lg === lg && !t.slot && !t.orgless && t.active !== false && !t.disbanded; };   // elenco sem organização não compra vaga
    const e = (st.events || []).find(x => x.tier === "asc" && x.pool === k);
    const out = e ? SS().ligaTable(e, "total").filter(mine) : [];
    const rest = [...new Set([...(st.fr.pools[k] || []), ...(st.teams || [])])].filter(id => mine(id) && !out.includes(id)).sort((a, b) => vrs(st, b) - vrs(st, a));
    return [...out, ...rest];
  }
  // Org entra na liga: ganha a vaga e sai do pool do VPC.
  function enter(st, db, lg, id, at) {
    const L = st.fr.lg[lg], k = poolOf(lg), t = db.teams[id];
    if (at >= 0) L.slots[at] = id; else L.slots.push(id);
    t.slot = true; t.lg = lg; dpRefresh(st, db, t);
    for (const j of Object.keys(st.fr.pools)) st.fr.pools[j] = st.fr.pools[j].filter(x => x !== id);   // quem vem de outra região sai do pool dela
    if (!st.fr.pools[k]) st.fr.pools[k] = [];
  }
  // ---------- Acesso e descenso (task 26; só com st.fr.promo) ----------
  const PROMO = { bo: 5, adv: true };
  const promoState = o => ({ bo: o.bo === 3 ? 3 : 5, adv: !!o.adv, ...(o.anual ? { anual: true } : {}), ...(o.bonus ? { bonus: o.bonus } : {}), ...(o.para ? { para: o.para } : {}), res: {}, hist: [] });
  // Save de antes da task 26: ganha o playoff com o formato padrão ao carregar. O 1º é no fim do semestre seguinte ao
  // da carga (from: índice do semestre, MK.si), para não aparecer no meio de um semestre já planejado.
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
  const poolEv = (st, lg) => (st.events || []).find(x => x.tier === "asc" && x.pool === poolOf(lg));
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
      if (t) { t.slot = false; dpRefresh(st, db, t); const k = poolOf(lg); if (alive(db, x.down) && !st.fr.pools[k].includes(x.down)) st.fr.pools[k].push(x.down); }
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
      const reg = LEAGUES[lg].region, ok = id => { const t = db.teams[id]; return fit(id) && !t.slot && !t.orgless && t.active !== false && !t.disbanded && t.players.length > 0 && t.region === reg; };
      return { q: (st.teams || []).filter(ok).sort((a, b) => vrs(st, b) - vrs(st, a) || (a < b ? -1 : 1)), fb: true };
    };
    // Vagas que ficaram abertas na virada anterior: entram agora, sem custo.
    for (const lg of Object.keys(LEAGUES)) {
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
    for (const lg of Object.keys(LEAGUES)) {
      const L = st.fr.lg[lg]; if (!L) continue;
      for (const id of [...L.slots]) {
        const t = db.teams[id], gone = !t || t.disbanded || t.active === false, orgless = !gone && !!t.orgless;
        if (!gone && !orgless && !((t.crisis && t.crisis.si === S) || (t.budget || 0) < 0)) continue;
        const sp = gone || orgless ? spare(lg) : { q: next(lg), fb: false }, q = sp.q, at = L.slots.indexOf(id), name = t ? (t.orgless && t.orgless.from) || t.name : id, liga = LEAGUES[lg].name;
        if (gone || orgless) {
          if (t) { t.slot = false; dpRefresh(st, db, t); }
          if (orgless) { const k = poolOf(lg); if (!st.fr.pools[k].includes(id)) st.fr.pools[k].push(id); }
          if (!q.length) { L.slots.splice(at, 1); L.open = (L.open || 0) + 1; say(`A vaga da ${name} na ${liga} fica aberta: ninguém da região para assumir agora.`); continue; }   // a liga não encolhe: a vaga espera a próxima virada
        } else if (!q.length) continue;
        // Fila do VPC: a 1ª com caixa paga. Regra da região (fb): a vaga é da mais bem ranqueada; sem caixa, entra o investidor.
        const price = Math.round(1.5 * capOf(st, lg)), pays = x => MK.freeCash(st, db, db.teams[x]) >= price;
        const buyer = sp.fb ? (pays(q[0]) ? q[0] : null) : q.find(pays), inv = !buyer, b = db.teams[buyer || q[0]];
        if (buyer) MK.ledger(st, b, -price, `Compra da vaga na ${liga}`);
        if (sp.fb && inv) say(`A ${b.name} é a mais bem ranqueada da região sem vaga, mas não tem caixa para os $${price.toLocaleString("pt-BR")} da vaga na ${liga}.`);
        if (!gone && !orgless) { sold.add(id); MK.ledger(st, t, price, `Venda da vaga na ${liga}`); t.slot = false; dpRefresh(st, db, t); const k = poolOf(lg); if (!st.fr.pools[k].includes(id)) st.fr.pools[k].push(id); }
        enter(st, db, lg, b.id, at);
        used.add(b.id);
        log.push({ lg, from: id, to: b.id, fee: buyer ? price : 0, inv, gone: !!(gone || orgless) });
        const how = inv ? `Um investidor assume e entrega a vaga para a ${b.name}.` : `A ${b.name} compra a vaga por $${price.toLocaleString("pt-BR")}.`;
        say(gone ? `A ${name} fechou e deixa a vaga na ${liga}. ${how}`
          : orgless ? `A ${name} saiu do CS e perde a vaga na ${liga}. ${how} O elenco, como ${t.name}, vai para o VPC.`
          : inv ? `A ${name} vende a vaga na ${liga}. ${how} A ${name} vai para o VPC.`
          : `A ${b.name} compra a vaga da ${name} na ${liga} por $${price.toLocaleString("pt-BR")}. A ${name} vai para o VPC.`);
      }
    }
    // Expansão: 2 vagas, até 12, para as 2 primeiras da fila. Com o playoff de acesso (st.fr.promo), 3 semestres seguidos no
    // top 2 do coeficiente anunciam a expansão, feita na virada seguinte; sem ele (opts.promo = false), 4 semestres.
    const top = coefTable(st).slice(0, 2).map(x => x.lg);
    for (const lg of Object.keys(LEAGUES)) {
      const L = st.fr.lg[lg]; if (!L) continue;
      if (st.fr.promo) {
        // Com acesso e descenso: a expansão é anunciada com 3 semestres no top 2 e acontece na virada seguinte, de todo jeito
        // (o playoff daquele semestre fica suspenso, ver promoPair).
        if (L.expAt !== key) {
          if (L.expAt) continue;
          L.top2 = top.includes(lg) ? (L.top2 || 0) + 1 : 0;
          if (L.top2 >= 3 && L.slots.length < 12) { L.expAt = nextKey(st); const si = MK.si(st); say(`A ${LEAGUES[lg].name} terá ${Math.min(12, L.slots.length + 2)} vagas a partir de ${MK.semLabel(si + 2)}. As 2 vagas novas vão para a fila do VPC no fim de ${MK.semLabel(si + 1)}, e o playoff de acesso da ${LEAGUES[lg].name} desse semestre fica suspenso.`); }
          continue;
        }
        delete L.expAt;
      } else {
        L.top2 = top.includes(lg) ? (L.top2 || 0) + 1 : 0;
        if (L.top2 < 4) continue;
      }
      L.top2 = 0;
      const add = next(lg).slice(0, Math.max(0, Math.min(2, 12 - L.slots.length)));
      for (const id of add) { enter(st, db, lg, id, -1); used.add(id); log.push({ lg, to: id, fee: 0, exp: true }); }
      if (add.length) say(`A ${LEAGUES[lg].name} cresce para ${L.slots.length} vagas: ${add.map(id => db.teams[id].name).join(" e ")} ${add.length > 1 ? "entram" : "entra"} na liga.`);
    }
  }

  return { LEAGUES, POOLS, CUP_NAME, HOSTS, LG_HOME, FOUNDING, ASCEND, buildFranchise, homeLeague, leagueOfCountry, initState, resident, importCount, importsOk, homeCC, residency,
    plan, entrants, majorSlots, lcSplit, lcOf, lastChance, majorPicks, lcLegend, majorField, leagueOrder, ligaWeeks, legsPerHalf, coefSeed, coefAdd, coefTable, coefBreak, capOf, floorOf, capOk, money, RES_AGE, RES_SEM, queue,
    capMin, capMean, BAND, HOME, poolCap, maxSal, dpOf, capLoad, dpMark, dpRefresh, teardown, POOL_SHARE, DP_SHARE, VPC_MAX, poolOf, semesterEnd, adopt, stateErrors, stateError, promoPair, promoRecord, promoMarks, promoOn, promoTurn, ensure, PROMO };
})();
if (typeof module !== "undefined") module.exports = CSLeague;
