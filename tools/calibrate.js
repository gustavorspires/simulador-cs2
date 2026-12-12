// Calibragem da consistência das equipes contra o cenário real. Não grava nada no jogo; imprime as métricas e as metas.
// Uso: node tools/calibrate.js [--anos 5] [--sementes 1,2,3] [--tune '{"skill":0.2}'] [--dominio]
//
// Temporada: joga N anos em cada semente e mede, no tier 1 e no Major, quantos campeões diferentes há por ano, a fatia
// de títulos do maior campeão, as maiores sequências de top-4 e de títulos, o que o melhor elenco do semestre faz no
// semestre seguinte e quantos titulares os cinco melhores elencos mantêm de um semestre para o outro. Numa amostra de
// mapas, mede as viradas pelo placar do intervalo, a prorrogação e a vitória do favorito pela diferença de OVR.
// --dominio: joga um ano com a Vitality normal e outro com +4 em todos os atributos dela (fica uns 4 de OVR acima da
// segunda), para ver se um time de fato superior domina e se um #1 comum não domina.
//
// As metas vêm do estudo de dezembro de 2026 (docs/COMO-FUNCIONA.md, seção 18): listas de eventos grandes de 2018 e 2025,
// os Majors de 2013 a 2026, os recordes de Astralis, Liquid e Vitality e as viradas de 30.712 mapas profissionais.
const { buildWorld, S, E } = require("./world.js");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const YEARS = +arg("--anos", 5), SEEDS = String(arg("--sementes", "1,2,3")).split(",").map(Number);
const TUNE = arg("--tune", null), DOM = process.argv.includes("--dominio");
if (TUNE) Object.assign(E.TUNE, JSON.parse(TUNE));

const TOP4 = new Set(["1º", "2º", "3º-4º"]);
const BIG = e => e.tier === "t1" || e.tier === "major";
const champ = e => Object.keys(e.place).find(id => e.place[id] === "1º");
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const starters = (db, t) => t.players.slice(0, 5).map(id => db.players[id]).filter(Boolean);
const teamOvr = (db, t) => { const ps = starters(db, t); return ps.length === 5 ? ps.reduce((s, p) => s + E.ovr(p), 0) / 5 : null; };

// Joga uma temporada guardando os eventos com campeão (por semestre), o retrato dos elencos ao fim de cada Major e a
// amostra de mapas (um a cada três séries).
function season(seed, years, prep) {
  const db0 = buildWorld(); if (prep) prep(db0);
  const maps = [], orig = E.simulateSeries;
  let n = 0, sem = 0;
  E.simulateSeries = function (A, B, players, plan, opts) {
    const r = orig.apply(this, arguments);
    if (n++ % 3 === 0) {
      const ov = T => mean(T.players.slice(0, 5).map(id => players[id]).filter(Boolean).map(p => E.ovr(p)));
      const g = ov(A) - ov(B);
      for (const m of r.maps) maps.push({ h: m.halves[0], w: m.winner, ot: m.ot ? 1 : 0, g });
    }
    return r;
  };
  const st = S.newSeason(db0, 2027, seed), events = [], snaps = [], seen = new Set();
  try {
    while (st.history.length < years * 2) {
      S.advanceWeek(st, st.db);
      for (const e of st.events) {
        if (!e.place || !BIG(e) || seen.has(`${sem}:${e.id}`) || !champ(e)) continue;
        seen.add(`${sem}:${e.id}`);
        events.push({ s: sem, tier: e.tier, place: e.place });
        if (e.tier === "major") {   // fim do semestre: retrato dos elencos antes da janela
          const teams = {};
          for (const t of Object.values(st.db.teams)) { const o = teamOvr(st.db, t); if (o != null) teams[t.id] = { ovr: o, core: t.players.slice(0, 5) }; }
          snaps[sem] = teams;
        }
      }
      sem = st.history.length;
    }
  } finally { E.simulateSeries = orig; }
  return { events, snaps, maps, st };
}

function seasonMetrics(runs) {
  const m = {}, add = (k, v) => (m[k] = m[k] || []).push(v);
  for (const { events, snaps, maps } of runs) {
    const nSem = snaps.length;
    for (let y = 0; y < nSem / 2; y++) {
      const ev = events.filter(e => e.s >> 1 === y), c = {};
      ev.forEach(e => { const w = champ(e); c[w] = (c[w] || 0) + 1; });
      add("distintos", Object.keys(c).length); add("fatia", Math.max(...Object.values(c)) / ev.length);
    }
    let t4 = 0, tw = 0;
    const ids = new Set(events.flatMap(e => Object.keys(e.place)));
    for (const id of ids) {
      let a = 0, b = 0;
      for (const e of events) { const p = e.place[id]; if (!p) continue; a = TOP4.has(p) ? a + 1 : 0; b = p === "1º" ? b + 1 : 0; t4 = Math.max(t4, a); tw = Math.max(tw, b); }
    }
    add("seqTop4", t4); add("seqTitulos", tw);
    for (let i = 0; i + 1 < nSem; i++) {
      const order = Object.entries(snaps[i]).sort((a, b) => b[1].ovr - a[1].ovr);
      const [best] = order[0], ev = events.filter(e => e.s === i + 1 && e.place[best]);
      if (ev.length) { add("melhorTop4", ev.filter(e => TOP4.has(e.place[best])).length / ev.length); add("melhorTitulos", ev.filter(e => e.place[best] === "1º").length / ev.length); }
      for (const [id, t] of order.slice(0, 5)) { const nx = snaps[i + 1][id]; if (nx) add("mantidos", t.core.filter(p => nx.core.includes(p)).length); }
    }
    for (const x of maps) {
      const d = Math.abs(x.h[0] - x.h[1]), lead = x.h[0] > x.h[1] ? 0 : 1;
      if (d === 2 || d === 4 || d === 6) add(`virada${d}`, x.w === lead ? 1 : 0);
      add("ot", x.ot);
      if (Math.abs(x.g) >= 7) add("fav7", x.w === (x.g > 0 ? 0 : 1) ? 1 : 0);
    }
  }
  return m;
}

