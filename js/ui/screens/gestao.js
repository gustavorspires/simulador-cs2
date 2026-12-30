// Gestão: equipes geridas numa fileira, abas Elenco/Propostas/Contratar/Histórico e ações num painel lateral.
// As regras (janela, multa, região, chance) continuam no CSMarket.GM; aqui só a interface.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const GMV = { drawer: null, msg: null, sure: null, F: { status: "livre" } };
const GM_TABS = [["elenco", "Elenco"], ["academia", "Academia"], ["tecnico", "Técnico"], ["propostas", "Propostas"], ["contratar", "Contratar"], ["historico", "Histórico"]];
const GM_PAGE = 25;
const gmCtx = { news: (s, w, txt, k) => { s.news.push({ y: s.year, s: s.sem, w, text: txt, kind: k || "info" }); }, provisional: (s, x, n) => { s.prov = s.prov || {}; s.prov[x] = Math.min(16, Math.max(s.prov[x] || 0, n)); } };
// Toda ação passa por aqui: descarta a semana só preparada e usa o estado atual.
function gmAct(f) {
  if (!gmIdle()) return;
  gmPrep();
  const r = f(SS.st, SD(), gmCtx) || {};
  GMV.msg = r.msg || null; GMV.sure = null; if (r.ok) GMV.drawer = null;
  scheduleSave(); rerender();
  return r;
}
// Ações da academia (aqui e na página da equipe): o resultado aparece no toast.
window.GM_ACT = f => { const r = gmAct(f); if (r && r.msg) toast(r.msg); };
const gmTeams = st => st.gm && st.gm.teams ? Object.keys(st.gm.teams).filter(id => SD().teams[id]) : [];
const gmPend = (st, id) => ((st.gm && st.gm.inbox) || []).filter(o => o.to === id && o.status === "pendente");
function gmChips(st, cur, aba) {
  return `<div class="gm-chips">${gmTeams(st).map(id => { const n = gmPend(st, id).length; return `<a class="gm-chip${id === cur ? " on" : ""}" data-team-id="${esc(id)}" href="#/gestao/${esc(id)}${aba && aba !== "elenco" ? "?aba=" + aba : ""}">${K.team(id, { link: false })}${n ? `<span class="count">${n}</span>` : ""}</a>`; }).join("")}
    <button type="button" class="btn sm" data-gm-add>Adicionar equipe</button></div>`;
}
function gmHelp(text) { return `<details class="gm-help"><summary>Como funciona</summary><p>${text}</p></details>`; }
// Voto da equipe na rotação de mapas do fim do semestre.
function gmMapVote(st, W, t) {
  const cands = S.mapCandidates(st, st.year, st.sem); if (cands.length < 2) return "";
  const nm = id => (MAPS_ALL.find(m => m.id === id) || { name: id }).name, mine = S.myVote(st, t.id), auto = S.autoVote(st, W, t.id);
  const major = (st.events || []).find(e => CSRules.isMajor(e) && e.winner === t.id);
  return `<div class="gm-vote row"><label>Voto na rotação de mapas<select data-gm-vote="${esc(t.id)}" ${gmIdle() ? "" : "disabled"}><option value="">Automático (${esc(nm(auto))})</option>${cands.map(m => `<option value="${esc(m)}" ${m === mine ? "selected" : ""}>${esc(nm(m))}</option>`).join("")}</select></label>
    <span class="mute small">Na virada do semestre entra ${esc(nm(cands[0]))} ou ${esc(nm(cands[1]))}. Cada equipe do circuito tem um voto; a campeã do Major tem dois${major ? " (é a sua)" : ""}. No automático, a equipe vota no mapa em que vai jogar melhor.</span></div>`;
}
// ---------- abas ----------
// Técnico: o atual (demitir) e os livres que servem à equipe (contratar); procurar técnicos novos uma vez por semestre.
function gmCoach(st, W, t) {
  const CO = CSCoach, c = CO.of(W, t), idle = gmIdle(), dis = idle ? "" : "disabled", list = CO.candidates(st, W, t.id).slice(0, 25);
  const notes = x => CO.ATTRS.map(k => `<td class="n">${x.attrs[k]}</td>`).join("");
  const cur = c ? `<div class="scroll"><table class="table"><thead><tr><th>Técnico</th><th class="n">Idade</th><th class="n">Geral</th>${CO.ATTRS.map(k => `<th class="n">${esc(CO.LABEL[k].split(" ")[0])}</th>`).join("")}<th>Contrato até</th><th></th></tr></thead>
      <tbody><tr><td>${ccChip(c.country)} <a href="#/tecnico/${encodeURIComponent(c.id)}"><b>${esc(c.nick)}</b></a></td><td class="n">${CO.ageOf(st, c)}</td><td class="n ovr">${CO.ovr(c)}</td>${notes(c)}<td>${c.ct ? MK.semLabel(c.ct.end) : "—"}</td>
      <td><button type="button" class="btn sm" data-gm-cfire="${esc(c.id)}" ${dis}>${GMV.sure === "c:" + c.id ? "Confirmar demissão" : "Demitir"}</button></td></tr></tbody></table></div>`
    : `<p class="warn small">A equipe está sem técnico: joga como se tivesse um de nota 50.</p>`;
  const rows = list.map(x => `<tr><td>${ccChip(x.country)} <a href="#/tecnico/${encodeURIComponent(x.id)}"><b>${esc(x.nick)}</b></a> <span class="mute small">${x.src === "ex" ? "ex-jogador" : "nunca jogou"}</span></td><td class="n">${CO.ageOf(st, x)}</td><td class="n ovr">${CO.ovr(x)}</td>${notes(x)}<td><button type="button" class="btn sm primary" data-gm-chire="${esc(x.id)}" ${dis}>Contratar</button></td></tr>`).join("");
  return `<h3 class="sub-h">Técnico atual</h3>${cur}
    <h3 class="sub-h">Livres que servem à equipe</h3>${rows ? `<div class="scroll"><table class="table"><thead><tr><th>Técnico</th><th class="n">Idade</th><th class="n">Geral</th>${CO.ATTRS.map(k => `<th class="n">${esc(CO.LABEL[k].split(" ")[0])}</th>`).join("")}<th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="mute">Nenhum técnico livre serve à equipe agora.</p>'}
    <div class="row"><button type="button" class="btn" data-gm-cscout ${dis || (t.coachScout === MK.si(st) ? "disabled" : "")}>Procurar técnicos novos</button></div>
    ${gmHelp("Preparação e Leitura de jogo mudam a força nos mapas (o melhor técnico vale uns 2 pontos percentuais por mapa a mais que um médio). Leitura também diminui o prejuízo quando o meta não favorece o estilo da equipe; Gestão acelera o entrosamento e segura a acomodação de quem ganha muito; Formação faz os jogadores de até 23 anos evoluírem mais. A nacionalidade segue a época: com o mercado fechado, só técnicos do país da equipe. Procurar técnicos novos traz três nomes, uma vez por semestre.")}`;
}
function gmRoster(st, W, t) {
  const Sx = MK.si(st);
  const row = (pid, starter) => { const p = W.players[pid]; if (!p) return ""; const left = p.ct ? p.ct.end - Sx + 1 : 0;
    return `<tr data-gm-player="${esc(pid)}" tabindex="0"><td>${ccChip(p.country)} ${K.player(pid)}${p.igl ? ' <span class="chip">IGL</span>' : ""}${K.dp(p.ct && p.ct.dp)}${starter ? "" : ' <span class="chip">banco</span>'}${p.sale ? ' <span class="chip warn">à venda</span>' : ""}${p.loan ? ` <span class="chip" title="Emprestado da ${esc((W.teams[p.loan.from] || {}).name || "")} até ${MK.semLabel(p.loan.until)}">emprestado</span>` : ""}</td><td>${esc(p.role)}${p.roleAdapt ? ' <span class="chip" title="Adaptando-se à função nova">adaptação</span>' : ""}<div class="mute small">${esc(p.style || "")}</div></td><td class="n">${E.ovr(p)}</td><td>${moraleHtml(p)}</td><td class="n">${ageOf(p)}</td><td class="n">${p.ct ? fmt$(p.ct.sal) : "—"}</td><td class="${left <= 1 ? "warn" : ""}">${p.ct ? `${MK.semLabel(p.ct.end)} (${left} sem.)${left <= 1 && p.ct ? '<span class="gm-only-m"> · renovar</span>' : ""}` : "—"}${p.wantsOut ? ' <span class="chip warn">quer sair</span>' : ""}</td><td class="gm-act"><button type="button" class="btn sm">Abrir</button></td></tr>`; };
  return `<div class="scroll"><table class="table gm-roster sticky1"><thead><tr><th>Jogador</th><th>Função e estilo</th><th class="n">OVR</th><th>Moral</th><th class="n">Idade</th><th class="n">Salário/sem.</th><th>Contrato até</th><th class="gm-act"></th></tr></thead>
    <tbody>${t.players.map(x => row(x, true)).join("")}${(t.bench || []).map(x => row(x, false)).join("")}</tbody></table></div>
    ${t.players.some(x => W.players[x] && W.players[x].igl) ? "" : '<p class="warn small">Nenhum titular é IGL. Sem IGL a equipe rende bem menos: clique num jogador e use "Tornar IGL", ou contrate um.</p>'}
    <p class="mute small">Clique num jogador para renovar, dispensar, nomear IGL, mandar para o banco ou transferir para outra equipe gerida.</p>
    ${gmHelp("Moral: sobe com vaga de titular, salário justo, vitórias e títulos; cai no banco, com salário abaixo do mercado e em fase ruim. Abaixo de 30 o jogador rende até 2 pontos a menos e, depois de 4 semanas assim, pede para sair (sai mais barato e recusa renovar). Acima de 80 rende até 1 ponto a mais. A renovação abre no último ano de contrato. Contrato que acaba sem renovação: o jogador sai livre na virada do semestre. Dispensar custa 30% do salário que falta pagar. Equipe gerida: a IA não contrata, não vende, não renova e não dá disband por ela; se faltar titular no começo de uma semana, o sistema sobe alguém do banco.")}`;
}
function gmOffers(st, W, id) {
  const inbox = ((st.gm && st.gm.inbox) || []).filter(o => o.to === id).slice().reverse(), pend = inbox.filter(o => o.status === "pendente"), old = inbox.filter(o => o.status !== "pendente").slice(0, 20), idle = gmIdle();
  return `${pend.length ? `<div class="scroll"><table class="table gm-offers"><thead><tr><th>De</th><th>Jogador</th><th class="n">Oferta</th><th class="n">Multa</th><th>Interesse do jogador</th><th>Resposta</th></tr></thead><tbody>${pend.map(o => { const p = W.players[o.pid];
      return `<tr><td>${K.team(o.from)}</td><td>${K.player(o.pid)} <span class="mute">${p ? esc(p.role) + " · " + E.ovr(p) : ""}</span></td><td class="n"><b>${fmt$(o.fee)}</b></td><td class="n">${p && p.ct ? fmt$(MK.clause(st, p)) : "—"}</td><td>${esc(o.interest || "")}</td>
        <td><div class="row gm-resp"><button type="button" class="btn sm primary" data-gm-acc="${esc(o.id)}" ${idle ? "" : "disabled"}>Aceitar</button><button type="button" class="btn sm" data-gm-rej="${esc(o.id)}" ${idle ? "" : "disabled"}>Recusar</button><input type="number" data-gm-cv="${esc(o.id)}" value="${Math.round(o.fee * 1.25)}" step="10000" aria-label="Valor da contraproposta"><button type="button" class="btn sm" data-gm-ctr="${esc(o.id)}" ${idle ? "" : "disabled"}>Contraproposta</button></div></td></tr>`; }).join("")}</tbody></table></div>` : K.empty("Nenhuma proposta em aberto.")}
    ${old.length ? `<h3 class="sub-h">Anteriores</h3><ul class="gm-log">${old.map(o => `<li><span class="mute">${o.y} · ${o.s}º sem.</span> ${esc(W.teams[o.from] ? W.teams[o.from].name : o.from)} por ${esc(W.players[o.pid] ? W.players[o.pid].nick : o.pid)}: ${fmt$(o.fee)} · ${esc(o.status)}</li>`).join("")}</ul>` : ""}
    ${gmHelp("As propostas chegam quando a janela abre, no fim do Major. Equipes da IA vão atrás de quem melhora o time delas, respeitando a trava de região e o perfil de contratação. Aceitar fecha o acordo entre os clubes, mas o jogador ainda decide se vai.")}`;
}
const gmSubOpts = (reg, cur) => `<option value="">todas</option>${MK.subsOf(reg).map(x => `<option ${x === cur ? "selected" : ""}>${esc(x)}</option>`).join("")}`;
function gmFilters() {
  const F = GMV.F, opt = (v, l, cur) => `<option value="${v}" ${String(cur ?? "") === String(v) ? "selected" : ""}>${l}</option>`;
  const mob = typeof matchMedia !== "undefined" && matchMedia("(max-width:700px)").matches;
  return `<details class="gm-fbox" ${mob ? "" : "open"}><summary class="btn">Filtros</summary><form class="gm-filters" onsubmit="return false">
    <label>Nome<input id="gmf-q" value="${esc(F.q || "")}"></label>
    <label>Substituto para<select id="gmf-rep">${opt("", "ninguém", F.replace)}${(GMV.starters || []).map(([pid, nick, ovr]) => opt(pid, `${nick} (OVR ${ovr})`, F.replace)).join("")}</select></label>
    <label>Situação<select id="gmf-status">${opt("", "todos", F.status)}${opt("livre", "livres", F.status)}${opt("contratado", "com contrato", F.status)}${SS.st && CSAcademy.on(SS.st) ? opt("semacad", "Jovens sem academia", F.status) : ""}</select></label>
    <label>Função<select id="gmf-role">${opt("", "todas", F.role)}${ROLES_G.map(r => opt(r, r, F.role)).join("")}</select></label>
    <label>IGL<select id="gmf-igl">${opt("", "tanto faz", F.igl ? "1" : "")}${opt("1", "só IGL", F.igl ? "1" : "")}</select></label>
    <label>Região<select id="gmf-region">${opt("", "todas", F.region)}${S.REGIONS.map(r => opt(r, r, F.region)).join("")}</select></label>
    <label>Sub-região<select id="gmf-sub">${gmSubOpts(F.region, F.sub)}</select></label>
    <label>País<input id="gmf-country" value="${esc(F.country || "")}" placeholder="BR"></label>
    <div class="two"><label>Idade mín.<input type="number" id="gmf-amin" value="${F.ageMin || ""}"></label><label>Idade máx.<input type="number" id="gmf-amax" value="${F.ageMax || ""}"></label></div>
    <div class="two"><label>OVR mín.<input type="number" id="gmf-ovr" value="${F.ovrMin || ""}"></label><label>OVR máx.<input type="number" id="gmf-ovrx" value="${F.ovrMax || ""}"></label></div>
    <label>Potencial mín.<select id="gmf-pot">${opt("", "qualquer", F.potMin)}${[[95, "5 estrelas"], [91, "4,5 ou mais"], [87, "4 ou mais"], [83, "3,5 ou mais"], [79, "3 ou mais"], [75, "2,5 ou mais"]].map(([v, l]) => opt(v, l, F.potMin)).join("")}</select></label>
    <label>Contrato<select id="gmf-ct">${opt("", "qualquer", F.ctLeft)}${opt(1, "acaba neste semestre", F.ctLeft)}${opt(2, "acaba em até 1 ano", F.ctLeft)}</select></label>
    <label>Transferência máx.<input type="number" id="gmf-fee" value="${F.feeMax || ""}" step="10000"></label>
    <button type="button" class="btn primary" id="gmf-go">Filtrar</button></form></details>`;
}
function gmMarket(st, W, id, page) {
  GMV.starters = W.teams[id].players.map(pid => W.players[pid]).filter(Boolean).map(p => [p.id, p.nick, E.ovr(p)]);
  if (GMV.F.replace && !W.teams[id].players.includes(GMV.F.replace)) GMV.F.replace = "";
  const res = GM.filter(st, W, id, GMV.F), pages = Math.max(1, Math.ceil(res.length / GM_PAGE)), pg = Math.min(Math.max(1, page || 1), pages), idle = gmIdle();
  const rows = res.slice((pg - 1) * GM_PAGE, pg * GM_PAGE).map(x => `<tr><td>${ccChip(x.country)} ${K.player(x.pid)}${x.igl ? ' <span class="chip">IGL</span>' : ""}</td><td>${x.team ? `${K.team(x.team, { short: true })}${x.bench ? " banco" : ""}` : x.acad ? `${K.team(x.acad, { short: true })} academia` : '<span class="mute">livre</span>'}</td><td>${esc(x.role)}</td><td class="n">${x.age}</td><td class="n"><b>${x.ovr}</b></td><td>${K.stars(MK.potStars(x.pa))}</td><td class="n">${x.no ? "—" : fmt$(x.sal)}${K.dp(x.dp && !x.no, "offer")}</td><td class="n">${x.no ? "—" : `${x.len} <span class="mute small">(${x.lenMin}–${x.lenMax})</span>`}</td><td class="n">${x.team || x.acad ? fmt$(x.fee) : "—"}</td><td>${x.no ? `<span class="mute small">${esc(x.noWhy)}</span>` : "negocia"}</td>
    <td>${x.blocked ? `<span class="mute small">${esc(x.blocked)}</span>` : `<button type="button" class="btn sm" data-gm-propose="${esc(x.pid)}" ${idle ? "" : "disabled"}>Propor</button>`}</td></tr>`).join("");
  return `<div class="gm-market">${gmFilters()}<div class="gm-results"><p class="mute small">${res.length} jogador${res.length === 1 ? "" : "es"}, do maior OVR para o menor.</p>
    <div class="scroll"><table class="table gm-res sticky1"><thead><tr><th>Jogador</th><th>Equipe</th><th>Função</th><th class="n">Idade</th><th class="n">OVR</th><th>Potencial</th><th class="n">Pede/sem.</th><th class="n">Semestres</th><th class="n">Transf.</th><th>Interesse</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="10" class="mute">Ninguém nesse filtro.</td></tr>`}</tbody></table></div>
    ${K.pager(pg, pages, "data-gm-page")}
    ${gmHelp('O potencial vai de meia a 5 estrelas e mostra até onde o jogador pode chegar. "Pede" é o salário que o jogador espera nesta equipe; "Transf." é o que o clube pede (o dobro se ele ainda não jogou um semestre inteiro pela equipe); "Semestres" é o contrato que ele quer, com a faixa que aceita entre parênteses; pagar o que ele pede, nesse tamanho, fecha na hora. Cada semestre fora do preferido custa 7% a mais. Durante o semestre só dá para contratar agentes livres e mexer no banco; compras de quem tem contrato só na janela. A nova geração de jovens e as aposentadorias saem quando a janela abre, então as equipes geridas têm a primeira chance com as promessas: a IA só aposta nelas na virada.')}</div></div>`;
}
function gmLog(st, id) {
  const log = ((st.mkt && st.mkt.feed) || []).filter(x => (x.teams || []).includes(id) && x.k === "gestor").slice(-40).reverse();
  return log.length ? `<ul class="gm-log">${log.map(x => `<li><span class="mute">${x.y} · ${x.s}º sem · semana ${x.w}</span> ${esc(x.txt)}</li>`).join("")}</ul>` : K.empty("Nenhuma ação da gestão ainda.");
}
// ---------- painéis laterais ----------
function gmDrawer(st, W, id) {
  const d = GMV.drawer; if (!d) return "";
  const idle = gmIdle(), dis = idle ? "" : "disabled", t = W.teams[id];
  if (d.kind === "add") {
    const all = st.teams.filter(x => W.teams[x] && !(st.gm && st.gm.teams[x])).sort((a, b) => W.teams[a].name.localeCompare(W.teams[b].name));
    return K.drawer("Adicionar equipe gerida", `<div class="form"><label>Equipe<select id="gm-add-t">${all.map(x => `<option value="${esc(x)}">${esc(W.teams[x].name)}</option>`).join("")}</select></label>
      <label>Gestor<input id="gm-add-w" placeholder="nome no Discord"></label><button type="button" class="btn primary" id="gm-add-go" ${dis}>Adicionar</button>
      <p class="mute small">A IA deixa de mexer no elenco dessa equipe.</p></div>`);
  }
  if (d.kind === "player") {
    const p = W.players[d.pid]; if (!p) return "";
    const starter = t.players.includes(d.pid), Sx = MK.si(st), canRenew = p.ct && !p.loan && p.ct.end - Sx <= 1, others = gmTeams(st).filter(x => x !== id), win = GM.inWindow(st);
    return K.drawer(p.nick, `<p class="mute">${esc(p.role)} · OVR ${E.ovr(p)} · ${ageOf(p)} anos${p.ct ? ` · ${fmt$(p.ct.sal)}/sem. até ${MK.semLabel(p.ct.end)}` : ""}</p>
      <section class="dsec"><h4>${starter ? "Mandar para o banco" : "Subir para os titulares"}</h4>${starter ? `<button type="button" class="btn" data-gm-bench="${esc(d.pid)}" ${dis}>Mandar para o banco</button>` : `<label>No lugar de<select id="gm-swap-out">${t.players.length < 5 ? '<option value="">vaga aberta</option>' : ""}${t.players.map(x => `<option value="${esc(x)}">${esc(W.players[x].nick)}</option>`).join("")}</select></label><button type="button" class="btn" data-gm-up="${esc(d.pid)}" ${dis}>Subir</button>`}</section>
      ${st.fr && !p.loan ? `<section class="dsec"><h4>Venda</h4><button type="button" class="btn" data-gm-sell="${esc(d.pid)}" ${dis}>${p.sale ? "Tirar da venda" : "Pôr à venda"}</button><p class="mute small">Equipes da IA interessadas fazem propostas 10% abaixo do valor: na hora, se a janela estiver aberta, ou quando ela abrir. Pode ser que ninguém queira.</p></section>` : ""}
      ${p.loan ? `<section class="dsec"><h4>Renovar</h4><p class="mute small">Emprestado: renove quando ele voltar do empréstimo.</p></section>` : ""}<section class="dsec"><h4>Renovar</h4>${canRenew ? (() => { const T = GM.renewTerms(SS.st, W, id, d.pid), c = GMV.rctr && GMV.rctr.pid === d.pid ? GMV.rctr : null; return T.no ? `<p class="mute small">${esc(p.nick)} ${esc(T.why)}.</p>` : `<p class="small">Pede <b>${fmt$(c ? c.sal : T.sal)}</b> por semestre e quer <b>${T.len} semestres</b>; aceita de ${T.lenMin} a ${T.lenMax}.</p><div class="two"><label>Salário por semestre<input type="number" id="gm-r-sal" value="${c ? c.sal : T.sal}" step="500"></label><label>Semestres<input type="number" id="gm-r-len" value="${c ? c.len : T.len}" min="1" max="10"></label></div><button type="button" class="btn" data-gm-renew="${esc(d.pid)}" ${dis}>Renovar</button>`; })() : '<p class="mute small">A renovação abre no último ano de contrato.</p>'}</section>
      ${others.length ? `<section class="dsec"><h4>Transferir para outra equipe gerida</h4><label>Para<select id="gm-t-to">${others.map(x => `<option value="${esc(x)}">${esc(W.teams[x].name)}</option>`).join("")}</select></label><div class="two"><label>Valor<input type="number" id="gm-t-fee" value="0" step="10000"></label><label>Salário<input type="number" id="gm-t-sal" placeholder="automático"></label></div><label>Semestres<input type="number" id="gm-t-len" value="2" min="1" max="10"></label><button type="button" class="btn" data-gm-transfer="${esc(d.pid)}" ${idle && win ? "" : "disabled"}>Transferir</button>${win ? "" : '<p class="mute small">Só na janela entre semestres.</p>'}</section>` : ""}
      <section class="dsec"><h4>Função</h4><div class="two"><label>Nova função<select id="gm-role">${MK.ROLES.filter(r => r !== p.role).map(r => `<option value="${r}">${r} (OVR ${E.ovr({ ...p, role: r })})</option>`).join("")}</select></label><div style="align-self:end"><button type="button" class="btn" data-gm-role="${esc(d.pid)}" ${dis}>Trocar função</button></div></div><p class="mute small">Hoje: ${esc(p.role)}, OVR ${E.ovr(p)}${p.role0 ? ` (de origem ${esc(p.role0)})` : ""}${p.roleAdapt ? ` · em adaptação, mais ${p.roleAdapt} semana${p.roleAdapt > 1 ? "s" : ""}` : ""}. Depois da troca são 6 semanas de adaptação, com a equipe rendendo um pouco menos.</p></section>
      <section class="dsec"><h4>IGL</h4>${p.igl ? '<p class="mute small">É quem faz a call da equipe.</p>' : `<button type="button" class="btn" data-gm-igl="${esc(d.pid)}" ${dis}>Tornar IGL</button><p class="mute small">Liderança ${p.attrs.leadership}. Quem é IGL hoje perde a função. Sem IGL a equipe rende bem menos; com um IGL de liderança baixa, rende um pouco menos.</p>`}</section>
      ${!starter && !p.loan && win ? `<section class="dsec"><h4>Emprestar</h4><button type="button" class="btn" data-gm-lend="${esc(d.pid)}" ${dis}>Emprestar por um semestre</button><p class="mute small">Vai para a equipe da IA a quem ele mais serve, de preferência da mesma região, e volta na virada seguinte.</p></section>` : ""}
      ${p.loan && p.loan.to === id ? `<section class="dsec"><h4>Empréstimo</h4><p class="mute small">Emprestado da ${esc((W.teams[p.loan.from] || {}).name || "outra equipe")} até o fim de ${MK.semLabel(p.loan.until)}.</p><button type="button" class="btn" data-gm-release="${esc(d.pid)}" ${dis}>${GMV.sure === d.pid ? "Confirmar devolução" : "Devolver agora"}</button></section>` : `<section class="dsec"><h4>Dispensar</h4><button type="button" class="btn" data-gm-release="${esc(d.pid)}" ${dis}>${GMV.sure === d.pid ? "Confirmar dispensa" : "Dispensar"}</button><p class="mute small">Custa 30% do salário que falta pagar.</p></section>`}`);
  }
  if (d.kind === "offer") {
    const x = GM.filter(st, W, id, { q: W.players[d.pid] ? W.players[d.pid].nick : "" }).find(y => y.pid === d.pid); if (!x) return "";
    return K.drawer(`Proposta para ${x.nick || W.players[d.pid].nick}`, `<p class="mute">${esc(x.role)} · OVR ${x.ovr} · ${x.team ? `${esc(W.teams[x.team].name)}${x.bench ? " (banco)" : ""}` : x.acad ? `academia da ${esc(W.teams[x.acad].name)}` : "agente livre"}</p>
      <p>${x.no ? `<b>${esc(x.nick)} ${esc(x.noWhy)}.</b>` : `Pede <b>${fmt$(GMV.pctr && GMV.pctr.pid === d.pid ? GMV.pctr.sal : x.sal)}</b> por semestre${GMV.pctr && GMV.pctr.pid === d.pid ? ` (contraproposta para ${GMV.pctr.len} semestres)` : ""} e quer <b>${x.len} semestres</b>; aceita de ${x.lenMin} a ${x.lenMax}. Pagar o pedido no tamanho que ele quer fecha na hora; cada semestre fora disso custa 7% a mais.`}</p>
      <div class="form"><div class="two"><label>Salário por semestre<input type="number" id="gm-o-sal" value="${GMV.pctr && GMV.pctr.pid === d.pid ? GMV.pctr.sal : x.sal}" step="500"></label><label>Semestres<input type="number" id="gm-o-len" value="${GMV.pctr && GMV.pctr.pid === d.pid ? GMV.pctr.len : x.len}" min="1" max="10"></label></div>
      ${x.team || x.acad ? `<label>Transferência<input type="number" id="gm-o-fee" value="${GMV.ctr && GMV.ctr.pid === d.pid ? GMV.ctr.fee : x.fee}" step="1000"></label>` : ""}
      <div class="row"><button type="button" class="btn primary" data-gm-send="${esc(d.pid)}" ${dis}>Enviar proposta</button>${x.team && x.clause ? `<button type="button" class="btn" data-gm-clause="${esc(d.pid)}" ${dis}>Pagar multa (${fmt$(x.clause)})</button>` : ""}</div>
      <p class="mute small">Pode gastar: ${fmt$(MK.spendable(SS.st, W, t))} (caixa ${fmt$(t.budget || 0)}, com salários e estrutura do semestre reservados). O jogador decide pelo salário, pelo nível da equipe e por mudar de região ou de idioma. O clube responde com uma contraproposta que cede conforme a sua oferta sobe. Dá para negociar quantas vezes quiser: a mesma proposta tem sempre a mesma resposta, e quem recusou aceita quando a proposta melhora.</p></div>
      ${x.team && GM.inWindow(st) ? `<section class="dsec"><h4>Pedir emprestado</h4><label>Taxa do empréstimo<input type="number" id="gm-l-fee" value="${GMV.lctr && GMV.lctr.pid === d.pid ? GMV.lctr.fee : 0}" step="1000"></label><button type="button" class="btn" data-gm-loan="${esc(d.pid)}" ${dis}>Pedir emprestado por um semestre</button><p class="mute small">Ele joga o próximo semestre pela ${esc(t.name)}, que paga o salário inteiro, e volta na virada seguinte. Reserva sai barato; titular só se o clube tiver reserva, e custa caro.</p></section>` : ""}`);
  }
  return "";
}
// ---------- tela ----------
function renderGestao(el, q) {
  showSection("v-page"); const st = SS.st;
  if (!st) { el.innerHTML = `<h1>Gestão</h1>${K.empty("Comece uma temporada para gerir equipes.", '<a class="btn primary" href="#/inicio">Ir para o início</a>')}`; return; }
  const W = SD(), teams = gmTeams(st), want = GM_TABS.some(t => t[0] === q.aba) ? q.aba : "elenco";
  const acad = !!(st && CSAcademy.on(st) && q.id && W.teams[q.id] && W.teams[q.id].acad), aba = want === "academia" && !acad && q.id ? "elenco" : want;
  if (!q.id && teams.length) { history.replaceState(null, "", `#/gestao/${teams[0]}${aba !== "elenco" ? "?aba=" + aba : ""}`); return route(); }
  const id = teams.includes(q.id) ? q.id : null;
  if (!id) {
    el.innerHTML = `<div class="page-h"><h1>Gestão</h1><p class="mute">Equipes geridas por pessoas: a IA não mexe no elenco delas.</p></div>${gmChips(st, null, aba)}
      ${K.empty("Nenhuma equipe gerida ainda. Adicione as equipes do RP para controlar elenco, propostas e contratações.", '<button type="button" class="btn primary" data-gm-add>Adicionar equipe</button>')}${gmDrawer(st, W, null)}`;
    return;
  }
  const t = W.teams[id], g = st.gm.teams[id], pay = MK.payroll(W, t), rank = S.rankBoard(st, W).indexOf(id) + 1, win = GM.inWindow(st), idle = gmIdle();
  const kpis = [[fmt$(t.budget || 0), "caixa"], [fmt$(MK.spendable(st, W, t)), "pode gastar na janela"], [fmt$(MK.reserveOf(st, W, t)), "reservado para salários e estrutura"], [fmt$(pay), "folha por semestre"], ...K.cap(st, W, t), [`${rank}º`, "ranking"], [Math.round(CSChem.chem(W, t)), "entrosamento"], [`${t.players.length} + ${(t.bench || []).length}`, `titulares + banco (máx. ${MK.benchMax(st)})`], [esc(t.home || t.region), "região"]];
  const body = aba === "academia" ? acadTable(st, W, t, { actions: true }) : aba === "elenco" ? gmRoster(st, W, t) + gmMapVote(st, W, t) : aba === "tecnico" ? gmCoach(st, W, t) : aba === "propostas" ? gmOffers(st, W, id) : aba === "contratar" ? gmMarket(st, W, id, +q.p) : gmLog(st, id);
  const tabs = GM_TABS.filter(([k]) => k !== "academia" || acad).map(([k, l]) => [k, k === "propostas" && gmPend(st, id).length ? `${l} (${gmPend(st, id).length})` : l]);
  el.innerHTML = `<div class="page-h"><h1>Gestão</h1></div>${gmChips(st, id, aba)}
    <div class="gm-head"><div class="gm-title">${K.team(id, { link: true })}<span class="mute">gestor: ${esc(g.who || "—")}</span><span class="chip${win ? " major" : ""}">${win ? "Janela aberta" : "Janela fechada: só livres e banco"}</span><button type="button" class="btn sm ghost" data-gm-del="${esc(id)}" ${idle ? "" : "disabled"}>Devolver para a IA</button></div>
      <div class="kpis">${kpis.map(([v, l]) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`).join("")}</div></div>
    ${idle ? "" : isSimBusy() || SS.busy ? `<div class="gm-busy"><p>Simulando… As ações da gestão voltam quando a simulação terminar.</p></div>` : `<div class="gm-busy"><p>Há uma semana em andamento. As ações da gestão valem entre semanas.</p><button type="button" class="btn primary" data-gm-finish>Terminar a semana</button></div>`}
    ${GMV.msg ? `<p class="gm-msg">${esc(GMV.msg)}</p>` : ""}
    ${K.tabs(tabs, aba, "data-gm-tab")}<div class="gm-body">${body}</div>${gmDrawer(st, W, id)}`;
}
function gmReadFilter() {
  const v = s => { const e = $(s); return e ? e.value : ""; }, num = s => v(s) === "" ? undefined : +v(s);
  GMV.F = { q: v("#gmf-q").trim() || undefined, status: v("#gmf-status") || undefined, role: v("#gmf-role") || undefined, igl: v("#gmf-igl") === "1" || undefined, region: v("#gmf-region") || undefined, sub: v("#gmf-sub") || undefined, country: v("#gmf-country").trim() || undefined,
    ageMin: num("#gmf-amin"), ageMax: num("#gmf-amax"), ovrMin: num("#gmf-ovr"), replace: v("#gmf-rep") || undefined, ovrMax: num("#gmf-ovrx"), potMin: num("#gmf-pot"), ctLeft: num("#gmf-ct"), feeMax: num("#gmf-fee") };
}
const GES_CLICK1 = (ev => {
  const t = ev.target; if (!t.closest || currentRoute().section !== "gestao" || !t.closest("#v-page")) return;
  const r = currentRoute(), id = r.params.id, num = s => { const e = $(s); return !e || e.value === "" ? undefined : +e.value; };
  const on = sel => t.closest(sel);
  if (on("[data-drawer-close]")) { GMV.drawer = null; GMV.sure = null; return rerender(); }
  if (on("[data-gm-add]")) { GMV.drawer = { kind: "add" }; return rerender(); }
  if (on("#gm-add-go")) { const tid = $("#gm-add-t").value, who = $("#gm-add-w").value.trim() || "Gestor"; if (!tid) return; return gmAct((st, W) => { GM.setTeam(st, W, tid, who, true); setTimeout(() => navigate(`/gestao/${tid}`), 0); return { ok: true, msg: `${W.teams[tid].name} agora é gerida por ${who}.` }; }); }
  const tb = on("[data-gm-tab]"); if (tb) { GMV.drawer = null; return navigate(`/gestao/${id}${tb.dataset.gmTab === "elenco" ? "" : "?aba=" + tb.dataset.gmTab}`); }
  const pgb = on("[data-gm-page]"); if (pgb && !pgb.disabled) return navigate(`/gestao/${id}?aba=contratar&p=${pgb.dataset.gmPage}`);
  if (on("#gmf-go")) { gmReadFilter(); return navigate(`/gestao/${id}?aba=contratar`); }
  if (on("[data-gm-finish]")) return runWeeks(1);
  const del = on("[data-gm-del]"); if (del) return gmAct((st, W) => { GM.setTeam(st, W, del.dataset.gmDel, null, false); setTimeout(() => navigate("/gestao"), 0); return { ok: true, msg: `${W.teams[del.dataset.gmDel].name} volta para a IA.` }; });
  const row = on("tr[data-gm-player]"); if (row && !on("a")) { GMV.drawer = { kind: "player", pid: row.dataset.gmPlayer }; GMV.sure = null; return rerender(); }
  const pr = on("[data-gm-propose]"); if (pr) { GMV.drawer = { kind: "offer", pid: pr.dataset.gmPropose }; return rerender(); }
  const b = sel => { const x = on(sel); return x && !x.disabled ? x : null; };
  let x;
  if ((x = b("[data-ac-up],[data-ac-rel],[data-ac-pull]"))) return acadClick(x, id);
  if ((x = b("[data-gm-cfire]"))) { const k = "c:" + x.dataset.gmCfire; if (GMV.sure !== k) { GMV.sure = k; return rerender(); } return gmAct((st, W) => CSCoach.gmFire(st, W, id, gmCtx)); }
  if ((x = b("[data-gm-chire]"))) return gmAct((st, W) => CSCoach.gmHire(st, W, id, x.dataset.gmChire, gmCtx));
  if ((x = b("[data-gm-cscout]"))) return gmAct((st, W) => CSCoach.scout(st, W, id));
  if ((x = b("[data-gm-sell]"))) { const pid = x.dataset.gmSell; return gmAct((st, W) => GM.sell(st, W, id, pid, !W.players[pid].sale, gmCtx)); }
  if ((x = b("[data-gm-bench]"))) return gmAct((st, W) => GM.swap(st, W, id, x.dataset.gmBench, null, gmCtx));
  if ((x = b("[data-gm-up]"))) { const out = $("#gm-swap-out") ? $("#gm-swap-out").value || null : null; return gmAct((st, W) => GM.swap(st, W, id, out, x.dataset.gmUp, gmCtx)); }
  if ((x = b("[data-gm-role]"))) { const role = $("#gm-role").value; return gmAct((st, W) => GM.setRole(st, W, id, x.dataset.gmRole, role, gmCtx)); }
  if ((x = b("[data-gm-igl]"))) return gmAct((st, W) => GM.setIgl(st, W, id, x.dataset.gmIgl, gmCtx));
  if ((x = b("[data-gm-renew]"))) { const o = { sal: num("#gm-r-sal"), len: num("#gm-r-len") }, pid = x.dataset.gmRenew; return gmAct((st, W) => { const r = GM.renew(st, W, id, pid, o, gmCtx); GMV.rctr = r.counterSal ? { pid, sal: r.counterSal, len: o.len } : null; return r; }); }
  if ((x = b("[data-gm-release]"))) { if (GMV.sure !== x.dataset.gmRelease) { GMV.sure = x.dataset.gmRelease; return rerender(); } return gmAct((st, W) => GM.release(st, W, id, x.dataset.gmRelease, gmCtx)); }
  if ((x = b("[data-gm-transfer]"))) { const to = $("#gm-t-to").value, fee = num("#gm-t-fee") || 0, sal = num("#gm-t-sal"), len = num("#gm-t-len") || 2; return gmAct((st, W) => GM.transfer(st, W, id, to, x.dataset.gmTransfer, fee, sal, len, gmCtx)); }
  if ((x = b("[data-gm-send]"))) { const o = { sal: num("#gm-o-sal"), len: num("#gm-o-len"), fee: num("#gm-o-fee") }, pid = x.dataset.gmSend; return gmAct((st, W) => { const r = GM.offer(st, W, id, pid, o, gmCtx); GMV.ctr = r.counter ? { pid, fee: r.counter } : (GMV.ctr && GMV.ctr.pid === pid && o.fee ? { pid, fee: o.fee } : null); GMV.pctr = r.counterSal ? { pid, sal: r.counterSal, len: o.len } : null; return r; }); }
  if ((x = b("[data-gm-loan]"))) { const fee = num("#gm-l-fee") || 0, pid = x.dataset.gmLoan; return gmAct((st, W) => { const r = GM.loan(st, W, id, pid, { fee }, gmCtx); GMV.lctr = r.counter ? { pid, fee: r.counter } : null; return r; }); }
  if ((x = b("[data-gm-lend]"))) return gmAct((st, W) => GM.lendOut(st, W, id, x.dataset.gmLend, gmCtx));
  if ((x = b("[data-gm-clause]"))) { const o = { sal: num("#gm-o-sal"), len: num("#gm-o-len"), clause: true }; return gmAct((st, W) => GM.offer(st, W, id, x.dataset.gmClause, o, gmCtx)); }
  if ((x = b("[data-gm-acc]"))) return gmAct((st, W) => GM.respond(st, W, x.dataset.gmAcc, "aceitar", null, gmCtx));
  if ((x = b("[data-gm-rej]"))) return gmAct((st, W) => GM.respond(st, W, x.dataset.gmRej, "recusar", null, gmCtx));
  if ((x = b("[data-gm-ctr]"))) { const v = +$(`[data-gm-cv="${CSS.escape(x.dataset.gmCtr)}"]`).value; return gmAct((st, W) => GM.respond(st, W, x.dataset.gmCtr, "contra", v, gmCtx)); }
});
const GES_CHANGE2 = (ev => {
  if (ev.target.id === "gmf-region") { const s = $("#gmf-sub"); if (s) s.innerHTML = gmSubOpts(ev.target.value); return; }
  const v = ev.target.closest && ev.target.closest("[data-gm-vote]"); if (!v) return;
  const tid = v.dataset.gmVote, map = v.value || null;
  gmAct((st, W) => S.setMapVote(st, W, tid, map));
});
const GES_KEYDOWN3 = (ev => { if (ev.key === "Enter" && ev.target.matches && ev.target.matches("tr[data-gm-player]")) ev.target.click(); if (ev.key === "Escape" && GMV.drawer) { GMV.drawer = null; rerender(); } });
const GES_ON = { click: GES_CLICK1, change: GES_CHANGE2, keydown: GES_KEYDOWN3 };
defineView("/gestao", renderGestao, { title: "Gestão", section: "gestao", on: GES_ON });
defineView("/gestao/:id", renderGestao, { title: "Gestão", section: "gestao", on: GES_ON });
})();
