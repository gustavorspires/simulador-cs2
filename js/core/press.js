// Imprensa: transforma os acontecimentos da temporada em matérias, como nos jogos de gestão (modelos com variações
// escolhidos conforme o que aconteceu). Referências a equipes e jogadores vão como [[t:id]] e [[p:id]]; a interface
// troca por links. O título é texto simples.
const CSPress = (() => {
  const RU0 = (typeof CSRules !== "undefined") ? CSRules : require("./rules.js"), SEM = RU0.SEM_WEEKS;   // semanas do semestre
  const D = (typeof CS_DATA !== "undefined") ? CS_DATA : require("../data-node.js");
  const hs = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const pick = (key, arr) => arr[hs(key) % arr.length];
  const T = id => `[[t:${id}]]`, P = id => `[[p:${id}]]`;
  const mapName = id => { const m = (D.maps || []).find(x => x.id === id); return m ? m.name : id; };
  const money = v => { if (v < 995000) return `US$ ${Math.round(v / 1000)} mil`; const m = Math.round(v / 1e5) / 10; return `US$ ${String(m).replace(".", ",")} ${m >= 2 ? "milhões" : "milhão"}`; };
  const TIER = { t1: "tier 1", t2: "tier 2", t3: "tier 3", t4: "tier 4", major: "Major", rmr: "RMR", liga: "campeonato da liga", msi: "Valve Premier Cup", asc: "VPC" };
  const SHARE0 = 0.40;
  const list = a => a.length <= 1 ? a.join("") : a.slice(0, -1).join(", ") + " e " + a[a.length - 1];
  const rf = r => r.toFixed(2).replace(".", ",");

  // ---------- análise de um torneio ----------
  function seriesOf(e, id) {
    return e.series.filter(c => c.a === id || c.b === id).map(c => {
      const side = c.a === id ? 0 : 1, opp = side ? c.a : c.b;
      return { c, side, opp, won: c.w[side] > c.w[1 - side], my: c.w[side], their: c.w[1 - side], stage: c.stage || "", tp: c.tp, fin: !!c.fin };
    });
  }
  const isKo = x => x.tp === "playoffs";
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
    const yt = (st.titles[W] || []).filter(x => x.y === st.year && RU0.T(x.tier).elite).length;
    const allT = (st.titles[W] || []).filter(x => !RU0.T(x.tier).acad).length;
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
    else if (a.yt >= 2 && !RU0.isMajor(e)) angle = "repeat";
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
    if (RU0.T(e).elite) {
      if (a.yt >= 2) ctx.push(`É o ${a.yt}º título de tier 1 ou Major da equipe em ${st.year}.`);
      else if (a.allT === 1) ctx.push(`É o primeiro título da equipe no circuito.`);
    }
    if (ctx.length) body.push(ctx.join(" "));
    if (R) body.push(pick(key + "r", [`A ${T(R)} fica com o vice e leva ${money(Math.round(e.prize * 0.17))}.`, `Para a ${T(R)}, sobra o vice e ${money(Math.round(e.prize * 0.17))}.`]));
    if (a.upset && a.upset.w !== W) body.push(`A maior zebra do torneio foi a vitória da ${T(a.upset.w)} sobre a ${T(a.upset.l)} (${a.upset.sc}), que estava ${a.upset.gap} pontos acima na força em jogo.`);
    else if (a.upset && a.upset.w === W && angle !== "underdog") body.push(`No caminho, a ${T(W)} derrubou a ${T(a.upset.l)}, que estava ${a.upset.gap} pontos acima na força em jogo.`);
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

  // ---------- fim de bloco: o evento mais importante em destaque, os outros em resumo ----------
  function blockArticle(st, db, block) {
    const evs = st.events.filter(e => e.block === block && RU0.T(e).listed && e.status === "done" && e.winner).sort((x, y) => RU0.T(y).rank - RU0.T(x).rank);
    const lead = evs[0]; if (!lead) return null;
    const a = analyze(st, db, lead); if (!a) return null;
    const m = mainStory(st, db, a);
    for (const e of evs.slice(1)) { const b = analyze(st, db, e); if (b) m.body.push(shortStory(st, db, b)); }
    const end = RU0.calendar(st).blockEnds.find(w => w >= 3 * block) || 3 * block;
    return art(st, "bloco", Math.min(SEM, end + 1), { ...m, tag: `Bloco ${block}` });
  }

  // ---------- RMRs ----------
  function rmrArticle(st, db) {
    const rs = st.events.filter(e => RU0.isRmr(e) && e.qualified && e.qualified.length);
    if (!rs.length) return null;
    const major = st.events.find(RU0.isMajor);
    const body = rs.map(e => {
      const lad = e.series.filter(c => c.tp === "desempate");
      let s = `${e.rmr === "Ásia" ? "Na Ásia-Pacífico" : e.rmr === "Europa" ? "Na Europa" : "Nas Américas"}, se classificaram ${list(e.qualified.map(T))}.`;
      if (lad.length === 2) { const last = lad[1], wi = last.w[0] > last.w[1] ? 0 : 1; s += ` A última vaga saiu no desempate: a ${T(wi ? last.b : last.a)} venceu a ${T(wi ? last.a : last.b)} por ${Math.max(...last.w)}–${Math.min(...last.w)}.`; }
      return s;
    });
    const eu = rs.find(e => e.rmr === "Europa"), top = eu ? eu.qualified[0] : rs[0].qualified[0];
    const n1 = major && major.fmt && major.fmt.stages[0] ? major.fmt.stages[0].n : 16, wk = RU0.calendar(st).majorStart || st.week;
    return art(st, "rmr", wk, { title: pick(st.year + "" + st.sem + "rmr", [`Definidas as ${n1} equipes do Stage 1 do ${major ? major.short || major.name : "Major"}`, `RMRs fechados: quem vai ao ${major ? major.short || major.name : "Major"}`]), lead: `Os RMRs da semana 22 definiram as 16 equipes que abrem o ${major ? major.name : "Major"} no Stage 1.`, body, crest: top, teams: rs.flatMap(e => e.qualified), tag: "RMR" });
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
    const rv = (st.roty || {})[year];
    if (rv) out.push(art(st, "roty", 26, { title: pick(year + "rev", [`${rv.nick} é a revelação de ${year}`, `Revelação do ano: ${rv.nick}`]), lead: `Com ${rv.age} anos, ${P(rv.pid)} fecha ${year} com rating ${rf(rv.rating)} em ${rv.maps} mapas${rv.team ? ` pela ${T(rv.team)}` : ""}.`,
      body: [`Pelo critério da HLTV, concorreram os estreantes: quem, até o ano passado, tinha menos de 60 mapas contra equipes do top 20, menos de 30 deles em LAN, menos de 10 em playoffs de tier 1 e nenhum em playoff de Major. A idade não conta.`], crest: rv.team, teams: rv.team ? [rv.team] : [], tag: "Prêmios" }));
    if (toy && Object.keys(toy).length) {
      const S = [["igl", "IGL"], ["awp", "AWPer"], ["entry", "Entry"], ["lurker", "Lurker"], ["rifler", "Rifler"]].filter(([k]) => toy[k]);
      out.push(art(st, "toy", 26, { title: `O time do ano de ${year}`, lead: `${list(S.map(([k, l]) => `${P(toy[k].pid)} (${l})`))} formam o time ideal de ${year}.`,
        body: S.map(([k, l]) => `Melhor ${l}: ${P(toy[k].pid)}${toy[k].team ? `, da ${T(toy[k].team)}` : ""}, com rating ${rf(toy[k].rating)} em ${toy[k].maps} mapas.`), crest: toy.igl && toy.igl.team, teams: [], tag: "Prêmios" }));
    }
    return out;
  }

  // ---------- reportagem da semana (semanas sem bloco, RMR ou Major) ----------
  // Cada pauta olha os dados da temporada e devolve uma matéria ou nada. A semana escolhe uma pauta que ainda
  // não saiu com o mesmo assunto no semestre, evitando repetir o tipo da semana anterior.
  const E = (typeof CSEngine !== "undefined") ? CSEngine : require("./engine.js");
  const ovrOf = p => E.ovr(p);
  // Franquia: o VPC (tier quiet) não entra nas pautas nem nos lances; equipes que só jogam ele ficam fora das pautas.
  const quietEv = e => !!(RU0.T(e).quiet || RU0.T(e).acad);
  function quietTeams(st) {
    const q = new Set(), loud = new Set();
    // O playoff de acesso não tira o desafiante do VPC do segundo plano: a série aparece, mas os números do ano dele vêm do VPC.
    for (const e of st.events || []) if (e.kind !== "promo") for (const id of e.teams || []) (quietEv(e) ? q : loud).add(id);
    for (const id of loud) q.delete(id);
    return q;
  }
  function seriesSem(st) { return st.events.filter(e => !quietEv(e)).flatMap(e => e.series.filter(c => c.maps && c.maps.length).map(c => ({ e, c }))); }
  // Ranking oficial (VRS): pontos e histórico semanal.
  const VP = (st, id) => st.vrs && st.vrs.pts[id] != null ? st.vrs.pts[id] : st.elo[id];
  const VH = st => (st.vrs && st.vrs.hist) || st.eloHist;
  function rankPos(st, db) { const ids = st.teams.filter(id => db.teams[id] && !db.teams[id].disbanded).sort((a, b) => VP(st, b) - VP(st, a)); const r = {}; ids.forEach((id, i) => r[id] = i + 1); return r; }
  function recordOf(S, id, from) { let w = 0, l = 0; for (const { c } of S) { if (c.wk < from || (c.a !== id && c.b !== id) || c.w[0] === c.w[1]) continue; const won = (c.w[0] > c.w[1]) === (c.a === id); won ? w++ : l++; } return [w, l]; }
  const yearRating = (st, pid) => { const x = (st.pstats || {})[pid]; return x && x.maps ? { r: E.derive(x.s).rating, maps: x.maps } : null; };
  function bestOf(st, db, id) { let b = null; for (const pid of (db.teams[id] || {}).players || []) { const y = yearRating(st, pid); if (y && y.maps >= 8 && (!b || y.r > b.r)) b = { pid, ...y }; } return b; }
  function worstOf(st, db, id) { let b = null; for (const pid of (db.teams[id] || {}).players || []) { const y = yearRating(st, pid); if (y && y.maps >= 8 && (!b || y.r < b.r)) b = { pid, ...y }; } return b; }
  const PAUTAS = {
    subida(st, db, w, S) {
      const qt = quietTeams(st), d = st.teams.filter(id => db.teams[id] && !qt.has(id) && (VH(st)[id] || []).length > 4).map(id => { const h = VH(st)[id]; return { id, d: h[h.length - 1] - h[h.length - 5] }; }).sort((a, b) => b.d - a.d)[0];
      if (!d || d.d < 50) return null;
      const [vw, vl] = recordOf(S, d.id, w - 3), b = bestOf(st, db, d.id), pos = rankPos(st, db)[d.id];
      return { subj: d.id, tag: "Ranking", crest: d.id, teams: [d.id],
        title: pick(`${st.year}${st.sem}${w}su`, [`${name(db, d.id)} em ascensão: +${d.d} no VRS em quatro semanas`, `A arrancada da ${name(db, d.id)}`, `${name(db, d.id)} não para de subir`]),
        lead: `A ${T(d.id)} ganhou ${d.d} pontos no VRS nas últimas quatro semanas e agora é a ${pos}ª do ranking, com ${VP(st, d.id)}.`,
        body: [`No período, a equipe venceu ${vw} ${vw === 1 ? "série" : "séries"} e perdeu ${vl}.`, b ? `O destaque é ${P(b.pid)}, com ${rf(b.r)} de rating em ${b.maps} mapas no ano.` : `O rendimento veio do coletivo, sem um jogador muito acima dos outros.`] };
    },
    crise(st, db, w, S) {
      const qt = quietTeams(st), d = st.teams.filter(id => db.teams[id] && !qt.has(id) && db.teams[id].players.length === 5 && (VH(st)[id] || []).length > 4).map(id => { const h = VH(st)[id]; return { id, d: h[h.length - 1] - h[h.length - 5] }; }).sort((a, b) => a.d - b.d)[0];
      if (!d || d.d > -50) return null;
      const [vw, vl] = recordOf(S, d.id, w - 3), b = worstOf(st, db, d.id), pos = rankPos(st, db)[d.id];
      return { subj: d.id, tag: "Bastidores", crest: d.id, teams: [d.id],
        title: pick(`${st.year}${st.sem}${w}cr`, [`Sinal de alerta na ${name(db, d.id)}`, `${name(db, d.id)} perde ${-d.d} pontos e vive a pior fase do semestre`, `O que está errado com a ${name(db, d.id)}?`]),
        lead: `A ${T(d.id)} perdeu ${-d.d} pontos no VRS em quatro semanas e caiu para a ${pos}ª posição do ranking.`,
        body: [`Foram ${vw} ${vw === 1 ? "série vencida" : "séries vencidas"} e ${vl} ${vl === 1 ? "derrota" : "derrotas"} no período.`, b ? `${P(b.pid)} é quem mais sofre: ${rf(b.r)} de rating em ${b.maps} mapas no ano.` : `Ninguém do elenco tem jogos suficientes no ano para apontar um culpado.`] };
    },
    mapa(st, db, w, S) {
      const mw = {};
      for (const { c } of S) for (const m of c.maps) { const wa = m.s[0] > m.s[1]; for (const [id, won] of [[c.a, wa], [c.b, !wa]]) { const k = id + "|" + m.m, x = mw[k] = mw[k] || { id, m: m.m, w: 0, n: 0 }; x.n++; if (won) x.w++; } }
      const rows = Object.values(mw).filter(x => x.n >= 8 && (st.pool || []).includes(x.m)).sort((a, b) => b.w / b.n - a.w / a.n || b.n - a.n);
      const x = rows[0]; if (!x || x.w / x.n < 0.7) return null;
      const tot = S.reduce((a, { c }) => a + c.maps.filter(m => m.m === x.m).length, 0), all = S.reduce((a, { c }) => a + c.maps.length, 0);
      const second = rows.find(r => r.m === x.m && r.id !== x.id);
      return { subj: x.id + "|" + x.m, tag: "Mapas", crest: x.id, teams: [x.id],
        title: pick(`${st.year}${st.sem}${w}mp`, [`A ${mapName(x.m)} é da ${name(db, x.id)}`, `${name(db, x.id)} faz da ${mapName(x.m)} a sua casa`, `Ninguém joga a ${mapName(x.m)} como a ${name(db, x.id)}`]),
        lead: `A ${T(x.id)} venceu ${x.w} dos ${x.n} mapas que jogou na ${mapName(x.m)} no semestre, o melhor aproveitamento do circuito no mapa.`,
        body: [`A ${mapName(x.m)} soma ${tot} dos ${all} mapas jogados no semestre (${Math.round(tot / Math.max(1, all) * 100)}%).`, second ? `A perseguidora mais próxima é a ${T(second.id)}, com ${second.w} vitórias em ${second.n} mapas.` : `Nenhuma outra equipe jogou o mapa o bastante para comparar.`] };
    },
    revelacao(st, db, w) {
      const age = p => st.year - (p.born || st.year - 25);
      const c = Object.entries(st.pstats || {}).map(([pid, x]) => ({ pid, p: db.players[pid], x })).filter(o => o.p && o.p.team && !quietTeams(st).has(o.p.team) && o.x.maps >= 12 && age(o.p) <= 21 && ovrOf(o.p) < 88 && !(st.pressRev || {})[o.pid]).map(o => ({ ...o, r: E.derive(o.x.s).rating })).sort((a, b) => b.r - a.r)[0];
      if (!c || c.r < 1.05) return null;
      const st5 = c.p.pa >= 95 ? "5 estrelas" : c.p.pa >= 90 ? "4 estrelas ou mais" : null;
      return { subj: c.pid, tag: "Revelação", crest: c.p.team, teams: [c.p.team],
        title: pick(`${st.year}${st.sem}${w}rv`, [`${c.p.nick}, ${age(c.p)} anos, já é realidade`, `A revelação do semestre joga na ${name(db, c.p.team)}`, `${c.p.nick} pede passagem`]),
        lead: `Com ${age(c.p)} anos, ${P(c.pid)} tem ${rf(c.r)} de rating em ${c.x.maps} mapas pela ${T(c.p.team)} no ano.`,
        body: [`Hoje ele tem OVR ${ovrOf(c.p)}${c.p.pa ? ` e potencial ${c.p.pa}${st5 ? ` (${st5})` : ""}` : ""}, como ${String(c.p.role || "rifler").toLowerCase()}.`, `É o melhor rating entre os jogadores de até 21 anos com pelo menos 12 mapas no ano.`] };
    },
    lider(st, db, w) {
      const qt = quietTeams(st), L = Object.entries(st.pstats || {}).filter(([, x]) => x.maps >= 20 && !qt.has(x.team)).map(([pid, x]) => ({ pid, x, r: E.derive(x.s).rating })).sort((a, b) => b.r - a.r);
      if (L.length < 3) return null;
      const [a, b, c] = L;
      return { subj: a.pid + "|" + w, tag: "Estatísticas", crest: a.x.team, teams: [a.x.team],
        title: pick(`${st.year}${st.sem}${w}ld`, [`${a.x.nick} lidera a corrida pelo topo do ano`, `Quem pode tirar ${a.x.nick} do topo?`, `${a.x.nick} na frente: a disputa pelo melhor do ano`]),
        lead: `${P(a.pid)} tem o maior rating do ano até aqui: ${rf(a.r)} em ${a.x.maps} mapas pela ${T(a.x.team)}.`,
        body: [`Logo atrás vêm ${P(b.pid)} (${rf(b.r)}) e ${P(c.pid)} (${rf(c.r)}).`, `Entre os 10 primeiros, a diferença do 1º para o 10º é de ${rf(a.r - L[Math.min(9, L.length - 1)].r)}.`] };
    },
    rivalidade(st, db, w, S) {
      const pairs = {};
      for (const { c } of S) { if (c.w[0] === c.w[1]) continue; const k = [c.a, c.b].sort().join("|"), x = pairs[k] = pairs[k] || { ids: [c.a, c.b].sort(), n: 0, w: {} }; x.n++; const win = c.w[0] > c.w[1] ? c.a : c.b; x.w[win] = (x.w[win] || 0) + 1; }
      const x = Object.values(pairs).filter(p => p.n >= 3).sort((a, b) => b.n - a.n)[0]; if (!x) return null;
      const [a, b] = x.ids, wa = x.w[a] || 0, wb = x.w[b] || 0;
      return { subj: x.ids.join("|") + "|" + x.n, tag: "Rivalidade", crest: wa >= wb ? a : b, teams: x.ids,
        title: pick(`${st.year}${st.sem}${w}rd`, [`${name(db, a)} x ${name(db, b)}: o clássico do semestre`, `De novo, ${name(db, a)} e ${name(db, b)}`]),
        lead: `${T(a)} e ${T(b)} já se enfrentaram ${x.n} vezes no semestre. ${wa === wb ? `Está empatado em ${wa} a ${wb}.` : `A ${T(wa > wb ? a : b)} leva a melhor, ${Math.max(wa, wb)} a ${Math.min(wa, wb)}.`}`,
        body: [`No VRS, a ${T(a)} tem ${VP(st, a)} pontos e a ${T(b)}, ${VP(st, b)}.`] };
    },
    contratos(st, db, w) {
      if (w < 12) return null;
      const si = st.year * 2 + st.sem - 1;
      const L = Object.values(db.players).filter(p => !p.ret && p.team && p.ct && p.ct.end <= si && !p.ct.talk && !p.bench).sort((a, b) => ovrOf(b) - ovrOf(a)).slice(0, 5);
      if (L.length < 3) return null;
      return { subj: L.map(p => p.id).join("|"), tag: "Mercado", crest: L[0].team, teams: L.map(p => p.team),
        title: pick(`${st.year}${st.sem}${w}ct`, [`Contrato no fim: ${L[0].nick} lidera a lista da próxima janela`, `Os nomes que podem sair de graça na janela`]),
        lead: `${P(L[0].id)} (OVR ${ovrOf(L[0])}) tem contrato com a ${T(L[0].team)} até o fim do semestre e ainda não renovou.`,
        body: [`Na mesma situação estão ${list(L.slice(1).map(p => `${P(p.id)} (${T(p.team)}, OVR ${ovrOf(p)})`))}.`, `Sem renovação, eles chegam à janela livres para negociar com qualquer equipe.`] };
    },
    caixa(st, db, w) {
      if (w < 8) return null;
      const qt = quietTeams(st), L = Object.entries(st.earnings || {}).filter(([id]) => db.teams[id] && !qt.has(id)).sort((a, b) => b[1] - a[1]);
      if (L.length < 3 || L[0][1] < 200000) return null;
      const [a, b, c] = L;
      return { subj: a[0] + "|caixa", tag: "Mercado", crest: a[0], teams: [a[0]],
        title: pick(`${st.year}${st.sem}${w}cx`, [`${name(db, a[0])} é quem mais fatura no semestre`, `O cofre cheio da ${name(db, a[0])}`, `Prêmios: a ${name(db, a[0])} lidera a arrecadação`]),
        lead: `A ${T(a[0])} já somou ${money(a[1])} em premiação no semestre, mais que qualquer outra equipe.`,
        body: [`Logo atrás vêm a ${T(b[0])} (${money(b[1])}) e a ${T(c[0])} (${money(c[1])}).`, `O dinheiro reforça o caixa para a próxima janela de transferências.`] };
    },
    veterano(st, db, w) {
      const age = p => st.year - (p.born || st.year - 25);
      const c = Object.entries(st.pstats || {}).map(([pid, x]) => ({ pid, p: db.players[pid], x })).filter(o => o.p && o.p.team && !quietTeams(st).has(o.p.team) && o.x.maps >= 15 && age(o.p) >= 30)
        .map(o => ({ ...o, r: E.derive(o.x.s).rating })).sort((a, b) => b.r - a.r)[0];
      if (!c || c.r < 1.05) return null;
      return { subj: c.pid, tag: "Perfil", crest: c.p.team, teams: [c.p.team],
        title: pick(`${st.year}${st.sem}${w}vt`, [`Aos ${age(c.p)} anos, ${c.p.nick} segue entre os melhores`, `${c.p.nick} desafia o tempo`, `A experiência de ${c.p.nick} ainda decide jogos`]),
        lead: `Com ${age(c.p)} anos, ${P(c.pid)} tem ${rf(c.r)} de rating em ${c.x.maps} mapas pela ${T(c.p.team)} no ano.`,
        body: [`É o melhor rating entre os jogadores com 30 anos ou mais.`, `Hoje ele tem OVR ${ovrOf(c.p)}, como ${String(c.p.role || "rifler").toLowerCase()}.`] };
    },
    sequencia(st, db, w) {
      const z = st.story && st.story.streak; if (!z) return null;
      const qt = quietTeams(st), x = Object.entries(z).filter(([id, n]) => db.teams[id] && !qt.has(id) && n >= 6).sort((a, b) => b[1] - a[1])[0];
      if (!x) return null;
      const [id, n] = x, pos = rankPos(st, db)[id];
      return { subj: id + "|" + Math.floor(n / 4), tag: "Ranking", crest: id, teams: [id],
        title: pick(`${st.year}${st.sem}${w}sq`, [`${name(db, id)}: ${n} séries sem perder`, `Quem para a ${name(db, id)}?`, `A sequência da ${name(db, id)} chega a ${n}`]),
        lead: `A ${T(id)} venceu as últimas ${n} séries que jogou e é a ${pos}ª do ranking, com ${VP(st, id)} pontos no VRS.`,
        body: [`A última derrota foi há ${n} séries. ${n >= 10 ? "É uma das maiores sequências do circuito." : "O próximo adversário tenta quebrar a série."}`] };
    },
    seca(st, db, w) {
      if (w < 10) return null;
      const now = st.year * 2 + st.sem;
      const top = Object.entries(rankPos(st, db)).filter(([, p]) => p <= 10).map(([id]) => id);
      const dry = top.map(id => { const ts = (st.titles[id] || []).filter(x => RU0.T(x.tier).elite); const last = ts.length ? Math.max(...ts.map(x => x.y * 2 + x.s)) : null; return { id, gap: last == null ? 99 : now - last }; })
        .filter(x => x.gap >= 2).sort((a, b) => rankPos(st, db)[a.id] - rankPos(st, db)[b.id])[0];
      if (!dry) return null;
      const pos = rankPos(st, db)[dry.id];
      return { subj: dry.id + "|seca", tag: "Bastidores", crest: dry.id, teams: [dry.id],
        title: pick(`${st.year}${st.sem}${w}sc`, [`${name(db, dry.id)}: perto do topo, longe dos troféus`, `A seca da ${name(db, dry.id)}`, `Falta um título para a ${name(db, dry.id)}`]),
        lead: `A ${T(dry.id)} é a ${pos}ª do ranking, mas ${dry.gap === 99 ? "ainda não ganhou um torneio de tier 1 neste save" : `não ganha um tier 1 há ${dry.gap} semestres`}.`,
        body: [`A equipe chega longe com frequência, mas tem parado nas fases finais.`] };
    },
    mapanovo(st, db, w, S) {
      // Mapa novo é o que entrou na rotação neste semestre (st.mapIn guarda a semana absoluta de entrada).
      // Antes contava qualquer mapa em que alguma equipe tivesse jogado pouco, e equipes pequenas jogam pouco em todos.
      const start = (st.year * 2 + st.sem - 1) * SEM + 1;
      const fresh = (st.pool || []).find(m => st.mapIn && st.mapIn[m] != null && st.mapIn[m] >= start && st.mapIn[m] < start + 26);
      if (!fresh || w < 3) return null;
      const games = S.flatMap(({ c }) => c.maps.filter(m => m.m === fresh).map(m => ({ c, m })));
      if (games.length < 6) return null;
      const wins = {}; for (const { c, m } of games) { const win = m.s[0] > m.s[1] ? c.a : c.b; wins[win] = (wins[win] || 0) + 1; }
      const top = Object.entries(wins).sort((a, b) => b[1] - a[1])[0];
      const all = S.reduce((a, { c }) => a + c.maps.length, 0);
      return { subj: fresh + "|" + Math.floor(w / 6), tag: "Mapas", crest: top[0], teams: [top[0]],
        title: pick(`${st.year}${st.sem}${w}mn`, [`${mapName(fresh)}: quem já entendeu o mapa novo`, `Como o circuito está lidando com a ${mapName(fresh)}`]),
        lead: `A ${mapName(fresh)} já soma ${games.length} mapas no semestre (${Math.round(games.length / Math.max(1, all) * 100)}% do total). Quem mais venceu nela foi a ${T(top[0])}, com ${top[1]} vitórias.`,
        body: [`As equipes ainda estão montando o jogo no mapa, e os resultados por lá variam mais que nos outros.`] };
    },
  };
  function weekFeature(st, db, w) {
    const has = (st.press || []).some(a => a.y === st.year && a.s === st.sem && a.w === w && a.kind === "pauta");
    const fk = `${st.year}-${st.sem}-f${w}`;
    if (has || st.pressDone[fk]) return;
    const S = seriesSem(st), last = st.pressDone[`${st.year}-${st.sem}-lastf`];
    const order = Object.keys(PAUTAS).sort((a, b) => hs(`${st.seedBase}|${st.year}|${st.sem}|${w}|${a}`) - hs(`${st.seedBase}|${st.year}|${st.sem}|${w}|${b}`));
    for (const pass of [0, 1]) for (const k of order) {
      if (pass === 0 && k === last) continue;
      if (k === "revelacao" && (st.pressDone[`${st.year}-${st.sem}-revN`] || 0) >= 2) continue;   // no máximo duas revelações por semestre
      const o = PAUTAS[k](st, db, w, S); if (!o) continue;
      const sk = `${st.year}-${st.sem}-p|${k}|${o.subj}`; if (st.pressDone[sk]) continue;
      // O mesmo jogador ou equipe só volta a ser assunto de pauta depois de 20 semanas.
      const who = String(o.subj).split("|")[0], aw = (st.year * 2 + st.sem - 1) * SEM + w, ps = st.pressSubj;
      if (ps[who] != null && aw - ps[who] < 20) continue;
      ps[who] = aw;
      if (k === "revelacao") { st.pressRev[o.subj] = 1; st.pressDone[`${st.year}-${st.sem}-revN`] = (st.pressDone[`${st.year}-${st.sem}-revN`] || 0) + 1; }
      st.pressDone[sk] = 1; st.pressDone[fk] = 1; st.pressDone[`${st.year}-${st.sem}-lastf`] = k;
      const { subj, ...rest } = o;
      push(st, art(st, "pauta", w, { ...rest, id: `${st.year}-${st.sem}-pauta-${w}` }));
      return;
    }
  }

  // ---------- publicação ----------
  function push(st, a) { if (!a) return; if (st.press.some(x => x.id === a.id)) return; st.press.push(a); if (st.press.length > 80) st.press.splice(0, st.press.length - 80); }
  // Fim de semana: blocos encerrados, RMRs e Major.
  function afterWeek(st, db, w) {
    for (let b = 1; b <= RU0.BLOCKS; b++) {
      const k = `${st.year}-${st.sem}-b${b}`; if (st.pressDone[k]) continue;
      const evs = st.events.filter(e => e.block === b && RU0.T(e).listed);
      if (evs.length && evs.every(e => e.status === "done")) { push(st, blockArticle(st, db, b)); st.pressDone[k] = 1; }
    }
    const rk = `${st.year}-${st.sem}-rmr`;
    if (!st.pressDone[rk]) { const rs = st.events.filter(e => RU0.isRmr(e)); if (rs.length && rs.every(e => e.status === "done")) { push(st, rmrArticle(st, db)); st.pressDone[rk] = 1; } }
    const mk = `${st.year}-${st.sem}-major`, mj = st.events.find(RU0.isMajor);
    if (!st.pressDone[mk] && mj && mj.status === "done") { push(st, majorArticle(st, db, mj)); st.pressDone[mk] = 1; }
    weekFeature(st, db, w);
    for (const k of Object.keys(st.pressDone)) if (!k.startsWith(`${st.year}-`) && !k.startsWith(`${st.year - 1}-`)) delete st.pressDone[k];
  }
  // Imprevisto antes de um evento presencial (visto negado, doença, voo): matéria só em tier 1, RMR e Major.
  function incident(st, db, e, tid, it) {
    if (!["t1", "major", "rmr", "msi"].includes(e.tier)) return;
    const who = it.out.map(P).join(" e "), sub = it.in.map(P).join(" e ");
    const where = `${e.city}${e.venue && e.venue.p ? ` (${e.venue.p.name})` : ""}`;
    const W = st.week, k = it.why;
    const title = k === "visto" ? pick(`${e.id}${tid}vt`, [`Visto negado: ${it.nick} fora do ${e.name}`, `${name(db, tid)} vai a ${e.city} sem ${it.nick}`, `Problema de visto tira ${it.nick} do ${e.name}`])
      : k === "doença" ? pick(`${e.id}${tid}dn`, [`${it.nick} fica doente e desfalca a ${name(db, tid)}`, `Desfalque de última hora na ${name(db, tid)}`])
        : pick(`${e.id}${tid}vo`, [`Voo atrasado: ${name(db, tid)} chega em cima da hora a ${e.city}`, `Correria em ${e.city}: ${name(db, tid)} quase perde a estreia`]);
    const lead = k === "visto" ? (it.early ? `${who} teve o visto negado pelo país-sede (${it.host}) e não vai ao ${e.name}, que começa na semana que vem em ${where}.` : `${who} teve o visto negado pelo país-sede (${it.host}) e está fora do ${e.name}, em ${where}.`)
      : k === "doença" ? `${who} adoeceu às vésperas do ${e.name} e não joga em ${e.city}.`
        : `O voo da ${T(tid)} atrasou e a equipe chegou a ${e.city} poucas horas antes da estreia no ${e.name}, sem tempo de treinar no local.`;
    const body = it.in.length ? [`${sub} ${it.in.length > 1 ? "entram" : "entra"} no lugar${it.bench ? ", vindo do banco" : " como stand-in"}.`, `Sem o titular, a equipe perde entrosamento durante o evento.`]
      : [`A equipe joga a estreia cansada da viagem.`];
    push(st, art(st, "imprevisto", W, { id: `${e.id}-imp-${tid}-${k}`, subj: tid, tag: "Bastidores", crest: tid, teams: [tid], title, lead, body }));
  }
  // ---------- melhores momentos ----------
  // Lances da semana (aces, clutches contra 3 ou mais, viradas grandes), com peso pelo tamanho do lance, pelo nível do
  // evento, pela fase e por acontecer no fim de um mapa apertado. No máximo um lance por jogador.
  function highlights(st, week, n = 6) {
    const out = [];
    for (const e of st.events) e.series.forEach((c, idx) => {
      if (c.wk !== week || !c.hl || quietEv(e)) return;
      const ko = c.tp === "playoffs", fin = !!c.fin;
      for (const [mi, k, who, x, sc] of c.hl) {
        let v = k === "clutch" ? (x >= 5 ? 10 : x === 4 ? 7 : 3) : k === "virada" ? (x >= 9 ? 9 : 6) : 2.5;
        if (sc && Math.max(...sc) >= 10 && Math.abs(sc[0] - sc[1]) <= 2) v += 2;
        v *= RU0.T(e).hl * (fin ? 1.6 : ko ? 1.3 : 1);
        const side = k === "virada" ? who : c.ro[0].includes(who) ? 0 : 1;
        out.push({ v, k, pid: k === "virada" ? null : who, x, sc, ev: e.id, en: e.short || e.name, idx, map: (c.maps[mi] || {}).m, final: (c.maps[mi] || {}).s,
          team: side === 0 ? c.a : c.b, opp: side === 0 ? c.b : c.a, stage: c.stage || "", po: ko });
      }
    });
    out.sort((a, b) => b.v - a.v);
    const seen = new Set(), pick = [];
    for (const h of out) { const key = h.pid || h.team; if (seen.has(key)) continue; seen.add(key); pick.push(h); if (pick.length >= n) break; }
    return pick;
  }
  // ---------- fim de semestre: balanço e panorama ----------
  // Tier 1 junta tier 1, RMR e Major (na franquia, também as ligas e a Premier Cup). Mínimo de mapas para o destaque de rating em cada nível.
  const SEM_TIERS = [["t1", "tier 1", ["t1", "rmr", "major", "liga", "msi"], 18], ["t2", "tier 2", ["t2"], 14], ["t3", "tier 3", ["t3"], 10], ["t4", "tier 4", ["t4"], 10]];
  // Fotografia do semestre que termina, tirada antes de os eventos e as estatísticas serem trocados.
  function semesterSnapshot(st, db) {
    const done = (st.events || []).filter(e => e.status === "done" && e.winner && RU0.T(e).listed);
    const major = done.find(RU0.isMajor);
    const tiers = {};
    for (const [k, label, list, minMaps] of SEM_TIERS) {
      const evs = done.filter(e => list.includes(e.tier));
      if (!evs.length) continue;
      const titles = {}; for (const e of evs) if (!RU0.T(e).feeder) titles[e.winner] = (titles[e.winner] || 0) + 1;
      // primeiro só os mapas (barato); as estatísticas só de quem chega ao mínimo
      const maps = {}; for (const e of evs) for (const pid in e.pstats || {}) maps[pid] = (maps[pid] || 0) + e.pstats[pid].maps;
      const agg = {};
      for (const e of evs) for (const pid in e.pstats || {}) {
        if (maps[pid] < minMaps || !db.players[pid]) continue;
        const x = e.pstats[pid], o = agg[pid] = agg[pid] || { pid, team: x.team, maps: maps[pid], s: E.blankStats() };
        E.addStats(o.s, x.s); o.team = x.team;
      }
      const players = Object.values(agg).map(o => ({ pid: o.pid, team: o.team, maps: o.maps, r: E.derive(o.s).rating })).sort((a, b) => b.r - a.r).slice(0, 3);
      const champs = Object.entries(titles).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n }));
      tiers[k] = { label, n: evs.filter(e => !RU0.T(e).feeder).length, champs, players };
    }
    // Quem mais subiu no VRS no semestre, entre as 30 primeiras do fim.
    const vrs = st.vrs || {}, hist = vrs.hist || {}, pts = vrs.pts || {};
    const ranked = Object.keys(pts).filter(id => db.teams[id] && !db.teams[id].disbanded).sort((a, b) => pts[b] - pts[a]);
    const climb = ranked.slice(0, 30).map(id => ({ id, d: (hist[id] || []).length >= 2 ? hist[id][hist[id].length - 1] - hist[id][0] : 0 })).sort((a, b) => b.d - a.d)[0];
    return { y: st.year, s: st.sem, major: major ? { id: major.winner, name: major.name, mvp: major.mvp && major.mvp.pid } : null,
      no1: ranked[0] ? { id: ranked[0], pts: pts[ranked[0]] } : null, climb: climb && climb.d >= 100 ? climb : null, tiers };
  }
  function semesterArticle(st, db, snap, rank) {
    if (!snap || !Object.keys(snap.tiers).length) return null;
    const { y, s, major, tiers } = snap, body = [];
    const ageOf = p => p.born ? st.year - p.born : 25;
    const champLine = t => t.champs.length ? (t.champs[0].n >= 2 ? `a ${T(t.champs[0].id)} foi quem mais ganhou, com ${t.champs[0].n} dos ${t.n} títulos.` : `cada um dos ${t.n} torneios teve um campeão diferente${t.champs.length <= 4 ? `: ${list(t.champs.map(c => T(c.id)))}` : ""}.`) : "";
    const playerLine = t => t.players.length ? `Melhores ratings: ${list(t.players.map(x => `${P(x.pid)} (${rf(x.r)}, ${x.maps} mapas${x.team ? ` pela ${T(x.team)}` : ""})`))}.` : "";
    // tier 1 em destaque
    const t1 = tiers.t1;
    if (t1) {
      const bits = [];
      if (major) bits.push(`o Major ficou com a ${T(major.id)}${major.mvp ? `, com ${P(major.mvp)} de MVP` : ""}.`);
      bits.push(champLine(t1));
      if (snap.no1) bits.push(`A ${T(snap.no1.id)} fecha o semestre em 1º no VRS, com ${snap.no1.pts} pontos.`);
      if (snap.climb) bits.push(`Quem mais subiu foi a ${T(snap.climb.id)}: ${snap.climb.d} pontos a mais que no começo do semestre.`);
      const b1 = bits.filter(Boolean); b1[0] = b1[0][0].toLowerCase() + b1[0].slice(1);
      body.push(`No tier 1, ${b1.join(" ")}`);
      if (t1.players.length) body.push(playerLine(t1));
    }
    for (const k of ["t2", "t3", "t4"]) {
      const t = tiers[k]; if (!t) continue;
      const c = champLine(t), pl = playerLine(t);
      body.push(c ? `No ${t.label}, ${c} ${pl}`.trim() : `No ${t.label}: ${pl}`);
    }
    // panorama
    const look = [];
    const v = (st.mapVotes || []).find(x => x.y === y && x.s === s);
    if (v) { const lose = v.cands.find(m => m !== v.win); look.push(`Na rotação, sai a ${mapName(v.out)} e entra a ${mapName(v.win)}, que venceu a votação das equipes contra a ${mapName(lose)} por ${v.votes[v.win]} a ${v.votes[lose]}.`); }
    if (rank && rank.length >= 3) look.push(`As favoritas pelo VRS são ${list(rank.slice(0, 3).map(id => T(id)))}.`);
    // podem surpreender: elenco bem melhor no papel do que a posição no ranking
    const ovrT = {}; for (const id of rank || []) ovrT[id] = E.teamOvr(db.teams[id], db.players);   // uma vez por equipe, não a cada comparação
    const paper = (rank || []).slice().sort((a, b) => ovrT[b] - ovrT[a]);
    const sur = paper.slice(0, 25).map(id => ({ id, p: paper.indexOf(id) + 1, r: rank.indexOf(id) + 1 })).filter(x => x.r - x.p >= 6).sort((a, b) => (b.r - b.p) - (a.r - a.p)).slice(0, 2);
    if (sur.length) look.push(`Podem surpreender ${list(sur.map(x => `a ${T(x.id)} (${x.r}ª do VRS com o ${x.p}º elenco no papel)`))}.`);
    const young = Object.values(db.players).filter(p => p.team && !p.ret && ageOf(p) <= 21 && (p.pa || 0) >= 77 && db.teams[p.team] && !db.teams[p.team].disbanded && !p.bench)
      .map(p => ({ p, o: E.ovr(p) })).filter(x => x.p.pa >= x.o + 5 && x.o >= 72)
      .sort((a, b) => b.p.pa - a.p.pa || b.o - a.o).slice(0, 3).map(x => x.p);
    if (young.length) look.push(`Entre os jogadores, quem pode surpreender: ${list(young.map(p => `${P(p.id)} (${ageOf(p)} anos, ${T(p.team)})`))}.`);
    if (!sur.length && !young.length) look.push(`Ninguém fora do topo chega com cara de surpreender.`);
    body.push(`E o próximo semestre? ${look.join(" ")}`);
    const title = major ? pick(`${y}${s}bal`, [`Balanço do ${s}º semestre de ${y}: a ${name(db, major.id)} campeã do Major`, `O ${s}º semestre de ${y} em revista`, `${name(db, major.id)} fecha o ${s}º semestre de ${y} com o Major`]) : `O ${s}º semestre de ${y} em revista`;
    const lead = `O que ficou do ${s}º semestre de ${y}, do tier 1 ao tier ${Object.keys(tiers).length >= 4 ? 4 : 3}, e o que esperar do próximo.`;
    return art(st, "semestre", 1, { title, lead, body, crest: major ? major.id : snap.no1 && snap.no1.id, teams: [major && major.id, snap.no1 && snap.no1.id].filter(Boolean), tag: "Semestre" });
  }

  // Uma pauta isolada, sem publicar (para testes e conferência).
  const pauta = (st, db, k, w) => PAUTAS[k] ? PAUTAS[k](st, db, w, seriesSem(st)) : null;
  return { afterWeek, windowArticle, semesterSnapshot, semesterArticle, yearArticles, push, analyze, incident, highlights, pauta };
})();
if (typeof module !== "undefined") module.exports = CSPress;