// Metas: [nome, valor, mínimo, máximo, formato, referência]
const pct = x => `${Math.round(x * 100)}%`, num = x => x.toFixed(1);
function report(m) {
  const rows = [
    ["Campeões distintos por ano (16 eventos)", mean(m.distintos), 7, 10, num, "~8-11 por ano (2018, 2024, 2025)"],
    ["Fatia de títulos do maior campeão do ano", mean(m.fatia), 0.28, 0.4, pct, "25-30% em anos abertos, 40-60% em dinastias"],
    ["Maior fatia de um ano", Math.max(...m.fatia), 0.44, 0.7, pct, "Vitality 2025, Liquid 2019, Astralis 2018"],
    ["Maior sequência de top-4 (por semente)", mean(m.seqTop4), 9, 19, num, "recorde: 19 (Astralis; Vitality 2025)"],
    ["Maior sequência de títulos (por semente)", mean(m.seqTitulos), 3, 7, num, "recorde: 6-7 (Astralis, Liquid, Vitality)"],
    ["Melhor elenco: top-4 no semestre seguinte", mean(m.melhorTop4), 0.55, 0.85, pct, "#1 costuma ir longe; dominantes passam de 85%"],
    ["Top 5 elencos: titulares mantidos por semestre", mean(m.mantidos), 4.3, 4.8, num, "uma troca por ano nos melhores times"],
    ["Virada: líder por 2 no intervalo vence", mean(m.virada2), 0.63, 0.69, pct, "65,8% (30.712 mapas)"],
    ["Virada: líder por 4 no intervalo vence", mean(m.virada4), 0.77, 0.83, pct, "80,2%"],
    ["Virada: líder por 6 no intervalo vence", mean(m.virada6), 0.87, 0.94, pct, "90,1%"],
    ["Prorrogação", mean(m.ot), 0.1, 0.14, pct, "11,9%"],
    ["Favorito por 7+ de OVR vence o mapa", mean(m.fav7), null, null, pct, "sem base real; acompanhar"]
  ];
  let out = 0;
  for (const [k, v, lo, hi, f, ref] of rows) {
    const ok = lo == null ? "  " : v >= lo && v <= hi ? "ok" : (out++, "!!");
    console.log(`${ok} ${k.padEnd(48)} ${f(v).padStart(6)}   meta ${lo == null ? "-" : `${f(lo)} a ${f(hi)}`}   (${ref})`);
  }
  return out;
}

function dominance() {
  // +4 em todos os atributos (menos liderança e agressividade) da Vitality: uns 4 de OVR acima da segunda.
  const boost = db => { for (const id of db.teams.vit.players) for (const k of Object.keys(db.players[id].attrs)) if (k !== "leadership" && k !== "aggression") db.players[id].attrs[k] = Math.min(99, db.players[id].attrs[k] + 4); };
  const res = {};
  for (const [nm, prep] of [["normal", null], ["+4", boost]]) {
    let n = 0, w = 0, t4 = 0;
    for (const s of SEEDS) {
      const { events } = season(s, 1, prep);
      for (const e of events) { const p = e.place.vit; if (!p) continue; n++; if (p === "1º") w++; if (TOP4.has(p)) t4++; }
    }
    res[nm] = { w: w / n, t4: t4 / n, n };
  }
  const rows = [
    ["#1 comum (Vitality normal): títulos", res.normal.w, 0, 0.35],
    ["Time superior (Vitality +4): títulos", res["+4"].w, 0.4, 0.65],
    ["Time superior (Vitality +4): top-4", res["+4"].t4, 0.8, 1]
  ];
  let out = 0;
  for (const [k, v, lo, hi] of rows) { const ok = v >= lo && v <= hi ? "ok" : (out++, "!!"); console.log(`${ok} ${k.padEnd(48)} ${pct(v).padStart(6)}   meta ${pct(lo)} a ${pct(hi)}`); }
  console.log(`   (${res.normal.n} e ${res["+4"].n} eventos de tier 1 e Major em ${SEEDS.length} sementes)`);
  return out;
}

const t0 = Date.now();
console.log(`TUNE: skill ${E.TUNE.skill} · roundForm ${E.TUNE.roundForm} · teamForm ${E.TUNE.teamForm} · ${DOM ? "teste de domínio" : `${YEARS} anos × sementes ${SEEDS.join(", ")}`}`);
const fora = DOM ? dominance() : report(seasonMetrics(SEEDS.map(s => season(s, YEARS))));
console.log(`${fora ? `${fora} métrica(s) fora da meta` : "todas as métricas na meta"} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
