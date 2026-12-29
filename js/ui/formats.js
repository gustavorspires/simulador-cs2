// Modelo de exibição de um torneio no formato real: chaves (dupla eliminação, mata-mata), suíço por campanha e tabela.
// Puro: não toca no DOM nem no estado. Funciona no navegador (CSFormats) e no Node (module.exports).
const CSFormats = (() => {
  const RUL = (typeof CSRules !== "undefined") ? CSRules : require("../core/rules.js");
  // Partida a partir de um slot de rodada ({a, b, idx}) ou só do índice da série.
  function mk(e, a, b, idx, key) {
    const c = idx != null ? e.series[idx] : null;
    return { id: `${e.id}:${idx != null ? idx : key}`, a, b, wa: c ? c.w[0] : null, wb: c ? c.w[1] : null, played: !!c, series: c ? idx : null, next: null };
  }
  const winnerOf = m => !m.played || m.wa === m.wb ? null : m.wa > m.wb ? m.a : m.b;
  // Liga cada partida à da coluna seguinte que tem o vencedor dela.
  function link(cols) {
    for (let i = 0; i + 1 < cols.length; i++) for (const m of cols[i].matches) {
      const w = winnerOf(m); if (!w) continue;
      const nx = cols[i + 1].matches.find(x => x.a === w || x.b === w); if (nx) m.next = nx.id;
    }
    return cols;
  }
  const slots = (e, f) => (e.rounds || []).filter(f).flatMap(r => r.list.map((s, k) => ({ ...s, label: r.label, k })));

  // ---------- grupos em dupla eliminação (8 por grupo) ----------
  const DE_COLS = [["superior, rodada 1", 0, 0, "Superior · rodada 1"], ["semifinal da superior", 0, 1, "Semifinal superior"], ["final da superior", 0, 2, "Final superior"],
    ["inferior, rodada 1", 1, 0, "Inferior · rodada 1"], ["inferior, rodada 2", 1, 1, "Inferior · rodada 2"], ["final da inferior", 1, 2, "Final inferior"]];
  // GSL de 4: abertura → vencedores; eliminação → decisiva.
  const GSL_COLS = [["", 0, 0, "Abertura"], ["vencedores", 0, 1, "Vencedores"], ["eliminação", 1, 0, "Eliminação"], ["decisiva", 1, 1, "Decisiva"]];
  // groups/filter/pre/dest: grupos de uma fase da receita (padrão: os do evento, rodadas "Grupos · ...").
  function groupSections(e, used, groups, filter, pre, dest) {
    const de = groups.some(g => g.de), spec = de ? DE_COLS : GSL_COLS;
    const lanesT = de ? ["Chave superior", "Chave inferior"] : ["Vencedores", "Eliminação"];
    const gs = slots(e, filter);
    return groups.map((g, gi) => {
      const lanes = lanesT.map(t => ({ title: t, cols: [] }));
      for (const [t, li, ci, title] of spec) lanes[li].cols[ci] = { title, matches: [] };
      gs.filter(s => s.g === gi).forEach(s => {
        const sp = spec.find(x => x[0] === (s.t || "")); if (!sp) return;
        lanes[sp[1]].cols[sp[2]].matches.push(mk(e, s.a, s.b, s.idx, `g${gi}-${s.label}-${s.k}`)); if (s.idx != null) used.add(s.idx);
      });
      lanes.forEach(l => { l.cols = l.cols.filter(c => c.matches.length); link(l.cols); });
      const total = de ? 12 : 5, played = lanes.reduce((a, l) => a + l.cols.reduce((b, c) => b + c.matches.filter(m => m.played).length, 0), 0);
      const standing = played >= total && g.order ? g.order.slice(0, dest.length).map((team, i) => ({ pos: i + 1, team, dest: dest[i] })) : null;
      return { title: `${pre}Grupo ${g.name}`, kind: "bracket", lanes: lanes.filter(l => l.cols.length), standing };
    });
  }

  // ---------- suíço ----------
  function swissSection(e, title, rounds, used, need = 3) {
    const rec = {}, out = [];
    rounds.forEach((r, ri) => {
      const pools = new Map();
      for (const [k, s] of r.list.entries()) {
        const ra = rec[s.a] || [0, 0], key = `${ra[0]}–${ra[1]}`;
        if (!pools.has(key)) pools.set(key, []);
        pools.get(key).push(mk(e, s.a, s.b, s.idx, `sw-${title}-${ri}-${k}`)); if (s.idx != null) used.add(s.idx);
      }
      for (const ms of pools.values()) for (const m of ms) {
        const w = winnerOf(m); if (!w) continue; const l = w === m.a ? m.b : m.a;
        (rec[w] = rec[w] || [0, 0])[0]++; (rec[l] = rec[l] || [0, 0])[1]++;
      }
      const ordered = [...pools.entries()].sort((x, y) => { const [a1, a2] = x[0].split("–").map(Number), [b1, b2] = y[0].split("–").map(Number); return (b1 - b2) - (a1 - a2) || b1 - a1; });
      out.push({ title: `Rodada ${ri + 1}`, pools: ordered.map(([record, matches]) => ({ record, matches })) });
    });
    const advanced = Object.keys(rec).filter(t => rec[t][0] >= need), eliminated = Object.keys(rec).filter(t => rec[t][1] >= need);
    return { title, kind: "swiss", swiss: { rounds: out, advanced, eliminated, rec } };
  }

  // ---------- mata-mata ----------
  function koSection(e, title, rounds, used) {
    const cols = rounds.map((r, ri) => ({ title: r.col || r.label, matches: r.list.map((s, k) => { if (s.idx != null) used.add(s.idx); return mk(e, s.a, s.b, s.idx, `ko-${title}-${ri}-${k}`); }) }));
    return { title, kind: "bracket", lanes: [{ title: "", cols: link(cols) }], standing: null };
  }

  // ---------- liga (pontos corridos em duas metades; cenário franquia) ----------
  const SEA = () => (typeof CSSeason !== "undefined") ? CSSeason : require("../core/season.js");
  const ZERO = () => ({ j: 0, w: 0, l: 0, pts: 0, rd: 0, rr: 0, t: { j: 0, w: 0, pts: 0, rd: 0, rr: 0 } });
  const LGU = () => (typeof CSLeague !== "undefined") ? CSLeague : require("../core/league.js");
  // Linhas da tabela na ordem de CSSeason.ligaTable: { id, r (linha de e.liga.table), po, cup, msi, lc, q, md1 }.
  // Antes da 1ª rodada, ids (ou e.teams) na ordem das vagas, tudo zerado. Só nas ligas (não no VPC):
  // po = playoffs, cup = copa do turno, msi = finalistas da copa (vagas da Premier Cup). Com o evento já montado, valem os
  // times dele; antes, o top 4 da tabela (po) e do turno (cup). O desempate pelo VRS muda depois, o evento não.
  // lc = joga o Last Chance (os times do quadrangular, ou os que iriam pela ordem da liga de agora). No próprio Last Chance,
  // q = classificada ao Major.
  function ligaRows(e, ids, st) {
    const md1 = !!e && SEA().ligaBo(e) === 1;   // liga em MD1: a tabela mostra V e D
    if (!e || !e.liga) return (ids || (e && e.teams) || []).map(id => ({ id, r: ZERO(), md1 }));
    const order = SEA().ligaTable(e, "total");
    // pr: zona do playoff de acesso (na liga, o último; no VPC, o desafiante de cada liga). CSLeague.promoMarks.
    const prs = st && st.fr && st.db && typeof LGU().promoMarks === "function" ? LGU().promoMarks(st, st.db, e) : [];
    if (e.tier === "asc") return order.map(id => ({ id, r: e.liga.table[id] || ZERO(), pr: prs.includes(id), md1 }));
    if (e.kind === "lc") { const q = e.qualified || []; return order.map(id => ({ id, r: e.liga.table[id] || ZERO(), q: q.includes(id), md1 })); }
    const zone = e.tier === "liga";
    const ev = k => zone && st && (st.events || []).find(x => x.tier === "liga" && x.kind === k && x.lg === e.lg);
    const has = x => x && x.teams && x.teams.length ? x.teams : null, copa = ev("copa"), pof = ev("playoffs");
    const cup = !zone ? [] : has(copa) || SEA().ligaTable(e, "turno").slice(0, 4), po = !zone ? [] : has(pof) || order.slice(0, 4);
    const msi = copa && copa.status === "done" && copa.order ? copa.order.slice(0, 2) : [];
    const lcE = ev("lc"), lc = !zone ? [] : has(lcE) || (st && st.db ? LGU().lastChance(st, st.db, e.lg).teams : []);
    return order.map(id => ({ id, r: e.liga.table[id] || ZERO(), po: po.includes(id), cup: cup.includes(id), msi: msi.includes(id), lc: lc.includes(id), pr: prs.includes(id), md1 }));
  }
  // Legenda do playoff de acesso, na liga e no VPC (vazia sem o playoff neste semestre).
  function prText(e, st) {
    if (!e || !st || !st.fr || typeof LGU().promoOn !== "function" || !LGU().promoOn(st)) return "";
    const L = LGU(), P = st.fr.promo, fmt = `MD${P.bo}${P.adv ? ", com a franquia começando 1-0" : ""}`;
    if (e.tier === "liga" && e.kind === "liga") {
      if ((st.fr.lg[e.lg] || {}).expAt === `${st.year}-${st.sem}`) return `Playoff de acesso suspenso neste semestre: a ${L.LEAGUES[e.lg].name} cresce na virada.`;
      const p = (st.events || []).find(x => x.kind === "promo" && x.lg === e.lg);
      if (p && p.cancelled) return "Sem playoff de acesso neste semestre: nenhuma equipe do VPC pôde desafiar o último.";
      return `O último joga o playoff de acesso contra o melhor da região no VPC (${fmt}), depois do Major. Quem perde fica no VPC.`;
    }
    if (e.tier === "asc" && st.db && !L.promoMarks(st, st.db, e).length) return "Sem playoff de acesso neste semestre.";
    if (e.tier === "asc") return `Em destaque, o melhor de cada liga: desafia o último da liga no playoff de acesso (${fmt}).`;
    return "";
  }
  // Legenda do Last Chance: na liga, quem vai direto e quem joga o quadrangular; no quadrangular, quantos vão ao Major.
  function lcText(e, st) {
    if (!e || e.tier !== "liga" || !st || !st.fr) return "";
    if (e.kind === "lc") { const q = LGU().lcOf(st, e.lg).q; return q > 1 ? `Os ${q} primeiros vão ao Major.` : "O 1º vai ao Major."; }
    return e.kind === "liga" ? LGU().lcLegend(st, e.lg) : "";
  }
  // Tabela e rodadas (as já abertas com as séries; as seguintes, do calendário da liga, a jogar).
  function ligaSections(e, rs, used, st) {
    const out = [{ title: "Classificação", kind: "liga", liga: { rows: ligaRows(e, null, st), zones: e.tier === "liga" && e.kind !== "lc", turno: e.kind !== "lc", lc: lcText(e, st), pr: prText(e, st) } }];
    const sched = (e.liga && e.liga.sched) || [];
    for (let rd = 0; rd < Math.max(sched.length, rs.length); rd++) {
      const title = `Rodada ${rd + 1}`, r = rs.find(x => x.label === title);
      const list = r ? r.list.map((x, k) => { if (x.idx != null) used.add(x.idx); return mk(e, x.a, x.b, x.idx, `lg-${rd}-${k}`); })
        : sched[rd].map(([a, b], k) => mk(e, a, b, null, `lg-${rd}-${k}`));
      out.push({ title, kind: "list", list });
    }
    return out;
  }

  // Seções de um torneio, lidas da receita (e.fmt) e do tipo de cada rodada (rd.tipo, rd.stg), sem olhar o texto.
  // tab: "grupos" (as fases da receita) ou "playoffs" (mata-mata, chaves regionais, chave do classificatório, desempate).
  const KO = { playoffs: "Playoffs", chave: "Chave", desempate: "Desempate" };
  const REGN = { "Europa": "Europa", "Américas": "Américas", "Ásia": "Ásia-Pacífico" };
  function layoutEvent(e, st) {
    const sections = [], used = new Set(), R = e.rounds || [], F = e.fmt || { stages: [], po: {} }, multi = F.stages.length > 1;
    const push = (tab, ...secs) => secs.forEach(x => { x.tab = tab; sections.push(x); });
    const list = rs => rs.flatMap(r => r.list.filter(x => x.idx != null).map(x => { used.add(x.idx); return mk(e, x.a, x.b, x.idx, x.idx); }));
    F.stages.forEach((s, k) => {
      const sg = (e.stages || [])[k] || {}, pre = multi ? `Fase ${k + 1} · ` : "";
      const rs = R.filter(r => (r.stg ?? 0) === k && !KO[r.tipo]);
      if (!rs.length) return;
      const last = k === F.stages.length - 1;
      if (s.type === "liga") push("grupos", ...ligaSections(e, rs, used, st));
      else if (s.type === "suico") push("grupos", swissSection(e, multi ? `Fase ${k + 1}` : "Suíço", rs, used, Math.log2(s.n) - 1));
      else if (s.type === "gsl" || s.type === "dupla") {
        const G = sg.groups || e.groups; if (!G) return;
        const per = s.type === "gsl" ? 2 : s.adv, rmr = F.po.type === "vagas";
        const dest = s.type === "dupla" && last && F.po.n === 6 ? ["semifinal", "quartas", "quartas"] : Array(per).fill(rmr ? "vaga no Major" : last ? "playoffs" : `fase ${k + 2}`);
        push("grupos", ...groupSections(e, used, G, r => rs.includes(r), pre, dest));
      } else if (s.type === "pontos" || s.type === "regional") {
        const G = sg.groups || [], T = sg.table || e.table || {};
        G.forEach(g => push("grupos", { title: `${pre}${G.length > 1 ? `Grupo ${g.name}` : "Tabela"}${g.region ? ` · ${REGN[g.region] || g.region}` : ""}`, kind: "table",
          table: { rows: g.teams.map(team => ({ team, ...(T[team] || {}) })).sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.rd || 0) - (a.rd || 0)) } }));
        push("grupos", { title: `${pre}Jogos dos grupos`, kind: "list", list: list(rs.filter(r => r.tipo === "pontos")) });
        for (const r of rs.filter(r => r.tipo === "regional")) push("playoffs", koSection(e, `Chave · ${r.col}`, [r], used));
      }
    });
    for (const [tipo, title] of Object.entries(KO)) { const rs = R.filter(r => r.tipo === tipo); if (rs.length) push("playoffs", koSection(e, title, rs, used)); }
    const rest = e.series.map((c, i) => i).filter(i => !used.has(i));
    if (rest.length) push("grupos", { title: sections.length ? "Outros jogos" : "Jogos", kind: "list", list: rest.map(i => mk(e, e.series[i].a, e.series[i].b, i, i)) });
    return { sections };
  }
  // Nome da fase de um jogo, para cabeçalhos: "Grupo A · Superior · rodada 1", "Suíço · rodada 3", "Playoffs · Final".
  function phaseLabel(e, slot, roundLabel, rd) {
    const k = rd && rd.stg, multi = !!(e.fmt && e.fmt.stages.length > 1), pre = multi && k != null ? `Fase ${k + 1} · ` : "";
    const G = (k != null && e.stages && e.stages[k] && e.stages[k].groups) || e.groups;
    if (slot.g != null && G && G[slot.g]) {
      const spec = G.some(g => g.de) ? DE_COLS : G[0].seeds ? GSL_COLS : [], sp = spec.find(x => x[0] === (slot.t || ""));
      return `${pre}Grupo ${G[slot.g].name}${sp ? " · " + sp[3] : ""}`;
    }
    if (rd && rd.tipo === "suico" && !multi) return `Suíço · ${String(rd.col || "").toLowerCase()}`;
    if (rd && (rd.tipo === "chave" || rd.tipo === "regional") && rd.col) return rd.col;
    return String(roundLabel || "");
  }
  return { layoutEvent, winnerOf, phaseLabel, ligaRows, lcText, prText };
})();
if (typeof module !== "undefined") module.exports = CSFormats;
