// Imprensa: transforma os acontecimentos da temporada em matérias, como nos jogos de gestão (modelos com variações
// escolhidos conforme o que aconteceu). Referências a equipes e jogadores vão como [[t:id]] e [[p:id]]; a interface
// troca por links. O título é texto simples.
const CSPress = (() => {
  const D = (typeof CS_DATA !== "undefined") ? CS_DATA : require("../data-node.js");
  const hs = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const pick = (key, arr) => arr[hs(key) % arr.length];
  const T = id => `[[t:${id}]]`, P = id => `[[p:${id}]]`;
  const mapName = id => { const m = (D.maps || []).find(x => x.id === id); return m ? m.name : id; };
  const money = v => { if (v < 995000) return `US$ ${Math.round(v / 1000)} mil`; const m = Math.round(v / 1e5) / 10; return `US$ ${String(m).replace(".", ",")} ${m >= 2 ? "milhões" : "milhão"}`; };
  const TIER = { t1: "tier 1", t2: "tier 2", t3: "tier 3", major: "Major", rmr: "RMR" };
  const SHARE0 = 0.40;
  const list = a => a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1];
  const rf = r => r.toFixed(2).replace(".", ",");

  // ---------- análise de um torneio ----------
  function seriesOf(e, id) {
    return e.series.filter(c => c.a === id || c.b === id).map(c => {
      const side = c.a === id ? 0 : 1, opp = side ? c.a : c.b;
      return { c, side, opp, won: c.w[side] > c.w[1 - side], my: c.w[side], their: c.w[1 - side], stage: c.stage || "" };
    });
  }
  const isKo = x => /^Playoffs/.test(x.stage);
  function analyze(st, db, e) {
    const W = e.winner; if (!W) return null;
    const path = seriesOf(e, W);
    const ko = path.filter(isKo), fin = ko[ko.length - 1] || path[path.length - 1];
    const R = fin ? fin.opp : null;
    const fmaps = fin ? fin.c.maps.map(m => ({ name: mapName(m.m), my: m.s[fin.side], their: m.s[1 - fin.side] })) : [];
    const lostFirst = fmaps.length && fmaps[0].my < fmaps[0].their;
    const decider = fin && fmaps.length === fin.c.bo && fin.c.bo > 1;
    const sweep = fin && fin.their === 0;
    const mapsLost = path.reduce((a, x) => a + x.their, 0), seriesLost = path.filter(x => !x.won).length;
    // força pelo ELO de entrada (o da primeira série de cada equipe), não pela ordem de convite
    const pre = {}; for (const c of e.series) if (c.el) { if (pre[c.a] == null) pre[c.a] = c.el[0]; if (pre[c.b] == null) pre[c.b] = c.el[1]; }
    const seed = pre[W] == null ? e.teams.indexOf(W) + 1 : 1 + Object.values(pre).filter(v => v > pre[W]).length;
    const fromQual = (e.qualified || []).includes(W);
    // fase de grupos
    let groupTxt = "";
    if (e.groups && e.groups.length && e.groups[0].de) {
      const g = e.groups.find(x => x.order.includes(W)), pos = g ? g.order.indexOf(W) : -1;
      groupTxt = pos === 0 ? `venceu a chave superior do Grupo ${g.name} e foi direto à semifinal` : pos === 1 ? `chegou à final da chave superior do Grupo ${g.name} e foi às quartas` : pos === 2 ? `se salvou pela chave inferior do Grupo ${g.name}` : "";
    } else if (e.groups && e.groups.length) {
      const g = e.groups.find(x => (x.order || []).includes(W)); if (g) groupTxt = `terminou em ${g.order.indexOf(W) + 1}º no Grupo ${g.name}`;
    } else if (e.swiss && e.swiss.rec && e.swiss.rec[W]) {
      const [w, l] = e.swiss.rec[W]; groupTxt = l === 0 ? `passou pelo suíço sem perder (${w}–0)` : `passou pelo suíço com ${w}–${l}`;
    }
    // maior zebra (diferença de ELO antes da série)
    let upset = null;
    for (const c of e.series) {
      if (!c.el || c.w[0] === c.w[1]) continue;
      const wi = c.w[0] > c.w[1] ? 0 : 1, gap = c.el[1 - wi] - c.el[wi];
      if (gap >= 80 && (!upset || gap > upset.gap)) upset = { w: wi ? c.b : c.a, l: wi ? c.a : c.b, gap, sc: `${Math.max(...c.w)}–${Math.min(...c.w)}` };
    }
    const yt = (st.titles[W] || []).filter(x => x.y === st.year && (x.tier === "t1" || x.tier === "major")).length;
    const allT = (st.titles[W] || []).length;
    return { e, W, R, fin, fmaps, lostFirst, decider, sweep, mapsLost, seriesLost, seed, fromQual, groupTxt, upset, ko, yt, allT, prize: Math.round(e.prize * SHARE0) };
  }
  const score = a => a.fin ? `${a.fin.my}–${a.fin.their}` : "";
  const name = (db, id) => db.teams[id] ? db.teams[id].name : id;

  // ---------- matéria principal de um torneio ----------
  function mainStory(st, db, a, opts = {}) {
    const { e, W, R } = a, key = e.id, Wn = name(db, W), Rn = R ? name(db, R) : "";
    let angle = "default";
    if (a.seriesLost === 0 && a.mapsLost <= 2) angle = "dominant";
    else if (a.seed >= 7) angle = "underdog";
    else if (a.fromQual) angle = "qual";
    else if (a.yt >= 2 && e.tier !== "major") angle = "repeat";
    else if (a.decider) angle = "thriller";
    const titles = {
      dominant: [`${Wn} atropela e leva o ${e.short || e.name}`, `Sem dar chance: ${Wn} conquista o ${e.short || e.name}`, `${Wn} sobra em ${e.city} e é campeã`],
      underdog: [`Zebra em ${e.city}: ${Wn} surpreende e conquista o ${e.short || e.name}`, `Ninguém apostava: ${Wn} é campeã do ${e.short || e.name}`, `${Wn} desafia o ranking e vence o ${e.short || e.name}`],
      qual: [`Do classificatório ao título: ${Wn} vence o ${e.short || e.name}`, `${Wn} entra pela porta dos fundos e sai com o troféu em ${e.city}`],
      repeat: [`${Wn} empilha mais um troféu: campeã do ${e.short || e.name}`, `De novo ela: ${Wn} vence o ${e.short || e.name}`, `${Wn} segue colecionando títulos em ${st.year}`],
      thriller: [`${Wn} vence ${Rn} no limite e fica com o ${e.short || e.name}`, `Final até o último mapa: ${Wn} é campeã em ${e.city}`, `${Wn} supera ${Rn} em final dramática`],
      default: [`${Wn} é campeã do ${e.short || e.name}`, `${Wn} conquista o ${e.short || e.name} em ${e.city}`, `Título em ${e.city} fica com a ${Wn}`]
    };
    const title = pick(key + "t", titles[angle]);
    const fm = a.fmaps.map(m => `${m.name} (${m.my}–${m.their})`).join(", ");
    const lead = pick(key + "l", [
      `A ${T(W)} venceu a ${T(R)} por ${score(a)} na final do ${e.name} e levou ${money(a.prize)} da premiação.`,
      `${T(W)} é campeã do ${e.name}: bateu a ${T(R)} por ${score(a)} na decisão em ${e.city} e ficou com ${money(a.prize)}.`,
      `Com ${score(a)} sobre a ${T(R)} na final, a ${T(W)} conquistou o ${e.name}, em ${e.city}, e embolsou ${money(a.prize)}.`
    ]);
    const body = [];
    // campanha
    const koPath = a.ko.slice(0, -1).map(x => `${T(x.opp)} (${x.my}–${x.their})`);
    let camp = "";
    if (a.fromQual) camp += `A equipe veio do classificatório online. `;
    if (a.groupTxt) camp += `Na primeira fase, ${a.groupTxt}. `;
    if (koPath.length) camp += `Nos playoffs, passou por ${list(koPath)} antes da final.`;
    if (camp) body.push(camp.trim());
    // a final
    if (a.sweep) body.push(pick(key + "f", [`A final não teve história: ${fm}.`, `Na decisão, a ${T(W)} não deu espaço: ${fm}.`]));
    else if (a.lostFirst && a.decider) body.push(`A ${T(W)} perdeu o primeiro mapa e virou no último: ${fm}.`);
    else if (a.lostFirst) body.push(`Mesmo saindo atrás, com derrota no primeiro mapa, a ${T(W)} virou a final: ${fm}.`);
    else if (a.decider) body.push(`A final foi até o último mapa: ${fm}.`);
    else if (fm) body.push(`Os mapas da final: ${fm}.`);
    // MVP e EVPs
    if (e.mvp && e.mvp.pid) {
      const mt = e.mvp.team === W ? "" : `, mesmo sem o título`;
      body.push(pick(key + "m", [`${P(e.mvp.pid)} foi eleito o MVP do torneio, com rating ${rf(e.mvp.rating)}${mt}.`, `O MVP ficou com ${P(e.mvp.pid)}, rating ${rf(e.mvp.rating)}${mt}.`]) + (e.evps && e.evps.length ? ` Os EVPs foram ${list(e.evps.map(x => P(x.pid)))}.` : ""));
    }
    // contexto
    const ctx = [];
    if (angle === "underdog" || a.seed >= 7) ctx.push(`A ${T(W)} chegou a ${e.city} como ${a.seed}ª força do torneio pelo ranking.`);
    if (e.tier === "t1" || e.tier === "major") {
      if (a.yt >= 2) ctx.push(`É o ${a.yt}º título de tier 1 ou Major da equipe em ${st.year}.`);
      else if (a.allT === 1) ctx.push(`É o primeiro título da equipe no circuito.`);
    }
    if (ctx.length) body.push(ctx.join(" "));
    if (R) body.push(pick(key + "r", [`A ${T(R)} fica com o vice e leva ${money(Math.round(e.prize * 0.17))}.`, `Para a ${T(R)}, sobra o vice e ${money(Math.round(e.prize * 0.17))}.`]));
    if (a.upset && a.upset.w !== W) body.push(`A maior zebra do torneio foi a vitória da ${T(a.upset.w)} sobre a ${T(a.upset.l)} (${a.upset.sc}), que estava ${a.upset.gap} pontos de ELO acima.`);
    else if (a.upset && a.upset.w === W && angle !== "underdog") body.push(`No caminho, a ${T(W)} derrubou a ${T(a.upset.l)}, que estava ${a.upset.gap} pontos de ELO acima.`);
    return { title, lead, body, crest: W, teams: [W, R].filter(Boolean) };
  }
  function shortStory(st, db, a) {
    const { e, W, R } = a;
    let s = `No ${TIER[e.tier]}, a ${T(W)} venceu o ${e.name} ao bater a ${T(R)} por ${score(a)} na final`;
    if (a.fromQual) s += `, depois de sair do classificatório`;
    else if (a.seed >= 9) s += `, como ${a.seed}ª força do torneio`;
    s += `.`;
    if (a.sweep && a.seriesLost === 0) s += ` Campanha sem perder uma série.`;
    if (e.mvp && e.mvp.pid) s += ` MVP: ${P(e.mvp.pid)} (rating ${rf(e.mvp.rating)}).`;
    return s;
  }
  const art = (st, kind, w, o) => ({ id: `${st.year}-${st.sem}-${kind}-${w}-${o.crest || ""}`, y: st.year, s: st.sem, w, kind, ...o });

  // ---------- fim de bloco: tier 1 em destaque, tier 2 e tier 3 em resumo ----------
  function blockArticle(st, db, block) {
    const evs = st.events.filter(e => e.block === block && e.tier !== "qual" && e.status === "done" && e.winner);
    const t1 = evs.find(e => e.tier === "t1"); if (!t1) return null;
    const a = analyze(st, db, t1); if (!a) return null;
    const m = mainStory(st, db, a);
    for (const e of evs.filter(e => e.tier !== "t1").sort((x, y) => x.tier.localeCompare(y.tier))) { const b = analyze(st, db, e); if (b) m.body.push(shortStory(st, db, b)); }
    return art(st, "bloco", Math.min(26, 3 * block + 1), { ...m, tag: `Bloco ${block}` });
  }

  // ---------- RMRs ----------
  function rmrArticle(st, db) {
    const rs = st.events.filter(e => e.tier === "rmr" && e.qualified && e.qualified.length);
    if (!rs.length) return null;
    const major = st.events.find(e => e.tier === "major");
    const body = rs.map(e => {
      const lad = e.series.filter(c => /Desempate/.test(c.stage || ""));
      let s = `${e.rmr === "Ásia" ? "Na Ásia-Pacífico" : e.rmr === "Europa" ? "Na Europa" : "Nas Américas"}, se classificaram ${list(e.qualified.map(T))}.`;
      if (lad.length === 2) { const last = lad[1], wi = last.w[0] > last.w[1] ? 0 : 1; s += ` A última vaga saiu no desempate: a ${T(wi ? last.b : last.a)} venceu a ${T(wi ? last.a : last.b)} por ${Math.max(...last.w)}–${Math.min(...last.w)}.`; }
      return s;
    });
    const eu = rs.find(e => e.rmr === "Europa"), top = eu ? eu.qualified[0] : rs[0].qualified[0];
    return art(st, "rmr", 23, { title: pick(st.year + "" + st.sem + "rmr", [`Definidas as 16 equipes do Stage 1 do ${major ? major.short || major.name : "Major"}`, `RMRs fechados: quem vai ao ${major ? major.short || major.name : "Major"}`]), lead: `Os RMRs da semana 22 definiram as 16 equipes que abrem o ${major ? major.name : "Major"} no Stage 1.`, body, crest: top, teams: rs.flatMap(e => e.qualified), tag: "RMR" });
  }

  // ---------- Major ----------
  function majorArticle(st, db, e) {
    const a = analyze(st, db, e); if (!a) return null;
    const m = mainStory(st, db, a);
    const W = a.W, idx = e.teams.indexOf(W);
    const entry = idx >= 0 && idx < 8 ? "entrou direto no Stage 3" : idx >= 8 && idx < 16 ? "começou no Stage 2" : "começou lá no Stage 1, vinda do RMR";
    m.body.splice(0, 0, `A ${T(W)} ${entry}.`);
    m.title = pick(e.id + "mj", [`${name(db, W)} é campeã do ${e.short || e.name}`, `${name(db, W)} conquista o Major em ${e.city}`, `O Major é da ${name(db, W)}`]);
    if (a.seed >= 9 && idx >= 16) m.title = `Histórico: ${name(db, W)} sai do Stage 1 e vence o Major em ${e.city}`;
    return art(st, "major", 26, { ...m, tag: "Major" });
  }

  // ---------- janela de transferências (publicada no começo do semestre) ----------
  function windowArticle(st, db, py, ps) {
    const f = (st.mkt && st.mkt.feed || []).filter(x => x.y === py && x.s === ps && x.w >= 26);
    if (!f.length) return null;
    const buys = f.filter(x => x.k === "contrata" && x.fee > 0 && x.pid && x.teams).sort((a, b) => b.fee - a.fee);
    const fas = f.filter(x => x.k === "livre" && x.pid && x.teams && db.players[x.pid]).sort((a, b) => (db.players[b.pid].level || 0) - (db.players[a.pid].level || 0));
    const rets = f.filter(x => x.k === "aposenta" && x.pid && db.players[x.pid]);
    const dis = f.filter(x => x.k === "disband"), news = f.filter(x => x.k === "nova"), outs = f.filter(x => x.k === "fecha");
    const seen = new Set(); const uniq = l => l.filter(x => !seen.has(x.pid) && seen.add(x.pid));
    const top = uniq(buys).slice(0, 5), topFa = uniq(fas).slice(0, 4);
    const big = top[0];
    const sem = ps === 1 ? `do meio de ${py}` : `da virada para ${py + 1}`;
    let title;
    if (big && big.fee >= 1e6) title = pick(`${py}${ps}w`, [`${db.players[big.pid].nick} na ${name(db, big.teams[0])}: o negócio mais caro da janela`, `Janela ${sem}: ${db.players[big.pid].nick} vai para a ${name(db, big.teams[0])} por ${money(big.fee)}`]);
    else title = `Janela ${sem}: ${buys.length} transferências e ${fas.length} contratações de agentes livres`;
    const lead = big ? `A maior transferência da janela levou ${P(big.pid)} da ${T(big.teams[1])} para a ${T(big.teams[0])}, por ${money(big.fee)}. No total, foram ${buys.length} compras e ${fas.length} contratações de agentes livres.` : `A janela teve ${fas.length} contratações de agentes livres e nenhuma compra de peso.`;
    const body = [];
    if (top.length > 1) body.push(`As maiores compras: ${list(top.map(x => `${P(x.pid)} (${T(x.teams[1] || "")} → ${T(x.teams[0])}, ${money(x.fee)})`))}.`);
    if (topFa.length) body.push(`Entre os livres, os nomes mais fortes foram ${list(topFa.map(x => `${P(x.pid)}, para a ${T(x.teams[0])}`))}.`);
    if (dis.length) body.push(`${dis.length > 1 ? "Deram" : "Deu"} disband na line: ${list(dis.map(x => T(x.teams[0])))}.`);
    if (news.length) body.push(`${news.length > 1 ? "Chegam" : "Chega"} ao circuito ${list(news.map(x => T(x.teams[0])))}.`);
    if (outs.length) body.push(`${outs.length > 1 ? "Saem" : "Sai"} do CS: ${list(outs.map(x => T(x.teams[0])))}.`);
    const nr = rets.map(x => db.players[x.pid]).filter(p => (p.level || 0) >= 75).slice(0, 5);
    if (nr.length) body.push(`Penduraram o mouse: ${list(nr.map(p => P(p.id)))}.`);
    const crest = big ? big.teams[0] : (topFa[0] && topFa[0].teams[0]);
    return art(st, "janela", 1, { title, lead, body, crest, teams: top.map(x => x.teams[0]), tag: "Mercado" });
  }

  // ---------- fim de ano ----------
  function yearArticles(st, db, year) {
    const out = [], L = (st.top20 || {})[year], toy = (st.toy || {})[year];
    if (L && L.length) {
      const [a, b, c] = L;
      const why = x => { const bits = [`rating ${rf(x.rating)}`]; if (x.mvp && x.mvp.length) bits.push(`${x.mvp.length} MVP${x.mvp.length > 1 ? "s" : ""}`); if (x.evp && x.evp.length) bits.push(`${x.evp.length} EVP${x.evp.length > 1 ? "s" : ""}`); return bits.join(", "); };
      out.push(art(st, "top20", 26, { title: pick(year + "top", [`${a.nick} é o melhor jogador de ${year}`, `Top 20 de ${year}: ${a.nick} no topo`]), lead: `${P(a.pid)} fecha ${year} como o melhor jogador do ano (${why(a)}), à frente de ${P(b.pid)} e ${P(c.pid)}.`,
        body: [`Completam o pódio ${P(b.pid)} (${why(b)}) e ${P(c.pid)} (${why(c)}).`, `Do 4º ao 10º: ${list(L.slice(3, 10).map(x => `${x.rank}. ${P(x.pid)}`))}.`, `Do 11º ao 20º: ${list(L.slice(10, 20).map(x => `${x.rank}. ${P(x.pid)}`))}.`], crest: a.team, teams: [a.team], tag: "Top 20" }));
    }
    if (toy && Object.keys(toy).length) {
      const S = [["igl", "IGL"], ["awp", "AWPer"], ["entry", "Entry"], ["lurker", "Lurker"], ["rifler", "Rifler"]].filter(([k]) => toy[k]);
      out.push(art(st, "toy", 26, { title: `O time do ano de ${year}`, lead: `${list(S.map(([k, l]) => `${P(toy[k].pid)} (${l})`))} formam o time ideal de ${year}.`,
        body: S.map(([k, l]) => `Melhor ${l}: ${P(toy[k].pid)}${toy[k].team ? `, da ${T(toy[k].team)}` : ""}, com rating ${rf(toy[k].rating)} em ${toy[k].maps} mapas.`), crest: toy.igl && toy.igl.team, teams: [], tag: "Prêmios" }));
    }
    return out;
  }

  // ---------- publicação ----------
  function push(st, a) { if (!a) return; st.press = st.press || []; if (st.press.some(x => x.id === a.id)) return; st.press.push(a); if (st.press.length > 80) st.press.splice(0, st.press.length - 80); }
  // Fim de semana: blocos encerrados, RMRs e Major.
  function afterWeek(st, db, w) {
    st.pressDone = st.pressDone || {};
    for (let b = 1; b <= 7; b++) {
      const k = `${st.year}-${st.sem}-b${b}`; if (st.pressDone[k]) continue;
      const evs = st.events.filter(e => e.block === b && e.tier !== "qual");
      if (evs.length && evs.every(e => e.status === "done")) { push(st, blockArticle(st, db, b)); st.pressDone[k] = 1; }
    }
    const rk = `${st.year}-${st.sem}-rmr`;
    if (!st.pressDone[rk]) { const rs = st.events.filter(e => e.tier === "rmr"); if (rs.length && rs.every(e => e.status === "done")) { push(st, rmrArticle(st, db)); st.pressDone[rk] = 1; } }
    const mk = `${st.year}-${st.sem}-major`, mj = st.events.find(e => e.tier === "major");
    if (!st.pressDone[mk] && mj && mj.status === "done") { push(st, majorArticle(st, db, mj)); st.pressDone[mk] = 1; }
    for (const k of Object.keys(st.pressDone)) if (!k.startsWith(`${st.year}-`) && !k.startsWith(`${st.year - 1}-`)) delete st.pressDone[k];
  }
  return { afterWeek, windowArticle, yearArticles, push, analyze };
})();
if (typeof module !== "undefined") module.exports = CSPress;
