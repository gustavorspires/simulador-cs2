// Modo temporada: circuito fictício com ligas regionais, torneios tier 1 e 2, last chance e Major.
// Lógica pura (sem DOM). Depende de CSEngine. Funciona no navegador e no Node.
const CSSeason = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const MK = (typeof CSMarket !== "undefined") ? CSMarket : require("./market.js");
  const AW = (typeof CSAwards !== "undefined") ? CSAwards : require("./awards.js");
  const CH = (typeof CSChem !== "undefined") ? CSChem : require("./chem.js");
  const PR = (typeof CSPress !== "undefined") ? CSPress : require("./press.js");
  const HL = (typeof CSHltv !== "undefined") ? CSHltv : require("./hltv.js");
  const NC = (typeof CSNations !== "undefined") ? CSNations : require("./nations.js");
  const ST = (typeof CSStories !== "undefined") ? CSStories : require("./stories.js");
  const VR = (typeof CSVrs !== "undefined") ? CSVrs : require("./vrs.js");
  const RU = (typeof CSRules !== "undefined") ? CSRules : require("./rules.js");
  const ME = (typeof CSMeta !== "undefined") ? CSMeta : require("./meta.js");
  const SC = (typeof CSScene !== "undefined") ? CSScene : require("./scene.js");
  const CO = (typeof CSCoach !== "undefined") ? CSCoach : require("./coach.js");
  const LG = (typeof CSLeague !== "undefined") ? CSLeague : require("./league.js");
  const AC = (typeof CSAcademy !== "undefined") ? CSAcademy : require("./academy.js");
  // Regras da temporada já completas (save antigo: as padrão). Guardadas por objeto para não refazer a cada série.
  const RCACHE = new WeakMap(), RDEF = RU.normalize(null);
  const SEM = RU.SEM_WEEKS;   // semanas do semestre (a janela de transferências é a SEM + 1)
  const R = st => { if (!st.rules) return RDEF; let x = RCACHE.get(st.rules); if (!x) { x = RU.normalize(st.rules); RCACHE.set(st.rules, x); } return x; };
  // Pontos do ranking oficial (VRS): decidem convites, vagas, seeds e a posição no mercado. O ELO segue por dentro,
  // como estimativa de força para o motor (chance esperada nos mapas, zebras).
  const rv = (st, id) => VR.pts(st, id);
  // ELO levado para a escala do VRS (ponto de partida de equipes sem VRS real e de saves antigos).
  const eloToVrs = elo => Math.round(935 + ((elo || 1350) - 1350) * 1025 / 450);
  const D = (typeof CS_DATA !== "undefined") ? CS_DATA : require("../data-node.js");
  if (typeof CS_DATA !== "undefined") MK.setCountries(CS_DATA.countries);
  const REGIONS = ["Américas", "Ásia", "Europa"];
  const TIERS = RU.TIERS, TP = RU.T;   // propriedades de cada tier (ver rules.js)
  // Organizadoras fictícias. Nexus (com a marca Arena para ligas e tier 2), Vertex (com a Vertex Rising) e Meridian.
  const MAJOR_ORGS = ["Nexus", "Vertex", "Meridian"];
  const REG_LABEL = { "Américas": "Américas", "Ásia": "Ásia-Pacífico", "Europa": "Europa" };
  // Vagas diretas no Major (fases 2 e 3): definidas pelo top 16 do Major anterior. Valor inicial:
  // RMRs: quantas equipes cada uma convida e quantas vão à fase 1 do Major.
  // Qualifiers regionais (online, na semana anterior): vagas por região e tamanho da chave.
  const QUAL = {
    t1: { slots: { "Europa": 1, "Américas": 1, "Ásia": 1 }, size: { "Europa": 32, "Américas": 16, "Ásia": 16 } },
    t2: { slots: { "Europa": 4, "Américas": 2, "Ásia": 2 }, size: { "Europa": 32, "Américas": 16, "Ásia": 16 } }
  };
  const RMR = { "Europa": { size: 16, kind: "swiss16", slots: 6 }, "Américas": { size: 16, kind: "swiss16", slots: 6 }, "Ásia": { size: 8, kind: "gsl8", slots: 4 } };
  // ---------- Calendário em blocos ----------
  // 7 blocos de 3 semanas (1 a 21): classificatórios em cascata, depois grupos/suíço e playoffs de um tier 1, um tier 2 e
  // um tier 3 ao mesmo tempo. No padrão, RMRs na semana 22 e Major de 23 a 26 (ver rules.js: calendário e regras).
  // Vagas: tier 1 = 12 pelo ranking + classificatórios (2 EU, 1 AM, 1 AS); tier 2 = 8 melhores fora do tier 1 + abertos
  // (4 EU, 2 AM, 2 AS); tier 3 = só abertos (8 EU, 4 AM, 4 AS), com quem não joga tier 1 nem 2 no bloco.
  const BQ = {
    t1: { inv: 12, slots: { "Europa": 2, "Américas": 1, "Ásia": 1 }, size: { "Europa": 16, "Américas": 8, "Ásia": 8 } },
    t2: { inv: 8, slots: { "Europa": 4, "Américas": 2, "Ásia": 2 }, size: { "Europa": 32, "Américas": 16, "Ásia": 16 } },
    t3: { inv: 0, slots: { "Europa": 8, "Américas": 4, "Ásia": 4 }, size: { "Europa": 32, "Américas": 16, "Ásia": 16 } }
  };
  // ---------- Sedes ----------
  // Cada organizadora tem um estúdio (grupos, ligas e eventos de estúdio) e as arenas onde faz playoffs.
  // [cidade, país, local, lugares]. Regras: playoffs de tier 1 em arena de 10 mil lugares ou mais; Major em 15 mil
  // ou mais; tier 2 em pavilhão ou centro de convenções; tier 3 em estúdio ou salão de até 3 mil. RMRs em estúdio.
  const STUDIO = {
    Nexus: ["Colônia", "DE", "Estúdio Nexus"], Vertex: ["Copenhague", "DK", "Estúdio Vertex"], CSL: ["Bucareste", "RO", "Estúdio CSL"],
    MLG: ["Columbus", "US", "Estúdio MLG"], ESA: ["Leipzig", "DE", "Estúdio ESA"], CORTEX: ["Praga", "CZ", "Estúdio CORTEX"],
    CTC: ["Brno", "CZ", "Estúdio CTC"], Pulse: ["São Paulo", "BR", "Estúdio Pulse"]
  };
  const VENUES = {
    Nexus: [["Katowice", "PL", "Spodek", 11500], ["Colônia", "DE", "LANXESS Arena", 18500], ["Rio de Janeiro", "BR", "Farmasi Arena", 19000],
      ["Melbourne", "AU", "Rod Laver Arena", 15000], ["Sydney", "AU", "Qudos Bank Arena", 21000], ["Dallas", "US", "Kay Bailey Hutchison Convention Center", 10000]],
    Vertex: [["Copenhague", "DK", "Royal Arena", 16000], ["Lisboa", "PT", "MEO Arena", 20000], ["Londres", "GB", "OVO Arena Wembley", 12500],
      ["Abu Dhabi", "AE", "Etihad Arena", 18000], ["Hong Kong", "HK", "AsiaWorld-Arena", 14000]],
    VertexStudio: [["Valeta", "MT", "Estúdio Vertex Malta", 1000]],
    CSL: [["Cluj-Napoca", "RO", "BT Arena", 10000], ["Astana", "KZ", "Barys Arena", 12000], ["Belgrado", "RS", "Belgrade Arena", 19000],
      ["Riad", "SA", "Arena do Boulevard City", 10000], ["Istambul", "TR", "Sinan Erdem Dome", 16000]],
    CSLRising: [["Bucareste", "RO", "Sala Polivalentă", 5300], ["Belgrado", "RS", "Hala Aleksandar Nikolić", 5800], ["Tbilisi", "GE", "Tbilisi Sports Palace", 5000]],
    MLG: [["Columbus", "US", "Nationwide Arena", 18500], ["Las Vegas", "US", "T-Mobile Arena", 20000], ["Cidade do México", "MX", "Arena CDMX", 22000],
      ["Buenos Aires", "AR", "Movistar Arena", 15000], ["Santiago", "CL", "Movistar Arena", 15000]],
    MLGPro: [["Atlanta", "US", "Fox Theatre", 4600], ["Toronto", "CA", "Coca-Cola Coliseum", 8000], ["São Paulo", "BR", "Expo Center Norte", 5000], ["Orlando", "US", "Orange County Convention Center", 5000]],
    ESA: [["Jönköping", "SE", "Elmia", 5000], ["Malmö", "SE", "Malmö Arena", 13000], ["Valência", "ES", "Feria Valencia", 5000], ["Hannover", "DE", "Hannover Messe", 5000],
      ["Melbourne", "AU", "Melbourne Convention Centre", 5000]],
    ESAOpen: [["Leipzig", "DE", "Leipziger Messe", 2000], ["Atenas", "GR", "Tae Kwon Do Stadium", 2500], ["Wrocław", "PL", "Hala Orbita", 3000], ["Lyon", "FR", "Halle Tony Garnier", 2500]],
    CORTEX: [["Praga", "CZ", "O2 universum", 4500], ["Varsóvia", "PL", "Torwar", 4800], ["Budapeste", "HU", "MTK Sportpark", 2000], ["Zagreb", "HR", "Dom sportova", 5000],
      ["Liubliana", "SI", "Hala Tivoli", 4500], ["Sófia", "BG", "Universiada Hall", 4000]],
    CTC: [["Brno", "CZ", "Estúdio CTC", 500], ["Tartu", "EE", "Salão de eventos", 1500], ["Novi Sad", "RS", "Salão de eventos", 1500], ["Poznań", "PL", "Salão de eventos", 1500],
      ["Košice", "SK", "Salão de eventos", 1500], ["Plovdiv", "BG", "Salão de eventos", 1500], ["Kaunas", "LT", "Salão de eventos", 1500], ["Split", "HR", "Salão de eventos", 1500]],
    Pulse: [["São Paulo", "BR", "Estúdio Pulse", 800], ["Buenos Aires", "AR", "Salão de eventos", 2000], ["Cidade do México", "MX", "Salão de eventos", 2000],
      ["Xangai", "CN", "Salão de eventos", 2000], ["Sydney", "AU", "Salão de eventos", 2000], ["Ulan Bator", "MN", "Steppe Arena", 2600]]
  };
  // Todas as sedes, para as organizadoras do cenário do zero escolherem as da própria região.
  const ALL_VENUES = [...new Map(Object.values(VENUES).flat().map(v => [v[0] + "|" + v[2], v])).values()];
  // Primeira fase: sempre na mesma cidade da arena, num estúdio montado pela organizadora (tier 1) ou num pavilhão
  // (tier 2). Assim o elenco viaja uma vez só e um problema de visto vale para o campeonato inteiro.
  const firstPhaseVenue = (org, tier, p) => TP(tier).firstPhase === "pavilhao"
    ? { name: `Pavilhão de eventos de ${p.city}`, city: p.city, cc: p.cc, cap: 1500 }
    : { name: `Estúdio ${org} ${p.city}`, city: p.city, cc: p.cc, studio: true, cap: 500 };
  // Qual lista de sedes cada evento da grade usa (a organizadora pode ter listas diferentes por nível).
  const VENUE_LIST = { "Vertex|t1|3": "VertexStudio", "CSL|t2": "CSLRising", "MLG|t2": "MLGPro", "ESA|t3": "ESAOpen" };
  // RMRs: sempre no mesmo estúdio de cada região, sem público.
  const RMR_HOST = { "Europa": ["Valeta", "MT", "Estúdio Vertex Malta"], "Américas": ["Columbus", "US", "Estúdio MLG"], "Ásia": ["Xangai", "CN", "Estúdio Xangai"] };
  // Grade de cada bloco: [organizadora, nome, formato, premiação]. {c} = cidade, {n} = número da temporada CSL.
  const GRID = {
    t1: [["Nexus", "Nexus Kickoff {c}", "de16", 1000000], ["CSL", "CSL Season {n} · {c}", "swiss16", 1250000], ["Vertex", "Vertex {v} {c}", "de16", 1000000],
      ["MLG", "MLG {c}", "swiss16", 1250000], ["CSL", "CSL Season {n} · {c}", "de16", 1250000], ["Nexus", "Nexus Masters {c}", "de16", 1500000], ["Vertex", "Vertex Finals {c}", "swiss16", 1000000]],
    t2: [["ESA", "ESA Challenger {c}", "swiss16", 300000], ["CORTEX", "CORTEX Series {c}", "de16", 250000], ["CSL", "CSL Rising Season {n} · {c}", "swiss16", 300000],
      ["ESA", "ESA Challenger {c}", "de16", 300000], ["MLG", "MLG Pro Circuit {c}", "swiss16", 400000], ["CORTEX", "CORTEX Series {c}", "de16", 250000], ["CSL", "CSL Rising Season {n} · {c}", "de16", 300000]],
    t3: [["CTC", "CTC Cup {c}", "de16", 80000], ["ESA", "ESA Open {c}", "de16", 100000], ["Pulse", "Pulse Series {c}", "swiss16", 120000],
      ["CTC", "CTC Cup {c}", "de16", 80000], ["Pulse", "Pulse Series {c}", "swiss16", 120000], ["ESA", "ESA Open {c}", "de16", 100000], ["CTC", "CTC Cup {c}", "de16", 80000]]
  };

  // Major: rodízio de regiões alinhado com as organizadoras.
  const MAJOR_ROT = [
    { reg: "Europa", org: "Nexus", arenas: [["Colônia", "DE", "LANXESS Arena", 18500], ["Paris", "FR", "Accor Arena", 20000], ["Copenhague", "DK", "Royal Arena", 16000],
      ["Estocolmo", "SE", "Avicii Arena", 16000], ["Antuérpia", "BE", "Sportpaleis", 23000], ["Budapeste", "HU", "MVM Dome", 20000]] },
    { reg: "América do Norte", org: "MLG", arenas: [["Austin", "US", "Moody Center", 16000], ["Las Vegas", "US", "T-Mobile Arena", 20000], ["Columbus", "US", "Nationwide Arena", 18500]] },
    { reg: "América do Sul", org: "CSL", arenas: [["Rio de Janeiro", "BR", "Farmasi Arena", 19000], ["Buenos Aires", "AR", "Movistar Arena", 15000], ["Santiago", "CL", "Movistar Arena", 15000]] },
    { reg: "Ásia/Oceania", org: "Vertex", arenas: [["Xangai", "CN", "Oriental Sports Center", 18000], ["Sydney", "AU", "Qudos Bank Arena", 21000]] }
  ];
  // Vagas diretas no Major (regras da Valve): base 5/2/1 nos Stages 3 e 2; depois, o Stage 3 de cada região = equipes
  // dela nos playoffs do Major anterior, e o Stage 2 = equipes dela que passaram do Stage 2. Stage 1: 6/6/4 pelos RMRs.
  const MAJOR_BASE = { s3: { "Europa": 5, "Américas": 2, "Ásia": 1 }, s2: { "Europa": 5, "Américas": 2, "Ásia": 1 } };

  // ---------- Utilidades ----------
  const hash = (...xs) => E.hashStr(xs.join("|"));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function weekDates(year, sem, week) {
    // Semana 1 do 1º semestre começa na primeira segunda-feira de janeiro; do 2º, na primeira de julho.
    const d = new Date(Date.UTC(year, sem === 1 ? 0 : 6, 1));
    while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
    d.setUTCDate(d.getUTCDate() + (week - 1) * 7);
    const end = new Date(d); end.setUTCDate(end.getUTCDate() + 6);
    return [d, end];
  }
  const initialElo = t => t.vrsPts ? Math.round(1350 + (t.vrsPts - 935) / 1025 * 450) : 1400;
  const regionOf = t => REGIONS.includes(t && t.region) ? t.region : "Europa";

  // ---------- Estado ----------
  // A temporada tem um mundo próprio (elencos, contratos, dinheiro): o mercado mexe nele, nunca na base global.
  const cloneWorld = db => JSON.parse(JSON.stringify({ players: db.players, teams: db.teams }));
  // opts.cenario: "atual" (a base de dados como está), "zero" (cenário fictício do começo; ver docs/CENARIO.md) ou
  // "franquia" (ligas com vagas fixas e VPC; ver js/core/league.js). opts.layout: "piramide" (padrão) ou "classico".
  function newSeason(gdb, year = 2027, seedBase, rules, opts = {}) {
    const zero = opts.cenario === "zero", fran = opts.cenario === "franquia";
    seedBase = seedBase ?? Math.floor(Math.random() * 1e9);
    if (!fran) gdb = LG.noFranchiseOnly(gdb);
    const auto = zero && !rules;   // sem regras escolhidas, a "Valve" do cenário do zero muda as regras com o tempo
    if (zero) { gdb = SC.buildZero(gdb, D.countries || {}, seedBase, year); if (!rules) rules = SC.startRules(); }
    // Franquia: temporada nova na pirâmide (7 ligas, VPC por liga e fila); opts.layout = "classico" (opção interna, para os
    // testes das regras antigas) monta as 8 ligas de antes.
    const layout = opts.layout === "classico" ? "classico" : "piramide";
    if (fran) gdb = LG.buildFranchise(gdb, layout);
    const db = cloneWorld(gdb);
    const teams = Object.values(db.teams).filter(t => t.active !== false).map(t => t.id);   // inativas ficam de fora (reservas)
    const st = {
      v: 3, year, firstYear: year, sem: 1, week: 1, seedBase,
      teams, elo: {}, eloHist: {}, eloPrev: {}, fatigue: {}, earnings: {}, titles: {}, played: {},
      events: [], news: [], pstats: {}, history: [], lastNo1: null, homeFix: true, sv: MIGRATIONS.length, ...STATE_FIELDS()
    };
    for (const t of Object.values(db.teams)) if (!t.home) t.home = t.region;   // região de casa (ver migração 5)
    for (const id of teams) { st.elo[id] = initialElo(db.teams[id]); st.eloHist[id] = [st.elo[id]]; st.fatigue[id] = 0; st.earnings[id] = 0; st.titles[id] = []; }
    if (rules) st.rules = RU.normalize(rules);
    if (fran) { st.rules = st.rules || RU.normalize(null); st.rules.world.bench = 1; }   // franquia: banco de 1 vaga
    st.db = db;
    MK.init(st, db, CTX);
    if (!fran) MK.fillStart(st, db, CTX);   // equipe com elenco incompleto completa com livres (franquia: só na semana 0)
    if (zero) {
      st.scene = SC.initScene(year); if (!auto) st.scene.valve.fixed = true;
      // Caixa e patrocínio do começo na escala do dinheiro da região (o mercado foi criado antes do estado do cenário).
      for (const id of teams) { const t = db.teams[id], k = MK.zMoney(st, t); if (k != null) { t.budget = Math.round((t.budget || 0) * k); if (t.spon != null) t.spon = Math.round(t.spon * k); } }
      MK.eraHiring(st, db);
      // Sem histórico, o ranking inicial sai da força dos elencos (senão todos empatam e a ordem do catálogo decide os convites).
      for (const id of teams) { const t = db.teams[id], o = t.players.slice(0, 5).map(p => E.ovr(db.players[p])); st.elo[id] = st.eloHist[id][0] = Math.round(1400 + 15 * (o.reduce((a, b) => a + b, 0) / (o.length || 1) - 67)); }
    } else if (fran) LG.initState(st, db, { layout, ligaBo: opts.ligaBo, desmonte: opts.desmonte, promo: opts.promo, band: opts.band, home: opts.home, acad: opts.acad });   // as orgs são as das tabelas: nenhuma org nova do mercado
    else MK.addFranchise(st, db, CTX);
    VR.init(st, db, (t, id) => t.vrsPts != null ? t.vrsPts : eloToVrs(st.elo[id]));
    if (fran) LG.coefSeed(st, db);   // semente do coeficiente das ligas: precisa do VRS inicial
    st.pool = startPool(st);
    MK.ensureStyles(db);
    for (const m of st.pool) if (!E.defaultPool().includes(m)) CH.newMap(st, db, m, st.pool, (year * 2) * SEM + 1);   // mapa fora da pool padrão: equipes começam do zero nele
    // Quem começa num time do top 20 já tem carreira de alto nível fora do simulador (critério da revelação).
    // Franquia: o desmonte deixa as equipes com menos de 5 (fora do rankList), então a ordem é a do VRS de todas as equipes e
    // o elenco é o da base (quem ficou e quem saiu no desmonte, em st.fr.pre.out). Equipe vazia não conta.
    const vetTop = fran ? st.teams.filter(id => db.teams[id] && (db.teams[id].players.length || ((st.fr.pre || {}).out || {})[id])).sort((a, b) => rv(st, b) - rv(st, a)).slice(0, 20) : rankList(st, db).slice(0, 20);
    st.vet0 = vetTop.flatMap(id => [...db.teams[id].players, ...((st.fr && st.fr.pre && st.fr.pre.out[id]) || [])]);
    CO.ensure(st, db);   // técnicos: um por equipe no cenário atual, nenhum no do zero
    setupSemester(st, db);
    // Franquia: começa na semana 0. Os tetos saem da folha da base como veio, o desmonte já foi feito (CSLeague.initState)
    // e os elencos só se completam na semana 0 (MK.preseason: mercado livre e depois o preenchimento automático).
    if (fran) st.week = 0;
    return st;
  }
  // Pool inicial: a das regras (de 5 a 9 mapas que existem) ou a padrão.
  function startPool(st) {
    const all = (D.maps || []).map(m => m.id), p = (R(st).maps.pool || []).filter(id => all.includes(id));
    return p.length >= 5 && p.length <= 9 ? [...new Set(p)] : E.defaultPool();
  }
  // ---------- Save: campos, migrações e sincronização com os dados ----------
  // Campos de estado que os módulos preenchem ao longo do jogo. A temporada nova já nasce com todos; save antigo ganha
  // os que faltam na migração. Assim nenhum módulo precisa de "st.x = st.x || {}" no meio do jogo.
  const STATE_FIELDS = () => ({ prov: {}, tmaps: {}, wload: {}, absent: {}, mapVotes: [], honors: {}, roty: {}, toy: {}, yrEv: [], pev: {}, mapIn: {},
    alog: [], nations: {}, pressDone: {}, pressSubj: {}, pressRev: {}, press: [], career: {}, hof: [], records: {} });
  // Migrações, em ordem. st.sv guarda quantas já rodaram; a carga roda só as que faltam. Save de antes desta lista
  // (sem st.sv) passa por todas, e cada uma confere se ainda tem o que fazer.
  const MIGRATIONS = [
    // 1. Mercado, rotação de mapas e VRS (saves de antes de cada um).
    (st, gdb) => {
      if (!st.db) st.db = cloneWorld(gdb);
      if (!st.mkt) MK.init(st, st.db, CTX);
      if (!st.pool) st.pool = E.defaultPool();
      if (!st.vrs) VR.init(st, st.db, (t, id) => eloToVrs(st.elo[id]));   // o ELO vira o ponto de partida
      else VR.repair(st, st.db);                                         // VRS 1: devolve o histórico de quem trocou aos poucos
    },
    // 2. Primeira fase na cidade da arena: eventos ainda não começados passam para um estúdio local.
    st => {
      for (const e of st.events || []) {
        const v = e.venue;
        if (e.status === "upcoming" && v && v.g && v.p && v.g.city !== "Online" && v.g.city !== v.p.city) v.g = firstPhaseVenue(e.org, e.tier, v.p);
      }
    },
    // 3. Personalidade removida; carreira (títulos e MVPs) a partir dos prêmios dos eventos.
    st => {
      for (const p of Object.values(st.db.players)) if (p.trait !== undefined) delete p.trait;
      if (st.career && Object.keys(st.career).length) return;
      st.career = {};
      for (const y of st.yrEv || []) {
        const c = pid => st.career[pid] = st.career[pid] || { maps: 0, s: E.blankStats(), titles: 0, t1: 0, majors: 0, mvps: 0, majorMvps: 0, top20: [] };
        for (const [pid, v] of Object.entries(y.pl || {})) if (v[3] === 0) { const x = c(pid); x.titles++; if (y.t === "t1") x.t1++; if (y.t === "major") x.majors++; }
        if (y.mvp) { const x = c(y.mvp); x.mvps++; if (y.t === "major") x.majorMvps++; }
      }
    },
    // 4. Ranking CSTV com o líder de cada parte no teto.
    st => { if (!st.hl) HL.backfill(st, st.db); else if ((st.hl.v || 1) < 4) HL.compute(st, st.db); },
    // 5. Região de casa (temporadas antigas não tinham): a região original da organização na base.
    (st, gdb) => {
      if (st.homeFix) return;
      for (const [id, t] of Object.entries(st.db.teams)) { if (t.home) continue; t.home = (gdb.teams[id] && gdb.teams[id].region) || t.region; t.region = t.home; }
      st.homeFix = true;
    },
    // 6. Campos de estado preenchidos de uma vez.
    st => { const F = STATE_FIELDS(); for (const k of Object.keys(F)) if (st[k] == null) st[k] = F[k]; },
    // 7. Receitas para todos os eventos (formatos, classificatórios, RMRs, Ascend), fontes de convite, rodadas e séries
    //    com tipo; ligas regionais (calendário antigo) encerradas.
    st => recipesForOldEvents(st)
  ];
  function migrate(st, gdb) {
    for (let i = st.sv || 0; i < MIGRATIONS.length; i++) MIGRATIONS[i](st, gdb);
    st.sv = MIGRATIONS.length;
  }
  // Converte eventos de saves de antes das receitas. Fases já jogadas guardam os dados como antes (e.groups, e.swiss,
  // e.a4...): aqui ganham o registro da fase (e.stages) para os playoffs seguirem pela receita.
  function recipesForOldEvents(st) {
    const major = (st.events || []).find(RU.isMajor);
    const roundTipo = (e, rd) => {
      const L = rd.label || "";
      if (/^Playoffs · /.test(L)) return ["playoffs", L.slice(11)];
      if (/^Desempate · /.test(L)) return ["desempate", L.slice(12)];
      if (/^Chave · /.test(L)) return [e.a4 ? "regional" : "chave", L.slice(8)];
      const f = /^Fase (\d+) · rodada (\d+)/.exec(L); if (f) return ["suico", `Rodada ${f[2]}`, +f[1] - 1];
      const sw = /^Swiss · rodada (\d+)/.exec(L); if (sw) return ["suico", `Rodada ${sw[1]}`];
      const gr = /^Grupos · rodada (\d+)/.exec(L); if (gr) return ["pontos", `Rodada ${gr[1]}`];
      if (/^Grupos/.test(L)) return ["grupo"];
      return [null];
    };
    for (const e of st.events || []) {
      for (const rd of e.rounds || []) {
        if (rd.tipo) continue;
        const [tipo, col, stg] = roundTipo(e, rd);
        if (!tipo) continue;
        rd.tipo = tipo; if (col) rd.col = col; if (stg != null) rd.stg = stg;
        for (const x of rd.list) { x.tp = tipo; if (tipo === "playoffs" && col === "Final") x.fin = 1; }
      }
      for (const c of e.series || []) {
        if (c.tp) continue;
        const L = c.stage || "";
        if (/^Playoffs/.test(L)) { c.tp = "playoffs"; if (/Final$/.test(L)) c.fin = 1; }
        else if (/^Desempate/.test(L)) c.tp = "desempate";
      }
      if (e.fmt) continue;
      const runs = (e.phases || []).map(p => p.run);
      const toStage = (k = 0) => p => ({ week: p.week, run: "stage", k });
      if (e.tier === "league") { if (e.status !== "done") e.status = "done"; e.phases = []; e.fmt = { stages: [], po: {} }; continue; }
      if (runs.includes("qualifier")) { e.fmt = { stages: [], po: { type: "chave" } }; e.src = { type: "aberta" }; e.phases = e.phases.map(p => ({ week: p.week, run: "po" })); continue; }
      if (runs.includes("ascendGroups")) {
        e.fmt = { stages: [{ type: "regional" }], po: { n: 8, bo: 3, final: 3 } }; e.src = { type: "livres" };
        e.phases = e.phases.map(p => p.run === "ascendGroups" ? toStage()(p) : { week: p.week, run: "po" });
        if (e.a4) {
          const T = e.table || {}, q = REGIONS.flatMap(r => e.a4.adv[r] || []);
          e.a4.groups.forEach(G => G.order = [...G.teams].sort((x, y) => (T[y].pts - T[x].pts) || (T[y].rd - T[x].rd)));
          e.stages = [{ n: 1, type: "regional", groups: e.a4.groups, table: T, adv: q, out: e.teams.filter(id => !q.includes(id)), reseed: true }];
        }
        continue;
      }
      if (runs.includes("rmrClose")) {
        const gsl = runs.includes("gslGroups");
        e.fmt = { stages: [gsl ? { type: "gsl", n: e.size, bo: 3, inv: 0 } : { type: "suico", n: e.size, bo: "misto", inv: 0 }], po: { type: "vagas", n: e.slots } };
        e.src = { type: "regiao", region: e.rmr }; if (major) e.parent = major.id;
        e.phases = e.phases.map(p => p.run === "rmrClose" ? { week: p.week, run: "po" } : toStage()(p));
        continue;
      }
      if (runs.includes("majorStage")) {
        e.fmt = RU.clone(RU.MAJOR_DEFAULT); e.src = { type: "valve" }; e.feed = e.rmrQ || []; delete e.rmrQ;
        e.phases = e.phases.map(p => p.run === "majorStage" ? { week: p.week, run: "stage", k: p.stage - 1 } : { week: p.week, run: "po" });
        for (const sg of e.stages || []) { sg.type = "suico"; if (sg.rec) { sg.adv = sg.order.filter(id => sg.rec[id][0] >= 3); sg.out = sg.order.filter(id => sg.rec[id][0] < 3); } }
        continue;
      }
      const kind = runs.includes("deGroups") ? "de16" : runs.includes("swiss") ? "swiss16" : runs.includes("gslGroups") ? "gsl16" : null;
      if (!kind) continue;
      const po = e.phases.find(p => /^playoffs/.test(p.run));
      e.fmt = kind === "gsl16" ? { stages: [{ type: "gsl", n: 16, bo: 3, inv: 0 }], po: { n: 8, bo: 3, final: (po && po.final) || TP(e).finalBo } } : gridFmt(kind, e.tier);
      if (po && po.final) e.fmt.po.final = po.final;
      if (TP(e).invites) e.src = { type: "rank" };
      e.phases = e.phases.map(p => /^playoffs/.test(p.run) ? { week: p.week, run: "po" } : toStage()(p));
      // Fase já jogada: registro dela a partir do que ficou no evento.
      if (kind === "de16" && e.groups && e.groups.every(g => g.order && g.order.length)) {
        const [A, B] = e.groups.map(g => g.order);
        e.stages = [{ n: 1, type: "dupla", groups: e.groups, adv: groupSeeds(e.groups, 3), out: [A[3], B[3], A[4], A[5], B[4], B[5], A[6], A[7], B[6], B[7]] }];
      } else if (kind === "gsl16" && e.groups && e.groups.every(g => g.order && g.order.length)) {
        e.stages = [{ n: 1, type: "gsl", groups: e.groups, adv: groupSeeds(e.groups, 2), out: groupRest(e.groups, 2) }];
      } else if (kind === "swiss16" && e.swiss) {
        const o = swissStandings(e), adv = o.filter(id => e.swiss.rec[id][0] >= 3);
        e.stages = [{ n: 1, type: "suico", rec: e.swiss.rec, order: o, adv, out: o.filter(id => !adv.includes(id)) }];
      }
    }
  }
  // Carga de um save: migrações que faltam e sincronização com os dados atuais (potencial, mapas novos, estilos).
  function ensureWorld(st, gdb) {
    migrate(st, gdb);
    if (st.fr) LG.ensure(st);                            // franquia: save de antes do playoff de acesso ganha st.fr.promo
    MK.ensureStyles(st.db);
    MK.applyPotential(st, st.db, D);
    MK.capPotential(st, st.db);                          // teto de 95 no potencial e na evolução
    CH.fixNewMaps(st, st.db);
    CO.ensure(st, st.db);                                // save sem técnicos ganha os seus
    if (st.week > SEM) MK.windowOpen(st, st.db, CTX);   // salvo com a janela aberta: jovens e aposentadorias (não repete)
    return st.db;
  }
  const alive = (st, db) => st.teams.filter(id => db.teams[id] && db.teams[id].players.length === 5 && db.teams[id].players.every(p => db.players[p]));
  // Tabela para mostrar: todas as equipes do circuito, inclusive as que estão com elenco incompleto (ex.: na janela).
  function rankBoard(st, db, region) {
    return st.teams.filter(id => db.teams[id] && !db.teams[id].disbanded && db.teams[id].players.length && (!region || regionOf(db.teams[id]) === region)).sort((a, b) => rv(st, b) - rv(st, a));
  }
  function rankList(st, db, region) {
    return alive(st, db).filter(id => !region || regionOf(db.teams[id]) === region).sort((a, b) => rv(st, b) - rv(st, a));
  }

  // ---------- Calendário ----------
  function setupSemester(st, db) {
    const { year, sem } = st;
    // Franquia: o calendário é o das ligas (ver CSLeague.plan); sem organizadoras, classificatórios nem RMR.
    if (st.fr) {
      st.events = LG.plan(st, db);
      AC.plan(st, db);   // liga de academia, em segundo plano (fora de st.events)
      // Quem tem menos de 5 não é completado aqui: o mercado livre da semana 0 (MK.preseason) vem antes, em todo semestre.
      // A emergência (fillTeam) só entra depois dele, ou na 1ª rodada (runPhase).
      news(st, 1, `Começa o ${sem}º semestre de ${year}: ligas em duas metades (cada uma um todos contra todos), copa do turno, Valve Premier Cup, Finals das ligas e o Valve Major no fim.`);
      return;
    }
    const r = E.rngFrom(hash(st.seedBase, year, sem, "cal"));
    const ev = [];
    const add = (o) => { o.id = `${year}-${sem}-${ev.length}`; o.status = "upcoming"; o.series = []; o.teams = []; o.declined = []; o.place = {}; o.pstats = {}; ev.push(o); return o; };
    const y0 = st.firstYear || year;
    const nSem = (year - y0) * 2 + sem - 1;                      // semestres desde o começo
    const usedCity = new Set();
    const venueOf = (org, tier, b) => {
      const L = VENUES[VENUE_LIST[`${org}|${tier}|${b}`] || VENUE_LIST[`${org}|${tier}`] || org];
      const l = L.filter(v => !usedCity.has(v[0])), v = (l.length ? l : L)[Math.floor(r() * (l.length || L.length))];
      usedCity.add(v[0]);
      const studio = v[3] <= 1000 || TP(tier).firstPhase === "mesmo", p = { name: v[2], city: v[0], cc: v[1], cap: v[3] };
      return { city: v[0], cc: v[1], venue: { p, g: studio ? { ...p } : firstPhaseVenue(org, tier, p) } };
    };
    const RL = R(st), blocks = {}, eco = st.scene ? st.scene.eco : 1;   // cenário do zero: a economia escala os prêmios
    // Sede na região da organizadora: arena grande no tier 1, média no tier 2, pequena no tier 3.
    const localVenue = (reg, tier) => {
      const L = ALL_VENUES.filter(v => MK.bigOf(v[1]) === reg), want = { t1: v => v[3] >= 9000, t2: v => v[3] >= 3000 && v[3] < 13000, t3: v => v[3] < 5000 }[tier];
      const pool0 = L.filter(want).length ? L.filter(want) : L, pool = pool0.filter(v => !usedCity.has(v[0])), v = (pool.length ? pool : pool0)[Math.floor(r() * (pool.length || pool0.length))];
      usedCity.add(v[0]);
      const p = { name: v[2], city: v[0], cc: v[1], cap: v[3] };
      return { city: v[0], cc: v[1], venue: { p, g: v[3] <= 1000 || tier === "t3" ? { ...p } : { name: `Estúdio ${p.city}`, city: p.city, cc: p.cc, studio: true, cap: 500 } } };
    };
    // Cenário do zero: tiers 1 a 3 saem das organizadoras (fase 3), cada uma com a sua sede e o seu formato.
    // Mais de 7 eventos num tier: os seguintes caem em blocos que já têm um (eventos simultâneos, que dividem as equipes).
    const zplan = st.scene ? SC.plan(st) : null, zslot = {};
    for (const t of ["t1", "t2", "t3", "t4"]) blocks[t] = new Set(blocksOf(zplan && zplan[t] ? zplan[t].length : RL.calendar[t]));
    if (zplan) for (const t of ["t1", "t2", "t3"]) {
      const L = zplan[t], spots = [];
      for (let k = 0; k < L.length; k += 7) spots.push(...blocksOf(Math.min(7, L.length - k)));
      spots.forEach((b, i) => (zslot[t + "|" + b] = zslot[t + "|" + b] || []).push(L[i]));
    }
    // Fases de grupo na semana do meio do bloco (uma depois da outra); playoffs na última. Sem fases: mata-mata no meio.
    const phasesOf = (fmt, w) => fmt.stages.length ? [...fmt.stages.map((_, k) => ({ week: w, run: "stage", k })), { week: w + 1, run: "po" }] : [{ week: w, run: "po" }];
    const csl = { t1: nSem * 2, t2: nSem * 2 };
    const mains = [], quals = { t1: [], t2: [], t3: [] }, regUsed = new Set();
    for (let b = 0; b < 7; b++) {
      const qw = 3 * b + 1;
      for (const tier of ["t1", "t2", "t3"]) for (const zp of (zplan ? zslot[tier + "|" + b] || [] : blocks[tier].has(b) ? [null] : [])) {
        // zp: { o: organizadora, reg: região do evento regional ou nada (internacional) }
        const zo = zp && zp.o;
        // Regional só se a região tem equipes para encher a chave duas vezes; senão vira internacional.
        // E no máximo um regional por região em cada bloco.
        let zr = zp && zp.reg;
        if (zr && (regUsed.has(zr + "|" + b) || st.teams.filter(id => db.teams[id] && regionOf(db.teams[id]) === zr).length < 2 * RU.sizeOf(RL.formats[tier] || SC.orgFmt(zo, tier, st.teams.length)))) zr = null;
        if (zr) regUsed.add(zr + "|" + b);
        // Nome: organizadora + região (regional) + tipo, sem repetir o tipo quando o nome já termina nele ("Pacific Cup").
        const zsuf = zo ? { t1: "Masters", t2: zr ? "Series" : "Challenger", t3: "Cup" }[tier] : "", zname = zo ? (/ (Cup|Series|Masters)( [IVX]+)?$/.test(zo.name) ? zo.name : `${zo.name} ${zsuf}`) : "";
        const [org, tpl, kind0, prize0] = zo ? [zo.name, `${zname}${zr ? " " + REG_LABEL[zr] : ""} {c}`, "custom", SC.PRIZE[tier] * (0.7 + 0.6 * zo.rep) * (zr ? 0.6 : 1)] : GRID[tier][b];
        const prize = prize0;
        const fmt = RL.formats[tier] ? RU.clone(RL.formats[tier]) : zo ? SC.orgFmt(zo, tier, st.teams.length) : gridFmt(kind0, tier), kind = RL.formats[tier] || zo ? "custom" : kind0;
        const V = zo ? localVenue(zo.region, tier) : venueOf(org, tier, b + 1), c = V.city;
        const n = !zo && org === "CSL" ? ++csl[tier] : 0;
        const name = tpl.replace("{c}", c).replace("{n}", n).replace("{v}", sem === 1 ? "Showdown" : "Gauntlet") + (!zo && org === "CSL" ? "" : ` ${year}`);
        const size = RU.sizeOf(fmt), Q = zr ? onlyQ(BQ[tier], size, zr) : zo ? zoneQ(BQ[tier], size, zo.region, st.teams, db) : scaleQ(BQ[tier], size);
        const e = add({ name, short: tpl.replace(" · {c}", "").replace(" {c}", "").replace("{n}", n).replace("{v}", sem === 1 ? "Showdown" : "Gauntlet"), tier, kind, size, prize: Math.round(prize * RL.world.prize * eco), org, city: c, cc: V.cc, venue: V.venue, block: b + 1,
          phases: phasesOf(fmt, qw + 1), invSize: Q.inv, qslots: Q.slots, fmt, src: zr ? { type: "rank", only: zr } : zo ? { type: "rank", home: zo.region, share: 0.5 } : { type: "rank" }, ...(zo ? { zorg: zo.id, hostReg: zo.region } : {}), ...(zr ? { regional: zr } : {}) });
        mains.push(e);
        for (const reg of REGIONS) if (Q.slots[reg] > 0) quals[tier].push({ name: `Classificatório ${REG_LABEL[reg]} · ${name}`, short: `Classificatório ${reg === "Ásia" ? "Ásia" : reg}`, parent: e.id, region: reg, slots: Q.slots[reg], size: Q.size[reg],
          tier: "qual", qtier: tier, kind: "qual", city: "Online", prize: 0, block: b + 1, phases: [{ week: qw, run: "po" }], fmt: { stages: [], po: { type: "chave" } }, src: { type: "aberta" } });
      }
    }
    // Tier 4 (Ascend): quem ficou fora dos tiers 1 a 3 no bloco. Grupos online por região na 2ª semana e playoff de 8
    // na 3ª, em estúdio em Belgrado (central, barata e aberta a visto para a maior parte do cenário).
    for (let b = 0; b < 7; b++) {
      if (!blocks.t4.has(b)) continue;
      const qw = 3 * b + 1, sd = { name: "Estúdio Ascend", city: "Belgrado", cc: "RS", studio: true, cap: 300 };
      const ak = "Ascend Series";   // a Ascend organiza o tier 4 nos dois cenários
      add({ name: `${ak} ${(sem - 1) * 7 + b + 1} · Belgrado ${year}`, short: "Ascend", tier: "t4", kind: "ascend", size: 0, prize: Math.round(50000 * RL.world.prize * eco), org: "Ascend",
        city: "Belgrado", cc: "RS", venue: { g: { name: "Online", city: "Online", cc: "" }, p: sd }, a4block: b + 1, inviteWeek: -1,
        phases: [{ week: qw + 1, run: "stage", k: 0 }, { week: qw + 2, run: "po" }], src: { type: "livres" },
        fmt: { stages: [{ type: "regional" }], po: { n: RL.formats.t4.po, bo: RL.formats.t4.poBo, final: RL.formats.t4.final } } });
    }
    // Ordem importa: na semana do classificatório rodam primeiro os de tier 1, depois os de tier 2, depois os de tier 3 (cascata).
    for (const tier of ["t1", "t2", "t3"]) for (const q of quals[tier]) add(q);
    // Major e RMRs: uma semana por fase, com os playoffs na 26; RMRs na semana anterior à primeira fase e convites
    // uma semana antes deles (padrão: convites na 21, RMRs na 22, Major de 23 a 26).
    const hasMajor = RL.calendar.majors === 2 || (RL.calendar.majors === 1 && sem === 2);
    let mname = null, rot = null;
    if (hasMajor) {
      // Cenário do zero: quem organiza é a organizadora de tier 1 mais respeitada, numa arena da região dela.
      const zh = st.scene ? SC.majorHost(st) : null;
      rot = zh ? { reg: zh.region, org: zh.name, arenas: ALL_VENUES.filter(v => MK.bigOf(v[1]) === zh.region && v[3] >= 12000) } : MAJOR_ROT[nSem % 4];
      if (zh && !rot.arenas.length) rot.arenas = ALL_VENUES.filter(v => MK.bigOf(v[1]) === zh.region).sort((a, b) => b[3] - a[3]).slice(0, 1);
      const ma = rot.arenas[Math.floor(r() * rot.arenas.length)], mc = ma[0];
      mname = `${rot.org} Major ${mc} ${year}`;
      const fmt = RU.clone(RL.formats.major), S = fmt.stages.length, rmrW = SEM - 1 - S;
      // Convidadas diretas: as das fases 2 em diante e, com Lendas num Major de fase única, parte da fase 1.
      const direct = fmt.stages.reduce((a, x) => a + (x.inv || 0), 0) + (S ? 0 : fmt.po.n);
      const slots = S && RL.major.rmr ? rmrSlots(fmt.stages[0].n - (fmt.stages[0].inv || 0), RL.major.slots) : {};
      for (const reg of REGIONS) {
        if (!slots[reg]) continue;
        const X = RMR[reg], H = RMR_HOST[reg], rc = H[0], rv = { name: H[2], city: H[0], cc: H[1], studio: true };
        const kw = st.scene && st.scene.valve && st.scene.valve.path === "minors" ? "Minor" : "RMR";   // cenário do zero: na era dos Minors
        add({ name: `${kw} ${REG_LABEL[reg]} · ${mname}`, short: `${kw} ${REG_LABEL[reg]}`, rmr: reg, slots: slots[reg], city: rc, cc: H[1], venue: { g: rv, p: rv }, tier: "rmr", kind: X.kind, size: X.size, prize: 0, inviteWeek: rmrW - 1,
          phases: [{ week: rmrW, run: "stage", k: 0 }, { week: rmrW, run: "po" }], src: { type: "regiao", region: reg },
          fmt: { stages: [X.kind === "gsl8" ? { type: "gsl", n: X.size, bo: 3, inv: 0 } : { type: "suico", n: X.size, bo: "misto", inv: 0 }], po: { type: "vagas", n: slots[reg] } } });
      }
      const mj = add({ name: mname, short: `Major ${mc}`, org: rot.org, city: mc, cc: ma[1], host: rot.reg, ...(zh && zh.id ? { zorg: zh.id, hostReg: zh.region } : {}),
        venue: { g: { name: "Centro de eventos (fases iniciais)", city: mc, cc: ma[1], cap: 2000 }, p: { name: ma[2], city: mc, cc: ma[1], cap: ma[3] } }, tier: "major", kind: "major", size: RU.sizeOf(fmt), invSize: direct, prize: Math.round(2000000 * RL.world.prize * eco), inviteWeek: rmrW - 1, keepOrder: true, feed: [], src: { type: isDefaultMajor(fmt) ? "valve" : RL.major.legends ? "lendas" : "rank" },
        phases: [...fmt.stages.map((_, k) => ({ week: SEM - S + k, run: "stage", k })), { week: SEM, run: "po" }], fmt });
      for (const x of ev) if (RU.isRmr(x) && !x.parent) x.parent = mj.id;   // RMR dá vaga a este Major
    }
    st.events = ev;
    const tiersTxt = ["t1", "t2", "t3"].filter(t => blocks[t].size).map(t => TIERS[t].label.toLowerCase());
    const full = ["t1", "t2", "t3"].every(t => blocks[t].size === 7);
    const what = full ? "7 blocos com tier 1, tier 2 e tier 3" : tiersTxt.length ? `${ev.filter(e => e.block).length} torneios de ${tiersTxt.join(", ").replace(/, ([^,]*)$/, " e $1")}` : "nenhum torneio de tier 1 a 3";
    const tail = !hasMajor ? ", sem Major neste semestre" : ev.some(RU.isRmr) ? `, RMRs na semana ${RU.calendar({ events: ev }).rmr} e o ${mname} (${rot.reg}) no fim` : ` e o ${mname} (${rot.reg}) no fim`;
    news(st, 1, `Começa o ${sem}º semestre de ${year}: ${what}${tail}.`);
  }
  // Blocos de um tier no semestre: n de 7, espalhados (1: o do meio).
  function blocksOf(n) { return n >= 7 ? [0, 1, 2, 3, 4, 5, 6] : n <= 0 ? [] : n === 1 ? [3] : [...new Set(Array.from({ length: n }, (_, i) => Math.round(i * 6 / (n - 1))))]; }
  // Receita equivalente ao formato da grade (o de sempre).
  function gridFmt(kind, tier) {
    return kind === "de16" ? { stages: [{ type: "dupla", n: 16, bo: 3, adv: 3, inv: 0 }], po: { n: 6, bo: 3, final: 5 } }
      : { stages: [{ type: "suico", n: 16, bo: "misto", inv: 0 }], po: { n: 8, bo: 3, final: TP(tier).finalBo } };
  }
  // Divide um total entre regiões pelos pesos (maiores restos).
  function share(total, w) {
    const sum = REGIONS.reduce((a, r) => a + (w[r] || 0), 0) || 1, out = {}, rest = [];
    let used = 0;
    for (const r of REGIONS) { const x = total * (w[r] || 0) / sum; out[r] = Math.floor(x); used += out[r]; rest.push([x - out[r], r]); }
    const pri = ["Europa", "Américas", "Ásia"];   // empate no resto: a cena maior leva
    rest.sort((a, b) => b[0] - a[0] || pri.indexOf(a[1]) - pri.indexOf(b[1]));
    for (let i = 0; used < total && i < rest.length; i++, used++) out[rest[i][1]]++;
    return out;
  }
  // Convites e classificatórios de um evento de bloco com outro tamanho: proporcional ao de 16.
  function scaleQ(Q, size) {
    if (size === 16) return Q;
    const inv = Math.min(size, Math.round(size * Q.inv / 16)), slots = share(size - inv, Q.slots), sz = {};
    for (const r of REGIONS) { let p = Q.size[r]; while (p < 2 * slots[r]) p *= 2; sz[r] = p; }
    return { inv, slots, size: sz };
  }
  // Cenário do zero: vagas de classificatório pela região da organizadora (metade para a casa, o resto pelo tamanho das
  // outras regiões), em vez das cotas fixas do cenário atual (que dão o dobro para a Europa).
  function zoneQ(Q, size, home, teams, db) {
    const base = scaleQ(Q, size), open = REGIONS.reduce((a, r) => a + base.slots[r], 0);
    if (!open) return base;
    const cnt = Object.fromEntries(REGIONS.map(r => [r, teams.filter(id => db.teams[id] && regionOf(db.teams[id]) === r).length]));
    const w = Object.fromEntries(REGIONS.map(r => [r, r === home ? REGIONS.reduce((a, x) => a + (x === home ? 0 : cnt[x]), 0) || 1 : cnt[r]]));
    const slots = share(open, w), sz = {};
    for (const r of REGIONS) { let p = Q.size[r]; while (p < 2 * slots[r]) p *= 2; sz[r] = p; }
    return { inv: base.inv, slots, size: sz };
  }
  // Evento regional: todas as vagas de classificatório para a região do evento.
  function onlyQ(Q, size, reg) {
    const base = scaleQ(Q, size), open = REGIONS.reduce((a, r) => a + base.slots[r], 0);
    let p = Q.size[reg] || 8; while (p < 2 * open) p *= 2;
    return { inv: base.inv, slots: Object.fromEntries(REGIONS.map(r => [r, r === reg ? open : 0])), size: Object.fromEntries(REGIONS.map(r => [r, r === reg ? p : 0])) };
  }
  // Vagas dos RMRs para a primeira fase do Major: até metade da chave de cada um; o resto sai do ranking.
  function rmrSlots(total, w) { const s = share(total, w), out = {}; for (const r of REGIONS) out[r] = Math.min(s[r], Math.floor(RMR[r].size / 2)); return out; }
  const isDefaultMajor = fmt => !fmt || JSON.stringify(fmt) === JSON.stringify(RU.MAJOR_DEFAULT);
  // Vagas diretas do Major: lista do Stage 3 e do Stage 2, por região.
  function majorDirect(st, db) {
    const ms = st.majorSlots || MAJOR_BASE;
    const reg = (r, skip) => rankList(st, db, r).filter(id => !skip.has(id));
    const used = new Set();
    const s3 = REGIONS.flatMap(r => reg(r, used).slice(0, ms.s3[r] || 0)); s3.forEach(id => used.add(id));
    const s2 = REGIONS.flatMap(r => reg(r, used).slice(0, ms.s2[r] || 0)); s2.forEach(id => used.add(id));
    const byRank = (a, b) => rv(st, b) - rv(st, a);
    return { s3: s3.sort(byRank), s2: s2.sort(byRank), all: used };
  }
  function news(st, week, text, kind = "info") { st.news.push({ y: st.year, s: st.sem, w: week, text, kind }); if (st.news.length > 600) st.news.splice(0, st.news.length - 600); }

  // ---------- Convites ----------
  // De onde vêm os convidados (e.src): "rank" (ranking global; num bloco, os melhores ficam com o evento mais alto),
  // "valve" (vagas diretas do Major pela regra da Valve), "regiao" (RMR: ranking da região sem quem o Major convidou
  // direto). Classificatórios ("aberta") e o Ascend ("livres") não convidam: a inscrição é na hora de jogar.
  function poolFor(st, db, e) {
    const g = rankList(st, db), src = (e.src && e.src.type) || "rank";
    if (src === "valve") { const d = majorDirect(st, db); return { list: [...d.s3, ...d.s2], reserve: [] }; }
    if (src === "regiao") {
      const parent = RU.parentOf(st, e), direct = new Set(parent ? poolFor(st, db, parent).list : []);
      const rest = rankList(st, db, e.src.region).filter(id => !direct.has(id));
      return { list: rest.slice(0, e.size), reserve: rest.slice(e.size) };
    }
    // Lendas: as 8 dos playoffs do Major anterior (st.legends) que seguem no circuito; faltando, as melhores do ranking.
    if (src === "lendas") {
      const leg = (st.legends || []).filter(id => st.teams.includes(id) && db.teams[id] && !db.teams[id].disbanded);
      const rest = g.filter(id => !leg.includes(id)), n = e.invSize || 0;
      return { list: [...leg.slice(0, n), ...rest.slice(0, Math.max(0, n - leg.length))], reserve: [] };
    }
    if (src !== "rank") return { list: [], reserve: [] };
    if (e.keepOrder) return { list: g.slice(0, e.invSize), reserve: [] };
    // Regional: só a região, e as convidadas dos eventos mais altos do bloco se resolvem nos convites (doInvites).
    if (e.src.only) { const l = g.filter(id => okFor(db, e, id)), n = e.invSize ?? e.size; return { list: l.slice(0, n), reserve: l.slice(n) }; }
    // Em bloco: os melhores do ranking ficam com os eventos mais altos do bloco; este convida os seguintes.
    const above = e.block ? st.events.filter(x => x !== e && x.block === e.block && x.src && x.src.type === "rank" && TP(x).rank > TP(e).rank).reduce((n, x) => n + (x.invSize || 0), 0) : 0;
    const l = g.slice(above), n = e.invSize ?? e.size;
    // Evento regional (organizadora do cenário do zero): parte dos convites vai para as melhores da região da casa.
    if (e.src.home) {
      const pos = new Map(g.map((id, i) => [id, i])), k = Math.min(n, Math.ceil(n * (e.src.share ?? 0.5)));
      const home = new Set(l.filter(id => regionOf(db.teams[id]) === e.src.home).slice(0, k));
      const rest = l.filter(id => !home.has(id)), list = [...home, ...rest.slice(0, n - home.size)].sort((a, b) => pos.get(a) - pos.get(b));
      return { list, reserve: rest.slice(n - home.size) };
    }
    return { list: l.slice(0, n), reserve: l.slice(n) };
  }
  // Convidados diretos do Major do semestre (para a tela de ranking marcar as zonas).
  function majorInvited(st, db) { const m = (st.events || []).find(RU.isMajor); return new Set(m ? poolFor(st, db, m).list : []); }
  // Evento regional (cenário do zero): só equipes da região (e.src.only); vale um pouco menos que o internacional.
  const okFor = (db, e, id) => !(e.src && e.src.only) || regionOf(db.teams[id]) === e.src.only;
  function eventValue(e, pos, size) { return TIERS[e.tier].w * (e.src && e.src.only ? 0.8 : 1) * (1 - 0.6 * (pos / Math.max(1, size - 1))); }
  function doInvites(st, db, events, week) {
    // Convites de todos os eventos da semana são resolvidos juntos: quem é chamado para dois escolhe um.
    const pools = events.map(e => poolFor(st, db, e));
    const offers = {};
    events.forEach((e, i) => pools[i].list.forEach((id, pos) => (offers[id] = offers[id] || []).push({ i, v: eventValue(e, pos, pools[i].list.length) })));
    const committed = {};
    const r = E.rngFrom(hash(st.seedBase, st.year, st.sem, week, "inv"));
    const gRank = rankList(st, db);
    for (const [id, os] of Object.entries(offers)) {
      os.sort((a, b) => b.v - a.v);
      let choice = os[0];
      const e = events[choice.i];
      // Descanso: equipes do topo cansadas podem pular tier 2 e last chance.
      if (TP(e).skippable && !MK.GM.isManaged(st, id) && ((st.fatigue[id] >= 3 && gRank.indexOf(id) < 10 && r() < 0.6) || (st.fatigue[id] >= 4 && r() < 0.5))) { e.declined.push({ id, why: "descanso" }); news(st, week, `${db.teams[id].name} recusou o convite para ${e.name} para descansar.`, "decline"); continue; }
      committed[id] = choice.i;
      for (const o of os.slice(1)) { events[o.i].declined.push({ id, why: `preferiu ${e.name}` }); news(st, week, `${db.teams[id].name} recusou ${events[o.i].name} e vai jogar ${e.name}.`, "decline"); }
    }
    events.forEach((e, i) => {
      const want = e.invSize != null ? e.invSize : e.size;
      const chosen = pools[i].list.filter(id => committed[id] === i);
      for (const id of pools[i].reserve) { if (chosen.length >= want) break; if (committed[id] === undefined) { committed[id] = i; chosen.push(id); } }
      e.teams = e.keepOrder ? pools[i].list.filter(id => chosen.includes(id)) : chosen.slice(0, want).sort((a, b) => rv(st, b) - rv(st, a));
    });
  }

  // ELO em jogo numa série que ainda não aconteceu: [ganho com vitória, perda com derrota] de cada lado (placar normal).
  function stakes(st, e, a, b, bo) {
    const ra = st.elo[a], rb = st.elo[b], ea = 1 / (1 + 10 ** ((rb - ra) / 400));
    const pm = id => ((st.prov || {})[id] || 0) > 0 ? 1.8 : 1, kb = TIERS[e.tier].k * (bo === 1 ? 0.8 : 1);
    return [[Math.round(kb * (1 - ea) * pm(a)), -Math.round(kb * ea * pm(a))], [Math.round(kb * ea * pm(b)), -Math.round(kb * (1 - ea) * pm(b))]];
  }
  // ---------- Séries ----------
  // ---------- Imprevistos em eventos presenciais ----------
  // Visto: o risco depende do país sede e da nacionalidade (EUA, Canadá, Reino Unido, Austrália e Schengen são os
  // mais rígidos, sobretudo para quem é da CEI e de parte da Ásia). A tabela dá o risco relativo e VISA_SCALE o nível:
  // com 1 saíam uns 10 vistos negados por semestre, quase toda semana virava notícia; com 0,35 são uns 3 ou 4.
  // O visto é decidido na semana anterior ao evento, quando saem os convites, e a equipe já anuncia quem entra (na vida
  // real ela sabe com antecedência). Quem entra depois (classificatório, tier 3) é checado na chegada.
  // Doença e voo atrasado acontecem no evento. Quem não pode jogar dá lugar a um reserva do banco ou, sem banco, a um
  // stand-in sem equipe.
  const SCHENGEN = new Set("AT BE CZ DE DK EE ES FI FR GR HR HU IT LT LV MT NL NO PL PT SE SI SK CH".split(" "));
  const CIS = new Set("RU BY KZ UZ KG AZ AM MN".split(" ")), VISA_ASIA = new Set("CN ID PH VN PK IQ LB PS IN TH JO TR ZA MY XK AL".split(" "));
  const LATAM = new Set("BR AR UY CL CO PE BO PY GT".split(" "));
  const VISA_SCALE = 0.35;
  function visaRisk(host, nat) {
    if (!host || !nat || host === nat) return 0;
    const c = CIS.has(nat), a = VISA_ASIA.has(nat), l = LATAM.has(nat);
    let x = 0;
    if (host === "US" || host === "CA") x = c ? 0.04 : a ? 0.02 : l ? 0.006 : 0;
    else if (host === "GB") x = c ? 0.03 : a ? 0.015 : 0;
    else if (host === "AU") x = c ? 0.03 : a ? 0.015 : l ? 0.004 : 0;
    else if (SCHENGEN.has(host)) x = SCHENGEN.has(nat) ? 0 : c ? 0.015 : a ? 0.01 : 0;
    else if (host === "CN") x = ["US", "GB", "AU", "CA"].includes(nat) ? 0.008 : 0.003;
    else x = c || a ? 0.002 : 0;
    return x * VISA_SCALE;
  }
  const inPerson = e => e.cc && e.city !== "Online" && TP(e).inPerson === true;
  // Série em LAN (VRS, recortes contra o top 20): o evento e a sede da fase (primeira fase ou playoffs) fora do online.
  // Estúdio (studio: true) é LAN sem público. Franquia: copa do turno e Finals em LAN; liga e VPC online.
  function isLan(e, ko) { const vv = e.venue ? (ko ? e.venue.p : e.venue.g) : null; return e.city !== "Online" && !(vv && vv.city === "Online"); }
  // Substituto: um reserva do banco (que também precisa do visto) ou um agente livre, de preferência da mesma
  // nacionalidade do elenco. Nenhum stand-in joga por duas equipes no mesmo evento.
  function pickStandin(st, db, e, t, out, r) {
    const used = e.standins = e.standins || [], host = e.cc;
    const inc = R(st).world.incidents;
    const bench = (t.bench || []).filter(id => db.players[id] && !out.includes(id) && !used.includes(id) && !(db.players[id].country && r() < visaRisk(host, db.players[id].country) * inc));
    if (bench.length) { used.push(bench[0]); return { inn: bench[0], bench: true }; }
    const nats = new Set(t.players.map(id => db.players[id] && db.players[id].country));
    const fa = Object.values(db.players).filter(p => MK.isFree(st, p) && !used.includes(p.id) && visaRisk(host, p.country) < 0.05)
      .sort((x, y) => (nats.has(y.country) - nats.has(x.country)) || E.ovr(y) - E.ovr(x)).slice(0, 5);
    if (!fa.length) return { inn: null, bench: false };
    const inn = fa[Math.floor(r() * fa.length)].id; used.push(inn);
    return { inn, bench: false };
  }
  // Vistos negados de uma equipe num evento: [{ pid, inn, bench }], decididos uma vez só. early: anúncio na semana
  // anterior ao evento.
  function visaFor(st, db, e, tid, early) {
    e.visa = e.visa || {};
    if (tid in e.visa) return e.visa[tid];
    const t = db.teams[tid], out = e.visa[tid] = [];
    if (!t || !inPerson(e)) return out;
    const r = E.rngFrom(hash(st.seedBase, e.id, tid, "visto")), hostName = MK.countryName(e.cc);
    const inc = R(st).world.incidents;
    for (const pid of t.players.slice(0, 5)) { const p = db.players[pid]; if (p && r() < visaRisk(e.cc, p.country) * inc) out.push({ pid }); }
    out.splice(2);
    for (const m of out) {
      const s = pickStandin(st, db, e, t, out.map(x => x.pid), r);
      m.inn = s.inn; m.bench = s.bench;
      const p = db.players[m.pid], q = s.inn && db.players[s.inn];
      const sub = q ? ` ${q.nick} ${s.bench ? "sobe do banco" : "joga como stand-in"}.` : "";
      news(st, st.week, early ? `${t.name} vai ao ${e.name} sem ${p.nick}: o visto foi negado pelo país-sede (${hostName}).${sub}`
        : `${t.name} joga o ${e.name} sem ${p.nick}, que teve o visto negado pelo país-sede (${hostName}).${sub}`, "imprevisto");
      PR.incident(st, db, e, tid, { why: "visto", out: [m.pid], in: s.inn ? [s.inn] : [], nick: p.nick, host: hostName, bench: s.bench, early: !!early });
    }
    return out;
  }
  // Anúncio antecipado: na semana anterior ao evento, todas as equipes já convidadas sabem do visto.
  function announceVisas(st, db, w) {
    for (const e of st.events) {
      if (e.status !== "invited" || !e.teams || !e.teams.length || !inPerson(e) || firstWeek(e) !== w + 1) continue;
      for (const tid of e.teams) visaFor(st, db, e, tid, true);
    }
  }
  function absencesFor(st, db, e, tid) {
    e.abs = e.abs || {};
    if (tid in e.abs) return e.abs[tid];
    const t = db.teams[tid], out = { map: {}, mod: 0 };
    e.abs[tid] = out;
    if (!t || !inPerson(e)) return out;
    const r = E.rngFrom(hash(st.seedBase, e.id, tid, "imprevisto")), host = e.cc;
    const hostName = MK.countryName(host), starters = t.players.slice(0, 5);
    // vistos (anunciados antes ou checados agora) de quem ainda é titular; depois, doença no evento
    const missing = visaFor(st, db, e, tid, false).filter(v => starters.includes(v.pid)).map(v => ({ ...v, why: "visto" }));
    const inc = R(st).world.incidents;
    for (const pid of starters) if (db.players[pid] && !missing.some(m => m.pid === pid) && r() < 0.0015 * inc) missing.push({ pid, why: "doença" });
    for (const m of missing.slice(0, 2)) {
      let inn = m.inn, fromBench = !!m.bench;
      const q0 = inn && db.players[inn];
      if (q0 && (q0.ret || (q0.team && q0.team !== tid))) inn = null;   // o substituto anunciado foi contratado por outra equipe
      const told = m.why === "visto" && inn;                             // já noticiado no anúncio
      if (!inn) { const s = pickStandin(st, db, e, t, missing.map(x => x.pid), r); inn = s.inn; fromBench = s.bench; }
      if (!inn) continue;
      out.map[m.pid] = inn; out.mod -= 0.2;
      st.absent[m.pid] = { ev: e.short || e.name, why: m.why, team: tid, si: st.year * 2 + st.sem - 1 };   // para a nota de retorno
      if (told) continue;
      const p = db.players[m.pid], q = db.players[inn];
      news(st, st.week, m.why === "visto" ? `${q.nick} assume a vaga de ${p.nick} na ${t.name} no ${e.name}: o substituto anunciado não está mais disponível.`
        : `${p.nick} adoece e desfalca a ${t.name} no ${e.name}. ${q.nick} entra ${fromBench ? "do banco" : "como stand-in"}.`, "imprevisto");
      if (m.why !== "visto") PR.incident(st, db, e, tid, { why: m.why, out: [m.pid], in: [inn], nick: p.nick, host: hostName, bench: fromBench });
    }
    if (r() < 0.008 * inc) {
      out.flight = true;
      news(st, st.week, `Voo atrasado: ${t.name} chega a ${e.city} em cima da hora para o ${e.name}.`, "imprevisto");
      PR.incident(st, db, e, tid, { why: "voo", out: [], in: [], nick: t.name, host: hostName });
    }
    if (R(st).world.fatigue && (st.fatigue[tid] || 0) >= 3.5 && (MK.GM.isManaged(st, tid) || rankList(st, db).indexOf(tid) < 10))
      news(st, st.week, `Calendário pesado: ${t.name} chega ao ${e.name} desgastada depois de vários eventos seguidos.`, "imprevisto");
    return out;
  }
  // Escalação da série com os desfalques aplicados (o voo atrasado pesa só na primeira série do evento).
  function lineupFor(st, db, e, tid) {
    const ab = absencesFor(st, db, e, tid), t = db.teams[tid];
    let mod = ab.mod;
    if (ab.flight && !ab.flown) { ab.flown = true; mod -= 0.25; }
    return { players: t.players.map(id => ab.map[id] || id), mod };
  }
  function fatigueMod(st, id) { return R(st).world.fatigue ? -0.35 * Math.max(0, (st.fatigue[id] || 0) - 2) : 0; }
  function playSeries(st, db, e, a, b, bo, stage, slot) {
    const tp = slot && slot.tp, po = tp === "playoffs", fin = !!(slot && slot.fin);   // tipo da rodada e final (não o texto)
    if (TP(e).acad) return acadSeries(st, db, e, a, b, bo, stage, slot);
    const T0 = db.teams[a], T1 = db.teams[b];
    if (st.mkt) { CH.initTeam(st, db, T0, MK.si(st)); CH.initTeam(st, db, T1, MK.si(st)); }
    // Entrosamento: muda a força da equipe e a vantagem dela nos mapas (line nova ainda não domina o mapa).
    const ch = [CH.chem(db, T0), CH.chem(db, T1)];
    const pool = st.pool || E.defaultPool();
    const fo = st.mfocus || {}, wo = st.mworn || {};
    MK.travel(st, db, a, e, po); MK.travel(st, db, b, e, po);
    const LA = lineupFor(st, db, e, a), LB = lineupFor(st, db, e, b);
    if (st.fr) for (const pid of [...LA.players.slice(0, 5), ...LB.players.slice(0, 5)]) if (db.players[pid]) db.players[pid].pro = 1;   // jogou série oficial da franquia (fica no save)
    const A = { ...T0, players: LA.players, maps: CH.mapsOf(db, T0, pool), focus: fo[a], worn: wo[a] }, B = { ...T1, players: LB.players, maps: CH.mapsOf(db, T1, pool), focus: fo[b], worn: wo[b] };
    const idx = e.series.length;
    const seed = hash(st.seedBase, e.id, idx);
    const rng = E.rngFrom(seed);
    const RL = R(st), defM = RU.isDefaultMatch(RL), mr = RU.matchRules(RL), sk = RL.world.balance !== "realista" ? RU.skillOf(RL) : undefined;
    const log = E.autoVeto([A, B], bo, rng, pool, { decider: RL.match.decider });
    const plan = E.seriesMaps(log, [A, B], rng);
    const adapt = T => -0.12 * T.players.filter(id => db.players[id] && db.players[id].roleAdapt).length;   // função nova: período de adaptação
    // Técnico (CSCoach): preparação e leitura de jogo; sem técnico, nota 50.
    const mods = [fatigueMod(st, a) + CH.chemMod(ch[0]) + adapt(T0) + LA.mod + CO.matchMod(db, T0), fatigueMod(st, b) + CH.chemMod(ch[1]) + adapt(T1) + LB.mod + CO.matchMod(db, T1)].map(x => Math.round(x * 1000) / 1000);
    const mv = MK.moraleDelta(db.players, [...A.players, ...B.players]);
    const tally = RL.world.meta && st.meta ? { awp: 0, rifle: 0, smg: 0, pistol: 0 } : undefined, mt = tally ? st.meta.id : null;
    if (R(st).world.churn) [a, b].forEach((id, i) => { const z = MK.satOf(st, id); if (z) mods[i] = Math.round((mods[i] - 0.5 * z * (1 - CO.satShield(db, db.teams[id]))) * 1000) / 1000; });   // saciedade de quem ganhou demais (a gestão do técnico ameniza)
    if (tally) [A, B].forEach((T, i) => { const sm = ME.styleMod(st, db, T.players); mods[i] = Math.round((mods[i] + (sm < 0 ? sm * (1 - CO.metaShield(db, i ? T1 : T0)) : sm)) * 1000) / 1000; });   // estilo do elenco contra o meta (a leitura do técnico ameniza)
    const res = E.simulateSeries(A, B, MK.deltaView(db.players, mv), plan, { seed, mods, lite: true, rules: defM ? undefined : mr, skill: sk, meta: tally ? ME.at(st, mt) : undefined, tally, ...(slot && slot.start ? { start: slot.start } : {}) });
    const wi = res.winner, draw = wi === -1, win = draw ? null : wi === 0 ? a : b, lose = draw ? null : wi === 0 ? b : a;
    // ELO (empate de MD2 vale 0,5)
    const ra = st.elo[a], rb = st.elo[b];
    const ea = 1 / (1 + 10 ** ((rb - ra) / 400));
    if (tally) ME.count(st, db, A.players, B.players, res, ea, tally);
    const pw = slot && slot.start ? res.wins.map((w, i) => w - slot.start[i]) : res.wins;   // mapas jogados (sem o de vantagem)
    const margin = bo === 1 ? 0.8 : (Math.abs(pw[0] - pw[1]) >= 2 ? 1.15 : 1);
    // ELO provisório: equipe nova ou com titulares novos ganha/perde mais por série até o ranking se acertar.
    const pm = id => (st.prov[id] || 0) > 0 ? 1.8 : 1;
    const base = TIERS[e.tier].k * margin * ((draw ? 0.5 : wi === 0 ? 1 : 0) - ea);
    const delta = Math.round(base * pm(a)), deltaB = Math.round(base * pm(b));
    // O que estava em jogo (antes da série): ganho com vitória e perda com derrota de cada lado, no placar normal.
    const kb = TIERS[e.tier].k * (bo === 1 ? 0.8 : 1);
    const stk = [[Math.round(kb * (1 - ea) * pm(a)), -Math.round(kb * ea * pm(a))], [Math.round(kb * ea * pm(b)), -Math.round(kb * (1 - ea) * pm(b))]];
    st.elo[a] += delta; st.elo[b] -= deltaB;
    for (const id of [a, b]) if (st.prov[id] > 0) st.prov[id]--;
    // Zebra: quem vence tinha ELO menor que o perdedor antes do jogo.
    const wElo = wi === 0 ? ra : rb, lElo = wi === 0 ? rb : ra;
    const upset = draw ? 0 : Math.max(0, lElo - wElo);
    // Zebra vira nota só quando é grande (em classificatório, surpresa é rotina) e no máximo uma por torneio na semana.
    // VPC da franquia (tier quiet): roda em segundo plano, sem nota.
    if (!TP(e).quiet && upset > TP(e).upset && e.zw !== st.week && (e.zw = st.week)) news(st, st.week, `Zebra em ${e.name}: ${db.teams[win].name} (ELO ${wi === 0 ? ra : rb}) venceu ${db.teams[lose].name} (ELO ${wi === 0 ? rb : ra}) por ${Math.max(...res.wins)}-${Math.min(...res.wins)}.`, "upset");
    // Mapas de cada jogador pela equipe atual (para o núcleo do CSTV: quem tem 20 mapas faz parte dele).
    for (const [tid, L] of [[a, A.players], [b, B.players]]) for (const pid of L.slice(0, 5)) {
      const x = st.tmaps[pid]; if (!x || x.t !== tid) st.tmaps[pid] = { t: tid, n: res.maps.length }; else x.n += res.maps.length;
    }
    // Estatísticas
    const big = st.topSet || [], ko = po;
    const lan = isLan(e, ko);
    VR.logMatch(st, e, a, b, A.players, B.players, wi, lan);   // VRS: série no histórico de 6 meses
    for (const m of res.maps) for (const [pid, s] of Object.entries(m.stats)) {
      for (const bag of [st.pstats, e.pstats]) {
        const x = bag[pid] = bag[pid] || { team: s.team, nick: s.nick, maps: 0, s: E.blankStats() };
        x.team = s.team; x.nick = s.nick; x.maps++; E.addStats(x.s, s.CT); E.addStats(x.s, s.T);
        if (bag === st.pstats && TP(e).elite) x.t1m = (x.t1m || 0) + 1;   // mapas de tier 1 (critério da revelação)
        if (bag === st.pstats && e.tier === "liga") x.lgm = (x.lgm || 0) + 1;   // mapas na liga da franquia (revelação)
        x.oe = (x.oe || 0) + (s.team === a ? rb : ra);           // ELO do adversário (nível de oposição)
      }
      // Recortes para os prêmios: mapas contra o top 20 do ranking (no ano) e mapas de playoffs (no evento).
      const opp = s.team === a ? b : a;
      if (big.includes(opp)) { const x = st.pstats[pid], y = x.big = x.big || AW.bagOf(); y.maps++; E.addStats(y.s, s.CT); E.addStats(y.s, s.T); if (lan) x.bl = (x.bl || 0) + 1; }
      // Critério de estreante da HLTV: mapas em playoffs de grande evento (tier 1 e Major) e em playoffs de Major.
      if (ko && TP(e).elite) { const x = st.pstats[pid]; x.bp = (x.bp || 0) + 1; if (RU.isMajor(e)) x.mp = (x.mp || 0) + 1; }
      if (ko) { const x = e.pstats[pid], y = x.ko = x.ko || AW.bagOf(); y.maps++; E.addStats(y.s, s.CT); E.addStats(y.s, s.T); }
    }
    st.played[a] = st.played[b] = st.week;
    // Mapa que a equipe ainda conhece pouco: aprende jogando (até 80)
    // Rating de mapa: sobe com vitória acima do esperado pelo ELO e cai com derrota (mais rápido em mapa novo).
    for (const m of res.maps) { const w0 = m.score[0] > m.score[1], mg = Math.abs(m.score[0] - m.score[1]) / (mr.half + 1); CH.mapResult(T0, m.map, w0, ea, mg, st); CH.mapResult(T1, m.map, !w0, 1 - ea, mg, st); }
    if (!draw) { const sweep = Math.min(...res.wins) === 0 && res.maps.length >= 2; CH.afterSeries(T0, T0.players, res.maps.length, wi === 0, sweep); CH.afterSeries(T1, T1.players, res.maps.length, wi === 1, sweep); }
    else { CH.addPairs(T0, T0.players, res.maps.length); CH.addPairs(T1, T1.players, res.maps.length); }
    // Carga da semana: presencial cansa o dobro do online (qualifier, liga, copa); MD1 cansa menos, MD5 mais.
    const L = (e.city === "Online" ? 0.2 : 0.42) * (bo === 1 ? 0.6 : bo === 5 ? 1.4 : 1);
    st.wload[a] = (st.wload[a] || 0) + L; st.wload[b] = (st.wload[b] || 0) + L;
    const c = { a, b, bo, ro: [A.players.slice(), B.players.slice()], tm: [A.maps, B.maps], ch: ch.map(Math.round), w: res.wins, maps: res.maps.map(m => ({ m: m.map, s: m.score })), seed, mods, stage, ...(tp ? { tp } : {}), ...(fin ? { fin: 1 } : {}), wk: st.week, ed: [delta, -deltaB], el: [ra, rb], stk, sw: bo >= 3, ...(slot && slot.start ? { st0: slot.start } : {}) };   // st0: placar de partida (playoff de acesso)
    if (Object.keys(mv).length) c.mv = mv;
    if (!defM) c.rl = { ...mr, decider: RL.match.decider };   // regras da época, para reconstruir a série
    if (sk !== undefined) c.sk = sk;
    if (mt != null) c.mt = mt;
    // Lances para os melhores momentos: [mapa, tipo, jogador ou lado, detalhe, placar no lance].
    const hl = [];
    res.maps.forEach((m, i) => {
      const minor = TP(e).minor;   // em classificatório e liga só os lances raros
      for (const x of m.hl || []) if (!minor || (x.k === "clutch" && x.vs >= 4)) hl.push(x.k === "ace" ? [i, "ace", x.id, 0, x.sc] : [i, "clutch", x.id, x.vs, x.sc]);
      const wn = m.score[0] > m.score[1] ? 0 : 1;
      if (m.low && m.low[wn] <= -Math.round(7 * mr.half / 12)) hl.push([i, "virada", wn, -m.low[wn], m.score]);
    });
    if (hl.length) c.hl = hl;
    if (A.focus || B.focus) c.fo = [A.focus || null, B.focus || null];
    if (A.worn || B.worn) c.wn = [A.worn || null, B.worn || null];
    e.series.push(c);
    ST.series(st, db, e, { a, b, win, lose, draw, res, stage, tp, fin, ra, rb }, TP(e).quiet ? () => {} : news);
    return { win, lose, draw, c };
  }

  // Série da copa das academias: sem ELO, VRS, viagem, desgaste, entrosamento, desfalques nem estatística do semestre
  // (só a do torneio). Os mapas são os da org dona.
  function acadSeries(st, db, e, a, b, bo, stage, slot) {
    const tp = slot && slot.tp, pool = st.pool || E.defaultPool();
    const [A, B] = [a, b].map(id => { const T = AC.team(db, id); return { ...T, maps: Object.fromEntries(pool.map(m => [m, (T.maps || {})[m] ?? 68])) }; });
    for (const pid of [...A.players, ...B.players]) db.players[pid].pro = 1;
    const seed = hash(st.seedBase, e.id, e.series.length), rng = E.rngFrom(seed);
    const RL = R(st), defM = RU.isDefaultMatch(RL), mr = RU.matchRules(RL), sk = RL.world.balance !== "realista" ? RU.skillOf(RL) : undefined;
    const log = E.autoVeto([A, B], bo, rng, pool, { decider: RL.match.decider });
    const plan = E.seriesMaps(log, [A, B], rng);
    const mv = MK.moraleDelta(db.players, [...A.players, ...B.players]), mods = [0, 0];
    const res = E.simulateSeries(A, B, MK.deltaView(db.players, mv), plan, { seed, mods, lite: true, rules: defM ? undefined : mr, skill: sk });
    const wi = res.winner, draw = wi === -1, win = draw ? null : wi === 0 ? a : b, lose = draw ? null : wi === 0 ? b : a;
    for (const m of res.maps) for (const [pid, s] of Object.entries(m.stats)) {
      const x = e.pstats[pid] = e.pstats[pid] || { team: s.team, nick: s.nick, maps: 0, s: E.blankStats() };
      x.maps++; E.addStats(x.s, s.CT); E.addStats(x.s, s.T);
      if (tp === "playoffs") { const y = x.ko = x.ko || AW.bagOf(); y.maps++; E.addStats(y.s, s.CT); E.addStats(y.s, s.T); }
    }
    const c = { a, b, bo, ro: [A.players.slice(), B.players.slice()], tm: [A.maps, B.maps], ch: [50, 50], w: res.wins, maps: res.maps.map(m => ({ m: m.map, s: m.score })), seed, mods, stage, ...(tp ? { tp } : {}), ...(slot && slot.fin ? { fin: 1 } : {}), wk: st.week, sw: bo >= 3 };
    if (Object.keys(mv).length) c.mv = mv;
    if (!defM) c.rl = { ...mr, decider: RL.match.decider };
    if (sk !== undefined) c.sk = sk;
    e.series.push(c);
    return { win, lose, draw, c };
  }

  // ---------- Formatos ----------
  // Buchholz (como no Major): soma do saldo (vitórias − derrotas) dos adversários já enfrentados.
  const buchholz = (sw, id) => sw.opp[id].reduce((s, o) => s + sw.rec[o][0] - sw.rec[o][1], 0);
  function swissPair(st, e, active, rec, opp) {
    const sw = e.swiss || { rec, opp };
    const seedOf = id => e.seed.indexOf(id);
    // Rodada 1: metade de cima contra a de baixo (1x9, 2x10, ..., 8x16).
    if (active.every(id => rec[id][0] === 0 && rec[id][1] === 0)) {
      const o = [...active].sort((x, y) => seedOf(x) - seedOf(y)), h = Math.floor(o.length / 2), pairs = [];
      for (let i = 0; i < h; i++) pairs.push([o[i], o[i + h]]);
      return { pairs, bye: o.length % 2 ? o[o.length - 1] : undefined };
    }
    // Depois: grupos pela campanha; dentro do grupo, ordem por Buchholz e seed; o mais alto pega o mais baixo possível sem repetir confronto.
    const groups = {};
    for (const id of active) { const k = rec[id].join("-"); (groups[k] = groups[k] || []).push(id); }
    const keys = Object.keys(groups).sort((x, y) => { const [wx, lx] = x.split("-").map(Number), [wy, ly] = y.split("-").map(Number); return (wy - ly) - (wx - lx) || wy - wx; });
    const pairs = []; let carry = [];
    const match = list => {   // emparelhamento completo sem revanche, preferindo alto x baixo (backtracking)
      if (!list.length) return [];
      const [top, ...rest] = list;
      for (let j = rest.length - 1; j >= 0; j--) {
        if (opp[top].includes(rest[j])) continue;
        const sub = match(rest.filter((_, k) => k !== j));
        if (sub) return [[top, rest[j]], ...sub];
      }
      return null;
    };
    for (const k of keys) {
      const g = [...carry, ...groups[k].sort((x, y) => buchholz(sw, y) - buchholz(sw, x) || seedOf(x) - seedOf(y))]; carry = [];
      if (g.length % 2) carry.push(g.pop());
      const m = match(g);
      if (m) { pairs.push(...m); continue; }
      // sem emparelhamento perfeito: aceita uma revanche no fim, como antes
      while (g.length) { const top = g.shift(); let j = g.length - 1; while (j > 0 && opp[top].includes(g[j])) j--; pairs.push([top, g.splice(j, 1)[0]]); }
    }
    return { pairs, bye: carry[0] };
  }
  // Cada série é precedida por um aviso "pending" (sem efeito) e seguida por "played".
  // Isso permite avançar jogo a jogo, ver o próximo jogo antes de ele acontecer e reproduzir a semana a partir de um ponto salvo.
  // Rodada: lista de confrontos conhecida antes do primeiro jogo; cada slot recebe o índice da série quando é jogado.
  // Rodada com dados que a tela e a imprensa leem sem depender do texto: tipo ("suico", "grupo", "pontos", "playoffs",
  // "chave", "desempate" ou "regional"), fase da receita (stg) e nome da coluna (col). Cada jogo leva o tipo (tp) e a
  // final dos playoffs leva fin; a série guarda os dois.
  function openRound(e, label, list, tipo, col) {
    const rd = { label, wk: null, tipo, list: list.map(x => ({ ...x, idx: null, tp: tipo })) };
    if (col) rd.col = col;
    if (e.stg != null) rd.stg = e.stg;
    (e.rounds = e.rounds || []).push(rd);
    return rd;
  }
  const groupRound = (e, label, list) => openRound(e, label, list, "grupo");
  function* match(st, db, e, a, b, bo, stage, slot) {
    yield { type: "pending", ev: e.id, name: e.name, tier: e.tier, a, b, bo, stage };
    const r = playSeries(st, db, e, a, b, bo, stage, slot);
    if (slot) slot.idx = e.series.length - 1;
    yield { type: "played", ev: e.id, idx: e.series.length - 1 };
    return r;
  }
  function* runSwiss(st, db, e, teams, { adv = 3, elim = 3, rounds = 0, boFixed = 0, label = "Swiss" } = {}) {
    // Swiss com eliminação (adv/elim) ou com número fixo de rodadas (liga: uma rodada por chamada).
    const sw = e.swiss = e.swiss || { teams: [...teams], rec: {}, opp: {}, round: 0, log: [] };
    if (!e.seed) e.seed = [...teams];
    for (const id of teams) { sw.rec[id] = sw.rec[id] || [0, 0]; sw.opp[id] = sw.opp[id] || []; }
    const done = id => rounds ? false : (sw.rec[id][0] >= adv || sw.rec[id][1] >= elim);
    while (true) {
      const active = sw.teams.filter(id => !done(id));
      if (active.length < 2) break;
      sw.round++;
      const { pairs, bye } = swissPair(st, e, active, sw.rec, sw.opp);
      const roundLog = { n: sw.round, matches: [] };
      sw.log.push(roundLog);
      const rd = openRound(e, `${label} · rodada ${sw.round}`, pairs.map(([a, b]) => {
        const decisive = !rounds && (sw.rec[a][0] === adv - 1 || sw.rec[a][1] === elim - 1 || sw.rec[b][0] === adv - 1 || sw.rec[b][1] === elim - 1);
        return { a, b, bo: boFixed || (decisive ? 3 : 1) };
      }), "suico", `Rodada ${sw.round}`);
      rd.wk = st.week; if (bye) rd.bye = bye;
      for (const slot of rd.list) {
        const { a, b, bo } = slot;
        const { win, lose } = yield* match(st, db, e, a, b, bo, `${label} · rodada ${sw.round}`, slot);
        sw.rec[win][0]++; sw.rec[lose][1]++; sw.opp[a].push(b); sw.opp[b].push(a);
        roundLog.matches.push(e.series.length - 1);
      }
      if (bye) { sw.rec[bye][0]++; roundLog.bye = bye; }
      yield { type: "round", ev: e.id, label: `${e.name}: ${label} · rodada ${sw.round} concluída` };
      if (rounds) break;
    }
    return sw;
  }
  function swissStandings(e) {
    const sw = e.swiss; if (!sw) return [];
    const buch = id => buchholz(sw, id);
    return [...sw.teams].sort((x, y) => (sw.rec[y][0] - sw.rec[y][1]) - (sw.rec[x][0] - sw.rec[x][1]) || sw.rec[y][0] - sw.rec[x][0] || buch(y) - buch(x) || e.seed.indexOf(x) - e.seed.indexOf(y));
  }
  // Sorteio por potes: equipes ordenadas por ELO formam potes do tamanho do número de grupos e cada pote é sorteado
  // entre os grupos. Dentro do grupo, a seed segue a ordem dos potes.
  function drawGroups(st, e, teams, g) {
    const r = E.rngFrom(hash(st.seedBase, e.id, e.stg ? `sorteio${e.stg}` : "sorteio"));
    const groups = Array.from({ length: g }, () => []);
    if (R(st).world.draw === "aleatorio") {   // sorteio puro: sem potes
      const all = shuffled(teams, r); all.forEach((id, i) => groups[i % g].push(id)); return groups;
    }
    const sorted = TP(e).acad ? [...teams] : [...teams].sort((a, b) => rv(st, b) - rv(st, a));   // copa das academias: a ordem de e.teams (cupField)
    for (let i = 0; i < sorted.length; i += g) {
      const pot = sorted.slice(i, i + g);
      for (let k = pot.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [pot[k], pot[j]] = [pot[j], pot[k]]; }
      pot.forEach((id, k) => groups[k].push(id));
    }
    return groups;
  }
  const shuffled = (list, r) => { const a = [...list]; for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
  const GN = "ABCDEFGHIJKLMNOP";
  // Grupo de 8 em eliminação dupla (como no IEM): chave superior 1x8, 4x5, 2x7, 3x6; quem perde cai para a inferior.
  // Vencedor da final da superior vai direto à semifinal; o vice da superior e o vencedor da inferior vão às quartas.
  function* deGroups(st, db, e, bo = 3, pre = "") {
    const G = drawGroups(st, e, e.teams, 2).map((s, gi) => ({ name: "AB"[gi], seeds: s, order: [], de: true, adv: 3 }));
    e.groups = G;
    const L = gi => `Grupo ${G[gi].name}`;
    function* play(R) { const out = []; for (const sl of R.list) out.push(yield* match(st, db, e, sl.a, sl.b, bo, `${pre}${L(sl.g)} · ${sl.t}`, sl)); return out; }
    const R1 = groupRound(e, `${pre}Grupos · chave superior, rodada 1`, G.flatMap((g, gi) => [[0, 7], [3, 4], [1, 6], [2, 5]].map(([x, y]) => ({ a: g.seeds[x], b: g.seeds[y], bo, g: gi, t: "superior, rodada 1" })))); R1.wk = st.week;
    const r1 = yield* play(R1);
    yield { type: "round", ev: e.id, label: `${e.name}: primeira rodada dos grupos concluída` };
    const R2 = groupRound(e, `${pre}Grupos · semifinais da superior e 1ª rodada da inferior`, G.flatMap((g, gi) => { const m = r1.slice(gi * 4, gi * 4 + 4); return [
      { a: m[0].win, b: m[1].win, bo, g: gi, t: "semifinal da superior" }, { a: m[2].win, b: m[3].win, bo, g: gi, t: "semifinal da superior" },
      { a: m[0].lose, b: m[1].lose, bo, g: gi, t: "inferior, rodada 1" }, { a: m[2].lose, b: m[3].lose, bo, g: gi, t: "inferior, rodada 1" }]; })); R2.wk = st.week;
    const r2 = yield* play(R2);
    yield { type: "round", ev: e.id, label: `${e.name}: semifinais da superior e 1ª rodada da inferior concluídas` };
    const R3 = groupRound(e, `${pre}Grupos · final da superior e 2ª rodada da inferior`, G.flatMap((g, gi) => { const m = r2.slice(gi * 4, gi * 4 + 4); return [
      { a: m[0].win, b: m[1].win, bo, g: gi, t: "final da superior" },
      { a: m[2].win, b: m[1].lose, bo, g: gi, t: "inferior, rodada 2" }, { a: m[3].win, b: m[0].lose, bo, g: gi, t: "inferior, rodada 2" }]; })); R3.wk = st.week;
    const r3 = yield* play(R3);
    yield { type: "round", ev: e.id, label: `${e.name}: finais da superior concluídas` };
    const R4 = groupRound(e, `${pre}Grupos · final da inferior`, G.map((g, gi) => { const m = r3.slice(gi * 3, gi * 3 + 3); return { a: m[1].win, b: m[2].win, bo, g: gi, t: "final da inferior" }; })); R4.wk = st.week;
    const r4 = yield* play(R4);
    G.forEach((g, gi) => {
      const m2 = r2.slice(gi * 4, gi * 4 + 4), m3 = r3.slice(gi * 3, gi * 3 + 3), f = r4[gi];
      const byRank = (a, b) => rv(st, b) - rv(st, a);
      g.order = [m3[0].win, m3[0].lose, f.win, f.lose, ...[m3[1].lose, m3[2].lose].sort(byRank), ...[m2[2].lose, m2[3].lose].sort(byRank)];
    });
    yield { type: "round", ev: e.id, label: `${e.name}: fase de grupos encerrada` };
  }
  // Playoffs de 6: quartas 2ºA x 3ºB e 2ºB x 3ºA; os primeiros esperam na semifinal.
  function* bracket6(st, db, e, A, B, finalBo, bo = 3) {
    const rounds = []; e.bracket = rounds;
    const run = function* (name, list) {
      const rd = { name, matches: [] }; rounds.push(rd);
      const RR = openRound(e, `Playoffs · ${name}`, list, "playoffs", name); RR.wk = st.week; RR.ko = true;
      if (name === "Final") RR.list.forEach(x => x.fin = 1);
      const out = []; for (const sl of RR.list) { out.push(yield* match(st, db, e, sl.a, sl.b, sl.bo, `Playoffs · ${name}`, sl)); rd.matches.push(e.series.length - 1); }
      yield { type: "round", ev: e.id, label: `${e.name}: ${name.toLowerCase()} concluída${name === "Quartas" ? "s" : ""}` };
      return out;
    };
    const q = yield* run("Quartas", [{ a: A[1], b: B[2], bo }, { a: B[1], b: A[2], bo }]);
    const sf = yield* run("Semifinal", [{ a: A[0], b: q[1].win, bo }, { a: B[0], b: q[0].win, bo }]);
    const f = yield* run("Final", [{ a: sf[0].win, b: sf[1].win, bo: finalBo }]);
    return [[f[0].win], [f[0].lose], [sf[0].lose, sf[1].lose], [q[0].lose, q[1].lose]];
  }
  function* gslAll(st, db, e, groups, bo = 3, pre = "") {
    // Todos os grupos avançam juntos: aberturas, depois vencedores e eliminação, depois decisivas.
    const L = gi => `Grupo ${GN[gi]}`;
    const G = groups.map((g, gi) => ({ name: GN[gi], seeds: g, order: [] }));
    e.groups = G;
    const r1 = [];
    const R1 = groupRound(e, `${pre}Grupos · aberturas`, groups.flatMap(([s1, s2, s3, s4], gi) => [{ a: s1, b: s4, bo, g: gi }, { a: s2, b: s3, bo, g: gi }])); R1.wk = st.week;
    for (let gi = 0; gi < groups.length; gi++) { r1.push([yield* match(st, db, e, R1.list[gi * 2].a, R1.list[gi * 2].b, bo, `${pre}${L(gi)} · abertura`, R1.list[gi * 2]), yield* match(st, db, e, R1.list[gi * 2 + 1].a, R1.list[gi * 2 + 1].b, bo, `${pre}${L(gi)} · abertura`, R1.list[gi * 2 + 1])]); }
    yield { type: "round", ev: e.id, label: `${e.name}: aberturas dos grupos concluídas` };
    const r2 = [];
    const R2 = groupRound(e, `${pre}Grupos · vencedores e eliminação`, r1.flatMap(([m1, m2], gi) => [{ a: m1.win, b: m2.win, bo, g: gi, t: "vencedores" }, { a: m1.lose, b: m2.lose, bo, g: gi, t: "eliminação" }])); R2.wk = st.week;
    for (let gi = 0; gi < groups.length; gi++) { const s1 = R2.list[gi * 2], s2 = R2.list[gi * 2 + 1]; r2.push([yield* match(st, db, e, s1.a, s1.b, bo, `${pre}${L(gi)} · vencedores`, s1), yield* match(st, db, e, s2.a, s2.b, bo, `${pre}${L(gi)} · eliminação`, s2)]); }
    yield { type: "round", ev: e.id, label: `${e.name}: jogos de vencedores e de eliminação concluídos` };
    const R3 = groupRound(e, `${pre}Grupos · decisivas`, r2.map(([w, l], gi) => ({ a: w.lose, b: l.win, bo, g: gi, t: "decisiva" }))); R3.wk = st.week;
    for (let gi = 0; gi < groups.length; gi++) { const [w, l] = r2[gi]; const d = yield* match(st, db, e, R3.list[gi].a, R3.list[gi].b, bo, `${pre}${L(gi)} · decisiva`, R3.list[gi]); G[gi].order = [w.win, d.win, d.lose, l.lose]; }
    yield { type: "round", ev: e.id, label: `${e.name}: fase de grupos encerrada` };
  }
  // Ordem de chaveamento de 16 (1x16, 8x9, 4x13, 5x12, 2x15, 7x10, 3x14, 6x11), em índices.
  const ORDER16 = [0, 15, 7, 8, 3, 12, 4, 11, 1, 14, 6, 9, 2, 13, 5, 10];
  function* bracket(st, db, e, seeds, { finalBo = 3, label = "Playoffs", bo = 3 } = {}) {
    const rounds = [];
    e.bracket = rounds;
    const n = seeds.length;
    let cur = n === 16 ? Array.from({ length: 8 }, (_, i) => [seeds[ORDER16[2 * i]], seeds[ORDER16[2 * i + 1]]])
      : n === 8 ? [[seeds[0], seeds[7]], [seeds[3], seeds[4]], [seeds[1], seeds[6]], [seeds[2], seeds[5]]] : n === 2 ? [[seeds[0], seeds[1]]] : [[seeds[0], seeds[3]], [seeds[1], seeds[2]]];
    const names = n === 16 ? ["Oitavas", "Quartas", "Semifinal", "Final"] : n === 8 ? ["Quartas", "Semifinal", "Final"] : n === 2 ? ["Final"] : ["Semifinal", "Final"];
    const out = [];
    for (let r = 0; r < names.length; r++) {
      const isFinal = r === names.length - 1;
      const rd = { name: names[r], matches: [] }; rounds.push(rd);
      const RR = openRound(e, `${label} · ${names[r]}`, cur.map(([a, b]) => ({ a, b, bo: isFinal ? finalBo : bo, ...(isFinal ? { fin: 1 } : {}) })), "playoffs", names[r]); RR.wk = st.week; RR.ko = true;
      const res = [];
      for (const slot of RR.list) { res.push(yield* match(st, db, e, slot.a, slot.b, slot.bo, `${label} · ${names[r]}`, slot)); rd.matches.push(e.series.length - 1); }
      yield { type: "round", ev: e.id, label: `${e.name}: ${names[r].toLowerCase()} concluída${names[r] === "Quartas" || names[r] === "Oitavas" ? "s" : ""}` };
      out.push(res.map(x => x.lose));
      if (isFinal) { out.push([res[0].win]); break; }
      const nxt = []; for (let i = 0; i < res.length; i += 2) nxt.push([res[i].win, res[i + 1].win]); cur = nxt;
    }
    out.reverse(); // [ [campeão], [vice], [semis], [quartas], [oitavas] ]
    if (out.length > 4) out.splice(3, 2, [...out[3], ...out[4]]);   // chave de 16: quartas e oitavas juntas no 5º-16º
    return out;
  }

  // ---------- Liga em todos contra todos (MD2, pontos por mapa) ----------
  function circle(ids) {
    const t = [...ids]; if (t.length % 2) t.push(null);
    const n = t.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; if (a && b) pairs.push(r % 2 ? [b, a] : [a, b]); }
      rounds.push(pairs);
      t.splice(1, 0, t.pop());
    }
    return rounds;
  }
  // ---------- Tier 4: Ascend ----------
  // Vagas no playoff global de 8: Europa 4, Américas 2, Ásia 2. Região com poucas equipes cede vaga para a Europa.
  const A4_SLOTS = { "Europa": 4, "Américas": 2, "Ásia": 2 };
  // Fase "regional" (Ascend): inscrição de quem está livre, grupos online por região e chave regional quando há mais
  // grupos que vagas. Os classificados (stage.adv, pelo ranking) vão aos playoffs da receita.
  function* regionalStage(st, db, e, stage) {
    const w = st.week;
    const busy = new Set(st.events.filter(x => x !== e && TP(x).busy && x.phases.some(ph => ph.week === w || ph.week === w + 1)).flatMap(x => x.teams));
    const all = st.teams.filter(id => { const t = db.teams[id]; return t && !t.disbanded && t.players.length >= 5 && !busy.has(id); });
    const byReg = {}; for (const id of all) { const r = db.teams[id].home || db.teams[id].region; (byReg[r] = byReg[r] || []).push(id); }
    const slots = {}; let spare = 0;
    for (const r of REGIONS) { const n = (byReg[r] || []).length, want = A4_SLOTS[r] || 0, got = Math.min(want, Math.floor(n / 2)); slots[r] = got; spare += want - got; }
    slots["Europa"] = Math.min((slots["Europa"] || 0) + spare, Math.floor((byReg["Europa"] || []).length / 2));
    e.teams = all.sort((a, b) => rv(st, b) - rv(st, a)); e.seed = [...e.teams]; e.status = "live";
    e.a4 = { slots, groups: [], adv: {} }; e.table = {};
    for (const reg of REGIONS) {
      const list = (byReg[reg] || []).sort((a, b) => rv(st, b) - rv(st, a)), s = slots[reg];
      if (!s) continue;
      const g = list.length <= s * 5 ? s : s * 2;                    // grupos de até 5; se não couber, o dobro de grupos e uma chave regional
      const groups = drawGroups(st, e, list, g);
      groups.forEach(teams => { const gi = e.a4.groups.length; e.a4.groups.push({ name: "ABCDEFGHIJKLMNOP"[gi], region: reg, teams }); teams.forEach(id => e.table[id] = { w: 0, l: 0, pts: 0, rd: 0, g: gi }); });
    }
    news(st, w, `${e.name} começa: ${all.length} equipes em ${e.a4.groups.length} grupos online (${REGIONS.filter(r => slots[r]).map(r => `${REG_LABEL[r]}: ${(byReg[r] || []).length}`).join(", ")}). Os 8 melhores vão a Belgrado.`);
    // Grupos em todos contra todos (MD1 no padrão), rodada a rodada em todos os grupos ao mesmo tempo.
    const T4 = R(st).formats.t4;
    const sched = e.a4.groups.map(G => circle(G.teams));
    const nR = Math.max(0, ...sched.map(x => x.length));
    for (let r = 0; r < nR; r++) {
      const list = sched.flatMap((sc, gi) => (sc[r] || []).map(([a, b]) => ({ a, b, bo: T4.bo, g: gi })));
      if (!list.length) continue;
      const rd = openRound(e, `Grupos · rodada ${r + 1}`, list, "pontos", `Rodada ${r + 1}`); rd.wk = w;
      for (const slot of rd.list) {
        const res = yield* match(st, db, e, slot.a, slot.b, T4.bo, `Grupo ${e.a4.groups[slot.g].name} (${REG_LABEL[e.a4.groups[slot.g].region]}) · rodada ${r + 1}`, slot);
        const c = res.c, m = c.maps[0], T = e.table, wa = c.w[0] > c.w[1];
        T[wa ? slot.a : slot.b].w++; T[wa ? slot.b : slot.a].l++; T[wa ? slot.a : slot.b].pts += 3;
        if (T4.bo === 1 && m) { T[slot.a].rd += m.s[0] - m.s[1]; T[slot.b].rd += m.s[1] - m.s[0]; }
        else if (T4.bo !== 1) { T[slot.a].rd += c.w[0] - c.w[1]; T[slot.b].rd += c.w[1] - c.w[0]; }
      }
      yield { type: "round", ev: e.id, label: `${e.name}: rodada ${r + 1} dos grupos concluída` };
    }
    const order = gi => ascendTable(st, e, gi);
    // Chave regional (ainda na semana dos grupos) quando há mais grupos que vagas: 1º contra 1º, MD3.
    for (const reg of REGIONS) {
      const gis = e.a4.groups.map((G, gi) => G.region === reg ? gi : -1).filter(gi => gi >= 0), s = slots[reg];
      if (!gis.length) continue;
      const winners = gis.map(gi => order(gi)[0]).sort((a, b) => (e.table[b].pts - e.table[a].pts) || (e.table[b].rd - e.table[a].rd) || rv(st, b) - rv(st, a));
      if (winners.length <= s) { e.a4.adv[reg] = winners; continue; }
      const pairs = []; for (let i = 0; i < winners.length / 2; i++) pairs.push([winners[i], winners[winners.length - 1 - i]]);
      const rd = openRound(e, `Chave · ${REG_LABEL[reg]}`, pairs.map(([a, b]) => ({ a, b, bo: 3 })), "regional", REG_LABEL[reg]); rd.wk = w; rd.ko = true;
      const adv = [];
      for (const slot of rd.list) { const res = yield* match(st, db, e, slot.a, slot.b, 3, `Chave regional · ${REG_LABEL[reg]}`, slot); adv.push(res.win); }
      e.a4.adv[reg] = adv;
      yield { type: "round", ev: e.id, label: `${e.name}: chave regional (${REG_LABEL[reg]}) concluída` };
    }
    const q = REGIONS.flatMap(r => e.a4.adv[r] || []);
    news(st, w, `${e.name}: classificados para a fase final em Belgrado: ${q.map(id => db.teams[id].tag).join(", ")}.`);
    e.a4.groups.forEach((G, gi) => G.order = order(gi));
    stage.groups = e.a4.groups; stage.table = e.table;
    stage.adv = [...q]; stage.out = e.teams.filter(id => !q.includes(id));   // ordenados nos playoffs (reseed)
    stage.order = [...stage.adv, ...stage.out];
    stage.reseed = true;   // os playoffs são em outra semana: a ordem final sai do ranking daquela semana
  }
  function ascendTable(st, e, gi) {
    const T = e.table;
    return [...e.a4.groups[gi].teams].sort((x, y) => T[y].pts - T[x].pts || T[y].rd - T[x].rd || rv(st, y) - rv(st, x));
  }
  // Quem se classifica num evento que dá vaga vai para o evento pai: entra direto nele, ou numa fila (parent.feed)
  // quando o pai tem fases com convidados em ordem (o Major).
  function feedParent(st, db, e, ids) {
    const parent = RU.parentOf(st, e); if (!parent) return;
    parent.qualified = [...(parent.qualified || []), ...ids];
    if (parent.feed) parent.feed.push(...ids);
    else parent.teams = [...parent.teams, ...ids].sort((a, b) => rv(st, b) - rv(st, a));
  }
  // ---------- Classificatório: inscrição aberta e chave com byes até sobrarem as vagas ----------
  function* runChave(st, db, e) {
    const parent = st.events.find(x => x.id === e.parent);
    const pw = firstWeek(parent);
    // Quem já tem compromisso presencial na semana do torneio não joga o qualifier.
    // Em blocos: só conta como ocupado quem está num torneio de tier igual ou maior (convidado do tier 2 pode tentar o tier 1).
    const busy = new Set(st.events.filter(x => x !== parent && TP(x).busy && x.phases.some(ph => ph.week === pw) && (!parent.block || TP(x).rank >= TP(parent).rank)).flatMap(x => x.teams));
    // Equipe muito desgastada (4,5+) não se inscreve: prefere descansar.
    const pool = rankList(st, db, e.region).filter(id => !parent.teams.includes(id) && !busy.has(id) && ((st.fatigue[id] || 0) < 4.5 || MK.GM.isManaged(st, id)));
    // Inscrição aberta: entram todas as elegíveis da região (até o tamanho da chave); as melhores seeds ganham bye.
    const ent = pool.slice(0, e.size);
    e.teams = [...ent]; e.seed = [...ent]; e.status = "live";
    if (ent.length <= Math.max(1, e.slots)) {
      // poucas inscritas: todas passam sem jogar
      e.qualified = [...ent]; e.status = "done"; e.order = [...ent]; e.place = {}; ent.forEach(id => e.place[id] = "Classificada");
      feedParent(st, db, e, ent);
      if (ent.length) news(st, st.week, `${e.name}: ${ent.map(id => db.teams[id].name).join(", ")} ${ent.length > 1 ? "garantem vaga" : "garante a vaga"} sem jogar (poucas inscritas).`, "info");
      return;
    }
    const QF = R(st).formats.qual;
    let P = 1; while (P < ent.length) P *= 2;
    const slots = Math.min(e.slots, Math.max(1, Math.floor(ent.length / 2)));
    let cur = [...ent]; while (cur.length < P) cur.push(null);
    const out = [];
    const nRounds = Math.max(1, Math.round(Math.log2(P / slots)));
    for (let k = 0; k < nRounds; k++) {
      const last = k === nRounds - 1;
      const pairs = [], next = new Array(cur.length / 2).fill(null);
      for (let i = 0; i < cur.length / 2; i++) {
        const a = cur[i], b = cur[cur.length - 1 - i];
        if (a && b) pairs.push({ a, b, bo: last ? QF.last : QF.bo, t: last ? "vale vaga" : "", pos: i }); else next[i] = a || b;
      }
      const label = last ? "Rodada decisiva" : `Rodada ${k + 1}`;
      if (pairs.length) {
        const rd = openRound(e, `Chave · ${label}`, pairs, "chave", label); rd.wk = st.week; rd.ko = true;
        for (const sl of rd.list) { const res = yield* match(st, db, e, sl.a, sl.b, sl.bo, label, sl); next[sl.pos] = res.win; out.unshift(res.lose); }
        yield { type: "round", ev: e.id, label: `${e.name}: ${label.toLowerCase()} concluída` };
      }
      cur = next;
    }
    cur = cur.filter(Boolean);
    // Vagas que não são potência de 2 (3, 5, 6...): a chave deixa gente a mais. As de pior ranking jogam mais uma, até
    // sobrar o número certo.
    const extra = cur.length - slots;
    if (extra > 0) {
      const low = [...cur].sort((a, b) => rv(st, b) - rv(st, a)).slice(-2 * extra), keep = cur.filter(id => !low.includes(id));
      const rd = openRound(e, "Chave · Jogo pela vaga", Array.from({ length: extra }, (_, i) => ({ a: low[i], b: low[low.length - 1 - i], bo: QF.last, t: "vale vaga", pos: i })), "chave", "Jogo pela vaga"); rd.wk = st.week; rd.ko = true;
      for (const sl of rd.list) { const res = yield* match(st, db, e, sl.a, sl.b, sl.bo, "Jogo pela vaga", sl); keep.push(res.win); out.unshift(res.lose); }
      yield { type: "round", ev: e.id, label: `${e.name}: jogos pela vaga concluídos` };
      cur = keep;
    }
    e.qualified = cur; e.status = "done";
    e.order = [...cur, ...out];
    e.place = {}; cur.forEach(id => e.place[id] = "Classificada"); out.forEach(id => e.place[id] = "Eliminada");
    feedParent(st, db, e, cur);
    news(st, st.week, `${e.name}: ${cur.map(id => db.teams[id].name).join(", ")} ${cur.length > 1 ? "garantem vaga" : "garante a vaga"}.`, "info");
    if (parent.block) for (const id of cur) promoteFrom(st, db, parent, id);
  }

  // Convidado do tier 2 que passou no classificatório do tier 1: sai do tier 2, e a vaga vai para o próximo do ranking.
  function promoteFrom(st, db, parent, id) {
    for (const x of st.events) {
      if (x === parent || x.block !== parent.block || !TP(x).busy || TP(x).rank >= TP(parent).rank || !x.teams.includes(id)) continue;
      x.teams = x.teams.filter(t => t !== id);
      const inBlock = new Set(st.events.filter(y => y.block === parent.block && TP(y).busy).flatMap(y => y.teams));
      const rep = rankList(st, db).find(t => !inBlock.has(t) && okFor(db, x, t) && (st.fatigue[t] || 0) < 4.5);
      if (rep) { x.teams = [...x.teams, rep].sort((a, b) => rv(st, b) - rv(st, a)); news(st, st.week, `${db.teams[id].name} passou no classificatório e vai jogar ${parent.name}; a vaga no ${x.name} fica com ${db.teams[rep].name}.`, "info"); }
    }
  }
  // Vagas que sobraram (poucas inscritas numa região): completam pelo ranking geral com quem não joga nada no bloco.
  function fillBlock(st, db, e) {
    if (!e.block || e.teams.length >= e.size) return;
    const inBlock = new Set(st.events.filter(y => y.block === e.block && TP(y).busy).flatMap(y => y.teams));
    const add = rankList(st, db).filter(t => !inBlock.has(t) && okFor(db, e, t)).slice(0, e.size - e.teams.length);
    if (!add.length) return;
    e.teams = [...e.teams, ...add].sort((a, b) => rv(st, b) - rv(st, a));
    news(st, st.week, `${e.name}: ${add.length} ${add.length > 1 ? "vagas sobraram nos classificatórios e foram completadas" : "vaga sobrou nos classificatórios e foi completada"} pelo ranking (${add.map(id => db.teams[id].tag).join(", ")}).`, "info");
  }

  // ---------- Receitas: fases genéricas ----------
  // Equipes que entram em cada fase: as mais bem colocadas vão direto para as fases adiantadas (a última recebe as
  // primeiras), como no Major; a primeira fase fica com o resto.
  function stageSeeds(e, k) {
    const S = e.fmt.stages, out = [];
    let pos = 0;
    for (let i = S.length - 1; i >= 1; i--) { out[i] = e.teams.slice(pos, pos + (S[i].inv || 0)); pos += S[i].inv || 0; }
    out[0] = e.teams.slice(pos);
    return out[k];
  }
  // Quem passa dos grupos, na ordem de chaveamento: primeiros, depois segundos com os grupos girados (sem reencontro).
  function groupSeeds(G, per) {
    const out = [];
    for (let pos = 0; pos < per; pos++) {
      const row = G.map(g => g.order[pos]);
      out.push(...(pos % 2 && G.length > 2 ? [...row.slice(G.length / 2), ...row.slice(0, G.length / 2)] : row));
    }
    return out;
  }
  const groupRest = (G, from) => { const out = []; for (let pos = from; pos < Math.max(...G.map(g => g.order.length)); pos++) out.push(...G.map(g => g.order[pos]).filter(Boolean)); return out; };
  // Uma fase da receita. Evento de fase única roda no próprio evento (e.swiss, e.groups, e.table, como antes); com
  // várias fases (e o Major), cada uma roda num evento temporário e fica guardada em e.stages.
  const canShrink = e => !!(e.zorg && !RU.isMajor(e)) || !!(e.src && e.src.only);
  function* runStage(st, db, e, k) {
    // Torneio de organizadora sem equipes para a chave (cenário do zero: regional, ou circuito ainda pequeno para os
    // torneios simultâneos do bloco): vira grupos GSL do maior tamanho que cabe.
    if (k === 0 && canShrink(e) && e.teams.length < e.fmt.stages[0].n && e.teams.length >= 4 && !e.fmt.stages[0].inv) {
      const n = e.teams.length >= 16 ? 16 : e.teams.length >= 8 ? 8 : 4;
      e.teams = [...e.teams].sort((a, b) => rv(st, b) - rv(st, a)).slice(0, n);
      e.fmt.stages = [{ type: "gsl", n, bo: 3, inv: 0 }]; e.size = n;
      if (e.fmt.po && !e.fmt.po.type) e.fmt.po.n = Math.min(e.fmt.po.n, n / 2);
    }
    // RMR com menos equipes do que a chave (região pequena, cenário do zero): vira grupos GSL do maior tamanho que cabe,
    // com as melhores do ranking, e no máximo metade dele vai ao Major.
    if (k === 0 && RU.isRmr(e) && e.teams.length < e.fmt.stages[0].n && e.teams.length >= 4) {
      const n = e.teams.length >= 8 ? 8 : 4;
      e.teams = [...e.teams].sort((a, b) => rv(st, b) - rv(st, a)).slice(0, n);
      e.fmt.stages[0] = { type: "gsl", n, bo: 3, inv: 0 }; e.size = n;
      if (e.fmt.po && e.fmt.po.type === "vagas") e.fmt.po.n = e.slots = Math.min(e.slots, n / 2);
    }
    const F = e.fmt, s = F.stages[k];
    if (k === 0 && e.feed && e.teams.length <= (e.invSize || 0)) {
      // Primeira fase com fila (Major): classificados dos RMRs; vagas não preenchidas vão para o próximo do ranking.
      const D = e.invSize || 0, need = s.n - (s.inv || 0), q = [...e.feed].filter(id => !e.teams.slice(0, D).includes(id));
      for (const id of rankList(st, db)) { if (q.length >= need) break; if (!e.teams.includes(id) && !q.includes(id)) q.push(id); }
      e.teams = [...e.teams.slice(0, D), ...q.slice(0, need).sort((a, b) => rv(st, b) - rv(st, a))];
    }
    e.stages = e.stages || [];
    const prev = k ? e.stages[k - 1] : null;
    let entrants = k ? [...stageSeeds(e, k), ...prev.adv] : stageSeeds(e, 0);
    const multi = F.stages.length > 1, pre = multi ? `Fase ${k + 1} · ` : "";
    if (R(st).world.draw === "aleatorio" && s.type === "suico") entrants = shuffled(entrants, E.rngFrom(hash(st.seedBase, e.id, k, "ordem")));
    // A fase usa a sede, a premiação e os desfalques do evento: um visto negado vale para todas as fases.
    e.abs = e.abs || {}; e.standins = e.standins || []; e.trav = e.trav || {}; e.rounds = e.rounds || [];
    const X = !multi ? e : { swiss: null, seed: entrants, teams: entrants, series: e.series, pstats: e.pstats, tier: e.tier, name: e.name, id: e.id, rounds: e.rounds,
      city: e.city, cc: e.cc, venue: e.venue, prize: e.prize, kind: e.kind, org: e.org, abs: e.abs, standins: e.standins, trav: e.trav, stg: k };
    const stage = { n: k + 1, type: s.type, rec: null, log: null, order: entrants, adv: [], out: [] };
    e.stages[k] = stage;
    if (multi) e.liveStage = X; else e.stg = k;
    if (s.type === "regional") yield* regionalStage(st, db, e, stage);
    else if (s.type === "suico") {
      const kw = Math.log2(s.n) - 1;
      if (!multi) e.seed = [...entrants];
      yield* runSwiss(st, db, X, entrants, { adv: kw, elim: kw, boFixed: s.bo === "misto" ? 0 : s.bo, label: multi ? `Fase ${k + 1}` : "Swiss" });
      stage.rec = X.swiss.rec; stage.log = X.swiss.log; stage.order = swissStandings(X);
      stage.adv = stage.order.filter(id => stage.rec[id][0] >= kw); stage.out = stage.order.filter(id => stage.rec[id][0] < kw);
    } else if (s.type === "gsl") {
      yield* gslAll(st, db, X, drawGroups(st, X, entrants, s.n / 4), s.bo, pre);
      const G = X.groups;
      stage.groups = G; stage.order = groupSeeds(G, 4);
      stage.adv = G.length === 2 ? [G[0].order[0], G[1].order[0], G[0].order[1], G[1].order[1]] : groupSeeds(G, 2);
      stage.out = groupRest(G, 2);
    } else if (s.type === "dupla") {
      X.teams = entrants;
      yield* deGroups(st, db, X, s.bo, pre);
      const G = X.groups, [A, B] = G.map(g => g.order);
      stage.groups = G; stage.adv = groupSeeds(G, s.adv);
      stage.out = s.adv === 3 ? [A[3], B[3], A[4], A[5], B[4], B[5], A[6], A[7], B[6], B[7]] : groupRest(G, s.adv);
      stage.order = [...stage.adv, ...stage.out];
    } else if (s.type === "pontos") {
      yield* rrStage(st, db, X, entrants, s, pre);
      const G = X.rrg;
      stage.groups = G; stage.table = X.table;
      stage.adv = groupSeeds(G, s.adv); stage.out = groupRest(G, s.adv); stage.order = [...stage.adv, ...stage.out];
    }
    if (multi) delete e.liveStage; else delete e.stg;
  }
  // Grupos em pontos corridos (todos contra todos dentro do grupo), rodada a rodada em todos os grupos.
  function* rrStage(st, db, X, teams, s, pre) {
    const ng = s.n / s.g, groups = ng > 1 ? drawGroups(st, X, teams, ng) : [[...teams]];
    X.rrg = groups.map((t, gi) => ({ name: GN[gi], teams: t, order: [] })); X.table = {};
    X.rrg.forEach((G, gi) => G.teams.forEach(id => X.table[id] = { j: 0, w: 0, l: 0, pts: 0, rd: 0, g: gi }));
    const sched = X.rrg.map(G => circle(G.teams)), nR = Math.max(0, ...sched.map(x => x.length));
    for (let r = 0; r < nR; r++) {
      const list = sched.flatMap((sc, gi) => (sc[r] || []).map(([a, b]) => ({ a, b, bo: s.bo, g: gi })));
      if (!list.length) continue;
      const rd = openRound(X, `${pre}Grupos · rodada ${r + 1}`, list, "pontos", `Rodada ${r + 1}`); rd.wk = st.week;
      for (const slot of rd.list) {
        const res = yield* match(st, db, X, slot.a, slot.b, s.bo, `${pre}${ng > 1 ? `Grupo ${GN[slot.g]} · ` : ""}rodada ${r + 1}`, slot);
        const c = res.c, T = X.table, wa = c.w[0] > c.w[1], W = wa ? slot.a : slot.b, L = wa ? slot.b : slot.a;
        T[W].w++; T[W].pts += 3; T[L].l++; T[slot.a].j++; T[slot.b].j++;
        const d = s.bo === 1 && c.maps[0] ? c.maps[0].s[0] - c.maps[0].s[1] : c.w[0] - c.w[1];   // MD1: saldo de rounds; MD3: de mapas
        T[slot.a].rd += d; T[slot.b].rd -= d;
      }
      yield { type: "round", ev: X.id, label: `${X.name}: rodada ${r + 1} ${ng > 1 ? "dos grupos " : ""}concluída` };
    }
    X.rrg.forEach((G, gi) => { const T = X.table; G.order = [...G.teams].sort((x, y) => T[y].pts - T[x].pts || T[y].rd - T[x].rd || rv(st, y) - rv(st, x)); });
  }
  // ---------- Liga da franquia: duas metades, cada uma um todos contra todos completo (k turnos) ----------
  // Estado em e.liga (e.lg é o id da liga, como "br"). L.turn = rodadas da metade 1 (a tabela t, da copa e do Premier Cup).
  // Formato pela fase (e.fmt.stages[0]): bo 3 ou 1 (st.fr.bo) e legs = turnos no semestre (2 no calendário antigo).
  const ligaBo = e => ((e.fmt && e.fmt.stages && e.fmt.stages[0]) || {}).bo === 1 ? 1 : 3;
  // MD3, pontos como no vôlei: vencer sem perder mapa vale 3; perdendo mapa, 2, e o perdedor que venceu mapa leva 1.
  // MD1: só vitória (1 ponto) e derrota (0).
  const ligaPts = (c, bo = 3) => {
    const i = c.w[0] > c.w[1] ? 0 : 1, p = [0, 0];
    if (bo === 1) { p[i] = 1; return p; }
    p[i] = c.w[1 - i] ? 2 : 3; p[1 - i] = c.w[1 - i] ? 1 : 0;
    return p;
  };
  // Ordem da tabela: pontos, confronto direto (pontos nos jogos entre os empatados; com 3 ou mais, mini-tabela), saldo de
  // mapas, saldo de rounds (rr; save antigo não tem) e VRS (o da última rodada jogada, guardado no evento). Em MD1 os
  // pontos são as vitórias e o saldo de mapas não entra.
  // from: "turno" (só a metade 1) ou "total".
  function ligaTable(e, from = "total") {
    const L = e.liga; if (!L) return [...(e.teams || [])];
    const v = L.vrs || {}, row = id => from === "turno" ? L.table[id].t : L.table[id], bo = ligaBo(e), md = bo === 1 ? () => 0 : (x, y) => row(y).rd - row(x).rd;
    const h = {}, rounds = e.rounds || [];
    for (const rd of from === "turno" ? rounds.slice(0, L.turn) : rounds) for (const { idx } of rd.list) {
      const c = idx != null && e.series[idx];
      if (!c || row(c.a).pts !== row(c.b).pts) continue;   // só jogos entre empatados em pontos
      const [a, b] = ligaPts(c, bo); h[c.a] = (h[c.a] || 0) + a; h[c.b] = (h[c.b] || 0) + b;
    }
    return Object.keys(L.table).sort((x, y) => row(y).pts - row(x).pts || (h[y] || 0) - (h[x] || 0) || md(x, y) || (row(y).rr || 0) - (row(x).rr || 0) || (v[y] || 0) - (v[x] || 0) || e.teams.indexOf(x) - e.teams.indexOf(y));
  }
  function* ligaRound(st, db, e, k, rd) {
    if (!e.liga) {
      // Turnos alternam mando: turno par como o círculo, ímpar invertido. Metade 1 = os primeiros legs/2 turnos.
      const first = circle(e.teams), table = {}, legs = ((e.fmt && e.fmt.stages[k]) || {}).legs || 2, sched = [];
      for (let l = 0; l < legs; l++) sched.push(...(l % 2 ? first.map(r => r.map(([a, b]) => [b, a])) : first));
      for (const id of e.teams) table[id] = { j: 0, w: 0, l: 0, pts: 0, rd: 0, rr: 0, t: { j: 0, w: 0, pts: 0, rd: 0, rr: 0 } };
      e.liga = { sched, turn: first.length * Math.max(1, Math.floor(legs / 2)), table, vrs: {} };
    }
    const L = e.liga, pairs = L.sched[rd];
    if (!pairs) return;
    if (e.status === "upcoming" || e.status === "invited") e.status = "live";
    const s = (e.fmt && e.fmt.stages[k]) || {}, bo = s.bo || 3, quiet = TP(e).quiet, name = `Rodada ${rd + 1}`;
    const R0 = openRound(e, name, pairs.map(([a, b]) => ({ a, b, bo })), "pontos", name); R0.wk = st.week;
    for (const slot of R0.list) {
      const res = yield* match(st, db, e, slot.a, slot.b, bo, name, slot);
      const c = res.c, wa = c.w[0] > c.w[1], W = wa ? slot.a : slot.b, Lo = wa ? slot.b : slot.a, d = c.w[0] - c.w[1];
      const T = L.table, [pa, pb] = ligaPts(c, bo), dr = c.maps.reduce((n, m) => n + m.s[0] - m.s[1], 0);   // saldos de mapas (rd) e de rounds (rr)
      const add = (x, y) => { x.j++; y.j++; x.pts += pa; y.pts += pb; x.rd += d; y.rd -= d; x.rr = (x.rr || 0) + dr; y.rr = (y.rr || 0) - dr; };
      add(T[slot.a], T[slot.b]); T[W].w++; T[Lo].l++;
      if (rd < L.turn) { add(T[slot.a].t, T[slot.b].t); T[W].t.w++; }
    }
    for (const id of e.teams) L.vrs[id] = rv(st, id);
    if (!quiet) yield { type: "round", ev: e.id, label: `${e.name}: rodada ${rd + 1} concluída` };
    if (rd === L.sched.length - 1) {
      const o = ligaTable(e, "total");
      if (e.kind === "lc") lcClose(st, db, e, o);
      else finish(st, db, e, [[o[0]], [o[1]]], o.slice(2), o.slice(2).map((_, i) => `${i + 3}º`), { table: true, quiet });
    }
  }
  // Fechamento do Last Chance: é classificatório, como o RMR. Os Q primeiros vão ao Major (CSLeague.majorPicks); paga o
  // prêmio pela ordem da tabela, sem título, MVP nem EVPs.
  function lcClose(st, db, e, o) {
    const SHARE = RU.SHARES[R(st).world.share], q = o.slice(0, LG.lcOf(st, e.lg).q);
    o.forEach((id, i) => { const amt = Math.round(e.prize * (SHARE[i] || 0)); st.earnings[id] = (st.earnings[id] || 0) + amt; MK.prize(st, db, id, amt, e.name); VR.logPrize(st, db, id, amt); });
    e.qualified = q; e.order = [...o]; e.status = "done";
    e.place = {}; o.forEach((id, i) => e.place[id] = q.includes(id) ? "Classificada" : `${i + 1}º`);
    news(st, st.week, `${q.map(id => db.teams[id].name).join(" e ")} ${q.length > 1 ? "se classificam" : "se classifica"} para o Valve Major pelo ${e.short || e.name}.`, "major");
  }
  // Playoffs da receita (ou a tabela, sem playoffs). Eliminados: da última fase para a primeira.
  function* runPo(st, db, e) {
    const F = e.fmt, p = F.po, S = F.stages;
    if (p.type === "chave") { yield* runChave(st, db, e); return; }
    if (p.type === "vagas") { yield* runVagas(st, db, e); return; }
    if (!S.length) {
      const seeds = e.teams.slice(0, p.n);
      const res = yield* bracket(st, db, e, seeds, { finalBo: p.final, bo: p.bo });
      finish(st, db, e, res, e.teams.slice(p.n));
      return;
    }
    const last = e.stages[S.length - 1], elim = [];
    if (last.reseed) {
      const T = last.table || {};
      last.adv = [...last.adv].sort((a, b) => rv(st, b) - rv(st, a));
      last.out = [...last.out].sort((a, b) => ((T[b] || {}).pts - (T[a] || {}).pts) || ((T[b] || {}).rd - (T[a] || {}).rd) || rv(st, b) - rv(st, a));
    }
    for (let k = S.length - 1; k >= 0; k--) elim.push(...e.stages[k].out);   // da última fase para a primeira, melhor campanha antes
    if (p.n === 0) {
      const o = last.order;
      finish(st, db, e, [[o[0]], [o[1]]], [...o.slice(2), ...elim.filter(id => !o.includes(id))], [...o.slice(2).map((_, i) => `${i + 3}º`)], { table: true });
      return;
    }
    if (p.n === 6) {
      const [A, B] = last.groups.map(g => g.order);
      const res = yield* bracket6(st, db, e, A, B, p.final, p.bo);
      finish(st, db, e, res, elim, S.length === 1 ? ["7º-8º", "7º-8º", "9º-12º", "9º-12º", "9º-12º", "9º-12º", "13º-16º", "13º-16º", "13º-16º", "13º-16º"] : undefined);
      return;
    }
    // Menos classificados que a chave (Ascend com poucas equipes): chave do maior tamanho que couber.
    let n = p.n; while (n > last.adv.length && n > 1) n /= 2;
    if (n < 2) { e.status = "done"; return; }
    const res = yield* bracket(st, db, e, last.adv.slice(0, n), { finalBo: p.final, bo: p.bo });
    finish(st, db, e, res, [...last.adv.slice(n), ...elim]);
  }

  // Fechamento de evento que só dá vagas (RMR): os n primeiros da fase se classificam; no suíço, a última vaga sai numa
  // escada em MD3 quando sobra gente com 3 vitórias.
  function* runVagas(st, db, e) {
    const n0 = e.fmt.po.n;
    let q, out;
    if (e.groups && n0 >= e.groups.length * 2) { q = e.groups.flatMap(g => g.order.slice(0, 2)); out = e.groups.flatMap(g => g.order.slice(2)); }
    else if (e.groups) { const byPos = [0, 1, 2, 3].flatMap(i => e.groups.map(g => g.order[i])).filter(Boolean); q = byPos.slice(0, n0); out = byPos.slice(n0); }
    else {
      const o = swissStandings(e), adv = o.filter(id => e.swiss.rec[id][0] >= 3);
      if (adv.length >= n0 + 2) {
        // Última vaga em escada (MD3): 7º x 8º, e quem vence enfrenta o 6º. O 6º joga uma partida só.
        const n = n0;
        const ladder = function* (name, a, b) {
          const RR = openRound(e, `Desempate · ${name}`, [{ a, b, bo: 3 }], "desempate", name); RR.wk = st.week; RR.ko = true;
          const res = yield* match(st, db, e, a, b, 3, `Desempate · ${name}`, RR.list[0]);
          yield { type: "round", ev: e.id, label: `${e.name}: desempate (${name}) concluído` };
          return res;
        };
        const m1 = yield* ladder(`${n + 1}º x ${n + 2}º`, adv[n], adv[n + 1]);
        const m2 = yield* ladder(`${n}º x vencedor, última vaga`, adv[n - 1], m1.win);
        q = [...adv.slice(0, n - 1), m2.win];
        out = [m2.lose, m1.lose, ...o.filter(id => !adv.includes(id))];
        news(st, st.week, `${e.name}: ${db.teams[m2.win].name} fica com a última vaga no desempate (${db.teams[m2.lose].name} e ${db.teams[m1.lose].name} ficam de fora).`, "major");
      } else { q = adv.slice(0, n0); out = o.filter(id => !q.includes(id)); }
    }
    q.sort((a, b) => rv(st, b) - rv(st, a));
    e.qualified = q; e.order = [...q, ...out]; e.status = "done";
    e.place = {}; q.forEach(id => e.place[id] = "Classificada"); out.forEach(id => e.place[id] = "Eliminada");
    feedParent(st, db, e, q);
    news(st, st.week, `${e.name}: ${q.map(id => db.teams[id].name).join(", ")} garantem vaga na fase 1 do Major.`, "major");
    yield { type: "round", ev: e.id, label: `${e.short || e.name} encerrado` };
    return;
  }
  // ---------- Execução de fases ----------
  // Todo evento tem uma receita (e.fmt): as fases ("stage", uma por fase da receita) e o fechamento ("po": playoffs,
  // chave do classificatório ou vagas do RMR).
  function* runPhase(st, db, e, ph) {
    if (ph.run === "promo") { yield* promoRun(st, db, e); return; }
    if (st.fr) {
      // Franquia: copa, playoffs, Premier Cup e Major descobrem os times na primeira fase, pelo que as ligas já jogaram.
      if (ph === e.phases[0] && !e.teams.length && e.src && ["tabela", "msi", "franquia", "lc", "acad"].includes(e.src.type)) {
        e.teams = LG.entrants(st, db, e);
        if (e.teams.length < (TP(e).acad ? e.size : 2)) { e.status = "done"; e.cancelled = true; e.prize = 0; e.phases = []; return; }
        if (e.status === "upcoming") e.status = "live";
      }
      // Time com menos de 5 (venda, aposentadoria, org vazia): completa o elenco antes do jogo.
      for (const id of e.teams) if (db.teams[id] && db.teams[id].players.length < 5) MK.fillTeam(st, db, id, CTX);
    }
    // Liga (franquia): cada fase é uma rodada.
    if (ph.rd != null) { yield* ligaRound(st, db, e, ph.k || 0, ph.rd); return; }
    // Torneio de organizadora que não juntou nem 4 equipes (cenário do zero): cancelado, sem prêmio.
    if (ph === e.phases[0] && canShrink(e) && e.teams.length < 4 && TP(e).fill) {
      for (const id of rankList(st, db)) { if (e.teams.length >= e.size) break; if (okFor(db, e, id) && !e.teams.includes(id) && !st.events.some(x => x !== e && TP(x).busy && x.teams.includes(id) && x.phases.some(p => p.week === st.week))) e.teams.push(id); }
      if (e.teams.length < 4) {
        e.status = "done"; e.cancelled = true; e.prize = 0; e.teams = []; e.phases = [];
        news(st, st.week, `${e.name} é cancelado: não houve equipes ${e.src && e.src.only ? "da região " : ""}livres para jogar.`, "decline");
        return;
      }
    }
    if (e.size && e.teams.length < e.size && TP(e).fill && ph === e.phases[0]) {
      // Vaga de qualifier que não foi preenchida: vai para a próxima do ranking.
      for (const id of rankList(st, db)) { if (e.teams.length >= e.size) break; if (okFor(db, e, id) && !e.teams.includes(id) && !st.events.some(x => x !== e && TP(x).busy && x.teams.includes(id) && x.phases.some(p => p.week === st.week))) e.teams.push(id); }
      e.teams.sort((a, b) => rv(st, b) - rv(st, a));
    }
    // Mata-mata direto sem equipes para a chave: joga com as 4 melhores.
    if (ph === e.phases[0] && ph.run === "po" && canShrink(e) && !e.fmt.stages.length && e.fmt.po && !e.fmt.po.type && e.teams.length < e.fmt.po.n) {
      e.teams = [...e.teams].sort((a, b) => rv(st, b) - rv(st, a)).slice(0, 4); e.fmt.po.n = e.size = 4;
    }
    if (ph.run === "stage") yield* runStage(st, db, e, ph.k);
    else if (ph.run === "po") yield* runPo(st, db, e);
  }
  // Playoff de acesso (task 26; franquia, st.fr.promo): o último da liga contra o melhor da região no VPC
  // (CSLeague.promoPair), na semana 26, depois do Major. MD5 com a franquia começando 1-0 (promo.adv: o mapa de vantagem
  // não é jogado; o placar da série já começa 1-0). Franquia sem 5 titulares perde por W.O. A vaga troca de dono na
  // virada (CSLeague.semesterEnd). Sem prêmio nem título; conta ELO, VRS e estatísticas como série oficial.
  function* promoRun(st, db, e) {
    const lg = e.lg, sig = LG.LEAGUES[lg].name, x = LG.promoPair(st, db, lg), P = st.fr.promo;
    const off = txt => { e.status = "done"; e.cancelled = true; news(st, st.week, txt, "info"); };
    if (x && x.susp) { LG.promoRecord(st, x); return off(`${e.name}: playoff suspenso. A ${sig} cresce na virada, e as vagas novas vão para a fila do VPC.`); }
    if (!x) return off(`${e.name}: sem playoff neste semestre. Nenhuma equipe do VPC da ${sig} pode desafiar o último da liga.`);
    e.teams = [x.down, x.up]; e.status = "live";
    const D = db.teams[x.down], U = db.teams[x.up];
    let win, txt;
    if (x.wo) {
      win = x.up; e.wo = true;
      txt = `${e.name}: a ${D.name} não tem 5 jogadores e perde por W.O. A ${U.name} sobe para a ${sig}; a ${D.name} cai para o VPC.`;
      LG.promoRecord(st, { ...x, win, bo: P.bo });
    } else {
      const RR = openRound(e, "Final", [{ a: x.down, b: x.up, bo: P.bo, fin: 1, ...(P.adv ? { start: [1, 0] } : {}) }], "playoffs", "Final"); RR.wk = st.week; RR.ko = true;
      const slot = RR.list[0], r = yield* match(st, db, e, x.down, x.up, P.bo, "Final", slot);
      e.bracket = [{ name: "Final", matches: [e.series.length - 1] }];
      win = r.win;
      const sc = `${Math.max(...r.c.w)}-${Math.min(...r.c.w)}`, adv = P.adv ? `, com a ${D.name} começando com 1 mapa de vantagem` : "";
      txt = win === x.up ? `${e.name}: a ${U.name} vence a ${D.name} por ${sc}${adv}, e sobe para a ${sig}. A ${D.name} cai para o VPC.`
        : `${e.name}: a ${D.name} vence a ${U.name} por ${sc}${adv}, e segura a vaga na ${sig}.`;
      LG.promoRecord(st, { ...x, win, w: r.c.w, bo: P.bo });
    }
    const lose = win === x.up ? x.down : x.up;
    e.order = [win, lose]; e.winner = win; e.status = "done";
    e.place = { [win]: win === x.up ? "Sobe para a liga" : "Fica com a vaga", [lose]: lose === x.down ? "Cai para o VPC" : "Fica no VPC" };
    news(st, st.week, txt, "mercado");
    yield { type: "round", ev: e.id, label: `${e.name} concluído` };
  }
  function finish(st, db, e, res, rest, restLabels, opt = {}) {
    const SHARE = RU.SHARES[R(st).world.share];
    const [champ, vice, semis = [], quarters = []] = res;
    const order = [...champ, ...vice, ...semis, ...quarters, ...rest];
    const labels = {};
    champ.forEach(id => labels[id] = "1º"); vice.forEach(id => labels[id] = "2º");
    semis.forEach(id => labels[id] = "3º-4º"); quarters.forEach(id => labels[id] = `5º-${4 + quarters.length}º`);
    const base = order.length - rest.length;
    rest.forEach((id, i) => labels[id] = restLabels ? restLabels[i] : `${base + 1 + Math.floor(i / 4) * 4}º-${Math.min(order.length, base + 4 + Math.floor(i / 4) * 4)}º`);
    const restShare = Math.max(0, 1 - SHARE.slice(0, Math.min(8, order.length)).reduce((a, b) => a + b, 0)) / Math.max(1, rest.length);
    // Copa das academias: as equipes são visões ("<org>~ac"); prêmio e título vão para a org dona.
    const acad = TP(e).acad, own = id => acad ? id.slice(0, -3) : id, nm = id => (acad ? AC.team(db, id) : db.teams[id]).name;
    order.forEach((id, i) => { const amt = Math.round(e.prize * (i < 8 ? SHARE[i] : restShare)); if (acad) return MK.prize(st, db, own(id), amt, e.name); st.earnings[id] = (st.earnings[id] || 0) + amt; MK.prize(st, db, id, amt, e.name); VR.logPrize(st, db, id, amt); });
    if (RU.isMajor(e)) { e.order = order; MK.stickers(st, db, e); }
    e.place = labels; e.order = order; e.winner = champ[0]; e.status = "done";
    if (st.fr && (e.tier === "msi" || e.tier === "major")) LG.coefAdd(st, db, e);   // coeficiente das ligas
    const w = own(champ[0]); st.titles[w] = st.titles[w] || []; st.titles[w].push({ y: st.year, s: st.sem, name: e.name, tier: e.tier });
    const { mvp: best, evps } = AW.eventAwards(st, db, e, res);
    if (!acad) ST.champion(st, db, e, champ[0], best);
    if (!opt.quiet) news(st, st.week, `${nm(champ[0])} é campeã de ${e.name}, ${opt.table ? `terminando à frente de ${nm(vice[0])} na tabela` : `vencendo ${nm(vice[0])} na final`}.${best ? ` MVP: ${best.nick} (rating ${best.rating.toFixed(2).replace(".", ",")}).` : ""}${evps.length ? ` EVPs: ${evps.map(x => x.nick).join(", ")}.` : ""}`, e.tier === "major" ? "major" : "title");
  }

  // ---------- Semana ----------
  const firstWeek = e => Math.min(...e.phases.map(p => p.week));
  // Gerador da semana: convites (1 semana antes), jogos um a um, e o fechamento da semana.
  function* weekGen(st, db) {
    if (st.week > SEM) return endSemester(st, db);
    if (st.week === 0) { MK.preseason(st, db, CTX); st.week = 1; return { preseason: true }; }   // semana 0: só mercado
    const w = st.week;
    MK.ensureStyles(db);
    if (R(st).world.meta && !st.meta) ME.init(st);
    st.topSet = rankList(st, db).slice(0, 20);
    st.wload = {};   // "contra o top 20" usa o ranking do começo da semana
    // Convites saem na semana anterior ao torneio (o Major, no corte da semana 21).
    const inviting = st.events.filter(e => e.status === "upcoming" && TP(e).invites && (e.inviteWeek ? e.inviteWeek === w : firstWeek(e) - 1 === w));
    if (inviting.length) {
      doInvites(st, db, inviting, w);
      for (const e of inviting) {
        e.status = "invited";
        if (RU.isRmr(e)) { news(st, w, `${e.name}: ${e.teams.length} equipes convidadas para ${e.slots} vagas na fase 1 do Major.`, "info"); continue; }
        if (e.block && !e.teams.length) continue;   // tier 3: todas as vagas saem dos classificatórios
        news(st, w, RU.isMajor(e)
          ? `Corte do ranking: saem os convites do ${e.name}. Direto na fase 3: ${e.teams.slice(0, 8).map(id => db.teams[id].tag).join(", ")}. Na fase 2: ${e.teams.slice(8, 16).map(id => db.teams[id].tag).join(", ")}. A fase 1 sai dos RMRs.`
          : `Saem os convites para ${e.name} (semana ${firstWeek(e)}): ${e.teams.slice(0, 4).map(id => db.teams[id].tag).join(", ")} e mais ${e.teams.length - 4}${e.qslots ? `; as outras ${e.size - e.teams.length} vagas saem dos classificatórios` : ""}.`, e.tier === "major" ? "major" : "info");
      }
      yield { type: "invites", events: inviting.map(e => e.id) };
    }
    // Ligas: todas as divisões são montadas antes da primeira rodada, com o mesmo ranking.
    // Equipe gerida que ficou com menos de 5 titulares: completa (banco primeiro, depois livre de emergência) antes dos jogos.
    if (st.gm && st.gm.teams) for (const id of Object.keys(st.gm.teams)) { const t = db.teams[id]; if (t && t.players.length < 5) MK.GM.ensure(st, db, t, CTX); }
    for (const e of st.events) if (e.block && TP(e).busy && firstWeek(e) === w) fillBlock(st, db, e);
    for (const e of st.events) for (const ph of e.phases) if (ph.week === w && e.status !== "done") { if (e.status === "invited") e.status = "live"; yield* runPhase(st, db, e, ph); }
    if (st.fr) AC.week(st, db, w);
    const fatOn = R(st).world.fatigue;
    for (const id of st.teams) {
      // Desgaste: sobe com a carga da semana (até 2) menos 0,3 de recuperação; semana parada recupera 1.
      const f0 = st.fatigue[id] || 0, ld = (st.wload || {})[id] || 0;
      st.fatigue[id] = !fatOn ? 0 : Math.round((ld > 0 ? Math.min(6, Math.max(0, f0 + Math.min(2, ld) - 0.3)) : Math.max(0, f0 - 1)) * 100) / 100;
      (st.eloHist[id] = st.eloHist[id] || []).push(st.elo[id]);
    }
    VR.week(st, db);                             // ranking oficial (VRS) da semana
    MK.weekly(st, db, CTX);
    CH.mapWeek(st, db, st.pool || E.defaultPool(), id => E.rngFrom(hash(st.seedBase, st.year, st.sem, w, "maps", id)));
    MK.developWeek(st, db, CTX);
    MK.moraleWeek(st, db, CTX);
    if (w === SEM) { SC.update(st, db, CTX); MK.windowOpen(st, db, CTX); ST.hallOfFame(st, db, news); MK.GM.incoming(st, db, CTX); }   // janela abre: aposentadorias, nova geração e propostas da IA pelos jogadores das equipes geridas
    if (R(st).world.meta && st.meta) ME.week(st, db, { rank: rankList(st, db), champ: R(st).world.churn ? st.teams.filter(id => MK.satOf(st, id) >= 0.5).sort((x, y) => MK.satOf(st, y) - MK.satOf(st, x))[0] : undefined, major: st.events.some(e => e.tier === "major" && e.phases.some(p => p.week === w)),
      say: (t, big) => { if (big && st.scene) SC.mark(st, CTX, t, "valve"); else news(st, w, t, "info"); } });
    PR.afterWeek(st, db, w);                     // matérias: fim de bloco, RMRs e Major
    ST.afterWeek(st, db, w, news, MK);           // plantão: sequências, destaques, mercado e bastidores
    HL.week(st, db, w);                          // ranking CSTV (só exibição)
    announceVisas(st, db, w);                    // vistos dos eventos da semana que vem
    const no1 = rankList(st, db)[0];
    if (no1 && no1 !== st.lastNo1) { if (st.lastNo1) news(st, w, `${db.teams[no1].name} assume o 1º lugar do VRS (${rv(st, no1)} pontos).`, "rank"); st.lastNo1 = no1; }
    st.week++;
    return { week: w };
  }
  function advanceWeek(st, db) { const g = weekGen(st, db); let r; do { r = g.next(); } while (!r.done); return r.value; }
  function topPlayers(st, minMaps) {
    return Object.entries(st.pstats).filter(([, p]) => p.maps >= minMaps).map(([pid, p]) => ({ pid, ...p, d: E.derive(p.s) })).sort((a, b) => b.d.rating - a.d.rating);
  }
  // Rotação de mapas: sai o menos jogado do semestre, entra um da reserva (sorteado com a semente).
  const playCount = st => { const n = {}; for (const e of st.events || []) for (const c of TP(e).acad ? [] : e.series) for (const m of c.maps || []) n[m.m] = (n[m.m] || 0) + 1; return n; };
  const leastPlayed = (st, pool, count, py, ps) => pool.slice().sort((a, b) => (count[a] || 0) - (count[b] || 0) || hash(st.seedBase, py, ps, "rot", a) - hash(st.seedBase, py, ps, "rot", b))[0];
  // Para a tela: jogos por mapa da pool no semestre atual e quem sairia se a virada fosse agora.
  function mapPlays(st) {
    const pool = st.pool || E.defaultPool(), count = playCount(st);
    const rows = pool.map(id => ({ id, n: count[id] || 0 })).sort((a, b) => b.n - a.n);
    const reserve = (D.maps || []).some(m => !pool.includes(m.id));
    return { rows, out: reserve ? leastPlayed(st, pool, count, st.year, st.sem) : null, cands: reserve ? mapCandidates(st, st.year, st.sem) : [] };
  }
  // Candidatos a entrar na rotação na virada do semestre (py, ps): dois mapas da reserva, sorteados pela semente.
  // Fixos desde o começo do semestre, para a tela mostrar quem disputa a vaga.
  // Cenário do zero: só no CS2, e só com os mapas da época (CSScene.voteCands). Cenário atual: sem os mapas que só existem
  // no cenário do zero (data/maps.json, "zero").
  function mapCandidates(st, py, ps) {
    if (st.scene) return SC.voteCands(st, py, ps);
    const pool = st.pool || E.defaultPool(), reserve = (D.maps || []).filter(m => !m.zero).map(m => m.id).filter(id => !pool.includes(id));
    return reserve.slice().sort((a, b) => hash(st.seedBase, py, ps, "rot-cand", a) - hash(st.seedBase, py, ps, "rot-cand", b)).slice(0, 2);
  }
  // Votação: cada equipe do circuito vota no candidato em que vai jogar melhor (o mesmo gosto que define o nível dela no
  // mapa depois que ele entra). A campeã do Major do semestre vota com peso 2. Empate: semente.
  const managed = (st, id) => !!(st.gm && st.gm.teams && st.gm.teams[id]);
  // Voto automático: o candidato em que a equipe vai jogar melhor.
  function pickFor(st, t, cands, pool) {
    return cands.slice().sort((a, b) => CH.mapTarget(t, b, pool).rel - CH.mapTarget(t, a, pool).rel || hash(st.seedBase, t.id, a) - hash(st.seedBase, t.id, b))[0];
  }
  // Voto do gestor para a rotação do fim deste semestre (null = automático).
  function myVote(st, tid) {
    const v = st.gm && st.gm.mapVote && st.gm.mapVote[tid];
    return v && v.y === st.year && v.s === st.sem && mapCandidates(st, st.year, st.sem).includes(v.map) ? v.map : null;
  }
  function autoVote(st, db, tid) {
    const t = db.teams[tid], cands = mapCandidates(st, st.year, st.sem);
    if (!t || cands.length < 2) return null;
    const pool = st.pool || E.defaultPool(), out = mapPlays(st).out;
    return pickFor(st, t, cands, pool.filter(id => id !== out));
  }
  function setMapVote(st, db, tid, map) {
    const t = db.teams[tid];
    if (!t || !managed(st, tid)) return { ok: false, msg: "Só dá para votar por uma equipe gerida." };
    const cands = mapCandidates(st, st.year, st.sem), nm = id => ((D.maps || []).find(m => m.id === id) || { name: id }).name;
    if (map && !cands.includes(map)) return { ok: false, msg: "Esse mapa não está na votação deste semestre." };
    st.gm.mapVote = st.gm.mapVote || {};
    if (!map) { delete st.gm.mapVote[tid]; return { ok: true, msg: `${t.name} volta a votar no automático.` }; }
    st.gm.mapVote[tid] = { y: st.year, s: st.sem, map };
    return { ok: true, msg: `${t.name} vai votar na ${nm(map)} na rotação do fim do semestre.` };
  }
  // Votação: cada equipe do circuito vota no candidato em que vai jogar melhor (o mesmo gosto que define o nível dela no
  // mapa depois que ele entra); a equipe gerida pode ter o voto escolhido pelo gestor. A campeã do Major do semestre vota
  // com peso 2. Empate: semente.
  function mapVote(st, db, cands, pool, py, ps, major) {
    const votes = Object.fromEntries(cands.map(m => [m, 0])), by = {}, gm = {};
    // A equipe gerida vota mesmo com o elenco incompleto na virada (ela completa o elenco na janela).
    const al = alive(st, db), voters = [...al, ...st.teams.filter(id => managed(st, id) && !al.includes(id) && db.teams[id] && !db.teams[id].disbanded)];
    for (const id of voters) {
      const t = db.teams[id], g = managed(st, id) && st.gm.mapVote && st.gm.mapVote[id];
      const mine = g && g.y === py && g.s === ps && cands.includes(g.map) ? g.map : null;
      const pick = mine || pickFor(st, t, cands, pool);
      if (mine) gm[id] = mine;
      votes[pick] += id === major ? 2 : 1; by[id] = pick;
    }
    if (st.gm && st.gm.mapVote) for (const id of Object.keys(st.gm.mapVote)) if (st.gm.mapVote[id].y === py && st.gm.mapVote[id].s === ps) delete st.gm.mapVote[id];
    const win = cands.slice().sort((a, b) => votes[b] - votes[a] || hash(st.seedBase, py, ps, "rot-tie", a) - hash(st.seedBase, py, ps, "rot-tie", b))[0];
    return { y: py, s: ps, cands, votes, by, gm, major: major || null, win };
  }
  // Notícias do fim do semestre que não têm outro lugar: técnico campeão do Major e equipe que dá sinais de acomodação.
  function semesterNews(st, db, major) {
    const t = major && major.winner && db.teams[major.winner], c = t && CO.of(db, t);
    if (c) { const n = CO.titlesOf(st, c).filter(x => x.tier === "major").length; news(st, SEM, n > 1 ? `${c.nick} conquista o ${n}º Major como técnico, com a ${t.name}.` : `${c.nick} conquista o primeiro Major da carreira como técnico, com a ${t.name}.`, "info"); }
    // Acomodação (CSMarket.satOf): quem ganhou demais passa a render menos. Avisa uma vez quando passa de 0,5.
    if (!R(st).world.churn || st.history.length < 2) return;   // no primeiro semestre ainda não há "tantos títulos"
    const S = st.year * 2 + st.sem;
    for (const id of st.teams) {
      const T = db.teams[id], z = MK.satOf(st, id); if (!T || z < 0.5) continue;
      if (T.satNews != null && S - T.satNews <= 2) continue;
      T.satNews = S;
      news(st, SEM, `Acomodação na ${T.name}: depois de tantos títulos, o elenco dá sinais de cansaço e a fome de vencer diminui${CO.of(db, T) ? `. O técnico ${CO.of(db, T).nick} tenta segurar o grupo` : ""}.`, "decline");
    }
  }
  function applyZeroPool(st, db, zp, py, ps) {
    st.pool = zp.pool.slice();
    for (const m of zp.in) CH.newMap(st, db, m, st.pool, (py * 2 + ps - 1) * SEM + SEM + 1);   // entra na 1ª semana do semestre seguinte
    const nm = id => ((D.maps || []).find(m => m.id === id) || { name: id }).name, L = l => l.map(nm).join(" e ");
    SC.mark(st, CTX, `Mapas (${zp.why}): ${zp.out.length ? `${L(zp.out)} ${zp.out.length > 1 ? "saem" : "sai"} da pool e ` : ""}${L(zp.in)} ${zp.in.length > 1 ? "entram" : "entra"}. Pool do semestre: ${st.pool.map(nm).join(", ")}.`, "valve");
  }
  function rotateMaps(st, db, count, py, ps, major) {
    const pool = (st.pool || E.defaultPool()).slice();
    const all = (D.maps || []).filter(m => st.scene || !m.zero).map(m => m.id), reserve = all.filter(id => !pool.includes(id));
    if (!reserve.length) return;
    const out = leastPlayed(st, pool, count, py, ps);
    const cands = mapCandidates(st, py, ps), rest = pool.filter(id => id !== out);
    if (!cands.length) return;
    const vote = cands.length > 1 ? mapVote(st, db, cands, rest, py, ps, major) : null;
    const inn = vote ? vote.win : cands[0];
    if (vote) { vote.out = out; st.mapVotes.push(vote); }
    st.pool = pool.map(id => id === out ? inn : id);
    CH.newMap(st, db, inn, st.pool, (py * 2 + ps - 1) * SEM + SEM + 1);   // entra na 1ª semana do semestre seguinte
    const nm = id => ((D.maps || []).find(m => m.id === id) || { name: id }).name;
    const known = Object.values(count).some(n => n > 0);   // save restaurado sem os jogos do semestre: sorteio
    const how = vote ? ` e ${nm(inn)} entra: venceu a votação das equipes contra a ${nm(cands.find(m => m !== inn))} por ${vote.votes[inn]} a ${vote.votes[cands.find(m => m !== inn)]}${major && db.teams[major] ? ` (o voto da ${db.teams[major].name}, campeã do Major, valeu dois; ela escolheu a ${nm(vote.by[major])})` : ""}${Object.keys(vote.gm).length ? `. ${Object.keys(vote.gm).filter(id => db.teams[id]).map(id => `${db.teams[id].name} votou na ${nm(vote.gm[id])}`).join("; ")}` : ""}` : ` e ${nm(inn)} entra`;
    news(st, 1, `Rotação de mapas: ${nm(out)} sai da pool${known ? ` (o menos jogado do semestre, ${count[out] || 0} mapas)` : ""}${how}. Pool do semestre: ${st.pool.map(nm).join(", ")}.`, "info");
  }
  function endSemester(st, db) {
    const semSnap = PR.semesterSnapshot(st, db);         // antes de os eventos e as estatísticas do semestre saírem
    st.alog = [];                                        // registro de evolução vale só para as séries do semestre
    const major = st.events.find(RU.isMajor);
    const summary = {
      y: st.year, s: st.sem,
      champions: st.events.filter(e => e.status === "done" && e.winner).map(e => ({ name: e.name, tier: e.tier, winner: e.winner, mvp: e.mvp && e.mvp.nick })),
      major: major && major.winner, ranking: rankList(st, db).slice(0, 20).map(id => ({ id, elo: st.elo[id], vrs: rv(st, id) })),
      top: topPlayers(st, 20).slice(0, 20).map(p => ({ nick: p.nick, team: p.team, rating: +p.d.rating.toFixed(2), maps: p.maps })),
      // Enciclopédia: elenco titular das 40 melhores equipes no fim do semestre (id: [posição, jogadores]).
      ro: Object.fromEntries(rankList(st, db).slice(0, 40).map((id, i) => [id, [i + 1, ...db.teams[id].players.slice(0, 5)]]))
    };
    st.history.push(summary);
    semesterNews(st, db, major);
    // Fim do ano: Copa das Nações, antes do mercado (elencos ainda como no fim do semestre).
    if (st.sem === 2) {
      const cup = NC.run(st, db, news);
      if (cup) {
        const n = NC.cname, f = cup.ko.f, sc = `${Math.max(...f.w)}–${Math.min(...f.w)}`;
        const champ = cup.teams.find(x => x.cc === cup.champ);
        PR.push(st, { id: `${st.year}-2-nacoes`, y: st.year, s: 2, w: SEM, kind: "nacoes", tag: "Copa das Nações",
          title: `${n(cup.champ)} conquista a Copa das Nações ${st.year}`,
          lead: `${n(cup.champ)} venceu ${n(cup.vice)} por ${sc} na final${cup.mvp ? `, com ${"[[p:" + cup.mvp.pid + "]]"} como MVP (rating ${cup.mvp.rating.toFixed(2).replace(".", ",")})` : ""}.`,
          body: [`A seleção campeã: ${champ.ids.map(id => "[[p:" + id + "]]").join(", ")}.`,
            `Semifinalistas: ${cup.ko.sf.map(c => n(c.a) + " e " + n(c.b)).join("; ")}.`,
            `Líderes de grupo: ${cup.groups.map(g => `${g.name}, ${n(g.rows[0].cc)}`).join("; ")}.`], crest: null, teams: [] });
      }
    }
    // Lendas do próximo Major: as 8 dos playoffs deste.
    if (major && major.order && major.src && major.src.type === "lendas") { st.legends = major.order.slice(0, 8); summary.legends = st.legends; }
    // Vagas diretas do próximo Major (regras da Valve): Stage 3 = equipes da região nos playoffs; Stage 2 = equipes da região
    // que passaram do Stage 2.
    if (major && major.keepOrder && major.order && major.stages && major.stages[1] && major.src && major.src.type === "valve") {
      const s3 = { "Europa": 0, "Américas": 0, "Ásia": 0 }, s2 = { "Europa": 0, "Américas": 0, "Ásia": 0 };
      major.order.slice(0, 8).forEach(id => s3[regionOf(db.teams[id])]++);
      const st2 = major.stages[1]; st2.order.filter(id => st2.rec[id][0] >= 3).forEach(id => s2[regionOf(db.teams[id])]++);
      st.majorSlots = { s3, s2 };
      summary.slots = st.majorSlots;
      news(st, SEM, `Vagas diretas no próximo Major: Stage 3 com Europa ${s3["Europa"]}, Américas ${s3["Américas"]} e Ásia ${s3["Ásia"]}; Stage 2 com Europa ${s2["Europa"]}, Américas ${s2["Américas"]} e Ásia ${s2["Ásia"]}. Stage 1: 6, 6 e 4 pelos RMRs.`, "major");
    }
    // Mercado do fim de semestre: aposentadorias, contratos, fechamentos, equipes novas e a janela de transferências.
    for (const id of st.teams) if (db.teams[id]) db.teams[id].core = [...db.teams[id].players];
    const playedCount = playCount(st);
    summary.pool = (st.pool || E.defaultPool()).slice();
    const lineup0 = Object.fromEntries(st.teams.filter(id => db.teams[id]).map(id => [id, [...db.teams[id].players]]));
    MK.GM.expire(st);
    MK.develop(st, db, CTX);
    const sh = ME.applyShock(st, db, 95);
    if (sh && (sh.up.length || sh.down.length)) { const L = l => l.map(p => p.nick).join(", "); news(st, SEM, `Adaptação: com ${sh.why}, ${[sh.up.length ? `${L(sh.up)} ${sh.up.length > 1 ? "crescem" : "cresce"}` : "", sh.down.length ? `${L(sh.down)} ${sh.down.length > 1 ? "sentem" : "sente"} a mudança` : ""].filter(Boolean).join(" e ")}.`, "info"); }
    if (st.fr) LG.promoTurn(st, db, CTX);   // playoff de acesso: a vaga troca de dono antes das renovações da virada
    MK.semesterEnd(st, db, CTX);
    // Pirâmide: a equipe do editor entra dentro do pyramidTurn (ctx.joinNew), depois de vendas, expansão e saídas e antes
    // do sorteio da fila, para pegar a vaga que abrir na mesma virada.
    const joined = [];
    if (st.fr) LG.semesterEnd(st, db, { ...CTX, joinNew: (s, d) => joined.push(...joinNewTeams(s, d, 27)) });   // franquia: vendas de vaga e expansão, antes do calendário novo
    if (!st.scene && !st.fr) MK.addFranchise(st, db, CTX);   // temporadas antigas recebem as organizações novas na virada (no cenário do zero, elas vêm do catálogo; na franquia, das tabelas)
    const newYear = st.sem === 2;
    // Regressão à média entre semestres: o ranking não carrega todo o passado.
    const k = newYear ? 0.2 : 0.1;
    for (const id of st.teams) { st.elo[id] = Math.round(st.elo[id] - (st.elo[id] - 1500) * k); st.eloHist[id] = [st.elo[id]]; st.fatigue[id] = 0; }
    for (const id of joined) { st.elo[id] = 1400; st.eloHist[id] = [1400]; }   // equipe do editor que entrou no pyramidTurn: 1400, como no clássico
    if (newYear) { summary.top20 = AW.closeYear(st, db, news).map(x => ({ pid: x.pid, nick: x.nick, team: x.team, rank: x.rank, total: x.total })); for (const a of PR.yearArticles(st, db, st.year)) PR.push(st, a); }
    const py = st.year, ps = st.sem;
    ST.hallOfFame(st, db, news);   // save antigo: aposentadorias feitas na virada
    if (newYear) { ST.archiveYear(st, db, summary.top20); st.year++; st.sem = 1; st.pstats = {}; }
    else st.sem = 2;
    st.week = 0;   // semana 0: pré-temporada (janela curta, sem jogos)
    CH.mapSemester(st, db);
    const newPool = applyNextRules(st, db, py, ps);
    // Cenário do zero: a Valve decide a pool (CSScene.rotatePool); no CS2, a troca depois do Major é a votação.
    const zp = st.scene && !newPool ? SC.rotatePool(st, playedCount, py, ps, !!(major && major.winner)) : null;
    if (zp && zp.vote) rotateMaps(st, db, playedCount, py, ps, major && major.winner);
    else if (zp) applyZeroPool(st, db, zp, py, ps);
    else if (!st.scene && R(st).maps.rotate && !newPool) rotateMaps(st, db, playedCount, py, ps, major && major.winner);
    // Novas equipes criadas pelo usuário entram no circuito no semestre seguinte.
    joinNewTeams(st, db);
    VR.compute(st, db); VR.newSemester(st);   // ranking já com os elencos da janela
    setupSemester(st, db);
    // Modo gestor: equipe gerida que entra na semana 0 com menos de 5 é avisada. Ninguém completa o elenco dela na virada
    // nem na semana 0; o jogador de emergência só entra quando a semana 1 começar.
    if (st.gm && st.gm.teams) for (const id of Object.keys(st.gm.teams)) { const t = db.teams[id], n = t ? t.players.length : 5; if (n < 5) news(st, 0, MK.GM.shortMsg(t, n), "info"); }
    PR.push(st, PR.windowArticle(st, db, py, ps));   // começo do semestre: resumo da janela
    PR.push(st, PR.semesterArticle(st, db, semSnap, rankList(st, db)));   // balanço do semestre e panorama do próximo
    ST.afterTurnover(st, db, lineup0, news);
    if (st.fr) MK.GM.saleOffers(st, db, CTX);   // semana 0: propostas por quem as equipes geridas seguem vendendo
    return { semesterEnded: summary };
  }

  // Equipe nova do usuário (ativa, 5 jogadores, fora do circuito) entra no circuito. Franquia: vai para o VPC da liga dela
  // (pirâmide: se houver vaga; cheio, fim da fila).
  // week: semana das notícias (27 dentro do semesterEnd da pirâmide). Devolve os ids que entraram.
  function joinNewTeams(st, db, week = 0) {
    const out = [];
    for (const t of Object.values(db.teams)) if (!st.teams.includes(t.id) && t.active !== false && !t.disbanded && t.players.length === 5) { st.teams.push(t.id); out.push(t.id); st.elo[t.id] = 1400; st.eloHist[t.id] = [1400]; st.fatigue[t.id] = 0; st.earnings[t.id] = 0; st.titles[t.id] = []; if (st.fr) LG.adopt(st, db, t, { user: true, news: m => news(st, week, m, "mercado") }); }
    return out;
  }

  // Regras novas para o semestre seguinte (formatos, calendário, mapas e mundo). As de partida valem a temporada toda.
  function applyNextRules(st, db, py, ps) {
    if (!st.rulesNext) return false;
    const cur = R(st), nx = RU.normalize({ ...st.rulesNext, match: cur.match });
    delete st.rulesNext;
    if (st.fr) nx.world.bench = 1;
    const before = (st.pool || E.defaultPool()).slice();
    st.rules = nx;
    const all = (D.maps || []).map(m => m.id), want = (nx.maps.pool || []).filter(id => all.includes(id));
    if (want.length >= 5 && want.length <= 9 && JSON.stringify(want) !== JSON.stringify(before)) {
      st.pool = [...new Set(want)];
      for (const m of st.pool) if (!before.includes(m)) CH.newMap(st, db, m, st.pool, (py * 2 + ps - 1) * SEM + SEM + 1);
      news(st, 1, "Regras novas valem a partir deste semestre, com a pool de mapas escolhida (sem rotação nesta virada).", "info");
      return true;
    }
    news(st, 1, "Regras novas valem a partir deste semestre (formatos, calendário, mapas e mundo).", "info");
    return false;
  }
  // Reconstrói uma série completa (com rodadas) a partir da semente, para o box score.
  function rebuildSeries(st, db, c) {
    let A = db.teams[c.a] || AC.team(db, c.a), B = db.teams[c.b] || AC.team(db, c.b);
    if (!A || !B) return null;
    if (c.ro) { A = { ...A, players: c.ro[0] }; B = { ...B, players: c.ro[1] }; } // elenco da época do jogo
    if (c.tm) { A = { ...A, maps: c.tm[0] }; B = { ...B, maps: c.tm[1] }; }    // mapas com o entrosamento da época
    A = { ...A, focus: c.fo ? c.fo[0] : undefined, worn: c.wn ? c.wn[0] : undefined }; B = { ...B, focus: c.fo ? c.fo[1] : undefined, worn: c.wn ? c.wn[1] : undefined };   // mapa em treino na época
    const rng = E.rngFrom(c.seed);
    // Rotação da época: os mapas guardados em c.tm seguem a ordem do pool daquele jogo.
    const pool = c.tm && c.tm[0] ? Object.keys(c.tm[0]) : (st.pool || E.defaultPool());
    const log = E.autoVeto([A, B], c.bo, rng, pool, { decider: c.rl ? c.rl.decider : "veto" });
    const plan = E.seriesMaps(log, [A, B], rng);
    // Jogadores como estavam na semana do jogo (desfaz a evolução das semanas seguintes) e com a moral daquele dia.
    const then = c.wk ? MK.viewAt(st, db.players, [...A.players, ...B.players], c.wk) : db.players;
    const res = E.simulateSeries(A, B, c.mv ? MK.deltaView(then, c.mv) : then, plan, { seed: c.seed, mods: c.mods, rules: c.rl, skill: c.sk, meta: c.mt != null ? ME.at(st, c.mt) : undefined, ...(c.st0 ? { start: c.st0 } : {}) });
    res.veto = log; res.plan = plan; res.rules = `MR${c.rl ? c.rl.half : 12}`;
    res.snap = [A, B].map(t => ({ id: t.id, name: t.name, tag: t.tag, color: t.color }));
    res.matchesStored = res.maps.length === c.maps.length && res.maps.every((m, i) => m.score[0] === c.maps[i].s[0] && m.score[1] === c.maps[i].s[1]);
    return res;
  }

  const CTX = { rankList, rv, news, regionOf, provisional: (st, id, n) => { st.prov[id] = Math.min(16, Math.max(st.prov[id] || 0, n)); } };
  return { R, isLan, setupSemester, blocksOf, majorInvited, poolFor, gridFmt, scaleQ, rmrSlots, CTX, visaRisk, absencesFor, mapCandidates, mapVote, setMapVote, myVote, autoVote, stakes, majorDirect, MAJOR_ROT, GRID, BQ, ensureWorld, MK, QUAL, RMR, REGIONS, TIERS, newSeason, advanceWeek, weekGen, endSemester, rankBoard, rankList, weekDates, swissStandings, topPlayers, rebuildSeries, regionOf, mapPlays, ligaTable, ligaBo };
})();
if (typeof module !== "undefined") module.exports = CSSeason;
