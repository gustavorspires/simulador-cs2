// Meta do jogo: o que está forte no momento (lado, armas, funções e estilos) e como isso muda. Ver docs/META.md.
// Puro: funciona no navegador (CSMeta) e no Node (module.exports). Só roda com a regra world.meta ligada.
const CSMeta = (() => {
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const STYLES = ["Agressivo", "Tático", "Duelista", "Paciente", "Defensivo"], ROLES = ["Entry", "Rifler", "Lurker", "Suporte"];
  // Cada eixo vai de -1 a 1 (0 = equilibrado). Os de cima a Valve mexe nas atualizações; funções e estilos mudam pelas equipes.
  const AXES = ["ct", "awp", "smg", "pistol", ...ROLES, ...STYLES];
  const VALVE = ["ct", "awp", "smg", "pistol", "Suporte", "Entry"];
  // Quanto vale 1 ponto de cada eixo na força de um duelo (a mesma escala do poder das armas no motor).
  const K = { ct: 1.2, awp: 2, smg: 2.6, pistol: 2.6, role: 0.7, lev: 0.35, style: 1 };
  // Estilo que responde a cada um quando ele fica comum demais.
  const COUNTER = { "Agressivo": "Paciente", "Paciente": "Tático", "Tático": "Duelista", "Duelista": "Defensivo", "Defensivo": "Agressivo" };
  // Função que sobe junto com o estilo.
  const WITH = { "Agressivo": "Entry", "Tático": "Suporte", "Duelista": "Rifler", "Paciente": "Lurker" };
  // Normal de cada número com o meta neutro, em MR12 e MR15, e a variação que conta como "fora do normal" (tools/meta.js).
  const NORM = { ct: [0.519, 0.512, 0.008], awp: [0.0718, 0.0774, 0.003], smg: [0.0524, 0.0456, 0.0025], pistol: [0.1596, 0.141, 0.003],
    Entry: [0.0083, 0.0085, 0.002], Rifler: [0.015, 0.0144, 0.0012], Lurker: [0.0114, 0.0108, 0.002], Suporte: [0.0044, 0.0044, 0.0015], style: [0, 0, 0.06] };
  const MIN_MAPS = 300;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), r2 = x => Math.round(x * 100) / 100;
  const rngOf = (st, k) => E.rngFrom(E.hashStr(`${st.seedBase}|${st.year}|${st.sem}|${st.week}|meta|${k}`));
  const weekIx = st => (st.year * 2 + st.sem - 1) * 26 + st.week;
  const blank = () => ({ n: 0, cr: 0, rp: 0, w: { awp: 0, rifle: 0, smg: 0, pistol: 0 }, role: Object.fromEntries(ROLES.map(r => [r, [0, 0]])), sty: Object.fromEntries(STYLES.map(s => [s, [0, 0]])) });

  // Versão do jogo em uso e desde quando. No cenário atual é o CS2, lançado em setembro de 2023.
  const NAMES = { cs16: "CS 1.6", css: "CS: Source", csgo: "CS:GO", cs2: "CS2" };
  function gameOf(st) { const V = st.scene && st.scene.valve; return V ? { ver: V.ver, since: V.since ?? st.scene.start } : { ver: "cs2", since: 2023.75 }; }

  function init(st) {
    const r = E.rngFrom(E.hashStr(`${st.seedBase}|meta`)), x = {};
    for (const a of AXES) x[a] = r2((r() - 0.5) * 0.7);
    const g = gameOf(st), w = weekIx(st);
    st.meta = { x, id: 0, log: [{ id: 0, x: { ...x } }], cnt: blank(), hist: [], patch: w - Math.floor(r() * 30), flow: w - Math.floor(r() * 20), ver: g.ver, big: null };
  }
  // O que o motor recebe. Cada série guarda só o número da versão do meta (c.mt), para ser reconstruída igual.
  const forEngine = x => ({ ct: x.ct * K.ct, w: { awp: x.awp * K.awp, smg: x.smg * K.smg, pistol: x.pistol * K.pistol, rifle: 0 },
    add: { AWPer: 0, ...Object.fromEntries(ROLES.map(r => [r, x[r] * K.role])) }, lev: { AWPer: 1 + x.awp * K.lev, ...Object.fromEntries(ROLES.map(r => [r, 1 + x[r] * K.lev])) } });
  const at = (st, id) => { const v = st.meta && st.meta.log.find(l => l.id === id); return v ? forEngine(v.x) : undefined; };

  // Fatia de cada estilo entre os titulares e quanto o meta ajuda a equipe por isso.
  function shares(db, ids) { const o = {}; let n = 0; for (const id of ids.slice(0, 5)) { const p = db.players[id]; if (p && p.style) { o[p.style] = (o[p.style] || 0) + 1; n++; } } for (const k in o) o[k] /= n; return o; }
  const styleMod = (st, db, ids) => { const s = shares(db, ids); let m = 0; for (const k in s) m += s[k] * (st.meta.x[k] || 0); return m * K.style; };

  // Soma uma série: rodadas de CT, kills por classe de arma, Round Swing por função e o quanto cada estilo rendeu acima do
  // esperado pelo ELO (ea = chance da equipe A).
  function count(st, db, A, B, res, ea, tally) {
    const c = st.meta.cnt;
    for (const k in tally) c.w[k] += tally[k];
    for (const m of res.maps) {
      c.n++;
      for (const s of Object.values(m.stats)) { c.cr += s.CT.rw; c.rp += s.CT.rp; const x = c.role[s.role]; if (x) { x[0] += s.CT.sw + s.T.sw; x[1] += s.CT.rp + s.T.rp; } }
    }
    const won = res.wins[0] / Math.max(1, res.wins[0] + res.wins[1]), sa = shares(db, A), sb = shares(db, B);
    for (const k of STYLES) { const d = (sa[k] || 0) - (sb[k] || 0); if (d) { c.sty[k][0] += (won - ea) * d; c.sty[k][1] += d * d; } }
  }
  // Quanto cada eixo está fora do normal nas partidas desde a última mudança (em desvios; positivo = forte demais).
  function numbers(c) {
    const kt = c.w.awp + c.w.rifle + c.w.smg + c.w.pistol || 1, o = { ct: c.cr / (c.rp || 1), awp: c.w.awp / kt, smg: c.w.smg / kt, pistol: c.w.pistol / kt };
    for (const r of ROLES) o[r] = c.role[r][0] / (c.role[r][1] || 1);
    for (const s of STYLES) o[s] = c.sty[s][0] / (c.sty[s][1] + 8);   // + 8: com poucos jogos o número fica perto de zero
    return o;
  }
  function signals(st) {
    const half = (st.rules && st.rules.match && st.rules.match.half) || 12, q = clamp((half - 12) / 3, 0, 1);
    const c = st.meta.cnt; if (c.n < MIN_MAPS) return null;
    const o = numbers(c), out = {};
    for (const a of AXES) { const [m12, m15, sd] = NORM[a] || NORM.style; out[a] = r2(clamp((o[a] - m12 - (m15 - m12) * q) / sd, -3, 3)); }
    return out;
  }

  // Muda o meta: nova versão (as séries seguintes usam essa) e contagem do zero.
  function change(st, nx, rec) {
    const M = st.meta, from = M.x;
    M.x = Object.fromEntries(AXES.map(a => [a, r2(clamp(nx[a], -1, 1))]));
    M.id++; M.log.push({ id: M.id, x: { ...M.x } }); M.log = M.log.slice(-40); M.cnt = blank();
    M.hist.push({ y: st.year, s: st.sem, w: Math.min(st.week, 26), ...rec, d: Object.fromEntries(AXES.filter(a => Math.abs(M.x[a] - from[a]) >= 0.1).map(a => [a, r2(M.x[a] - from[a])])) });
    M.hist = M.hist.slice(-60);
  }
  const WHAT = { ct: ["o lado CT", "o lado TR"], awp: "a AWP", smg: "as submetralhadoras", pistol: "as pistolas", Suporte: "as granadas", Entry: "o avanço de quem entra primeiro" };
  const plural = a => a === "smg" || a === "pistol" || a === "Suporte";
  const listE = l => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l[l.length - 1];
  const said = (a, d) => a === "ct" ? `${d > 0 ? WHAT.ct[0] : WHAT.ct[1]} ganha força` : `${WHAT[a]} ${plural(a) ? (d > 0 ? "ficam mais fortes" : "perdem força") : d > 0 ? "fica mais forte" : "perde força"}`;

  // Atualização menor: mexe em um ou dois eixos. Quase sempre no que está mais fora do normal nas partidas, puxando de volta
  // (e às vezes passando do ponto); uma em cada cinco vezes, em qualquer um.
  function smallPatch(st, sg, r, say) {
    const x = { ...st.meta.x }, d = {}, n = r() < 0.6 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const left = VALVE.filter(a => !(a in d)), free = r() < 0.2;
      const a = r.pick(left, left.map(k => free ? 1 : 0.05 + (sg ? sg[k] ** 2 : x[k] ** 2)));
      const dir = free ? (r() < 0.5 ? -1 : 1) : -Math.sign((sg && sg[a]) || x[a]) || (r() < 0.5 ? -1 : 1);
      d[a] = dir * (0.25 + 0.3 * r());
    }
    for (const a in d) x[a] += d[a];
    change(st, x, { k: "patch" }); st.meta.patch = weekIx(st);
    say(`Atualização do ${NAMES[gameOf(st).ver]}: ${listE(Object.entries(d).map(([a, v]) => said(a, v)))}.`, false);
  }
  // Mudança das próprias equipes: o estilo que mais rende acima do esperado é copiado e fica mais forte; quando já é comum
  // demais, as equipes aprendem a responder, ele cai e o estilo contrário sobe.
  function flow(st, db, sg, r, rank, say, champ) {
    const x = { ...st.meta.x };
    // Equipe ganhando demais (saciedade alta): as outras estudam o jogo dela, e o estilo do elenco campeão perde força.
    if (champ && r() < 0.7) {
      const sh = shares(db, db.teams[champ].players), s = [...STYLES].sort((a, b) => (sh[b] || 0) - (sh[a] || 0))[0], c = COUNTER[s];
      x[s] = Math.min(x[s], 0) - 0.45 - 0.25 * r(); x[c] += 0.35 + 0.25 * r(); if (WITH[s]) x[WITH[s]] -= 0.25; if (WITH[c]) x[WITH[c]] += 0.25;
      change(st, x, { k: "resposta", style: s, to: c, team: champ }); st.meta.flow = weekIx(st);
      say(`As equipes estudaram a ${db.teams[champ].name}: o jogo ${s.toLowerCase()} dela já não surpreende, e quem joga no estilo ${c.toLowerCase()} leva vantagem.`, false);
      return;
    }
    const all = shares2(st, db), s = r.pick(STYLES, STYLES.map(k => Math.exp(0.9 * (sg ? sg[k] : 0))));
    const ex = rank.slice(0, 20).map(id => [id, shares(db, db.teams[id].players)[s] || 0]).sort((a, b) => b[1] - a[1])[0], low = s.toLowerCase();
    const common = [...STYLES].sort((a, b) => x[b] - x[a])[0];
    if (x[common] >= 0.45 && (all[common] >= 0.28 || r() < 0.35)) {
      const c = COUNTER[common];
      x[common] -= 0.6 + 0.3 * r(); x[c] += 0.4 + 0.3 * r(); if (WITH[common]) x[WITH[common]] -= 0.35; if (WITH[c]) x[WITH[c]] += 0.35;
      change(st, x, { k: "resposta", style: common, to: c }); st.meta.flow = weekIx(st);
      say(`O jogo ${common.toLowerCase()} virou moda e as equipes aprenderam a responder: quem joga no estilo ${c.toLowerCase()} leva vantagem agora.`, false);
      return;
    }
    for (const k of STYLES) x[k] *= 0.75;
    x[s] += 0.35 + 0.3 * r();
    for (const k of ROLES) x[k] *= 0.8;
    if (WITH[s]) x[WITH[s]] += 0.3;
    change(st, x, { k: "moda", style: s, team: ex && ex[1] >= 0.4 ? ex[0] : null }); st.meta.flow = weekIx(st);
    say(`${ex && ex[1] >= 0.4 ? `As equipes começam a copiar o jogo ${low} da ${db.teams[ex[0]].name}` : `O jogo ${low} ganha espaço no circuito`}: o estilo rende mais do que os outros.`, false);
  }
  function shares2(st, db) { const o = {}; let n = 0; for (const id of st.teams) for (const pid of (db.teams[id] ? db.teams[id].players : [])) { const p = db.players[pid]; if (p && p.style) { o[p.style] = (o[p.style] || 0) + 1; n++; } } for (const k of STYLES) o[k] = (o[k] || 0) / (n || 1); return o; }
  const reshuffle = (x, r, keep, sd) => Object.fromEntries(AXES.map(a => [a, x[a] * keep + r.normal() * sd]));
  const top = x => { const f = a => a === "ct" ? (x.ct > 0 ? "o lado CT" : "o lado TR") : a === "awp" ? "a AWP" : a === "smg" ? "as submetralhadoras" : a === "pistol" ? "as pistolas" : STYLES.includes(a) ? `o jogo ${a.toLowerCase()}` : `a função de ${a === "Suporte" ? "suporte" : a.toLowerCase()}`;
    return AXES.filter(a => a === "ct" ? Math.abs(x.ct) >= 0.3 : x[a] >= 0.3).sort((a, b) => Math.abs(x[b]) - Math.abs(x[a])).slice(0, 3).map(f); };
  // Atualização grande: CS:GO e CS2 recebem uma a cada 5 anos ou mais no ar. Reembaralha o meta, dá público e mexe com quem
  // se adapta melhor ou pior (shock, aplicado na virada do semestre).
  function bigPatch(st, r, say) {
    const M = st.meta, g = gameOf(st); change(st, reshuffle(M.x, r, 0.3, 0.5), { k: "grande" });
    M.big = M.patch = M.flow = weekIx(st); M.shock = { s: 0.9, why: `a grande atualização do ${NAMES[g.ver]}` };
    let pc = 0; if (st.scene) { const k = 0.03 + 0.05 * r(); for (const z of Object.values(st.scene.regions)) z.pub = +(z.pub * (1 + k)).toFixed(4); pc = Math.round(100 * k); }
    const t = top(M.x); say(`Grande atualização do ${NAMES[g.ver]}: muda muita coisa de uma vez${pc ? ` e o público cresce ${pc}%` : ""}.${t.length ? ` Saem ganhando ${listE(t)}.` : ""}`, true);
  }
  // Versão nova do jogo: o meta recomeça quase do zero e a adaptação pesa o dobro.
  function newVersion(st, r, say) {
    const M = st.meta, g = gameOf(st); change(st, reshuffle(M.x, r, 0, 0.6), { k: "versao", ver: g.ver });
    M.ver = g.ver; M.big = null; M.patch = M.flow = weekIx(st); M.shock = { s: 1.7, why: `a troca para o ${NAMES[g.ver]}` };
    const t = top(M.x); if (t.length) say(`Meta novo no ${NAMES[g.ver]}: ${listE(t)} ${t.length > 1 || /^as /.test(t[0]) ? "saem" : "sai"} na frente.`, false);
  }
  // Toda semana, depois dos jogos. Nada tem data marcada: cada mudança é sorteada, e fica mais provável quanto mais tempo faz
  // da última e quanto mais algo está fora do normal nas partidas. say(texto, marco).
  function week(st, db, o0) {
    const o = { ...o0, say: (t, big) => { st.meta.hist[st.meta.hist.length - 1].t = t; o0.say(t, big); } };   // o texto fica no histórico, para a tela
    const M = st.meta, g = gameOf(st), w = weekIx(st), r = rngOf(st, "semana");
    if (M.ver !== g.ver) { newVersion(st, r, o.say); return; }
    if (o.major) return;   // ninguém mexe no jogo durante o Major
    const age = st.year + ((st.sem - 1) * 26 + st.week) / 52 - g.since, lastBig = M.big == null ? age : (w - M.big) / 52;
    if ((g.ver === "csgo" || g.ver === "cs2") && age >= 5 && lastBig >= 5 && r() < 0.025) { bigPatch(st, r, o.say); return; }
    const sg = signals(st), dom = l => sg ? Math.min(1.5, Math.max(...l.map(a => STYLES.includes(a) ? sg[a] : Math.abs(sg[a]))) / 2) : 0.5;
    const pw = w - M.patch, fw = w - M.flow;
    if (pw >= 16 && r() < 0.02 * Math.min(2, pw / 40) * (0.6 + 0.8 * dom(VALVE))) { smallPatch(st, sg, r, o.say); return; }
    if (fw >= 12 && pw >= 4 && r() < 0.02 * Math.min(2, fw / 40) * (0.6 + 0.8 * dom(STYLES)) * (o.champ ? 2.5 : 1)) flow(st, db, sg, r, o.rank, o.say, o.champ);
  }
  // Virada do semestre depois de uma troca de versão ou atualização grande: cada jogador se adapta de um jeito. O sorteio é
  // em torno de zero, um pouco abaixo para quem tem 28 anos ou mais. Devolve quem mais subiu e mais caiu.
  function applyShock(st, db, cap) {
    const sh = st.meta && st.meta.shock; if (!sh) return null;
    delete st.meta.shock;
    const r = E.rngFrom(E.hashStr(`${st.seedBase}|${st.year}|${st.sem}|adaptacao`)), out = [];
    for (const p of Object.values(db.players)) {
      if (p.ret) continue;
      const age = p.born ? st.year - p.born : 24, d = clamp(r.normal() * sh.s - (age >= 28 ? 0.15 * sh.s * Math.min(4, age - 27) : 0), -2.5 * sh.s, 2.5 * sh.s), o0 = E.ovr(p);
      for (const k of Object.keys(p.attrs)) if (k !== "leadership" && k !== "aggression") p.attrs[k] = Math.max(Math.min(20, p.attrs[k]), Math.min(Math.max(97, p.attrs[k]), Math.round((p.attrs[k] + d) * 10) / 10));
      if (p.dev && p.dev.tal != null) p.dev.tal = Math.min(cap, Math.max(E.ovr(p), p.dev.tal + d * 0.8));
      if (p.pa != null) p.pa = Math.round(Math.min(cap, Math.max(E.ovr(p), p.pa + d * 0.8)));
      if (p.team && !p.bench) out.push({ p, o0, d: E.ovr(p) - o0 });
    }
    const big = out.filter(x => x.o0 >= 70).sort((a, b) => b.o0 - a.o0).slice(0, 80).sort((a, b) => b.d - a.d);
    return { why: sh.why, up: big.slice(0, 3).filter(x => x.d >= 1).map(x => x.p), down: big.slice(-3).filter(x => x.d <= -1).reverse().map(x => x.p) };
  }
  // Texto curto de cada eixo para a tela.
  const LABEL = { ct: "Lado", awp: "AWP", smg: "Submetralhadoras", pistol: "Pistolas", Entry: "Entry", Rifler: "Rifler", Lurker: "Lurker", Suporte: "Suporte" };
  const word = (a, v) => { const n = Math.abs(v); if (a === "ct") return n < 0.15 ? "equilibrado" : `${n >= 0.5 ? "bem " : ""}a favor do ${v > 0 ? "CT" : "TR"}`; return n < 0.15 ? "normal" : v > 0 ? (n >= 0.5 ? "muito forte" : "forte") : (n >= 0.5 ? "muito fraco" : "fraco"); };
  return { AXES, STYLES, ROLES, K, NORM, COUNTER, NAMES, LABEL, word, gameOf, init, forEngine, at, shares, styleMod, count, numbers, signals, change, week, smallPatch, flow, bigPatch, newVersion, applyShock, blank, top, weekIx };
})();
if (typeof module !== "undefined") module.exports = CSMeta;
