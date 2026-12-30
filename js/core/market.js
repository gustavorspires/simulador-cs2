// Mercado de transferências do modo temporada (só IA). Lógica pura, sem DOM.
// Trabalha sobre o mundo da temporada (st.db), nunca sobre a base global, para que a semana possa ser reproduzida a partir de um ponto salvo.
const CSMarket = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const Y = (typeof CSYouth !== "undefined") ? CSYouth : require("./youth.js");
  const CH = (typeof CSChem !== "undefined") ? CSChem : require("./chem.js");
  const RU = (typeof CSRules !== "undefined") ? CSRules : require("./rules.js");
  const OR = (typeof CSOrgs !== "undefined") ? CSOrgs : require("./orgs.js");
  const CO = () => (typeof CSCoach !== "undefined") ? CSCoach : require("./coach.js");   // técnicos (carregado depois)
  const SEM = RU.SEM_WEEKS;   // semanas do semestre; a janela é a semana SEM + 1
  // Regra de mundo da temporada (normalizada; cache por objeto de regras).
  const WRC = new WeakMap(), WR = (st, k) => { if (!st.rules) return RU.normalize(null).world[k]; let x = WRC.get(st.rules); if (!x) { x = RU.normalize(st.rules); WRC.set(st.rules, x); } return x.world[k]; };
  let COUNTRIES = {};
  const setCountries = c => { COUNTRIES = c || {}; };
  // Subregiões que contam como Américas ou Ásia no ranking; o resto (CEI, Europa, Turquia e Oriente Médio, África) é Europa, como no VRS.
  const BIG = { "Brasil": "Américas", "América do Sul hispânica": "Américas", "América do Norte": "Américas", "Mongólia": "Ásia", "Leste Asiático": "Ásia", "Sudeste Asiático": "Ásia", "Oceania": "Ásia", "Sul da Ásia": "Ásia" };
  const subOf = cc => (COUNTRIES[cc] || [])[1] || "?";
  const bigOf = cc => BIG[subOf(cc)] || "Europa";
  const regionOfSub = s => BIG[s] || "Europa";
  // Sub-regiões dos países do banco, em ordem alfabética; com região, só as dela.
  const subsOf = reg => [...new Set(Object.values(COUNTRIES).map(c => c[1]))].filter(s => !reg || regionOfSub(s) === reg).sort((a, b) => a.localeCompare(b));
  // Proximidade cultural (idioma): CEI fala russo; escandinavos se entendem; ex-Iugoslávia idem. Bálticos ficam cada um no seu.
  const LANG = { RU: "ru", UA: "ru", BY: "ru", KZ: "ru", UZ: "ru", KG: "ru", AM: "ru", AZ: "ru", BR: "pt", PT: "pt",
    AR: "es", CL: "es", UY: "es", PE: "es", BO: "es", PY: "es", MX: "es", CO: "es", GT: "es", ES: "es",
    US: "en", CA: "en", GB: "en", AU: "en", NZ: "en", IE: "en", ZA: "en", DK: "scan", SE: "scan", NO: "scan",
    FR: "fr", BE: "fr", DE: "de", AT: "de", CH: "de", CZ: "cs", SK: "cs", RS: "yu", BA: "yu", HR: "yu", ME: "yu", SI: "yu", MK: "yu" };
  const langOf = cc => LANG[cc] || cc;
  function culture(db, ids) {
    const c = {}, cc = {};
    ids.forEach(id => { const p = db.players[id]; if (!p) return; const l = langOf(p.country); c[l] = (c[l] || 0) + 1; cc[p.country] = (cc[p.country] || 0) + 1; });
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0] || [null, 0];
    const topC = Object.entries(cc).sort((a, b) => b[1] - a[1])[0] || [null, 0];
    return { lang: top[0], n: top[1], country: topC[0] };
  }
  // Bônus (ou custo) de encaixe cultural de um jogador num grupo de titulares.
  function fitBonus(cul, p, strong) {
    const l = langOf(p.country);
    if (cul.n >= 3) return l === cul.lang ? 0.03 + (p.country === cul.country ? 0.01 : 0) : -(cul.n >= 4 ? 0.4 : 0.25) - (strong ? 0.1 : 0);
    if (cul.n === 2) return l === cul.lang ? 0.01 : -0.03;
    return 0;
  }

  // ---------- Parâmetros ----------
  const BENCH_MAX = 3;
  const FR_BENCH = 1, SALE_OFF = 0.1;   // franquia: banco de 1 vaga; desconto de quem está posto à venda
  // Regras da temporada (st.rules.world): reservas por equipe e ritmo de evolução (1, 0,5 ou 0).
  const benchMax = st => st && st.fr ? FR_BENCH : st && st.rules && st.rules.world && st.rules.world.bench != null ? st.rules.world.bench : BENCH_MAX;
  // Academias (franquia): módulo carregado depois deste; só pedido com st.fr.
  const ACm = () => typeof CSAcademy !== "undefined" ? CSAcademy : require("./academy.js");
  const acOn = st => !!(st && st.fr && st.fr.acad) && ACm().on(st);
  // Janela em que se sobe e se compra jovem de academia: semanas 26 (virada), 27 e 0.
  const acWin = st => st.week === 0 || st.week > SEM || (!!st._win && st.week === SEM);
  const isYouth = (st, p) => !!p.acad && !p.ret && ageOf(st, p) >= 16 && acOn(st);
  // Agente livre: sem equipe, sem academia e, na lista de jovens sem academia, com 16 ou mais.
  const isFree = (st, p) => !p.team && !p.ret && !p.acad && !(p.yl && ageOf(st, p) < 16);
  const growth = st => st && st.rules && st.rules.world && st.rules.world.growth != null ? st.rules.world.growth : 1;
  const ORG_PRIZE_SHARE = 0.25;           // parte da premiação que fica com a organização
  const STICKERS = [1600000, 1100000, 800000, 800000, 550000, 550000, 550000, 550000]; // Major: 1º ao 8º; depois por fase
  const STICK_STAGE = { 3: 300000, 2: 160000, 1: 80000 };
  const RESET_ELO = 1350;
  // Orgs que entram no lugar de quem fecha ou vende a vaga, na ordem em que são usadas. A sigla acha o escudo em assets/logos/SIGLA.webp.
  const NEW_ORGS = {
    "Europa": ["ENCE:ENCE", "SK Gaming:SK", "OG:OG", "HAVU:HAVU", "Apeks:APEKS", "Monte:MONTE", "Sprout:SPRT", "Endpoint:END", "ECSTATIC:ECS", "Rebels:RBLS", "Passion UA:PUA", "Johnny Speeds:JS", "Fire Flux:FF", "Partizan:PRTZ", "Bad News Eagles:BNE", "Into the Breach:ITB", "Permitta:PERM", "ATK:ATK", "Movistar KOI:KOI", "Copenhagen Wolves:CPHW", "Dynamo Eclot:ECLOT"],
    "Américas": ["Fluxo:FLX", "RED Canids:RED", "KRÜ Esports:KRU", "Leviatán:LEV", "Complexity:COL", "ODDIK:ODDIK", "Sharks:SHK", "Case Esports:CASE", "Isurus:ISU", "Dusty Roots:DR", "2GAME:2GAME", "Flamengo Esports:FLA", "Cloud9:C9", "Party Astronauts:PA", "Elevate:ELV", "MIBR Academy:MIBRA", "Players:PLRS"],
    "Ásia": ["Gods Reign:GR", "T1:T1", "Grayhound:GRAY", "ATOX:ATOX", "MindFreak:MF", "Bleed Esports:BLEED", "Rooster:ROOST", "Talon:TLN", "Vici Gaming:VG", "Wings Up:WU", "Eruption:ERU", "IHC:IHC", "Steel Helmet:SH", "ThunderFlash:TF", "Big Time Regal Gamers:BTRG"]
  };
  // Próxima org livre da região: nome e sigla (se a sigla já estiver em uso, troca a última letra).
  function nextOrg(db, reg) {
    const used = new Set(Object.values(db.teams).map(t => t.name.toLowerCase())), tags = new Set(Object.values(db.teams).map(t => t.tag));
    const zero = Object.values(db.teams).some(t => t.src === "catalogo");   // cenário do zero: sem filiais nem academies
    const e = (NEW_ORGS[reg] || []).map(x => x.split(":")).find(([n]) => !used.has(n.toLowerCase()) && !(zero && OR.isAcademy(n)));
    if (!e) return null;
    let tag = e[1];
    for (let i = 0; tags.has(tag) && i < 60; i++) tag = e[1].slice(0, 4) + (i < 26 ? String.fromCharCode(65 + i) : String(i - 26));   // tentativas limitadas
    return { name: e[0], tag };
  }
  // Base: as orgs reservas viram equipes inativas (sem elenco, fora das temporadas) que o editor pode mudar.
  // "order" é a ordem de entrada dentro da região.
  function reserveTeams(db) {
    const names = new Set([...Object.values(db.teams), ...FRANCHISE_NEW].map(t => t.name.toLowerCase())), mk = Object.keys((Object.values(db.teams)[0] || {}).maps || {}), out = [];
    for (const [reg, list] of Object.entries(NEW_ORGS)) list.forEach((x, i) => {
      const [name, tag] = x.split(":"); if (names.has(name.toLowerCase())) return;
      let id = tag.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "org"; while (db.teams[id] || out.some(o => o.id === id)) id += "-r";
      out.push({ id, name, tag, region: reg, color: hslHex(hash(name) % 360, 60, 52), maps: Object.fromEntries(mk.map(m => [m, 70 + hash(name, m) % 12])), players: [], active: false, order: i });
    });
    return out;
  }
  // Próxima equipe inativa da região no mundo da temporada (a de menor ordem).
  // No cenário do zero cada uma tem a data em que surge (debut). Entra quem já surgiu: antes as marcas conhecidas, depois a
  // mais recente (quem perdeu a vez só volta a ter chance quando falta gente nova). Sem ninguém, a próxima é adiantada, as
  // de fundação confirmada por último.
  // org: só organizações de verdade (para comprar a vaga ou contratar um elenco; clã e mix do catálogo não compram ninguém).
  // cc (cenário do zero, para comprar uma vaga ou contratar um elenco): só a organização do mesmo país do elenco, e que
  // já estaria surgindo (estreia até 2 anos à frente). Organização sem país (internacional) não entra nessa conta.
  function nextInactive(st, db, reg, org, cc) {
    const S = st.year * 2 + st.sem, soon = t => t.debut > S;   // S: o semestre que vai começar
    return Object.values(db.teams).filter(t => t.active === false && !st.teams.includes(t.id) && !t.disbanded && t.region === reg && !(org && t.orgless) && !(st.fr && LGm().waiting(st, t.id))   // pirâmide: a fila só sai pelo sorteio
      && (!cc || (t.country === cc && (t.debut == null || t.debut <= S + 4))))
      .sort((a, b) => {
        const byOrder = (a.order ?? 999) - (b.order ?? 999);
        if (a.debut == null || b.debut == null) return byOrder;
        if (soon(a) !== soon(b)) return soon(a) - soon(b);
        return soon(a) ? (a.fixed || 0) - (b.fixed || 0) || byOrder : (b.big || 0) - (a.big || 0) || (a.big ? byOrder : b.debut - a.debut || byOrder);
      })[0] || null;
  }

  // ---------- Utilidades ----------
  const hash = (...xs) => E.hashStr(xs.join("|"));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const si = st => st.year * 2 + st.sem - 1;            // índice do semestre
  const semLabel = i => `${Math.floor(i / 2)}.${i % 2 + 1}`;
  const ageOf = (st, p) => p.born ? st.year - p.born : 25;
  const money = n => "$" + Math.round(n).toLocaleString("pt-BR");
  const round = (n, s = 1000) => Math.round(n / s) * s;

  function rankPct(st, db, ctx) {
    // Posição de cada equipe no ranking global, de 1 (primeira) a 0 (última).
    const list = ctx.rankList(st, db); const n = Math.max(1, list.length - 1); const out = {};
    list.forEach((id, i) => out[id] = 1 - i / n);
    return out;
  }
  // Como rankPct, mas com as equipes de elenco incompleto (a semana 0 da franquia: rankList só tem quem está com 5).
  function boardPct(st, db, ctx) {
    const list = st.teams.filter(id => db.teams[id] && !db.teams[id].disbanded && db.teams[id].active !== false).sort((a, b) => ctx.rv(st, b) - ctx.rv(st, a));
    const n = Math.max(1, list.length - 1), out = {};
    list.forEach((id, i) => out[id] = 1 - i / n);
    return out;
  }
  function seasonRating(st, pid) {
    const s = st.pstats && st.pstats[pid]; if (!s || !s.maps) return null;
    // Rating ajustado pelo nível dos adversários: contra oposição fraca o número infla (200 de ELO ≈ 0,05 de rating).
    const opp = s.oe ? s.oe / s.maps : 1550;
    return { r: E.derive(s.s).rating + clamp((opp - 1550) * 0.00025, -0.12, 0.08), raw: E.derive(s.s).rating, opp, maps: s.maps };
  }
  // Rating esperado do jogador: mistura do OVR com o rating real no ano (pesa mais conforme os mapas).
  function score(st, p, heavy) {
    const exp = 1 + (E.ovr(p) - 78) * 0.012;
    const sr = seasonRating(st, p.id);
    if (!sr) return exp;
    const w = sr.maps / (sr.maps + (heavy ? 8 : 25));
    return exp * (1 - w) + sr.r * w;
  }
  function potW(age) { return age <= 20 ? 0.5 : age <= 23 ? 0.35 : age <= 26 ? 0.15 : 0.05; }
  function value(st, db, p, pct) {
    if (p.ret) return 0;
    const age = ageOf(st, p), w = potW(age);
    const skill = E.ovr(p) * (1 - w) + (p.pa || E.ovr(p)) * w;
    let v = 5000 * Math.exp((skill - 60) * 0.18);
    v *= age >= 33 ? 0.45 : age >= 30 ? 0.7 : age <= 21 ? 1.1 : 1;
    const t = p.team && db.teams[p.team];
    const m = !t ? 0.65 : p.bench ? 0.6 : 0.7 + 0.5 * (pct[p.team] ?? 0.3);
    v *= m;
    if (st.meta && WR(st, "meta")) v *= 1 + 0.12 * (st.meta.x[p.role === "AWPer" ? "awp" : p.role] || 0);   // função forte no meta vale mais
    const sr = seasonRating(st, p.id);
    if (sr && sr.maps >= 10) v *= clamp(1 + (sr.r - 1) * 0.8, 0.7, 1.3);
    return round(Math.max(5000, v));
  }
  function salaryFor(st, db, p, team, pct) {
    if (st.fr && team.lg && st.fr.lg[team.lg]) return frOffer(st, db, p, team);
    const base = 9000 * Math.exp((E.ovr(p) - 65) * 0.105);
    const tier = 0.6 + 0.9 * (pct[team.id] ?? 0.3);
    const fin = clamp((team.budget || 0) / Math.max(1, targetBudget(pct[team.id] ?? 0.3, st, team)), 0.85, 1.2);
    return round(base * tier * fin, 500);
  }
  // Franquia (task 23): salário justo só pelo nível (sem o porte pelo ranking) e a oferta do time pelo espaço no teto.
  // Oferta: o justo vezes a ambição (ambOf) e o caixa livre (em tetos), limitada pelo máximo por contrato (30% do teto
  // na liga, 20% do teto do pool no VPC) e pelo espaço que sobra no teto guardando RESERVE do teto para cada vaga
  // ainda aberta. Acima do máximo só a vaga de designado (franquia com vaga, sem designado, caixa para meio semestre do
  // salário e espaço para os 30% que ele conta no teto). Sem espaço nem para CAP_MIN, a oferta é CAP_MIN (e não cabe).
  const FAIR_K = 1.1, RESERVE = 0.05, DP_TOL = 8;
  const fairSal = (st, p) => round(FAIR_K * 9000 * Math.exp((E.ovr(p) - 65) * 0.105), 500);
  function frOffer(st, db, p, t) {
    const LG = LGm(), cap = LG.capOf(st, t.lg, t), max = LG.maxSal(st, t), fair = fairSal(st, p);
    const drop = p.team === t.id ? [p.id] : [], fc = freeCash(st, db, t);
    const want = fair * (0.85 + 0.3 * ambOf(t)) * clamp(0.85 + 0.35 * fc / Math.max(1, cap), 0.85, 1.2);
    const need = Math.max(1, 5 - t.players.filter(id => id !== p.id).length);
    const room = cap - capLoadR(st, db, t, drop) - (need - 1) * RESERVE * cap;
    const off = want > max && t.slot && !LG.dpOf(db, t, drop) && !loanRes(st, db, t, drop).dp && room >= max && fc >= want * 0.5 ? round(want, 500) : Math.floor(Math.min(want, max, room) / 500) * 500;
    return Math.max(CAP_MIN, off);
  }
  const targetBudget = (pc, st, t) => (300000 + 4000000 * pc * pc) * (zMoney(st, t) ?? 1);   // caixa de referência pelo porte
  // Patrocínio que a posição da equipe atrai e estrutura da org (staff, gaming house, bootcamp), por semestre.
  // Cenário do zero (com st e t): os dois acompanham o dinheiro da região da equipe (zMoney) e o patrocínio cresce em
  // linha com a posição, não com o quadrado. Antes o líder recebia 1,45 milhão por semestre desde 2001, quando um
  // tier 1 pagava uns 100 mil, e juntava 5 a 10 vezes o caixa das equipes do meio. Com a estrutura ainda crescendo com o
  // quadrado, ficar no topo custa caro e quem está no meio guarda tanto quanto o líder.
  const zMoney = (st, t) => {
    const R = st && t && st.scene && st.scene.mode === "zero" && st.scene.regions, g = R && R[t.region];
    return g ? clamp(0.4 + 0.08 * g.din, 0.5, 1.2) : null;
  };
  const sponsorOf = (pc, st, t) => { const k = zMoney(st, t); return k == null ? 150000 + 1300000 * pc * pc : k * (200000 + 900000 * pc); };
  const opsOf = (pc, st, t) => { const k = zMoney(st, t); return k == null ? 60000 + 600000 * pc * pc : k * (50000 + 450000 * pc * pc); };
  const clause = (st, p) => p.ct ? Math.max(1, p.ct.end - si(st) + 1) * p.ct.sal * 10 : 0;
  const semLeft = (st, p) => p.ct ? Math.max(1, p.ct.end - si(st) + 1) : 0;
  // ---------- Caixa e orçamento ----------
  // Caixa (t.budget) acumula de um semestre para o outro. Dele saem o orçamento de transferências da janela (t.tb) e a
  // reserva para pagar salários e estrutura até o fim do semestre (mais 4 semanas de folga), que ninguém pode gastar.
  // Na janela entre semestres a reserva cobre o semestre seguinte inteiro.
  const weeksLeft = st => st._win || (st.week || 1) > SEM ? SEM : Math.max(0, SEM + 1 - (st.week || 1));
  const pcOf = (st, t) => ((st && st._pct) || {})[t.id] ?? 0.3;
  function reserveOf(st, db, t) { return Math.round((payroll(db, t) + opsOf(pcOf(st, t), st, t)) * (weeksLeft(st) + 4) / SEM); }
  function freeCash(st, db, t) { return Math.round((t.budget || 0) - reserveOf(st, db, t)); }
  function spendable(st, db, t) { return Math.max(0, Math.min(t.tb ?? Infinity, freeCash(st, db, t))); }
  // Viagem para um evento presencial: custo pelo nível do evento e por ser fora da região de casa. Major, RMR e tier 1
  // pagam a viagem dos participantes (como os organizadores fazem); a equipe só paga tier 2 a 4.
  const BOOTCAMP = 70000, CAMP_TRIPS = 3;   // gaming house na Europa por semestre; monta com 3+ viagens longas à Europa
  function travel(st, db, tid, e, po) {
    const t = db.teams[tid]; if (!t || !st.mkt || !e.cc || e.city === "Online" || !RU.T(e).travel) return;
    if (RU.T(e).inPerson === false || (RU.T(e).inPerson === "playoffs" && !po)) return;   // só a parte presencial conta (tier 4: a fase final)
    e.trav = e.trav || {}; if (e.trav[tid]) return; e.trav[tid] = 1;
    const home = t.home || t.region, to = bigOf(e.cc), S = si(st);
    const far = to !== home && !(to === "Europa" && t.camp === S);
    if (to === "Europa" && to !== home) { if (!t.eu || t.eu.si !== S) t.eu = { si: S, n: 0 }; t.eu.n++; }
    ledger(st, t, -Math.round(RU.T(e).travel * (far ? 2.2 : 1)), `Viagem: ${e.name}`);
  }
  // Na abertura da janela: equipe de fora da Europa que viajou muito para lá (ou que já está lá e segue no circuito
  // europeu) monta bootcamp no semestre seguinte. Lá, viajar para eventos na Europa custa como em casa.
  function bootcamps(st, db) {
    const S = si(st);
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || t.disbanded || (t.home || t.region) === "Europa") continue;
      const trips = t.eu && t.eu.si === S ? t.eu.n : 0;
      if (trips >= CAMP_TRIPS) { t.camp = S + 1; ledger(st, t, -BOOTCAMP, "Bootcamp na Europa (próximo semestre)"); }
    }
  }
  const payroll = (db, t) => [...t.players, ...(t.bench || [])].reduce((s, id) => s + ((db.players[id] && db.players[id].ct && db.players[id].ct.sal) || 0), 0);

  function feed(st, k, txt, extra = {}) {
    const M = st.mkt;
    M.feed.push({ y: st.year, s: st.sem, w: Math.min(st.week, SEM), k, txt, ...extra });
    if (M.feed.length > 1500) M.feed.splice(0, M.feed.length - 1500);
  }
  function ledger(st, t, amt, txt) {
    t.budget = Math.round((t.budget || 0) + amt);
    (t.ledger = t.ledger || []).push({ y: st.year, s: st.sem, w: Math.min(st.week, SEM), amt: Math.round(amt), txt });
    if (t.ledger.length > 60) t.ledger.splice(0, t.ledger.length - 60);
  }
  function hist(st, p, k, from, to, fee) { (p.hist = p.hist || []).push({ y: st.year, s: st.sem, w: Math.min(st.week, SEM), k, from: from || null, to: to || null, fee: fee || 0 }); }
  function majorityRegion(db, t) {
    // Num time asiático, jogadores da Ásia Central contam como Ásia (a Rússia não).
    const asian = t.region === "Ásia";
    const c = {}; t.players.forEach(id => { const p = db.players[id]; if (p) { const r = asian && CENTRAL_ASIA.has(p.country) ? "Ásia" : bigOf(p.country); c[r] = (c[r] || 0) + 1; } });
    const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    return best && best[1] >= 3 ? best[0] : t.region;
  }
  function majoritySub(db, ids) {
    const c = {}; ids.forEach(id => { const p = db.players[id]; if (p) { const s = subOf(p.country); c[s] = (c[s] || 0) + 1; } });
    const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    return best && best[1] >= 3 ? best[0] : null;
  }

  // ---------- Perfil de contratação ----------
  // De onde a equipe costuma buscar jogadores: só do próprio país (FURIA), da mesma sub-região com países preferidos (9z),
  // da mesma língua, da mesma região, ou do mundo todo (equipes internacionais). Sai do elenco no começo da temporada, com alguns ajustes.
  const RECRUIT_SET = {
    FUR: { scope: "country", pref: ["BR"] }, MIBR: { scope: "country", pref: ["BR"] }, paiN: { scope: "country", pref: ["BR"] },
    "9Z": { scope: "sub", sub: "América do Sul hispânica", pref: ["AR", "UY", "CL"] },
    // Sashi joga na Ásia, com base na Oceania.
    SASHI: { scope: "sub", sub: "Oceania", pref: ["AU", "NZ"] }, NRG: { scope: "sub", sub: "América do Norte", pref: ["US", "CA"] },
    SK: { scope: "region", region: "Europa" },
    FLC: { scope: "world" }, FaZe: { scope: "world" }, G2: { scope: "world" }, VIT: { scope: "world" }, NAVI: { scope: "world" }, TL: { scope: "world" }, "100T": { scope: "world" }
  };
  // Países do elenco dentro da sub-região, do mais frequente para o menos.
  function subPref(ps, s) {
    const c = {}; ps.forEach(p => { if (subOf(p.country) === s) c[p.country] = (c[p.country] || 0) + 1; });
    return Object.keys(c).sort((a, b) => c[b] - c[a]);
  }
  function recruitOf(db, t) {
    if (RECRUIT_SET[t.tag] && !(t.recruit && t.recruit.fixed)) return (t.recruit = { ...RECRUIT_SET[t.tag], fixed: 1, lang: RECRUIT_SET[t.tag].lang || (RECRUIT_SET[t.tag].pref ? langOf(RECRUIT_SET[t.tag].pref[0]) : null) });
    if (t.recruit) return t.recruit;
    if (RECRUIT_SET[t.tag]) return (t.recruit = { ...RECRUIT_SET[t.tag], lang: RECRUIT_SET[t.tag].lang || (RECRUIT_SET[t.tag].pref ? langOf(RECRUIT_SET[t.tag].pref[0]) : null) });
    const ps = t.players.map(id => db.players[id]).filter(Boolean);
    // Elenco com menos de 3: não dá para ler o padrão; contrata na sub-região da org (sem país, na região) e decide de novo
    // quando o elenco existir.
    if (ps.length < 3) return t.country && subOf(t.country) !== "?" ? { scope: "sub", sub: subOf(t.country), pref: [t.country] } : { scope: "region", region: t.home || t.region };
    const cnt = (f) => { const c = {}; ps.forEach(p => { const k = f(p); c[k] = (c[k] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1]); };
    // Inglês não junta sub-regiões diferentes (EUA, Reino Unido e Austrália).
    const byC = cnt(p => p.country), byS = cnt(p => subOf(p.country)).filter(x => x[0] !== "?"), byL = cnt(p => langOf(p.country)).filter(x => x[0] !== "en"), byR = cnt(p => bigOf(p.country));
    let r;
    if (byC[0] && byC[0][1] >= 4) r = { scope: "country", pref: [byC[0][0]], lang: langOf(byC[0][0]) };
    else if (byS[0] && byS[0][1] >= 3) r = { scope: "sub", sub: byS[0][0], pref: subPref(ps, byS[0][0]) };
    else if (byL[0] && byL[0][1] >= 3) r = { scope: "lang", lang: byL[0][0], soft: byL[0][1] === 3, pref: byC.filter(([cc]) => langOf(cc) === byL[0][0]).map(([cc]) => cc) };
    else if (byR[0] && byR[0][1] >= 4) r = { scope: "region", region: byR[0][0] };
    else r = { scope: "world" };
    return (t.recruit = r);
  }
  // ---------- Contratação por época (cenário do zero) ----------
  // Cada equipe tem um nível: a abertura da região (CSScene.openness, 0 a 1) mais o jeito da organização (fixo por semente:
  // 20% nunca saem do próprio país, as outras de -0,85 a +0,05). Até 0,2 só o próprio país; até 0,4 quem fala a mesma
  // língua (os vizinhos); até 0,6 a sub-região; até 0,8 a região inteira; acima disso, o mundo. Só o último nível joga com gente de outra região
  // (até 2, a trava de sempre). Padrão conhecido da organização (RECRUIT_SET) mais fechado que isso continua valendo, e o
  // definido no editor não muda.
  const SCOPES = ["country", "lang", "sub", "region", "world"];
  const hireLevel = (st, t) => { const h = hash(st.seedBase, t.id, "abertura") % 1000 / 1000; return h < 0.2 ? -1 : ((st.scene.open || {})[t.home || t.region] || 0) - 0.85 + 0.9 * (h - 0.2) / 0.8; };
  const hireScope = (st, t) => { const L = hireLevel(st, t); return L < 0.2 ? 0 : L < 0.4 ? 1 : L < 0.6 ? 2 : L < 0.8 ? 3 : 4; };
  // País da equipe: o da maioria do elenco (3 ou mais) e, sem maioria, o da organização.
  function homeCountry(db, t) {
    const c = {}; t.players.forEach(id => { const p = db.players[id]; if (p) c[p.country] = (c[p.country] || 0) + 1; });
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    return top && top[1] >= 3 ? top[0] : t.country || (top && top[0]) || null;
  }
  function eraRecruit(st, db, t) {
    delete t.maxf;
    if (!st.scene || !st.scene.open || isManaged(st, t.id) || (t.recruit && t.recruit.user)) return;
    const set = RECRUIT_SET[t.tag], cc = homeCountry(db, t);
    let k = hireScope(st, t); if (!cc) k = Math.max(k, 3);
    if (k === 1 && langOf(cc) === "en") k = 2;   // inglês: os vizinhos são os da sub-região
    if (set && (SCOPES.indexOf(set.scope) < k || set.scope === "set")) t.recruit = { ...set, fixed: 1, lang: set.lang || (set.pref ? langOf(set.pref[0]) : null) };
    else t.recruit = { scope: SCOPES[k], fixed: 1, era: 1, ...(k < 2 ? { pref: [cc], lang: langOf(cc) } : k === 2 ? { sub: subOf(cc), pref: [...new Set([cc, ...subPref(t.players.map(id => db.players[id]).filter(Boolean), subOf(cc))])] } : k === 3 ? { region: t.home || t.region } : {}) };
    if (k < 4) t.maxf = 0;
  }
  // Estrela não fica presa (cenário do zero): jogador no nível de estrela do cenário (st.scene.star) pode ir para uma equipe
  // do terço de cima mesmo com o mercado dela fechado. Ela aceita até um estrangeiro de outra região por isso, e o jogador
  // topa mais fácil (a proposta de uma grande pesa mais que o idioma).
  const isStar = (st, c) => !!(st.scene && st.scene.open && st.scene.star) && E.ovr(c) >= st.scene.star;
  const starMove = (st, db, t, c, pct) => isStar(st, c) && (pct[t.id] ?? 0) >= 0.67 && c.team !== t.id && (recruitFit(db, t, c) < 0 || t.maxf === 0);
  function eraHiring(st, db) { if (st.scene && st.scene.open) for (const id of st.teams) { const t = db.teams[id]; if (t && !t.disbanded) eraRecruit(st, db, t); } }
  // Média da abertura das regiões: com o mercado fechado, mudar de país ou de língua pesa mais para o jogador.
  const openAvg = st => { const o = st.scene && st.scene.open; return o ? Object.values(o).reduce((a, b) => a + b, 0) / 3 : 1; };
  // A parede do mercado: fora do perfil não entra (a não ser a estrela, starMove). Antes era só uma penalidade no gosto, e na falta de livres a equipe completava com gente de qualquer lugar.
  // O inglês não junta sub-regiões: perfil dos EUA não toma britânico ou australiano como de casa.
  const sameLang = (a, b) => langOf(a) === langOf(b) && (langOf(a) !== "en" || subOf(a) === subOf(b));
  // Fora do perfil de contratação: o candidato não entra pelos caminhos da IA. Ficam de fora da regra quem já é da casa, a
  // estrela (starMove, tratada por quem chama) e o grande de fora da Europa (t.intl). Perfil flexível não barra.
  function offProfile(db, t, c) {
    if (c.team && c.team === t.id || c.acad && c.acad === t.id) return false;
    if (t.intl && c.attrs && bigOf(c.country) !== (t.home || t.region) && E.ovr(c) >= (typeof t.intl === "number" ? t.intl : 84)) return false;
    const r = recruitOf(db, t), cc = c.country, pref = r.pref || [];
    if (r.scope === "country") return cc !== pref[0] && !(pref[0] && sameLang(cc, pref[0]));
    if (r.scope === "lang") {
      const l = r.lang || (pref[0] && langOf(pref[0]));
      return !r.soft && !!l && (langOf(cc) !== l || l === "en" && !!pref.length && !pref.some(x => sameLang(x, cc)));
    }
    if (r.scope === "sub") return subOf(cc) !== r.sub;
    if (r.scope === "region") return bigOf(cc) !== (r.region || t.region);
    if (r.scope === "set") return !pref.includes(cc) && !(r.ok || []).includes(cc);
    return false;
  }
  // País de um jogador gerado para a equipe: o atual, se couber no perfil; senão um do perfil, para a vaga nunca ficar aberta.
  function localCC(db, t, cc) {
    if (cc && !offProfile(db, t, { country: cc })) return cc;
    const r = recruitOf(db, t), home = t.home || t.region;
    if (r.scope === "world" || !cc && r.scope === "region" && (r.region || t.region) === home) return cc;
    if (r.pref && r.pref.length) return r.pref[0];
    const W = Y.ORIGINS[home] || {};
    return Object.keys(COUNTRIES).filter(x => !offProfile(db, t, { country: x })).sort((a, b) => (W[b] || 0) - (W[a] || 0))[0] || cc;
  }
  function langWall(st, db, t, c) {
    if (offProfile(db, t, c)) return true;
    if (!st.scene) return false;
    const r = recruitOf(db, t);
    return (r.scope === "country" || r.scope === "lang") && !!r.lang && langOf(c.country) !== r.lang;
  }
  // Sem livre que sirva, o cenário local tem gente: surge um jogador do país da equipe, no nível dela (um pouco abaixo).
  function localFill(st, db, t, pct) {
    const cc = localCC(db, t, t.country || homeCountry(db, t)); if (!cc) return;
    const ps = t.players.map(id => db.players[id]).filter(Boolean), lvl = ps.length ? ps.reduce((a, p) => a + E.ovr(p), 0) / ps.length : 65;
    const r = E.rngFrom(hash(st.seedBase, si(st), st.week, t.id, "local"));
    for (let i = 0; t.players.length < 5 && i < 5; i++) {
      const has = role => t.players.some(id => db.players[id] && db.players[id].role === role);
      const role = !has("AWPer") ? "AWPer" : ["Rifler", "Entry", "Lurker", "Suporte"].find(x => !has(x)) || "Rifler", ovr = Math.round(clamp(lvl - 4 + (r() - 0.5) * 6, 50, 84)), age = 18 + Math.floor(r() * 8);
      const p = Y.adult(st, db, COUNTRIES, t.home || t.region, cc, `${st.seedBase}|local|${si(st)}|${st.week}|${t.id}|${i}`, { ovr, age, role, igl: !hasIgl(db, t.players) && role !== "AWPer", pa: clamp(ovr + 1 + Math.floor(r() * Math.max(2, 28 - age)), ovr, 90) });
      p.faSince = si(st); p.hist = [{ y: st.year, s: st.sem, w: Math.min(st.week, SEM), k: "surge", from: null, to: null, fee: 0 }]; scouted(st, p);
      sign(st, db, t, p, 0, "livre", pct);
    }
  }
  function recruitFit(db, t, c) {
    // Grande de fora da Europa (marcada na abertura da janela): estrela de outra região entra, jogando em inglês. O
    // limite de 2 estrangeiros (regionOk) continua valendo.
    if (t.intl && bigOf(c.country) !== (t.home || t.region) && E.ovr(c) >= (typeof t.intl === "number" ? t.intl : 84)) return 0.02;
    const r = recruitOf(db, t), l = langOf(c.country);
    // Cenário do zero com mercado fechado (era): outra língua não entra pelos caminhos normais (só a estrela, starMove).
    if (r.era && (r.scope === "country" || r.scope === "lang") && offProfile(db, t, c)) return -1;
    if (r.scope === "country") return c.country === r.pref[0] ? 0.04 : l === r.lang && !offProfile(db, t, c) ? -0.1 : -0.35;
    if (r.scope === "lang") return r.pref.includes(c.country) ? (r.soft ? 0.03 : 0.04) : l === r.lang ? (r.soft ? 0.015 : 0.02) : (r.soft ? -0.12 : -0.3);
    if (r.scope === "sub") return subOf(c.country) === r.sub ? ((r.pref || []).includes(c.country) ? 0.04 : 0.02) : bigOf(c.country) === regionOfSub(r.sub) ? -0.06 : -0.1;
    if (r.scope === "region") return (r.pref || []).includes(c.country) ? 0.03 : bigOf(c.country) === (r.region || t.region) ? 0.01 : -0.08;
    if (r.scope === "set") return r.pref.includes(c.country) ? 0.04 : (r.ok || []).includes(c.country) ? 0 : -0.35;
    return 0;
  }
  const LANG_NAME = { ru: "CEI (fala russo)", pt: "lusófonos", es: "hispânicos", en: "anglófonos", scan: "escandinavos", yu: "ex-Iugoslávia", de: "germanófonos", fr: "francófonos", cs: "tchecos e eslovacos" };
  // Rótulo do padrão que a equipe teria sem o que foi definido no editor (pelo elenco ou pelo padrão conhecido da org).
  const recruitAuto = (db, t) => recruitLabel(db, { ...t, recruit: null });
  function recruitLabel(db, t) {
    const r = recruitOf(db, t), cn = cc => (COUNTRIES[cc] || [cc])[0];
    if (r.scope === "country") return `Só ${cn(r.pref[0])}`;
    if (r.scope === "lang") return `${LANG_NAME[r.lang] || cn(r.lang)}${r.pref.length ? ` (pref. ${r.pref.slice(0, 3).join(", ")})` : ""}${r.soft ? ", flexível" : ""}`;
    if (r.scope === "sub") return `sub-região: ${r.sub}${r.pref && r.pref.length ? ` (pref. ${r.pref.slice(0, 3).join(", ")})` : ""}`;
    if (r.scope === "region") return `${r.region === "Ásia" ? "Ásia-Pacífico" : r.region || t.region}${r.pref ? ` (pref. ${r.pref.join(", ")})` : ""}`;
    if (r.scope === "set") return `${r.pref.map(cn).join(" e ")}${r.ok ? `; aceita ${r.ok.map(cn).join(", ")}` : ""}`;
    return "Internacional";
  }

  // ---------- Organizações que entram na franquia (88 equipes: 48 Europa, 24 Américas, 16 Ásia) ----------
  const FRANCHISE_NEW = [
    { name: "ENCE", tag: "ENCE", region: "Europa", color: "#1d4fa3", recruit: { scope: "country", pref: ["FI"] } },
    { name: "SK Gaming", tag: "SK", region: "Europa", color: "#2f6fe0", recruit: { scope: "region", region: "Europa" } },
    { name: "Passion UA", tag: "PUA", region: "Europa", color: "#f2c230", recruit: { scope: "lang", lang: "ru", pref: ["UA"] } },
    { name: "RED Canids", tag: "RED", region: "Américas", color: "#d22030", recruit: { scope: "country", pref: ["BR"] } },
    { name: "Complexity", tag: "COL", region: "Américas", color: "#24418f", recruit: { scope: "sub", sub: "América do Norte", pref: ["US", "CA"] } },
    { name: "KRÜ Esports", tag: "KRU", region: "Américas", color: "#e83f8b", recruit: { scope: "lang", lang: "es", pref: ["AR", "CL", "UY"] } },
    { name: "Leviatán", tag: "LEV", region: "Américas", color: "#16b3c6", recruit: { scope: "lang", lang: "es", pref: ["CL", "AR", "MX"] } },
    { name: "T1", tag: "T1", region: "Ásia", color: "#e2012d", recruit: { scope: "set", pref: ["KR", "JP"], ok: ["CN"] } }
  ];
  // Monta cada org com livres que se encaixam no perfil; se faltar, cria jogadores do cenário local:
  // OVR 10 a 18 abaixo do nível da região, idades de 19 a 29, sempre com um AWPer e um IGL.
  const recruitFull = o => ({ ...o.recruit, lang: o.recruit.lang || (o.recruit.pref ? langOf(o.recruit.pref[0]) : null), fixed: 1 });
  const franchiseId = (db, name) => { let id = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); while (db.teams[id]) id += "-n"; return id; };
  // Base: as orgs da franquia entram como equipes ativas, sem elenco; a temporada monta o elenco delas (stock).
  function franchiseTeams(db) {
    const names = new Set(Object.values(db.teams).map(t => t.name.toLowerCase())), mk = Object.keys((Object.values(db.teams)[0] || {}).maps || {}), out = [];
    for (const o of FRANCHISE_NEW) {
      if (names.has(o.name.toLowerCase())) continue;
      const id = franchiseId({ teams: { ...db.teams, ...Object.fromEntries(out.map(t => [t.id, t])) } }, o.name);
      out.push({ id, name: o.name, tag: o.tag, region: o.region, color: o.color, maps: Object.fromEntries(mk.map(m => [m, 70 + hash(o.name, m) % 12])), players: [], recruit: recruitFull(o) });
    }
    return out;
  }
  // Monta o elenco de uma equipe que começa incompleta: livres que encaixam no perfil (um AWPer e um IGL quando possível);
  // se faltar, jogadores do cenário local, 10 a 18 de OVR abaixo do nível da região, de 19 a 29 anos.
  function stock(st, db, t, pct) {
    const reg = t.region, lv = (regionMeans(st, db), st.mkt.paMean.lv), rec = recruitOf(db, t);
    const fits = c => recruitFit(db, t, c) >= 0 && !offProfile(db, t, c) && (bigOf(c.country) === reg || (rec.scope === "set" && rec.pref.includes(c.country)) || (t.recruit && t.recruit.user && rec.scope === "world"));   // fora da região, só se o padrão escolhido mandar
    const fas = Object.values(db.players).filter(c => isFree(st, c) && fits(c) && ageOf(st, c) >= 18).sort((a, b) => score(st, b) + recruitFit(db, t, b) - score(st, a) - recruitFit(db, t, a));
    const have = t.players.map(id => db.players[id]).filter(Boolean), pick = [];
    const hasAwp = () => [...have, ...pick].some(c => c.role === "AWPer"), hasIgl2 = () => [...have, ...pick].some(c => c.igl);
    // Franquia: nenhum livre escolhido pode estourar o limite de imports da liga entre os titulares.
    // Teto: a soma dos salários dos livres escolhidos cabe na folha.
    const pend = () => pick.filter(c => !gen.has(c)).reduce((s, c) => s + salaryFor(st, db, c, t, pct), 0), gen = new Set();
    const can = c => !t.lg || (regionOk(db, t, [...have, ...pick, c].map(x => x.id), st) && capFits(st, db, t, c, pct, [], pend() + salaryFor(st, db, c, t, pct)));
    if (!hasAwp()) { const a = fas.find(c => c.role === "AWPer" && can(c)); if (a) pick.push(a); }
    if (!hasIgl2()) { const g = fas.find(c => c.igl && !pick.includes(c) && can(c)); if (g) pick.push(g); }
    for (const c of fas) { if (have.length + pick.length >= 5) break; if (!pick.includes(c) && !(c.role === "AWPer" && hasAwp()) && !(c.igl && hasIgl2()) && can(c)) pick.push(c); }
    const r = E.rngFrom(hash(st.seedBase, "franchise", t.tag)), pool = [...(rec.pref || []), ...(rec.ok || [])];
    let k = 0;
    while (have.length + pick.length < 5) {
      const needAwp = !hasAwp(), needIgl = !hasIgl2();
      const role = needAwp ? "AWPer" : ["Rifler", "Entry", "Lurker", "Suporte"][Math.floor(r() * 4)];
      const age = 19 + Math.floor(r() * 11), ovr = Math.round((lv[reg] || 80) - 10 - r() * 8);
      const cc0 = pool.length ? pool[Math.min(pool.length - 1, Math.floor(r() * r() * pool.length))] : null;
      const cc1 = localCC(db, t, cc0), cc = t.lg ? LGm().homeCC(t.lg, cc1) : cc1;   // franquia: o jogador gerado é residente da liga
      const p = Y.adult(st, db, COUNTRIES, reg, cc, `${st.seedBase}|fr|${t.tag}|${k++}`, { ovr, age, role, igl: needIgl && !needAwp, pa: ovr + Math.max(0, Math.round((26 - age) * 0.8 + r() * 3)) });
      p.faSince = si(st); p.hist = [{ y: st.year, s: st.sem, w: Math.min(st.week, SEM), k: "surge", from: null, to: null, fee: 0 }];
      pick.push(p); gen.add(p);
    }
    // O salário real sai na hora do sign (frOffer com o espaço que sobra): o livre que não couber mais fica de fora.
    for (const c of pick) { if (gen.has(c)) { sign(st, db, t, c, 0, "livre", pct); capLocal(st, db, t, c); } else if (!t.lg || capFits(st, db, t, c, pct)) sign(st, db, t, c, 0, "livre", pct); }
    for (const c of gen) if (c.team !== t.id) delete db.players[c.id];   // gerado que não assinou não fica no banco de dados
    if (!t.players.length) return [];
    if (!hasIgl(db, t.players)) { const l = t.players.map(id => db.players[id]).sort((a, b) => (b.attrs.leadership || 0) - (a.attrs.leadership || 0))[0]; l.igl = true; }
    return pick.filter(c => c.team === t.id);
  }
  // Saves antigos, sem as orgs da franquia na base: elas entram aqui, já com elenco.
  function addFranchise(st, db, ctx) {
    st.mkt.franchise = st.mkt.franchise || [];
    if (FRANCHISE_NEW.every(o => st.mkt.franchise.includes(o.tag) || Object.values(db.teams).some(t => t.name === o.name))) return;
    const ownR = !st._r; if (ownR) st._r = E.rngFrom(hash(st.seedBase, st.year, st.sem, "franchise"));
    const pct = st._pct || rankPct(st, db, ctx);
    for (const o of FRANCHISE_NEW) {
      if (st.mkt.franchise.includes(o.tag) || Object.values(db.teams).some(t => t.name === o.name)) continue;
      const id = franchiseId(db, o.name);
      const t = db.teams[id] = { id, name: o.name, tag: o.tag, region: o.region, home: o.region, color: o.color, pairs: {}, maps: {}, players: [], bench: [], budget: round(targetBudget(0.3, st, o)), ledger: [], created: { y: st.year, s: st.sem }, recruit: recruitFull(o) };
      for (const m of Object.keys((Object.values(db.teams)[0] || {}).maps || {})) t.maps[m] = 70 + hash(o.name, m) % 12;
      const pick = stock(st, db, t, pct);
      t.core = [...t.players]; ctx.provisional(st, id, 16);
      st.teams.push(id); st.elo[id] = RESET_ELO; st.eloHist[id] = [RESET_ELO]; st.fatigue[id] = 0; st.earnings[id] = 0; st.titles[id] = [];
      st.mkt.franchise.push(o.tag); st.mkt.created.push({ id, y: st.year, s: st.sem });
      const loc = pick.filter(c => c.gen && c.gen.local).length;
      feed(st, "nova", `${o.name} entra na franquia (${o.region === "Ásia" ? "Ásia-Pacífico" : o.region}) com ${pick.map(c => c.nick).join(", ")}${loc ? ` (${loc} ${loc > 1 ? "vindos" : "vindo"} do cenário local)` : ""}. Contrata: ${recruitLabel(db, t)}.`, { teams: [id] });
      ctx.news(st, Math.min(st.week, SEM), `${o.name} entra na franquia com ${pick.map(c => c.nick).join(", ")}.`, "info");
    }
    st.mkt.regionCount = { "Europa": 48, "Américas": 24, "Ásia": 16 };   // a franquia mantém esse tamanho (quem sai é reposto)
    if (ownR) delete st._r;
  }

  // ---------- Modo gestor ----------
  // Equipes geridas (decisões tomadas fora do simulador, por exemplo no Discord): a IA não contrata, não renova, não
  // vende nem dá disband nelas, e não tira jogadores delas. O gestor age entre semanas.
  const isManaged = (st, id) => !!(st.gm && st.gm.teams && id && st.gm.teams[id]);
  const gmLog = (st, t, txt, extra = {}) => feed(st, "gestor", `[${(st.gm.teams[t.id] || {}).who || "Gestor"}] ${txt}`, { teams: [t.id], ...extra });
  // Elenco gerido com menos de 5: sobe o melhor do banco ou, sem banco, traz o livre mais barato que dê conta (emergência).
  function gmEmergency(st, db, t, pct, ctx) {
    let guard = 0;
    while (t.players.length < 5 && guard++ < 5) {
      const ok = c => regionOk(db, t, [...t.players, c.id], st) && (c.role !== "AWPer" || !hasRole(db, t.players, "AWPer") || guard > 2);
      const b = (t.bench || []).map(id => db.players[id]).filter(c => c && !c.pause && ok(c)).sort((x, y) => E.ovr(y) - E.ovr(x))[0];
      if (b) { t.bench = t.bench.filter(x => x !== b.id); t.players.push(b.id); b.bench = false; unlistExcess(b); hist(st, b, "promovido", t.id, t.id, 0); gmLog(st, t, `Elenco incompleto: ${b.nick} sobe do banco automaticamente.`, { pid: b.id }); continue; }
      if (acOn(st) && ACm().emergency(st, db, t, pct, ctx)) { gmLog(st, t, `Elenco incompleto: ${db.players[t.players[t.players.length - 1]].nick} sobe da academia automaticamente.`, { pid: t.players[t.players.length - 1] }); continue; }
      const fa = Object.values(db.players).filter(c => isFree(st, c) && ok(c) && capFits(st, db, t, c, pct) && ageOf(st, c) >= 17 && !tooGood(st, db, c, t, pct)).sort((x, y) => E.ovr(y) - E.ovr(x) - (salaryFor(st, db, y, t, pct) - salaryFor(st, db, x, t, pct)) / 20000)[0];
      if (!fa) break;
      const len = sign(st, db, t, fa, 0, "livre", pct, null, 1);
      gmLog(st, t, `Elenco incompleto: contratação de emergência de ${fa.nick} (livre, ${len} semestre, ${money(fa.ct.sal)}).`, { pid: fa.id });
    }
    checkRegion(st, db, t, ctx); checkCore(st, db, t, ctx);
  }
  const inWindow = st => st.week > SEM || st.week === 0;   // janelas: semana 27 (antes da virada) e semana 0 (pré-temporada, depois da virada)
  const forNext = st => st.week > SEM || (!!st._win && st.week !== 0);   // contrato assinado agora começa no semestre seguinte?
  // Chance do jogador aceitar uma proposta do gestor: a mesma lógica da IA, com o salário oferecido pesando.
  function gmAccept(st, db, t, p, sal, pct) {
    const base = salaryFor(st, db, p, t, pct);
    return clamp(acceptP(st, db, p, t, pct) + (sal / Math.max(1, base) - 1) * 0.8, 0.02, 0.97);
  }
  // ---------- Contrato com o jogador ----------
  // O jogador diz o que quer: um salário (pedido) e um tamanho de contrato preferido, com uma faixa que aceita.
  // Pagar o pedido no tamanho preferido fecha sempre. Cada semestre fora do preferido custa 7% a mais. Oferta menor
  // gera contraproposta que cede parte da diferença, até um mínimo que ele não revela (pedido ÷ 1,1). Quem não quer a
  // equipe de jeito nenhum (interesse muito baixo, ou quer sair, na renovação) diz isso logo.
  function prefLen(st, p) { const a = ageOf(st, p); return a <= 21 ? [2, 1, 3] : a <= 27 ? [3, 2, 5] : a <= 30 ? [2, 1, 4] : [2, 1, 3]; }
  function playerTerms(st, db, t, p, pct, kind) {
    const base = salaryFor(st, db, p, t, pct);
    let w;
    if (kind === "renova") w = p.wantsOut ? 0 : clamp(0.6 + (p.bench ? -0.15 : 0.1) + ((p.mor ?? 60) - 60) / 200, 0.05, 0.95);
    else w = acceptP(st, db, p, t, pct);
    const [len, lenMin, lenMax] = prefLen(st, p);
    if (w < 0.06) return { no: true, why: kind === "renova" ? (p.wantsOut ? "quer sair da equipe" : "não quer renovar") : "não se interessa pela equipe agora", len, lenMin, lenMax };
    const personal = 0.96 + gmMood(st, t, p, kind) * 0.12;
    const floor = round(base * clamp(1 + (0.6 - w) * 0.9, 0.85, 1.6) * personal, 500);
    return { floor, ask: round(floor * 1.1, 500), len, lenMin, lenMax };
  }
  const lenCost = (T, len) => 1 + 0.07 * Math.abs(len - T.len);
  // Estado da conversa no semestre (o pedido cai a cada contraproposta). Devolve os termos com o pedido atual.
  function playerTalk(st, db, t, p, pct, kind) {
    st.gm.pneg = st.gm.pneg || {};
    const S = si(st), k = `${kind}|${t.id}|${p.id}`, T = playerTerms(st, db, t, p, pct, kind);
    if (T.no) return T;
    const cur = st.gm.pneg[k];
    if (!cur || cur.S !== S) {
      for (const x of Object.keys(st.gm.pneg)) if (st.gm.pneg[x].S !== S) delete st.gm.pneg[x];
      st.gm.pneg[k] = { S, A: T.ask };
    }
    return { ...T, ask: Math.max(T.floor, st.gm.pneg[k].A), key: k };
  }
  // Resposta a uma oferta: {deal} | {counterSal, msg}.
  function playerAnswer(st, T, sal, len, nick) {
    if (T.no) return { msg: `${nick} ${T.why}.` };
    if (len < T.lenMin || len > T.lenMax) return { msg: `${nick} só aceita contrato de ${T.lenMin} a ${T.lenMax} semestres (prefere ${T.len}).`, counterSal: round(T.ask * lenCost(T, clamp(len, T.lenMin, T.lenMax)), 500) };
    const lf = lenCost(T, len), A = round(T.ask * lf, 500), F = round(T.floor * lf, 500);
    if (sal >= A || (sal >= F && A - sal <= A * 0.05)) return { deal: true };
    if (sal < F * 0.8) return { counterSal: A, msg: `${nick} nem considera ${money(sal)} por semestre: pede ${money(A)} por ${len} semestre${len === 1 ? "" : "s"}.` };
    const nA = Math.max(T.floor, round(T.ask - (T.ask - sal / lf) * 0.45, 500));
    st.gm.pneg[T.key].A = nA;
    const cA = round(nA * lf, 500);
    if (sal >= cA) return { deal: true };
    return { counterSal: cA, msg: `${nick} recusa ${money(sal)} e faz uma contraproposta: ${money(cA)} por semestre, ${len} semestre${len === 1 ? "" : "s"}.` };
  }
  const chanceLabel = x => x >= 0.75 ? "provável" : x >= 0.5 ? "possível" : x >= 0.25 ? "difícil" : "muito difícil";
  // Disposição do jogador com essa equipe, fixa no semestre: a mesma proposta tem sempre a mesma resposta, e quem
  // recusa aceita quando a proposta melhora. Sem trava semanal.
  const gmMood = (st, t, p, kind) => (hash(st.seedBase, si(st), kind, t.id, p.id) % 100000) / 100000;
  function gmRng(st, t, p) { st.gm.n = (st.gm.n || 0) + 1; return E.rngFrom(hash(st.seedBase, st.year, st.sem, st.week, t.id, p.id, st.gm.n)); }
  const vrsOf = (s, id) => s.vrs && s.vrs.pts[id] != null ? s.vrs.pts[id] : (s.elo[id] || 0);   // ranking oficial (VRS)
  // Franquia: com as equipes incompletas (semana 0), como boardPct.
  const gmPct = (st, db) => st.fr ? boardPct(st, db, { rv: vrsOf }) : rankPct(st, db, { rankList: (s, d, r) => s.teams.filter(id => d.teams[id] && d.teams[id].players.length === 5 && (!r || d.teams[id].region === r)).sort((a, b) => vrsOf(s, b) - vrsOf(s, a)) });
  // Filtro de jogadores para o gestor.
  // Potencial em estrelas, de meia em meia: 95+ = 5, 91 = 4,5, 87 = 4, 83 = 3,5 ... abaixo de 63 = 0,5.
  function potStars(pa) { return pa >= 95 ? 5 : Math.min(4.5, Math.max(0.5, Math.floor((pa - 59) / 4) / 2 + 0.5)); }
  function gmFilter(st, db, tid, f = {}) {
    const t = db.teams[tid], pct = gmPct(st, db), S = si(st), win = inWindow(st);
    const out = [];
    for (const p of Object.values(db.players)) {
      const ay = !!t.acad && isYouth(st, p) && p.acad !== tid;   // jovem de outra academia: só comprando
      if (p.ret || p.team === tid || (!p.team && !ay && !isFree(st, p))) continue;   // resto da academia e menor de 16 da lista: fora do mercado
      if (f.status === "livre" && (p.team || ay)) continue;
      if (f.status === "contratado" && !p.team && !ay) continue;
      if (f.status === "semacad" && !(p.yl && !p.team)) continue;
      if (f.role && p.role !== f.role) continue;
      if (f.igl && !p.igl) continue;
      if (f.region && bigOf(p.country) !== f.region) continue;
      if (f.sub && subOf(p.country) !== f.sub) continue;
      if (f.country && p.country !== f.country.toUpperCase()) continue;
      const age = ageOf(st, p), ovr = E.ovr(p);
      if (f.ageMin && age < f.ageMin) continue;
      if (f.ageMax && age > f.ageMax) continue;
      if (f.ovrMin && ovr < f.ovrMin) continue;
      if (f.ovrMax && ovr > f.ovrMax) continue;
      if (f.ctLeft && !(p.team && p.ct && p.ct.end - S + 1 <= f.ctLeft)) continue;
      if (f.potMin && (p.pa || ovr) < f.potMin) continue;
      if (f.q && !p.nick.toLowerCase().includes(f.q.toLowerCase())) continue;
      // Substituto para um titular: só quem é melhor que ele e cabe na trava de região no lugar dele.
      if (f.replace && t.players.includes(f.replace)) {
        if (ovr <= E.ovr(db.players[f.replace])) continue;
        if (!regionOk(db, t, [...t.players.filter(x => x !== f.replace), p.id], st)) continue;
        if (!capFits(st, db, t, p, pct)) continue;   // franquia: o titular substituído vai para o banco e segue na folha
      }
      const sal = salaryFor(st, db, p, t, pct);
      let fee = 0, why = "";
      if (p.team) {
        if (p.loan) why = `emprestado à ${(db.teams[p.loan.to] || {}).name || "outra equipe"} até o fim de ${semLabel(p.loan.until)}`;
        else if (!win) why = "compras só nas janelas (semana 27 e semana 0)";
        else if (isManaged(st, p.team)) why = "equipe gerida: negociar entre os gestores";
        else if (!p.bench && tenure(st, p) < MIN_STAY && !irresistible(st, db, t, p, pct)) why = "ainda não jogou um semestre inteiro pelo clube; não negocia";
        fee = askPrice(st, db, p, pct);
        if (p.ct && p.ct.since != null && tenure(st, p) < MIN_STAY && !p.bench) fee = round(fee * 2);
      }
      if (ay) { fee = ACm().price(st, db, p, pct); why = !win ? "compras só nas janelas (semana 27 e semana 0)" : isManaged(st, p.acad) ? "equipe gerida: academia fora do mercado" : ""; }
      if (f.feeMax && fee > f.feeMax) continue;
      const T = (st.gm && st.gm.pneg && st.gm.pneg[`oferta|${t.id}|${p.id}`]) ? playerTalk(st, db, t, p, pct, "oferta") : playerTerms(st, db, t, p, pct, "oferta");
      const ch = T.no ? 0 : 1;
      if (!why && !capFits(st, db, t, p, pct, [], T.no ? sal : T.ask)) why = capMsg(st, t, p, T.no ? sal : T.ask);   // franquia: o salário pedido passa do teto
      out.push({ pid: p.id, nick: p.nick, team: p.team, acad: ay ? p.acad : null, bench: !!p.bench, country: p.country, role: p.role, igl: !!p.igl, age, ovr, pa: p.pa || ovr, sal: T.no ? sal : T.ask, len: T.len, lenMin: T.lenMin, lenMax: T.lenMax, no: !!T.no, noWhy: T.why || "", fee, clause: p.team ? clause(st, p) : 0, value: value(st, db, p, pct), chance: ch, chanceLabel: chanceLabel(ch), blocked: why, ctEnd: p.ct ? p.ct.end - S + 1 : 0, dp: !!(st.fr && t.lg && t.slot && (T.no ? sal : T.ask) > LGm().maxSal(st, t)) });
    }
    return out.sort((a, b) => b.ovr - a.ovr || b.pa - a.pa).slice(0, f.limit || 60);
  }
  // Onde o contratado entra: titular se houver vaga (respeitando a trava de região), senão banco.
  function gmPlace(st, db, t, p) {
    if (t.players.length < 5 && regionOk(db, t, [...t.players, p.id], st)) return "titular";
    // Franquia, na janela: o limite do banco é flexível até o fim da semana 0 (saleDeadline).
    if ((t.bench || []).length < benchMax(st) || (st.fr && inWindow(st))) return "banco";
    return null;
  }
  const overBench = (st, t) => !!st.fr && (t.bench || []).length > benchMax(st);
  const overMsg = (st, t) => overBench(st, t) ? ` O banco passa do limite (${benchMax(st)}): resolva até o fim da semana 0, senão alguém sai.` : "";
  function gmSignCommon(st, db, t, p, fee, kind, sal, len, pct) {
    const place = gmPlace(st, db, t, p);
    const seller = p.team && db.teams[p.team];
    const prevWin = st._win; if (inWindow(st)) st._win = true;
    sign(st, db, t, p, fee, kind, pct, null, len);
    st._win = prevWin;
    p.ct.sal = round(sal, 500);
    if (st.fr) renewMark(st, db, t, p);
    if (place === "banco") { t.players = t.players.filter(x => x !== p.id); t.bench = [...(t.bench || []).filter(x => x !== p.id), p.id]; p.bench = true; p.benchSince = si(st); }
    checkRegion(st, db, t, CTXX); checkCore(st, db, t, CTXX);
    if (seller && !p.bench && seller.players.length < 5) fillGap(st, db, seller, pct, CTXX, p.role, 1);
    return place;
  }
  // Regras de liga do cenário franquia. league.js exige market.js no topo, então a busca é preguiçosa.
  const LGm = () => typeof CSLeague !== "undefined" ? CSLeague : require("./league.js");
  const SSm = () => typeof CSSeason !== "undefined" ? CSSeason : require("./season.js");
  // Franquia: o time está entre os LG_TOP primeiros da tabela (total) da liga dele no semestre? Sem rodada jogada, não.
  const LG_TOP = 2;
  function lgTop(st, t) {
    if (!st.fr || !t || !t.lg) return false;
    const e = (st.events || []).find(x => x.tier === "liga" && x.kind === "liga" && x.lg === t.lg);
    if (!e || !e.liga) return false;
    const i = SSm().ligaTable(e, "total").indexOf(t.id);
    return i >= 0 && i < LG_TOP;
  }
  let CTXX = null;   // contexto da temporada (news/provisional), preenchido por quem chama as ações
  // Negociação de transferência com a IA. O clube abre com o preço pedido (A) e tem um mínimo que não revela (F),
  // mais baixo quando o jogador quer sair, está no banco, o contrato acaba ou o caixa aperta, e mais alto quando o
  // vendedor é mais forte ou o jogador acabou de chegar. Cada oferta razoável gera uma contraproposta que cede parte
  // da diferença; oferta muito abaixo do mínimo irrita, e três delas encerram a conversa na semana.
  function negotiation(st, db, seller, t, p, pct, irr) {
    st.gm.neg = st.gm.neg || {};
    const k = `${t.id}|${p.id}`, S = si(st), cur = st.gm.neg[k];
    if (cur && cur.S === S) return cur;
    let ask = askPrice(st, db, p, pct);
    if (irr) ask = round(ask * 2);
    const strong = !p.bench && (pct[seller.id] ?? 0) >= (pct[t.id] ?? 0) - 0.15;
    if (strong) ask = round(ask * 1.4);
    let f = 0.8;
    if (p.wantsOut) f -= 0.12;
    if (p.bench) f -= 0.1;
    if (p.ct && p.ct.end <= S + 1) f -= 0.12;
    const fc = freeCash(st, db, seller);
    if (fc < 0) f -= 0.2; else if (fc < 150000) f -= 0.06;   // sem dinheiro para a folha: o clube precisa vender
    if (strong) f += 0.06;
    if (irr) f += 0.1;
    f = clamp(f, 0.55, 0.95);
    for (const x of Object.keys(st.gm.neg)) if (st.gm.neg[x].S !== S) delete st.gm.neg[x];
    return (st.gm.neg[k] = { S, A: ask, F: round(ask * f), low: 0 });
  }
  function negotiate(st, ng, offer) {
    if (offer >= ng.A * 0.97 || (offer >= ng.F && ng.A - offer <= ng.A * 0.06)) return "deal";
    if (offer < ng.F * 0.75) return "insult";
    ng.A = Math.max(ng.F, round(ng.A - (ng.A - offer) * 0.45));
    return offer >= ng.A * 0.97 ? "deal" : "counter";
  }
  // Cenário franquia: mensagem do limite de imports para a escalação after (titulares que jogariam com p).
  function importMsg(db, t, p, after) {
    const LG = LGm(), liga = LG.LEAGUES[t.lg].name, n = after.filter(id => db.players[id] && !LG.resident(db.players[id], t.lg)).length;
    const cur = LG.importCount(db, t);
    if (cur > 2) return `Limite de imports: a ${t.name} já tem ${cur} titulares de fora da ${liga} e não pode pôr outro import entre os titulares (${p.nick}).`;
    return `Limite de imports: com ${p.nick} a ${t.name} teria ${n} titulares de fora da ${liga}.`;
  }
  function gmOffer(st, db, tid, pid, o, ctx) {
    CTXX = ctx;
    const t = db.teams[tid], p = db.players[pid];
    if (!t || !p || p.ret) return { ok: false, msg: "Jogador ou equipe não encontrado." };
    if (!isManaged(st, tid)) return { ok: false, msg: "Essa equipe não é gerida." };
    const ay = !!p.acad && acOn(st);
    if (ay) {   // jovem de academia: compra paga, na janela, por equipe com vaga
      const own = db.teams[p.acad];
      if (own === t) return { ok: false, msg: `${p.nick} é da sua academia: suba para o time principal.` };
      if (!t.acad) return { ok: false, msg: "Só equipe com vaga na franquia compra jogador de academia." };
      if (ageOf(st, p) < 16) return { ok: false, msg: `${p.nick} tem menos de 16 anos: não pode ser comprado.` };
      if (!inWindow(st)) return { ok: false, msg: "Jogador de academia só se compra nas janelas: semana 27 e semana 0." };
      if (isManaged(st, own.id)) return { ok: false, msg: `${own.name} é gerida: a academia dela está fora do mercado.` };
    }
    else if (!p.team && !isFree(st, p)) return { ok: false, msg: `${p.nick} tem menos de 16 anos: não está no mercado livre.` };
    const pct = gmPct(st, db), S = si(st);
    const sal = Math.max(1000, Math.round(o.sal || salaryFor(st, db, p, t, pct)));
    const len = clamp(Math.round(o.len || prefLen(st, p)[0]), 1, 10);
    if (!gmPlace(st, db, t, p) && t.lg && t.players.length < 5) return { ok: false, msg: `${importMsg(db, t, p, [...t.players, p.id])} O banco já está cheio.` };
    if (!gmPlace(st, db, t, p)) return { ok: false, msg: `Sem lugar: ${t.name} já tem 5 titulares e ${benchMax(st)} no banco. Dispense alguém antes.` };
    if (!capFits(st, db, t, p, pct, [], sal)) return { ok: false, msg: capMsg(st, t, p, sal) };
    const salNow = Math.round(sal * weeksLeft(st) / SEM), room = freeCash(st, db, t);
    if (salNow > room) return { ok: false, msg: `Sem dinheiro para o salário: até o fim do semestre ${p.nick} custaria ${money(salNow)} e sobram ${money(Math.max(0, room))} depois de reservar a folha atual e a estrutura.` };
    st.gm.block = st.gm.block || {};
    const bk = `${tid}|${pid}`;
    const seller = p.team && db.teams[p.team];
    let fee = 0, kind = "livre";
    if (ay) {
      fee = ACm().price(st, db, p, pct); kind = "compra-academia";
      if (Math.round(o.fee || 0) < fee) return { ok: false, counter: fee, msg: `${db.teams[p.acad].name} pede ${money(fee)} por ${p.nick}.` };
      if (fee > spendable(st, db, t)) return { ok: false, msg: `Orçamento insuficiente: a ${t.name} pode gastar ${money(spendable(st, db, t))} nesta janela e a compra custa ${money(fee)}.` };
    }
    if (seller) {
      if (p.loan) return { ok: false, msg: `${p.nick} está emprestado e não pode ser comprado.` };
      if (!inWindow(st)) return { ok: false, msg: "Durante o semestre só dá para contratar livres ou subir do banco. Compras ficam para as janelas: semana 27 (depois do Major) e semana 0 (pré-temporada)." };
      if (isManaged(st, seller.id)) return { ok: false, msg: `${seller.name} também é gerida: a negociação é entre os gestores (use transferir entre geridas).` };
      const irr = !p.bench && tenure(st, p) < MIN_STAY ? irresistible(st, db, t, p, pct) : null;
      if (!p.bench && tenure(st, p) < MIN_STAY && !irr) return { ok: false, msg: `${seller.name} não negocia: ${p.nick} ainda não jogou um semestre inteiro pela equipe.` };
      const multa = clause(st, p);
      if (o.clause) {
        if (!multa) return { ok: false, msg: "Esse jogador não tem multa definida." };
        fee = multa; kind = "multa";
      } else {
        const ng = negotiation(st, db, seller, t, p, pct, irr);
        const offer = Math.round(o.fee || 0);
        const res = negotiate(st, ng, offer);
        const tail = multa ? ` (a multa rescisória é ${money(multa)})` : "";
        if (res === "insult") return { ok: false, counter: ng.A, msg: `${seller.name} nem considera ${money(offer)} por ${p.nick}: o clube pede ${money(ng.A)}${tail}.` };
        if (res !== "deal") return { ok: false, counter: ng.A, msg: `${seller.name} recusa ${money(offer)} por ${p.nick} e faz uma contraproposta de ${money(ng.A)}${tail}.` };
        fee = offer; kind = "transfer";
      }
      if (fee > spendable(st, db, t)) return { ok: false, msg: `Orçamento insuficiente: a ${t.name} pode gastar ${money(spendable(st, db, t))} nesta janela (o resto do caixa está reservado para salários) e a transferência custa ${money(fee)}.` };
    }
    const T = playerTalk(st, db, t, p, pct, "oferta"), ans = playerAnswer(st, T, sal, len, p.nick);
    if (!ans.deal) { gmLog(st, t, `${p.nick} não aceitou a proposta (${money(sal)} por semestre, ${len} semestres).`, { pid }); return { ok: false, counterSal: ans.counterSal, msg: ans.msg }; }
    const from = seller ? seller.name : ay ? `academia da ${db.teams[p.acad].name}` : null;
    let place;
    if (ay) ACm().buy(st, db, t, p, fee, pct, ctx, () => { place = gmSignCommon(st, db, t, p, fee, kind, sal, len, pct); });
    else place = gmSignCommon(st, db, t, p, fee, kind, sal, len, pct);
    const txt = kind === "livre" ? `${t.name} contrata o agente livre ${p.nick} por ${len} semestres (${money(sal)} por semestre); vai para ${place === "banco" ? "o banco" : "os titulares"}.`
      : kind === "multa" ? `${t.name} paga a multa rescisória de ${p.nick} (${money(fee)}) e o tira da ${from}. Contrato de ${len} semestres; vai para ${place === "banco" ? "o banco" : "os titulares"}.`
        : `${t.name} compra ${p.nick} da ${from} por ${money(fee)}. Contrato de ${len} semestres; vai para ${place === "banco" ? "o banco" : "os titulares"}.`;
    gmLog(st, t, txt, { pid, fee });
    if (ctx && (fee >= 250000 || kind === "livre" && E.ovr(p) >= 85)) ctx.news(st, Math.min(st.week, SEM), txt, "transfer");
    return { ok: true, msg: txt + overMsg(st, t) };
  }
  // ---------- Empréstimos (um semestre) ----------
  // O jogador joga o semestre seguinte pela equipe que pegou emprestado, que paga o salário inteiro e uma taxa ao
  // dono. Na virada desse semestre ele volta. Emprestado não pode ser vendido nem comprado.
  function placeIn(st, t, p) {
    if (t.players.length < 5) { t.players.push(p.id); p.bench = false; delete p.benchSince; return "titular"; }
    t.bench = [...(t.bench || []).filter(x => x !== p.id), p.id]; p.bench = true; p.benchSince = si(st); return "banco";
  }
  // Regra do empréstimo: o contrato dura mais que o empréstimo (passa do until), então o jogador volta com contrato e o
  // dono renova depois, como sempre. Ninguém renova enquanto ele está fora. Sem isso, o empréstimo não acontece (null).
  const loanOk = (st, p) => !!(p && p.ct && !p.loan && p.ct.end > si(st) + 1);
  function moveOnLoan(st, db, p, from, to, fee, pct) {
    if (!loanOk(st, p)) return null;
    const wasStarter = from.players.includes(p.id);
    from.players = from.players.filter(x => x !== p.id); from.bench = (from.bench || []).filter(x => x !== p.id);
    unlist(p);
    if (fee) { ledger(st, to, -fee, `Empréstimo de ${p.nick}`); if (to.tb != null) to.tb = Math.max(0, to.tb - fee); ledger(st, from, fee, `Empréstimo de ${p.nick}`); }
    capAuditStart(st, db, to, p, "emprestimo"); capAuditCt(p);
    p.team = to.id; p.loan = { from: from.id, to: to.id, until: si(st) + 1, fee: fee || 0 }; loansDirty();
    const place = regionOk(db, to, [...to.players, p.id], st) ? placeIn(st, to, p) : (to.bench = [...(to.bench || []), p.id], p.bench = true, p.benchSince = si(st), "banco");
    hist(st, p, "emprestimo", from.id, to.id, fee || 0);
    (st._roleCheck = st._roleCheck || {})[to.id] = 1;
    if (st.fr) { LGm().dpRefresh(st, db, to); LGm().dpRefresh(st, db, from); }   // franquia: o designado segue a equipe em que o jogador está
    if (wasStarter && from.players.length < 5 && !isManaged(st, from.id)) fillGap(st, db, from, pct, CTXX, p.role, 1);
    return place;
  }
  function loanBack(st, db, p) {
    const L = p.loan; if (!L) return null;
    const by = db.teams[L.to], owner = db.teams[L.from];
    if (by) { by.players = by.players.filter(x => x !== p.id); by.bench = (by.bench || []).filter(x => x !== p.id); }
    delete p.loan; loansDirty();
    if (owner && !owner.disbanded) { p.team = owner.id; placeIn(st, owner, p); hist(st, p, "volta", L.to, owner.id, 0); }
    else { p.team = null; p.ct = null; p.bench = false; p.faSince = si(st); }
    if (st.fr) for (const x of [by, owner]) if (x) LGm().dpRefresh(st, db, x);
    return by ? by.id + "|" + p.role : null;
  }
  // Virada: empréstimos que terminam neste semestre voltam para o dono. Devolve as vagas abertas ("equipe|função").
  function loanReturns(st, db, ctx) {
    const S = si(st), gaps = [];
    for (const p of Object.values(db.players)) if (p.loan && p.loan.until <= S) {
      const by = db.teams[p.loan.to], starter = by && by.players.includes(p.id), g = loanBack(st, db, p);
      if (ctx && by) feed(st, "volta", `${p.nick} volta para a ${(db.teams[p.team] || {}).name || "vida de agente livre"} ao fim do empréstimo à ${by.name}.`, { teams: [by.id, p.team].filter(Boolean), pid: p.id });
      if (g && starter) gaps.push(g);
    }
    return gaps;
  }
  function gmLoan(st, db, tid, pid, o, ctx) {
    CTXX = ctx;
    const t = db.teams[tid], p = db.players[pid];
    if (!t || !p || p.ret) return { ok: false, msg: "Jogador ou equipe não encontrado." };
    if (!isManaged(st, tid)) return { ok: false, msg: "Essa equipe não é gerida." };
    const seller = p.team && db.teams[p.team];
    if (!seller) return { ok: false, msg: `${p.nick} é agente livre: contrate direto, sem empréstimo.` };
    if (!inWindow(st)) return { ok: false, msg: "Empréstimos só nas janelas: semana 27 (depois do Major) e semana 0 (pré-temporada)." };
    if (isManaged(st, seller.id)) return { ok: false, msg: `${seller.name} também é gerida: combinem entre os gestores.` };
    if (p.loan) return { ok: false, msg: `${p.nick} já está emprestado.` };
    if (p.ct && p.ct.end <= si(st) + 1) return { ok: false, msg: `O contrato de ${p.nick} acaba antes do fim do empréstimo ou junto com ele: contrate-o como livre na virada.` };
    if (!gmPlace(st, db, t, p) && t.lg && t.players.length < 5) return { ok: false, msg: `${importMsg(db, t, p, [...t.players, p.id])} O banco já está cheio.` };
    if (!gmPlace(st, db, t, p)) return { ok: false, msg: `Sem lugar: ${t.name} já tem 5 titulares e ${benchMax(st)} no banco.` };
    const pct = gmPct(st, db), S = si(st);
    if (!capFits(st, db, t, p, pct, [], p.ct ? p.ct.sal : 0)) return { ok: false, msg: capMsg(st, t, p) };   // quem pega emprestado paga o salário inteiro
    st.gm.block = st.gm.block || {};
    const bk = `loan|${tid}|${pid}`;
    if (!p.bench && !(seller.bench || []).length) return { ok: false, msg: `${seller.name} não empresta um titular sem ter reserva para o lugar dele.` };
    const ask = askPrice(st, db, p, pct), min = round(ask * (p.bench ? 0.08 : 0.3));
    const fee = Math.max(0, Math.round(o.fee || 0));
    if (fee < min) return { ok: false, counter: min, msg: `${seller.name} empresta ${p.nick} por um semestre por ${money(min)}${p.bench ? "" : " (é titular, então sai caro)"}. O salário de ${money(p.ct ? p.ct.sal : 0)} por semestre fica com a ${t.name}.` };
    if (fee > spendable(st, db, t)) return { ok: false, msg: `Orçamento insuficiente: a ${t.name} pode gastar ${money(spendable(st, db, t))} nesta janela.` };
    const ch = p.bench ? 0.9 : gmAccept(st, db, t, p, p.ct ? p.ct.sal : salaryFor(st, db, p, t, pct), pct);
    if (gmMood(st, t, p, "emprestimo") >= ch) return { ok: false, msg: `${p.nick} não quis ir emprestado para a ${t.name} (chance ${chanceLabel(ch)}).` };
    const place = moveOnLoan(st, db, p, seller, t, fee, pct);
    if (!place) return { ok: false, msg: `O contrato de ${p.nick} acaba antes do fim do empréstimo.` };
    checkRegion(st, db, t, ctx); checkCore(st, db, t, ctx);
    const txt = `${t.name} pega ${p.nick} emprestado da ${seller.name} até o fim de ${semLabel(p.loan.until)} (${money(fee)}); vai para ${place === "banco" ? "o banco" : "os titulares"}.`;
    gmLog(st, t, txt, { pid, fee });
    return { ok: true, msg: txt + overMsg(st, t) };
  }
  // Gestor empresta um reserva: vai para a equipe da IA a quem ele mais serve (vaga aberta ou melhor que o titular
  // mais fraco da função), de preferência da mesma região.
  function gmLendOut(st, db, tid, pid, ctx) {
    CTXX = ctx;
    const t = db.teams[tid], p = db.players[pid];
    if (!t || !p || !(t.bench || []).includes(pid)) return { ok: false, msg: "Só dá para emprestar quem está no banco." };
    if (p.loan) return { ok: false, msg: `${p.nick} já está emprestado.` };
    if (!inWindow(st)) return { ok: false, msg: "Empréstimos só nas janelas: semana 27 (depois do Major) e semana 0 (pré-temporada)." };
    if (p.ct && p.ct.end <= si(st) + 1) return { ok: false, msg: `O contrato de ${p.nick} acaba antes do fim do empréstimo ou junto com ele: renove antes de emprestar.` };
    const pct = gmPct(st, db), o = E.ovr(p), reg = bigOf(p.country);
    let best = null;
    for (const id of st.teams) {
      const x = db.teams[id];
      if (!x || x.disbanded || isManaged(st, id) || (x.bench || []).length >= benchMax(st)) continue;
      if (!capFits(st, db, x, p, pct, [], p.ct ? p.ct.sal : 0)) continue;   // franquia: o salário vai para a folha de quem recebe
      const sameRole = x.players.map(q => db.players[q]).filter(q => q && q.role === p.role);
      const weakest = sameRole.length ? Math.min(...sameRole.map(q => E.ovr(q))) : 0;
      const need = x.players.length < 5 ? 10 : o - weakest;
      if (need <= 0) continue;
      const score = need + (x.region === reg ? 3 : 0) - (pct[id] ?? 0.5) * 2;
      if (!best || score > best.score) best = { id, score };
    }
    if (!best) return { ok: false, msg: `Nenhuma equipe se interessou em pegar ${p.nick} emprestado.` };
    const to = db.teams[best.id], fee = round(askPrice(st, db, p, pct) * 0.08);
    const place = moveOnLoan(st, db, p, t, to, fee, pct);
    if (!place) return { ok: false, msg: `O contrato de ${p.nick} acaba antes do fim do empréstimo.` };
    const txt = `${t.name} empresta ${p.nick} para a ${to.name} até o fim de ${semLabel(p.loan.until)} (${money(fee)}); lá ele vai para ${place === "banco" ? "o banco" : "os titulares"}.`;
    gmLog(st, t, txt, { pid, fee });
    return { ok: true, msg: txt };
  }
  function gmRenew(st, db, tid, pid, o, ctx) {
    CTXX = ctx;
    const t = db.teams[tid], p = db.players[pid];
    // Emprestado: ninguém renova enquanto ele está fora (nem o dono, nem quem pegou emprestado). O contrato dura até a
    // volta (loanOk), e aí o dono renova como sempre.
    if (p && p.loan && (p.loan.from === tid || p.team === tid)) return { ok: false, msg: "Renove quando ele voltar do empréstimo." };
    if (!t || !p || p.team !== tid || !p.ct) return { ok: false, msg: "Jogador fora do elenco." };
    const pct = gmPct(st, db), S = si(st);
    if (p.ct.end - S > 1) return { ok: false, msg: `${p.nick} ainda tem ${p.ct.end - S + 1} semestres de contrato; a renovação abre no último ano.` };
    const sal = Math.max(1000, Math.round(o.sal || p.ct.sal)), len = clamp(Math.round(o.len || 2), 1, 10);
    if (!renewOk(st, db, t, p, round(sal, 500))) return { ok: false, msg: capMsg(st, t, p, round(sal, 500), [p.id]) };
    const T = playerTalk(st, db, t, p, pct, "renova"), ans = playerAnswer(st, T, sal, len, p.nick);
    if (!ans.deal) { gmLog(st, t, `${p.nick} não aceitou renovar por ${money(sal)} por semestre.`, { pid }); return { ok: false, counterSal: ans.counterSal, msg: ans.msg }; }
    const base = inWindow(st) ? S + 1 : S;
    capAuditStart(st, db, t, p, "renova-gestor"); capAuditCt(p);
    p.ct.end = Math.max(p.ct.end, base + len - 1); p.ct.sal = round(sal, 500); p.ct.talk = "renewed"; renewMark(st, db, t, p);
    hist(st, p, "renova", tid, tid, 0);
    gmLog(st, t, `${t.name} renova com ${p.nick} até o fim de ${semLabel(p.ct.end)} (${money(p.ct.sal)} por semestre).`, { pid });
    return { ok: true, msg: `${p.nick} renovou até ${semLabel(p.ct.end)}.` };
  }
  function gmRelease(st, db, tid, pid, ctx) {
    CTXX = ctx;
    const t = db.teams[tid], p = db.players[pid];
    if (!t || !p || p.team !== tid) return { ok: false, msg: "Jogador fora do elenco." };
    const comp = p.ct ? round(p.ct.sal * 0.3 * semLeft(st, p)) : 0;
    const starter = t.players.includes(pid);
    release(st, db, p, "dispensa");
    p.exTeam = { id: tid, until: si(st) + 1 };
    gmLog(st, t, `${t.name} dispensa ${p.nick}${comp ? ` (rescisão de ${money(comp)})` : ""}.`, { pid });
    if (starter && t.players.length < 5 && !(t.bench || []).length && !inWindow(st)) gmEmergency(st, db, t, gmPct(st, db), ctx);
    return { ok: true, msg: `${p.nick} dispensado${comp ? `; rescisão de ${money(comp)}` : ""}.${starter && t.players.length < 5 ? " Falta um titular: suba alguém do banco ou contrate um livre antes da próxima semana." : ""}` };
  }
  // Banco e titulares: troca um titular por um reserva (trava de região vale para os titulares).
  function gmSwap(st, db, tid, outPid, inPid, ctx) {
    CTXX = ctx;
    const t = db.teams[tid], out = outPid && db.players[outPid], inn = inPid && db.players[inPid];
    if (inn && !(t.bench || []).includes(inPid)) return { ok: false, msg: "Esse jogador não está no banco." };
    if (out && !t.players.includes(outPid)) return { ok: false, msg: "Esse jogador não é titular." };
    if (out && !inn && (t.bench || []).length >= benchMax(st) && !(st.fr && inWindow(st))) return { ok: false, msg: `O banco já tem ${benchMax(st)}.` };
    const after = [...t.players.filter(x => x !== outPid), ...(inn ? [inPid] : [])];
    if (inn && t.lg && after.length > 5) return { ok: false, msg: "Já são 5 titulares: escolha quem desce." };
    if (inn && !regionOk(db, t, after, st)) return { ok: false, msg: t.lg ? importMsg(db, t, inn, after) : `Trava de região: com ${inn.nick} a equipe teria 3 ou mais titulares de fora de ${t.home || t.region}.` };
    if (inn && after.length > 5) return { ok: false, msg: "Já são 5 titulares: escolha quem desce." };
    if (out) { t.players = t.players.filter(x => x !== outPid); t.bench = [...(t.bench || []), outPid]; out.bench = true; out.benchSince = si(st); hist(st, out, "banco", tid, tid, 0); }
    if (inn) { t.bench = t.bench.filter(x => x !== inPid); t.players.push(inPid); inn.bench = false; delete inn.benchSince; unlistExcess(inn); hist(st, inn, "promovido", tid, tid, 0); }
    checkCore(st, db, t, ctx);
    const txt = out && inn ? `${inn.nick} sobe para os titulares no lugar de ${out.nick}, que vai para o banco.` : out ? `${out.nick} vai para o banco.` : `${inn.nick} sobe para os titulares.`;
    gmLog(st, t, txt, { pid: (inn || out).id });
    return { ok: true, msg: txt + (t.players.length < 5 ? " Atenção: a equipe está com menos de 5 titulares." : "") + overMsg(st, t) };
  }
  // Gestor escolhe quem faz a call. Só um IGL por equipe: os outros perdem a marca.
  function gmSetIgl(st, db, tid, pid, ctx) {
    CTXX = ctx;
    const t = db.teams[tid], p = db.players[pid];
    if (!t || !(st.gm && st.gm.teams && st.gm.teams[tid])) return { ok: false, msg: "Só dá para nomear IGL numa equipe gerida." };
    if (!p || !(t.players.includes(pid) || (t.bench || []).includes(pid))) return { ok: false, msg: "Esse jogador não é do elenco." };
    if (p.igl && [...t.players, ...(t.bench || [])].filter(x => db.players[x] && db.players[x].igl).length === 1) return { ok: false, msg: `${p.nick} já é o IGL.` };
    for (const x of [...t.players, ...(t.bench || [])]) if (db.players[x]) db.players[x].igl = false;
    p.igl = true; p.iglSince = si(st);
    const txt = `${p.nick} passa a ser o IGL da ${t.name} (liderança ${p.attrs.leadership}).`;
    gmLog(st, t, txt, { pid });
    return { ok: true, msg: txt + (p.attrs.leadership < 65 ? " Liderança baixa: a equipe joga melhor do que sem IGL, mas bem pior do que com um IGL de verdade." : "") };
  }
  // Gestor muda a função de um jogador. Seis semanas de adaptação (a equipe rende um pouco menos).
  function gmSetRole(st, db, tid, pid, role, ctx) {
    CTXX = ctx;
    const t = db.teams[tid], p = db.players[pid];
    if (!ROLES.includes(role)) return { ok: false, msg: "Função inválida." };
    if (!t || !(st.gm && st.gm.teams && st.gm.teams[tid])) return { ok: false, msg: "Só dá para mudar a função numa equipe gerida." };
    if (!p || !(t.players.includes(pid) || (t.bench || []).includes(pid))) return { ok: false, msg: "Esse jogador não é do elenco." };
    if (p.role === role) return { ok: false, msg: `${p.nick} já joga de ${role}.` };
    const o0 = E.ovr(p);
    changeRole(st, p, role);
    const txt = `${p.nick} passa a jogar de ${role} na ${t.name} (OVR ${o0} para ${E.ovr(p)} na função nova).`;
    gmLog(st, t, txt, { pid });
    return { ok: true, msg: txt + " Seis semanas de adaptação." };
  }
  // Troca entre duas equipes geridas (acerto feito entre os gestores): só na janela.
  function gmTransfer(st, db, fromId, toId, pid, fee, sal, len, ctx) {
    CTXX = ctx;
    const A = db.teams[fromId], B = db.teams[toId], p = db.players[pid];
    if (!isManaged(st, fromId) || !isManaged(st, toId)) return { ok: false, msg: "As duas equipes precisam ser geridas." };
    if (!inWindow(st)) return { ok: false, msg: "Transferências só nas janelas: semana 27 e semana 0." };
    if (!p || p.team !== fromId) return { ok: false, msg: "Jogador não é da equipe de origem." };
    if (!gmPlace(st, db, B, p)) return { ok: false, msg: `${B.name} não tem lugar no elenco.` };
    if ((fee || 0) > spendable(st, db, B)) return { ok: false, msg: `${B.name} não tem orçamento para ${money(fee)}.` };
    const pct = gmPct(st, db), salB = sal || salaryFor(st, db, p, B, pct);
    if (!capFits(st, db, B, p, pct, [], round(salB, 500))) return { ok: false, msg: capMsg(st, B, p) };
    gmSignCommon(st, db, B, p, Math.round(fee || 0), "transfer", salB, len || 2, pct);
    const txt = `${B.name} compra ${p.nick} da ${A.name} por ${money(fee || 0)} (acerto entre gestores).`;
    gmLog(st, B, txt, { pid, fee }); gmLog(st, A, txt, { pid, fee });
    return { ok: true, msg: txt + overMsg(st, B) };
  }
  function gmSetTeam(st, db, tid, who, on) {
    st.gm = st.gm || { teams: {} };
    if (on) { delete db.teams[tid].maxf; st.gm.teams[tid] = { who: who || "Gestor", since: { y: st.year, s: st.sem } }; }
    else {
      delete st.gm.teams[tid];
      const t = db.teams[tid]; if (t) for (const id of [...t.players, ...(t.bench || [])]) if (db.players[id] && db.players[id].sale && db.players[id].sale.k === "gestor") unlist(db.players[id]);
    }
  }
  // Franquia: o gestor põe um jogador do elenco à venda (10% de desconto) ou tira da venda.
  function gmSell(st, db, tid, pid, on, ctx) {
    CTXX = ctx;
    const t = db.teams[tid], p = db.players[pid];
    if (!st.fr) return { ok: false, msg: "Pôr à venda só existe no cenário franquia." };
    if (!t || !p || !isManaged(st, tid) || !(t.players.includes(pid) || (t.bench || []).includes(pid))) return { ok: false, msg: "Jogador fora do elenco." };
    if (p.loan) return { ok: false, msg: `${p.nick} está emprestado e não pode ser vendido.` };
    if (on) listSale(st, db, t, p, "gestor"); else unlist(p);
    const txt = on ? `${t.name} põe ${p.nick} à venda.` : `${t.name} tira ${p.nick} da venda.`;
    gmLog(st, t, txt, { pid });
    if (!on || !inWindow(st)) return { ok: true, msg: txt };
    const n = saleOffers(st, db, ctx, [pid]);
    return { ok: true, msg: `${txt} ${n ? `${n === 1 ? "Chegou 1 proposta" : `Chegaram ${n} propostas`}.` : "Nenhuma equipe fez proposta agora."}` };
  }
  // ---------- Propostas recebidas pelas equipes geridas ----------
  // Na abertura da janela (fim da semana 26), equipes da IA avaliam os jogadores das geridas com a lógica do mercado:
  // precisa melhorar o time delas, respeitar a trava de região e o perfil de contratação, o jogador precisa ter chance de
  // topar e a compradora precisa de caixa. Às vezes uma equipe rica paga a multa direto, se ela for barata.
  function gmIncoming(st, db, ctx) {
    if (!st.gm || !st.gm.teams || !Object.keys(st.gm.teams).length) return;
    CTXX = ctx;
    const pct = gmPct(st, db), S = si(st);
    const r = E.rngFrom(hash(st.seedBase, st.year, st.sem, "gm-in"));
    st.gm.inbox = (st.gm.inbox || []).filter(o => o.status !== "pendente" || o.si === S);
    const targets = Object.keys(st.gm.teams).flatMap(tid => { const t = db.teams[tid]; return t && t.active !== false ? [...t.players, ...(t.bench || []), ...(acOn(st) && t.acad ? t.acad.ids.filter(pid => db.players[pid] && isYouth(st, db.players[pid])) : [])].map(pid => db.players[pid]).filter(Boolean) : []; });
    const perTeam = {};
    const buyers = st.teams.filter(id => !isManaged(st, id) && db.teams[id] && !db.teams[id].disbanded).sort((a, b) => hash(st.seedBase, S, "gmb", a) - hash(st.seedBase, S, "gmb", b));
    for (const bid of buyers) {
      const t = db.teams[bid]; if (t.players.length < 5 || spendable(st, db, t) <= 0) continue;
      const pool = r() > 0.35 ? targets.filter(c => c.sale) : targets;   // nem toda equipe vai ao mercado atrás de gerido (mas vê quem está à venda)
      if (!pool.length) continue;
      const ord = [...t.players].sort((a, b) => evalFor(st, t, db.players[a]) - evalFor(st, t, db.players[b])).slice(0, 2);
      let best = null;
      for (const c of pool) {
        if (c.loan || (!c.sale && !c.bench && tenure(st, c) < MIN_STAY && !irresistible(st, db, t, c, pct))) continue;
        for (const outId of ord) {
          if (!fits(db, t, outId, c) || (c.acad && !t.acad)) continue;
          const after = [...t.players.filter(x => x !== outId), c.id];
          if (!regionOk(db, t, after, st) || !capFits(st, db, t, c, pct)) continue;
          const gain = evalFor(st, t, c) - evalFor(st, t, db.players[outId]);
          if (gain + (c.acad ? ACm().bonus(st, t, c) : 0) < (c.sale ? 0 : 0.045)) continue;
          if (offProfile(db, t, c) || recruitFit(db, t, c) < -0.1) continue;
          const ap = acceptP(st, db, c, t, pct); if (ap < 0.25) continue;
          const v = value(st, db, c, pct);
          let fee = c.sale ? round(v * (1 - SALE_OFF)) : round(v * (0.95 + r() * 0.35));
          if (!c.sale && !c.bench && tenure(st, c) < MIN_STAY) fee = round(fee * 2);
          const maxPay = Math.min(spendable(st, db, t), v * 2.4);
          if (fee > maxPay) continue;
          const u = gain + 0.05 * (ap - 0.5) + recruitFit(db, t, c);
          if (!best || u > best.u) best = { c, outId, fee, maxPay, u, ap };
        }
      }
      if (!best) continue;
      const c = best.c, owner = db.teams[c.team || c.acad];
      if ((perTeam[owner.id] || 0) >= 4) continue;
      perTeam[owner.id] = (perTeam[owner.id] || 0) + 1;
      const multa = clause(st, c);
      // Multa barata para o nível do jogador: a equipe rica paga direto, sem negociar (o jogador ainda precisa topar).
      if (!c.sale && multa && multa <= best.maxPay && multa <= value(st, db, c, pct) * 1.3 && r() < 0.4) {
        const ok = r() < best.ap;
        const o = { id: `${S}-${bid}-${c.id}`, si: S, y: st.year, s: st.sem, from: bid, to: owner.id, pid: c.id, nick: c.nick, fee: multa, kind: "multa", status: ok ? "multa paga" : "jogador recusou a multa" };
        st.gm.inbox.push(o);
        if (ok) gmExecute(st, db, o, pct, true);
        else gmLog(st, owner, `${t.name} pagou a multa rescisória de ${c.nick} (${money(multa)}), mas ${c.nick} preferiu ficar.`, { pid: c.id });
        continue;
      }
      st.gm.inbox.push({ id: `${S}-${bid}-${c.id}`, ...(c.acad ? { acad: true } : {}), si: S, y: st.year, s: st.sem, from: bid, to: owner.id, pid: c.id, nick: c.nick, fee: best.fee, maxPay: Math.round(best.maxPay), sal: salaryFor(st, db, c, t, pct), interest: chanceLabel(best.ap), ap: best.ap, kind: "proposta", status: "pendente" });
      gmLog(st, owner, `${t.name} faz uma proposta de ${money(best.fee)} por ${c.nick}.`, { pid: c.id, fee: best.fee });
      if (best.fee >= 120000 && ctx) ctx.news(st, 26, `${t.name} oferece ${money(best.fee)} à ${owner.name} por ${c.nick}.`, best.fee >= 250000 ? "transfer" : "mercado");
    }
  }
  // Franquia: propostas pelos jogadores das geridas postos à venda, para quem foi anunciado com a janela aberta (GM.sell)
  // ou segue à venda na semana 0 (as propostas da semana 27 expiram na virada). Sem sorteio: até SALE_OFFERS compradores,
  // os que mais querem, sempre a valor menos 10%. Serve quem tem vaga entre os titulares ou melhora um dos dois piores.
  const SALE_OFFERS = 3;
  function saleOffers(st, db, ctx, pids) {
    if (!st.fr || !st.gm || !st.gm.teams || !inWindow(st)) return 0;
    CTXX = ctx;
    const pct = gmPct(st, db), S = si(st);
    st.gm.inbox = (st.gm.inbox || []).filter(o => o.status !== "pendente" || o.si === S);
    const listed = Object.keys(st.gm.teams).flatMap(tid => { const t = db.teams[tid]; return t ? [...t.players, ...(t.bench || [])] : []; })
      .filter(id => (!pids || pids.includes(id)) && db.players[id] && db.players[id].sale);
    let made = 0;
    for (const pid of listed) {
      const c = db.players[pid], owner = db.teams[c.team], fee = round(value(st, db, c, pct) * (1 - SALE_OFF)), cands = [];
      for (const bid of st.teams) {
        const t = db.teams[bid];
        if (isManaged(st, bid) || !t || t.disbanded || fee > spendable(st, db, t)) continue;
        const open = t.players.length < 5;
        const gain = open ? 0.1 : Math.max(-9, ...[...t.players].sort((a, b) => evalFor(st, t, db.players[a]) - evalFor(st, t, db.players[b])).slice(0, 2)
          .filter(out => fits(db, t, out, c) && regionOk(db, t, [...t.players.filter(x => x !== out), pid], st)).map(out => evalFor(st, t, c) - evalFor(st, t, db.players[out])));
        if (gain < 0 || (open && !regionOk(db, t, [...t.players, pid], st)) || !capFits(st, db, t, c, pct) || offProfile(db, t, c) || recruitFit(db, t, c) < -0.1) continue;
        const ap = acceptP(st, db, c, t, pct); if (ap < 0.25) continue;
        cands.push({ t, ap, u: gain + 0.05 * (ap - 0.5) + recruitFit(db, t, c) });
      }
      for (const { t, ap } of cands.sort((a, b) => b.u - a.u || (a.t.id < b.t.id ? -1 : 1)).slice(0, SALE_OFFERS)) {
        const id = `${S}-${t.id}-${pid}`;
        if (st.gm.inbox.some(o => o.id === id)) continue;   // a mesma proposta não volta ao tirar e pôr à venda
        st.gm.inbox.push({ id, si: S, y: st.year, s: st.sem, from: t.id, to: owner.id, pid, nick: c.nick, fee, maxPay: Math.round(Math.min(spendable(st, db, t), value(st, db, c, pct) * 2.4)), sal: salaryFor(st, db, c, t, pct), interest: chanceLabel(ap), ap, kind: "proposta", status: "pendente" });
        gmLog(st, owner, `${t.name} faz uma proposta de ${money(fee)} por ${c.nick}.`, { pid, fee });
        made++;
      }
    }
    return made;
  }
  // Fecha a venda: o comprador da IA assina, o titular dele que perde a vaga vai para o banco.
  function gmExecute(st, db, o, pct, viaClause) {
    const buyer = db.teams[o.from], seller = db.teams[o.to], p = db.players[o.pid];
    if (!capFits(st, db, buyer, p, pct)) { o.status = "teto salarial"; gmLog(st, seller, `${buyer.name} desiste de ${p.nick}: ${capMsg(st, buyer, p)}`, { pid: p.id }); return false; }
    const outs = [...buyer.players].sort((a, b) => evalFor(st, buyer, db.players[a]) - evalFor(st, buyer, db.players[b]));
    const outId = outs.find(x => fits(db, buyer, x, p) && regionOk(db, buyer, [...buyer.players.filter(y => y !== x), p.id], st));
    const prev = st._win; st._win = true;
    if (o.acad) ACm().buy(st, db, buyer, p, o.fee, pct, CTXX);
    else sign(st, db, buyer, p, o.fee, viaClause ? "multa" : "transfer", pct);
    st._win = prev;
    const out = outId && db.players[outId];
    if (out && buyer.players.length > 5) toBench(st, db, buyer, out);
    checkRegion(st, db, buyer, CTXX); checkCore(st, db, buyer, CTXX);
    const txt = viaClause ? `${buyer.name} paga a multa rescisória de ${p.nick} (${money(o.fee)}) e o tira da ${seller.name}.` : `${buyer.name} compra ${p.nick} da ${seller.name} por ${money(o.fee)}.`;
    feed(st, viaClause ? "contrata" : "contrata", txt, { teams: [buyer.id, seller.id], pid: p.id, fee: o.fee });
    gmLog(st, seller, txt + (seller.players.length < 5 ? " Falta um titular: suba alguém do banco ou contrate antes da próxima semana." : ""), { pid: p.id, fee: o.fee });
    if (CTXX && o.fee >= 250000) CTXX.news(st, Math.min(st.week, SEM), txt, "transfer");
    // outras propostas pelo mesmo jogador caem
    for (const x of st.gm.inbox) if (x !== o && x.pid === p.id && x.status === "pendente") x.status = "jogador já vendido";
  }
  // Resposta do gestor: aceitar, recusar ou contrapropor (a IA aceita se couber no que ela está disposta a pagar).
  function gmRespond(st, db, offerId, action, counter, ctx) {
    CTXX = ctx;
    const o = (st.gm.inbox || []).find(x => x.id === offerId);
    if (!o || o.status !== "pendente") return { ok: false, msg: "Essa proposta não está mais aberta." };
    if (!inWindow(st)) return { ok: false, msg: "A proposta expirou." };
    const buyer = db.teams[o.from], seller = db.teams[o.to], p = db.players[o.pid];
    if (o.acad && (!p || p.acad !== o.to)) { o.status = "jogador já saiu"; return { ok: false, msg: "O jogador não está mais na academia." }; }
    if (!o.acad && (!p || p.team !== o.to)) { o.status = "jogador já saiu"; return { ok: false, msg: "O jogador não está mais na equipe." }; }
    const pct = gmPct(st, db);
    if (action === "recusar") { o.status = "recusada"; gmLog(st, seller, `${seller.name} recusa a proposta da ${buyer.name} por ${p.nick}.`, { pid: p.id }); return { ok: true, msg: `Proposta da ${buyer.name} recusada.` }; }
    if (action === "contra") {
      const want = Math.round(counter || 0);
      if (!(want > o.fee)) return { ok: false, msg: "A contraproposta precisa ser maior que a oferta." };
      if (want > o.maxPay || want > spendable(st, db, buyer)) { o.status = "desistiu"; gmLog(st, seller, `${buyer.name} desiste de ${p.nick} depois da contraproposta de ${money(want)}.`, { pid: p.id }); return { ok: false, msg: `${buyer.name} achou caro (${money(want)}) e desistiu de ${p.nick}.` }; }
      o.fee = want;
    }
    // o jogador decide se vai
    if (gmRng(st, seller, p)() >= o.ap) { o.status = "jogador recusou"; gmLog(st, seller, `${p.nick} não quis ir para a ${buyer.name}; fica na ${seller.name}.`, { pid: p.id }); return { ok: false, msg: `Acordo entre os clubes fechado em ${money(o.fee)}, mas ${p.nick} não quis ir para a ${buyer.name}.` }; }
    o.status = "aceita";
    if (gmExecute(st, db, o, pct, false) === false) return { ok: false, msg: capMsg(st, buyer, p) };
    return { ok: true, msg: `${p.nick} vendido para a ${buyer.name} por ${money(o.fee)}.${seller.players.length < 5 ? " Falta um titular: suba alguém do banco ou contrate." : ""}` };
  }
  // Na virada do semestre, o que ficou sem resposta expira.
  function gmExpire(st) { for (const o of (st.gm && st.gm.inbox) || []) if (o.status === "pendente") o.status = "expirou"; }

  // Aviso da semana 0 para a equipe gerida com elenco incompleto.
  const shortMsg = (t, n) => `${t.name}: seu elenco tem ${n} jogador${n === 1 ? "" : "es"}. Contrate na semana 0 ou um jogador de emergência entra quando a semana 1 começar.`;
  const GM = { shortMsg, saleOffers, sell: gmSell, incoming: gmIncoming, respond: gmRespond, expire: gmExpire, ensure: (st, db, t, ctx) => gmEmergency(st, db, t, gmPct(st, db), ctx), isManaged, inWindow, filter: gmFilter, offer: gmOffer, loan: gmLoan, lendOut: gmLendOut, renew: gmRenew, renewTerms: (st, db, tid, pid) => { st.gm = st.gm || {}; const t = db.teams[tid], p = db.players[pid]; if (!t || !p) return null; const T = playerTalk(st, db, t, p, gmPct(st, db), "renova"); return { ...T, sal: T.ask }; }, release: gmRelease, acadUp: (...a) => ACm().acadUp(...a), acadRelease: (...a) => ACm().acadRelease(...a), acadPull: (...a) => ACm().acadPull(...a), swap: gmSwap, setIgl: gmSetIgl, setRole: gmSetRole, transfer: gmTransfer, setTeam: gmSetTeam, chanceLabel };

  // ---------- Início ----------
  function init(st, db, ctx) {
    if (st.mkt) return;
    st.mkt = { feed: [], v: 1, disbanded: [], created: [] };
    const pct = rankPct(st, db, ctx);
    const r = E.rngFrom(hash(st.seedBase, "mkt-init"));
    const S = si(st);
    st.mkt.regionCount = {};
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t) continue;
      if (t.orgless === true) t.orgless = { since: S, from: null };   // marcada nos dados (data/teams.json) como sem organização
      t.bench = t.bench || []; t.core = [...t.players]; recruitOf(db, t); t.home = t.home || t.region;
      t.budget = round(targetBudget(pct[id] ?? 0.3, st, t) * (0.8 + r() * 0.4));
      t.spon = Math.round(sponsorOf(pct[id] ?? 0.3, st, t) * (0.85 + r() * 0.3));
      t.ledger = [];
      st.mkt.regionCount[t.region] = (st.mkt.regionCount[t.region] || 0) + 1;
      for (const pid of t.players) {
        const p = db.players[pid]; if (!p) continue;
        p.team = id; p.bench = false;
        const age = ageOf(st, p), maxK = age >= 33 ? 2 : age >= 30 ? 4 : 6; // contratos iniciais de 1 a 6 semestres, mais curtos para veteranos
        p.ct = { team: id, sal: salaryFor(st, db, p, t, pct), end: S + Math.floor(r() * maxK), since: S - 2 - Math.floor(r() * 4) };   // todos começam com 2 semestres ou mais no clube
        p.hist = p.hist || [];
      }
    }
    for (const id of st.teams) { const t = db.teams[id]; if (t) CH.initTeam(st, db, t, S); }
    // Agentes livres e jogadores de equipes que não estão no circuito
    for (const p of Object.values(db.players)) if (!p.team || (!st.teams.includes(p.team) && !(db.teams[p.team] && db.teams[p.team].active === false))) { p.team = null; p.ct = null; p.bench = false; p.faSince = S; p.hist = p.hist || []; }
    // Quem está numa equipe inativa fica guardado com ela (sem contrato) até ela entrar no circuito.
    feed(st, "info", `Mercado aberto: ${st.teams.length} equipes, ${Object.values(db.players).filter(p => !p.team).length} agentes livres.`);
  }

  // ---------- Regras de elenco ----------
  const hasRole = (db, ids, role) => ids.some(id => db.players[id] && db.players[id].role === role);
  const hasIgl = (db, ids) => ids.some(id => db.players[id] && db.players[id].igl);
  function fits(db, t, outId, cand) {
    // A troca mantém um IGL e no máximo um AWPer entre os titulares.
    const rest = t.players.filter(x => x !== outId);
    const out = db.players[outId];
    if (out && out.igl && !hasIgl(db, rest) && !cand.igl) return false;
    if (cand.role === "AWPer" && hasRole(db, rest, "AWPer")) return false;
    if (out && out.role === "AWPer" && cand.role !== "AWPer" && !hasRole(db, rest, "AWPer")) return false;
    return true;
  }
  function lockedTeams(st) {
    const s = new Set();
    // Elenco travado: torneio presencial em andamento, ou tier 1/RMR/Major desde o convite (inscrição fechada).
    for (const e of st.events) if ((e.status === "live" || (e.status === "invited" && RU.T(e).lock)) && RU.T(e).busy) e.teams.forEach(id => s.add(id));
    return s;
  }
  function checkCore(st, db, t, ctx) {
    const same = t.players.filter(id => (t.core || []).includes(id)).length;
    if (same <= 2) {
      const old = st.elo[t.id];
      if (old === RESET_ELO) { t.core = [...t.players]; return; }
      st.elo[t.id] = RESET_ELO; t.core = [...t.players]; t.resetSem = si(st); if (st.mkt.press) st.mkt.press[t.id] = 0; ctx.provisional(st, t.id, 16);
      feed(st, "reset", `${t.name} trocou 3 ou mais titulares: a força em jogo volta de ${old} para ${RESET_ELO} e o VRS recomeça para o elenco novo.`, { teams: [t.id] });
      ctx.news(st, Math.min(st.week, SEM), `${t.name} reformula o elenco e recomeça do zero no VRS.`, "rank");
    }
  }
  // Região de casa: fixa para cada organização (a do começo da temporada ou a da criação). A equipe sempre compete nela.
  function checkRegion(st, db, t, ctx) { if (!t.home) t.home = t.region; t.region = t.home; }
  // Estrangeiros entre os titulares: de fora da região de casa. Numa equipe asiática, a Ásia Central (KZ, UZ, KG, TJ, TM)
  // é sempre da casa. Russos contam como estrangeiros em equipe asiática.
  const CENTRAL_ASIA = new Set(["KZ", "UZ", "KG", "TJ", "TM"]);
  function foreignCount(db, t, ids = t.players) {
    const home = t.home || t.region, ps = ids.map(id => db.players[id]).filter(Boolean);
    const isHome = p => home === "Ásia" ? (CENTRAL_ASIA.has(p.country) || bigOf(p.country) === "Ásia") : bigOf(p.country) === home;
    return ps.filter(p => !isHome(p)).length;
  }
  // Trava de região (sem exceção): nenhuma mudança pode deixar 3+ estrangeiros entre os titulares,
  // nem aumentar o número de quem já estiver acima disso.
  // No cenário franquia (equipe com t.lg), vale o limite de imports da liga.
  // Franquia (st.fr) sem t.lg: erro de estado (CSLeague.stateErrors); a checagem segue pela trava de região.
  const regionOk = (db, t, after, st) => {
    if (t.lg) return LGm().importsOk(db, t, after);
    if (st && st.fr) LGm().stateError(t);
    const f = foreignCount(db, t, after); return f <= (t.maxf != null && !t.intl ? t.maxf : 2) || f < foreignCount(db, t); };
  // Reserva do empréstimo (task 27): o contrato do emprestado continua do dono, então a folha do dono segue contando o
  // salário dele enquanto ele joga fora (no máximo por contrato e com a vaga de designado, se ele passa do máximo numa
  // franquia com vaga). A volta nunca põe o dono acima do teto ou do máximo. Quem pegou emprestado conta o salário inteiro
  // pelo elenco dele, como antes. Índice dos emprestados por dono, refeito quando um empréstimo começa ou acaba.
  let LOANS = null;
  const loansDirty = () => { LOANS = null; };
  const loansOf = (db, tid) => {
    if (!LOANS || LOANS.db !== db) { const m = {}; for (const p of Object.values(db.players)) if (p.loan) (m[p.loan.from] = m[p.loan.from] || []).push(p.id); LOANS = { db, m }; }
    return LOANS.m[tid] || [];
  };
  function loanRes(st, db, t, dropIds = []) {
    const R = { v: 0, dp: false, pid: null };
    if (!st.fr || !t || !t.lg || !st.fr.lg[t.lg]) return R;
    const LG = LGm(), max = LG.maxSal(st, t), dpFree = t.slot && !LG.dpOf(db, t, dropIds);   // a vaga de designado só fica com o emprestado se ninguém do elenco a tem
    for (const id of loansOf(db, t.id)) {
      const p = db.players[id];
      if (!p || !p.loan || p.loan.from !== t.id || p.team === t.id || !p.ct || dropIds.includes(id)) continue;
      if (dpFree && p.ct.sal > max && !R.dp) { R.dp = true; R.pid = id; R.v += max; } else R.v += p.ct.sal;
    }
    return R;
  }
  // Folha que conta no teto com a reserva dos emprestados (capLoad mais loanRes).
  const capLoadR = (st, db, t, dropIds = []) => LGm().capLoad(st, db, t, dropIds) + loanRes(st, db, t, dropIds).v;
  // capOk com a reserva: a reserva soma na folha e, se ocupa a vaga de designado, ninguém mais passa do máximo.
  function capOkR(st, db, t, addSal, dropIds = []) {
    const LG = LGm(); if (!LG.capOk(st, db, t, addSal, dropIds)) return false;
    if (!st.fr || !t || !t.lg || !st.fr.lg[t.lg]) return true;
    const R = loanRes(st, db, t, dropIds); if (!R.v) return true;
    const max = LG.maxSal(st, t), add = addSal || 0;
    let count = add;
    if (add > max) { if (!t.slot || R.dp || LG.dpOf(db, t, dropIds)) return false; count = max; }
    return LG.capLoad(st, db, t, dropIds) + R.v + count <= LG.capOf(st, t.lg, t);
  }
  // Franquia: o salário de p na t (sal, ou o que ele pediria) cabe no teto da liga, sem os dropIds na folha.
  const capFits = (st, db, t, p, pct, dropIds, sal) => !st.fr || (!t.lg ? LGm().capOk(st, db, t, 0) : capOkR(st, db, t, sal != null ? sal : salaryFor(st, db, p, t, pct || st._pct || {}), dropIds));   // franquia sem t.lg: erro de estado (CSLeague.stateErrors)
  // Salário mínimo de uma oferta (CAP_MIN). Na franquia o jogador do cenário local gerado para a equipe ter 5 assina pela
  // oferta do time (frOffer); se ela não couber, pelo maior salário que cabe no teto, nunca abaixo de LOCAL_MIN. Exceção
  // de emergência: se nem LOCAL_MIN couber (folha já acima do teto), ele assina por LOCAL_MIN mesmo assim. O contrato
  // conta na folha e a equipe aparece acima do teto; ela só não soma outro salário enquanto estiver lá (capOk).
  const CAP_MIN = 1000, LOCAL_MIN = 500;
  const capLocal = (st, db, t, p) => {
    if (st.fr && !t.lg) LGm().stateError(t);
    if (!st.fr || !t.lg || !p.ct) return true;
    const LG = LGm(); if (capOkR(st, db, t, 0)) return true;
    const room = LG.capOf(st, t.lg, t) - capLoadR(st, db, t, [p.id]);
    p.ct.sal = Math.max(LOCAL_MIN, Math.min(p.ct.sal, Math.floor(room / 500) * 500)); LG.dpMark(st, db, t, p);
    return true;
  };
  // Renovação: segue o teto e o máximo por contrato como uma contratação (sem a exceção antiga de +20%). O designado
  // renova acima de 30% porque a vaga de designado continua dele.
  const renewOk = (st, db, t, p, sal) => capFits(st, db, t, p, null, [p.id], sal);
  // Contrato novo ou renovado: marca (ou desmarca) o designado.
  const renewMark = (st, db, t, p) => { if (st.fr && !t.lg) LGm().stateError(t); if (st.fr && t.lg) LGm().dpMark(st, db, t, p); };
  // Mensagem do teto: máximo por contrato (VPC, ou designado já ocupado) ou folha acima do teto.
  const capMsg = (st, t, p, sal, drop = []) => {
    const LG = LGm(), db = st.db, max = LG.maxSal(st, t), liga = LG.LEAGUES[t.lg].name, pool = LG.POOLS[LG.poolOf(t.lg, st)];
    if (sal != null && sal > max && db) {
      if (!t.slot) return `Teto salarial: no ${pool.name} o contrato máximo é ${money(max)} (${Math.round(100 * LG.VPC_MAX)}% do teto do pool), e ${p.nick} custaria ${money(sal)}.`;
      const d = LG.dpOf(db, t, drop);
      if (d) return `Teto salarial: só o designado pode ganhar mais de ${money(max)} (${Math.round(100 * LG.DP_SHARE)}% do teto da ${liga}), e a ${t.name} já tem o dela (${db.players[d].nick}).`;
      const R = loanRes(st, db, t, drop), q = R.dp && db.players[R.pid];
      if (q) return `Teto salarial: só o designado pode ganhar mais de ${money(max)} (${Math.round(100 * LG.DP_SHARE)}% do teto da ${liga}), e a vaga de designado da ${t.name} está reservada para ${q.nick}, emprestado à ${(db.teams[q.team] || {}).name || "outra equipe"}.`;
    }
    return `Teto salarial: com ${p.nick} a folha da ${t.name} passaria do teto ${t.slot ? `da ${liga}` : `do ${pool.name}`} (${money(LG.capOf(st, t.lg, t))}).`;
  };
  function release(st, db, p, why, ctxNote) {
    unlist(p);
    if (p.loan && why !== "fim") { loanBack(st, db, p); return; }
    const t = p.team && db.teams[p.team];
    if (t) {
      t.players = t.players.filter(x => x !== p.id); t.bench = (t.bench || []).filter(x => x !== p.id);
      if (p.ct && why === "dispensa") { const comp = round(p.ct.sal * 0.3 * semLeft(st, p)); if (comp > 0) ledger(st, t, -comp, `Rescisão de ${p.nick}`); }
    }
    hist(st, p, why, t ? t.id : null, null, 0);
    p.team = null; p.ct = null; p.bench = false; p.faSince = si(st);
  }
  // ---------- Venda (franquia) ----------
  // p.sale = { si, k }: k "gestor" (posto à venda pelo gestor) ou "excesso" (passou do limite do banco).
  function listSale(st, db, t, p, k) {
    if (p.sale) { if (k === "gestor") p.sale.k = k; return; }
    p.sale = { si: si(st), k };
    feed(st, "venda", `${t.name} põe ${p.nick} à venda.`, { teams: [t.id], pid: p.id });
  }
  const unlist = p => { delete p.sale; };
  const unlistExcess = p => { if (p.sale && p.sale.k === "excesso") delete p.sale; };
  const benchPlayers = (db, t) => (t.bench || []).map(x => db.players[x]).filter(Boolean);
  // Banco acima do limite: quem vale menos vai à venda até o excedente estar todo anunciado (afastado não se vende).
  function listExcess(st, db, t, pct) {
    let over = (t.bench || []).length - benchMax(st);
    if (over <= 0) return;
    const b = benchPlayers(db, t).filter(p => p.pause == null && !p.loan);
    over -= b.filter(p => p.sale).length;
    for (const p of b.filter(p => !p.sale).sort((x, y) => value(st, db, x, pct) - value(st, db, y, pct)).slice(0, Math.max(0, over))) listSale(st, db, t, p, "excesso");
  }
  const franTeams = (st, db) => st.teams.map(id => db.teams[id]).filter(t => t && t.lg && !t.disbanded && t.active !== false);
  // Abertura da janela: equipe da IA anuncia o excedente; a gerida só é avisada do prazo.
  function benchExcess(st, db, ctx) {
    if (!st.fr) return;
    if (ctx) CTXX = ctx;
    const pct = st._pct || rankPct(st, db, ctx);
    for (const t of franTeams(st, db)) {
      if (!overBench(st, t)) continue;
      if (isManaged(st, t.id)) gmLog(st, t, `O banco tem ${t.bench.length} jogadores e o limite é ${benchMax(st)}: venda ou dispense até o fim da semana 0, senão alguém sai.`);
      else listExcess(st, db, t, pct);
    }
  }
  // Janela: as equipes da IA vendem quem está anunciado nelas, com 10% de desconto. Devolve quantas vendas saíram.
  function saleWindow(st, db, pct, ctx) {
    if (!st.fr) return 0;
    if (ctx) CTXX = ctx;
    const listed = [];
    for (const t of franTeams(st, db)) {
      if (isManaged(st, t.id)) continue;
      // Banco de volta ao limite: o anúncio por excesso cai.
      if (!overBench(st, t)) for (const p of benchPlayers(db, t)) unlistExcess(p);
      else listExcess(st, db, t, pct);
      for (const id of [...t.players, ...(t.bench || [])]) { const p = db.players[id]; if (p && p.sale && !p.loan && p.pause == null) listed.push([t, p]); }
    }
    const locked = lockedTeams(st);
    let n = 0;
    for (const [t, p] of listed) {
      if (p.team !== t.id || !p.sale) continue;
      const fee = round(value(st, db, p, pct) * (1 - SALE_OFF), 5000);
      const best = findBuyer(st, db, t, p, fee, pct, locked); if (!best) continue;
      const { b, out } = best, starter = t.players.includes(p.id), role = p.role;
      toBench(st, db, b, out);
      sign(st, db, b, p, fee, "compra", pct, t.id);
      const txt = `${b.name} compra ${p.nick}, posto à venda pela ${t.name}, por ${money(fee)}.`;
      feed(st, "venda", txt, { teams: [t.id, b.id], pid: p.id, fee });
      if (ctx && fee >= 250000) ctx.news(st, Math.min(st.week, SEM), txt, "transfer");
      checkRegion(st, db, b, ctx); checkCore(st, db, b, ctx);
      if (starter) fillGap(st, db, t, pct, ctx, role);
      checkRegion(st, db, t, ctx); checkCore(st, db, t, ctx);
      n++;
    }
    return n;
  }
  // Prazo com proposta sem resposta: a melhor que ainda dá para cumprir é aceita no lugar da dispensa (o jogador vai,
  // porque a outra saída é a rua). O comprador precisa ainda ter o dinheiro e lugar para ele.
  function sellAtDeadline(st, db, t, players, pct) {
    const offers = ((st.gm && st.gm.inbox) || []).filter(o => o.to === t.id && o.status === "pendente" && players.some(p => p.id === o.pid && !p.loan))
      .sort((a, b) => b.fee - a.fee || b.ap - a.ap);
    for (const o of offers) {
      const b = db.teams[o.from], p = db.players[o.pid];
      if (!b || b.disbanded || isManaged(st, b.id) || o.fee > spendable(st, db, b)) continue;
      const room = b.players.length < 5 || b.players.some(x => fits(db, b, x, p) && regionOk(db, b, [...b.players.filter(y => y !== x), p.id], st));
      if (!room || gmExecute(st, db, o, pct, false) === false) continue;
      o.status = "aceita";
      gmLog(st, t, `Sem resposta até o fim da pré-temporada, a proposta da ${b.name} por ${p.nick} (${money(o.fee)}) é aceita automaticamente.`, { pid: p.id, fee: o.fee });
      return true;
    }
    return false;
  }
  // Fim da semana 0: quem ainda passa do limite dispensa (com a rescisão de sempre) os anunciados, do menor valor ao
  // maior. Sem anunciado, sai o de maior salário (a gerida em que o gestor não agiu).
  function saleDeadline(st, db, ctx) {
    if (!st.fr) return;
    if (ctx) CTXX = ctx;
    const pct = st._pct || rankPct(st, db, ctx);
    // Duas passadas: um emprestado dispensado volta para o banco do dono, que pode já ter passado.
    for (const t of [...franTeams(st, db), ...franTeams(st, db)]) {
      const gm = isManaged(st, t.id);
      if (overBench(st, t) && !gm) listExcess(st, db, t, pct);
      while (overBench(st, t)) {
        // Afastado não sai; emprestado só se não houver outro (ele voltaria para o dono).
        const all = benchPlayers(db, t).filter(p => p.pause == null), own = all.filter(p => !p.loan), b = own.length ? own : all;
        if (!b.length) break;
        if (gm && sellAtDeadline(st, db, t, b, pct)) continue;
        let p = b.filter(x => x.sale).sort((x, y) => value(st, db, x, pct) - value(st, db, y, pct))[0];
        if (!p) { p = b.sort((x, y) => ((y.ct && y.ct.sal) || 0) - ((x.ct && x.ct.sal) || 0))[0]; if (!p.loan) listSale(st, db, t, p, "excesso"); }
        const txt = `${t.name} dispensa ${p.nick}: o banco passou do limite e o prazo da pré-temporada acabou.`;
        if (gm) gmLog(st, t, txt, { pid: p.id }); else feed(st, "dispensa", txt, { teams: [t.id], pid: p.id });
        release(st, db, p, "dispensa");
      }
      if (!gm) for (const p of benchPlayers(db, t)) unlistExcess(p);
    }
  }
  function toBench(st, db, t, p) {
    t.players = t.players.filter(x => x !== p.id);
    t.bench = t.bench || [];
    if (!t.bench.includes(p.id)) t.bench.push(p.id);
    p.bench = true; p.benchSince = si(st);
    hist(st, p, "banco", t.id, t.id, 0);
    if (t.bench.length > benchMax(st)) {
      // Franquia: ninguém sai na hora; o excedente vai à venda e o prazo é o fim da semana 0.
      if (st.fr) {
        if (p.pause == null && !p.loan) listSale(st, db, t, p, "excesso"); else listExcess(st, db, t, st._pct || rankPct(st, db, CTXX));
        return;
      }
      // Banco cheio: dispensa quem vale menos.
      const pct = st._pct || {};
      const worst = [...t.bench].filter(x => !(db.players[x] && db.players[x].pause != null)).sort((a, b) => value(st, db, db.players[a], pct) - value(st, db, db.players[b], pct))[0];
      const w = worst && db.players[worst];
      if (w) { feed(st, "dispensa", `${t.name} dispensa ${w.nick} para abrir espaço no banco.`, { teams: [t.id], pid: w.id }); release(st, db, w, "dispensa"); }
    }
  }
  // Auditoria do teto (só para testes e medições: desligada, não faz nada). Com capAudit(lista), cada contrato novo,
  // renovado ou emprestado numa equipe da franquia vira um registro com a folha (capLoad) antes dele, o teto, o máximo
  // por contrato e o salário final (lido quando o próximo contrato começa ou em capAuditFlush). trace: as funções que
  // chamaram, para achar o caminho.
  let AUDIT = null, PEND = null;
  function capAudit(list) { capAuditFlush(); AUDIT = list || null; }
  function capAuditStart(st, db, t, p, kind) {
    if (!AUDIT) return;
    capAuditFlush();
    if (!st.fr || !t || !t.lg || !st.fr.lg[t.lg]) return;
    const LG = LGm(), trace = (new Error().stack || "").split("\n").slice(2, 9).map(l => (l.match(/at (?:Object\.)?([\w$.]+) \(/) || [])[1]).filter(Boolean);
    PEND = { st, db, t, p, kind, trace, pre: capLoadR(st, db, t, [p.id]), cap: LG.capOf(st, t.lg, t), max: LG.maxSal(st, t), dp0: !!LG.dpOf(db, t, [p.id]) || loanRes(st, db, t, [p.id]).dp,
      n0: t.players.filter(x => x !== p.id).length, nb0: (t.bench || []).filter(x => x !== p.id).length, y: st.year, s: st.sem, w: st.week,
      from: p.team && p.team !== t.id && db.teams[p.team] ? (db.teams[p.team].lg || null) : null };
  }
  // Contrato do registro pendente (o objeto, que quem chamou ainda pode ajustar): sign e renovações chamam depois de criar.
  const capAuditCt = p => { if (PEND && PEND.p === p) PEND.ct = p.ct; };
  // Quem saiu da equipe antes do flush (gone) também fica registrado, com o salário do contrato que assinou.
  function capAuditFlush() {
    const x = PEND; PEND = null;
    if (!x || !AUDIT) return;
    const gone = x.p.team !== x.t.id, ct = x.ct || (!gone && x.p.ct);
    if (!ct) return;
    const sal = ct.sal, dpOk = x.t.slot && !x.dp0, count = sal > x.max ? (dpOk ? x.max : Infinity) : sal;
    const h = x.p.hist || [], gen = !!(h[0] && h[0].k === "surge" && h[0].y === x.y && h[0].s === x.s);
    AUDIT.push({ y: x.y, s: x.s, w: x.w, tid: x.t.id, lg: x.t.lg, slot: !!x.t.slot, pid: x.p.id, kind: x.kind, trace: x.trace, sal, pre: x.pre, cap: x.cap, max: x.max,
      overCap: x.pre + (count === Infinity ? sal : count) > x.cap, overMax: sal > x.max && !dpOk, emerg: sal <= LOCAL_MIN && x.n0 < 5 && gen, gen, n0: x.n0, nb0: x.nb0, bench: !gone && !!x.p.bench, dp: !!ct.dp, ovr: E.ovr(x.p), cc: x.p.country, from: x.from, gone, end: ct.end, until: x.p.loan ? x.p.loan.until : null });
  }
  function sign(st, db, t, p, fee, kind, pct, from, fixedLen) {
    const old = p.team && db.teams[p.team];
    (st._roleCheck = st._roleCheck || {})[t.id] = 1;
    if (old) { old.players = old.players.filter(x => x !== p.id); old.bench = (old.bench || []).filter(x => x !== p.id); }
    // 2 a 10 semestres (mais curtos são mais comuns); veteranos assinam por menos tempo
    const age = ageOf(st, p), maxLen = age >= 32 ? 3 : age >= 29 ? 5 : 10;
    const len = fixedLen != null ? fixedLen : 2 + Math.floor(((st._r || E.rngFrom(hash(st.seedBase, si(st), st.week, p.id)))() ** 1.3) * (maxLen - 1));
    capAuditStart(st, db, t, p, kind);
    if (p.acad) { const o = db.teams[p.acad]; if (o && o.acad) o.acad.ids = o.acad.ids.filter(x => x !== p.id); delete p.acad; delete p.asal; }   // franquia: saiu da academia
    delete p.yl;
    p.team = t.id; p.bench = false; delete p.benchSince; delete p.faSince; delete p.exTeam; delete p.capFill; unlist(p);
    // Na janela de fim de semestre o contrato começa a contar no semestre seguinte.
    const base = forNext(st) ? si(st) + 1 : si(st);
    p.ct = { team: t.id, sal: salaryFor(st, db, p, t, pct), end: base + len - 1, since: base }; capAuditCt(p);
    if (st.fr) renewMark(st, db, t, p);   // franquia: designado se o contrato passa do máximo
    // Franquia: quem estouraria o limite de imports entre os titulares assina para o banco.
    if (t.lg && t.players.length < 5 && !regionOk(db, t, [...t.players, p.id], st)) {
      t.bench = [...(t.bench || []).filter(x => x !== p.id), p.id]; p.bench = true; p.benchSince = si(st);
      if (overBench(st, t) && !isManaged(st, t.id) && !p.loan) listSale(st, db, t, p, "excesso");
    }
    else t.players.push(p.id);
    if (fee > 0) { ledger(st, t, -fee, `Compra de ${p.nick}`); if (t.tb != null) t.tb = Math.max(0, t.tb - fee); if (old) { ledger(st, old, fee, `Venda de ${p.nick}`); if (old.tb != null) old.tb += Math.round(fee * 0.5); } }
    t.signed = t.signed || {}; t.signed[si(st)] = (t.signed[si(st)] || 0) + 1;
    const rum = old && st.mkt && (st.mkt.rum || []).find(x => x.t === t.id && x.pid === p.id && !x.done);
    if (rum) { rum.done = 1; if (CTXX && CTXX.news) CTXX.news(st, Math.min(st.week, SEM), `Rumor confirmado: ${p.nick} é da ${t.name}.`, "transfer"); }
    hist(st, p, kind, from || (old ? old.id : null), t.id, fee);
    return len;
  }

  // ---------- Disposição do jogador ----------
  // Seletividade: o jogador não vai para uma equipe cujos titulares sejam, em média, bem piores que ele. A tolerância
  // cresce para craques (todo elenco fica abaixo deles), com o tempo parado como livre, com a idade e para quem é muito
  // jovem. Equipes do top 20% do ranking nunca são recusadas por isso.
  function levelGap(db, p, t) {
    const o = t.players.filter(x => x !== p.id).map(x => db.players[x]).filter(Boolean).map(x => E.ovr(x));
    return o.length ? E.ovr(p) - o.reduce((a, b) => a + b, 0) / o.length : 0;
  }
  function levelTol(st, p) {
    const age = ageOf(st, p), fa = !p.team && p.faSince != null ? Math.max(0, si(st) - p.faSince) : 0;
    return 6 + Math.max(0, E.ovr(p) - 85) * 0.8 + fa * 1.5 + (age >= 34 ? 4 : age >= 31 ? 2 : 0) + (age <= 19 ? 2 : 0);
  }
  const levelOver = (st, db, p, t, pct) => (pct && (pct[t.id] ?? 0) >= 0.8) ? -99 : levelGap(db, p, t) - levelTol(st, p);
  const tooGood = (st, db, p, t, pct) => levelOver(st, db, p, t, pct) > 0;
  function accepts(st, db, p, t, pct, r, bonus = 0) { return r() < acceptP(st, db, p, t, pct, bonus); }
  // Chance de o jogador topar ir para a equipe (a equipe consegue estimar isso antes de montar a lista).
  function acceptP(st, db, p, t, pct, bonus = 0) {
    const cur = p.team && !p.bench ? (pct[p.team] ?? 0.3) : p.team ? 0.15 : 0.05;
    const dest = pct[t.id] ?? 0.3;
    const curSal = p.ct ? p.ct.sal : 0, newSal = salaryFor(st, db, p, t, pct);
    const raise = curSal ? newSal / curSal : 1.5;
    let a = 0.55 + (dest - cur) * 1.3 + clamp(raise - 1, -0.5, 1) * 0.5, dpTol = 0;
    // Franquia: pesa a oferta contra o salário justo (só pelo nível), um pouco o aumento sobre o atual, a vaga de designado
    // (paga acima de 30% do teto) e a vaga de titular; a força do time entra com peso menor (0,5 em vez de 1,3). Pela vaga
    // de designado o craque tolera um elenco mais fraco (dpTol).
    if (st.fr && t.lg && st.fr.lg[t.lg]) {
      const dp = t.slot && newSal > LGm().maxSal(st, t);
      a = 0.5 + (dest - cur) * 0.5 + clamp(newSal * homeK(st, p, t) / fairSal(st, p) - 1, -0.6, 0.6) + (curSal ? clamp(raise - 1, -0.5, 0.5) * 0.3 : 0) + (dp ? 0.1 : 0) + (t.players.filter(x => x !== p.id).length < 5 ? 0.05 : 0);
      if (dp) dpTol = DP_TOL;
    }
    if (p.team && !p.bench && p.team !== t.id && dest - cur < 0.15) a -= 0.2;   // titular não troca de equipe por uma do mesmo nível
    if (p.team && !p.bench && p.team !== t.id) a -= 0.25 * hotOf(st, p.team);   // quem está ganhando quer ficar
    const shut = 1 - openAvg(st);
    if (bigOf(p.country) !== t.region) a -= 0.18 + 0.25 * shut;              // mudar de continente pesa
    const cul = culture(db, t.players); if (cul.n >= 3 && langOf(p.country) !== cul.lang && (shut || langOf(p.country) !== "en")) a -= 0.1 + 0.2 * shut; // idioma diferente do grupo
    if (!p.team) a += 0.2;                                    // livre quer jogar
    if (p.team && p.team !== t.id && db.teams[p.team] && db.teams[p.team].orgless && !t.orgless) a += 0.25;   // sai da equipe sem organização
    if (p.bench) a += 0.25;
    if (p.wantsOut && p.team !== t.id) a += 0.2;              // pediu para sair: topa mais fácil
    if (p.team && !p.bench && p.team !== t.id && tenure(st, p) < MIN_STAY) a -= 0.2;   // acabou de chegar: quer ficar
    const lo = levelOver(st, db, p, t, pct) - dpTol;
    if (lo > 0) return 0.02;                                  // equipe fraca demais para ele: não aceita, nem por dinheiro
    if (lo > -3) a -= 0.15 * (lo + 3);
    return clamp(a + bonus, 0.04, 0.97);
  }

  // ---------- Permanência ----------
  // Jogador fica pelo menos um semestre inteiro numa equipe. Antes disso só sai se estiver jogando muito mal
  // (a própria equipe tira) ou se chegar uma proposta irrecusável: equipe muito acima ou muito mais dinheiro.
  // Roster lock de 1 semestre: quem chega precisa jogar um semestre inteiro pela equipe. Nas janelas (depois do
  // Major e na virada) conta o semestre que vem, então quem jogou o semestre todo já pode sair nela.
  const MIN_STAY = 1;
  const tenure = (st, p) => p.loan ? -9 : p.ct && p.ct.since != null ? (forNext(st) ? si(st) + 1 : si(st)) - p.ct.since : 9;   // emprestado não sai
  function poorForm(st, p) { const sr = seasonRating(st, p.id); return !!(sr && sr.maps >= 25 && sr.r < 0.92); }
  function irresistible(st, db, t, c, pct) {
    if (c.loan) return null;
    if (hash(st.seedBase, si(st), t.id, c.id, "irr") % 2) return null;   // metade das vezes o clube nem abre conversa
    const cur = pct[c.team] ?? 0.3, dest = pct[t.id] ?? 0.3;
    if (dest - cur >= 0.4) return "nivel";
    if (dest >= cur + 0.15 && spendable(st, db, t) >= value(st, db, c, pct) * 3) return "dinheiro";
    return null;
  }

  // ---------- Reposição obrigatória (equipe ficou com 4) ----------
  // Usa a mesma busca do reforço (pode comprar de outro clube); se nada der certo, sobe alguém do banco ou fecha com um livre.
  function fillGap(st, db, t, pct, ctx, outRole, depth = 0) {
    // Equipe gerida: na janela (semana 27 e semana 0) quem contrata é o gestor; a emergência só fora dela.
    if (isManaged(st, t.id)) return inWindow(st) ? undefined : gmEmergency(st, db, t, pct, ctx);
    // Franquia, janela da semana 27 (fim de contrato, aposentadoria, venda): o buraco fica para o mercado livre da
    // semana 0 (preMarket), onde os livres escolhem entre as propostas; depois dele vem o fillTeam.
    if (st.fr && st.week > SEM) return;
    // Franquia, fora da janela: sem ninguém no banco, o jovem da academia vem antes do livre.
    if (!acWin(st) && acOn(st)) while (t.players.length < 5 && !(t.bench || []).some(id => db.players[id] && !db.players[id].pause && regionOk(db, t, [...t.players, id], st)) && ACm().emergency(st, db, t, pct, ctx));
    if (t.players.length >= 5) { checkRegion(st, db, t, ctx); checkCore(st, db, t, ctx); return; }
    let guard = 0;
    const locked = lockedTeams(st), r = st._r || E.rngFrom(hash(st.seedBase, st.year, st.sem, st.week, t.id, "gap"));
    if (!hasIgl(db, t.players)) iglCheck(st, db, t, pct, locked);
    while (t.players.length < 5 && guard++ < 10) search(st, db, t, pct, locked, ctx, r, { role: outRole, depth, relax: guard > 2 });   // 10: com a parede do perfil, as duas primeiras podem vir vazias
    if (st.scene && t.players.length < 5) localFill(st, db, t, pct);
    checkRegion(st, db, t, ctx); checkCore(st, db, t, ctx);
  }
  // Sem IGL: se o melhor IGL que a equipe consegue trazer é bem pior que as outras opções, um titular com boa liderança
  // assume a call e a equipe contrata pela habilidade.
  function iglCheck(st, db, t, pct, locked) {
    const cap = spendable(st, db, t), S = si(st);
    const ok = c => !c.ret && c.team !== t.id && (!c.team ? isFree(st, c) : (st._win && !isManaged(st, c.team) && (db.teams[c.team] || {}).active !== false && (c.bench || !locked.has(c.team)) && tenure(st, c) >= MIN_STAY && askPrice(st, db, c, pct) <= cap));
    const u = c => evalFor(st, t, c) + recruitFit(db, t, c);
    let bi = -9, bo = -9;
    for (const c of Object.values(db.players)) { if (!ok(c)) continue; const v = u(c); if (c.igl) bi = Math.max(bi, v); else bo = Math.max(bo, v); }
    const leader = t.players.map(id => db.players[id]).filter(Boolean).sort((a, b) => (b.attrs.leadership || 0) - (a.attrs.leadership || 0))[0];
    if (!leader || (leader.attrs.leadership || 0) < 60 || bi >= bo - 0.08) return false;
    leader.igl = true; leader.iglSince = si(st);
    feed(st, "banco", `${leader.nick} assume a liderança in-game da ${t.name}; a equipe vai ao mercado atrás do melhor jogador, não de um IGL.`, { teams: [t.id], pid: leader.id });
    hist(st, leader, "igl", t.id, t.id, 0);
    return true;
  }
  function gapFallback(st, db, t, pct, ctx, okRole0, log, allowLocal) {
    const okRole = c => okRole0(c) && regionOk(db, t, [...t.players, c.id], st);
    const benchC = (t.bench || []).map(id => db.players[id]).filter(c => c && !c.pause && okRole(c)).sort((a, b) => evalFor(st, t, b) - evalFor(st, t, a))[0];
    if (benchC) {
      t.bench = t.bench.filter(x => x !== benchC.id); t.players.push(benchC.id); benchC.bench = false; delete benchC.benchSince; unlistExcess(benchC);
      hist(st, benchC, "promovido", t.id, t.id, 0);
      feed(st, "banco", `${t.name} sobe ${benchC.nick} do banco para os titulares${log && log.tries ? ` depois de ${log.tries} ${log.tries > 1 ? "tentativas" : "tentativa"} no mercado` : ""}.`, { teams: [t.id], pid: benchC.id });
      if (log) log.res = { pid: benchC.id, how: "banco" };
      return true;
    }
    const fas = Object.values(db.players).filter(c => isFree(st, c) && okRole(c) && capFits(st, db, t, c, pct) && !(c.exTeam && c.exTeam.id === t.id && si(st) <= c.exTeam.until) && !tooGood(st, db, c, t, pct));
    const pick = fas.map(c => ({ c, u: evalFor(st, t, c) + 0.3 * Math.max(0, projScore(st, c) - evalFor(st, t, c)) * youthOf(t) + (bigOf(c.country) === t.region ? 0.08 : 0) + recruitFit(db, t, c) * 1.3 - (salaryFor(st, db, c, t, pct) > (t.budget || 0) * 0.2 ? 0.2 : 0) }))
      .sort((a, b) => b.u - a.u)[0];
    if (!pick && !allowLocal) return false;
    if (!pick) {
      // Ninguém da região disponível (nem afrouxando função e IGL): surge um jogador do cenário local para ocupar a vaga.
      // Franquia: o jogador do cenário local é residente da liga da equipe.
      const cc0 = localCC(db, t, t.lg || st.scene ? t.country || homeCountry(db, t) || null : null), lcc = t.lg ? LGm().homeCC(t.lg, cc0) : cc0;
      const p = scouted(st, Y.replacement(st, db, COUNTRIES, t.home || t.region, lcc, `${st.seedBase}|${st.year}|${st.sem}|${st.week}|local|${t.id}|${t.players.length}`, { means: regionMeans(st, db), force: !!st.scene || !!t.lg || !!lcc }));
      p.born -= 3; p.faSince = si(st); p.hist = [{ y: st.year, s: st.sem, w: Math.min(st.week, SEM), k: "surge", from: null, to: null, fee: 0 }];
      sign(st, db, t, p, 0, "livre", pct); capLocal(st, db, t, p);
      feed(st, "livre", `${t.name} não acha ninguém da região no mercado e traz ${p.nick} (${p.country}, ${ageOf(st, p)} anos), do cenário local, para fechar o elenco.`, { teams: [t.id], pid: p.id });
      if (log) log.res = { pid: p.id, how: "fora" };
      return true;
    }
    const len = sign(st, db, t, pick.c, 0, "livre", pct);
    const young = ageOf(st, pick.c) <= 20 && (pick.c.pa || 0) >= E.ovr(pick.c) + 5;
    feed(st, "livre", `${t.name} contrata o agente livre ${pick.c.nick} (${len} semestres, ${money(pick.c.ct.sal)} por semestre) para fechar o elenco${log && log.tries ? `, depois de ${log.tries} ${log.tries > 1 ? "alvos" : "alvo"} da lista não darem certo` : ""}${young ? ". É uma aposta no potencial" : ""}.`, { teams: [t.id], pid: pick.c.id });
    if (log) log.res = { pid: pick.c.id, how: young ? "aposta" : "fora" };
    return true;
  }

  // ---------- Perfil de base e projeção ----------
  // Algumas organizações apostam em jovens e trocam pensando no potencial (como a MOUZ); outras só querem resultado já.
  const YOUTH_ORGS = { MOUZ: 0.95, SPR: 0.9, NAVI: 0.75, BIG: 0.75, AST: 0.6, VP: 0.6, SAW: 0.55, paiN: 0.55, HER: 0.55, FUR: 0.5, MGLZ: 0.5, TL: 0.5, NIP: 0.5, VIT: 0.45, LOUD: 0.4, EF: 0.35, G2: 0.3, FLC: 0.2, FaZe: 0.1 };
  function youthOf(t) {
    if (t.youth == null) t.youth = YOUTH_ORGS[t.tag] ?? Math.round((0.1 + (hash(t.name, "youth") % 100) / 100 * 0.6) * 100) / 100;
    return t.youth;
  }
  // OVR esperado daqui a uns dois anos, pelo potencial que os olheiros enxergam (as estrelas) e pela idade.
  function projOvr(st, p) {
    const o = E.ovr(p), age = ageOf(st, p);
    if (age >= 30) return o - Math.min(4, (age - 29) * 0.8);
    // horizonte de uns dois anos
    const f = age <= 18 ? 0.8 : age === 19 ? 0.7 : age === 20 ? 0.6 : age === 21 ? 0.45 : age === 22 ? 0.3 : age === 23 ? 0.15 : 0;
    return o + Math.max(0, (p.pa || o) - o) * f;
  }
  const projScore = (st, p) => 1 + (projOvr(st, p) - 78) * 0.012;

  // ---------- Olho da equipe ----------
  // A equipe não decide só pelo rating. Os olheiros e a comissão enxergam a habilidade real (o OVR) e o peso de quem
  // não aparece no rating: o IGL e o suporte. Quanto melhor o departamento de análise, mais a avaliação se apoia
  // no que eles veem e menos nos números; quanto pior, mais ruído na leitura.
  const SCOUT_ORGS = { NAVI: 0.9, VIT: 0.9, MOUZ: 0.85, SPR: 0.85, FUR: 0.75, AST: 0.75, G2: 0.7, FaZe: 0.65, FLC: 0.6, MGLZ: 0.7, HER: 0.65, TL: 0.6, paiN: 0.6 };
  function scoutOf(t) {
    if (t.scout == null) t.scout = SCOUT_ORGS[t.tag] ?? Math.round((0.25 + (hash(t.name, "scout") % 100) / 100 * 0.5) * 100) / 100;
    return t.scout;
  }
  function evalFor(st, t, p, heavy) {
    const sc = scoutOf(t);
    const truth = 1 + (E.ovr(p) - 78) * 0.012;
    const kT = 0.3 + 0.45 * sc;                                   // quanto confia no que vê em vez do rating
    let v = truth * kT + score(st, p, heavy) * (1 - kT);
    if (p.igl) v += clamp(((p.attrs.leadership || 70) - 70) * 0.0015, -0.01, 0.04);   // liderança não entra no rating
    if (p.role === "Suporte") v += 0.015;
    const n = (hash(st.seedBase, st.year, t.id, p.id, "eye") % 1000) / 1000 - 0.5;   // ruído de leitura, fixo no ano
    return v + n * 0.05 * (1 - sc);
  }

  // ---------- Tentativa de reforço ----------
  function tryUpgrade(st, db, t, pct, locked, ctx, r, offseason) {
    if (t.players.length < 5) return;
    // Equipe com 3+ estrangeiros (de antes da trava) procura trocar o estrangeiro mais fraco por alguém da região.
    if (foreignCount(db, t) > 2) {
      const fs = t.players.map(id => db.players[id]).filter(p => p && foreignCount(db, t, t.players.filter(x => x !== p.id)) < foreignCount(db, t))
        .sort((a, b) => evalFor(st, t, a) - evalFor(st, t, b));
      if (fs[0] && search(st, db, t, pct, locked, ctx, r, { outId: fs[0].id, fix: true, offseason })) return true;
    }
    const changes = t.players.filter(id => !(t.core || []).includes(id)).length;
    const press = pressOf(st, t.id), hot = hotOf(st, t.id);
    // elenco vencedor: quase nunca mexe, só por um ganho bem maior e no máximo uma contratação por semestre
    if (hot && r() < 0.75 * hot) return;
    if (hot >= 0.5 && ((t.signed || {})[si(st)] || 0) >= 1) return;
    // evita a terceira troca, que zera o ranking; equipe muito pressionada aceita recomeçar
    if (changes >= 2 && !(press >= 1.5 && r() < 0.35) && !(press >= 0.8 && r() < 0.1)) return;
    const sigs = (t.signed || {})[si(st)] || 0;
    if (sigs >= (offseason ? 3 : 2) + (press >= 1.5 ? 1 : 0)) return;
    const sc = id => evalFor(st, t, db.players[id], press >= 0.8);
    // Peso do futuro na decisão: depende do perfil da organização e cresce quando ela precisa de mudança.
    const y = youthOf(t), fw = Math.min(0.6, 0.45 * y + (press >= 0.8 ? 0.15 * y : 0));
    // Quem sai: o mais fraco olhando agora e daqui a dois anos (um veterano em queda pode sair antes do pior de hoje).
    const val = id => (1 - fw) * sc(id) + fw * projScore(st, db.players[id]);
    const order = [...t.players].sort((a, b) => val(a) - val(b));
    // Quem ainda não jogou um semestre inteiro só perde a vaga se estiver jogando muito mal.
    const outId = order.slice(0, 2).find(id => tenure(st, db.players[id]) >= MIN_STAY || poorForm(st, db.players[id]));
    if (!outId) return;
    return search(st, db, t, pct, locked, ctx, r, { outId, fw, offseason, thrAdd: 0.08 * hot });
  }

  // ---------- Busca no mercado ----------
  // 1. Filtro: a equipe olha o mercado inteiro (outros clubes, banco, livres) com o que precisa: função, perfil de
  //    contratação, dinheiro disponível e um ganho mínimo sobre quem sai (ou sobre o melhor livre, quando a vaga está aberta).
  // 2. Lista: os melhores do filtro, até 12. Seleção: os primeiros n (3 a 6, conforme análise de desempenho e caixa).
  // 3. Testa a seleção em ordem. Se todos falharem, tenta os próximos da lista; com a vaga aberta, a última opção é
  //    alguém de fora da lista (banco, livre ou aposta num jovem).
  function search(st, db, t, pct, locked, ctx, r, o) {
    const S = si(st), out = o.outId ? db.players[o.outId] : null, gap = !out, depth = o.depth || 0;
    const press = pressOf(st, t.id), y = youthOf(t), fw = o.fw ?? Math.min(0.6, 0.45 * y), heavy = press >= 0.8;
    const needIgl = gap && !o.relax && !o.noIgl && !hasIgl(db, t.players);
    const needAwp = gap && !o.relax && o.role === "AWPer" && !hasRole(db, t.players, "AWPer");
    const okGap = c => (c.role !== "AWPer" || !hasRole(db, t.players, "AWPer")) && (!needIgl || c.igl) && (!needAwp || c.role === "AWPer");
    const S0 = c => !(c.exTeam && c.exTeam.id === t.id && S <= c.exTeam.until);
    let refSc, refFut;
    if (out) { refSc = evalFor(st, t, out, heavy); refFut = projScore(st, out); }
    else { const fa = Object.values(db.players).filter(c => isFree(st, c) && S0(c) && okGap(c)).map(c => evalFor(st, t, c)); refSc = fa.length ? Math.max(...fa) : 0.85; refFut = refSc; }
    const thr = 0.05 - 0.012 * Math.min(press, 1.5) + (o.thrAdd || 0);
    const cap = spendable(st, db, t);
    const cands = [], acW = acOn(st) && !!t.acad && acWin(st);
    const consider = c => {
      // Academia (só na janela e para equipe com vaga): o jovem da casa sem taxa; o de outra academia da IA, pagando.
      const ay = acW && isYouth(st, c), home = ay && c.acad === t.id;
      if (ay && !home && isManaged(st, c.acad)) return null;
      if (c.ret || (c.team === t.id && !c.bench) || (!c.team && !ay && !isFree(st, c))) return null;
      if (c.team && (db.teams[c.team] || {}).active === false) return null;   // elenco de org parada (fila) não se vende
      const own = home || c.team === t.id, contracted = !!c.team && !own;
      const forSale = contracted && (!!c.sale || (db.teams[c.team].forSale && db.teams[c.team].forSale.pid === c.id));
      if (contracted && !st._win && !forSale) return null;           // durante o semestre: só livres, banco e quem está à venda; compras só na troca de semestre
      if (t.rebuild && S <= t.rebuild.until && !own && E.ovr(c) > t.rebuild.max && ageOf(st, c) > 20) return null;   // em reconstrução: elenco mais barato
      if (contracted && (c.loan || isManaged(st, c.team))) return null;   // emprestado não se compra; a IA não mexe em jogadores das equipes geridas
      if (contracted && (depth >= 2 || (depth === 1 && (pct[t.id] ?? 0) < 0.67) || (!c.bench && locked.has(c.team)))) return null;   // efeito dominó limitado: quem vendeu só compra se for equipe grande; o próximo da cadeia usa banco e livres
      if (contracted && c.ct && c.ct.since >= S) return null;      // acabou de assinar
      if (gap ? !okGap(c) : !fits(db, t, o.outId, c)) return null;
      if (!S0(c)) return null;                                      // acabou de sair daqui
      const afterIds = gap ? [...t.players, c.id] : [...t.players.filter(x => x !== o.outId), c.id];
      const star = starMove(st, db, t, c, pct);
      if (!star && !o.fix && langWall(st, db, t, c)) return null;   // fora do perfil (a regularização de estrangeiros passa)
      if (!regionOk(db, t, afterIds, st) && !(star && t.maxf === 0 && foreignCount(db, t, afterIds) <= 1)) return null;   // trava de região (estrela: até 1 de fora)
      if (!capFits(st, db, t, c, pct)) return null;   // franquia: teto salarial da liga
      if (o.fix && foreignCount(db, t, afterIds) >= foreignCount(db, t)) return null;   // regularização: precisa tirar um estrangeiro
      let irr = null;
      if (contracted && !c.bench && tenure(st, c) < MIN_STAY) { irr = irresistible(st, db, t, c, pct); if (!irr) return null; }
      const now = evalFor(st, t, c) - refSc, fut = projScore(st, c) - refFut;
      const bn = home ? ACm().bonus(st, t, c) : 0;
      let gain = (1 - fw) * now + fw * fut + bn, pot = false;
      if (o.fix) gain = Math.max(gain, -0.05 + (now + 0.08));   // regularizando, aceita perder um pouco de nível
      if (!gap && !o.fix && (gain < thr || now + bn < -0.06)) {
        // Aposta no potencial: jovem que vai ser claramente melhor, aceitando piorar um pouco agora.
        const young = ageOf(st, c) <= 21 && projOvr(st, c) - E.ovr(c) >= 3;
        const wantsChange = y >= 0.55 || press >= 0.6 || ageOf(st, out) >= 29;
        if (young && wantsChange && fut >= 0.04 && now >= -(0.04 + 0.08 * y)) { pot = true; gain = fw * fut + (1 - fw) * now + 0.05 * y; }
        else return null;
      }
      let fee = contracted ? askPrice(st, db, c, pct) : ay && !home ? ACm().price(st, db, c, pct) : 0;
      if (irr) fee = round(fee * 2);                           // o clube não quer vender quem acabou de chegar
      const sal = salaryFor(st, db, c, t, pct);
      if (fee > cap) return null;
      if (!gap && fee + sal * weeksLeft(st) / 26 > cap) return null;   // transferência e salário até o fim do semestre cabem no orçamento
      // Quem quase certamente diria não nem entra na lista; a chance de topar pesa na ordem.
      const ap = acceptP(st, db, c, t, pct, (irr ? 0.2 : 0) + (star ? 0.15 : 0));
      if (ap < 0.18 && !own) return null;
      let u = gain + 0.06 * (ap - 0.5);
      if (!gap) {
        const after = { ...t, players: [...t.players.filter(x => x !== o.outId), c.id] };
        if (bigOf(c.country) !== t.region) u -= 0.03;            // prioriza a mesma região
        u += star ? 0.02 : recruitFit(db, t, c);
        // Trocar custa entrosamento: quanto mais entrosada a equipe, mais o reforço precisa compensar.
        u -= 0.025 * CH.fam(db, t);
        const lp = CH.prof(c, CH.teamLang(db, after));
        if (lp < 60) u -= 0.04 * (60 - lp) / 60;
      } else {
        if (bigOf(c.country) !== t.region) u -= 0.06;
        u += star ? 0.03 : recruitFit(db, t, c) * 1.3;
        if (sal * weeksLeft(st) / 26 > Math.max(0, freeCash(st, db, t))) u -= 0.2;
      }
      if (own) u += 0.02;                                        // já é da casa
      const rum = rumorFor(st, t.id, c.id); if (rum) u += rum.conf ? 0.08 : 0.03;   // alvo de rumor: a equipe já estava atrás dele
      u -= fee / Math.max(1, cap) * 0.06;
      if (pot && own) u += 0.02 * y;                             // garoto da própria base
      const rc = seasonRating(st, c.id), ro = out && seasonRating(st, out.id);
      const eye = !pot && out && rc && ro && rc.maps >= 15 && ro.maps >= 15 && rc.r < ro.r - 0.03;
      return { c, u, fee, gain, pot, eye, irr, star };
    };
    if (o.acadOnly) {
      // Passada da academia: só interessa se o primeiro da lista for da casa. Avalia primeiro os jovens da casa e para no
      // primeiro nome do mercado que passa na frente (varrer o mercado inteiro custava quase o dobro do semestre).
      let best = null;
      for (const id of (t.acad ? t.acad.ids : [])) { const x = db.players[id] && consider(db.players[id]); if (x && x.u > 0.02 && (!best || x.u > best.u)) best = x; }
      if (!best) return false;
      for (const c of Object.values(db.players)) { if (c.acad === t.id) continue; const x = consider(c); if (x && x.u > best.u) return false; }
      cands.push(best);
    } else for (const c of Object.values(db.players)) { const x = consider(c); if (x) cands.push(x); }
    cands.sort((a, b) => b.u - a.u);
    const list = cands.filter(x => gap || x.u > 0.02).slice(0, 12);
    const n = Math.min(6, 3 + Math.round(scoutOf(t) * 2) + (cap > targetBudget(pct[t.id] ?? 0.3, st, t) * 0.6 ? 1 : 0));
    const log = { y: st.year, s: st.sem, w: Math.min(st.week, SEM), gap, out: out ? out.id : null, role: gap ? (o.role || null) : out.role, n, tries: 0,
      filter: { scope: recruitLabel(db, t), maxFee: round(cap), igl: needIgl, awp: needAwp },
      list: list.map((x, i) => ({ pid: x.c.id, fee: x.fee, u: Math.round(x.u * 1000) / 1000, ev: Math.round(evalFor(st, t, x.c) * 1000) / 1000, sel: i < n, irr: x.irr || null, pot: x.pot, st: "" })), res: null };
    t.search = log;
    const tryOne = i => {
      const x = list[i]; log.tries++;
      const res = attempt(st, db, t, x.c, out, pct, locked, ctx, r, x.pot, x.eye, { irr: x.irr, star: x.star, depth, log, idx: i, gap });
      log.list[i].st = res === true ? "ok" : res === "refused" ? "recusou" : "sem acordo";
      if (res === true) log.res = { pid: x.c.id, how: i < n ? "lista" : "reserva" };
      return res === true;
    };
    for (let i = 0; i < Math.min(n, list.length); i++) if (tryOne(i)) return true;
    // Fora da seleção: os próximos da lista (com a vaga aberta, a lista inteira antes do plano B)
    for (let i = n; i < list.length && (gap || i < n + 3); i++) if ((gap || r() < 0.5) && tryOne(i)) return true;
    if (gap) return gapFallback(st, db, t, pct, ctx, c => langWall(st, db, t, c) ? false : c.role !== "AWPer" || !hasRole(db, t.players, "AWPer") ? (o.relax || okGap(c)) : false, log, !!o.relax);
    if (log.tries && (pct[t.id] ?? 0) > 0.6) feed(st, "busca", `${t.name} procurou alguém para a vaga de ${out.nick}: ${log.tries} ${log.tries > 1 ? "alvos" : "alvo"} na lista, nenhum acordo.`, { teams: [t.id], pids: list.slice(0, log.tries).map(x => x.c.id) });
    return false;
  }
  function askPrice(st, db, p, pct) {
    const v = value(st, db, p, pct);
    let ask = v * (1 + 0.1 * semLeft(st, p));
    if (p.bench) ask *= 0.7;
    if (p.ct && p.ct.talk) ask *= 0.35;                       // vai sair de graça no fim do semestre: vender barato agora
    if (p.wantsOut) ask *= 0.8;                               // pediu para sair: o clube aceita menos
    const sel = p.team && db.teams[p.team];
    if (sel && sel.forSale && sel.forSale.pid === p.id && sel.forSale.si === si(st)) ask *= 0.7;   // à venda por falta de caixa
    ask = round(Math.min(ask, clause(st, p) || ask));
    return p.sale ? round(ask * (1 - SALE_OFF)) : ask;   // posto à venda (franquia)
  }
  function attempt(st, db, t, c, out, pct, locked, ctx, r, pot, eye, o = {}) {
    const potTxt = pot ? ` Aposta no potencial: ${c.nick} tem ${ageOf(st, c)} anos.` : eye ? ` O rating de ${c.nick} no ano é menor que o de ${out.nick}, mas a comissão técnica vê nele um jogador melhor${c.igl ? " (e um IGL)" : c.role === "Suporte" ? " (o trabalho de suporte não aparece nos números)" : ""}.` : "";
    const log = o.log, note = txt => { if (log && log.list[o.idx]) log.list[o.idx].note = txt; };
    const before = log ? log.list.slice(0, o.idx).filter(x => x.st && x.st !== "ok") : [];
    const listTxt = log && log.list.length > 1 ? ` Era o ${o.idx + 1}º da lista de ${log.list.length}${before.length ? `; antes, ${before.map(x => `${db.players[x.pid] ? db.players[x.pid].nick : "?"} (${x.st})`).join(", ")}` : ""}.` : "";
    const outTxt = out ? ` ${out.nick} vai para o banco.` : "";
    if (c.acad === t.id) return ACm().promote(st, db, t, c, out, pct, ctx) ? (checkRegion(st, db, t, ctx), checkCore(st, db, t, ctx), true) : false;
    if (c.acad) {
      const fee = ACm().price(st, db, c, pct), from = db.teams[c.acad];
      if (fee > spendable(st, db, t)) return false;
      if (!accepts(st, db, c, t, pct, r, o.star ? 0.15 : 0)) { note("o jogador não quis"); return "refused"; }
      if (!ACm().buy(st, db, t, c, fee, pct, ctx)) return false;
      ctx.provisional(st, t.id, 6);
      if (out && t.players.includes(c.id)) toBench(st, db, t, out);
      const txt = `${t.name} compra ${c.nick} da academia da ${from.name} por ${money(fee)}.${outTxt}`;
      feed(st, "contrata", txt + potTxt + listTxt, { teams: [t.id, from.id], pid: c.id, fee, pot: !!pot });
      if (fee >= 250000 || (pct[t.id] ?? 0) > 0.85) ctx.news(st, Math.min(st.week, SEM), txt, "transfer");
      checkRegion(st, db, t, ctx); checkCore(st, db, t, ctx);
      return true;
    }
    if (c.team === t.id && c.bench && c.pause) { note("está afastado por burnout"); return "refused"; }
    if (c.team === t.id && c.bench) {
      t.bench = t.bench.filter(x => x !== c.id); t.players.push(c.id); c.bench = false; delete c.benchSince; unlistExcess(c);
      hist(st, c, "promovido", t.id, t.id, 0);
      if (out) toBench(st, db, t, out);
      feed(st, pot ? "aposta" : "banco", pot ? `${t.name} sobe o jovem ${c.nick} (${ageOf(st, c)} anos) do banco para os titulares${out ? ` no lugar de ${out.nick}` : ""}, de olho no potencial.` : `${t.name} promove ${c.nick} do banco${out ? ` no lugar de ${out.nick}` : " para fechar o elenco"}.${potTxt}`, { teams: [t.id], pid: c.id });
      if (pot && (pct[t.id] ?? 0) > 0.6) ctx.news(st, Math.min(st.week, SEM), `${t.name} promove o jovem ${c.nick}, de ${ageOf(st, c)} anos, ao time principal.`, "transfer");
      checkRegion(st, db, t, ctx); checkCore(st, db, t, ctx);
      return true;
    }
    if (!accepts(st, db, c, t, pct, r, (o.irr ? 0.2 : 0) + (o.star ? 0.15 : 0))) { note("o jogador não quis"); return "refused"; }
    const seller = c.team && db.teams[c.team];
    let fee = 0, kind = "livre";
    if (seller) {
      const v = value(st, db, c, pct), multa = clause(st, c);
      let ask = askPrice(st, db, c, pct);
      if (o.irr && !c.bench) ask = round(ask * 2);                         // chegou há pouco: só sai caro
      const chNow = seller.players.filter(id => !(seller.core || []).includes(id)).length;
      const wouldReset = !c.bench && chNow + ((seller.core || []).includes(c.id) ? 1 : 0) >= 3;
      if (wouldReset) ask = round(ask * 1.6);
      if (!c.bench && (pct[seller.id] ?? 0) >= (pct[t.id] ?? 0) - 0.15) ask = round(ask * 1.4);   // não vende titular para rival do mesmo nível
      if (!c.bench && hotOf(st, seller.id)) ask = round(ask * (1 + 0.8 * hotOf(st, seller.id)));   // elenco vencedor: titular sai caro
      const pr = pressOf(st, t.id);
      const maxPay = Math.min(spendable(st, db, t), v * ((o.irr ? 2.8 : o.gap ? 2.4 : 2) + 0.2 * Math.min(pr, 2)));
      if (multa && multa <= maxPay && multa <= ask * 1.05) {
        fee = multa; kind = "multa";
      } else {
        let offer = round(v * (o.irr ? 1.5 : 0.8 + r() * 0.2)), ok = false, first = offer;
        for (let round_ = 0; round_ < 3; round_++) {
          if (offer >= ask * (round_ === 2 ? 0.9 : 0.95)) { ok = true; fee = offer; break; }
          offer = round(Math.min(maxPay, offer * (1.12 + r() * 0.12)));
          ask = round(ask * (0.93 + r() * 0.04));
          if (offer >= maxPay && offer < ask * 0.95) break;
        }
        if (!ok && offer >= ask * 0.9) { ok = true; fee = offer; }
        if (!ok) { note(`${seller.name} pediu ${money(ask)}, a oferta parou em ${money(Math.max(first, offer))}`); return false; }
        kind = "transfer";
      }
    }
    const wasBench = c.bench, sellerId = seller && seller.id;
    const len = sign(st, db, t, c, fee, kind, pct);
    ctx.provisional(st, t.id, 6);                                            // titular novo: ranking da equipe fica provisório por algumas séries
    if (out) toBench(st, db, t, out);                                        // quem perdeu a vaga vai para o banco
    const irrTxt = o.irr && !wasBench ? (o.irr === "nivel" ? ` ${c.nick} estava há menos de um ano na ${seller.name}, mas a proposta de uma equipe bem acima pesou.` : ` ${c.nick} estava há menos de um ano na ${seller.name}, que só liberou por uma proposta muito acima do valor.`) : "";
    const txt = kind === "livre" ? `${t.name} contrata o agente livre ${c.nick} por ${len} semestres (${money(c.ct.sal)} por semestre)${out ? "." : " para fechar o elenco."}${outTxt}`
      : kind === "multa" ? `${t.name} paga a multa rescisória de ${c.nick} (${money(fee)}) e tira o jogador da ${seller.name}. Contrato de ${len} semestres.${outTxt}`
        : `${t.name} compra ${c.nick} da ${seller.name} por ${money(fee)}${wasBench ? " (estava no banco)" : ""}. Contrato de ${len} semestres.${outTxt}`;
    feed(st, kind === "livre" ? "livre" : "contrata", txt + irrTxt + potTxt + listTxt, { teams: [t.id, sellerId].filter(Boolean), pid: c.id, fee, pot: !!pot });
    if (fee >= 250000 || (pct[t.id] ?? 0) > 0.85) ctx.news(st, Math.min(st.week, SEM), txt, "transfer");
    checkRegion(st, db, t, ctx); checkCore(st, db, t, ctx);
    if (seller && !wasBench) fillGap(st, db, seller, pct, ctx, c.role, (o.depth || 0) + 1);
    return true;
  }

  // ---------- Pressão por resultado ----------
  // Compara a posição no ranking com a posição "no papel" (força do elenco). Quem está bem abaixo do que o elenco promete
  // fica pressionado: mexe mais no mercado, aceita trocar mais gente (mesmo zerando o ranking) e paga mais.
  function updatePressure(st, db, ctx) {
    const M = st.mkt; M.press = M.press || {};
    const live = ctx.rankList(st, db);
    // A cobrança compara o elenco no papel com a força em jogo (ELO interno), que reage em semanas. O VRS leva 6 meses
    // para refletir um elenco novo, e comparar com ele mantinha a pressão no máximo logo depois de cada mudança.
    const ovr = {}; for (const id of live) ovr[id] = E.teamOvr(db.teams[id], db.players);
    const paper = [...live].sort((a, b) => ovr[b] - ovr[a]);
    const force = [...live].sort((a, b) => (st.elo[b] || 0) - (st.elo[a] || 0));
    const out = {};
    live.forEach((id, i) => {
      const exp = paper.indexOf(id), gap = force.indexOf(id) - exp;
      const t = db.teams[id];
      // reformulada: dois semestres de carência (o da reformulação e o seguinte), tempo de o elenco se entrosar
      const raw = t.resetSem != null && si(st) - t.resetSem <= 2 ? 0 : clamp(gap / (4 + exp * 0.3), 0, 3);
      const w = Math.min(1, st.week / 8) * 0.3;                // início do semestre pesa menos
      M.press[id] = Math.round(((M.press[id] || 0) * (1 - w) + raw * w) * 100) / 100;
      out[id] = { rank: i + 1, paper: exp + 1 };
    });
    return out;
  }
  const pressOf = (st, id) => (st.mkt && st.mkt.press && st.mkt.press[id]) || 0;
  // Fase vencedora (0 a 1): quem ganha protege o elenco. Pontos do semestre em tier 1 e Major: título 1, final 0,5,
  // semifinal 0,25, e cada top-4 soma mais 0,15 de regularidade (quem vive nas semifinais também protege o elenco).
  // Até 0,5 ponto não conta; com 2 pontos ou mais a proteção é cheia. Vale da janela até a próxima.
  const hotOf = (st, id) => (st.mkt && st.mkt.hot && st.mkt.hot[id]) || 0;
  function markHot(st) {
    const pts = {}, pts2 = {}, val = p => p === "1º" ? 1.15 : p === "2º" ? 0.65 : p === "3º-4º" ? 0.4 : 0;
    for (const e of st.events || []) {
      if (!e.place) continue;
      const T = RU.T(e), to = T.elite ? pts : T.rank === 3 ? pts2 : null; if (!to) continue;
      for (const [id, p] of Object.entries(e.place)) to[id] = (to[id] || 0) + val(p);
    }
    const norm = o => { const h = {}; for (const [id, x] of Object.entries(o)) { const v = clamp((x - 0.5) / 1.5, 0, 1); if (v > 0) h[id] = Math.round(v * 100) / 100; } return h; };
    st.mkt.hot = norm(pts);
    st.mkt.hot2 = norm(pts2);   // a mesma conta no tier 2: segura o elenco que está subindo (fim de ciclo)
  }

  // ---------- Renovação ----------
  // No último semestre do contrato, numa semana sorteada entre a 6 e a 21, a equipe decide se quer renovar e faz a proposta.
  const talkWeek = (st, p) => 6 + hash(st.seedBase, p.id, p.ct.end) % 16;
  // Chance de o jogador aceitar renovar. Ele já está ali, então continente e idioma não pesam (a disposição de
  // transferência, com origem e destino iguais, anulava o peso do nível da equipe e metade dos titulares saía livre).
  // Pesam o nível da equipe, o salário e a fase vencedora; um titular bem acima do resto do elenco numa equipe fraca
  // prefere testar o mercado.
  // Bônus de casa (st.fr.home, 15% por padrão; home: false desliga): na liga em que é residente, a oferta conta
  // 1 + home vezes mais (acceptP, escolha da pré-temporada e renewP).
  const homeK = (st, p, t) => st.fr && st.fr.home && LGm().resident(p, t.lg) ? 1 + st.fr.home : 1;
  function renewP(st, db, p, t, pct, sal) {
    const lvl = pct[t.id] ?? 0.3, raise = p.ct && p.ct.sal ? sal / p.ct.sal : 1.2;
    let a = 0.45 + 0.45 * lvl + clamp(raise - 1, -0.5, 1) * 0.5 + 0.2 * hotOf(st, t.id);
    // Franquia: a oferta contra o justo pesa mais e a força do time menos (como em acceptP).
    if (st.fr && t.lg && st.fr.lg[t.lg]) a = 0.55 + 0.25 * lvl + clamp(sal * homeK(st, p, t) / fairSal(st, p) - 1, -0.6, 0.6) * 0.6 + clamp(raise - 1, -0.5, 1) * 0.3 + 0.2 * hotOf(st, t.id);
    const gap = levelGap(db, p, t);
    if (gap > 3) a -= Math.min(0.3, 0.05 * (gap - 3)) * (1 - lvl);
    return clamp(a, 0.05, 0.97);
  }
  function renewalTalk(st, db, t, p, pct, ctx, r, atEnd) {
    const S = si(st), age = ageOf(st, p);
    const starter = t.players.includes(p.id);
    const order = [...t.players].sort((a, b) => evalFor(st, t, db.players[a], true) - evalFor(st, t, db.players[b], true));
    const worst = starter && order[0] === p.id;
    const young = age <= 22 && (p.pa || 0) >= E.ovr(p) + 4;
    const prospect = p.bench && p.prospect && age <= 20 && (p.pa || 0) >= E.ovr(p) + 5;
    const press = pressOf(st, t.id);
    let wants = (starter && (!worst || young || r() < 0.5)) || prospect;
    if (wants && worst && press >= 1) wants = false;                         // time pressionado não segura o pior titular
    if (wants && age >= 33 && starter && order.indexOf(p.id) < 2 && r() < 0.6) wants = false; // veterano em queda
    if (!wants && starter && !p.wantsOut && age < 33 && hotOf(st, t.id) >= 0.5) wants = true;    // elenco vencedor renova os titulares
    if (wants && p.wantsOut) { p.ct.talk = "refused"; feed(st, "fim", `${p.nick} recusa renovar com a ${t.name}: está insatisfeito e quer sair.`, { teams: [t.id], pid: p.id }); return; }
    if (!wants) {
      p.ct.talk = "out";
      feed(st, "fim", `${t.name} decide não renovar com ${p.nick}${starter ? "" : " (banco)"}; o contrato acaba no fim do semestre.`, { teams: [t.id], pid: p.id });
      return;
    }
    let sal = salaryFor(st, db, p, t, pct);
    const refuse = () => {
      p.ct.talk = "refused";
      feed(st, "fim", `${p.nick} recusa a renovação com a ${t.name} e sai ao fim do contrato.`, { teams: [t.id], pid: p.id });
    };
    const sign = (sal, cap) => {   // cap: renovação acima do teto (o feed avisa quando o salário cai)
      const len = age >= 32 ? 1 + Math.floor(r() * 2) : 2 + Math.floor(r() * (age >= 29 ? 3 : 5));
      const old = p.ct.sal;
      capAuditStart(st, db, t, p, "renova");
      p.ct = { team: t.id, sal: prospect ? round(sal * 0.7, 500) : sal, end: S + len, since: p.ct.since }; capAuditCt(p); delete p.capFill; renewMark(st, db, t, p);
      hist(st, p, "renova", t.id, t.id, 0);
      if (cap && p.ct.sal < old) feed(st, "renova", `${p.nick} aceita reduzir o salário para ficar na ${t.name}: renova por mais ${len} semestres (${money(p.ct.sal)} por semestre, antes ${money(old)}).`, { teams: [t.id], pid: p.id });
      else feed(st, "renova", `${t.name} renova com ${p.nick} por mais ${len} semestres (${money(p.ct.sal)} por semestre, antes ${money(old)}).`, { teams: [t.id], pid: p.id });
    };
    // Franquia: a oferta (frOffer) já sai do espaço no teto e do máximo por contrato; o designado pode renovar acima de 30%,
    // o não designado não. Sem espaço nem para o salário mínimo, o contrato acaba. Chance de aceitar (stayP): renewP mais
    // o desconto para ficar (+0,15 com o time entre os 2 primeiros da liga ou em fase vencedora, +0,1 com 28 anos ou mais)
    // até o salário atual; acima dele, nunca menos que a chance no salário atual. Teto de 0,97.
    if (st.fr && t.lg && st.fr.lg[t.lg]) {
      if (!renewOk(st, db, t, p, sal)) {
        p.ct.talk = "out";
        feed(st, "fim", `${t.name} não tem espaço no teto salarial para renovar com ${p.nick}; o contrato acaba no fim do semestre.`, { teams: [t.id], pid: p.id });
        return;
      }
      const cur = p.ct.sal, stay = (lgTop(st, t) || hotOf(st, t.id) >= 0.5 ? 0.15 : 0) + (age >= 28 ? 0.1 : 0);
      const stayP = Math.min(0.97, sal <= cur ? renewP(st, db, p, t, pct, sal) + stay : Math.max(renewP(st, db, p, t, pct, sal), renewP(st, db, p, t, pct, cur) + stay));
      if (r() < stayP) sign(sal, true); else refuse();
      return;
    }
    // O jogador topa mais fácil quando a equipe é boa ou o salário sobe; jogador valorizado em equipe fraca quer testar o mercado.
    if (r() < renewP(st, db, p, t, pct, sal)) sign(sal, false);
    else refuse();
  }

  // ---------- Semana ----------
  function weekly(st, db, ctx) {
    if (!st.mkt) return;
    if (ctx) CTXX = ctx;
    const r = st._r = E.rngFrom(hash(st.seedBase, st.year, st.sem, st.week, "mkt"));
    const pct = st._pct = rankPct(st, db, ctx);
    // Caixa: patrocínio e custos fixos entram por semana; salários também.
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || t.disbanded) continue;
      const pc = pct[id] ?? 0.3;
      if (t.spon == null) t.spon = sponsorOf(pc, st, t);
      // Org com caixa muito acima do porte investe o excesso em estrutura (10% do excesso por semestre).
      const extra = Math.max(0, (t.budget || 0) - 2 * targetBudget(pc, st, t)) * 0.1;
      t.budget = Math.round((t.budget || 0) + (t.spon - opsOf(pc, st, t) - extra - payroll(db, t) - (t.acad ? ACm().payroll(st, db, t) : 0)) / SEM);   // franquia: folha da academia
    }
    for (const id of st.teams) { const t = db.teams[id]; if (t && !t.disbanded) { CH.initTeam(st, db, t, si(st)); CH.weekly(st, db, t, p => ageOf(st, p), CO().chemExtra(db, t)); } }   // gestão do técnico acelera o entrosamento
    const locked = lockedTeams(st);
    const pos = updatePressure(st, db, ctx);
    // renovações: conversa no último semestre de contrato
    for (const p of Object.values(db.players)) {
      // Emprestado: a conversa fica com o dono, na virada (loanReturns vem antes dos contratos que terminam).
      if (p.ret || !p.ct || p.ct.end !== si(st) || p.ct.talk || !p.team || p.loan || st.week < talkWeek(st, p)) continue;
      const t = db.teams[p.team]; if (t && !t.disbanded && !isManaged(st, t.id)) renewalTalk(st, db, t, p, pct, ctx, r);
    }
    const ids = [...st.teams].sort((a, b) => hash(st.seedBase, st.week, a) - hash(st.seedBase, st.week, b));
    for (const id of ids) {
      const t = db.teams[id]; if (!t || t.disbanded || locked.has(id)) continue;
      const press = pressOf(st, id);
      // pos só tem quem está no ranking nesta semana; equipe fora dele (elenco incompleto) guarda a pressão antiga.
      if (press >= 1.2 && pos[id] && t.pressSem !== si(st) && st.week >= 6) {
        t.pressSem = si(st);
        const x = pos[id];
        feed(st, "pressao", `${t.name} está abaixo do que o elenco promete (${x.rank}º no ranking, ${x.paper}º em nível): a diretoria quer mudanças.`, { teams: [id] });
        if (x.paper <= 15) ctx.news(st, st.week, `Pressão na ${t.name}: ${x.rank}º no ranking com um elenco de ${x.paper}º. A diretoria procura reforços.`, "info");
      }
      const p = 0.03 + Math.min(0.2, 0.07 * press) + 0.02 * youthOf(t) + (freeCash(st, db, t) < 0 ? -0.04 : 0);
      if (r() < p && !isManaged(st, t.id)) tryUpgrade(st, db, t, pct, locked, ctx, r, false);
      // banco: tenta se livrar de quem está parado há tempo
      if ((t.bench || []).length && r() < 0.06 && !isManaged(st, t.id)) {   // equipe gerida: só o gestor dispensa
        const old = t.bench.map(x => db.players[x]).filter(p => p && !p.pause && p.benchSince != null && si(st) - p.benchSince >= 1 && !(p.prospect && ageOf(st, p) <= 20))[0];
        if (old) { feed(st, "dispensa", `${t.name} dispensa ${old.nick}, que estava no banco.`, { teams: [t.id], pid: old.id }); release(st, db, old, "dispensa"); }
      }
      if (freeCash(st, db, t) < 0 && !isManaged(st, t.id) && r() < 0.35) sellForCash(st, db, t, pct, ctx, r);
    }
    if (st.fr) for (const t of franTeams(st, db)) if (!overBench(st, t)) for (const p of benchPlayers(db, t)) unlistExcess(p);
    roleChecks(st, db, ctx);
    if (st.week === SEM - 5 || st.week === SEM - 3 || st.week === SEM - 1) rumors(st, db, pct, ctx);
    delete st._r; delete st._pct;
  }
  // ---------- Rumores de mercado ----------
  // Antes da janela, a imprensa ouve que equipes da IA querem jogadores de outras equipes. Rumor "confirmado por fontes"
  // vira contratação com mais frequência (a equipe tem preferência por esse alvo na janela); "especulação" é mais fraca,
  // e cerca de um terço dos rumores nunca se cumpre. Rumor sobre jogador de equipe gerida chega como aviso ao gestor.
  function rumors(st, db, pct, ctx) {
    const S = si(st), r = E.rngFrom(hash(st.seedBase, S, st.week, "rumor"));
    const M = st.mkt; M.rum = (M.rum || []).filter(x => x.si >= S - 1);
    const buyers = st.teams.map(id => db.teams[id]).filter(t => t && !t.disbanded && !isManaged(st, t.id) && t.players.length >= 5)
      .map(t => ({ t, w: (pressOf(st, t.id) + (t.proj ? 2 : 0) + spendable(st, db, t) / 3000000) * (0.5 + (pct[t.id] ?? 0)) }))
      .filter(x => x.w > 0.3).sort((a, b) => b.w - a.w).slice(0, 14);
    let made = 0;
    for (const { t } of buyers) {
      if (made >= 3) break;
      if (r() > 0.4) continue;
      if (M.rum.some(x => x.t === t.id && x.si === S)) continue;
      const weak = [...t.players].map(id => db.players[id]).filter(Boolean).sort((a, b) => evalFor(st, t, a) - evalFor(st, t, b))[0];
      if (!weak) continue;
      const cap = spendable(st, db, t);
      const cands = Object.values(db.players).filter(c => c.team && c.team !== t.id && !c.ret && !c.loan && db.teams[c.team] && !db.teams[c.team].disbanded && db.teams[c.team].active !== false
        && c.role === weak.role && E.ovr(c) >= E.ovr(weak) + 3 && askPrice(st, db, c, pct) <= cap && regionOk(db, t, [...t.players.filter(x => x !== weak.id), c.id], st) && capFits(st, db, t, c, pct)
        && !offProfile(db, t, c) && !M.rum.some(x => x.pid === c.id && x.si === S)
        && (pct[c.team] ?? 0) <= (pct[t.id] ?? 0) + 0.1 && acceptP(st, db, c, t, pct) >= 0.5 && tenure(st, c) + 1 >= MIN_STAY);   // alvo plausível: quer vir e o clube não é mais forte
      if (!cands.length) continue;
      cands.sort((a, b) => (E.ovr(b) + recruitFit(db, t, b) * 40) - (E.ovr(a) + recruitFit(db, t, a) * 40));
      const c = cands[Math.floor(r() * Math.min(4, cands.length))], from = db.teams[c.team];
      const conf = r() < 0.5, x = { si: S, w: st.week, t: t.id, pid: c.id, from: from.id, conf, out: weak.id };
      M.rum.push(x); made++;
      const txt = conf ? `Fontes confirmam: ${t.name} negocia a contratação de ${c.nick}, da ${from.name}, para o lugar de ${weak.nick}.`
        : `Especulação: ${t.name} estaria de olho em ${c.nick}, da ${from.name}.`;
      ctx.news(st, st.week, txt, "rumor");
      feed(st, "rumor", txt, { teams: [t.id, from.id], pid: c.id });
      if (isManaged(st, from.id)) gmLog(st, from, `Rumor: ${t.name} quer ${c.nick}. Se não quiser perder o jogador, renove o contrato ou aumente o salário antes da janela.`, { pid: c.id });
    }
  }
  const rumorFor = (st, tid, pid) => ((st.mkt && st.mkt.rum) || []).find(x => x.t === tid && x.pid === pid && x.si === si(st));
  function sellForCash(st, db, t, pct, ctx, r) {
    // Sem dinheiro para a folha: primeiro dispensa o banco mais caro; sem banco, coloca o titular de maior salário à venda
    // (as outras equipes compram com desconto e o vendedor aceita mais fácil, ver willSell).
    const b = (t.bench || []).map(x => db.players[x]).filter(Boolean).sort((a, b) => b.ct.sal - a.ct.sal)[0];
    if (b) { feed(st, "dispensa", `Sem dinheiro, ${t.name} dispensa ${b.nick} para cortar a folha.`, { teams: [t.id], pid: b.id }); release(st, db, b, "dispensa"); return; }
    if (t.forSale && t.forSale.si === si(st)) return;
    const p = t.players.map(x => db.players[x]).filter(x => x && x.ct).sort((a, b) => b.ct.sal - a.ct.sal)[0];
    if (!p) return;
    t.forSale = { si: si(st), pid: p.id };
    feed(st, "venda", `Sem caixa para a folha, ${t.name} coloca ${p.nick} à venda.`, { teams: [t.id], pid: p.id });
    if ((pct[t.id] ?? 0) > 0.5) ctx.news(st, Math.min(st.week, SEM), `${t.name} está sem dinheiro para a folha e coloca ${p.nick} à venda.`, "mercado");
  }

  // ---------- Dinheiro de torneio ----------
  function prize(st, db, id, amt, eventName) {
    const t = db.teams[id]; if (!t || !st.mkt || !amt) return;
    ledger(st, t, amt * ORG_PRIZE_SHARE, `Prêmio: ${eventName}`);
  }
  function stickers(st, db, e) {
    if (!st.mkt || !e.order) return;
    e.order.forEach((id, i) => {
      const t = db.teams[id]; if (!t) return;
      let amt = STICKERS[i];
      if (amt == null) amt = i < 16 ? STICK_STAGE[3] : i < 24 ? STICK_STAGE[2] : STICK_STAGE[1];
      ledger(st, t, amt, `Stickers: ${e.short || e.name}`);
    });
    feed(st, "info", `Stickers do ${e.name}: de ${money(STICK_STAGE[1])} (eliminadas na fase 1) a ${money(STICKERS[0])} (campeã).`);
  }


  // ---------- Funções ----------
  const ROLES = ["AWPer", "Entry", "Lurker", "Rifler", "Suporte"];
  function changeRole(st, p, role) {
    if (!p.role0) p.role0 = p.role;
    if (p.role0 === role) delete p.role0;
    alog(st, p, "role", p.role);
    p.role = role; p.roleAdapt = 6;
  }
  // Registro do semestre das mudanças de atributo e de função (evolução semanal), para refazer uma série antiga
  // com os jogadores como estavam no dia do jogo. Zera a cada semestre (as séries antigas saem da tela).
  function alog(st, p, k, v) { if (!st) return; st.alog.push([st.week, p.id, k, v]); }
  function viewAt(st, players, ids, week) {
    const L = st.alog || [], v = Object.create(players), mine = new Set(ids);
    let hit = null;
    for (let i = L.length - 1; i >= 0; i--) {
      const [w, id, k, d] = L[i];
      if (w < week) break;
      if (!mine.has(id) || !players[id]) continue;
      hit = hit || {};
      const q = hit[id] = hit[id] || { ...players[id], attrs: { ...players[id].attrs } };
      if (k === "role") q.role = d; else q.attrs[k] -= d;
    }
    if (hit) for (const [id, q] of Object.entries(hit)) v[id] = q;
    return v;
  }
  // IA: deixa o time com uma AWP, um entry, um lurker, um suporte e um rifler, mexendo o mínimo.
  // Encaixe = OVR na função; manter a função atual vale +2; IGL de suporte vale +1,5 (quase sempre, não sempre).
  const PERMS = (() => { const out = [], go = (a, used) => { if (a.length === 5) return out.push(a); for (let i = 0; i < 5; i++) if (!used[i]) { used[i] = 1; go([...a, i], used); used[i] = 0; } }; go([], []); return out; })();
  function balanceRoles(st, db, t, ctx) {
    const ps = t.players.map(id => db.players[id]).filter(Boolean);
    if (ps.length !== 5) return 0;
    const cnt = {}; ps.forEach(p => cnt[p.role] = (cnt[p.role] || 0) + 1);
    if (ROLES.every(r => cnt[r] === 1)) return 0;
    const fit = ps.map(p => ROLES.map(r => E.ovr({ ...p, role: r }) + (p.role === r ? 2 : 0) + (p.igl && r === "Suporte" ? 1.5 : 0)));
    let best = null, bv = -1;
    for (const perm of PERMS) { let v = 0; for (let i = 0; i < 5; i++) v += fit[i][perm[i]]; if (v > bv) { bv = v; best = perm; } }
    let n = 0;
    ps.forEach((p, i) => { const r = ROLES[best[i]]; if (p.role !== r) { const from = p.role; changeRole(st, p, r); n++; feed(st, "funcao", `${p.nick} deixa de ser ${from} e passa a jogar de ${r} na ${t.name}.`, { teams: [t.id], pid: p.id }); } });
    return n;
  }

  function roleChecks(st, db, ctx) {
    for (const id of Object.keys(st._roleCheck || {})) { const t = db.teams[id]; if (t && !t.disbanded && !isManaged(st, id)) balanceRoles(st, db, t, ctx); }
    delete st._roleCheck;
  }

  // ---------- Estilos de jogo ----------
  // Cada jogador tem um estilo; cada mapa favorece um estilo (data/maps.json). Começa pelo perfil de atributos e função.
  const STYLES = ["Agressivo", "Tático", "Duelista", "Paciente", "Defensivo"];
  function styleScores(p) {
    const a = p.attrs, R = { Entry: "Agressivo", Suporte: "Tático", AWPer: "Duelista", Lurker: "Paciente" };
    const sc = {
      "Agressivo": (a.aggression + a.entry) / 2,
      "Tático": (a.utility + a.teamwork) / 2,
      "Duelista": (a.aim + (a.awp + a.reflexes) / 2) / 2,
      "Paciente": (a.positioning + a.consistency) / 2,
      "Defensivo": (a.gamesense + a.clutch + a.composure) / 3
    };
    if (R[p.role]) sc[R[p.role]] += 8;
    return sc;
  }
  function styleOf(p) {
    if (p.style) return p.style;
    const sc = styleScores(p);
    p.style = STYLES.slice().sort((x, y) => sc[y] - sc[x] || hash(p.id, x) - hash(p.id, y))[0];
    return p.style;
  }
  function ensureStyles(db) { for (const p of Object.values(db.players)) if (!p.style && !p.ret) styleOf(p); }
  // Virada: quem está há 2+ semestres na equipe tende a adotar o estilo da maioria (o do IGL pesa dobrado);
  // de vez em quando alguém muda pelo próprio perfil.
  function styleDrift(st, db, r) {
    const S = si(st), M = WR(st, "meta") && st.meta ? st.meta.x : null;
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || t.disbanded || t.players.length < 3) continue;
      const ps = t.players.map(x => db.players[x]).filter(Boolean); ps.forEach(styleOf);
      const c = {}; ps.forEach(p => c[p.style] = (c[p.style] || 0) + (p.igl ? 2 : 1));
      const top = Object.entries(c).sort((x, y) => y[1] - x[1])[0];
      for (const p of ps) {
        if (top && top[1] >= 2 && p.style !== top[0] && p.ct && S - (p.ct.since ?? S) >= 2 && r() < 0.3) {
          const from = p.style; p.style = top[0];
          feed(st, "estilo", `${p.nick} adota o estilo ${top[0].toLowerCase()} da ${t.name} (antes, ${from.toLowerCase()}).`, { teams: [t.id], pid: p.id });
        } else if (r() < 0.04 + (M ? 0.1 * Math.max(0, ...STYLES.map(x => M[x])) : 0)) {   // com o meta, mais gente muda, e para o que está forte
          const sc = styleScores(p); if (M) for (const x of STYLES) sc[x] += 8 * M[x];
          const best = STYLES.slice().sort((x, y) => sc[y] - sc[x])[0];
          if (best !== p.style) { const from = p.style; p.style = best; feed(st, "estilo", `${p.nick} muda de estilo: de ${from.toLowerCase()} para ${best.toLowerCase()}.`, { teams: [t.id], pid: p.id }); }
        }
      }
    }
  }

  // ---------- Burnout (regra world.burnout) ----------
  // No fim de cada semestre, o desgaste de cada jogador (p.wear) cai pela metade e soma a carga do semestre: mapas
  // jogados acima de 1,8 semestre cheio (FULL_MAPS) e a pressão de estar ganhando sempre (st.reign: semestres seguidos
  // com título de tier 1 ou Major, 0,6 por semestre a partir do 2º, até 2). Com desgaste acima de 3, joga com até 2
  // pontos a menos em todos os atributos (p.burn, no ajuste da série). Titular com desgaste 5 ou mais pode se afastar
  // um semestre (vai para o banco, não pode ser promovido nem dispensado; volta descansado).
  function burnoutEnd(st, db, ctx, r, S) {
    for (const p of Object.values(db.players)) if (p.sat != null || p.challenge) {   // regra antiga (fim de dinastia)
      delete p.sat; delete p.satT; if (p.challenge) { delete p.challenge; if ((p.mor ?? 60) >= 50) delete p.wantsOut; }
    }
    if (!WR(st, "burnout")) {
      delete st.reign;
      for (const p of Object.values(db.players)) if (p.wear != null || p.burn != null || p.pause != null) { delete p.wear; delete p.burn; delete p.pause; }
      return;
    }
    const reign = st.reign = st.reign || {};
    for (const id of st.teams) {
      const won = (st.titles[id] || []).some(x => x.y === st.year && x.s === st.sem && (x.tier === "t1" || x.tier === "major"));
      reign[id] = won ? (reign[id] || 0) + 1 : 0;
      if (!reign[id]) delete reign[id];
    }
    const wm = weightedMaps(st);
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t) continue;
      const press = Math.min(2, 0.6 * Math.max(0, (reign[id] || 0) - 1));
      for (const pid of [...t.players, ...(t.bench || [])]) {
        const p = db.players[pid]; if (!p) continue;
        if (p.pause != null) {
          if (S < p.pause) continue;
          delete p.pause; p.wear = 0; delete p.burn;
          feed(st, "banco", `${p.nick} volta do afastamento e está à disposição da ${t.name}.`, { teams: [id], pid });
          continue;
        }
        const load = ((wm[pid] || {}).m || 0) / FULL_MAPS, starter = t.players.includes(pid);
        const w = Math.round(((p.wear || 0) * 0.5 + Math.max(0, load - 1.8) * 1.5 + (starter ? press : 0)) * 100) / 100;
        if (w > 0.05) p.wear = w; else delete p.wear;
        const burn = Math.round(Math.min(2, Math.max(0, (w - 3) * 0.5)) * 100) / 100;
        if (burn > 0) p.burn = burn; else delete p.burn;
        if (starter && w >= 5 && !isManaged(st, id) && r() < Math.min(0.45, 0.2 * (w - 4))) {
          p.pause = S + 1; delete p.burn; toBench(st, db, t, p);
          const why = reign[id] >= 2 ? `depois de ${reign[id]} semestres seguidos com título` : "depois de um calendário pesado";
          feed(st, "banco", `${p.nick} se afasta por um semestre por burnout ${why}.`, { teams: [id], pid });
          if (ctx && E.ovr(p) >= 78) ctx.news(st, st.week, `${p.nick} (${t.name}) se afasta por burnout ${why}; volta no próximo semestre.`, "mercado");
        }
      }
    }
  }
  // ---------- Nível do treino (regra world.scrims) ----------
  // Força de cada equipe (média dos 5 titulares) e, por equipe, o termo do treino: média das 6 melhores outras equipes
  // da mesma região (os parceiros de treino) contra a média disso no circuito todo, 0,02 de ambiente por ponto (de -0,08
  // a +0,08). Região forte treina melhor; a melhor equipe de uma região fraca não tem com quem treinar.
  function scrimMap(st, db) {
    const str = {}, byReg = {};
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || t.players.length < 5) continue;
      str[id] = t.players.slice(0, 5).reduce((a, x) => a + (db.players[x] ? E.ovr(db.players[x]) : 60), 0) / 5;
      (byReg[t.region] = byReg[t.region] || []).push(id);
    }
    const lvl = {}, all = Object.values(str), floor = all.length ? Math.min(...all) : 60;
    for (const ids of Object.values(byReg)) {
      const sorted = [...ids].sort((a, b) => str[b] - str[a]);
      for (const id of ids) { const m = sorted.filter(x => x !== id).slice(0, 6); lvl[id] = m.length ? m.reduce((a, x) => a + str[x], 0) / m.length : floor; }
    }
    const ref = Object.values(lvl).reduce((a, b) => a + b, 0) / Math.max(1, Object.keys(lvl).length), out = {};
    for (const id of Object.keys(lvl)) out[id] = Math.round(clamp(0.02 * (lvl[id] - ref), -0.08, 0.08) * 1000) / 1000;
    return out;
  }
  // ---------- Moral ----------
  // 0 a 100. Puxa para um alvo toda semana: titular, salário justo e equipe ganhando sobem; banco, salário baixo e
  // derrotas descem. Em jogo: abaixo de 30 tira até 2 pontos de todos os atributos (moral 0), acima de 80 dá até 1.
  function moraleShift(m) { if (m == null) return 0; return m < 30 ? -Math.round((30 - m) / 30 * 2 * 100) / 100 : m > 80 ? Math.round((m - 80) / 20 * 100) / 100 : 0; }
  function moraleTarget(st, db, p, pct) {
    const t = p.team && db.teams[p.team];
    if (!t) return 50;
    let m = 62;
    const S = si(st), age = ageOf(st, p), o = E.ovr(p);
    if (p.bench) {
      const worst = Math.min(...t.players.map(id => db.players[id] ? E.ovr(db.players[id]) : 99));
      const long = p.benchSince != null && S - p.benchSince >= 1;
      m -= p.prospect && age <= 19 ? 6 : o >= worst ? (long ? 38 : 26) : (long ? 22 : 14);
    } else m += 8;
    if (p.ct && p.ct.sal) { const fair = salaryFor(st, db, p, t, pct); const r = p.ct.sal / fair; m += r < 0.75 ? -12 : r < 0.9 ? -5 : r > 1.25 ? 6 : 0; }
    const sk = st.story && st.story.streak ? st.story.streak[t.id] || 0 : 0;
    m += clamp(sk * 2, -12, 10);
    const titles = (st.titles && st.titles[t.id] || []).filter(x => x.y === st.year && x.s === st.sem && x.tier !== "acad").length;
    m += Math.min(10, titles * 5);
    if (p.roleAdapt) m -= 4;
    return clamp(m, 5, 98);
  }
  function moraleWeek(st, db, ctx) {
    const pct = rankPct(st, db, ctx), S = si(st);
    for (const p of Object.values(db.players)) {
      if (p.ret || !p.team) { if (p.mor != null && !p.team) { p.mor = Math.round(p.mor + (50 - p.mor) * 0.2); } delete p.wantsOut; delete p.lowW; continue; }
      if (p.roleAdapt) { p.roleAdapt--; if (!p.roleAdapt) delete p.roleAdapt; }
      const tg = moraleTarget(st, db, p, pct);
      p.mor = p.mor == null ? Math.round(tg) : Math.round(clamp(p.mor + (tg - p.mor) * 0.3, 0, 100));
      p.lowW = p.mor < 30 ? (p.lowW || 0) + 1 : 0;
      if (!p.lowW) delete p.lowW;
      if (p.wantsOut && p.mor >= 50) delete p.wantsOut;
      if (!p.wantsOut && p.lowW >= 4) {
        p.wantsOut = S;
        const t = db.teams[p.team];
        feed(st, "pedido", `${p.nick} está insatisfeito na ${t.name} e pede para sair.`, { teams: [t.id], pid: p.id });
        if (ctx && E.ovr(p) >= 75) ctx.news(st, st.week, `${p.nick} (OVR ${E.ovr(p)}) está insatisfeito na ${t.name} e pede para sair.`, "mercado");
      }
    }
  }
  // Ajuste de atributos de cada jogador na série pela moral. Fica guardado na série
  // para que ela possa ser refeita igual depois, mesmo com a moral já diferente.
  function moraleDelta(players, ids) {
    const out = {};
    for (const id of ids) { const p = players[id], d = p && moraleShift(p.mor) - (p.burn || 0); if (d) out[id] = Math.round(d * 100) / 100; }
    return out;
  }
  function deltaView(players, delta) {
    const v = Object.create(players);
    for (const [id, d] of Object.entries(delta || {})) {
      const p = players[id]; if (!p) continue;
      const a = {}; for (const [k, x] of Object.entries(p.attrs)) a[k] = k === "leadership" || k === "aggression" ? x : x + d;
      v[id] = { ...p, attrs: a };
    }
    return v;
  }
  const moraleView = (players, ids) => deltaView(players, moraleDelta(players, ids));

  // ---------- Evolução ----------
  // Talento (d.tal) é o teto escondido de cada jogador. A cada semestre ele percorre uma fração da distância até o
  // talento; a fração cai com a idade e depende do ambiente: mapas jogados (pesados pelo nível), treino, momento da
  // equipe e forma diante do esperado. Como a fração nunca é 100%, a maioria termina alguns pontos abaixo do talento.
  // Choques (explosões e quedas) dão a surpresa; a mira amadurece e cai antes da leitura de jogo; a função treina os
  // atributos dela. O potencial visível (p.pa, as estrelas) é só a estimativa dos olheiros, refeita a cada semestre.
  const MECH = ["aim", "reflexes", "spray", "hs", "awp", "entry"];
  const MIND = ["positioning", "gamesense", "utility", "teamwork", "clutch", "consistency", "composure"];
  const GROW = { 16: 0.2, 17: 0.2, 18: 0.19, 19: 0.18, 20: 0.16, 21: 0.14, 22: 0.12, 23: 0.1, 24: 0.08, 25: 0.06, 26: 0.04, 27: 0.03 };
  const DECL = { 28: 0.25, 29: 0.6, 30: 0.95, 31: 1.3, 32: 1.6, 33: 1.9 };      // queda por semestre
  const CEIL_MAX = 95;                                                            // ninguém tem talento acima de 95
  const DEV_K = 1.5;                                                              // escala do ambiente no crescimento
  const growRate = a => a < 16 ? 0.2 : GROW[a] || 0;
  const declRate = a => a < 28 ? 0 : a >= 34 ? 2.2 : DECL[a];
  const TIER_W = { major: 1.2, t1: 1, rmr: 1, t2: 0.8, t3: 0.6, t4: 0.45, qual: 0.5, league: 0.5, liga: 1, msi: 1.2, asc: 0.45 };   // franquia: liga, Premier Cup e VPC
  const FULL_MAPS = 34;                                                           // mapas de um titular cheio no semestre
  // Treino da função: o atributo que a função usa evolui mais (e a AWP quase não evolui em quem não é AWPer).
  const ROLE_TRAIN = { AWPer: { awp: 1.8 }, Entry: { entry: 1.6, aim: 1.2, reflexes: 1.2, awp: 0.4 }, Rifler: { aim: 1.2, spray: 1.3, hs: 1.2, awp: 0.4 },
    Lurker: { positioning: 1.4, clutch: 1.3, awp: 0.4 }, Suporte: { utility: 1.5, teamwork: 1.3, awp: 0.4 } };
  const trainW = (role, keys) => { const t = ROLE_TRAIN[role] || {}, w = keys.map(k => t[k] ?? 1), m = w.reduce((a, b) => a + b, 0) / w.length; return w.map(x => x / m); };
  const gauss = r => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / Math.sqrt(0.5); };
  // Alvo real do jogador: o talento menos a folga pessoal e menos até 3 pontos conforme o ambiente for pior.
  const targetOf = (d, env, cap = CEIL_MAX) => Math.min(d.tal, cap) - (d.sf ?? 1.8) - 3 * (1 - Math.min(1, env ?? 0.55));
  // Teto da época (cenário do zero): o nível que a cena de cada região permite, pela profissionalização dela. 80 com a
  // cena amadora do começo (prof 1) e 95 com prof 6. O talento acima do teto fica guardado e aparece quando a cena
  // amadurece. Vale para a região da equipe do jogador; sem equipe, a do país dele. Fora do cenário do zero, 95.
  const ERA_LO = 80, ERA_PROF = [1, 6];
  function eraCap(st, p) {
    const R = st && st.scene && st.scene.mode === "zero" && st.scene.regions;
    if (!R) return CEIL_MAX;
    const t = p.team && st.db && st.db.teams[p.team], g = R[(t && t.region) || bigOf(p.country)];
    if (!g) return CEIL_MAX;
    const k = clamp((g.prof - ERA_PROF[0]) / (ERA_PROF[1] - ERA_PROF[0]), 0, 1);
    return Math.round((ERA_LO + (CEIL_MAX - ERA_LO) * k) * 10) / 10;
  }
  function devProfile(p) {
    if (p.dev && p.dev.tal != null && p.dev.sf != null) return p.dev;
    const h = k => (hash("dev", k, p.nick) % 10000) / 10000;
    const d = p.dev = p.dev || { frac: {}, hist: [] };
    d.frac = d.frac || {}; d.hist = d.hist || [];
    if (d.work == null) d.work = Math.round((0.75 + h(4) * 0.5) * 100) / 100;
    // save antigo ou jogador novo: o potencial que existia era o talento real
    if (d.tal == null) d.tal = Math.min(CEIL_MAX, Math.max(p.pa || E.ovr(p), 40));
    d.env = d.env ?? 0.55; d.rec = d.rec || 0; d.scout = d.scout || 0;
    // folga pessoal: quanto abaixo do talento ele tende a parar mesmo jogando muito (a maioria 1 a 3, alguns 4 a 6)
    if (d.sf == null) { const z = (h(5) + h(6) + h(7) + h(8) - 2) * 1.7; d.sf = Math.round((0.6 + Math.abs(z) * 1.6) * 10) / 10; }
    delete d.ceil;
    return d;
  }
  // Jogador de academia: ambiente pelos mapas jogados na liga de academia (calibrado em tools/academia.test.js).
  const ACAD_ENV = { base: 0.18, k: 0.12, full: 22 };
  // Ambiente do jogador no semestre (0,1 a 1,2): mapas ponderados pelo nível, treino, momento da equipe e forma.
  function envOf(st, p, wm, weeks, ctxR) {
    const d = p.dev, age = ageOf(st, p);
    if (p.acad) {                                                 // academia: mapas da liga de academia
      const k = ACAD_ENV, m = ACm().maps(st, p.id);
      return clamp(k.base + k.k * Math.min(1.1, m / (k.full * Math.max(4, weeks) / SEM)), 0.25, 0.6);
    }
    if (!p.team) return age <= 20 ? 0.22 : 0.12;                 // sem equipe: academia, pugs e treino por conta
    const t = p.team;
    // minutos (quanto joga) vezes qualidade (em que nível: Major 1,2, tier 1 1, tier 2 0,8, tier 3 0,6, tier 4 0,45)
    const x = wm[p.id], played = x ? x.m / Math.max(1, FULL_MAPS * Math.max(4, weeks) / SEM) : 0, quality = x && x.m ? x.w / x.m : 0.5;
    let env = (p.bench ? 0.25 : 0.2) + 0.8 * Math.min(1.1, played) * quality;
    const h = st.eloHist && st.eloHist[t];                          // momento: como a equipe andou no semestre
    if (h && h.length > 1) env += clamp((h[h.length - 1] - h[0]) / 400, -0.1, 0.1);
    // forma diante do esperado para o OVR (recalculada a cada 4 semanas: o rating da temporada custa caro)
    if (d.formW == null || st.week - d.formW >= 4 || st.week < d.formW) {
      const sr = seasonRating(st, p.id);
      d.form = sr && sr.maps >= 10 ? Math.round(clamp((sr.r - (1 + (E.ovr(p) - 78) * 0.012)) * 0.6, -0.12, 0.12) * 1000) / 1000 : 0;
      d.formW = st.week;
    }
    env += d.form;
    if (age <= 23 && st.db && st.db.teams[t]) env += CO().devEnv(st.db, st.db.teams[t]);   // formação do técnico
    if (ctxR && ctxR[t] != null) env += ctxR[t];                 // nível do treino da região (regra world.scrims)
    return clamp(env, 0.1, 1.2);
  }
  // Mapas ponderados de cada jogador no semestre, pelo nível de cada torneio.
  function weightedMaps(st) {
    const wm = {};
    for (const e of st.events || []) { if (e.tier === "acad") continue; const w = TIER_W[e.tier] ?? 0.5; for (const pid in e.pstats || {}) { const o = wm[pid] = wm[pid] || { m: 0, w: 0 }, n = e.pstats[pid].maps; o.m += n; o.w += n * w; } }
    return wm;
  }
  // Choque do semestre: explosão ou queda de 2 a 5,5 pontos. Jovens tendem a explodir, veteranos a cair; queda antes
  // dos 30 é recuperada pela metade nos semestres seguintes; explosão grande revela talento acima do esperado.
  function drawShock(st, p) {
    const d = p.dev, age = ageOf(st, p), r = E.rngFrom(hash(st.seedBase, st.year, st.sem, p.id, "choque"));
    const pBig = age <= 21 ? 0.14 : age <= 26 ? 0.1 : 0.11;
    if (r() >= pBig) return 0;
    const mag = 2 + r() * 3.5, gap = d.tal - E.ovr(p);
    const pPos = age <= 21 ? (d.env > 0.7 && gap > 4 ? 0.8 : 0.68) : age <= 26 ? 0.5 : age <= 29 ? 0.35 : 0.2;
    if (r() < pPos) { if (mag > 5 && age <= 23) d.tal = Math.min(CEIL_MAX, d.tal + mag * 0.4); return mag; }   // só a maior revela talento
    if (age >= 24 && age < 30) d.rec = (d.rec || 0) + mag * 0.5;   // antes dos 24 o próprio crescimento recupera
    return -mag;
  }
  function devStep(st, p, scale, r, noise) {
    const d = p.dev, age = ageOf(st, p), now = E.ovr(p), cap = eraCap(st, p), gap = targetOf(d, d.env, cap) - now;
    // abaixo do alvo: cresce; acima do alvo: cede devagar (uma explosão não dura para sempre); acima do talento: mais rápido
    let G = gap > 0 ? gap * growRate(age) * d.env * DEV_K * d.work : now > d.tal ? (d.tal - now) * 0.5 : now > cap ? 0 : gap * 0.3;
    const decl = -declRate(age) * (1.15 - d.work * 0.3);
    let sem = G + (d.shockS || 0) + (d.recS || 0) + noise * 0.5;                // o que é do semestre (sobe/desce)
    if (now >= CEIL_MAX && sem > 0) sem = 0;                                        // 95 é o limite
    if (sem > 0 && cap < CEIL_MAX) sem *= clamp((cap - now) / 2, 0, 1);            // teto da época: desacelera perto dele
    // mira x leitura: na subida, o jovem ganha mais mira e o mais velho mais leitura; na queda, a mira cai primeiro
    const up = Math.max(0, sem), down = Math.min(0, sem);
    const mShare = age <= 21 ? 1.25 : age <= 25 ? 1 : 0.65;
    const dm = up * mShare + down + decl * 1.6;
    const dt = up * (2 - mShare) + down + decl * (age <= 28 ? 0.2 : 0.6);
    const fr = d.frac, jit = 0.4 * Math.sqrt(scale);
    const bump = (k, v) => { fr[k] = (fr[k] || 0) + v * scale + (r() - 0.5) * jit; const n = Math.trunc(fr[k]); if (n) { const a0 = p.attrs[k]; p.attrs[k] = clamp(p.attrs[k] + n, 15, 99); if (p.attrs[k] !== a0) alog(st, p, k, p.attrs[k] - a0); fr[k] -= n; } fr[k] = Math.round(fr[k] * 1000) / 1000; if (!fr[k]) delete fr[k]; };
    const wM = trainW(p.role, MECH), wT = trainW(p.role, MIND);
    MECH.forEach((k, i) => bump(k, dm >= 0 ? dm * wM[i] : dm));
    MIND.forEach((k, i) => bump(k, dt >= 0 ? dt * wT[i] : dt));
    if (p.igl) {
      // IGL novo aprende rápido no começo, mais ainda no auge (24 a 30 anos); depois volta ao ritmo normal.
      const lead = p.attrs.leadership, fresh = p.iglSince != null && si(st) - p.iglSince <= 3;
      const boost = fresh && lead < 82 ? (82 - lead) * 0.12 * (age >= 24 && age <= 30 ? 1.3 : age > 30 ? 1.1 : 1) : 0;
      bump("leadership", (age <= 33 ? 0.4 : -0.3) + boost);
    }
    bump("aggression", age >= 27 ? -0.2 : 0);
  }
  const semNoise = r => (r() + r() + r() - 1.5) * 0.8;   // variação pequena do semestre: a mesma em todos os passos
  // Estimativa dos olheiros (p.pa, as estrelas): quanto o jogador ainda deve crescer no ambiente em que está, mais uma
  // incerteza que anda devagar (passeio aleatório) e encolhe com a idade. Depois dos 27 é o nível atual.
  function scoutEstimate(st, p) {
    const d = devProfile(p), age = ageOf(st, p), now = E.ovr(p);
    if (age >= 28) { p.pa = now; return p.pa; }
    let left = 0; for (let a = age; a <= 27; a++) left += growRate(a) * (a === age ? 1 : 2);
    const real = 1 - Math.exp(-left * Math.max(0.45, d.env) * DEV_K * d.work);
    const sd = age <= 18 ? 3 : age <= 21 ? 2 : age <= 24 ? 1.2 : 0.6;
    const r = E.rngFrom(hash(st.seedBase, st.year, st.sem, p.id, "olheiro"));
    d.scout = Math.round((d.scout * 0.5 + gauss(r) * sd * 0.85) * 10) / 10;
    const cap = eraCap(st, p);                             // o olheiro vê o que a cena de hoje deixa ele virar
    p.pa = Math.round(clamp(now + Math.max(0, Math.min(d.tal, cap) - 1.8 - 3 * (1 - Math.min(1, Math.max(0.45, d.env))) - now) * real + d.scout, now, Math.max(now, cap)));
    return p.pa;
  }
  // Jogador recém-criado: o potencial sorteado vira talento escondido e o visível já é a estimativa dos olheiros.
  const scouted = (st, ps) => { for (const p of [].concat(ps || [])) { devProfile(p); scoutEstimate(st, p); } return ps; };
  // Saves de antes do teto de 95: potencial e teto de evolução passam a respeitar o limite (uma vez por save).
  // Saves com a aposta repetida no banco (betOnYouth antes da task 27): cada jogador fica uma vez só no elenco (banco sem
  // repetição e sem quem já é titular). Roda na carga do save (capPotential, chamado só pelo ensureWorld) e na semana 0.
  function rosterFix(st, db) {
    let n = 0;
    for (const t of Object.values(db.teams)) {
      const b = t.bench; if (!b || !b.length) continue;
      const nb = b.filter((x, i) => b.indexOf(x) === i && !t.players.includes(x));
      if (nb.length !== b.length) { t.bench = nb; n++; }
    }
    return n;
  }
  function capPotential(st, db) {
    if (st && st.fr) rosterFix(st, db);
    if ((st.devFix || 0) >= 1) return 0;
    let n = 0;
    for (const p of Object.values(db.players)) {
      if (p.pa > CEIL_MAX) { p.pa = CEIL_MAX; n++; }
      if (p.dev && p.dev.tal > CEIL_MAX) { p.dev.tal = CEIL_MAX; n++; }
    }
    st.devFix = 1;
    return n;
  }
  // Correção de potencial (data/potential.json + anos de nascimento corrigidos em data/bio.json).
  // Roda uma vez por save: sobe pa e o teto de evolução, nunca baixa.
  const PA_FIX = 1;
  // No cenário do zero ninguém é real: um nick igual ao de um jogador da base não vale nada. Antes valia, e o fictício
  // recebia o nascimento e o potencial do xará (um sueco de 3 anos na fnatic em 2005). Quem começou a temporada tinha de
  // 17 a 25 anos; quem aparece mais novo do que isso ganha uma idade dessa faixa de volta.
  function applyPotential(st, db, D) {
    if (st.scene) {
      let n = 0;
      for (const p of Object.values(db.players)) if (p.src === "z" && p.born && st.scene.start - p.born < 17) { p.born = st.scene.start - 17 - hash(st.seedBase, p.id, "idade") % 9; n++; }
      st.paFix = PA_FIX;
      return n;
    }
    if ((st.paFix || 0) >= PA_FIX) return 0;
    const pot = (D && D.potential) || {}, bio = (D && D.bio) || {};
    let n = 0;
    for (const p of Object.values(db.players)) {
      if (p.ret || p.src === "g") continue;
      let hit = false;
      const b = bio[p.nick];
      if (b && b[1] && b[2] === "k" && p.born && p.born !== b[1]) { p.born = b[1]; hit = true; }
      const want = pot[p.nick];
      if (want && (p.pa || 0) < want) { p.pa = want; hit = true; }
      if (hit && p.dev && p.dev.tal != null) p.dev.tal = Math.min(CEIL_MAX, Math.max(p.dev.tal, p.pa));
      if (hit) n++;
    }
    st.paFix = PA_FIX;
    return n;
  }
  // Toda semana: 1/26 da evolução do semestre.
  function developWeek(st, db, ctx) {
    const S0 = si(st);
    const fresh = !st.devW || st.devW.si !== S0;
    if (fresh) st.devW = { si: S0, n: 0 };
    if (st.devW.n >= 26) return;
    const gr = growth(st);
    if (!gr) { st.devW.n++; return; }                      // evolução congelada (regra da temporada)
    const ann = st.devW.ann = st.devW.ann || {}, notes = [];
    const wm = weightedMaps(st), weeks = st.devW.n + 1, scr = WR(st, "scrims") ? scrimMap(st, db) : null;
    for (const p of Object.values(db.players)) {
      if (p.ret) continue;
      const d = devProfile(p);
      if (!d.hist.length) d.hist.push({ y: st.year, s: st.sem, o: E.ovr(p), start: true });
      if (fresh || d.semSi !== S0) {                       // começo do semestre do jogador: choque e recuperação
        d.semSi = S0; d.env0 = d.env;
        d.shockS = Math.round(drawShock(st, p) * 10) / 10;
        d.recS = Math.round(Math.min(d.rec || 0, 1.2) * 10) / 10; d.rec = Math.round(((d.rec || 0) - d.recS) * 10) / 10;
      }
      // ambiente da semana: o que ele jogou até aqui no semestre (nas 4 primeiras semanas, misturado com o anterior)
      const now = envOf(st, p, wm, weeks, scr);
      d.env = Math.round((weeks < 4 ? ((d.env0 ?? 0.55) * (4 - weeks) + now * weeks) / 4 : now) * 100) / 100;
      const noise = semNoise(E.rngFrom(hash(st.seedBase, st.year, st.sem, p.id, "dev")));
      const b0 = E.ovr(p);
      devStep(st, p, gr / SEM, E.rngFrom(hash(st.seedBase, st.year, st.sem, st.week, p.id, "devw")), noise);
      // Plantão: salto ou queda forte da evolução no semestre (uma vez por jogador no semestre)
      const o1 = E.ovr(p), acc = st.devW.acc = st.devW.acc || {};
      if (o1 !== b0) { acc[p.id] = (acc[p.id] || 0) + o1 - b0; if (!acc[p.id]) delete acc[p.id]; }
      const dv = acc[p.id] || 0, age = ageOf(st, p);
      if (!ann[p.id] && ((dv >= 2 && o1 >= 72) || (dv <= -2 && o1 - dv >= 78))) { ann[p.id] = 1; notes.push({ p, o0: o1 - dv, o1, age }); }
    }
    st.devW.n++;
    if (ctx && notes.length) for (const x of notes.sort((a, b) => Math.abs(b.o1 - b.o0) - Math.abs(a.o1 - a.o0) || b.o1 - a.o1).slice(0, 3)) {
      const t = x.p.team && db.teams[x.p.team], de = t ? ` (${t.name})` : " (sem equipe)";
      ctx.news(st, st.week, x.o1 > x.o0
        ? (x.age <= 21 ? `${x.p.nick}${de}, de ${x.age} anos, não para de evoluir: OVR ${x.o0} para ${x.o1} neste semestre.` : `${x.p.nick}${de} vive o melhor momento da carreira: OVR ${x.o0} para ${x.o1} neste semestre.`)
        : `${x.p.nick}${de} sente a idade aos ${x.age}: OVR ${x.o0} para ${x.o1} neste semestre.`, "jovens");
    }
  }
  // Fim do semestre: aplica o que faltar (tudo, num save de antes da evolução semanal) e fecha o balanço do semestre.
  function develop(st, db, ctx) {
    const moves = [], S0 = si(st);
    const done = st.devW && st.devW.si === S0 ? st.devW.n : 0, scale = Math.max(0, 26 - done) / SEM;
    for (const p of Object.values(db.players)) {
      if (p.ret) continue;
      const d = devProfile(p), age = ageOf(st, p);
      if (!d.hist.length) d.hist.push({ y: st.year, s: st.sem, o: E.ovr(p), start: true });
      const before = d.hist[d.hist.length - 1].o;
      if (scale > 0 && growth(st)) { const r = E.rngFrom(hash(st.seedBase, st.year, st.sem, p.id, "dev")); devStep(st, p, scale * growth(st), r, semNoise(r)); }
      const after = E.ovr(p);
      d.hist.push({ y: st.year, s: st.sem, o: after, env: d.env, sh: d.shockS || 0 });
      if (d.hist.length > 30) d.hist.shift();
      delete d.shockS; delete d.recS; delete d.env0;
      scoutEstimate(st, p);                                 // olheiros revisam o potencial (as estrelas)
      if (after !== before) moves.push({ p, d: after - before, age, after });
    }
    const up = moves.filter(m => m.d > 0).sort((a, b) => b.d - a.d || b.after - a.after).slice(0, 6);
    const down = moves.filter(m => m.d < 0).sort((a, b) => a.d - b.d).slice(0, 4);
    if (up.length) feed(st, "evolucao", `Quem mais evoluiu no semestre: ${up.map(m => `${m.p.nick} (${m.age}, +${m.d}, agora ${m.after})`).join(", ")}.`, { pids: up.map(m => m.p.id) });
    if (down.length) feed(st, "evolucao", `Quem mais caiu: ${down.map(m => `${m.p.nick} (${m.age}, ${m.d}, agora ${m.after})`).join(", ")}.`, { pids: down.map(m => m.p.id) });
    for (const m of up.filter(m => m.d >= 3 && m.after >= 85)) ctx.news(st, 26, `${m.p.nick}, de ${m.age} anos, dá um salto no semestre: OVR ${m.after - m.d} para ${m.after}.`, "info");
    return moves;
  }

  // ---------- Fim de semestre ----------
  // Por semestre: até 4% com 21 anos ou mais e 2% antes disso, com a região sem profissionalização (1); zero a partir de 4.
  // Estrela para com metade da chance.
  function jobQuit(st, p, age) {
    if (!st.scene || !st.scene.regions || age >= 30) return 0;
    const z = st.scene.regions[bigOf(p.country)]; if (!z) return 0;
    const pf = clamp((4 - z.prof) / 3, 0, 1);
    return pf * (age >= 21 ? 0.04 : 0.02) * (isStar(st, p) ? 0.5 : 1);
  }
  function retireChance(age) {
    // Por ano: 2% aos 30, cresce rápido e chega a uns 95% aos 37; quem passa disso tem chance mínima de seguir.
    if (age < 30) return 0;
    return Math.min(0.985, 0.02 * Math.exp(0.55 * (age - 30)));
  }
  // Aposentado enxuto: o save crescia sem parar porque cada aposentado guardava a evolução inteira e os 16 últimos
  // torneios. Fica o que as telas mostram: atributos, o histórico de OVR (gráfico e recordes) e os 6 últimos torneios.
  // Roda uma vez por aposentado (marca p.slim), inclusive em saves antigos.
  const RET_PEV = 6;
  function slimRetired(st, db) {
    for (const p of Object.values(db.players)) {
      if (!p.ret || p.slim) continue;
      const h = (p.dev && p.dev.hist) || [];
      p.dev = { hist: h.map(x => x.start ? { y: x.y, s: x.s, o: x.o, start: true } : { y: x.y, s: x.s, o: x.o }) };
      delete p.ct; delete p.mor; delete p.wear; delete p.burn; delete p.wantsOut;
      const l = st.pev && st.pev[p.id]; if (l && l.length > RET_PEV) l.splice(0, l.length - RET_PEV);
      p.slim = 1;
    }
  }
  function semesterEnd(st, db, ctx) {
    if (!st.mkt) return;
    if (ctx) CTXX = ctx;
    const r = st._r = E.rngFrom(hash(st.seedBase, st.year, st.sem, "mkt-end"));
    st._win = true;
    const pct = st._pct = rankPct(st, db, ctx);
    const S = si(st), w = 26;
    const touched = new Set();
    burnoutEnd(st, db, ctx, r, S);
    nationalTitles(st, db, ctx);
    slimRetired(st, db);
    // 1. Aposentadorias e jovens: acontecem quando a janela abre (windowOpen). Save antigo que chegou aqui sem isso: faz agora.
    if (!st.mkt.opened || st.mkt.opened !== S) windowOpen(st, db, ctx);
    for (const g of st.mkt.retGaps || []) touched.add(g);
    delete st.mkt.retGaps;
    // 1b. Empréstimos que terminam: o jogador volta para o dono
    for (const g of loanReturns(st, db, ctx)) touched.add(g);
    // 2. Contratos que terminam: renova ou libera
    for (const p of Object.values(db.players)) {
      if (p.ret || !p.ct || p.ct.end > S) continue;
      // Contrato de emprestado que acaba com o empréstimo ainda em curso (só com o estado forçado: loanOk impede): ninguém
      // renova, o jogador sai livre e o empréstimo acaba.
      const own = p.loan ? db.teams[p.loan.from] : null, holder = db.teams[p.team];
      const t = own || holder; if (!t) { p.ct = null; continue; }
      if (!own && !p.ct.talk && !isManaged(st, t.id)) renewalTalk(st, db, t, p, pct, ctx, r, true);   // quem chegou no fim sem conversa decide agora (equipe gerida: só se o gestor renovou)
      if (p.ct.end > S) continue;                                             // renovou
      const starter = !!holder && holder.players.includes(p.id), role = p.role;
      feed(st, "saida", `${p.nick} deixa a ${t.name} ao fim do contrato${p.ct.talk === "refused" ? " (recusou a renovação)" : ""}${own ? ` (estava emprestado à ${holder ? holder.name : "outra equipe"})` : ""} e vira agente livre.`, { teams: [t.id, ...(own && holder ? [holder.id] : [])], pid: p.id });
      release(st, db, p, "fim");
      if (p.loan) { delete p.loan; loansDirty(); }
      p.exTeam = { id: t.id, until: S + 1 };                                  // não volta para a mesma equipe logo em seguida
      if (starter) touched.add(holder.id + "|" + role);
    }
    for (const k of touched) { const [id, role] = k.split("|"); const t = db.teams[id]; if (t && !t.disbanded) fillGap(st, db, t, pct, ctx, role); }
    // 3. Disband de line (a organização dispensa os titulares e monta outra) e, muito raramente, saída do circuito
    // Cenário do zero: o tamanho de cada região segue a economia dela (CSScene.economy); sem economia, o de sempre.
    const reg0 = (st.scene && st.scene.target) || st.mkt.regionCount || {};
    // Renovação do circuito (regra world.churn, 0 a 1): sorteio próprio, para a regra desligada não mudar o resto.
    const churn = WR(st, "churn") || 0, rc = E.rngFrom(hash(st.seedBase, S, "renovacao"));
    for (const id of [...st.teams]) {
      const t = db.teams[id]; if (!t || t.disbanded || isManaged(st, id)) continue;
      const h = st.eloHist[id] || [], start = h[0] || st.elo[id], drop = start - st.elo[id];
      const pc = pct[id] ?? 0.3;
      // Sem organização: uma org contrata o elenco (30% mais 45% pela posição no ranking) ou, passado um ano, ele se desfaz.
      // Cenário do zero: com a região amadora quase não há organização para contratar, e o clã dura mais (as duas chances
      // valem de 15% e 12% com profissionalização até 1,45 e 1,36 até o valor cheio com 4).
      if (t.orgless === true) t.orgless = { since: S, from: null };   // marcada nos dados (clã, mix) e recém-ativada
      if (t.orgless) {
        const ro = E.rngFrom(hash(st.seedBase, S, id, "sem-org")), age = S - t.orgless.since;
        const zr = st.scene && st.scene.regions && st.scene.regions[t.home || t.region], pf = zr ? (zr.prof - 1) / 3 : 1;
        if (t.players.length < 4) { leave(st, db, t, ctx, "sem organização, o elenco se desfez"); continue; }   // perdeu os jogadores
        if (age >= 1 && ro() < (0.3 + 0.45 * pc) * clamp(pf, 0.15, 1) && takeOver(st, db, t, pct, ctx, "orgless")) continue;
        if (age >= 2 && ro() < (pc < 0.5 ? 0.6 : 0.3) * clamp(pf, 0.12, 1)) { leave(st, db, t, ctx, "sem organização, o elenco se desfez"); continue; }
        continue;
      }
      // Sair do CS: só numa decisão rara da organização (sem dinheiro, ela é obrigada a vender, não fecha).
      if (r() < 0.001) { orgLeave(st, db, t, ctx, "a organização desistiu do CS"); continue; }
      // Saída conforme a posição: 0,3% por semestre no top 10% do ranking, 1,5% no terço de cima, 3% no resto.
      if (churn && rc() < churn * (pc >= 0.89 ? 0.003 : pc >= 0.66 ? 0.015 : 0.03) * (t.big ? 0.5 : 1)) { orgLeave(st, db, t, ctx, pc >= 0.66 ? "a organização mudou de rumo e deixou o CS" : "o projeto não se pagou"); continue; }
      // Cenário do zero, sem dinheiro no CS: o patrocinador sai e a organização fecha. Metade das vezes o elenco segue
      // junto numa organização nova (com os pontos); na outra metade, cada um vai para um lado.
      const fold = st.scene && st.scene.regions && st.scene.regions[t.home || t.region] ? 0.05 * clamp((4 - st.scene.regions[t.home || t.region].prof) / 3, 0, 1) : 0;
      // A posição no ranking e a marca seguram o patrocinador (keepF). Metade das vezes outra organização fica com o elenco,
      // menos quando a região tem muitas equipes sem organização para contratar.
      if (fold && rc() < fold * (churn || 1) * keepF(t, pc)) {
        if (rc() < 0.5 * clamp(1 - 1.5 * orglessShare(st, db, t.home || t.region), 0.2, 1) && takeOver(st, db, t, pct, ctx, "fold")) continue;
        orgLeave(st, db, t, ctx, "o patrocinador saiu e a organização fechou"); continue;
      }
      let ch = 0.004;
      if (drop >= 120 && pc < 0.5) ch += 0.06;
      if (pressOf(st, id) >= 1.5) ch += 0.05;
      if (CO().pressure(st, db, t, { feed, news: ctx.news, pct }, pressOf(st, id))) ch *= 0.35;   // a diretoria troca o técnico antes do elenco
      if (r() < ch) disband(st, db, t, pct, ctx, drop >= 120 ? "maus resultados" : pressOf(st, id) >= 1.5 ? "elenco rendendo abaixo do esperado" : "decisão da organização");
    }
    if (st.scene || st.fr) orgWear(st, db, pct, ctx);   // franquia: a crise pode pôr a vaga à venda (CSLeague.semesterEnd)
    if (churn) cycles(st, db, pct, ctx, churn, E.rngFrom(hash(st.seedBase, S, "ciclo")));
    if (churn) breakouts(st, db, pct, ctx, churn, rc);
    if (churn) buyCores(st, db, pct, ctx, churn, E.rngFrom(hash(st.seedBase, S, "core")));
    // 4. Organizações novas para repor a região
    const count = {};
    st.teams.forEach(id => { const t = db.teams[id]; if (t && !t.disbanded) count[t.region] = (count[t.region] || 0) + 1; });
    const total0 = Object.values(reg0).reduce((a, b) => a + b, 0);
    for (const reg of Object.keys(reg0)) while ((count[reg] || 0) < reg0[reg] && st.teams.length < total0) { if (!createOrg(st, db, reg, pct, ctx)) break; count[reg] = (count[reg] || 0) + 1; }
    // Região encolhendo (cenário do zero): a organização mais fraca sai do CS, no máximo uma por semestre e região.
    if (st.scene && st.scene.target) for (const reg of Object.keys(reg0)) if ((count[reg] || 0) > reg0[reg] + 2) {
      const weak = st.teams.map(id => db.teams[id]).filter(t => t && !t.disbanded && t.region === reg && !isManaged(st, t.id)).sort((a, b) => (st.elo[a.id] || 0) - (st.elo[b.id] || 0))[0];
      if (weak) orgLeave(st, db, weak, ctx, "o patrocínio da região secou");
    }
    // 5. Apostas em jovens (a nova geração surgiu quando a janela abriu; as equipes geridas tiveram a primeira chance)
    betOnYouth(st, db, pct, ctx, r);
    // 6. Janela entre semestres: todo mundo pode se mexer, com mais vontade
    const locked = new Set();
    // Rumores: a equipe vai direto atrás do alvo (confirmado por fontes: 75% de chance de tentar; especulação: 35%).
    for (const x of (st.mkt.rum || []).filter(x => x.si === S && !x.done)) {
      const t = db.teams[x.t], c = db.players[x.pid], out = db.players[x.out];
      if (!t || t.disbanded || !c || c.ret || !c.team || c.team === t.id || !out || out.team !== t.id || isManaged(st, c.team)) continue;
      if (r() > (x.conf ? 0.75 : 0.35) || !regionOk(db, t, [...t.players.filter(y => y !== out.id), c.id], st) || !capFits(st, db, t, c, pct)) continue;
      x.res = String(attempt(st, db, t, c, out, pct, locked, ctx, r, false, false, {}));
    }
    for (const id of st.teams) { const t = db.teams[id]; if (t && t.proj && !t.disbanded && !isManaged(st, id)) for (let k = 0; k < 3; k++) tryUpgrade(st, db, t, pct, locked, ctx, r, true); }
    for (let pass = 0; pass < 2; pass++) for (const id of st.teams) { const t = db.teams[id]; if (t && !t.disbanded && !isManaged(st, id) && r() < 0.25 + 0.2 * Math.min(pressOf(st, id), 2)) tryUpgrade(st, db, t, pct, locked, ctx, r, true); }
    if (acOn(st)) ACm().windowPass(st, db, pct, locked, ctx, r);
    saleWindow(st, db, pct, ctx);
    // Bootcamp da janela: o elenco que vai jogar o próximo semestre treina junto; duplas antigas são esquecidas.
    for (const id of st.teams) { const t = db.teams[id]; if (t && !t.disbanded) { CH.initTeam(st, db, t, si(st)); CH.weekly(st, db, t, p => ageOf(st, p), 6 + 7 * CO().chemExtra(db, t)); CH.prune(t); } }
    roleChecks(st, db, ctx);
    styleDrift(st, db, r);
    clearIntl(db);                                      // a abertura para estrangeiros vale só para a janela
    delete st._r; delete st._pct; delete st._win;
  }
  // Semana 0 (pré-temporada): depois da rotina de fim de semestre (aposentadorias, base, contratos), as equipes da IA
  // fecham buracos no elenco e algumas ainda fazem um ajuste. Sem jogos.
  function preseason(st, db, ctx) {
    if (!st.mkt) return;
    if (ctx) CTXX = ctx;
    if (st.fr) preMarket(st, db, ctx);   // franquia, todo semestre: mercado livre e, depois dele, preenchimento dos elencos
    const r = st._r = E.rngFrom(hash(st.seedBase, st.year, st.sem, "mkt-pre"));
    st._win = true;
    const pct = st._pct = rankPct(st, db, ctx), locked = new Set();
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || t.disbanded || isManaged(st, id)) continue;
      if (t.players.length < 5) fillGap(st, db, t, pct, ctx, null);
    }
    for (const id of st.teams) { const t = db.teams[id]; if (t && !t.disbanded && !isManaged(st, id) && r() < 0.12 + 0.1 * Math.min(pressOf(st, id), 2)) tryUpgrade(st, db, t, pct, locked, ctx, r, true); }
    if (acOn(st)) ACm().windowPass(st, db, pct, locked, ctx, r);
    saleWindow(st, db, pct, ctx);
    saleDeadline(st, db, ctx);   // franquia: o banco fecha a semana 0 dentro do limite
    if (st.fr) gmExpire(st);      // e as propostas da semana 0 acabam com ela
    for (const id of st.teams) { const t = db.teams[id]; if (t && !t.disbanded) { CH.initTeam(st, db, t, si(st)); CH.prune(t); } }
    CO().windowStep(st, db, { feed, news: ctx.news, pct, pressOf: id => pressOf(st, id), managed: id => isManaged(st, id) });   // técnicos (sorteios próprios)
    delete st._r; delete st._pct; delete st._win;
  }
  // Franquia, semana 0 de todo semestre: mercado livre antes da 1ª rodada, sem ordem de draft. A cada rodada, cada
  // equipe com elenco incompleto (fora as geridas) olha os livres que mais quer (evalFor e perfil, um AWPer e um IGL
  // quando faltam), fica com os que cabem no teto, no máximo por contrato e no limite de imports e faz uma oferta (frOffer)
  // ao melhor deles, pesando a chance de ele aceitar. Cada livre fica com a proposta que mais o atrai (acceptP: a oferta
  // contra o justo, a vaga de designado, a vaga de titular e, com peso menor, a força do time) se ela passar de PRE_MIN.
  // Sem nenhuma oferta numa rodada, o mercado fecha e o preenchimento automático (fillTeam) completa quem tiver menos de 5.
  // No 1º semestre (st.fr.pre, depois do desmonte) o núcleo é refeito e quem começou vazio ganha o ELO pela força do
  // elenco (eloFor), como no fillStart dos outros cenários.
  const PRE_MIN = 0.25, PRE_ROUNDS = 40, PRE_LOOK = 8;
  function preMarket(st, db, ctx) {
    if (!st.fr) return;
    if (ctx) CTXX = ctx;
    const pre = st.fr.pre; delete st.fr.pre;
    rosterFix(st, db);
    const r = E.rngFrom(hash(st.seedBase, st.year, st.sem, "pre-mercado"));
    const keep = [st._r, st._pct, st._win];
    st._r = r; st._win = true;
    const pct = st._pct = boardPct(st, db, ctx);
    const live = t => t && t.lg && !t.disbanded && t.active !== false;
    const open = () => st.teams.map(id => db.teams[id]).filter(t => live(t) && !isManaged(st, t.id) && t.players.length < 5);
    for (let k = 0; k < PRE_ROUNDS; k++) {
      const teams = open(); if (!teams.length) break;
      for (let i = teams.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [teams[i], teams[j]] = [teams[j], teams[i]]; }
      const fas = Object.values(db.players).filter(c => isFree(st, c) && ageOf(st, c) >= 17);
      const offers = new Map();
      let up = 0;
      for (const t of teams) {
        const awp = hasRole(db, t.players, "AWPer"), igl = hasIgl(db, t.players);
        const kids = acOn(st) && t.acad ? t.acad.ids.map(id => db.players[id]).filter(c => isYouth(st, c)) : [];
        const look = [...fas, ...kids].filter(c => !(c.role === "AWPer" && awp))
          .map(c => ({ c, u: evalFor(st, t, c) + recruitFit(db, t, c) + (!awp && c.role === "AWPer" ? 0.04 : 0) + (!igl && c.igl ? 0.04 : 0) + (c.acad ? ACm().bonus(st, t, c) : 0) }))
          .sort((a, b) => b.u - a.u);
        let best = null, n = 0;
        for (const x of look) {
          if (n >= PRE_LOOK) break;
          if (offProfile(db, t, x.c) || !regionOk(db, t, [...t.players, x.c.id], st) || !capFits(st, db, t, x.c, pct)) continue;
          n++;
          const ap = acceptP(st, db, x.c, t, pct);
          if (ap < PRE_MIN && !x.c.acad) continue;
          const v = x.u + 0.1 * ap;
          if (!best || v > best.v) best = { t, c: x.c, ap, v };
        }
        if (best && best.c.acad) { if (ACm().promote(st, db, t, best.c, null, pct, ctx)) up++; }   // o jovem da casa sobe direto
        else if (best) { const l = offers.get(best.c.id) || []; l.push(best); offers.set(best.c.id, l); }
      }
      if (!offers.size && !up) break;
      for (const l of offers.values()) {
        const o = l.sort((a, b) => b.ap - a.ap || (pct[b.t.id] ?? 0) - (pct[a.t.id] ?? 0))[0], t = o.t, c = o.c;
        if (c.acad) continue;   // a reposição de uma academia levou o livre nesta rodada
        const len = sign(st, db, t, c, 0, "livre", pct);
        const dp = !!(c.ct && c.ct.dp), rivals = l.length - 1;
        const txt = `${t.name} contrata o agente livre ${c.nick} na pré-temporada (${len} semestres, ${money(c.ct.sal)} por semestre${dp ? ", como jogador designado" : ""})${rivals ? `; ${rivals > 1 ? `outras ${rivals} equipes` : "outra equipe"} também ${rivals > 1 ? "fizeram" : "fez"} proposta` : ""}.`;
        feed(st, "livre", txt, { teams: [t.id], pid: c.id });
        if (ctx && (dp || E.ovr(c) >= 85)) ctx.news(st, 0, txt, "transfer");
      }
    }
    [st._r, st._pct, st._win] = keep;
    for (const id of st.teams) { const t = db.teams[id]; if (live(t) && t.players.length < 5 && !isManaged(st, id)) fillTeam(st, db, id, ctx); }
    if (!pre) return;
    const empty = new Set(pre.empty || []);
    for (const id of st.teams) {
      const t = db.teams[id]; if (!live(t)) continue;
      t.core = [...t.players];
      if (empty.has(id) && t.players.length) { if (ctx) ctx.provisional(st, id, 16); st.elo[id] = eloFor(st, db, t); st.eloHist[id] = [st.elo[id]]; }
    }
  }
  // ---------- Finanças da janela ----------
  // Patrocínio se aproxima do que a posição da equipe atrai; eventos de organização; a diretoria define o orçamento de
  // transferências da janela (uma fração do caixa livre, pela ambição da org).
  const ambOf = t => t.amb != null ? t.amb : 0.45 + 0.3 * ((hash(t.id, "ambição") % 1000) / 1000);   // t.amb: definida no editor
  function financeWindow(st, db, pct, ctx, r) {
    const S = si(st), w = 26;
    st.mkt.orgEv = (st.mkt.orgEv || []).filter(x => x.si >= S - 8);
    const prevWin = st._win; st._win = true;
    const LG = st.fr && LGm();
    if (LG) LG.money(st, db);   // franquia: o fator de dinheiro de cada liga anda antes da cota
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || t.disbanded) continue;
      const pc = pct[id] ?? 0.3, gm = isManaged(st, id);
      // Franquia com vaga: cota da liga (40% do teto) e multa de quem fecha o semestre com a folha abaixo do piso.
      if (LG && t.lg && t.slot) {
        ledger(st, t, 0.4 * LG.capOf(st, t.lg), "Cota da liga");
        const gap = LG.floorOf(st, t.lg) - payroll(db, t);
        if (gap > 0) ledger(st, t, -gap, "Multa do piso salarial");
      }
      const sp0 = sponsorOf(pc, st, t) * (t.orgless ? 0.25 : 1);   // sem organização, quase nenhum patrocínio
      t.spon = Math.round((t.spon ?? sp0) + (sp0 - (t.spon ?? sp0)) * 0.35);
      if (t.proj && t.proj.si < S) delete t.proj;
      const x = r();
      if (x < 0.04) {
        const k = 1.25 + r() * 0.35; t.spon = Math.round(t.spon * k);
        st.mkt.orgEv.push({ si: S, k: "patrocinio", t: id });
        feed(st, "org", `${t.name} fecha com um patrocinador novo: a receita de patrocínio sobe ${Math.round((k - 1) * 100)}%.`, { teams: [id] });
        if (pc > 0.4) ctx.news(st, w, `${t.name} anuncia um patrocinador novo, o maior da história da organização.`, "mercado");
      } else if (x < 0.055) {
        const inj = round((1500000 + r() * 2500000) * (zMoney(st, t) ?? 1), 50000); ledger(st, t, inj, "Aporte do novo dono");
        st.mkt.orgEv.push({ si: S, k: "compra", t: id, v: inj });
        feed(st, "org", `${t.name} é comprada por um grupo de investimento, que coloca ${money(inj)} no caixa.`, { teams: [id] });
        ctx.news(st, w, `${t.name} tem dono novo: um grupo de investimento compra a organização e põe ${money(inj)} no caixa.`, "mercado");
      } else if (x < 0.067 && !gm && pc >= 0.3 && pc <= 0.92) {
        const inj = round((6000000 + r() * 4000000) * (zMoney(st, t) ?? 1), 100000); ledger(st, t, inj, "Investimento: projeto supertime");
        t.proj = { si: S, v: inj };
        st.mkt.orgEv.push({ si: S, k: "supertime", t: id, v: inj });
        feed(st, "org", `${t.name} recebe ${money(inj)} de um investidor para montar um supertime.`, { teams: [id] });
        ctx.news(st, w, `Projeto supertime: ${t.name} recebe ${money(inj)} de um investidor e vai atrás de estrelas na janela.`, "mercado");
      }
      t.tb = Math.max(0, Math.round(freeCash(st, db, t) * (t.proj ? 0.95 : ambOf(t))));
      if (t.crisis && t.crisis.until >= S && !gm) t.tb = 0;   // organização em crise: diretoria congela as contratações
    }
    st._win = prevWin;
  }
  // Fim do Major, janela abrindo: aposentadorias (com um jovem da mesma região para cada aposentado) e a nova geração.
  // Tudo antes da virada, para as equipes geridas poderem contratar os jovens e repor quem parou.
  function windowOpen(st, db, ctx) {
    if (!st.mkt) return;
    const S = si(st), w = 26;
    if (st.mkt.opened === S) return;
    st.mkt.opened = S;
    if (st.fr) LGm().residency(st, db);   // franquia: o semestre jogado vira residência antes das contratações da janela
    const r = E.rngFrom(hash(st.seedBase, st.year, st.sem, "mkt-open"));
    const pct = rankPct(st, db, ctx);
    markHot(st);                                        // fase vencedora do semestre que acaba
    financeWindow(st, db, pct, ctx, E.rngFrom(hash(st.seedBase, st.year, st.sem, "financas")));
    bootcamps(st, db);
    debtWindow(st, db, pct, ctx);
    benchExcess(st, db, ctx);
    eraHiring(st, db);
    markIntl(st, db, ctx);
    const gaps = [];
    // Aposentadorias (metade da chance anual por semestre). Cada aposentado abre espaço para um jovem da mesma região.
    const retirees = [], ac = acOn(st);
    for (const p of Object.values(growth(st) ? db.players : {})) {   // evolução congelada: ninguém se aposenta
      if (p.ret || p.acad) continue;   // franquia: jogador de academia não se aposenta
      const age = ageOf(st, p);
      let ch = 1 - Math.sqrt(1 - retireChance(age));
      // Quem não acha equipe desiste, em qualquer idade: livre fraco (OVR abaixo de 70) depois de um ano, jovem de até
      // 22 anos depois de dois anos sem contrato. Sem isso a base de jogadores crescia sem parar.
      const idle = !p.team && p.faSince != null ? S - p.faSince : 0;
      let quit = false;
      if (idle >= 2 && age >= 28) ch = Math.max(ch, 0.15);                         // parado há um ano
      if (idle >= 2 && E.ovr(p) < 70 && ch < 0.35) { ch = 0.35; quit = true; }
      if (idle >= 4 && age <= 22 && ch < 0.5) { ch = 0.5; quit = true; }
      // Cenário do zero, com salário baixo: muitos param cedo para estudar ou trabalhar. Some com a profissionalização.
      const job = !quit && ch < 0.3 && jobQuit(st, p, age);
      if (job && r() < job) {
        const t = p.team && db.teams[p.team], was = t && t.players.includes(p.id) ? { t, role: p.role } : null;
        feed(st, "aposenta", `${p.nick}, de ${age} anos, deixa o CS para ${age <= 22 ? "estudar" : "trabalhar"}: o salário não dá para viver${t ? `. Sai da ${t.name}` : ""}.`, { teams: t ? [t.id] : [], pid: p.id });
        if (t && (pct[t.id] ?? 0) > 0.5) ctx.news(st, w, `${p.nick} deixa a ${t.name} e o CS para ${age <= 22 ? "estudar" : "trabalhar"}: o salário não dá para viver.`, "info");
        release(st, db, p, "aposentou"); p.ret = { y: st.year, s: st.sem, age, job: true };
        if (was) gaps.push(was.t.id + "|" + was.role);
        retirees.push(p); continue;
      }
      if (ch > 0 && r() < ch) {
        if (ac && ACm().retire(st, db, p)) continue;   // jovem da lista que nunca jogou pela franquia: sai do save
        const t = p.team && db.teams[p.team];
        if (quit && age < 28) feed(st, "aposenta", `${p.nick}, de ${age} anos, desiste do CS competitivo depois de ${Math.round(idle / 2 * 10) / 10 === 1 ? "um ano" : `${String(idle / 2).replace(".", ",")} anos`} sem equipe.`, { pid: p.id });
        else feed(st, "aposenta", `${p.nick} se aposenta aos ${age} anos${t ? `, deixando a ${t.name}` : ""}.`, { teams: t ? [t.id] : [], pid: p.id });
        if (age >= 32 && t && (pct[t.id] ?? 0) > 0.6) ctx.news(st, w, `${p.nick} anuncia a aposentadoria aos ${age} anos.`, "info");
        const was = t && t.players.includes(p.id) ? { t, role: p.role } : null;
        release(st, db, p, "aposentou");
        p.ret = { y: st.year, s: st.sem, age };
        if (quit) p.ret.quit = true;
        if (was) gaps.push(was.t.id + "|" + was.role);
        if (!quit) retirees.push(p);          // quem desistiu por falta de equipe não abre vaga para um jovem
      }
    }
    CO().retirees(st, db, retirees.filter(p => !p.ret.job));   // ex-jogadores que viram técnicos
    // Notícia da janela: quantos largaram o CS para estudar ou trabalhar (cenário do zero, salário baixo).
    const jobs = retirees.filter(p => p.ret.job);
    if (jobs.length >= 3) { const ns = jobs.slice().sort((a, b) => E.ovr(b) - E.ovr(a)).map(p => p.nick); ctx.news(st, w, `${jobs.length} jogadores largam o CS nesta janela para estudar ou trabalhar, porque o salário não dá para viver: ${ns.slice(0, 4).join(", ")}${ns.length > 4 ? " e outros" : ""}.`, "decline"); }
    if (retirees.length && !ac) {   // franquia com academias: os jovens nascem nas academias (CSAcademy)
      const means = regionMeans(st, db);
      const kids = scouted(st, retirees.map(p => Y.replacement(st, db, COUNTRIES, bigOf(p.country), p.country, `${st.seedBase}|${st.year}|${st.sem}|rep|${p.id}`, { means })));
      for (const k of kids) { k.faSince = S; k.hist = [{ y: st.year, s: st.sem, w: 26, k: "surge", from: null, to: null, fee: 0 }]; k.prospect = true; }
      const by = {}; kids.forEach(k => by[k.gen.reg] = (by[k.gen.reg] || 0) + 1);
      feed(st, "geracao", `Para cada aposentado, surge um jovem da mesma região: ${kids.length} no total (${Object.entries(by).map(([r, n]) => `${r} ${n}`).join(", ")}).`, { pids: kids.map(k => k.id) });
    }
    st.mkt.retGaps = gaps.filter(g => !isManaged(st, g.split("|")[0]));
    if (ac) ACm().windowOpen(st, db, ctx);               // academias: saída aos 19 e vagas repostas (no lugar da leva)
    if (!growth(st)) return;                              // nem nova geração
    if (!ac) newGeneration(st, db, ctx);
    goldenGeneration(st, db, pct, ctx);
    randomBoom(st, ctx);
  }
  // Média de potencial dos jovens de cada região, recalculada pelo estado atual: 78 + metade da diferença entre o nível
  // da região (média do OVR dos 40 melhores ativos) e a média das três regiões.
  function regionMeans(st, db) {
    const lv = {};
    for (const reg of ["Europa", "Américas", "Ásia"]) {
      const l = Object.values(db.players).filter(p => !p.ret && bigOf(p.country) === reg).map(p => E.ovr(p)).sort((a, b) => b - a).slice(0, 40);
      lv[reg] = l.length ? l.reduce((a, b) => a + b, 0) / l.length : 75;
    }
    // O nível atual de cada região só é registrado (tela de dados); o potencial médio dos jovens é o mesmo nas três.
    const out = {};
    for (const reg of Object.keys(lv)) out[reg] = Y.PA_MEAN[reg] ?? 78;
    if (st.mkt) st.mkt.paMean = { y: st.year, s: st.sem, lv: Object.fromEntries(Object.entries(lv).map(([k, v]) => [k, Math.round(v * 10) / 10])), mean: out };
    return out;
  }
  // ---------- Momento das cenas (por país) ----------
  // Cada país que forma jogadores tem uma fase que oscila devagar (passeio aleatório que volta ao centro), de -4 a +4
  // pontos no potencial dos jovens. Assim o Brasil pode viver uma fase forte enquanto a Argentina cai, a Mongólia
  // explodir enquanto a China patina. Muda uma vez por semestre.
  function momentum(st) {
    const S = si(st), m = st.mom = st.mom || { S: -1, v: {} };
    if (m.S === S) return m.v;
    const r = E.rngFrom(hash(st.seedBase, S, "momento"));
    for (const reg of Object.keys(Y.ORIGINS)) for (const cc of Object.keys(Y.ORIGINS[reg])) {
      const g = (r() + r() + r() - 1.5) * 1.6;
      m.v[cc] = Math.round(clamp((m.v[cc] || 0) * 0.85 + g, -4, 4) * 10) / 10;
    }
    m.S = S;
    return m.v;
  }
  // ---------- Cenas em alta (regra world.booms) ----------
  // st.booms[país] = { from, until, why }: por 8 semestres o país forma mais jovens (peso do país ×(1 + 2s), mais um
  // tanto para países pequenos) e melhores (+4s de potencial), com s caindo de 1 a 0 ao longo da fase. Começa com uma
  // geração de ouro do país, com um título histórico (primeiro Major do país, ou primeiro tier 1 de um país pequeno,
  // com 3 titulares dele) e, no cenário do zero, por acaso (uma cena de LAN que explode, 6% por semestre).
  const BOOM_LEN = 8;
  function booms(st) {
    const out = {}; if (!WR(st, "booms")) return out;
    const S = si(st);
    for (const [cc, b] of Object.entries(st.booms || {})) if (S >= b.from && S < b.until) out[cc] = Math.round((1 - (S - b.from) / BOOM_LEN) * 100) / 100;
    return out;
  }
  function startBoom(st, cc, why, ctx) {
    if (!WR(st, "booms")) return false;
    st.booms = st.booms || {};
    const S = si(st), b = st.booms[cc];
    if (b && S < b.until) return false;   // já em alta
    st.booms[cc] = { from: S, until: S + BOOM_LEN, why };
    const t = `Fase de ouro do CS em ${(COUNTRIES[cc] || [cc])[0]}: ${why}.`;
    if (ctx) ctx.news(st, Math.min(st.week, SEM), `${t} O país vai formar mais jovens, e melhores, nos próximos anos.`, "jovens");
    feed(st, "geracao", t, {});
    if (st.scene) (st.scene.marcos = st.scene.marcos || []).push({ y: st.year, s: st.sem, t, k: "boom" });
    return true;
  }
  // País de uma equipe: o de 3 ou mais titulares, se houver.
  function nationOf(db, t) {
    const n = {}; for (const id of t.players.slice(0, 5)) { const p = db.players[id]; if (p) n[p.country] = (n[p.country] || 0) + 1; }
    const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
    return top && top[1] >= 3 ? top[0] : null;
  }
  // Títulos históricos do semestre: primeiro Major de um país, ou primeiro tier 1 de um país pequeno (menos de 4% dos
  // jogadores do circuito).
  function nationalTitles(st, db, ctx) {
    if (!WR(st, "booms")) return;
    const nt = st.natTitles = st.natTitles || {};
    const pros = Object.values(db.players).filter(p => p.team && !p.ret), share = cc => pros.filter(p => p.country === cc).length / Math.max(1, pros.length);
    for (const id of st.teams) for (const x of (st.titles[id] || []).filter(x => x.y === st.year && x.s === st.sem && (x.tier === "t1" || x.tier === "major"))) {
      const t = db.teams[id], cc = t && nationOf(db, t); if (!cc) continue;
      const k = nt[cc] = nt[cc] || { t1: 0, major: 0 }, first = !k[x.tier];
      k[x.tier]++;
      if (first && (x.tier === "major" || share(cc) < 0.04)) startBoom(st, cc, `a ${t.name} ${x.tier === "major" ? "dá ao país o primeiro Major" : "ganha o primeiro título de tier 1 do país"}`, ctx);
    }
  }
  function randomBoom(st, ctx) {
    if (!st.scene || !WR(st, "booms")) return;
    const r = E.rngFrom(hash(st.seedBase, si(st), "boom"));
    if (r() > 0.06) return;
    const small = Object.values(Y.ORIGINS).flatMap(o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(3).map(([cc]) => cc)).filter(cc => COUNTRIES[cc]);   // fora dos 3 maiores de cada região
    if (small.length) startBoom(st, small[Math.floor(r() * small.length)], "uma cena de LAN que ninguém olhava explode e lota os cybercafés", ctx);
  }
  // Geração de ouro: rara (cerca de uma a cada quatro janelas). Cinco jovens fortes do mesmo país surgem jogando juntos
  // fora do circuito; uma org fraca da mesma região pode dispensar a line inteira para contratar os cinco.
  // o.force (pula o sorteio) e o.cc (país): só para testes.
  function goldenGeneration(st, db, pct, ctx, o = {}) {
    const S = si(st), r = E.rngFrom(hash(st.seedBase, S, "ouro"));
    if (r() > 0.25 && !o.force) return;
    const mom = momentum(st), regs = Object.keys(Y.ORIGINS), bm = booms(st);
    const pool = {}; for (const reg of regs) for (const [cc, w] of Object.entries(Y.ORIGINS[reg])) if (w >= 1 || bm[cc]) pool[cc] = Math.max(w, 1) * Math.max(0.3, 1 + (mom[cc] || 0) / 4) * (1 + 3 * (bm[cc] || 0));
    let x = r() * Object.values(pool).reduce((a, b) => a + b, 0), cc = Object.keys(pool)[0];
    for (const [k, w] of Object.entries(pool)) { x -= w; if (x <= 0) { cc = k; break; } }
    if (o.cc) cc = o.cc;
    const reg = regs.find(g => Y.ORIGINS[g][cc]), cn = (COUNTRIES[cc] || [cc])[0];
    // Franquia: se uma org com vaga aceita o país, a geração vira a academia dela.
    const home = ACm().on(st) ? ACm().goldTarget(st, db, cc, reg) : null;
    const five = Y.golden(st, db, COUNTRIES, cc, reg, `${st.seedBase}|${S}|ouro|${cc}`, { means: regionMeans(st, db), ...(home ? { ageMin: 15, ageSpan: 2 } : {}) });
    if (home) ACm().goldIn(st, db, home, five, ctx);
    scouted(st, five);
    if (home) {
      const names = five.map(p => p.nick).join(", ");
      st.mkt.gold = (st.mkt.gold || []).concat([{ si: S, cc, pids: five.map(p => p.id) }]).slice(-12);
      ctx.news(st, Math.min(st.week, SEM), `A academia da ${home.name} tirou a sorte grande: ${names}, de ${cn}, jogam juntos há anos (potencial ${Math.min(...five.map(p => p.pa))} a ${Math.max(...five.map(p => p.pa))}).`, "jovens");
      feed(st, "geracao", `A academia da ${home.name} tirou a sorte grande: ${names}.`, { teams: [home.id], pids: five.map(p => p.id) });
      startBoom(st, cc, `a geração de ouro de ${names} enche os cybercafés de garotos querendo jogar CS`, ctx);
      return;
    }
    for (const p of five) { p.faSince = S; p.prospect = true; p.gold = S; p.hist = [{ y: st.year, s: st.sem, w: 26, k: "surge", from: null, to: null, fee: 0 }]; }
    st.mkt.gold = (st.mkt.gold || []).concat([{ si: S, cc, pids: five.map(p => p.id) }]).slice(-12);
    const names = five.map(p => p.nick).join(", ");
    ctx.news(st, 26, `Geração de ouro em ${cn}: ${names} jogam juntos fora do circuito e chamam a atenção (potencial ${Math.min(...five.map(p => p.pa))} a ${Math.max(...five.map(p => p.pa))}).`, "jovens");
    feed(st, "geracao", `Geração de ouro em ${cn}: ${names}.`, { pids: five.map(p => p.id) });
    startBoom(st, cc, `a geração de ouro de ${names} enche os cybercafés de garotos querendo jogar CS`, ctx);
    // Uma org fraca da região troca a line pelos cinco (se tiver dinheiro para a folha).
    const cand = st.teams.map(id => db.teams[id]).filter(t => t && !t.disbanded && !isManaged(st, t.id) && (t.home || t.region) === reg && (pct[t.id] ?? 0) < 0.45
      && (!t.lg || five.filter(p => !LGm().resident(p, t.lg)).length <= 2)   // franquia: os cinco cabem no limite de imports
      && !(t.recruit && t.recruit.user && offProfile(db, t, five[0])))   // perfil definido no editor continua valendo
      .sort((a, b) => (pct[a.id] ?? 0) - (pct[b.id] ?? 0));
    if (!cand.length || r() > 0.7) return;
    const t = cand[Math.floor(r() * Math.min(5, cand.length))];
    const sals = goldSals(st, db, t, five, pct), cost = sals.reduce((a, b) => a + b, 0);
    if (cost > Math.max(0, (t.budget || 0)) * 0.8) return;
    if (st.fr && t.lg && !goldFits(st, db, t, sals)) return;   // franquia: a folha com os cinco cabe no teto
    const old = t.players.map(id => db.players[id]).filter(Boolean);
    for (const p of old) { release(st, db, p, "disband"); p.exTeam = { id: t.id, until: S + 1 }; }
    if (offProfile(db, t, { country: cc })) t.recruit = { scope: "country", pref: [cc], lang: langOf(cc), fixed: 1 };   // a line agora é desse país
    for (const p of five) sign(st, db, t, p, 0, "livre", pct, null, 4);
    t.core = []; checkCore(st, db, t, ctx);
    st.mkt.disbanded.push({ id: t.id, y: st.year, s: st.sem, why: "geração de ouro", kind: "line" });
    feed(st, "disband", `${t.name} dispensa a line (${old.map(p => p.nick).join(", ")}) e contrata a geração de ouro de ${cn}: ${names}.`, { teams: [t.id] });
    ctx.news(st, 26, `${t.name} aposta tudo na geração de ouro de ${cn}: dispensa a line e contrata ${names}.`, "transfer");
  }
  // Salários dos cinco da geração de ouro. Na franquia, cada um como se a line antiga já tivesse saído (o sign paga pela
  // oferta do momento, e a line sai antes).
  function goldSals(st, db, t, five, pct) {
    if (!st.fr || !t.lg) return five.map(p => salaryFor(st, db, p, t, pct));
    const keep = t.players; t.players = [];
    try { return five.map(p => salaryFor(st, db, p, t, pct)); } finally { t.players = keep; }
  }
  // Franquia: os cinco salários cabem na equipe sem a line antiga? A soma (cada um pelo salário) entra na folha que fica
  // (o banco) e cabe no teto. No máximo um passa do máximo por contrato, e só como designado (franquia com vaga e sem
  // outro designado no banco).
  function goldFits(st, db, t, sals) {
    const LG = LGm(); if (!st.fr || !t.lg || !st.fr.lg[t.lg]) return true;
    const max = LG.maxSal(st, t), over = sals.filter(s => s > max).length;
    if (over > 1 || (over && (!t.slot || LG.dpOf(db, t, t.players) || loanRes(st, db, t).dp))) return false;
    return capLoadR(st, db, t, t.players) + sals.reduce((a, b) => a + b, 0) <= LG.capOf(st, t.lg, t);
  }
  // Fatia das equipes de cada região por país (cenário do zero) e quanto ela pesa na origem dos jovens: 80% com o mercado
  // fechado, 20% com ele todo aberto.
  function homeDemand(st, db) {
    const D = { k: {} };
    for (const id of st.teams) { const t = db.teams[id]; if (!t || t.disbanded) continue; const g = t.home || t.region, cc = homeCountry(db, t); if (cc && bigOf(cc) === g) (D[g] = D[g] || {})[cc] = (D[g][cc] || 0) + 1; }
    for (const [g, o] of Object.entries(st.scene.open)) { const n = Object.values(D[g] || {}).reduce((a, b) => a + b, 0); for (const cc of Object.keys(D[g] || {})) D[g][cc] /= n; D.k[g] = 0.8 - 0.6 * o; }
    return D;
  }
  function newGeneration(st, db, ctx) {
    const zc = st.scene && st.scene.cohort;   // cenário do zero: tamanho e potencial das gerações seguem a base e a profissionalização
    const bm = booms(st);   // cenas em alta: mais jovens, e melhores, do país
    const kids = scouted(st, Y.cohort(st, db, COUNTRIES, `${st.seedBase}|${st.year}|${st.sem}|gen`, { means: zc ? zc.means : regionMeans(st, db), mom: momentum(st), ...(zc ? { sizes: zc.sizes } : {}), ...(Object.keys(bm).length ? { boom: bm } : {}), ...(st.scene && st.scene.open ? { demand: homeDemand(st, db) } : {}) }));
    for (const p of kids) { p.faSince = si(st); p.hist = [{ y: st.year, s: st.sem, w: 26, k: "surge", from: null, to: null, fee: 0 }]; p.prospect = true; }
    const by = {}; kids.forEach(p => (by[p.gen.reg] = by[p.gen.reg] || []).push(p));
    const best = [...kids].sort((a, b) => b.pa - a.pa).slice(0, 3);
    if (ctx) ctx.news(st, 26, `Nova geração: ${kids.length} jovens de 16 e 17 anos chegam ao mercado como agentes livres. Os mais comentados: ${best.map(p => `${p.nick} (${p.country}, ${ageOf(st, p)} anos, potencial de ${String(potStars(p.pa)).replace(".", ",")} estrelas)`).join(", ")}.`, "jovens");
    feed(st, "geracao", `Nova geração: ${kids.length} jovens de 16 e 17 anos aparecem no cenário (${Object.entries(by).map(([r, l]) => `${r} ${l.length}`).join(", ")}). Mais comentados: ${best.map(p => `${p.nick} (${p.country}, ${ageOf(st, p)})`).join(", ")}.`, { pids: kids.map(p => p.id) });
    return kids;
  }
  function betOnYouth(st, db, pct, ctx, r) {
    if (acOn(st)) return;   // franquia com academias: o jovem cresce na academia
    // Equipes com caixa e vaga no banco apostam em jovens de alto potencial, de preferência da mesma língua.
    const ids = [...st.teams].sort((a, b) => hash(st.seedBase, st.year, st.sem, "bet", a) - hash(st.seedBase, st.year, st.sem, "bet", b));
    for (const id of ids) {
      const t = db.teams[id]; if (!t || t.disbanded || isManaged(st, id) || (t.bench || []).length >= (st.fr ? benchMax(st) : 2)) continue;
      const pc = pct[id] ?? 0.3;
      if (freeCash(st, db, t) < targetBudget(pc, st, t) * 0.3 || r() > 0.12 + 0.5 * youthOf(t)) continue;
      const cul = culture(db, t.players);
      const c = Object.values(db.players).filter(p => isFree(st, p) && ageOf(st, p) <= 19 && (p.pa || 0) >= 80 && !offProfile(db, t, p))
        .map(p => ({ p, u: p.pa + E.ovr(p) * 0.3 + (cul.n >= 3 ? (langOf(p.country) === cul.lang ? 4 : -12) : bigOf(p.country) === t.region ? 2 : -6) }))
        .sort((a, b) => b.u - a.u)[0];
      if (!c || c.u < 100) continue;
      const p = c.p;
      if (!capFits(st, db, t, p, pct, [], round(salaryFor(st, db, p, t, pct) * 0.6, 500))) continue;   // franquia: o salário da aposta cabe no teto
      sign(st, db, t, p, 0, "aposta", pct);
      p.ct.sal = round(p.ct.sal * 0.6, 500);
      // O sign já pode ter posto a aposta no banco (franquia, limite de imports com menos de 5 titulares): sem repetir.
      t.players = t.players.filter(x => x !== p.id); t.bench = [...(t.bench || []).filter(x => x !== p.id), p.id]; p.bench = true; p.benchSince = si(st); p.prospect = true;
      feed(st, "aposta", `${t.name} aposta em ${p.nick} (${ageOf(st, p)} anos, ${p.country}) e coloca o jovem no banco para se desenvolver.`, { teams: [t.id], pid: p.id });
    }
  }
  // ---------- Grandes de fora da Europa ----------
  // As 3 melhores das Américas e as 2 melhores da Ásia no VRS podem buscar estrelas de outra região na janela, como as
  // equipes grandes de lá fazem no cenário real (elenco em inglês). Vale para esta janela; equipe gerida fica de fora.
  const INTL = { "Américas": 3, "Ásia": 2 };
  function markIntl(st, db, ctx) {
    const rank = ctx.rankList(st, db), pick = new Set();
    for (const [reg, n] of Object.entries((st.scene && st.scene.intl) || INTL))   // cenário do zero: quem tem mais dinheiro importa mais
      rank.filter(id => db.teams[id] && (db.teams[id].home || db.teams[id].region) === reg && !isManaged(st, id)).slice(0, n).forEach(id => pick.add(id));
    // No cenário do zero a régua de "estrela" acompanha o nível do cenário (t.intl guarda o OVR mínimo).
    const mark = st.scene && st.scene.star ? Math.min(84, st.scene.star) : true;
    for (const t of Object.values(db.teams)) { if (pick.has(t.id)) t.intl = mark; else delete t.intl; }
  }
  function clearIntl(db) { for (const t of Object.values(db.teams)) delete t.intl; }
  // ---------- Dívida ----------
  // Conta os semestres seguidos com caixa negativo na abertura da janela. Com 2, a equipe é obrigada a vender o titular
  // mais valioso (25% abaixo do valor, para quem tiver dinheiro). Com 4, vende a vaga: outra organização compra a equipe,
  // quita a dívida e segue com o mesmo elenco e os mesmos pontos, com outro nome. Equipe gerida só recebe avisos.
  function debtWindow(st, db, pct, ctx) {
    const S = si(st);
    for (const id of [...st.teams]) {
      const t = db.teams[id]; if (!t || t.disbanded) continue;
      if ((t.budget || 0) >= 0) { delete t.debt; continue; }
      if (t.debtSi === S) continue;
      t.debtSi = S; t.debt = (t.debt || 0) + 1;
      if (isManaged(st, id)) {
        if (t.debt >= 2) gmLog(st, t, `Caixa negativo há ${t.debt} semestres (${money(t.budget)}). Venda jogadores ou corte a folha: equipe de IA nessa situação já teria vendido o titular mais caro${t.debt >= 4 ? " e a vaga" : ""}.`);
        continue;
      }
      if (t.debt >= 4) sellSpot(st, db, t, pct, ctx);
      else if (t.debt >= 2) forcedSale(st, db, t, pct, ctx);
    }
  }
  // Comprador da IA para um jogador vendido: caixa, teto, limite de imports e reforço na função. out: quem perde a vaga.
  function findBuyer(st, db, seller, p, fee, pct, locked) {
    return st.teams.map(x => db.teams[x]).filter(b => b && b !== seller && !b.disbanded && !isManaged(st, b.id) && !locked.has(b.id)
      && b.players.length >= 5 && freeCash(st, db, b) >= fee && (b.lg || regionOk(db, b, [...b.players, p.id], st)) && capFits(st, db, b, p, pct) && !offProfile(db, b, p) && recruitFit(db, b, p) > -1)
      .map(b => { const same = b.players.map(x => db.players[x]).filter(q => q && q.role === p.role).sort((a2, b2) => E.ovr(a2) - E.ovr(b2))[0]; return { b, out: same, gain: same ? E.ovr(p) - E.ovr(same) : -99 }; })
      .filter(x => x.out && x.gain >= 1 && (!x.b.lg || regionOk(db, x.b, [...x.b.players.filter(y => y !== x.out.id), p.id], st))).sort((x, y) => (pct[y.b.id] ?? 0) - (pct[x.b.id] ?? 0) || y.gain - x.gain)[0] || null;
  }
  function forcedSale(st, db, t, pct, ctx, why) {
    const locked = lockedTeams(st);
    const order = t.players.map(x => db.players[x]).filter(p => p && !p.loan).sort((a, b) => value(st, db, b, pct) - value(st, db, a, pct));
    for (const p of order.slice(0, 2)) {
      const fee = round(value(st, db, p, pct) * 0.75, 5000);
      const best = findBuyer(st, db, t, p, fee, pct, locked); if (!best) continue;
      const { b, out } = best, role = p.role;
      // o comprador manda o pior da função para o banco (ou dispensa, se o banco estiver cheio)
      if (st.fr) toBench(st, db, b, out);
      else {
        b.players = b.players.filter(x => x !== out.id);
        if ((b.bench || []).length < benchMax(st)) { (b.bench = b.bench || []).push(out.id); out.bench = true; out.benchSince = si(st); }
        else release(st, db, out, "dispensa");
      }
      sign(st, db, b, p, fee, "compra", pct, t.id);
      if (why === "crise") {
        feed(st, "venda", `Em crise, ${t.name} vende ${p.nick} para a ${b.name} por ${money(fee)}.`, { teams: [t.id, b.id], pid: p.id });
        ctx.news(st, 26, `A diretoria nova da ${t.name} corta a folha e vende ${p.nick} para a ${b.name} por ${money(fee)}.`, "transfer");
      } else {
        feed(st, "venda", `No vermelho há ${t.debt} semestres, ${t.name} é obrigada a vender ${p.nick} para a ${b.name} por ${money(fee)}.`, { teams: [t.id, b.id], pid: p.id });
        ctx.news(st, 26, `${t.name}, endividada, vende ${p.nick} para a ${b.name} por ${money(fee)}.`, "transfer");
      }
      checkRegion(st, db, b, ctx); checkCore(st, db, b, ctx);
      fillGap(st, db, t, pct, ctx, role);
      checkRegion(st, db, t, ctx); checkCore(st, db, t, ctx);
      return true;
    }
    return false;
  }
  function sellSpot(st, db, t, pct, ctx) { if (!takeOver(st, db, t, pct, ctx, "debt")) forcedSale(st, db, t, pct, ctx); }
  // Outra organização assume o elenco e a vaga (com os pontos): por dívida (why "debt") ou porque a antiga fechou ("fold").
  function takeOver(st, db, t, pct, ctx, why) {
    // Cenário do zero: quem fica com o elenco é uma organização do catálogo, do país dele. Sem nenhuma, ninguém compra
    // nesta janela (o cenário do zero não cria organização que não esteja na base).
    const reg = t.home || t.region, cc = st.scene ? homeCountry(db, t) : null, inact = nextInactive(st, db, reg, true, cc);
    let org = inact ? { name: inact.name, tag: inact.tag } : null;
    if (!org && !st.scene) org = nextOrg(db, reg);
    if (!org) return false;
    const old = t.name, { name, tag } = org;
    if (inact) {   // a org inativa compra a vaga: os jogadores que ela tinha na base ficam livres
      for (const id of inact.players) { const p = db.players[id]; if (p && p.team === inact.id) p.team = null; }
      if (inact.recruit) t.recruit = { ...inact.recruit };
      if (inact.country) t.country = inact.country;
      delete db.teams[inact.id];
    }
    const debt = Math.max(0, -(t.budget || 0)), inj = round(debt + targetBudget(pct[t.id] ?? 0.3, st, t) * (why === "fold" ? 0.5 : 0.8), 50000);
    (t.formerly = t.formerly || []).push({ name: old, tag: t.tag, y: st.year, s: st.sem });
    t.name = name; t.tag = tag; t.color = inact ? inact.color : hslHex(hash(name) % 360, 60, 52); delete t.custom;
    const wasOrgless = !!t.orgless; delete t.orgless;
    ledger(st, t, inj, `Compra da vaga por ${name}`);
    delete t.debt; delete t.debtSi; delete t.forSale;
    st.mkt.orgEv = st.mkt.orgEv || []; st.mkt.orgEv.push({ si: si(st), k: "vaga", t: t.id, v: inj, from: old });
    if (why === "orgless" || wasOrgless) {
      feed(st, "org", `A ${name} contrata o elenco da ${old} (${t.players.map(id => db.players[id] ? db.players[id].nick : id).join(", ")}), que estava sem organização, e fica com os pontos.`, { teams: [t.id] });
      ctx.news(st, 26, `${name} anuncia o elenco da ${old}, que jogava sem organização.`, "transfer");
      return true;
    }
    if (why === "fold") {
      feed(st, "org", `O patrocinador sai e a ${old} fecha. O elenco segue junto na ${name}, com os pontos, e ${money(inj)} no caixa.`, { teams: [t.id] });
      ctx.news(st, 26, `Fim da ${old}: sem patrocínio, a organização fecha, e o elenco inteiro assina com a ${name}.`, "mercado");
      return true;
    }
    feed(st, "org", `${old} vende a vaga: a ${name} assume o elenco e os pontos, quita ${money(debt)} de dívida e põe ${money(inj - debt)} no caixa.`, { teams: [t.id] });
    ctx.news(st, 26, `Fim da ${old} no CS: endividada há dois anos, a organização vende a vaga para a ${name}, que fica com o elenco.`, "mercado");
    return true;
  }
  // Disband: a organização dispensa a line inteira e monta outra (comprando, com livres ou subindo o banco).
  function disband(st, db, t, pct, ctx, why) {
    const old = t.players.map(id => db.players[id]).filter(Boolean), S = si(st);
    for (const p of old) { release(st, db, p, "disband"); p.exTeam = { id: t.id, until: S + 1 }; }
    feed(st, "disband", `${t.name} dá disband na line (${why}): ${old.map(p => p.nick).join(", ")} ficam livres. A organização segue e monta um elenco novo.`, { teams: [t.id], pids: old.map(p => p.id) });
    if (why === "cortar a folha") for (const id of [...(t.bench || [])]) { const p = db.players[id]; if (p) release(st, db, p, "dispensa"); }
    refill(st, db, t, pct, ctx, { depth: why === "cortar a folha" ? 2 : 0 });
    st.mkt.disbanded.push({ id: t.id, y: st.year, s: st.sem, why, kind: "line" });
    const nw = t.players.map(id => db.players[id] && db.players[id].nick).filter(Boolean);
    ctx.news(st, 26, `${t.name} dá disband na line (${why}) e anuncia um elenco novo: ${nw.join(", ")}.`, "transfer");
  }
  // Completa o elenco depois de um desmonte: no mercado e, se não der, com o banco e os livres.
  function refill(st, db, t, pct, ctx, o) {
    const locked = lockedTeams(st);
    let guard = 0;
    while (t.players.length < 5 && guard++ < 10) {
      const awp = hasRole(db, t.players, "AWPer");
      // primeiro o AWPer, depois o IGL, depois o resto
      search(st, db, t, pct, locked, ctx, st._r, { role: awp ? null : "AWPer", depth: o.depth || 0, relax: guard > 6, noIgl: t.players.length !== 1 });
    }
    if (st.scene && t.players.length < 5) localFill(st, db, t, pct);
    if (!hasIgl(db, t.players)) iglCheck(st, db, t, pct, locked) || (() => { const l = t.players.map(id => db.players[id]).sort((a, b) => (b.attrs.leadership || 0) - (a.attrs.leadership || 0))[0]; if (l) { l.igl = true; l.iglSince = si(st); } })();
    t.core = []; checkRegion(st, db, t, ctx); checkCore(st, db, t, ctx);
  }
  // Saída do circuito: raríssima (quebrou ou desistiu do CS). A organização some e os jogadores ficam livres.
  // Fatia das equipes da região que joga sem organização. Com muitas, a organização que quer um elenco pronto contrata
  // um delas em vez de comprar a line de outra organização (fim de patrocínio e compra do core ficam mais raros).
  function orglessShare(st, db, reg) {
    const L = st.teams.map(id => db.teams[id]).filter(t => t && !t.disbanded && (t.home || t.region) === reg);
    return L.length ? L.filter(t => t.orgless).length / L.length : 0;
  }
  // Quanto a posição e a marca protegem a organização de sair do CS: top 10% do ranking com 15% da chance, terço de cima
  // com 50%; marca conhecida do catálogo (CSOrgs, "*") pela metade.
  const keepF = (t, pc) => (pc >= 0.89 ? 0.15 : pc >= 0.66 ? 0.5 : 1) * (t.big ? 0.5 : 1);
  // Organização sai do CS. Com o elenco completo, metade das vezes (60% quando a região ainda é amadora, no cenário do
  // zero) os jogadores seguem juntos sem organização, como "ex-Nome", com os pontos; senão, cada um vai para um lado.
  function orgLeave(st, db, t, ctx, why) {
    const z = st.scene && st.scene.regions && st.scene.regions[t.home || t.region], p = z && z.prof < 2 ? 0.6 : 0.5;
    if (!t.orgless && t.players.length === 5 && E.rngFrom(hash(st.seedBase, si(st), t.id, "sem-org"))() < p) return goOrgless(st, db, t, ctx, why);
    return leave(st, db, t, ctx, why);
  }
  // Equipe sem organização (t.orgless): sem patrocínio (um quarto do que a posição atrairia), sem técnico, sem escudo, e os
  // jogadores aceitam propostas com mais facilidade. Cada janela, a partir da seguinte, uma organização pode contratar o
  // elenco (com os pontos); depois de um ano sem ninguém, o elenco tende a se desfazer.
  function goOrgless(st, db, t, ctx, why) {
    const old = t.name;
    (t.formerly = t.formerly || []).push({ name: old, tag: t.tag, y: st.year, s: st.sem });
    t.name = "ex-" + old; t.tag = "ex" + t.tag; t.color = "#8a8f98"; delete t.custom; delete t.debt; delete t.debtSi; delete t.forSale;
    t.orgless = { since: si(st), from: old };
    st.mkt.disbanded.push({ id: t.id, y: st.year, s: st.sem, why, kind: "org", orgless: true, name: old });
    t.budget = Math.max(0, Math.round((t.budget || 0) * 0.1)); t.spon = 0;
    CO().leave(st, db, t);
    feed(st, "fecha", `${old} sai do CS (${why}), mas o elenco segue junto, sem organização, como ${t.name}.`, { teams: [t.id] });
    ctx.news(st, 26, `${old} encerra as atividades no CS (${why}). Os jogadores seguem juntos, sem organização, como ${t.name}.`, "decline");
  }
  function leave(st, db, t, ctx, why) {
    const names = t.players.concat(t.bench || []).map(id => db.players[id]).filter(Boolean);
    for (const p of names) release(st, db, p, "fechou");
    t.players = []; t.bench = []; t.disbanded = { y: st.year, s: st.sem, why };
    st.teams = st.teams.filter(x => x !== t.id);
    st.mkt.disbanded.push({ id: t.id, y: st.year, s: st.sem, why, kind: "org" });
    feed(st, "fecha", `${t.name} sai do CS (${why}). ${names.map(p => p.nick).join(", ")} ficam livres.`, { teams: [t.id] });
    ctx.news(st, 26, `${t.name} encerra as atividades no CS (${why}).`, "decline");
  }
  // ---------- Fim de ciclo (regra world.churn) ----------
  // O desgaste do elenco (t.cyc) soma a cada semestre: 0,25 por seguir junto, até 1 pela cobrança (pressOf), 0,35 por não
  // ter resultado de tier 1 e 0,2 com média de idade de 28 ou mais; resultado grande tira até 0,9. Com 3 ou mais trocas no
  // semestre, recomeça do zero. Cada ponto de desgaste vale 13% de chance de o ciclo acabar no top 10 e 6% no resto do terço de cima
  // (até o 30º), no máximo 40%. Calibrado para 8% a 12% do top 10 cair para fora do top 30 de um ano para o outro.
  // Saciedade (0 a 1): títulos grandes (tier 1 e Major) no semestre atual e no anterior. Conta o número (3 dão 0,25; 6 ou
  // mais, 1) e a fatia de todos os títulos grandes do período (com 2 ou mais: 40% dá 0,43; 60% ou mais, 1), o que for maior.
  // Pesa no fim de ciclo (acima) e nas partidas (CSSeason, até 0,5 de força a menos), e o meta passa a mirar o estilo dela.
  function satOf(st, id) {
    const S = si(st), k = S * 100 + st.week;
    if (!st._sat || st._sat.k !== k) {
      const n = {}; let all = 0;
      for (const [tid, l] of Object.entries(st.titles || {})) for (const x of l) if ((x.tier === "t1" || x.tier === "major") && S - (x.y * 2 + x.s - 1) <= 1) { n[tid] = (n[tid] || 0) + 1; all++; }
      Object.defineProperty(st, "_sat", { value: { k, n, all }, writable: true, configurable: true, enumerable: false });   // cache: fora do save
    }
    const c = st._sat.n[id] || 0; if (c < 2) return 0;
    return Math.round(clamp(Math.max((c - 2) / 4, (c / st._sat.all - 0.25) / 0.35), 0, 1) * 100) / 100;
  }
  // ---------- Desgaste da organização (cenário do zero) ----------
  // Organização que passa muito tempo no topo entra em crise uma hora: o patrocinador principal sai, o dono tira dinheiro,
  // a diretoria congela as contratações por um ano e, metade das vezes, vende a estrela. Foi assim que fnatic, NiP e SK
  // caíram. t.topRun conta os semestres no top 10 (sai do top 10: perde 2); na franquia, também os semestres entre os 2
  // primeiros da tabela da liga (lgTop). A partir de 6 (3 anos), cada semestre tem
  // 4% de chance a mais, até 35%. Depois da crise a conta zera. Equipe gerida e sem organização ficam de fora.
  const WEAR_FROM = 6, WEAR_STEP = 0.04, WEAR_MAX = 0.35;
  function orgWear(st, db, pct, ctx) {
    const S = si(st), N = st.teams.length;
    for (const id of [...st.teams]) {
      const t = db.teams[id]; if (!t || t.disbanded || t.orgless || isManaged(st, id)) continue;
      const pos = Math.round((1 - (pct[id] ?? 0)) * (N - 1));
      t.topRun = pos < 10 || lgTop(st, t) ? (t.topRun || 0) + 1 : Math.max(0, (t.topRun || 0) - 2);   // franquia: 1º ou 2º da liga também conta
      if (!t.topRun) delete t.topRun;
      const p = Math.min(WEAR_MAX, Math.max(0, (t.topRun || 0) - WEAR_FROM + 1) * WEAR_STEP);
      const r = E.rngFrom(hash(st.seedBase, S, id, "desgaste"));
      if (!p || r() >= p) continue;
      const kind = r() < 0.5 ? "patrocinador" : "dono";
      t.spon = Math.round((t.spon || 0) * 0.5);
      const cut = Math.round(Math.max(0, t.budget || 0) * 0.6);
      if (cut) ledger(st, t, -cut, kind === "patrocinador" ? "Patrocinador principal saiu" : "Dono retira dinheiro da organização");
      t.crisis = { si: S, until: S + 2, k: kind }; delete t.topRun;
      const txt = kind === "patrocinador" ? `O patrocinador principal da ${t.name} não renova, e a organização entra em crise: o orçamento cai e as contratações ficam congeladas por um ano.`
        : `O dono da ${t.name} muda de planos e tira dinheiro da organização. A diretoria congela as contratações por um ano.`;
      feed(st, "org", txt, { teams: [id] });
      ctx.news(st, 26, txt, "mercado");
      if (r() < 0.5) forcedSale(st, db, t, pct, ctx, "crise");
    }
  }
  const CYC_TOP = 0.13, CYC_MID = 0.06, CYC_MAX = 0.4, CYC_LONG = 0.025;
  function cycles(st, db, pct, ctx, churn, r) {
    const S = si(st), N = st.teams.length;
    for (const id of [...st.teams]) {
      const t = db.teams[id]; if (!t || t.disbanded || t.players.length < 5) continue;
      const pos = Math.round((1 - (pct[id] ?? 0)) * (N - 1));   // 0 = primeira do ranking
      const kept = t.cycRef ? t.players.filter(x => t.cycRef.includes(x)).length : 5, hot = hotOf(st, id);
      const age = t.players.reduce((a, x) => a + ageOf(st, db.players[x]), 0) / t.players.length;
      const sat = satOf(st, id);   // ganhou demais: o título recente segura menos e o desgaste cresce
      // Elenco subindo (cenário do zero): fora do top 10, ir bem no tier 2 (hot2) ou subir no ranking conta como resultado; quem está
      // construindo não sente falta de título de tier 1.
      const climb = t.cycPos != null ? clamp((t.cycPos - pos) / 10, 0, 1) : 0, up = st.scene && pos >= 10 ? Math.max(0.7 * ((st.mkt.hot2 || {})[id] || 0), climb) : 0;
      const res = hot ? -0.9 * hot * (1 - sat) : up ? -0.5 * up : 0.35;
      const c = kept <= 2 ? 0 : Math.max(0, (t.cyc || 0) + 0.25 + 0.5 * Math.min(2, pressOf(st, id)) + res + (age >= 28 ? 0.2 : 0) + 0.3 * sat);
      t.cyc = Math.round(c * 100) / 100; t.cycRef = [...t.players]; t.cycPos = pos;
      // Tempo do núcleo (3 ou mais dos titulares juntos): depois de 3 anos, o ciclo pesa mesmo ganhando (+2,5% por
      // semestre a mais, no top 30). Resultado não zera isso: uma hora o elenco cansa um do outro.
      // O núcleo é quem estava no elenco quando ele se formou; acaba quando restam 2 ou menos deles.
      if (t.coreSince == null || !t.coreIds || t.players.filter(x => t.coreIds.includes(x)).length <= 2) { t.coreSince = S; t.coreIds = [...t.players]; }
      const long = st.scene ? Math.max(0, S - t.coreSince - 6) * CYC_LONG : 0;   // cenário do zero; o atual segue calibrado sem isso
      const p = pos < Math.min(30, N / 3) ? churn * Math.min(CYC_MAX, (pos < 10 ? CYC_TOP : CYC_MID) * t.cyc + long) : 0;
      if (r() >= p) continue;
      if (isManaged(st, id)) askOut(st, db, t, ctx); else endCycle(st, db, t, pct, ctx, r);
    }
  }
  // Quem sai junto: a estrela e, na ordem, quem mais jogou ao lado dela (o efeito dominó).
  function cycleGroup(db, t, n) {
    const star = [...t.players].sort((a, b) => E.ovr(db.players[b]) - E.ovr(db.players[a]))[0];
    const m = x => (t.pairs || {})[[star, x].sort().join("|")] || 0;
    return [star, ...t.players.filter(x => x !== star).sort((a, b) => m(b) - m(a) || E.ovr(db.players[b]) - E.ovr(db.players[a]))].slice(0, n);
  }
  // Equipe da IA: 3 a 5 titulares saem livres e a organização se reconstrói por um ano com um elenco mais barato (t.rebuild:
  // só contrata até 6 pontos abaixo da média do elenco que acabou, ou jovens de até 20 anos).
  function endCycle(st, db, t, pct, ctx, r) {
    const S = si(st), avg = E.teamOvr(t, db.players), x = r(), out = cycleGroup(db, t, x < 0.45 ? 3 : x < 0.75 ? 4 : 5).map(id => db.players[id]);
    const stay = t.players.map(id => db.players[id]).filter(p => !out.includes(p));
    for (const p of out) { release(st, db, p, "ciclo"); p.exTeam = { id: t.id, until: S + 1 }; }
    t.rebuild = { until: S + 1, max: Math.round((avg - 6) * 10) / 10 };
    const names = out.map(p => p.nick).join(", ");
    feed(st, "disband", `Fim de ciclo na ${t.name}: ${names} saem juntos e ficam livres. A organização se reconstrói com um elenco mais barato.`, { teams: [t.id], pids: out.map(p => p.id) });
    refill(st, db, t, pct, ctx, {});
    t.cyc = 0; t.cycRef = [...t.players]; t.coreSince = S; t.coreIds = [...t.players];
    st.mkt.disbanded.push({ id: t.id, y: st.year, s: st.sem, why: "fim de ciclo", kind: "line" });
    const nw = t.players.filter(id => !stay.some(p => p.id === id)).map(id => db.players[id].nick).join(", ");
    ctx.news(st, 26, `Fim de ciclo na ${t.name}: ${names} deixam a equipe juntos. ${stay.length ? `${stay.map(p => p.nick).join(" e ")} ${stay.length > 1 ? "ficam" : "fica"}, e chegam` : "Chegam"} ${nw}.`, "transfer");
  }
  // Equipe gerida: ninguém sai sozinho. A estrela e mais dois pedem para sair, com a moral no chão; a decisão é do gestor.
  function askOut(st, db, t, ctx) {
    const S = si(st), g = cycleGroup(db, t, 3).map(id => db.players[id]);
    for (const p of g) { p.wantsOut = S; p.mor = Math.min(p.mor ?? 60, 25); }
    t.cyc = Math.round(t.cyc * 50) / 100;
    const names = g.map(p => p.nick).join(", ");
    feed(st, "pedido", `Fim de ciclo na ${t.name}: ${names} pedem para sair juntos. A decisão é do gestor.`, { teams: [t.id], pids: g.map(p => p.id) });
    ctx.news(st, 26, `Clima pesado na ${t.name}: ${names} pedem para sair juntos.`, "mercado");
  }
  // Explosão coletiva (regra world.churn): um elenco jovem (média até 25 anos) de fora do topo sobe junto. Cerca de 1,25
  // por janela num circuito de 88 equipes; cada titular ganha de 4 a 9 pontos nos atributos (menos liderança e
  // agressividade) e o talento acompanha. A mesma equipe só volta a explodir depois de 3 anos. No cenário do zero ninguém
  // passa do teto da época, e só explode o elenco com pelo menos 3 pontos de folga até ele, em média.
  function breakouts(st, db, pct, ctx, churn, r) {
    const S = si(st), k = churn * Math.min(1, st.teams.length / 88);
    const room = t => t.players.reduce((a, x) => a + eraCap(st, db.players[x]) - E.ovr(db.players[x]), 0) / t.players.length;
    const n = (r() < 0.75 * k ? 1 : 0) + (r() < 0.5 * k ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const cand = st.teams.map(id => db.teams[id]).filter(t => t && !t.disbanded && t.players.length === 5 && (t.burst == null || S - t.burst >= 6)
        && (pct[t.id] ?? 0) >= 0.2 && (pct[t.id] ?? 0) <= 0.72 && t.players.reduce((a, x) => a + ageOf(st, db.players[x]), 0) / 5 <= 25 && room(t) >= 3);
      if (!cand.length) return;
      const t = cand[Math.floor(r() * cand.length)], o0 = E.teamOvr(t, db.players);
      for (const id of t.players) {
        const p = db.players[id], cap = eraCap(st, p), d = devProfile(p);
        let up = 4 + r() * 5;
        if (cap < CEIL_MAX) up = Math.min(up, Math.max(0, cap - E.ovr(p)));
        for (const a of Object.keys(p.attrs)) if (a !== "leadership" && a !== "aggression") p.attrs[a] = Math.max(p.attrs[a], Math.min(97, Math.round((p.attrs[a] + up) * 10) / 10));
        d.tal = Math.min(CEIL_MAX, Math.max(d.tal || 0, E.ovr(p) + 2));
        p.pa = Math.min(CEIL_MAX, Math.max(p.pa || 0, E.ovr(p)));
        if (p.ct && !p.loan && !isManaged(st, t.id)) p.ct.end = Math.max(p.ct.end, S + 2);   // a organização segura o elenco por mais um ano (o emprestado não: o contrato é do dono)
      }
      t.burst = S;
      const nicks = t.players.map(x => db.players[x].nick).join(", "), d1 = Math.round(E.teamOvr(t, db.players) - o0);
      feed(st, "geracao", `Elenco em explosão: ${nicks} (${t.name}) sobem juntos, ${d1} pontos de OVR em média.`, { teams: [t.id], pids: [...t.players] });
      ctx.news(st, 26, `A ${t.name} virou assunto: ${nicks} cresceram juntos e chegam à próxima temporada em outro nível.`, "jovens");
    }
  }
  // ---------- Compra do core (regra world.churn) ----------
  // Uma organização rica de fora do topo compra o elenco de uma equipe do topo com bem menos dinheiro, e com ele os pontos,
  // como na vida real. Aqui a vaga e os pontos ficam com o elenco: as duas organizações trocam de lugar. A compradora assume a
  // vaga do elenco comprado; a vendedora fica com a vaga da compradora, recebe o valor e monta um elenco novo (o antigo da
  // compradora fica livre). No máximo uma por região a cada janela, com chance de 12% quando há par possível.
  const ORG_KEYS = ["name", "tag", "color", "custom", "country", "recruit", "budget", "spon", "ledger", "youth", "scout", "eu", "tb", "camp", "formerly", "crisis", "debt", "debtSi"];
  function buyCores(st, db, pct, ctx, churn, r) {
    // Sem organização não compra nem vende core: o elenco dela vai para uma organização pela compra da vaga (takeOver).
    const S = si(st), T = st.teams.map(id => db.teams[id]).filter(t => t && !t.disbanded && !isManaged(st, t.id) && !t.orgless);
    for (const reg of ["Europa", "Américas", "Ásia"]) {
      const home = T.filter(t => (t.home || t.region) === reg);
      const sellers = home.filter(t => (pct[t.id] ?? 0) >= 0.75 && t.players.length === 5 && t.players.filter(id => tenure(st, db.players[id]) >= 2).length >= 4).sort((a, b) => (pct[b.id] ?? 0) - (pct[a.id] ?? 0));
      for (const s of sellers) {
        const fee = round(s.players.reduce((a, id) => a + value(st, db, db.players[id], pct), 0) * 0.9, 50000);
        // Cenário do zero: só compra o core uma organização do mesmo país do elenco.
        const scc = st.scene ? homeCountry(db, s) : null;
        const b = home.filter(x => x !== s && (!scc || (x.country || homeCountry(db, x)) === scc) && (pct[x.id] ?? 0) <= 0.6 && (x.budget || 0) >= 2 * Math.max(1, s.budget || 0) && freeCash(st, db, x) >= fee).sort((x, y) => (y.budget || 0) - (x.budget || 0))[0];
        if (!b) continue;
        if (r() < 0.12 * churn * clamp(1 - 2 * orglessShare(st, db, reg), 0.2, 1)) coreSale(st, db, s, b, fee, pct, ctx);   // com muitas sem organização, compra-se uma delas
        break;
      }
    }
  }
  function coreSale(st, db, s, b, fee, pct, ctx) {
    const sOrg = {}, bOrg = {};
    for (const k of ORG_KEYS) { sOrg[k] = s[k]; bOrg[k] = b[k]; delete s[k]; delete b[k]; }
    Object.assign(s, Object.fromEntries(Object.entries(bOrg).filter(([, v]) => v !== undefined)));
    Object.assign(b, Object.fromEntries(Object.entries(sOrg).filter(([, v]) => v !== undefined)));
    const core = s.players.map(id => db.players[id].nick).join(", ");
    ledger(st, s, -fee, `Compra do elenco da ${sOrg.name}`); ledger(st, b, fee, `Venda do elenco para a ${bOrg.name}`);
    (s.formerly = s.formerly || []).push({ name: sOrg.name, tag: sOrg.tag, y: st.year, s: st.sem });
    const S = si(st), out = b.players.concat(b.bench || []).map(id => db.players[id]).filter(Boolean);
    for (const p of out) { release(st, db, p, "dispensa"); p.exTeam = { id: b.id, until: S + 1 }; }
    for (const p of s.players.map(id => db.players[id])) hist(st, p, "compra", b.id, s.id, 0);
    delete s.rebuild; s.cyc = 0; s.cycRef = [...s.players];
    st.mkt.orgEv = st.mkt.orgEv || []; st.mkt.orgEv.push({ si: S, k: "core", t: s.id, v: fee, from: sOrg.name });
    feed(st, "org", `A ${bOrg.name} compra o elenco da ${sOrg.name} (${core}) por ${money(fee)} e fica com os pontos. A ${sOrg.name} monta uma equipe nova; ${out.map(p => p.nick).join(", ")} ficam livres.`, { teams: [s.id, b.id] });
    ctx.news(st, 26, `Bomba no mercado: a ${bOrg.name} compra o elenco inteiro da ${sOrg.name} (${core}) por ${money(fee)}.`, "transfer");
    refill(st, db, b, pct, ctx, {});
    eraRecruit(st, db, s); eraRecruit(st, db, b);
    CO().coreSwap(st, db, s, b, { feed, news: ctx.news, pct });
  }
  // Organização que saiu há pelo menos 2 anos e pode voltar ao CS pela mesma região (a que saiu há mais tempo).
  function comeback(st, db, reg) {
    const S = si(st);
    return Object.values(db.teams).filter(t => t.disbanded && (t.home || t.region) === reg && S - (t.disbanded.y * 2 + t.disbanded.s - 1) >= 4)
      .sort((a, b) => a.disbanded.y - b.disbanded.y || a.disbanded.s - b.disbanded.s || a.id.localeCompare(b.id))[0] || null;
  }
  function createOrg(st, db, reg, pct, ctx) {
    if (st.fr && st.fr.layout === "piramide") return false;   // pirâmide: o VPC repõe pela fila (CSLeague.drawWait), o mercado não cria org
    // Com a renovação ligada, 35% das vagas vão para quem volta; e, acabando a fila, todas.
    if (WR(st, "churn")) {
      const back = comeback(st, db, reg);
      if (back && (hash(st.seedBase, si(st), reg, st.teams.length, "volta") % 100 < 35 || !(nextInactive(st, db, reg) || (!st.scene && nextOrg(db, reg))))) {
        const old = back.disbanded; delete back.disbanded; delete back.proj;
        if (activate(st, db, back, pct, ctx)) return true;
        back.disbanded = old;
      }
    }
    const inact = nextInactive(st, db, reg);
    if (inact) return activate(st, db, inact, pct, ctx);
    const org = st.scene ? null : nextOrg(db, reg);   // cenário do zero: só entra org que está na base
    if (!org) return false;
    const { name, tag } = org;
    const fas = Object.values(db.players).filter(p => isFree(st, p) && bigOf(p.country) === reg).sort((a, b) => score(st, b) - score(st, a));
    if (fas.length < 5) return false;
    // Monta 5 com um AWPer e um IGL quando possível
    const pick = [];
    // Núcleo de um mesmo idioma: parte do melhor livre e prefere quem fala a mesma língua.
    const lang = langOf(fas[0].country);
    const pool = [...fas].sort((a, b) => (score(st, b) + (langOf(b.country) === lang ? 0.08 : 0)) - (score(st, a) + (langOf(a.country) === lang ? 0.08 : 0)));
    const awp = pool.find(p => p.role === "AWPer"); if (awp) pick.push(awp);
    const igl = pool.find(p => p.igl && !pick.includes(p)); if (igl) pick.push(igl);
    for (const p of pool) { if (pick.length >= 5) break; if (!pick.includes(p) && !(p.role === "AWPer" && awp)) pick.push(p); }
    if (pick.length < 5) return false;
    let id = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); while (db.teams[id]) id += "-n";
    const hue = hash(name) % 360, color = hslHex(hue, 60, 52);
    const t = db.teams[id] = { id, name, tag, region: reg, home: reg, color, pairs: {}, maps: { ...(Object.values(db.teams)[0] || {}).maps }, players: [], bench: [], budget: round(targetBudget(0.15, st, { region: reg })), ledger: [], created: { y: st.year, s: st.sem } };
    for (const m of Object.keys(t.maps)) t.maps[m] = 70 + hash(name, m) % 12;
    if (st.fr) {   // franquia: a liga sai dos 5 que ela pegaria; entra só quem cabe no teto e no limite de imports, e stock completa
      t.lg = LGm().homeLeague(db, { ...t, players: pick.map(p => p.id) }, st);
      frSign(st, db, t, pool, pct);
      pick.splice(0, pick.length, ...t.players.map(x => db.players[x]));
    } else for (const p of pick) sign(st, db, t, p, 0, "livre", pct);
    t.core = [...t.players]; ctx.provisional(st, id, 16);
    st.teams.push(id); st.elo[id] = RESET_ELO; st.eloHist[id] = [RESET_ELO]; st.fatigue[id] = 0; st.earnings[id] = 0; st.titles[id] = [];
    st.mkt.created.push({ id, y: st.year, s: st.sem });
    if (st.fr) LGm().adopt(st, db, t);   // franquia: a org nova vai para o fim da fila do VPC da liga dela
    feed(st, "nova", `Nova equipe em ${reg}: ${name} entra no circuito com ${pick.map(p => p.nick).join(", ")} (ELO ${RESET_ELO}).`, { teams: [id] });
    ctx.news(st, 26, `${name} monta uma equipe de CS com ${pick.map(p => p.nick).join(", ")}.`, "info");
    return true;
  }
  function homegrown(st, db, t, own, fas, force) {
    const k = force ? 0 : SCOPES.indexOf((t.recruit || {}).scope), cc = force ? (t.country || homeCountry(db, t)) : homeCountry(db, t);
    const near = p => p.country === cc ? 2 : cc && langOf(p.country) === langOf(cc) ? 1 : 0, v = new Map();
    const S0 = p => { if (!v.has(p)) v.set(p, score(st, p) + recruitFit(db, t, p) + (k >= 2 ? 0.06 : 0.15) * near(p)); return v.get(p); };
    if (!cc || k < 0 || k > 1 || (!force && bigOf(cc) !== t.region)) { fas.sort((a, b) => S0(b) - S0(a)); return; }
    const ref = fas.slice(0, 12).map(p => E.ovr(p)), lvl = ref.length ? ref.reduce((a, b) => a + b, 0) / ref.length : 60, want = k === 0 ? 5 : 4;
    const mine = fas.filter(p => near(p) >= (k === 0 ? 2 : 1) && E.ovr(p) >= lvl - 8), r = E.rngFrom(hash(st.seedBase, si(st), t.id, "casa"));
    const team = [...own, ...mine.sort((a, b) => S0(b) - S0(a))].slice(0, want), made = [];
    const has = role => team.concat(made).some(p => p.role === role), igl = () => team.concat(made).some(p => p.igl);
    while (team.length + made.length < want) {
      const role = !has("AWPer") ? "AWPer" : ["Rifler", "Entry", "Lurker", "Suporte"].find(x => !has(x)) || "Rifler", ovr = Math.round(clamp(lvl - 5 + (r() - 0.5) * 6, 50, 84)), age = 18 + Math.floor(r() * 9);   // sem talento de sobra: quem renova o cenário são as gerações
      const p = Y.adult(st, db, COUNTRIES, t.region, cc, `${st.seedBase}|casa|${si(st)}|${t.id}|${made.length}`, { ovr, age, role, igl: !igl() && role !== "AWPer", pa: clamp(ovr + 1 + Math.floor(r() * Math.max(2, 28 - age)), ovr, 90) });
      p.faSince = si(st); p.hist = [{ y: st.year, s: st.sem, w: Math.min(st.week, SEM), k: "surge", from: null, to: null, fee: 0 }]; scouted(st, p);
      made.push(p);
    }
    const first = new Set([...team, ...made]);
    fas.push(...made); fas.sort((a, b) => first.has(b) - first.has(a) || S0(b) - S0(a));
  }
  // Uma equipe inativa entra no circuito: fica com quem ela tinha no elenco e completa com os melhores livres da região.
  function activate(st, db, t, pct, ctx) {
    const own = t.players.map(id => db.players[id]).filter(p => p && !p.ret && p.team === t.id);
    t.players = []; own.forEach(p => { p.team = null; });
    const reg = t.region;
    const fas = Object.values(db.players).filter(p => isFree(st, p) && !own.includes(p) && (bigOf(p.country) === reg || recruitFit(db, t, p) > 0)).sort((a, b) => (score(st, b) + recruitFit(db, t, b)) - (score(st, a) + recruitFit(db, t, a)));
    // Cenário do zero: a organização nova segue o padrão da época. Com o mercado fechado, leva os livres do país (ou da
    // língua) dela e completa com gente do cenário local, no nível dos livres que pegaria (homegrown).
    // Equipe nova do cenário do zero sempre nasce com gente do país dela (só 3% das vezes vai atrás do mercado da época).
    if (st.scene && st.scene.open) { eraRecruit(st, db, t); homegrown(st, db, t, own, fas, E.rngFrom(hash(st.seedBase, si(st), t.id, "nasce"))() >= 0.03); }
    fas.sort((a, b) => offProfile(db, t, a) - offProfile(db, t, b));   // estável: fora do perfil só para completar
    if (st.fr) {   // franquia: a liga sai da org (ou de quem ela tinha); o elenco é completado dentro do teto e do limite de imports (stock)
      if (!LGm().LEAGUES[t.lg] || !st.fr.lg[t.lg]) t.lg = LGm().homeLeague(db, { ...t, players: own.map(p => p.id) }, st);
      Object.assign(t, { active: true, home: reg, pairs: {}, bench: [], budget: round(targetBudget(0.3, st, { region: reg })), ledger: [], spon: null, slot: false });
      // Os da casa também passam pelo teto e pelo limite de imports: fica primeiro o melhor; quem não cabe segue livre.
      const keep = [...own].sort((a, b) => E.ovr(b) - E.ovr(a) || (a.id < b.id ? -1 : 1));
      for (const p of keep) if (t.players.length < 5 && regionOk(db, t, [...t.players, p.id], st) && capFits(st, db, t, p, pct)) sign(st, db, t, p, 0, "livre", pct);
      frSign(st, db, t, fas.filter(p => !offProfile(db, t, p)), pct);   // o que faltar, stock gera no perfil
      return activated(st, db, t, ctx);
    }
    const pick = [...own];
    if (!pick.some(p => p.role === "AWPer")) { const a = fas.find(p => p.role === "AWPer"); if (a) pick.push(a); }
    if (!pick.some(p => p.igl)) { const g = fas.find(p => p.igl && !pick.includes(p)); if (g) pick.push(g); }
    for (const p of fas) { if (pick.length >= 5) break; if (!pick.includes(p) && !(p.role === "AWPer" && pick.some(x => x.role === "AWPer"))) pick.push(p); }
    if (pick.length < 5) { own.forEach(p => { p.team = t.id; t.players.push(p.id); }); return false; }
    Object.assign(t, { active: true, home: reg, pairs: {}, bench: [], budget: round(targetBudget(0.3, st, { region: reg })), ledger: [], spon: null });
    for (const p of pick.slice(0, 5)) sign(st, db, t, p, 0, "livre", pct);
    return activated(st, db, t, ctx);
  }
  // Franquia: org nova ou que volta completa o elenco na ordem de preferência (cands), com um AWPer e um IGL quando
  // possível, só com quem cabe no teto e no limite de imports da liga; se faltar, stock traz jogadores do cenário local.
  function frSign(st, db, t, cands, pct) {
    const has = f => t.players.some(id => f(db.players[id]));
    const can = c => isFree(st, c) && regionOk(db, t, [...t.players, c.id], st) && capFits(st, db, t, c, pct);
    const take = f => { const c = cands.find(x => f(x) && can(x)); if (c) sign(st, db, t, c, 0, "livre", pct); };
    if (t.players.length < 5 && !has(p => p.role === "AWPer")) take(p => p.role === "AWPer");
    if (t.players.length < 5 && !has(p => p.igl)) take(p => p.igl);
    for (const c of cands) { if (t.players.length >= 5) break; if (!(c.role === "AWPer" && has(p => p.role === "AWPer")) && can(c)) sign(st, db, t, c, 0, "livre", pct); }
    if (t.players.length < 5) stock(st, db, t, pct);
  }
  function activated(st, db, t, ctx) {
    const reg = t.region;
    t.core = [...t.players]; ctx.provisional(st, t.id, 16);
    st.teams.push(t.id); st.elo[t.id] = RESET_ELO; st.eloHist[t.id] = [RESET_ELO]; st.fatigue[t.id] = 0; st.earnings[t.id] = st.earnings[t.id] || 0; st.titles[t.id] = st.titles[t.id] || [];   // quem volta mantém o histórico
    st.mkt.created.push({ id: t.id, y: st.year, s: st.sem });
    if (st.fr) LGm().adopt(st, db, t);   // franquia: a org que volta vai para o fim da fila do VPC da liga dela
    const nicks = t.players.map(id => db.players[id].nick);
    feed(st, "nova", `Nova equipe em ${reg}: ${t.name} entra no circuito com ${nicks.join(", ")} (ELO ${RESET_ELO}).`, { teams: [t.id] });
    ctx.news(st, 26, `${t.name} monta uma equipe de CS com ${nicks.join(", ")}.`, "info");
    return true;
  }
  // Pirâmide (CSLeague): org sorteada na fila entra no circuito sem elenco, com o caixa de quem volta (como activate) e o
  // ELO de partida; o mercado da semana 0 (preMarket) monta o elenco.
  function enlist(st, db, t, ctx) {
    const reg = t.region;
    // Org editada (own e custom): o elenco salvo no editor esperou com ela e assina agora, dentro do teto e do limite de
    // imports (como em activate). Nas outras, sobra de elenco fica livre.
    const mine = t.own && t.custom, left = [...(t.players || []), ...(t.bench || [])].map(id => db.players[id]).filter(p => p && p.team === t.id);
    for (const p of left) if (mine) p.team = null; else release(st, db, p, "fechou");
    Object.assign(t, { active: true, home: reg, pairs: {}, players: [], bench: [], budget: round(targetBudget(0.3, st, { region: reg })), ledger: [], spon: null, core: [] });
    delete t.disbanded; delete t.orgless; delete t.crisis;
    recruitOf(db, t);
    if (!st.teams.includes(t.id)) st.teams.push(t.id);
    st.elo[t.id] = RESET_ELO; st.eloHist[t.id] = [RESET_ELO]; st.fatigue[t.id] = 0; st.earnings[t.id] = st.earnings[t.id] || 0; st.titles[t.id] = st.titles[t.id] || [];
    if (ctx && ctx.provisional) ctx.provisional(st, t.id, 16);
    if (!mine || !left.length) return;
    const ownR = !st._r; if (ownR) st._r = E.rngFrom(hash(st.seedBase, si(st), t.id, "fila"));
    const pct = st._pct || rankPct(st, db, ctx);
    for (const p of left.filter(p => !p.ret).sort((a, b) => E.ovr(b) - E.ovr(a) || (a.id < b.id ? -1 : 1)))
      if (t.players.length < 5 && regionOk(db, t, [...t.players, p.id], st) && capFits(st, db, t, p, pct)) sign(st, db, t, p, 0, "livre", pct);
    t.core = [...t.players];
    if (ownR) delete st._r;
  }
  // Pirâmide: org vai para a fila. O elenco (titulares e banco) fica livre, sem multa; ela fica inativa e sai do circuito.
  // Quem ela emprestou a outra equipe também: o empréstimo acaba e o jogador fica livre, sem contrato. Quem ela pegou
  // emprestado volta para o dono (release).
  function shelve(st, db, t) {
    for (const p of [...t.players, ...(t.bench || [])].map(id => db.players[id]).filter(Boolean)) release(st, db, p, "fechou");
    for (const p of Object.values(db.players)) {
      if (!p.loan || p.loan.from !== t.id) continue;
      const by = db.teams[p.loan.to];
      if (by) { by.players = by.players.filter(x => x !== p.id); by.bench = (by.bench || []).filter(x => x !== p.id); }
      delete p.loan; loansDirty();
      hist(st, p, "fechou", t.id, null, 0);
      p.team = null; p.ct = null; p.bench = false; p.faSince = si(st);
      if (by && st.fr) LGm().dpRefresh(st, db, by);
    }
    Object.assign(t, { players: [], bench: [], active: false, slot: false });
    st.teams = st.teams.filter(x => x !== t.id);
    CO().leave(st, db, t);
  }
  // ELO de partida de quem nasce sem histórico: a reta ELO x OVR médio das equipes que já têm ELO, sem passar de 1500
  // (ELO 1350 fixo fazia elencos bons parecerem zebras a cada vitória).
  function eloFor(st, db, t) {
    const xs = st.teams.filter(id => id !== t.id && db.teams[id] && db.teams[id].players.length === 5 && db.teams[id].vrsPts).map(id => [E.teamOvr(db.teams[id], db.players), st.elo[id]]);
    if (xs.length < 10) return RESET_ELO;
    const n = xs.length, mx = xs.reduce((a, b) => a + b[0], 0) / n, my = xs.reduce((a, b) => a + b[1], 0) / n;
    let sxy = 0, sxx = 0; for (const [x, y] of xs) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; }
    return Math.round(clamp(my + (sxx ? sxy / sxx : 0) * (E.teamOvr(t, db.players) - mx), 1250, 1500));
  }
  // Começo da temporada: equipe ativa com menos de 5 completa com agentes livres.
  // Meio do semestre (franquia): completa só uma equipe com menos de 5, com a mesma rotina do começo (fillGap e
  // stock). Não mexe no núcleo (t.core) nem no tamanho das regiões (st.mkt.regionCount).
  function fillTeam(st, db, id, ctx) {
    if (ctx) CTXX = ctx;
    const t = db.teams[id]; if (!t || t.players.length >= 5) return;
    const pct = rankPct(st, db, ctx), own = !st._r;
    if (own) st._r = E.rngFrom(hash(st.seedBase, st.year, st.sem, st.week, id, "completa-elenco"));
    if (t.players.length) fillGap(st, db, t, pct, ctx, null);
    if (t.players.length < 5) stock(st, db, t, pct);
    if (own) delete st._r;
  }
  function fillStart(st, db, ctx) {
    if (ctx) CTXX = ctx;
    const pct = rankPct(st, db, ctx); st._r = E.rngFrom(hash(st.seedBase, "inicio-elenco"));
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || t.players.length >= 5) continue;
      const empty = !t.players.length;
      if (!empty) fillGap(st, db, t, pct, ctx, null);
      if (t.players.length < 5) stock(st, db, t, pct);
      t.core = [...t.players];
      if (empty) { ctx.provisional(st, id, 16); st.elo[id] = eloFor(st, db, t); st.eloHist[id] = [st.elo[id]]; if (FRANCHISE_NEW.some(o => o.name === t.name)) (st.mkt.franchise = st.mkt.franchise || []).push(t.tag); }
    }
    // A franquia mantém o tamanho de cada região do começo (quem sai é reposto).
    st.mkt.regionCount = {}; for (const id of st.teams) { const t = db.teams[id]; if (t) st.mkt.regionCount[t.region] = (st.mkt.regionCount[t.region] || 0) + 1; }
    delete st._r;
  }
  function hslHex(h, s, l) {
    s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, "0");
    return `#${f(0)}${f(8)}${f(4)}`;
  }

  const countryName = cc => (COUNTRIES[cc] || [cc])[0];
  return { isFree, sign, feed, capFits, capMsg, evalFor, projScore, gmPlace, gmPct, gmLog, fillGap, toBench, regionMeans, countries: () => COUNTRIES, benchMax, listSale, unlist, saleWindow, saleDeadline, benchExcess, toBench, sign, enlist, shelve, capAudit, capAuditFlush, rosterFix, loansDirty, loanRes, capLoadR, capOkR, goldFits, goldenGeneration, fairSal, acceptP, preMarket, boardPct, eraCap, zMoney, orgWear, slimRetired, orgLeave, goOrgless, leaveCS: leave, satOf, buyCores, coreSale, takeOver, jobQuit, isStar, eraHiring, eraRecruit, hireScope, homeCountry, SCOPES, nextInactive, cycles, endCycle, askOut, cycleGroup, burnoutEnd, scrimMap, booms, GM, renewP, hotOf, markHot, preseason, reserveTeams, franchiseTeams, recruitFit, recruitAuto, ambOf, youthOf, LANG_NAME, fillStart, fillTeam, langWall, createOrgFor: createOrg, capPotential, scoutEstimate, devStep, envOf, countryName, momentum, travel, freeCash, ledger, spendable, renewOk, renewalTalk, reserveOf, moraleDelta, deltaView, viewAt, regionOk, loanReturns, applyPotential, ROLES, STYLES, styleOf, ensureStyles, balanceRoles, potStars, developWeek, windowOpen, moraleShift, moraleWeek, moraleView, askPrice, addFranchise, FRANCHISE_NEW, CH, search, MIN_STAY, tenure, recruitLabel, recruitOf, scoutOf, youthOf, projOvr, pressOf, culture, langOf, develop, devProfile, setCountries, init, weekly, semesterEnd, prize, stickers, value, salaryFor, clause, semLeft, payroll, rankPct, score, bigOf, subOf, subsOf, si, semLabel, sponsorOf, opsOf, retireChance, BENCH_MAX, ORG_PRIZE_SHARE };
})();
if (typeof module !== "undefined") module.exports = CSMarket;
