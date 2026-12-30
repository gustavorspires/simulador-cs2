// Regras da temporada: formato das partidas, receitas dos torneios, calendário, mapas e mundo.
// Sem st.rules (save antigo) valem as regras padrão, que reproduzem o simulador de antes. Ver docs/REGRAS.md.
// Puro: funciona no navegador (CSRules) e no Node (module.exports).
const CSRules = (() => {
  const REGIONS = ["Europa", "Américas", "Ásia"];
  const clone = x => JSON.parse(JSON.stringify(x));
  const MAJOR_DEFAULT = {
    stages: [{ type: "suico", n: 16, bo: 3, inv: 0 }, { type: "suico", n: 16, bo: 3, inv: 8 }, { type: "suico", n: 16, bo: 3, inv: 8 }],
    po: { n: 8, bo: 3, final: 5 }
  };
  const DEFAULT = {
    v: 1,
    match: { half: 12, otHalf: 3, startMoney: 800, otMoney: 0, maxMoney: 16000, timeouts: 4, decider: "veto" },
    formats: { t1: null, t2: null, t3: null, major: MAJOR_DEFAULT, t4: { bo: 1, po: 8, poBo: 3, final: 3 }, qual: { bo: 1, last: 3 } },
    calendar: { t1: 7, t2: 7, t3: 7, t4: 7, majors: 2 },
    major: { rmr: true, legends: false, slots: { "Europa": 6, "Américas": 6, "Ásia": 4 } },
    maps: { pool: null, rotate: true },
    world: { incidents: 1, fatigue: true, growth: 1, balance: "realista", prize: 1, share: "padrao", draw: "potes", rankWindow: 26, bench: 3, burnout: false, scrims: false, booms: false, meta: false, churn: 1 }
  };
  const SKILL = { realista: 0.2, zebras: 0.13, previsivel: 0.28 };
  const SHARES = {
    padrao: [0.40, 0.17, 0.08, 0.08, 0.035, 0.035, 0.035, 0.035],
    topo: [0.50, 0.20, 0.08, 0.08, 0.025, 0.025, 0.025, 0.025],
    plana: [0.30, 0.15, 0.09, 0.09, 0.05, 0.05, 0.05, 0.05]
  };
  // Modelos prontos de receita. null = a grade de sempre (cada organizadora com o seu formato).
  const PRESETS = {
    evento: [
      { id: "grade", name: "Grade padrão (dupla eliminação ou suíço, conforme a organizadora)", r: null },
      { id: "suico", name: "Suíço de 16 + playoffs de 8", r: { stages: [{ type: "suico", n: 16, bo: "misto", inv: 0 }], po: { n: 8, bo: 3, final: 5 } } },
      { id: "dupla", name: "Dois grupos de 8 em dupla eliminação + playoffs de 6", r: { stages: [{ type: "dupla", n: 16, bo: 3, adv: 3, inv: 0 }], po: { n: 6, bo: 3, final: 5 } } },
      { id: "gsl", name: "Quatro grupos GSL de 4 + playoffs de 8", r: { stages: [{ type: "gsl", n: 16, bo: 3, inv: 0 }], po: { n: 8, bo: 3, final: 5 } } },
      { id: "gsl8", name: "Dois grupos GSL de 4 + playoffs de 4", r: { stages: [{ type: "gsl", n: 8, bo: 3, inv: 0 }], po: { n: 4, bo: 3, final: 3 } } },
      { id: "liga", name: "Liga de 8 em pontos corridos + playoffs de 4", r: { stages: [{ type: "pontos", n: 8, g: 8, adv: 4, bo: 3, inv: 0 }], po: { n: 4, bo: 3, final: 5 } } },
      { id: "mata8", name: "Mata-mata de 8", r: { stages: [], po: { n: 8, bo: 3, final: 3 } } },
      { id: "mata16", name: "Mata-mata de 16", r: { stages: [], po: { n: 16, bo: 1, final: 3 } } }
    ],
    major: [
      { id: "padrao", name: "Três fases suíças de 16 + playoffs de 8", r: MAJOR_DEFAULT },
      { id: "duas", name: "Duas fases suíças de 16 + playoffs de 8", r: { stages: [{ type: "suico", n: 16, bo: 3, inv: 0 }, { type: "suico", n: 16, bo: 3, inv: 8 }], po: { n: 8, bo: 3, final: 5 } } },
      { id: "uma", name: "Uma fase suíça de 16 + playoffs de 8", r: { stages: [{ type: "suico", n: 16, bo: 3, inv: 0 }], po: { n: 8, bo: 3, final: 5 } } },
      { id: "gsl", name: "Grupos GSL de 4 (16 equipes) + playoffs de 8", r: { stages: [{ type: "gsl", n: 16, bo: 3, inv: 0 }], po: { n: 8, bo: 3, final: 5 } } },
      { id: "classico", name: "Desafiantes em suíço + lendas em GSL + playoffs de 8", r: { stages: [{ type: "suico", n: 16, bo: "misto", inv: 0 }, { type: "gsl", n: 16, bo: 3, inv: 8 }], po: { n: 8, bo: 3, final: 5 } } }
    ]
  };
  // ---------- Calendário ----------
  const SEM_WEEKS = 26, BLOCKS = 7;
  // Semanas que importam no semestre, tiradas dos próprios eventos (valem para qualquer regra de calendário).
  // blockEnds: última semana de cada bloco com torneio; rmr e majorStart/majorEnd: null sem RMR ou sem Major.
  const CALC = new WeakMap();
  function calendar(st) {
    const evs = (st && st.events) || [];
    let c = CALC.get(evs);
    if (c && c.n === evs.length) return c;
    const wk = e => (e.phases || []).map(p => p.week).filter(w => w != null);
    const major = evs.find(isMajor), rmrs = evs.filter(e => isRmr(e) && wk(e).length);
    const ends = {};
    for (const e of evs) if (e.block && !TIERS[e.tier].feeder && wk(e).length) ends[e.block] = Math.max(ends[e.block] || 0, ...wk(e));
    const blockEnds = Object.values(ends).sort((a, b) => a - b);
    c = { n: evs.length, weeks: SEM_WEEKS, window: SEM_WEEKS + 1, blockEnds, lastBlockEnd: blockEnds.length ? blockEnds[blockEnds.length - 1] : null,
      rmr: rmrs.length ? Math.min(...rmrs.flatMap(wk)) : null,
      majorStart: major && wk(major).length ? Math.min(...wk(major)) : null, majorEnd: major && wk(major).length ? Math.max(...wk(major)) : null,
      majorInvite: major ? major.inviteWeek ?? null : null };
    CALC.set(evs, c);
    return c;
  }

  // ---------- Tiers ----------
  // O que cada tipo de evento é, em vez de comparar o nome do tier pelo código:
  //   rank: ordem de importância (equipe num evento de rank igual ou maior está ocupada para o menor)
  //   elite: título grande (tier 1 e Major); spotlight: rende matéria e destaque de jogador
  //   inPerson: presencial (true, false ou "playoffs": só a fase final); busy: ocupa a semana da equipe
  //   feeder: só classifica para outro evento (prêmio e VRS pelo evento pai); minor: só lances raros viram destaque
  //   fill: vaga não preenchida vai para a próxima do ranking; invites: tem convites; lock: elenco travado desde o convite
  //   skippable: equipe do topo cansada pode recusar; listed: aparece nas listas de torneio; group: grupo nessa lista
  //   upset: zebra a partir de quantos pontos de VRS vira notícia; finalBo: final da grade padrão
  //   firstPhase: onde é a primeira fase ("estudio", "pavilhao" ou "mesmo" local dos playoffs)
  //   travel: custo de viagem pago pela equipe (0: o organizador paga)
  //   hl: peso dos lances do evento na seleção da semana
  //   aw, evps, mvp: peso no prêmio do ano, EVPs entregues e pontos do MVP; koLabel: nome da chave na tela
  //   quiet: roda em segundo plano, sem notícia (VPC da franquia)
  const base = { elite: false, spotlight: false, inPerson: true, busy: true, feeder: false, minor: false, fill: false, invites: true, lock: false, skippable: false,
    listed: true, group: "Outros", upset: 150, finalBo: 5, firstPhase: "estudio", evps: 0, mvp: 0, koLabel: "Playoffs", travel: 0, hl: 1, quiet: false };
  const tier = x => ({ ...base, ...x });
  const TIERS = {
    major: tier({ label: "Major", k: 40, w: 10, color: "#eab448", rank: 5, elite: true, spotlight: true, lock: true, hl: 1.6, group: "RMR e Major", aw: 1, evps: 5, mvp: 12 }),
    t1: tier({ label: "Tier 1", k: 32, w: 7, color: "#5ab0f0", rank: 4, elite: true, spotlight: true, fill: true, lock: true, hl: 1.3, group: "bloco", aw: 0.8, evps: 4, mvp: 7 }),
    rmr: tier({ label: "RMR", k: 20, w: 3, color: "#c77dff", rank: 3.5, spotlight: true, feeder: true, lock: true, hl: 1.1, group: "RMR e Major", aw: 0.35 }),
    t2: tier({ label: "Tier 2", k: 24, w: 4, color: "#4cc38a", rank: 3, fill: true, skippable: true, group: "bloco", firstPhase: "pavilhao", travel: 25000, aw: 0.5, evps: 3, mvp: 3 }),
    t3: tier({ label: "Tier 3", k: 18, w: 0.6, color: "#b5a96a", rank: 2, fill: true, group: "bloco", finalBo: 3, hl: 0.7, firstPhase: "mesmo", travel: 12000, aw: 0.15, evps: 2, mvp: 0.8 }),
    t4: tier({ label: "Tier 4", k: 12, w: 0.25, color: "#8f8a7a", rank: 1, inPerson: "playoffs", travel: 8000, hl: 0.45, aw: 0.05, evps: 1, mvp: 0.3 }),
    qual: tier({ label: "Classificatório", k: 16, w: 1, color: "#d08a5c", rank: 0, inPerson: false, busy: false, feeder: true, minor: true, invites: false, listed: false, upset: 230, aw: 0.08, hl: 0.4, koLabel: "Chave" })
  };
  // Cenário franquia: liga fechada (online, 1 ou 2 rodadas por semana), Premier Cup no meio do ano e VPC em segundo plano.
  TIERS.liga = { ...TIERS.t1, label: "Liga", k: 28, w: 6, rank: 4, fill: false, lock: false, invites: false, inPerson: false, travel: 0, group: "liga" };
  TIERS.msi = { ...TIERS.major, label: "Premier Cup", k: 36, w: 8, rank: 4.5, invites: false };
  TIERS.asc = { ...TIERS.t4, label: "VPC", rank: 1, invites: false, inPerson: false, travel: 0, quiet: true };
  // Copa das academias: aparece no noticiário (só o campeão), sem VRS, ELO, coeficiente, carreira nem pautas.
  TIERS.acad = { ...TIERS.t4, label: "Academias", k: 0, w: 0, rank: 0.5, invites: false, busy: false, aw: 0, evps: 0, mvp: 0, travel: 0, acad: true };
  // Evento a que um classificatório ou RMR dá vaga.
  const parentOf = (st, e) => e && e.parent ? ((st && st.events) || []).find(x => x.id === e.parent) || null : null;
  const isMajor = e => !!e && (e.tier || e) === "major";
  const isRmr = e => !!e && (e.tier || e) === "rmr";
  const T = e => TIERS[e && e.tier ? e.tier : e] || TIERS.qual;

  const TYPE_NAME = { suico: "suíço", gsl: "grupos GSL de 4", dupla: "grupos de 8 em dupla eliminação", pontos: "pontos corridos", liga: "liga em duas metades" };

  // Quantas equipes saem de uma fase.
  function advOf(s) {
    if (s.type === "suico" || s.type === "gsl") return s.n / 2;
    if (s.type === "dupla") return 2 * (s.adv || 3);
    if (s.type === "pontos") return (s.n / (s.g || s.n)) * (s.adv || 1);
    return 0;   // liga: ninguém avança, a tabela decide
  }
  // Tamanho do evento: a primeira fase inteira mais quem entra direto nas seguintes (sem fases: os playoffs).
  const sizeOf = r => r.stages.length ? r.stages[0].n + r.stages.slice(1).reduce((a, s) => a + (s.inv || 0), 0) : r.po.n;
  const isPow2 = n => n > 0 && (n & (n - 1)) === 0;

  // O que não fecha numa receita. maxStages: fases antes dos playoffs que cabem no calendário.
  // opts.inv0: aceita convidadas diretas já na fase 1 (Major com Lendas: parte entra direto, o resto vem dos classificatórios).
  function validate(r, maxStages = 3, opts = {}) {
    const err = [];
    if (!r || !Array.isArray(r.stages) || !r.po) return ["Receita incompleta."];
    if (r.stages.length > maxStages) err.push(`No máximo ${maxStages} fases antes dos playoffs.`);
    let prevAdv = null;
    r.stages.forEach((s, i) => {
      const L = `Fase ${i + 1}`, n = s.n;
      if (!TYPE_NAME[s.type]) { err.push(`${L}: tipo desconhecido.`); return; }
      if (i > 0 && n !== prevAdv + (s.inv || 0)) err.push(`${L}: ${n} equipes, mas chegam ${prevAdv} da fase anterior e ${s.inv || 0} convidadas.`);
      if (i === 0 && s.inv && (!opts.inv0 || s.inv >= n)) err.push(`${L}: convidadas diretas só a partir da fase 2.`);
      if (s.type === "suico" && ![8, 16, 32].includes(n)) err.push(`${L}: o suíço precisa de 8, 16 ou 32 equipes.`);
      if (s.type === "gsl" && (n % 4 || n < 4 || n > 32)) err.push(`${L}: GSL precisa de múltiplo de 4 equipes, até 32.`);
      if (s.type === "dupla" && n !== 16) err.push(`${L}: dupla eliminação usa dois grupos de 8 (16 equipes).`);
      if (s.type === "dupla" && ![2, 3, 4].includes(s.adv)) err.push(`${L}: na dupla eliminação avançam 2, 3 ou 4 por grupo.`);
      if (s.type === "liga" && !(n >= 4 && n <= 12)) err.push(`${L}: liga com 4 a 12 equipes.`);
      if (s.type === "pontos") {
        if (n < 4 || n > 32) err.push(`${L}: pontos corridos com 4 a 32 equipes.`);
        if (!(s.g >= 3 && s.g <= 10) || n % s.g) err.push(`${L}: o número de equipes precisa dividir em grupos de 3 a 10.`);
        if (!(s.adv >= 1 && s.adv < s.g)) err.push(`${L}: avançam de 1 a ${(s.g || 2) - 1} por grupo.`);
      }
      if (s.type !== "suico" && ![1, 3].includes(s.bo)) err.push(`${L}: melhor de 1 ou de 3.`);
      if (s.type === "suico" && ![1, 3, "misto"].includes(s.bo)) err.push(`${L}: suíço em MD1, MD3 ou misto.`);
      prevAdv = advOf(s);
    });
    const p = r.po, last = r.stages[r.stages.length - 1];
    const liga = !!last && last.type === "liga" && p.n === 0;   // liga sem playoffs: não pede formato de série
    if (!liga && (![1, 3, 5].includes(p.bo) || ![1, 3, 5].includes(p.final))) err.push("Playoffs: melhor de 1, 3 ou 5.");
    if (!r.stages.length) { if (![4, 8, 16].includes(p.n)) err.push("Mata-mata direto com 4, 8 ou 16 equipes."); }
    else if (p.n === 0) { if (!liga && !(last.type === "pontos" && last.g === last.n)) err.push("Sem playoffs só depois de pontos corridos em grupo único."); }
    else if (last.type === "liga") err.push("Depois da liga não há playoffs.");
    else if (p.n === 6) { if (!(last.type === "dupla" && last.adv === 3)) err.push("Playoffs de 6 só depois de dupla eliminação com 3 por grupo."); }
    else if (!isPow2(p.n) || p.n < 2 || p.n > 16) err.push("Playoffs de 2, 4, 8 ou 16 equipes.");
    else if (p.n !== prevAdv) err.push(`Playoffs de ${p.n}, mas avançam ${prevAdv} da última fase.`);
    if (sizeOf(r) > 40) err.push("No máximo 40 equipes por evento.");
    return err;
  }

  // Completa o que faltar com o padrão e corrige valores fora do lugar (save antigo ou rascunho velho).
  function normalize(x) {
    const r = clone(DEFAULT);
    if (!x) return r;
    const pick = (dst, src, keys) => { for (const k of keys) if (src && src[k] !== undefined) dst[k] = src[k]; };
    pick(r.match, x.match, Object.keys(r.match));
    pick(r.calendar, x.calendar, Object.keys(r.calendar));
    pick(r.world, x.world, Object.keys(r.world));
    if (x.world && x.world.dynasty != null && x.world.burnout == null) r.world.burnout = !!x.world.dynasty;   // "Fim de dinastia" virou "Burnout"
    if (x.major) { if (x.major.rmr !== undefined) r.major.rmr = !!x.major.rmr; if (x.major.legends !== undefined) r.major.legends = !!x.major.legends; pick(r.major.slots, x.major.slots, REGIONS); }
    if (x.maps) { if (Array.isArray(x.maps.pool)) r.maps.pool = x.maps.pool.slice(); if (x.maps.rotate !== undefined) r.maps.rotate = !!x.maps.rotate; }
    if (x.formats) {
      for (const t of ["t1", "t2", "t3"]) if (x.formats[t] !== undefined) r.formats[t] = x.formats[t] && !validate(x.formats[t], 3).length ? clone(x.formats[t]) : null;
      if (x.formats.major && !validate(x.formats.major, 3, { inv0: true }).length) r.formats.major = clone(x.formats.major);
      pick(r.formats.t4, x.formats.t4, Object.keys(r.formats.t4));
      pick(r.formats.qual, x.formats.qual, Object.keys(r.formats.qual));
    }
    const M = r.match, cl = (v, a, b, d) => Number.isFinite(+v) ? Math.max(a, Math.min(b, Math.round(+v))) : d;
    M.half = cl(M.half, 5, 16, 12); M.otHalf = [3, 6].includes(+M.otHalf) ? +M.otHalf : 3;
    M.startMoney = cl(M.startMoney, 400, 16000, 800); M.maxMoney = cl(M.maxMoney, 4000, 30000, 16000); M.timeouts = cl(M.timeouts, 0, 8, 4);
    M.otMoney = cl(M.otMoney, 0, 30000, 0); if (M.decider !== "sorteio") M.decider = "veto";
    for (const t of ["t1", "t2", "t3", "t4"]) r.calendar[t] = cl(r.calendar[t], 0, 7, 7);
    r.calendar.majors = [0, 1, 2].includes(+r.calendar.majors) ? +r.calendar.majors : 2;
    for (const reg of REGIONS) r.major.slots[reg] = cl(r.major.slots[reg], 0, 16, DEFAULT.major.slots[reg]);
    const W = r.world;
    W.incidents = [0, 0.4, 1].includes(+W.incidents) ? +W.incidents : 1; W.growth = [0, 0.5, 1].includes(+W.growth) ? +W.growth : 1;
    W.fatigue = !!W.fatigue; if (!SKILL[W.balance]) W.balance = "realista"; W.prize = [0.5, 1, 2].includes(+W.prize) ? +W.prize : 1;
    if (!SHARES[W.share]) W.share = "padrao"; if (W.draw !== "aleatorio") W.draw = "potes";
    W.rankWindow = [13, 26, 52].includes(+W.rankWindow) ? +W.rankWindow : 26; W.bench = cl(W.bench, 0, 3, 3);
    W.burnout = !!W.burnout; W.scrims = !!W.scrims; W.booms = !!W.booms; W.meta = !!W.meta; W.churn = [0, 0.5, 1].includes(+W.churn) ? +W.churn : 1;
    const T4 = r.formats.t4; T4.bo = [1, 3].includes(+T4.bo) ? +T4.bo : 1; T4.po = [4, 8].includes(+T4.po) ? +T4.po : 8;
    T4.poBo = [1, 3, 5].includes(+T4.poBo) ? +T4.poBo : 3; T4.final = [1, 3, 5].includes(+T4.final) ? +T4.final : 3;
    const Q = r.formats.qual; Q.bo = [1, 3].includes(+Q.bo) ? +Q.bo : 1; Q.last = [1, 3, 5].includes(+Q.last) ? +Q.last : 3;
    return r;
  }

  // Regras de partida para o motor (o dinheiro da prorrogação no automático segue o tamanho da metade).
  function matchRules(rules) {
    const M = (rules && rules.match) || DEFAULT.match;
    return { half: M.half, otHalf: M.otHalf, startMoney: M.startMoney, otMoney: M.otMoney || (M.half <= 12 ? 12500 : 10000), maxMoney: M.maxMoney, timeouts: M.timeouts };
  }
  const isDefaultMatch = rules => { const a = matchRules(rules), b = matchRules(null); return Object.keys(b).every(k => a[k] === b[k]) && (!rules || !rules.match || rules.match.decider !== "sorteio"); };
  const skillOf = rules => SKILL[(rules && rules.world && rules.world.balance) || "realista"];
  const mrLabel = rules => `MR${((rules && rules.match) || DEFAULT.match).half}`;

  // Texto do formato, para a página do torneio e a tela de regras.
  const boTxt = b => b === "misto" ? "MD1, com as decisivas em MD3" : `MD${b}`;
  function describe(r) {
    if (!r) return "";
    const parts = r.stages.map((s, i) => {
      const pre = r.stages.length > 1 ? `Fase ${i + 1}: ` : "";
      const inv = s.inv ? ` (${s.inv} entram direto aqui)` : "";
      const a = advOf(s);
      if (s.type === "suico") return `${pre}suíço de ${s.n}${inv} em ${boTxt(s.bo)}; avançam ${a}, com ${Math.log2(s.n) - 1} vitórias.`;
      if (s.type === "gsl") return `${pre}${s.n / 4} grupo${s.n > 4 ? "s" : ""} GSL de 4${inv} em ${boTxt(s.bo)}; avançam 2 por grupo.`;
      if (s.type === "liga") return `${pre}liga de ${s.n} em duas metades (todos contra todos em cada uma), ${boTxt(s.bo)}.`;
      if (s.type === "dupla") return `${pre}dois grupos de 8 em dupla eliminação${inv}, ${boTxt(s.bo)}; avançam ${s.adv} por grupo.`;
      return `${pre}${s.n === s.g ? `todos contra todos com ${s.n}` : `${s.n / s.g} grupos de ${s.g} em pontos corridos`}${inv}, ${boTxt(s.bo)}; ${s.n === s.g ? `avançam ${s.adv}` : `avançam ${s.adv} por grupo`}.`;
    });
    const p = r.po;
    if (p.n === 0) parts.push("Sem playoffs: a tabela decide o campeão.");
    else if (p.n === 6) parts.push(`Playoffs de 6 (os primeiros de grupo esperam na semifinal), em ${boTxt(p.bo)} e final em ${boTxt(p.final)}.`);
    else parts.push(`${r.stages.length ? "Playoffs" : "Mata-mata"} de ${p.n} em ${boTxt(p.bo)}, final em ${boTxt(p.final)}.`);
    return parts.join(" ");
  }

  return { SEM_WEEKS, BLOCKS, calendar, TIERS, T, parentOf, isMajor, isRmr, DEFAULT, MAJOR_DEFAULT, PRESETS, SHARES, SKILL, TYPE_NAME, REGIONS, advOf, sizeOf, validate, normalize, matchRules, isDefaultMatch, skillOf, mrLabel, describe, clone };
})();
if (typeof module !== "undefined") module.exports = CSRules;
