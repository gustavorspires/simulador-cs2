// Kit de HTML da interface nova. Tudo devolve string já escapada. Namespace K para não colidir com os helpers antigos.
const K = (() => {
  const inkOn = hex => { const h = String(hex || "#888888").replace("#", ""); const [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) || 0); return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#111" : "#fff"; };
  // Sigla ou escudo + nome (com reticências). opts: { link: true (padrão), short: só a sigla/escudo }
  function team(id, opts = {}) {
    const t = ST(id); if (!t) return `<span class="team"><span class="nm">${esc(id)}</span></span>`;
    const c = typeof crestOf === "function" ? crestOf(t) : null;
    const mark = c ? `<img class="crest" src="${esc(c)}" alt="">` : `<span class="tag" style="background:${esc(t.color)};color:${inkOn(t.color)}">${esc(t.tag)}</span>`;
    const inner = `${mark}${opts.short ? "" : `<span class="nm">${esc(t.name)}</span>`}`;
    return opts.link === false ? `<span class="team" title="${esc(t.name)}">${inner}</span>` : `<a class="team" href="#/equipe/${esc(id)}" data-team="${esc(id)}" title="${esc(t.name)}">${inner}</a>`;
  }
  const player = pid => { const p = SP(pid); return p ? `<a class="player" href="#/jogador/${esc(pid)}" data-player="${esc(pid)}">${esc(p.nick)}</a>` : esc(pid); };
  const tier = t => { const T = (typeof S !== "undefined" && S.TIERS && S.TIERS[t]) || { label: t }; return `<span class="chip${t === "major" ? " major" : ""}">${esc(T.label)}</span>`; };
  const elo = n => `<span class="delta ${n > 0 ? "up" : n < 0 ? "down" : "zero"}">${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n)}</span>`;
  // items: [chave, rótulo][]; attr: atributo de dados lido pelo clique (ex.: "data-tab")
  const tabs = (items, active, attr) => `<div class="tabs" role="tablist">${items.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === active}" ${attr}="${esc(k)}">${esc(l)}</button>`).join("")}</div>`;
  const seg = (items, active, attr) => `<div class="seg">${items.map(([k, l]) => `<button type="button" aria-pressed="${k === active}" ${attr}="${esc(k)}">${esc(l)}</button>`).join("")}</div>`;
  const pager = (page, pages, attr) => pages <= 1 ? "" : `<div class="pager"><button type="button" class="btn sm" ${attr}="${page - 1}" ${page <= 1 ? "disabled" : ""}>Anterior</button><span>Página ${page} de ${pages}</span><button type="button" class="btn sm" ${attr}="${page + 1}" ${page >= pages ? "disabled" : ""}>Próxima</button></div>`;
  const drawer = (title, bodyHtml) => `<div class="drawer-back" data-drawer-close></div><aside class="drawer" role="dialog" aria-label="${esc(title)}"><header><h3>${esc(title)}</h3><button type="button" class="btn sm ghost" data-drawer-close>Fechar</button></header><div class="body">${bodyHtml}</div></aside>`;
  const empty = (text, actionHtml) => `<div class="empty"><p>${esc(text)}</p>${actionHtml || ""}</div>`;
  // Estrelas de 0,5 a 5 (potencial). O número exato fica no title.
  function stars(n, title) { const v = Math.max(0, Math.min(5, n)); const txt = String(v).replace(".", ","); return `<span class="stars" style="--v:${v * 20}%" role="img" aria-label="${txt} de 5 estrelas"${title ? ` title="${title}"` : ""}></span>`; }
  // Selo de jogador designado (cenário franquia): contrato marcado (p.ct.dp) ou, no mercado, a vaga que a oferta exigiria.
  // O percentual sai de CSLeague.DP_SHARE (lido na hora: a liga pode carregar depois do kit).
  const dpPct = () => Math.round(100 * ((typeof CSLeague !== "undefined" && CSLeague.DP_SHARE) || 0.3)) + "%";
  const DP_TIP = { ct: () => `Jogador designado: pode ganhar acima de ${dpPct()} do teto e conta ${dpPct()} do teto na folha`, offer: () => `Acima de ${dpPct()} do teto: só cabe na vaga de jogador designado` };
  const dp = (on, kind = "ct") => on ? ` <span class="chip" title="${DP_TIP[kind]()}">Designado</span>` : "";
  // Franquia: espaço que sobra no teto (folha que conta no teto, com o designado a DP_SHARE), com o teto embaixo, e o maior
  // salário que um contrato não designado pode ter. Acima do teto (local de emergência ou teto que caiu), sai em vermelho.
  const cap = (st, W, t) => {
    if (!st.fr || !t.lg || typeof CSLeague === "undefined") return [];
    const c = CSLeague.capOf(st, t.lg, t), room = c - (typeof CSMarket !== "undefined" && CSMarket.capLoadR ? CSMarket.capLoadR(st, W, t) : CSLeague.capLoad(st, W, t)), max = CSLeague.maxSal(st, t);
    return [[`<span class="${room < 0 ? "bad" : ""}">${room < 0 ? "-" : ""}${fmt$(Math.abs(room))}</span>`, `${room < 0 ? "acima do teto" : "espaço no teto"}<br>teto de ${fmt$(c)}`],
      [fmt$(max), t.slot ? "salário máximo sem ser designado" : "salário máximo por jogador"]];
  };
  return { team, player, tier, elo, tabs, seg, pager, drawer, empty, inkOn, stars, dp, cap };
})();
