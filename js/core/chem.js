// Entrosamento: idioma de cada jogador, idioma da equipe, tempo jogando junto e crise de resultados.
const CSChem = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  // Idioma nativo pelo país (mesmos grupos do mercado; quem não está aqui fala a própria língua).
  const LANG = { RU: "ru", UA: "ru", BY: "ru", KZ: "ru", UZ: "ru", KG: "ru", AM: "ru", AZ: "ru", BR: "pt", PT: "pt",
    AR: "es", CL: "es", UY: "es", PE: "es", BO: "es", PY: "es", MX: "es", CO: "es", GT: "es", ES: "es",
    US: "en", CA: "en", GB: "en", AU: "en", NZ: "en", IE: "en", ZA: "en", DK: "scan", SE: "scan", NO: "scan",
    FR: "fr", BE: "fr", DE: "de", AT: "de", CH: "de", CZ: "cs", SK: "cs", RS: "yu", BA: "yu", HR: "yu", ME: "yu", SI: "yu", MK: "yu" };
  const NAME = { ru: "Russo", pt: "Português", es: "Espanhol", en: "Inglês", scan: "Escandinavo", fr: "Francês", de: "Alemão", cs: "Tcheco/eslovaco", yu: "Servo-croata",
    tr: "Turco", pl: "Polonês", mn: "Mongol", cn: "Chinês", fi: "Finlandês", hu: "Húngaro", ro: "Romeno", bg: "Búlgaro", lt: "Lituano", lv: "Letão", ee: "Estoniano",
    il: "Hebraico", xk: "Albanês", al: "Albanês", id: "Indonésio", my: "Malaio", gr: "Grego", it: "Italiano", nl: "Holandês", jp: "Japonês", kr: "Coreano", th: "Tailandês", vn: "Vietnamita", ph: "Filipino", pk: "Urdu", in: "Hindi", jo: "Árabe", lb: "Árabe", iq: "Árabe", ps: "Árabe", sg: "Inglês" };
  const native = cc => LANG[cc] || String(cc || "en").toLowerCase();
  const langName = l => NAME[l] || l.toUpperCase();
  // Inglês de base por idioma nativo (média do cenário; varia ±10 por jogador).
  const EN_BASE = { en: 100, scan: 85, de: 72, nl: 85, fi: 80, il: 78, cs: 65, yu: 65, pl: 65, lt: 70, lv: 70, ee: 72, hu: 62, ro: 65, bg: 60, xk: 62, al: 60,
    fr: 55, tr: 55, gr: 60, it: 55, pt: 45, es: 45, ru: 40, mn: 45, cn: 30, id: 55, my: 65, ph: 75, sg: 100, kr: 40, jp: 35, th: 45, vn: 40, pk: 60, in: 70 };
  // Línguas próximas: começam com alguma noção.
  const NEAR = { "pt|es": 35, "es|pt": 35, "cs|pl": 25, "pl|cs": 25, "ru|pl": 15, "ru|cs": 10, "ru|yu": 15, "yu|ru": 15, "ru|bg": 30, "bg|ru": 30, "xk|al": 100, "al|xk": 100, "scan|de": 20, "de|nl": 40, "nl|de": 40 };

  // Proficiência do jogador (0 a 100) em cada idioma; criada na primeira vez que é pedida.
  function langs(p) {
    if (p.lang) return p.lang;
    const n = native(p.country), h = (E.hashStr("lang|" + p.nick) % 1000) / 1000;
    p.lang = { [n]: 100 };
    if (n !== "en") p.lang.en = Math.round(clamp((EN_BASE[n] ?? 55) + (h - 0.5) * 20, 10, 95));
    return p.lang;
  }
  function prof(p, l) {
    const L = langs(p);
    if (L[l] != null) return L[l];
    return NEAR[native(p.country) + "|" + l] || 5;
  }
  // Comunicação: média e pior nota dos titulares num idioma.
  function commIn(db, t, l) {
    const v = t.players.map(id => db.players[id]).filter(Boolean).map(p => prof(p, l));
    if (!v.length) return 0;
    return 0.6 * v.reduce((a, b) => a + b, 0) / v.length + 0.4 * Math.min(...v);
  }
  // Idioma da equipe: converge para a língua da maioria (3+ titulares) ou para o inglês, o que comunicar melhor.
  // Para não trocar toda semana, só muda quando o outro idioma for claramente melhor (5 pontos).
  function teamLang(db, t) {
    const c = {};
    for (const id of t.players) { const p = db.players[id]; if (p) { const n = native(p.country); c[n] = (c[n] || 0) + 1; } }
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
    const opts = top && top[1] >= 3 && top[0] !== "en" ? [top[0], "en"] : ["en"];
    if (opts.length === 1) return "en";
    if (!opts.includes(t.lang)) return commIn(db, t, "en") > commIn(db, t, opts[0]) ? "en" : opts[0];   // primeira escolha: o melhor
    const cur = t.lang, other = opts.find(x => x !== cur);
    return commIn(db, t, other) > commIn(db, t, cur) + 5 ? other : cur;
  }
  const comm = (db, t) => commIn(db, t, teamLang(db, t));

  // Tempo junto: "mapas" por dupla (jogos oficiais + treino). Duplas com o IGL pesam 1,5x.
  const pk = (a, b) => a < b ? a + "|" + b : b + "|" + a;
  function fam(db, t) {
    const ids = t.players; let s = 0, w = 0;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const m = (t.pairs || {})[pk(ids[i], ids[j])] || 0;
      const pi = db.players[ids[i]], pj = db.players[ids[j]];
      const wt = (pi && pi.igl) || (pj && pj.igl) ? 1.5 : 1;
      s += wt * (1 - Math.exp(-m / 150)); w += wt;
    }
    return w ? s / w : 0;
  }
  function addPairs(t, ids, maps) {
    t.pairs = t.pairs || {};
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const k = pk(ids[i], ids[j]); t.pairs[k] = Math.round(((t.pairs[k] || 0) + maps) * 10) / 10; }
  }
  // Entrosamento (0 a 100): o idioma define o teto, o tempo junto leva até ele, a crise derruba.
  function chem(db, t) {
    if (!t || !t.players || !t.players.length) return 0;
    const c = comm(db, t), f = fam(db, t);
    return clamp((35 + 0.65 * c) * (0.3 + 0.7 * f) - (t.crisis || 0), 0, 100);
  }
  // Na partida: soma na força da equipe (o mesmo lugar do desgaste). 30 pontos de diferença valem uns 4 de OVR médio (≈ 57% dos mapas entre equipes iguais).
  const chemMod = ch => (ch - 65) * 0.02;
  // Nota de mapa efetiva: com a line nova, a vantagem da equipe no mapa encolhe e volta com o tempo junto.
  // Afinidade com os mapas da pool: conhecimento do mapa (t.maps; mapa novo começa entre 68 e 73), entrosamento e
  // estilo do elenco (cada titular com o estilo do mapa soma 1,5; nenhum, tira 1).
  const D = (typeof CS_DATA !== "undefined") ? CS_DATA : require("../data-node.js");
  const MSTYLE = {}; for (const m of D.maps || []) MSTYLE[m.id] = m.style;
  const hs = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  // Fatia de cada estilo entre os titulares do circuito (recalculada toda semana).
  function styleShares(db) {
    const c = {}; let n = 0;
    for (const t of Object.values(db.teams)) { if (t.disbanded) continue; for (const id of t.players || []) { const p = db.players[id]; if (p && p.style) { c[p.style] = (c[p.style] || 0) + 1; n++; } } }
    const out = {}; for (const k of Object.keys(c)) out[k] = Math.round(c[k] / n * 1000) / 1000;
    db.styShare = out; return out;
  }
  function mapsOf(db, t, pool) {
    const f = fam(db, t), out = {};
    const ids = pool && pool.length ? pool : Object.keys(t.maps || {});
    const styles = {}; for (const id of t.players) { const p = db.players[id]; if (p && p.style) styles[p.style] = (styles[p.style] || 0) + 1; }
    const anyStyle = Object.keys(styles).length > 0, share = db.styShare || styleShares(db);
    for (const m of ids) {
      const v = t.maps && t.maps[m] != null ? t.maps[m] : 68 + hs(t.id + "|" + m) % 6;
      // Estilo conta em relação ao normal do circuito: estilo comum não infla o mapa para todo mundo.
      const n = styles[MSTYLE[m]] || 0, st = anyStyle ? STY_ON * (n - 5 * (share[MSTYLE[m]] || 0)) : 0;
      out[m] = Math.round(75 + (v - 75) * (0.4 + 0.6 * f) + st);
    }
    return out;
  }

  // Começo da temporada: duplas que já jogam juntas ganham o tempo de casa (o menor contrato da dupla).
  function initTeam(st, db, t, si) {
    if (t.pairs) return;
    t.pairs = {};
    const ids = [...t.players, ...(t.bench || [])];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const a = db.players[ids[i]], b = db.players[ids[j]]; if (!a || !b) continue;
      const ten = Math.min(a.ct && a.ct.since != null ? si - a.ct.since : 1, b.ct && b.ct.since != null ? si - b.ct.since : 1);
      t.pairs[pk(a.id, b.id)] = Math.max(0, ten) * 45;
    }
    t.lang = teamLang(db, t);
  }
  // Depois de cada série: duplas de titulares somam os mapas; sequência de derrotas vira crise.
  function afterSeries(t, ids, maps, won, sweep) {
    addPairs(t, ids, maps);
    if (won) { t.streak = 0; t.crisis = Math.max(0, (t.crisis || 0) - 2); }
    else { t.streak = (t.streak || 0) + 1; if (t.streak >= 4) t.crisis = Math.min(30, (t.crisis || 0) + 3 + (sweep ? 1 : 0)); }
  }
  // Toda semana: treino (1 "mapa" por dupla, incluindo o banco), aprendizado de idioma e alívio da crise.
  function weekly(st, db, t, ageOf, extra = 0) {
    const ids = [...t.players, ...(t.bench || [])];
    addPairs(t, ids, 1 + extra);
    t.lang = teamLang(db, t);
    for (const id of ids) {
      const p = db.players[id]; if (!p) continue;
      const L = langs(p), age = ageOf(p), r = 0.015 * (age <= 22 ? 1.3 : age >= 30 ? 0.7 : 1);
      if (native(p.country) !== t.lang) { const cur = prof(p, t.lang); L[t.lang] = Math.round((cur + r * (92 - cur)) * 10) / 10; }
      if (L.en != null && L.en < 90 && t.lang !== "en") L.en = Math.round((L.en + 0.003 * (90 - L.en)) * 10) / 10;   // o inglês do cenário sobe devagar
    }
    t.crisis = Math.max(0, Math.round(((t.crisis || 0) - 1) * 10) / 10);
  }
  // Fim de semestre: esquece duplas de quem não está mais no elenco (mantém o arquivo pequeno).
  function prune(t) {
    if (!t.pairs) return;
    const ids = new Set([...t.players, ...(t.bench || [])]);
    for (const k of Object.keys(t.pairs)) { const [a, b] = k.split("|"); if (!ids.has(a) || !ids.has(b)) delete t.pairs[k]; }
  }

  // ---------- Rating de mapa vivo ----------
  // t.maps[m] é o quanto a equipe domina o mapa. Mexe com resultado, treino e experimentos; t.mapN[m] conta os mapas
  // jogados ali desde que o mapa entrou na rotação (sem registro = mapa antigo, já assentado).
  const STY_ON = 2.5;                            // por titular acima (ou abaixo) do normal do circuito no estilo do mapa
  const MAP_MIN = 55, MAP_MAX = 95, SETTLED = 30;
  const r1 = x => Math.round(x * 10) / 10;
  const mapBase = (t, m) => t.maps && t.maps[m] != null ? t.maps[m] : 68 + hs(t.id + "|" + m) % 6;
  const expOf = (t, m) => { const n = (t.mapN || {})[m]; return n == null ? SETTLED : n; };
  // Volatilidade: mapa novo (ou pouco jogado) mexe até 3x mais; assenta depois de uns dois campeonatos (~15 mapas).
  const volOf = (t, m) => 1 + 2 * Math.exp(-expOf(t, m) / 8);
  // Depois de cada mapa: estilo ELO. pExp = chance de a equipe vencer pelo ELO; margem = diferença de rounds.
  function mapResult(t, m, won, pExp, margin) {
    const v = mapBase(t, m), vol = volOf(t, m);
    t.maps = t.maps || {}; t.mapN = t.mapN || {};
    t.maps[m] = r1(clamp(v + 2.2 * vol * ((won ? 1 : 0) - pExp) * (0.75 + 0.5 * Math.min(1, margin)), MAP_MIN, MAP_MAX));
    if (t.mapN[m] != null) t.mapN[m]++;
  }
  // Toda semana: treino e experimentos mexem os ratings; mapa novo ganha treino nos primeiros campeonatos.
  // Também escolhe o mapa em que a equipe está investindo (puxa o veto para ele).
  function mapWeek(st, db, pool, rngOf) {
    st.mfocus = {};
    styleShares(db);
    // Mapa gasto: 30% ou mais dos mapas da equipe nas últimas 4 semanas (mínimo 6 mapas).
    st.mworn = {};
    const recent = {};
    for (const e of st.events || []) for (const c of e.series) if (c.wk != null && c.wk > st.week - 4) for (const m of c.maps || []) for (const id of [c.a, c.b]) { const r = recent[id] = recent[id] || { n: 0 }; r.n++; r[m.m] = (r[m.m] || 0) + 1; }
    for (const [id, r] of Object.entries(recent)) {
      if (r.n < 6) continue;
      const top = pool.filter(m => r[m]).sort((a, b) => r[b] - r[a] || (a < b ? -1 : 1))[0];
      if (top && r[top] / r.n >= 0.3) st.mworn[id] = top;
    }
    for (const id of st.teams) {
      const t = db.teams[id]; if (!t || t.disbanded || !t.players.length) continue;
      const r = rngOf(id);
      t.maps = t.maps || {};
      for (const m of pool) {
        const vol = volOf(t, m), fresh = expOf(t, m) < 16;
        t.mapA = t.mapA || {};
        if (t.mapA[m] == null) t.mapA[m] = mapBase(t, m);
        let v = mapBase(t, m) + (r() * 2 - 1) * 0.9 * vol + (fresh ? 0.25 * vol : 0);
        v += (t.mapA[m] - v) * 0.04;            // volta para o nível de referência da equipe no mapa
        t.maps[m] = r1(clamp(v, MAP_MIN, MAP_MAX));
      }
      const fresh = pool.filter(m => expOf(t, m) < 16).sort((a, b) => expOf(t, a) - expOf(t, b));
      // Investir no mapa novo é coisa das primeiras semanas (uns dois campeonatos); depois vira rotina.
      if (fresh.length && r() < 0.6 * Math.max(0, 1 - (st.week - 1) / 8)) st.mfocus[id] = fresh[0];
      else if (r() < 0.3) { const weak = pool.slice().sort((a, b) => mapBase(t, a) - mapBase(t, b)).slice(0, Math.ceil(pool.length / 2)); st.mfocus[id] = weak[Math.floor(r() * weak.length)]; }
    }
  }
  // Virada: a referência anda um terço do caminho até o rating atual (mudança que se sustenta vira identidade),
  // com um leve puxão para 75 para a base toda não inflar.
  function mapSemester(db) {
    for (const t of Object.values(db.teams)) for (const m of Object.keys(t.maps || {})) {
      t.mapA = t.mapA || {};
      const a = t.mapA[m] == null ? t.maps[m] : t.mapA[m];
      t.mapA[m] = r1(clamp(a + (t.maps[m] - a) / 3 + (75 - a) * 0.05, MAP_MIN, MAP_MAX));
    }
  }
  // Mapa que entra na rotação: todo mundo começa do zero nele.
  // Começa uns 5 pontos abaixo da média da equipe nos outros mapas (± gosto pessoal) e mira o nível dela:
  // o treino das primeiras semanas fecha a diferença.
  // Saves em que o mapa novo entrou com o ponto de partida antigo (~70 para todos): sobe para o novo, nunca baixa.
  function fixNewMaps(st, db) {
    if ((st.mapFix || 0) >= 1) return;
    const pool = st.pool || [];
    for (const m of pool) {
      const fresh = Object.values(db.teams).some(t => t.mapN && t.mapN[m] != null && t.mapN[m] < 16);
      if (!fresh) continue;
      for (const t of Object.values(db.teams)) {
        if (!t.maps || t.maps[m] == null) continue;
        const vs = pool.filter(x => x !== m).map(x => mapBase(t, x)), mean = vs.reduce((a, b) => a + b, 0) / Math.max(1, vs.length);
        const taste = hs(t.id + "|gosto|" + m) % 7 - 3;
        t.maps[m] = Math.max(t.maps[m], r1(clamp(mean - 5 + taste, MAP_MIN, MAP_MAX)));
        t.mapA = t.mapA || {}; t.mapA[m] = Math.max(t.mapA[m] || 0, r1(clamp(mean + taste / 2, MAP_MIN, MAP_MAX)));
      }
    }
    st.mapFix = 1;
  }
  function newMap(db, m, pool) {
    for (const t of Object.values(db.teams)) {
      t.mapN = t.mapN || {}; t.maps = t.maps || {}; t.mapA = t.mapA || {};
      const vs = (pool || Object.keys(t.maps)).filter(x => x !== m).map(x => mapBase(t, x)), mean = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : 75;
      const taste = hs(t.id + "|gosto|" + m) % 7 - 3;
      t.mapN[m] = 0;
      t.maps[m] = r1(clamp(mean - 5 + taste, MAP_MIN, MAP_MAX));
      t.mapA[m] = r1(clamp(mean + taste / 2, MAP_MIN, MAP_MAX));
    }
  }
  return { mapResult, mapWeek, mapSemester, newMap, fixNewMaps, styleShares, volOf, native, langName, langs, prof, teamLang, comm, fam, chem, chemMod, mapsOf, initTeam, afterSeries, weekly, prune, addPairs };
})();
if (typeof module !== "undefined") module.exports = CSChem;
