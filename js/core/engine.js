// Motor de simulação. JavaScript puro, sem DOM: roda no navegador e no Node.
const CSEngine = (() => {
  // ---------- Aleatoriedade com seed ----------
  function rngFrom(seed) {
    let a = (seed >>> 0) || 1;
    const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
    r.normal = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    r.pick = (arr, w) => { if (!w) return arr[Math.floor(r() * arr.length)]; const s = w.reduce((x, y) => x + y, 0); let t = r() * s; for (let i = 0; i < arr.length; i++) { t -= w[i]; if (t <= 0) return arr[i]; } return arr[arr.length - 1]; };
    return r;
  }
  function hashStr(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---------- Atributos ----------
  const ATTR_GROUPS = [
    { id: "mira", name: "Mira", attrs: [["aim", "Pontaria"], ["reflexes", "Reflexos"], ["spray", "Controle de spray"], ["hs", "Precisão de headshot"], ["awp", "AWP"]] },
    { id: "tatica", name: "Tática", attrs: [["positioning", "Posicionamento"], ["gamesense", "Leitura de jogo"], ["utility", "Utilitários"], ["teamwork", "Trabalho em equipe"]] },
    { id: "mental", name: "Mental", attrs: [["clutch", "Clutch"], ["consistency", "Consistência"], ["composure", "Sangue-frio"]] },
    { id: "estilo", name: "Estilo e liderança", attrs: [["entry", "Entrada"], ["aggression", "Agressividade"], ["leadership", "Liderança"]] }
  ];
  const ATTR_KEYS = ATTR_GROUPS.flatMap(g => g.attrs.map(a => a[0]));
  const ATTR_LABEL = Object.fromEntries(ATTR_GROUPS.flatMap(g => g.attrs));
  const ROLES = ["AWPer", "Entry", "Rifler", "Lurker", "Suporte"];
  const ROLE_OFFSETS = {
    AWPer:   { awp: 8, aim: -2, spray: -6, hs: -8, positioning: 4, entry: -12, aggression: -12, utility: -6 },
    Entry:   { entry: 10, aggression: 14, reflexes: 4, aim: 2, awp: -34, clutch: -5, consistency: -3, positioning: -3 },
    Rifler:  { aim: 4, spray: 4, hs: 4, awp: -30, utility: -2 },
    Lurker:  { positioning: 6, gamesense: 5, clutch: 5, aggression: -8, awp: -30, entry: -6, teamwork: -3 },
    Suporte: { utility: 9, teamwork: 8, aim: -3, entry: -4, awp: -30, aggression: -6, hs: -2 }
  };
  const OVR_WEIGHTS = {
    AWPer:   { awp: .30, reflexes: .12, aim: .10, positioning: .15, gamesense: .10, consistency: .08, clutch: .08, composure: .07 },
    Entry:   { aim: .18, reflexes: .16, entry: .18, spray: .10, hs: .10, teamwork: .08, gamesense: .08, composure: .07, consistency: .05 },
    Rifler:  { aim: .22, spray: .14, hs: .14, reflexes: .12, positioning: .10, gamesense: .10, consistency: .10, clutch: .08 },
    Lurker:  { positioning: .18, gamesense: .18, clutch: .14, aim: .16, spray: .08, hs: .08, consistency: .10, composure: .08 },
    Suporte: { utility: .22, teamwork: .20, gamesense: .14, aim: .12, spray: .08, positioning: .10, consistency: .07, composure: .07 }
  };
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

  function genAttrs(level, role, igl, seedKey, overrides = {}) {
    const r = rngFrom(hashStr(seedKey));
    const off = ROLE_OFFSETS[role] || {};
    const a = {};
    for (const k of ATTR_KEYS) a[k] = Math.round(clamp(level + (off[k] || 0) + (r() * 8 - 4), 20, 99));
    a.aggression = Math.round(clamp(55 + (off.aggression || 0) * 1.6 + (r() * 16 - 8), 15, 99));
    a.leadership = Math.round(clamp(igl ? level + 10 + r() * 6 : level - 28 + r() * 10, 15, 99));
    if (igl) { a.gamesense = Math.min(99, a.gamesense + 4); a.utility = Math.min(99, a.utility + 3); }
    for (const [k, v] of Object.entries(overrides)) a[k] = clamp(Math.round(v), 0, 99);
    return a;
  }
  const OVR_W = {}; for (const r in OVR_WEIGHTS) OVR_W[r] = Object.entries(OVR_WEIGHTS[r]);
  function ovr(p) {
    const w = OVR_W[p.role] || OVR_W.Rifler, at = p.attrs;
    let s = 0, t = 0;
    for (let i = 0; i < w.length; i++) { const v = w[i][1]; s += at[w[i][0]] * v; t += v; }
    let o = s / t;
    if (p.igl) o = o * 0.75 + (p.attrs.leadership * 0.6 + p.attrs.gamesense * 0.4) * 0.25;
    return Math.round(o);
  }
  function teamOvr(team, players) {
    const ps = team.players.map(id => players[id]).filter(Boolean);
    if (!ps.length) return 0;
    const avg = ps.reduce((s, p) => s + ovr(p), 0) / ps.length;
    const lead = Math.max(...ps.filter(p => p.igl).map(p => p.attrs.leadership), 0);
    return Math.round(avg + (lead ? (lead - 75) / 10 : -2));
  }

  // ---------- Equipamento (preços do CS2) ----------
  const W = {
    ak47:   { name: "AK-47", cost: 2700, side: "T", pow: 0.0, reward: 300, cls: "rifle" },
    m4a4:   { name: "M4A4", cost: 3100, side: "CT", pow: -0.42, reward: 300, cls: "rifle" },
    m4a1s:  { name: "M4A1-S", cost: 2900, side: "CT", pow: -0.52, reward: 300, cls: "rifle" },
    awp:    { name: "AWP", cost: 4750, pow: 1.3, reward: 100, cls: "awp" },
    galil:  { name: "Galil AR", cost: 1800, side: "T", pow: -2.08, reward: 300, cls: "rifle" },
    famas:  { name: "FAMAS", cost: 1950, side: "CT", pow: -2.08, reward: 300, cls: "rifle" },
    ssg08:  { name: "SSG 08", cost: 1700, pow: -2.6, reward: 300, cls: "awp" },
    mac10:  { name: "MAC-10", cost: 1050, side: "T", pow: -4.16, reward: 600, cls: "smg" },
    mp9:    { name: "MP9", cost: 1250, side: "CT", pow: -4.16, reward: 600, cls: "smg" },
    deagle: { name: "Desert Eagle", cost: 700, pow: -5.46, reward: 300, cls: "pistol" },
    tec9:   { name: "Tec-9", cost: 500, side: "T", pow: -6.76, reward: 300, cls: "pistol" },
    five7:  { name: "Five-SeveN", cost: 500, side: "CT", pow: -6.76, reward: 300, cls: "pistol" },
    p250:   { name: "P250", cost: 300, pow: -7.54, reward: 300, cls: "pistol" },
    glock:  { name: "Glock-18", cost: 0, side: "T", pow: -8.84, reward: 300, cls: "pistol" },
    usp:    { name: "USP-S", cost: 0, side: "CT", pow: -8.58, reward: 300, cls: "pistol" }
  };
  const NADE_COST = { smoke: 300, flash: 200, molly: { T: 400, CT: 500 }, he: 300 };
  const NADE_ORDER = ["smoke", "flash", "molly", "flash", "he"];
  const nadeCost = (n, side) => n === "molly" ? NADE_COST.molly[side] : NADE_COST[n];
  const REWARD = { elim: 3250, bomb: 3500, defuse: 3500, time: 3250 };
  const BUY_LABEL = { pistol: "Pistola", eco: "Eco", force: "Força", half: "Meia", full: "Completa", ot: "Completa" };

  const defaultRules = { half: 12, otHalf: 3, startMoney: 800, otMoney: 12500, maxMoney: 16000, timeouts: 4 };
  const RULESETS = { MR12: defaultRules, MR15: { half: 15, otHalf: 3, startMoney: 800, otMoney: 10000, maxMoney: 16000, timeouts: 4 } };

  // ---------- Estatísticas ----------
  const STAT_KEYS = ["k", "d", "a", "fa", "hs", "dmg", "rp", "kast", "fk", "fd", "mk2", "mk3", "mk4", "mk5", "cw", "ca", "awpk", "plants", "defuses", "trades", "rw"];
  const blankStats = () => { const o = {}; for (let i = 0; i < STAT_KEYS.length; i++) o[STAT_KEYS[i]] = 0; return o; };
  function addStats(t, s) { for (const k of STAT_KEYS) t[k] += s[k] || 0; return t; }
  function derive(s) {
    const rp = Math.max(1, s.rp);
    const kpr = s.k / rp, dpr = s.d / rp, apr = s.a / rp, adr = s.dmg / rp, kast = 100 * s.kast / rp;
    const impact = 2.13 * kpr + 0.42 * apr - 0.41;
    const rating = 0.0073 * kast + 0.3591 * kpr - 0.5329 * dpr + 0.2372 * impact + 0.0032 * adr + 0.1587;
    return { kpr, dpr, apr, adr, kast, impact, rating: s.rp ? rating : 0, hsp: s.k ? 100 * s.hs / s.k : 0, diff: s.k - s.d, fkdiff: s.fk - s.fd, multi: s.mk2 + s.mk3 + s.mk4 + s.mk5 };
  }

  // ---------- Contexto de equipe ----------
  function teamTactics(ps) {
    const igls = ps.filter(p => p.igl);
    const lead = igls.length ? Math.max(...igls.map(p => p.attrs.leadership)) : Math.max(...ps.map(p => p.attrs.leadership)) - 12;
    const tw = ps.reduce((s, p) => s + p.attrs.teamwork, 0) / ps.length;
    const awpers = ps.filter(p => p.role === "AWPer").length;
    const roleFit = (awpers === 1 ? 0.6 : awpers === 0 ? -0.8 : -0.6) + (igls.length === 1 ? 0.4 : igls.length === 0 ? -1 : -0.6);
    return (lead - 72) / 12 + (tw - 72) / 20 + roleFit * 0.7;
  }

  function makeRuntime(team, players, mapId, rng) {
    const ps = team.players.map(id => players[id]);
    const rt = {
      id: team.id, name: team.name, tag: team.tag, color: team.color,
      mapRating: (team.maps && team.maps[mapId]) || 75,
      tactics: 0, mom: 0, form: 0, lossCount: 1, timeouts: 0, side: "CT",
      players: ps.map(p => ({
        id: p.id, nick: p.nick, role: p.role, igl: p.igl, a: p.attrs,
        fsd: (1 + (99 - p.attrs.consistency) / 25) * (p.trait === "instavel" ? 1.5 : 1), trait: p.trait || "",
        form: 0,
        m4: hashStr(p.id) % 2 ? "m4a1s" : "m4a4",
        money: 800, gear: null, alive: true, hp: 100,
        st: { CT: blankStats(), T: blankStats() }
      }))
    };
    for (const p of rt.players) p.form = rng.normal() * p.fsd;
    rt.form = rng.normal() * TUNE.teamForm;
    rt.avgBase = ps.reduce((x, p) => { const a = p.attrs; return x + 0.32 * a.aim + 0.2 * a.reflexes + 0.16 * a.spray + 0.14 * a.hs + 0.18 * a.positioning; }, 0) / ps.length;
    rt.tactics = teamTactics(ps.map(p => ({ igl: p.igl, attrs: p.attrs, role: p.role })));
    return rt;
  }
  const emptyGear = side => ({ primary: null, pistol: side === "T" ? "glock" : "usp", armor: 0, helmet: false, kit: false, nades: [] });
  function gearValue(g) {
    if (!g) return 0;
    let v = (g.primary ? W[g.primary].cost : 0) + W[g.pistol].cost + (g.armor ? (g.helmet ? 1000 : 650) : 0) + (g.kit ? 400 : 0);
    for (const n of g.nades) v += n === "molly" ? 450 : NADE_COST[n];
    return v;
  }

  // ---------- Economia: decisão de compra ----------
  function fullCost(p, side, kept) {
    let c = 0;
    if (!kept.primary || W[kept.primary].cls === "smg" || kept.primary === "ssg08") c += p.role === "AWPer" ? W.awp.cost : (side === "T" ? W.ak47.cost : W[p.m4].cost);
    if (!kept.helmet) c += kept.armor ? 350 : 1000;
    c += 300;
    return c;
  }
  function decideBuy(t, opp, ctx, rng) {
    if (ctx.pistol) return "pistol";
    const need = t.players.map(p => fullCost(p, t.side, p.gear || emptyGear(t.side)));
    const total = t.players.reduce((s, p) => s + p.money, 0);
    const needSum = need.reduce((s, x) => s + x, 0);
    const canSelf = t.players.filter((p, i) => p.money >= need[i]).length;
    if (total >= needSum && canSelf >= 2) return "full";
    const nextBonus = 1400 + 500 * Math.min(t.lossCount, 4);
    const nextOk = t.players.every((p, i) => p.money + nextBonus >= need[i] * 0.9);
    const critical = ctx.oppNearWin || ctx.selfNearWin || ctx.lastOfHalf;
    if (critical && total >= 7000) return canSelf >= 3 ? "half" : "force";
    if (ctx.wonLast && total >= 9000) return canSelf >= 3 ? "half" : "force";
    if (canSelf >= 3 && !nextOk) return "half";
    if (nextOk) return rng() < 0.18 && total >= 9000 ? "force" : "eco";
    return total >= 10000 ? "force" : "eco";
  }
  function buyPlayer(p, side, type, rng) {
    const g = p.gear ? { ...p.gear, nades: [] } : emptyGear(side);
    const spend = c => { if (p.money >= c) { p.money -= c; return true; } return false; };
    const rifle = side === "T" ? "ak47" : p.m4;
    if (type === "pistol") {
      const roll = rng();
      if (roll < 0.55) { if (spend(650)) g.armor = 100; }
      else if (roll < 0.8) { if (spend(W.p250.cost)) g.pistol = "p250"; }
      else if (side === "CT" && spend(400)) g.kit = true;
      while (g.nades.length < 2 && p.money >= 200) { const n = g.nades.length ? "flash" : "smoke"; if (!spend(nadeCost(n, side))) break; g.nades.push(n); }
      return g;
    }
    if (type === "eco") {
      if (p.money >= 2600 && rng() < 0.35 && spend(W.p250.cost)) g.pistol = "p250";
      if (p.money >= 2400 && spend(200)) g.nades.push("flash");
      return g;
    }
    const keepPrimary = g.primary && (W[g.primary].cls === "rifle" || W[g.primary].cls === "awp") && g.primary !== "ssg08";
    if (!keepPrimary) {
      const armorRes = type === "force" ? 650 : 1000;
      if (p.role === "AWPer" && type !== "force" && p.money >= W.awp.cost + armorRes) { spend(W.awp.cost); g.primary = "awp"; }
      else if (p.money >= W[rifle].cost + armorRes) { spend(W[rifle].cost); g.primary = rifle; }
      else if (type !== "half" || p.money < 2500) {
        const cheap = side === "T" ? "galil" : "famas", smg = side === "T" ? "mac10" : "mp9";
        if (p.role === "AWPer" && p.money >= W.ssg08.cost + 650 && rng() < 0.5) { spend(W.ssg08.cost); g.primary = "ssg08"; }
        else if (p.money >= W[cheap].cost + 650) { spend(W[cheap].cost); g.primary = cheap; }
        else if (p.money >= W[smg].cost + 650) { spend(W[smg].cost); g.primary = smg; }
        else if (p.money >= 700 + 650) { spend(700); g.pistol = "deagle"; }
        else if (p.money >= 500) { spend(500); g.pistol = side === "T" ? "tec9" : "five7"; }
      }
    }
    if (!g.helmet && p.money >= (g.armor ? 350 : 1000)) { spend(g.armor ? 350 : 1000); g.armor = 100; g.helmet = true; }
    else if (!g.armor && p.money >= 650) { spend(650); g.armor = 100; }
    for (const n of NADE_ORDER) { if (g.nades.length >= 4) break; if (p.money >= nadeCost(n, side) + (side === "CT" && !g.kit ? 400 : 0) * (type === "full" ? 1 : 0)) { spend(nadeCost(n, side)); g.nades.push(n); } }
    if (side === "CT" && !g.kit && p.money >= 400 && (type === "full" || rng() < 0.5)) { spend(400); g.kit = true; }
    return g;
  }
  function teamBuy(t, type, rng) {
    if (type === "full" || type === "half" || type === "ot") {
      // Drops: o mais rico compra o fuzil de quem não consegue.
      const need = t.players.map(p => fullCost(p, t.side, p.gear || emptyGear(t.side)));
      t.players.forEach((p, i) => {
        if (p.money >= need[i]) return;
        const kept = p.gear || emptyGear(t.side);
        if (kept.primary && W[kept.primary].cls !== "smg") return;
        const rifle = t.side === "T" ? "ak47" : p.m4;
        const donor = t.players.filter((q, j) => j !== i && q.money - need[j] >= W[rifle].cost).sort((x, y) => y.money - x.money)[0];
        if (donor) { donor.money -= W[rifle].cost; p.gear = { ...kept, primary: rifle }; p.dropped = true; }
      });
    }
    t.players.forEach(p => { p.gear = buyPlayer(p, t.side, type === "ot" ? "full" : type, rng); p.alive = true; p.hp = 100; });
    return t.players.reduce((s, p) => s + gearValue(p.gear), 0);
  }

  // ---------- Duelo ----------
  const TUNE = { skill: 0.08, ind: 0.35, temp: 13, teamForm: 1.0, roundForm: 3.5, ctx: 0.35, util: 0.4, tactics: 0.3, map: 0.04, numbers: 0.9, formRho: 0.9 };
  function utilScore(t) { let s = 0; const ps = t.players; for (let i = 0; i < ps.length; i++) { const p = ps[i]; if (p.alive) s = s + p.gear.nades.length * p.a.utility / 99; } return s; }
  function aliveCount(t) { let n = 0; const ps = t.players; for (let i = 0; i < ps.length; i++) if (ps[i].alive) n++; return n; }
  function strength(p, t, o, ctx, oppWeapon) {
    const a = p.a, w = W[p.gear.primary || p.gear.pistol];
    const sniper = w.cls === "awp";
    let s = sniper ? 0.46 * a.awp + 0.2 * a.reflexes + 0.14 * a.aim + 0.2 * a.positioning
                   : 0.32 * a.aim + 0.2 * a.reflexes + 0.16 * a.spray + 0.14 * a.hs + 0.18 * a.positioning;
    if (sniper && p.gear.primary === "awp" && a.awp < 70) s -= (70 - a.awp) / 4;
    s = 80 + (t.avgBase - 80) * TUNE.skill + (s - t.avgBase) * TUNE.ind;
    s += (a.gamesense - 70) * 0.05 * TUNE.ctx + p.form + w.pow;
    if (!p.gear.armor) s -= oppWeapon.cls === "pistol" ? 1.6 : 2.4;
    else if (!p.gear.helmet && oppWeapon.cls !== "awp") s -= 1;
    s -= (100 - p.hp) / 9;
    const aliveMe = aliveCount(t), aliveOp = aliveCount(o);
    s += (aliveMe - aliveOp) * TUNE.numbers;
    if (aliveMe === 1 && aliveOp >= 1) s += ((a.clutch - 70) / 6 + (a.composure - 70) / 10) * TUNE.ctx * (p.trait === "decisivo" ? 1.5 : 1);
    if (ctx.opening && t.side === "T") s += (a.entry - 70) / 10 * TUNE.ctx;
    if (t.side === "CT" && !ctx.planted) s += 3 + ctx.map.ctEdge;
    if (t.side === "T" && ctx.planted) s += 1.0;
    s += t.tactics * TUNE.tactics + t.form + (t.extra || 0) + (t.rform || 0) + t.mom * 0.1 + (t.mapRating - 75) * TUNE.map;
    s += (utilScore(t) - utilScore(o)) * 0.22 * TUNE.util;
    return s;
  }
  function pickFighter(t, ctx, rng) {
    const alive = t.players.filter(p => p.alive);
    const w = alive.map(p => {
      let x = 1 + p.a.aggression / 180;
      if (ctx.opening) {
        if (t.side === "T" && p.role === "Entry") x += 1.6;
        if (t.side === "T" && p.role === "Lurker") x *= 0.5;
        if (t.side === "CT" && p.role === "AWPer") x += 1.0;
        if (p.role === "Suporte") x *= 0.75;
      } else if (t.side === "T" && p.role === "Lurker") x *= 1.2;
      return x;
    });
    return rng.pick(alive, w);
  }

  // ---------- Rodada ----------
  function playRound(A, B, ctx, rng) {
    const T = A.side === "T" ? A : B, CT = A.side === "CT" ? A : B;
    const ev = [];
    const roundK = new Map(), dmgBy = new Map(), deaths = new Map(), hadKA = new Set();
    let time = 115, planted = false, bomb = 40, plantedBy = null, firstKill = true;
    let lastKill = null, clutch = { T: null, CT: null }, saved = { T: false, CT: false }; const saveChecked = new Set();
    const aliveOf = t => t.players.filter(p => p.alive);
    const teamOf = p => (A.players.includes(p) ? A : B);
    const markClutch = () => {
      for (let i = 0; i < 2; i++) {
        const t = i ? CT : T;
        if (clutch[t.side] || aliveCount(t) !== 1) continue;
        const op = aliveCount(i ? T : CT);
        if (op >= 1) clutch[t.side] = { p: t.players.find(x => x.alive), vs: op };
      }
    };
    const kill = (killer, victim, kt, vt, trade) => {
      const w = W[killer.gear.primary || killer.gear.pistol];
      const hsBase = w.cls === "awp" ? 0.08 : w.cls === "pistol" ? 0.5 : 0.22;
      const hs = rng() < hsBase + killer.a.hs * (w.cls === "awp" ? 0.1 : 0.32) / 99;
      const dealt = victim.hp;
      victim.hp = 0; victim.alive = false;
      const ks = killer.st[kt.side], vs = victim.st[vt.side];
      ks.k++; ks.dmg += dealt; if (hs) ks.hs++; if (w.cls === "awp") ks.awpk++;
      vs.d++;
      killer.money += w.reward;
      roundK.set(killer, (roundK.get(killer) || 0) + 1);
      hadKA.add(killer);
      if (firstKill) { ks.fk++; vs.fd++; firstKill = false; }
      // Assistência: outro inimigo que causou 41+ de dano à vítima nesta rodada.
      const byMap = dmgBy.get(victim) || new Map();
      let assister = null, flash = false;
      for (const [q, d] of byMap) if (q !== killer && d >= 41) assister = q;
      if (!assister && rng() < 0.07 + killer.a.teamwork / 2000) {
        const mates = kt.players.filter(q => q !== killer && q.alive && q.gear.nades.includes("flash"));
        if (mates.length) { assister = rng.pick(mates); flash = true; }
      }
      if (assister) { assister.st[kt.side].a++; if (flash) assister.st[kt.side].fa++; hadKA.add(assister); }
      deaths.set(victim, { t: 115 - time + (planted ? 40 - bomb : 0), killer });
      // Troca: se a vítima matou alguém nos últimos 5 s, aquele aliado foi "trocado".
      const now = deaths.get(victim).t;
      for (const [dead, info] of deaths) if (info.killer === victim && now - info.t <= 5) { info.traded = true; }
      if (trade) ks.trades++;
      if (!ctx.lite) ev.push({ type: "kill", killer: killer.id, kn: killer.nick, victim: victim.id, vn: victim.nick, w: w.name, hs, ks: kt.side, assist: assister ? assister.nick : null, flash, t: Math.round(planted ? bomb : time), planted });
      lastKill = { killer, kt, vt, at: now };
      markClutch();
    };
    const duel = (trade) => {
      let x, y, xt, yt;
      if (trade && lastKill && lastKill.killer.alive && aliveOf(lastKill.vt).length) {
        x = lastKill.killer; xt = lastKill.kt; yt = lastKill.vt; y = pickFighter(yt, ctx, rng);
      } else {
        const pc = { opening: firstKill };
        x = pickFighter(T, pc, rng); xt = T;
        y = pickFighter(CT, pc, rng); yt = CT;
      }
      const wx = W[x.gear.primary || x.gear.pistol], wy = W[y.gear.primary || y.gear.pistol];
      const c = { ...ctx, planted, opening: firstKill };
      let sx = strength(x, xt, yt, c, wy), sy = strength(y, yt, xt, c, wx);
      if (trade) sy += 2 + (y.a.teamwork - 70) / 10 * TUNE.ctx;
      const px = 1 / (1 + Math.exp(-(sx - sy) / TUNE.temp));
      const [win, lose, wt, lt] = rng() < px ? [x, y, xt, yt] : [y, x, yt, xt];
      // O vencedor pode levar dano antes de matar.
      if (rng() < 0.5) {
        const d = Math.min(win.hp - 1, rng.int(8, 85));
        if (d > 0) { win.hp -= d; lose.st[lt.side].dmg += d; const m = dmgBy.get(win) || new Map(); m.set(lose, (m.get(lose) || 0) + d); dmgBy.set(win, m); }
      }
      kill(win, lose, wt, lt, trade && win !== lastKill?.killer);
    };
    const chip = () => {
      // Dano de granadas e trocas de tiro sem morte.
      for (const [t, o] of [[T, CT], [CT, T]]) for (const p of aliveOf(t)) {
        if (!p.gear.nades.length || rng() > 0.45) continue;
        const v = rng.pick(aliveOf(o)); if (!v) continue;
        const d = Math.min(v.hp - 1, rng.int(5, 30) * (p.a.utility / 85));
        if (d > 0) { v.hp -= Math.round(d); p.st[t.side].dmg += Math.round(d); const m = dmgBy.get(v) || new Map(); m.set(p, (m.get(p) || 0) + Math.round(d)); dmgBy.set(v, m); }
      }
    };

    // Primeiro contato
    time -= rng.int(14, 42);
    if (rng() < 0.55) chip();
    let result = null;
    let trade = false;
    for (let guard = 0; guard < 40 && !result; guard++) {
      const tA = aliveCount(T), cA = aliveCount(CT);
      if (!tA) { if (!planted) result = { winSide: "CT", reason: "elim" }; break; }
      if (!cA) { result = { winSide: "T", reason: "elim" }; break; }
      if (!planted && time <= 0) { result = { winSide: "CT", reason: "time" }; break; }
      if (planted && bomb <= 0) { result = { winSide: "T", reason: "bomb" }; break; }
      // Saves
      for (let si = 0; si < 2; si++) {
        const t = si ? CT : T, o = si ? T : CT;
        const me = aliveCount(t), op = aliveCount(o);
        const key = t.side + me + "v" + op + planted;
        if (saved[t.side] || me > 2 || op < me + 2 || saveChecked.has(key)) continue;
        saveChecked.add(key);
        let pSave = 0.08 + (t === CT && planted && bomb < 18 ? 0.3 : 0) - (t === T && planted ? 1 : 0);
        if (rng() < pSave) {
          saved[t.side] = true;
          ev.push({ type: "save", side: t.side, n: me, team: t.name });
          result = t === T ? { winSide: "CT", reason: "time", saved: "T" } : { winSide: "T", reason: "bomb", saved: "CT", implicitPlant: !planted };
        }
        if (result) break;
      }
      if (result) break;
      // Plant
      if (!planted && !firstKill) {
        const diff = tA - cA;
        let pp = diff > 0 ? 0.32 : diff === 0 ? 0.18 : 0.08;
        if (time < 40) pp += 0.25;
        if (time > 8 && rng() < pp) {
          const planter = rng.pick(aliveOf(T));
          planted = true; plantedBy = planter; planter.st.T.plants++; planter.money += 300;
          time -= 4; bomb = 40;
          ev.push({ type: "plant", p: planter.nick, site: rng() < 0.5 ? "A" : "B", t: Math.round(time) });
          if (rng() < 0.5) chip();
          continue;
        }
      }
      trade = !!(lastKill && lastKill.killer.alive && rng() < 0.3 + (aliveOf(lastKill.vt)[0]?.a.teamwork || 60) / 400);
      duel(trade);
      const dt = trade ? rng.int(1, 4) : planted ? rng.int(2, 7) : rng.int(3, 13);
      if (planted) bomb -= dt; else time -= dt;
    }
    if (planted && !result) {
      // Todos os TR mortos com a bomba plantada: tentativa de desarme.
      const cts = aliveOf(CT);
      const kit = cts.some(p => p.gear.kit);
      const need = (kit ? 5 : 10) + rng.int(1, 4);
      if (bomb >= need) {
        const def = cts.find(p => p.gear.kit) || cts[0];
        def.st.CT.defuses++; def.money += 300;
        ev.push({ type: "defuse", p: def.nick, kit });
        result = { winSide: "CT", reason: "defuse" };
      } else { ev.push({ type: "explode" }); result = { winSide: "T", reason: "bomb" }; }
    }
    if (!result) result = { winSide: "CT", reason: "time" };
    if (result.reason === "bomb" && result.saved === "CT") { planted = true; ev.push({ type: "explode" }); }
    if (planted && result.reason === "bomb" && !ev.some(e => e.type === "explode")) ev.push({ type: "explode" });

    const winT = result.winSide === "T" ? T : CT, loseT = winT === T ? CT : T;
    // KAST, multi-kills, clutches
    const aces = [];
    for (const t of [T, CT]) for (const p of t.players) {
      const s = p.st[t.side]; s.rp++;
      const info = deaths.get(p);
      if (hadKA.has(p) || p.alive || (info && info.traded)) s.kast++;
      const k = roundK.get(p) || 0; if (k >= 2) s["mk" + Math.min(k, 5)]++;
      if (k >= 5) aces.push(p.id);
      if (t === winT) s.rw++;
    }
    for (const side of ["T", "CT"]) {
      const c = clutch[side]; if (!c) continue;
      c.p.st[side].ca++;
      if (winT.side === side) { c.p.st[side].cw++; ev.push({ type: "clutch", p: c.p.nick, vs: c.vs }); }
    }
    let mvp = null, best = -1;
    const defuser = ev.find(e => e.type === "defuse");
    for (const p of winT.players) { const v = (roundK.get(p) || 0) * 10 + (p === plantedBy ? 4 : 0) + (defuser && defuser.p === p.nick ? 6 : 0) + p.hp / 100; if (v > best) { best = v; mvp = p; } }
    return { ...result, planted, events: ev, winTeam: winT, loseTeam: loseT, mvp: mvp && mvp.nick, aces, clutch: clutch[winT.side] ? { p: clutch[winT.side].p.nick, id: clutch[winT.side].p.id, vs: clutch[winT.side].vs } : null };
  }

  // ---------- Mapa ----------
  function simulateMap(teamA, teamB, players, mapId, opts = {}) {
    const rules = { ...defaultRules, ...(opts.rules || {}) };
    const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
    const rng = rngFrom(seed);
    const map = CS_MAPS.find(m => m.id === mapId);
    const A = makeRuntime(teamA, players, mapId, rng), B = makeRuntime(teamB, players, mapId, rng);
    A.side = opts.startSideA || "CT"; B.side = A.side === "CT" ? "T" : "CT";
    A.extra = (opts.mods && opts.mods[0]) || 0; B.extra = (opts.mods && opts.mods[1]) || 0;
    const score = [0, 0], rounds = [], halves = [], hl = [], low = [0, 0];
    let halfScore = [0, 0], prevWinner = null;
    const H = rules.half, regTotal = 2 * H;
    const resetMoney = amount => { for (const t of [A, B]) { t.lossCount = 1; t.players.forEach(p => { p.money = amount; p.gear = null; }); } };
    resetMoney(rules.startMoney);
    A.timeouts = B.timeouts = rules.timeouts;
    let r = 0, maxOT = 0;
    while (true) {
      r++;
      const inOT = r > regTotal;
      const otIdx = inOT ? Math.floor((r - regTotal - 1) / (2 * rules.otHalf)) : -1;
      const posInOT = inOT ? (r - regTotal - 1) % (2 * rules.otHalf) : -1;
      // Troca de lado e reset de dinheiro
      if (r === H + 1 || (inOT && posInOT === rules.otHalf)) {
        for (const t of [A, B]) t.side = t.side === "CT" ? "T" : "CT";
        halves.push(halfScore); halfScore = [0, 0];
        resetMoney(inOT ? rules.otMoney : rules.startMoney);
      } else if (inOT && posInOT === 0) {
        halves.push(halfScore); halfScore = [0, 0];
        resetMoney(rules.otMoney);
        if (otIdx === 0) { A.timeouts += 1; B.timeouts += 1; }
      }
      const pistol = r === 1 || r === H + 1;
      const target = inOT ? H + rules.otHalf * (otIdx + 1) + 1 : H + 1;
      const notes = [];
      // Pausa tática após sequência de derrotas
      for (const t of [A, B]) if (t.mom <= -3 && t.timeouts > 0 && rng() < 0.7) {
        t.timeouts--; t.mom = 0; (t === A ? B : A).mom = Math.min(1, (t === A ? B : A).mom);
        notes.push({ type: "timeout", team: t.name });
      }
      const buys = [], equip = [], moneyStart = [];
      for (const [i, t] of [[0, A], [1, B]]) {
        const o = i ? A : B;
        moneyStart.push(t.players.reduce((s, p) => s + p.money, 0));
        const myS = score[i], opS = score[1 - i];
        const lastOfHalf = (!inOT && (r === H || r === regTotal)) || (inOT && (posInOT === rules.otHalf - 1 || posInOT === 2 * rules.otHalf - 1));
        const type = inOT && (posInOT === 0 || posInOT === rules.otHalf) ? "ot" :
          decideBuy(t, o, { pistol, oppNearWin: opS === target - 1, selfNearWin: myS === target - 1, lastOfHalf, wonLast: prevWinner === i }, rng);
        buys.push(type);
        equip.push(teamBuy(t, type, rng));
      }
      const loadout = opts.lite ? null : [A, B].map(t => t.players.map(p => ({ id: p.id, w: W[p.gear.primary || p.gear.pistol].name, m: p.money, eq: gearValue(p.gear), kit: p.gear.kit, ar: p.gear.helmet ? 2 : p.gear.armor ? 1 : 0 })));
      // Forma oscila ao longo do mapa (mesma dispersão média): quem começa voando pode esfriar, e vice-versa.
      if (TUNE.formRho < 1) {
        const rho = TUNE.formRho, k = Math.sqrt(1 - rho * rho);
        for (const t of [A, B]) { t.form = rho * t.form + k * TUNE.teamForm * rng.normal(); for (const p of t.players) p.form = rho * p.form + k * p.fsd * rng.normal(); }
      }
      A.rform = rng.normal() * TUNE.roundForm; B.rform = rng.normal() * TUNE.roundForm;
      const res = playRound(A, B, { map, lite: !!opts.lite }, rng);
      const wi = res.winTeam === A ? 0 : 1;
      score[wi]++; halfScore[wi]++;
      // Lances da partida (guardados mesmo no modo rápido): aces, clutches contra 3 ou mais e o maior buraco de cada lado.
      for (const id of res.aces || []) hl.push({ k: "ace", id, r, sc: [...score] });
      if (res.clutch && res.clutch.vs >= 3) hl.push({ k: "clutch", id: res.clutch.id, vs: res.clutch.vs, r, sc: [...score] });
      low[0] = Math.min(low[0], score[0] - score[1]); low[1] = Math.min(low[1], score[1] - score[0]);
      // Dinheiro de fim de rodada
      const winT = res.winTeam, loseT = res.loseTeam;
      winT.players.forEach(p => { p.money += REWARD[res.reason]; });
      const bonus = 1400 + 500 * Math.min(loseT.lossCount, 4);
      loseT.players.forEach(p => {
        if (loseT.side === "T" && res.reason === "time" && p.alive) return; // TR vivos no fim do tempo não recebem
        p.money += bonus + (loseT.side === "T" && res.planted ? 800 : 0);
      });
      loseT.lossCount = Math.min(loseT.lossCount + 1, 5);
      winT.lossCount = Math.max(winT.lossCount - 1, 0);
      for (const t of [A, B]) t.players.forEach(p => {
        p.money = Math.min(p.money, rules.maxMoney);
        if (!p.alive) p.gear = null; else p.gear = { ...p.gear, nades: [] };
        p.dropped = false;
      });
      winT.mom = Math.min(3, Math.max(0, winT.mom) + 1);
      loseT.mom = Math.max(-3, Math.min(0, loseT.mom) - 1);
      prevWinner = wi;
      if (inOT && otIdx + 1 > maxOT) maxOT = otIdx + 1;
      if (!opts.lite) rounds.push({
        n: r, winner: wi, winSide: res.winSide, reason: res.reason, sides: [A.side, B.side],
        buys, equip, moneyStart, loadout, score: [...score], events: [...notes, ...res.events], mvp: res.mvp, clutch: res.clutch, ot: inOT ? otIdx + 1 : 0,
        alive: [A.players.filter(p => p.alive).length, B.players.filter(p => p.alive).length]
      });
      if (opts.onRound && !opts.lite) opts.onRound(rounds[rounds.length - 1]);
      // Fim de jogo
      if (score[wi] === target) break;
      if (r > 300) break;
    }
    halves.push(halfScore);
    const stats = {};
    for (const t of [A, B]) for (const p of t.players) stats[p.id] = { team: t.id, nick: p.nick, role: p.role, CT: p.st.CT, T: p.st.T };
    return {
      map: mapId, mapName: map.name, seed, teams: [teamA.id, teamB.id], teamNames: [teamA.name, teamB.name], startSides: [opts.startSideA || "CT", (opts.startSideA || "CT") === "CT" ? "T" : "CT"],
      score, halves, rounds, stats, winner: score[0] > score[1] ? 0 : 1, ot: maxOT, hl, low
    };
  }

  // ---------- Veto ----------
  const VETO_FORMATS = {
    1: ["ban", "ban", "ban", "ban", "ban", "ban"],
    2: ["ban", "ban", "pick", "pick"],
    3: ["ban", "ban", "pick", "pick", "ban", "ban"],
    5: ["ban", "ban", "pick", "pick", "pick", "pick"]
  };
  function vetoSteps(bo) { return VETO_FORMATS[bo].map((action, i) => ({ action, team: i % 2 })); }
  function aiVetoChoice(action, me, opp, remaining, rng) {
    // me.focus: mapa em que a equipe está investindo no treino (puxa o pick e evita o ban).
    // me.worn: mapa que a equipe jogou demais nas últimas semanas; os rivais já estudaram, então ela foge dele.
    const val = m => (me.maps[m] || 75) - 0.6 * (opp.maps[m] || 75) + rng() * 6 - 3 + (m === me.focus ? 4 : 0) - (m === me.worn ? 4 : 0);
    // O sorteio é feito uma vez por mapa, antes de ordenar: com o sorteio dentro da comparação, o resultado dependia de
    // quantas vezes e em que ordem o navegador chamava a comparação, que muda conforme o motor de JavaScript otimiza o
    // código. A mesma série podia sair diferente na tela, no worker e ao recarregar a página.
    const v = {}; for (const m of remaining) v[m] = val(m);
    const sorted = [...remaining].sort((x, y) => v[x] - v[y]);
    return action === "ban" ? sorted[0] : sorted[sorted.length - 1];
  }
  function aiSideChoice(team, mapId, rng) {
    const m = CS_MAPS.find(x => x.id === mapId);
    const pCT = clamp(0.5 + m.ctEdge * 0.2, 0.15, 0.9);
    return rng() < pCT ? "CT" : "T";
  }
  const defaultPool = () => CS_MAPS.filter(m => m.pool !== false).map(m => m.id);
  function autoVeto(teams, bo, rng, pool) {
    const remaining = (pool && pool.length ? pool : defaultPool()).slice();
    const log = [];
    for (const s of vetoSteps(bo)) {
      const map = aiVetoChoice(s.action, teams[s.team], teams[1 - s.team], remaining, rng);
      remaining.splice(remaining.indexOf(map), 1);
      log.push({ ...s, map });
    }
    if (bo !== 2) log.push({ action: "decider", team: -1, map: remaining[0] });
    return log;
  }
  function seriesMaps(log, teams, rng, sideChoices = {}) {
    const out = [];
    for (const e of log) {
      if (e.action !== "pick" && e.action !== "decider") continue;
      let chooser, side;
      if (e.action === "pick") chooser = 1 - e.team;
      else chooser = rng() < 0.5 ? 0 : 1; // faca
      side = sideChoices[e.map] || aiSideChoice(teams[chooser], e.map, rng);
      const startSideA = chooser === 0 ? side : (side === "CT" ? "T" : "CT");
      out.push({ map: e.map, pickedBy: e.action === "pick" ? e.team : -1, sideChooser: chooser, side, startSideA, knife: e.action === "decider" });
    }
    return out;
  }

  function simulateSeries(teamA, teamB, players, plan, opts = {}) {
    const need = Math.ceil(plan.length / 2 + 0.01);
    const wins = [0, 0], maps = [];
    const baseSeed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
    for (let i = 0; i < plan.length && wins[0] < need && wins[1] < need; i++) {
      const res = simulateMap(teamA, teamB, players, plan[i].map, { ...opts, seed: (baseSeed + i * 7919) >>> 0, startSideA: plan[i].startSideA });
      res.plan = plan[i];
      wins[res.winner]++;
      maps.push(res);
    }
    return { teams: [teamA.id, teamB.id], teamNames: [teamA.name, teamB.name], bo: plan.length, wins, maps, winner: wins[0] === wins[1] ? -1 : wins[0] > wins[1] ? 0 : 1, seed: baseSeed };
  }
  function aggregate(results, side = "both") {
    const agg = {};
    for (const m of results) for (const [id, s] of Object.entries(m.stats)) {
      if (!agg[id]) agg[id] = { team: s.team, nick: s.nick, role: s.role, maps: 0, s: blankStats() };
      agg[id].maps++;
      if (side !== "T") addStats(agg[id].s, s.CT);
      if (side !== "CT") addStats(agg[id].s, s.T);
    }
    for (const v of Object.values(agg)) v.d = derive(v.s);
    return agg;
  }

  let CS_MAPS = [];
  function setMaps(m) { CS_MAPS = m; }

  return { TUNE, rngFrom, hashStr, genAttrs, ovr, teamOvr, ATTR_GROUPS, ATTR_KEYS, ATTR_LABEL, ROLES, BUY_LABEL, RULESETS, W,
    simulateMap, simulateSeries, vetoSteps, aiVetoChoice, aiSideChoice, autoVeto, seriesMaps, aggregate, derive, blankStats, addStats, setMaps, defaultPool, gearValue };
})();
if (typeof module !== "undefined") module.exports = CSEngine;
