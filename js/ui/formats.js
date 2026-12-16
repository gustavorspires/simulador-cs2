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
  function groupSections(e, used, groups = e.groups, filter = r => /^Grupos/.test(r.label), pre = "", dest0 = null) {
    const de = groups.some(g => g.de), spec = de ? DE_COLS : GSL_COLS;
    const lanesT = de ? ["Chave superior", "Chave inferior"] : ["Vencedores", "Eliminação"];
    const dest = dest0 || (de ? ["semifinal", "quartas", "quartas"] : RUL.isRmr(e) ? ["vaga no Major", "vaga no Major"] : ["classificada", "classificada"]);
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
  function koSection(e, title, rounds, used, strip) {
    const cols = rounds.map((r, ri) => ({ title: r.label.replace(strip, ""), matches: r.list.map((s, k) => { if (s.idx != null) used.add(s.idx); return mk(e, s.a, s.b, s.idx, `ko-${title}-${ri}-${k}`); }) }));
    return { title, kind: "bracket", lanes: [{ title: "", cols: link(cols) }], standing: null };
  }

  // Evento montado por receita com várias fases, pontos corridos ou o Major: uma seção (ou um grupo de seções) por fase.
  function stageLayout(e) {
    const sections = [], used = new Set(), R = e.rounds || [], F = e.fmt, multi = F.stages.length > 1 || e.kind === "major";
    F.stages.forEach((s, k) => {
      const st = (e.stages || [])[k], pre = multi ? `Fase ${k + 1} · ` : "";
      const mine = r => multi ? r.stg === k : r.stg == null && !/^Playoffs/.test(r.label);
      const rs = R.filter(mine);
      if (!rs.length) return;
      const title = multi ? `Fase ${k + 1}` : "Suíço";
      if (s.type === "suico") sections.push(swissSection(e, title, rs, used, Math.log2(s.n) - 1));
      else if ((s.type === "gsl" || s.type === "dupla") && st && st.groups) {
        const last = k === F.stages.length - 1, per = s.type === "gsl" ? 2 : s.adv;
        const dest = s.type === "dupla" && last && F.po.n === 6 ? ["semifinal", "quartas", "quartas"] : Array(per).fill(last ? "playoffs" : `fase ${k + 2}`);
        sections.push(...groupSections(e, used, st.groups, mine, pre, dest));
      } else if (s.type === "pontos") {
        const G = st && st.groups, T = (st && st.table) || e.table || {};
        if (G) G.forEach((g, gi) => sections.push({ title: `${pre}${G.length > 1 ? `Grupo ${g.name}` : "Tabela"}`, kind: "table", table: { rows: g.teams.map(team => ({ team, ...(T[team] || {}) })).sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.rd || 0) - (a.rd || 0)) } }));
        sections.push({ title: multi ? `${pre}Jogos dos grupos` : "Jogos dos grupos", kind: "list", list: rs.flatMap(r => r.list.filter(x => x.idx != null).map(x => { used.add(x.idx); return mk(e, x.a, x.b, x.idx, x.idx); })) });
      }
    });
    const po = R.filter(r => /^Playoffs · /.test(r.label)); if (po.length) sections.push(koSection(e, "Playoffs", po, used, /^Playoffs · /));
    const rest = e.series.map((c, i) => i).filter(i => !used.has(i));
    if (rest.length) sections.push({ title: sections.length ? "Outros jogos" : "Jogos", kind: "list", list: rest.map(i => mk(e, e.series[i].a, e.series[i].b, i, i)) });
    return { sections };
  }
  function layoutEvent(e, st) {
    if (e.fmt && (e.fmt.stages.length > 1 || e.kind === "major" || e.fmt.stages.some(s => s.type === "pontos"))) return stageLayout(e);
    const sections = [], used = new Set(), R = e.rounds || [];
    if (e.a4) {
      // Tier 4: uma tabela por grupo (região entre parênteses), jogos dos grupos, chaves regionais e playoff final.
      const REG = { "Europa": "Europa", "Américas": "Américas", "Ásia": "Ásia-Pacífico" };
      e.a4.groups.forEach((G, gi) => {
        const rows = G.teams.map(team => ({ team, ...(e.table[team] || {}) })).sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.rd || 0) - (a.rd || 0));
        sections.push({ title: `Grupo ${G.name} · ${REG[G.region] || G.region}`, kind: "table", table: { rows } });
      });
      const gr = R.filter(r => r.a4);
      if (gr.length) sections.push({ title: "Jogos dos grupos", kind: "list", list: gr.flatMap(r => r.list.filter(x => x.idx != null).map(x => { used.add(x.idx); return mk(e, x.a, x.b, x.idx, x.idx); })) });
      for (const r of R.filter(r => /^Chave · /.test(r.label))) sections.push(koSection(e, r.label, [r], used, /^Chave · /));
      const po = R.filter(r => /^Playoffs · /.test(r.label)); if (po.length) sections.push(koSection(e, "Playoffs", po, used, /^Playoffs · /));
      return { sections };
    }
    if (e.tier === "league" || e.table) {
      const rows = Object.entries(e.table || {}).map(([team, v]) => ({ team, ...v })).sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.w || 0) - (a.w || 0));
      sections.push({ title: "Tabela", kind: "table", table: { rows } });
      sections.push({ title: "Jogos", kind: "list", list: e.series.map((c, i) => { used.add(i); return mk(e, c.a, c.b, i, i); }) });
      return { sections };
    }
    if (e.groups && e.groups.length) sections.push(...groupSections(e, used));
    if (e.kind === "major" && e.stages) {
      for (let n = 1; n <= 3; n++) { const rs = R.filter(r => r.label.startsWith(`Fase ${n} · rodada`)); if (rs.length) sections.push(swissSection(e, `Fase ${n}`, rs, used)); }
    } else {
      const s0 = e.fmt && e.fmt.stages[0], need = s0 && s0.type === "suico" ? Math.log2(s0.n) - 1 : 3;
      const sw = R.filter(r => /^Swiss · rodada/.test(r.label)); if (sw.length) sections.push(swissSection(e, "Suíço", sw, used, need));
    }
    const des = R.filter(r => /^Desempate/.test(r.label)); if (des.length) sections.push(koSection(e, "Desempate", des, used, /^Desempate · /));
    const ch = R.filter(r => /^Chave · /.test(r.label)); if (ch.length) sections.push(koSection(e, "Chave", ch, used, /^Chave · /));
    const po = R.filter(r => /^Playoffs · /.test(r.label)); if (po.length) sections.push(koSection(e, "Playoffs", po, used, /^Playoffs · /));
    const rest = e.series.map((c, i) => i).filter(i => !used.has(i));
    if (rest.length) sections.push({ title: sections.length ? "Outros jogos" : "Jogos", kind: "list", list: rest.map(i => mk(e, e.series[i].a, e.series[i].b, i, i)) });
    return { sections };
  }
  // Nome da fase de um jogo, para cabeçalhos: "Grupo A · Superior · rodada 1", "Suíço · rodada 3", "Playoffs · Final".
  function phaseLabel(e, slot, roundLabel, rd) {
    const sg = rd && rd.stg != null && e.stages && e.stages[rd.stg] && e.stages[rd.stg].groups;
    if (slot.g != null && sg && sg[slot.g]) {
      const sp = sg.some(g => g.de) ? DE_COLS.find(x => x[0] === (slot.t || "")) : sg[0].seeds ? GSL_COLS.find(x => x[0] === (slot.t || "")) : null;
      return `Fase ${rd.stg + 1} · Grupo ${sg[slot.g].name}${sp ? " · " + sp[3] : ""}`;
    }
    if (slot.g != null && e.groups && e.groups[slot.g]) {
      const spec = e.groups.some(g => g.de) ? DE_COLS : GSL_COLS, sp = spec.find(x => x[0] === (slot.t || ""));
      return `Grupo ${e.groups[slot.g].name}${sp ? " · " + sp[3] : ""}`;
    }
    return String(roundLabel || "").replace(/^Swiss · /, "Suíço · ").replace(/^Chave · /, "");
  }
  return { layoutEvent, winnerOf, phaseLabel };
})();
if (typeof module !== "undefined") module.exports = CSFormats;
