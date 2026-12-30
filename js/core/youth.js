// Gerador de prospectos fictícios (nova geração a cada semestre). Lógica pura, sem DOM.
const CSYouth = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  // Países de cada região com peso. Os de peso pequeno aparecem de vez em quando (Coreia, Japão, Chile, Bolívia...).
  const ORIGINS = {
    "Europa": { RU: 18, UA: 8, DK: 7, FR: 7, PL: 7, SE: 6, KZ: 4, DE: 4, TR: 4, FI: 3, GB: 3, BY: 3, CZ: 2, RO: 2, BG: 2, LT: 2, RS: 2, PT: 2, ES: 2, NO: 2, LV: 1, EE: 1, SK: 1, HU: 1, BA: 1, BE: 1, NL: 1, IL: 1, UZ: 1, AT: 0.5, IT: 0.5, HR: 0.5, SI: 0.4, GR: 0.4, IE: 0.3, MK: 0.3, AM: 0.3, KG: 0.3, ZA: 0.5 },
    "Américas": { BR: 45, AR: 15, US: 15, CA: 4, CL: 4, MX: 3, UY: 2, CO: 1, PE: 1, PY: 0.5, BO: 0.5, GT: 0.4 },
    "Ásia": { CN: 25, MN: 18, AU: 15, ID: 5, MY: 3, TH: 3, PH: 3, NZ: 2, VN: 2, JP: 2, KR: 2, IN: 2, SG: 1, PK: 1 }
  };
  // Tamanho da leva por semestre e média de potencial por região (desvio padrão 6).
  // Levas mais parecidas entre as regiões (a Ásia e as Américas têm bem menos jogadores que a Europa).
  // Mesma quantidade de jovens e o mesmo potencial médio nas três regiões. O momento de cada país (±4) é que faz uma
  // cena viver fase boa ou ruim. Antes a média seguia o nível atual da região e a Europa, já mais forte, só se afastava.
  const COHORT = { "Europa": 10, "Américas": 10, "Ásia": 10 };
  const PA_MEAN = { "Europa": 78, "Américas": 78, "Ásia": 78 };
  // talento: a maioria dos craques de talento 90+ para alguns pontos abaixo (folga pessoal e ambiente, na evolução)
  const PA_MAX = 95, PA_SD = 6.5;   // teto de potencial de quem surge no simulador (como no FIFA, o auge raro fica em 94/95)
  const ROLES = [["Rifler", 40], ["Entry", 20], ["AWPer", 18], ["Lurker", 12], ["Suporte", 10]];

  // Fragmentos de nick. Cada grupo puxa um pouco o estilo do cenário daquele país.
  const SYL = {
    base: ["zor", "kai", "nex", "vex", "ryn", "dex", "fro", "mak", "sol", "tik", "zen", "vor", "bly", "jin", "rix", "nox", "kel", "mo", "sha", "dra", "kro", "fla", "tor", "lux", "vin", "sak", "ark", "zyl", "qwe", "mir", "bon", "jax", "pex", "dor", "kyl", "sen", "ral", "tex", "nik", "fyr", "hex", "gor", "lim", "pat", "rak", "sev", "tam", "yok", "zep"],
    ru: ["sh", "zh", "kir", "vlad", "mak", "dim", "yar", "ser", "tol", "bor", "kost", "lyo", "fed", "gri", "pash", "zhen", "rus", "vit"],
    pt: ["dum", "kau", "vini", "tom", "lu", "gab", "fel", "rafa", "pedr", "caio", "theo", "nand", "dud", "leo", "brun", "jhon", "dav"],
    es: ["nac", "tom", "fran", "mati", "juan", "luc", "seba", "nico", "pab", "rami", "gonz", "beto", "chi", "dieg"],
    en: ["blaze", "ghost", "rift", "nova", "jolt", "vapor", "frost", "hawk", "drift", "skye", "brix", "colt", "dash", "flux", "grit", "volt", "wren"],
    zh: ["zhang", "xiao", "hao", "jun", "yu", "feng", "long", "chen", "wei", "lin", "ming", "kang", "tian", "bo", "rui"],
    mn: ["bat", "bold", "tem", "gan", "erd", "sukh", "tog", "ulzii", "naran", "dash", "mend"],
    nord: ["mag", "kas", "rasm", "frej", "osk", "emil", "sig", "bjor", "lass", "nils", "aske", "hug"],
    fr: ["lucas", "theo", "noel", "jul", "mael", "enzo", "bast", "hugo", "remy"],
    pl: ["kac", "pash", "mich", "kub", "szym", "bart", "wikt", "dom", "jas"],
    tr: ["mert", "emre", "can", "kaan", "efe", "arda", "baris", "ozan"],
    kr: ["min", "jun", "seo", "hyun", "kang", "park", "joon", "sung", "dae"],
    jp: ["ken", "ryo", "yuki", "tak", "haru", "sora", "kaz", "ren"],
    de: ["lukas", "fab", "tabs", "kris", "jan", "nils", "tim", "felix", "jonas"]
  };
  const GROUP = { RU: "ru", UA: "ru", BY: "ru", KZ: "ru", UZ: "ru", KG: "ru", AM: "ru", BR: "pt", PT: "pt", AR: "es", CL: "es", UY: "es", MX: "es", CO: "es", PE: "es", PY: "es", BO: "es", GT: "es", ES: "es",
    US: "en", CA: "en", GB: "en", AU: "en", NZ: "en", IE: "en", ZA: "en", CN: "zh", MN: "mn", DK: "nord", SE: "nord", NO: "nord", FI: "nord", FR: "fr", BE: "fr", PL: "pl", TR: "tr", KR: "kr", JP: "jp", DE: "de", AT: "de", CH: "de" };
  const ENDS = ["", "", "", "x", "n", "z", "y", "o", "ix", "on", "er", "ie", "ek", "sk", "ii", "a", "us", "ka", "es"];
  const ENDS_BY = { pt: ["zera", "zin", "z1n", "inho", "zao", "ra"], ru: ["1x", "ky", "ov", "chik", "ya", "ka"], es: ["ito", "o", "s", "y"], zh: ["", "g", "n"], mn: ["aa", "uu", "ji", ""] };
  const WORDS = ["Starry", "Techno", "Summer", "Moon", "Ghost", "Tiger", "Nova", "Rain", "Storm", "Shadow", "Bullet", "Cobra", "Viper", "Raven", "Echo", "Pulse", "Venom", "Frost", "Blitz", "Ozzy", "Kite", "Lynx", "Mamba", "Orbit", "Pixel", "Quake", "Rogue", "Saber", "Sonic", "Zeal"];

  function leet(s, r) {
    // troca uma ou duas letras por números, como é comum no CS (i→1, o→0, e→3, a→4, s→5)
    const map = { i: "1", o: "0", e: "3", a: "4", s: "5" };
    const idx = [...s].map((c, i) => map[c] ? i : -1).filter(i => i >= 0);
    if (!idx.length) return s;
    const n = r() < 0.75 ? 1 : 2;
    const a = [...s];
    for (let k = 0; k < n; k++) { const i = idx[Math.floor(r() * idx.length)]; a[i] = map[a[i]] || a[i]; }
    return a.join("");
  }
  function caseStyle(s, r) {
    const x = r();
    if (x < 0.55) return s.toLowerCase();
    if (x < 0.78) return s[0].toUpperCase() + s.slice(1);
    if (x < 0.9 && /[a-z]$/.test(s)) return s.slice(0, -1) + s.slice(-1).toUpperCase();   // estilo xertioN
    return s.length <= 6 ? s.toUpperCase() : s[0].toUpperCase() + s.slice(1);
  }
  function makeNick(cc, r) {
    const g = GROUP[cc];
    const pick = a => a[Math.floor(r() * a.length)];
    if (r() < 0.1) return pick(WORDS) + (r() < 0.15 ? Math.floor(r() * 9 + 1) : "");
    const own = g && SYL[g] && r() < 0.65 ? SYL[g] : SYL.base;
    let s = pick(own);
    const y = r();
    if (y < 0.6) s += g && ENDS_BY[g] && r() < 0.45 ? pick(ENDS_BY[g]) : pick(ENDS);
    else if (y < 0.85 && s.length <= 4) s += pick(SYL.base).slice(0, 2);
    if (s.length > 8) s = s.slice(0, 8);
    if (r() < 0.3) s = leet(s, r);
    s = caseStyle(s, r);
    if (r() < 0.04) s += Math.floor(r() * 90 + 10);
    else if (r() < 0.025) s += "-";
    return s;
  }
  function weighted(obj, r) {
    const ent = Object.entries(obj), tot = ent.reduce((a, [, w]) => a + w, 0);
    let x = r() * tot; for (const [k, w] of ent) { x -= w; if (x <= 0) return k; } return ent[0][0];
  }
  const gauss = r => { let u = 0; for (let i = 0; i < 6; i++) u += r(); return (u - 3) / Math.sqrt(0.5); }; // ~N(0,1)

  // Gera a leva do semestre. countries: mapa de países conhecidos (os que faltarem são ignorados).
  // Um jovem da região (16 ou 17 anos). Potencial: normal em torno da média (desvio 5), até 94.
  function makeOne(st, db, countries, reg, r, seedKey, used, opts = {}) {
    let cc = opts.country || weighted(opts.mom || opts.boom || opts.demand ? momWeights(reg, opts.mom || {}, opts.boom, opts.demand) : ORIGINS[reg], r); if (!countries[cc]) cc = Object.keys(ORIGINS[reg])[0];
    // Momento do país: fase boa ou ruim da cena local, que puxa o potencial dos jovens para cima ou para baixo; fase de
    // ouro (opts.boom[país], de 1 a 0): mais 4 pontos no começo.
    const mean = ((opts.means && opts.means[reg]) ?? PA_MEAN[reg]) + ((opts.mom && opts.mom[cc]) || 0) + 4 * ((opts.boom && opts.boom[cc]) || 0) + (opts.paAdd || 0);
    let nick, guard = 0;
    do { nick = makeNick(cc, r); } while ((used.has(nick.toLowerCase()) || nick.length < 3) && guard++ < 30);
    if (used.has(nick.toLowerCase())) nick += Math.floor(r() * 9 + 1);
    used.add(nick.toLowerCase());
    const age = opts.age || (r() < 0.45 ? 16 : 17);
    const pa = Math.round(Math.max(62, Math.min(PA_MAX, mean + gauss(r) * (opts.sd || PA_SD))));
    // opts.floor (academia): OVR mais longe do potencial, 24 pontos abaixo com 14 anos e 3 a menos por ano (21 com 15, 12
    // com 18), mais 0 a 5; no mínimo opts.floor.
    const ovr0 = opts.floor != null ? Math.max(opts.floor, pa - Math.max(12, 24 - 3 * (age - 14)) - Math.floor(r() * 6)) : opts.gap != null ? Math.max(52, pa - opts.gap - Math.floor(r() * 4)) : Math.max(52, pa - (age === 16 ? 13 + Math.floor(r() * 8) : 10 + Math.floor(r() * 7)));
    const role = weighted(Object.fromEntries(ROLES), r);
    const igl = r() < 0.08;
    let id = nick.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "p"; while (db.players[id]) id += "-y";
    const p = { id, nick, name: "", role, igl, team: null, level: ovr0, src: "g", country: cc, born: st.year - age, bioSrc: "k", pa, attrs: E.genAttrs(ovr0, role, igl, "gen|" + seedKey + "|" + nick), gen: { y: st.year, s: st.sem, reg } };
    // ajusta para o OVR ficar no alvo
    const diff = ovr0 - E.ovr(p); if (diff) for (const k of Object.keys(p.attrs)) if (k !== "leadership" && k !== "aggression") p.attrs[k] = Math.max(20, Math.min(99, p.attrs[k] + diff));
    db.players[id] = p;
    return p;
  }
  // Pesos dos países de uma região ajustados pelo momento (cena em alta forma mais jovens).
  // Fase de ouro: peso ×(1 + 2s) mais s × metade do maior peso da região (país pequeno também aparece).
  // demand (cenário do zero): { [região]: { [país]: fatia das equipes } } e k: onde há equipes de um país, há mais garotos dele.
  function momWeights(reg, mom, boom, demand) {
    const o = {}, mx = Math.max(...Object.values(ORIGINS[reg])), tot = Object.values(ORIGINS[reg]).reduce((a, b) => a + b, 0), D = demand && demand[reg], k = D ? demand.k[reg] : 0;
    const base = { ...ORIGINS[reg] };
    if (D) for (const cc of new Set([...Object.keys(base), ...Object.keys(D)])) base[cc] = (base[cc] || 0) * (1 - k) + (D[cc] || 0) * tot * k;
    for (const [cc, w] of Object.entries(base)) { const b = (boom && boom[cc]) || 0; o[cc] = w * Math.max(0.4, 1 + (mom[cc] || 0) / 8) * (1 + 2 * b) + b * mx * 0.5; }
    return o;
  }
  // Geração de ouro: cinco jovens fortes do mesmo país, que já jogam juntos fora do circuito.
  function golden(st, db, countries, cc, reg, seedKey, opts = {}) {
    const r = E.rngFrom(E.hashStr(seedKey)), used = new Set(Object.values(db.players).map(p => p.nick.toLowerCase())), out = [];
    const roles = ["AWPer", "Entry", "Lurker", "Suporte", "Rifler"];
    for (let i = 0; i < 5; i++) {
      const p = makeOne(st, db, countries, reg, r, seedKey + "|" + i, used, { ...opts, country: cc, paAdd: 7, sd: 3, age: (opts.ageMin ?? 17) + Math.floor(r() * (opts.ageSpan ?? 3)), gap: 7 });
      if (p.role !== roles[i]) { p.role = roles[i]; }
      if (i === 3 && !out.some(x => x.igl)) p.igl = true;
      out.push(p);
    }
    return out;
  }
  // Leva do semestre: tamanho por região (opts.sizes) e média de potencial por região (opts.means).
  function cohort(st, db, countries, seedKey, opts = {}) {
    const r = E.rngFrom(E.hashStr(seedKey));
    const used = new Set(Object.values(db.players).map(p => p.nick.toLowerCase()));
    const sizes = opts.sizes || COHORT, out = [];
    for (const reg of Object.keys(sizes)) {
      const n = sizes[reg] + (r() < 0.5 ? 0 : r() < 0.5 ? 1 : -1);
      for (let i = 0; i < n; i++) out.push(makeOne(st, db, countries, reg, r, seedKey, used, opts));
    }
    return out;
  }
  // Jogador adulto do cenário local (para montar organizações novas): idade, OVR e função definidos por quem chama.
  function adult(st, db, countries, reg, cc, seedKey, o) {
    const r = E.rngFrom(E.hashStr(seedKey));
    const used = new Set(Object.values(db.players).map(p => p.nick.toLowerCase()));
    if (!countries[cc]) cc = Object.keys(ORIGINS[reg])[0];
    let nick, guard = 0;
    do { nick = makeNick(cc, r); } while ((used.has(nick.toLowerCase()) || nick.length < 3) && guard++ < 30);
    if (used.has(nick.toLowerCase())) nick += Math.floor(r() * 9 + 1);
    let id = nick.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "p"; while (db.players[id]) id += "-l";
    const p = { id, nick, name: "", role: o.role, igl: !!o.igl, team: null, level: o.ovr, src: "g", country: cc, born: st.year - o.age, bioSrc: "k", pa: o.pa, attrs: E.genAttrs(o.ovr, o.role, !!o.igl, "local|" + seedKey + "|" + nick), gen: { y: st.year, s: st.sem, reg, local: true } };
    const diff = o.ovr - E.ovr(p); if (diff) for (const k of Object.keys(p.attrs)) if (k !== "leadership" && k !== "aggression") p.attrs[k] = Math.max(20, Math.min(99, p.attrs[k] + diff));
    db.players[id] = p;
    return p;
  }
  // Jovem de academia (franquia): 14 ou 15 anos (opts.age: outra idade, na fundação), mais cru. opts.country é decidido pela academia; opts.year é o ano do
  // semestre em que ele estreia (a idade conta a partir dele); opts.used: nicks já em uso (uma busca só por lote).
  function kid(st, db, countries, reg, seedKey, opts = {}) {
    const r = E.rngFrom(E.hashStr(seedKey));
    const used = opts.used || new Set(Object.values(db.players).map(p => p.nick.toLowerCase()));
    const age = opts.age || (r() < 0.5 ? 14 : 15);
    const p = makeOne(st, db, countries, reg, r, seedKey, used, { ...opts, age, floor: opts.floor ?? 45 });
    if (opts.year != null) p.born = opts.year - age;
    return p;
  }
  // Reposição de um aposentado: jovem da mesma região, quase sempre do mesmo país.
  function replacement(st, db, countries, reg, country, seedKey, opts = {}) {
    const r = E.rngFrom(E.hashStr(seedKey));
    const used = new Set(Object.values(db.players).map(p => p.nick.toLowerCase()));
    const cc = (opts.force || r() < 0.6) && countries[country] ? country : undefined;
    return makeOne(st, db, countries, reg, r, seedKey, used, { ...opts, country: cc });
  }
  return { adult, replacement, cohort, golden, kid, momWeights, weighted, makeNick, ORIGINS, COHORT, PA_MEAN, GROUP };
})();
if (typeof module !== "undefined") module.exports = CSYouth;
