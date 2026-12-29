// Regras da temporada (#/regras). Sem temporada: rascunho guardado neste navegador, usado ao começar. Com temporada:
// a partida fica fixa e o resto (torneios, calendário, mapas e mundo) vale a partir do próximo semestre.
// Tudo desta tela fica neste escopo (estado e funções); só sai o que outras telas usam.
(() => {
const RG = { tab: "partida", draft: null, key: null, msg: "" };
const RG_KEY = "cs2sim-rules-draft";
const RGU = CSRules;
function rgLoadDraft() { const x = store.get(RG_KEY); return x ? RGU.normalize(x) : null; }
function rgSaveDraft(r) { if (r) store.set(RG_KEY, r); else store.remove(RG_KEY); }
const rgIsDefault = r => JSON.stringify(RGU.normalize(r)) === JSON.stringify(RGU.normalize(null));
// Regras para começar uma temporada nova (undefined = padrão, o save fica sem st.rules).
function rgStartRules() { const d = rgLoadDraft(); return d && !rgIsDefault(d) ? d : undefined; }
// O rascunho da tela: antes da temporada, o guardado; durante, as regras do próximo semestre (ou as atuais).
function rgDraft() {
  const st = SS.st, key = st ? `${st.seedBase}|${st.year}|${st.sem}` : "novo";
  if (!RG.draft || RG.key !== key) { RG.key = key; RG.draft = st ? RGU.normalize(st.rulesNext || st.rules) : rgKeep(rgRawDraft()); }
  return RG.draft;
}
// Rascunho guardado: completa com o padrão, mas mantém receitas ainda em edição (mesmo que não fechem).
function rgKeep(raw) { const d = RGU.normalize(raw); if (raw && raw.formats) for (const k of ["t1", "t2", "t3", "major"]) if (raw.formats[k] !== undefined) d.formats[k] = raw.formats[k]; return d; }
const rgGet = (o, path) => path.split(".").reduce((x, k) => x == null ? x : x[k], o);
function rgSet(o, path, v) { const ks = path.split("."), last = ks.pop(); ks.reduce((x, k) => x[k] = x[k] || {}, o)[last] = v; }
// Resumo do que muda em relação ao padrão, para a tela inicial.
function rgSummary(d) {
  const D0 = RGU.normalize(null), out = [], J = JSON.stringify;
  if (d.match.half !== 12 || d.match.otHalf !== 3) out.push(`MR${d.match.half}${d.match.otHalf !== 3 ? ` com prorrogação MR${d.match.otHalf}` : ""}`);
  const f = ["t1", "t2", "t3"].filter(k => d.formats[k]).map(k => S.TIERS[k].label.toLowerCase());
  if (f.length) out.push(`formato próprio no ${f.join(", ")}`);
  if (J(d.formats.major) !== J(D0.formats.major) || J(d.major) !== J(D0.major)) out.push("Major diferente");
  if (J(d.calendar) !== J(D0.calendar)) out.push("calendário diferente");
  if (J(d.maps) !== J(D0.maps)) out.push("mapas diferentes");
  const rest = J({ ...d, match: { ...d.match, half: 0, otHalf: 0 }, formats: { ...d.formats, t1: 0, t2: 0, t3: 0, major: 0 }, major: 0, calendar: 0, maps: 0 }) !== J({ ...D0, match: { ...D0.match, half: 0, otHalf: 0 }, formats: { ...D0.formats, t1: 0, t2: 0, t3: 0, major: 0 }, major: 0, calendar: 0, maps: 0 });
  if (rest) out.push(out.length ? "outros ajustes" : "ajustes no mundo e nos torneios menores");
  return out.join(", ");
}
// Receitas do rascunho que não fecham (o começo da temporada e a virada recusam regras assim).
function rgErrors(d) { return ["t1", "t2", "t3", "major"].filter(k => d.formats[k] && RGU.validate(d.formats[k], 3).length).map(k => k === "major" ? "Major" : S.TIERS[k].label); }
function rgRawDraft() { return store.get(RG_KEY); }

// ---------- controles ----------
const rgSeg = (path, items, locked) => { const v = rgGet(RG.draft, path); return `<div class="seg">${items.map(([k, l]) => `<button type="button" aria-pressed="${JSON.stringify(k) === JSON.stringify(v)}" data-rg-set="${esc(path)}" data-v="${esc(JSON.stringify(k))}"${locked ? " disabled" : ""}>${esc(l)}</button>`).join("")}</div>`; };
const rgNum = (path, min, max, step, locked, ph) => `<input type="number" class="rg-num" data-rg-num="${esc(path)}" value="${rgGet(RG.draft, path) || (ph ? "" : 0)}" min="${min}" max="${max}" step="${step || 1}"${ph ? ` placeholder="${esc(ph)}"` : ""}${locked ? " disabled" : ""}>`;
const rgRow = (label, help, ctrl) => `<div class="rg-row"><div class="rg-lab"><b>${esc(label)}</b>${help ? `<span class="mute small">${help}</span>` : ""}</div><div class="rg-ctl">${ctrl}</div></div>`;

function rgPartida(locked) {
  const M = RG.draft.match, auto = RGU.matchRules(RG.draft).otMoney;
  return `${locked ? `<p class="rg-note">A partida vale para a temporada inteira: ${esc(RGU.mrLabel(RG.draft))}, prorrogação MR${M.otHalf}. Para mudar, comece uma temporada nova.</p>` : ""}
    ${rgRow("Rounds por metade", `Um mapa termina com ${M.half + 1} rounds. Metade curta dá mais zebra; longa, menos.`, `${rgSeg("match.half", [[8, "MR8"], [9, "MR9"], [12, "MR12"], [15, "MR15"]], locked)} ${rgNum("match.half", 5, 16, 1, locked)}`)}
    ${rgRow("Prorrogação", "Metades da prorrogação. Todo mapa tem vencedor.", rgSeg("match.otHalf", [[3, "MR3"], [6, "MR6"]], locked))}
    ${rgRow("Dinheiro inicial", "Por jogador, no começo de cada metade.", rgNum("match.startMoney", 400, 16000, 100, locked))}
    ${rgRow("Dinheiro na prorrogação", `Vazio: automático (${auto.toLocaleString("pt-BR")} com MR${M.half}).`, rgNum("match.otMoney", 0, 30000, 500, locked, "automático"))}
    ${rgRow("Teto de dinheiro", "", rgNum("match.maxMoney", 4000, 30000, 1000, locked))}
    ${rgRow("Timeouts por mapa", "Mais um em cada prorrogação.", rgNum("match.timeouts", 0, 8, 1, locked))}
    ${rgRow("Mapa decisivo", "Veto: os bans seguem até sobrar um. Sorteio: depois dos picks, o decisivo sai por sorteio.", rgSeg("match.decider", [["veto", "Veto"], ["sorteio", "Sorteio"]], locked))}`;
}

// Editor de uma receita (tier 1 a 3 ou Major). key: "t1", "t2", "t3" ou "major".
const RG_TYPES = [["suico", "Suíço"], ["gsl", "GSL de 4"], ["dupla", "Dupla eliminação (2×8)"], ["pontos", "Pontos corridos"]];
function rgRecipe(key) {
  const major = key === "major", r = RG.draft.formats[key], list = major ? RGU.PRESETS.major : RGU.PRESETS.evento;
  const cur = list.find(p => JSON.stringify(p.r) === JSON.stringify(r)), title = major ? "Major" : S.TIERS[key].label;
  const sel = `<select data-rg-preset="${key}"><option value=""${cur ? "" : " selected"}>Personalizado</option>${list.map(p => `<option value="${p.id}"${cur && cur.id === p.id ? " selected" : ""}>${esc(p.name)}</option>`).join("")}</select>`;
  let body = "";
  if (r) {
    const errs = RGU.validate(r, 3);
    const opt = (k, items, v) => `<select data-rg-st="${key}|${k}">${items.map(([x, l]) => `<option value="${esc(JSON.stringify(x))}"${JSON.stringify(x) === JSON.stringify(v) ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
    const num = (k, v, min, max) => `<input type="number" class="rg-num" data-rg-st="${key}|${k}" value="${v ?? 0}" min="${min}" max="${max}">`;
    const rows = r.stages.map((s, i) => `<div class="rg-stage"><span class="rg-k">Fase ${i + 1}</span>
      <label>Tipo ${opt(`${i}.type`, RG_TYPES, s.type)}</label>
      <label>Equipes ${num(`${i}.n`, s.n, 4, 32)}</label>
      <label>Melhor de ${opt(`${i}.bo`, s.type === "suico" ? [["misto", "MD1, decisivas MD3"], [1, "MD1"], [3, "MD3"]] : [[1, "MD1"], [3, "MD3"]], s.bo)}</label>
      ${s.type === "pontos" ? `<label>Por grupo ${num(`${i}.g`, s.g, 3, 10)}</label>` : ""}
      ${s.type === "dupla" || s.type === "pontos" ? `<label>Avançam por grupo ${num(`${i}.adv`, s.adv, 1, 9)}</label>` : ""}
      ${i ? `<label>Entram direto ${num(`${i}.inv`, s.inv, 0, 32)}</label>` : ""}
      <button type="button" class="btn sm ghost" data-rg-del="${key}|${i}">Tirar fase</button></div>`).join("");
    body = `<div class="rg-stages">${rows}${r.stages.length < 3 ? `<button type="button" class="btn sm" data-rg-add="${key}">Adicionar fase</button>` : ""}
      <div class="rg-stage"><span class="rg-k">Playoffs</span>
        <label>Equipes ${opt("po.n", [[0, "sem playoffs"], [2, "2 (só a final)"], [4, "4"], [6, "6"], [8, "8"], [16, "16"]], r.po.n)}</label>
        <label>Melhor de ${opt("po.bo", [[1, "MD1"], [3, "MD3"], [5, "MD5"]], r.po.bo)}</label>
        <label>Final ${opt("po.final", [[1, "MD1"], [3, "MD3"], [5, "MD5"]], r.po.final)}</label></div></div>
      ${errs.length ? `<ul class="rg-err">${errs.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="rg-desc">${esc(RGU.describe(r))} ${RGU.sizeOf(r)} equipes.</p>`}`;
  } else body = `<p class="rg-desc mute">Cada organizadora usa o formato dela: dois grupos de 8 em dupla eliminação com playoffs de 6, ou suíço de 16 com playoffs de 8.</p>`;
  return `<section class="rg-card"><header><h3>${esc(title)}</h3>${sel}</header>${body}
    ${major ? `${rgRow("RMRs", "Desligados: as vagas da primeira fase saem do ranking.", rgSeg("major.rmr", [[true, "Com RMRs"], [false, "Sem RMRs"]]))}
      ${rgRow("Lendas", "Ligado: as 8 equipes dos playoffs do Major anterior entram direto no seguinte (fora do formato de 32 da Valve, que tem vagas por região).", rgSeg("major.legends", [[true, "Ligado"], [false, "Desligado"]]))}
      ${RG.draft.major.rmr ? rgRow("Peso das regiões nos RMRs", "As vagas da primeira fase são divididas nessa proporção (no máximo metade da chave de cada RMR).", RGU.REGIONS.map(g => `<label class="rg-inl">${esc(g)} ${rgNum(`major.slots.${g}`, 0, 16)}</label>`).join(" ")) : ""}` : ""}</section>`;
}
function rgTorneios() {
  return `${["t1", "t2", "t3", "major"].map(rgRecipe).join("")}
    <section class="rg-card"><header><h3>Tier 4 (Ascend)</h3></header>
      ${rgRow("Grupos online", "", rgSeg("formats.t4.bo", [[1, "MD1"], [3, "MD3"]]))}
      ${rgRow("Fase final", "", rgSeg("formats.t4.po", [[8, "8 equipes"], [4, "4 equipes"]]))}
      ${rgRow("Jogos da fase final", "", rgSeg("formats.t4.poBo", [[1, "MD1"], [3, "MD3"], [5, "MD5"]]))}
      ${rgRow("Final", "", rgSeg("formats.t4.final", [[1, "MD1"], [3, "MD3"], [5, "MD5"]]))}</section>
    <section class="rg-card"><header><h3>Classificatórios</h3></header>
      ${rgRow("Rodadas", "", rgSeg("formats.qual.bo", [[1, "MD1"], [3, "MD3"]]))}
      ${rgRow("Jogo que vale a vaga", "", rgSeg("formats.qual.last", [[1, "MD1"], [3, "MD3"], [5, "MD5"]]))}</section>`;
}
function rgCalendario() {
  const n = [0, 1, 2, 3, 4, 5, 6, 7].map(x => [x, String(x)]);
  const zero = (SS.st && SS.st.scene) || (!SS.st && window.WEL && window.WEL.cen === "zero");
  return `${zero ? `<p class="mute small">No cenário do zero, os torneios de tier 1 a 3 saem das organizadoras de campeonatos (quantas existem e quantos eventos cada uma faz); os números abaixo só valem para o Ascend e os Majors.</p>` : ""}${["t1", "t2", "t3", "t4"].map(t => rgRow(`${S.TIERS[t].label} por semestre`, t === "t1" ? "São 7 blocos de 3 semanas; os torneios ficam espalhados por eles." : "", rgSeg(`calendar.${t}`, n))).join("")}
    ${rgRow("Majors por ano", "Com um só, ele fecha o 2º semestre.", rgSeg("calendar.majors", [[2, "Dois"], [1, "Um"], [0, "Nenhum"]]))}`;
}
function rgMapas() {
  const all = (CS_DATA.maps || []).filter(m => !m.zero), pool = RG.draft.maps.pool || E.defaultPool(), n = pool.length;
  return `${rgRow("Pool inicial", `${n} mapas escolhidos (de 5 a 9).${n < 5 || n > 9 ? " <b>Fora do limite: vale a pool padrão.</b>" : ""}`, `<div class="rg-maps">${all.map(m => `<label class="rg-map"><input type="checkbox" data-rg-map="${esc(m.id)}"${pool.includes(m.id) ? " checked" : ""}> ${esc(m.name)}</label>`).join("")}</div>`)}
    ${rgRow("Rotação", "Ligada: na virada do semestre sai o mapa menos jogado e entra um votado pelas equipes.", rgSeg("maps.rotate", [[true, "Ligada"], [false, "Desligada"]]))}`;
}
function rgMundo() {
  return `${rgRow("Imprevistos", "Visto negado, doença e voo atrasado.", rgSeg("world.incidents", [[1, "Normais"], [0.4, "Raros"], [0, "Desligados"]]))}
    ${rgRow("Desgaste", "Calendário pesado tira força da equipe.", rgSeg("world.fatigue", [[true, "Ligado"], [false, "Desligado"]]))}
    ${rgRow("Evolução dos jogadores", "Congelada: ninguém evolui nem se aposenta, e não surge nova geração.", rgSeg("world.growth", [[1, "Normal"], [0.5, "Lenta"], [0, "Congelada"]]))}
    ${rgRow("Equilíbrio", "Quanto o nível da equipe pesa em cada duelo.", rgSeg("world.balance", [["realista", "Realista"], ["zebras", "Mais zebras"], ["previsivel", "Mais previsível"]]))}
    ${rgRow("Premiação", "Vale para todos os torneios.", rgSeg("world.prize", [[0.5, "Metade"], [1, "Normal"], [2, "Dobro"]]))}
    ${rgRow("Divisão do prêmio", "Padrão: 40% para o campeão.", rgSeg("world.share", [["padrao", "Padrão"], ["topo", "Mais para o campeão"], ["plana", "Mais distribuída"]]))}
    ${rgRow("Sorteio de grupos", "Potes: as melhores do ranking ficam em grupos diferentes.", rgSeg("world.draw", [["potes", "Por potes"], ["aleatorio", "Aleatório"]]))}
    ${rgRow("Janela do ranking", "Quanto tempo um resultado conta no VRS.", rgSeg("world.rankWindow", [[13, "3 meses"], [26, "6 meses"], [52, "12 meses"]]))}
    ${rgRow("Reservas por equipe", "", (SS.st ? SS.st.fr : window.WEL && window.WEL.cen === "franquia") ? '<div class="seg"><button type="button" aria-pressed="true" disabled>1 (franquia)</button></div>' : rgSeg("world.bench", [[0, "0"], [1, "1"], [2, "2"], [3, "3"]]))}
    ${rgRow("Burnout", "Ligado: calendário cheio e pressão de quem ganha tudo desgastam os jogadores semestre a semestre; desgastados rendem menos e podem se afastar por um semestre.", rgSeg("world.burnout", [[true, "Ligado"], [false, "Desligado"]]))}
    ${rgRow("Nível do treino", "Ligado: jogador evolui mais treinando numa região com equipes fortes, e menos numa região fraca.", rgSeg("world.scrims", [[true, "Ligado"], [false, "Desligado"]]))}
    ${rgRow("Meta do jogo", "Ligado: lado, armas, funções e estilos ganham e perdem força com o tempo, por atualizações do jogo e porque as equipes copiam o que dá certo.", rgSeg("world.meta", [[true, "Ligado"], [false, "Desligado"]]))}
    ${rgRow("Cenas em alta", "Ligado: uma geração de ouro ou um título histórico faz o país viver uma fase de ouro, com mais jovens e jovens melhores por alguns anos.", rgSeg("world.booms", [[true, "Ligado"], [false, "Desligado"]]))}
    ${rgRow("Renovação do circuito", "Organizações saem do CS e dão lugar a outras, equipes do topo chegam ao fim de ciclo e perdem vários titulares juntos, e elencos jovens de baixo explodem juntos. Nas equipes que você gere, o fim de ciclo faz a estrela e mais dois pedirem para sair, e a decisão é sua.", rgSeg("world.churn", [[1, "Realista"], [0.5, "Moderada"], [0, "Desligada"]]))}`;
}

function renderRegras(el) {
  showSection("v-page");
  const st = SS.st, d = rgDraft(), locked = !!st;
  const TABS = [["partida", "Partida"], ["torneios", "Torneios"], ["calendario", "Calendário"], ["mapas", "Mapas"], ["mundo", "Mundo"]];
  const body = { partida: () => rgPartida(locked), torneios: rgTorneios, calendario: rgCalendario, mapas: rgMapas, mundo: rgMundo }[RG.tab]();
  const dirty = st ? JSON.stringify(d) !== JSON.stringify(RGU.normalize(st.rulesNext || st.rules)) : false;
  const acts = st
    ? `<button type="button" class="btn primary" data-rg-act="next"${dirty ? "" : " disabled"}>Valer a partir do próximo semestre</button>${st.rulesNext ? `<button type="button" class="btn" data-rg-act="cancel">Manter as regras atuais</button>` : ""}`
    : `<a class="btn primary" href="#/inicio">Voltar ao início</a><button type="button" class="btn" data-rg-act="reset"${rgIsDefault(d) ? " disabled" : ""}>Voltar ao padrão</button>`;
  el.innerHTML = `<div class="page-h"><h1>Regras da temporada</h1><p class="mute">${st
    ? st.rulesNext ? "Há regras novas guardadas para o próximo semestre." : "A partida fica como está; torneios, calendário, mapas e mundo podem mudar na virada do semestre."
    : rgIsDefault(d) ? "Regras padrão. O que você mudar aqui vale para a próxima temporada que começar." : "Regras personalizadas, guardadas neste navegador para a próxima temporada que começar."}</p></div>
    ${K.tabs(TABS, RG.tab, "data-rg-tab")}
    <div class="rg-body">${body}</div>
    <div class="row rg-acts">${acts}</div>${RG.msg ? `<p class="mute small">${esc(RG.msg)}</p>` : ""}`;
  RG.msg = "";
}
function rgAfter() { if (!SS.st) rgSaveDraft(RG.draft); rerender(); }
function rgRecipeEdit(key, path, raw) {
  const r = RG.draft.formats[key]; if (!r) return;
  const v = JSON.parse(raw), [a, b] = path.split(".");
  if (a === "po") r.po[b] = v;
  else {
    const s = r.stages[+a]; s[b] = v;
    if (b === "type") {   // valores que fazem sentido para o tipo novo
      if (v === "dupla") Object.assign(s, { n: 16, adv: 3, bo: 3 });
      if (v === "pontos") Object.assign(s, { g: Math.min(s.n, 8), adv: 2, bo: s.bo === "misto" ? 1 : s.bo });
      if (v === "suico" && ![8, 16, 32].includes(s.n)) s.n = 16;
      if (v !== "suico" && s.bo === "misto") s.bo = 1;
    }
  }
  // Playoffs seguem quem avança, quando der.
  if (a !== "po" && r.stages.length) { const ad = RGU.advOf(r.stages[r.stages.length - 1]); if ([2, 4, 8, 16].includes(ad) && r.po.n !== 0 && r.po.n !== 6) r.po.n = ad; }
}
const RGS_CLICK1 = (ev => {
  const t = ev.target; if (!t.closest || !t.closest(".rg-body, .rg-acts, .tabs") || !document.querySelector(".rg-body")) return;
  const tab = t.closest("[data-rg-tab]"); if (tab) { RG.tab = tab.dataset.rgTab; rerender(); return; }
  const set = t.closest("[data-rg-set]"); if (set && !set.disabled) { rgSet(RG.draft, set.dataset.rgSet, JSON.parse(set.dataset.v)); rgAfter(); return; }
  const add = t.closest("[data-rg-add]");
  if (add) { const r = RG.draft.formats[add.dataset.rgAdd], ad = r.stages.length ? RGU.advOf(r.stages[r.stages.length - 1]) : r.po.n; r.stages.push({ type: "gsl", n: ad > 0 && ad % 4 === 0 ? ad : 8, bo: 3, inv: 0 }); rgAfter(); return; }
  const del = t.closest("[data-rg-del]"); if (del) { const [k, i] = del.dataset.rgDel.split("|"); RG.draft.formats[k].stages.splice(+i, 1); rgAfter(); return; }
  const act = t.closest("[data-rg-act]"); if (!act) return;
  const a = act.dataset.rgAct, st = SS.st;
  if (a === "reset") { RG.draft = RGU.normalize(null); rgSaveDraft(null); RG.msg = "Regras padrão de volta."; rerender(); }
  else if (a === "next" && st) {
    const bad = rgErrors(RG.draft);
    if (bad.length) { RG.msg = `O formato do ${bad.join(", ")} não fecha. Corrija na aba Torneios.`; rerender(); return; }
    st.rulesNext = RGU.clone(RG.draft); scheduleSave(); RG.msg = "Guardado: vale a partir do próximo semestre."; rerender();
  } else if (a === "cancel" && st) { delete st.rulesNext; RG.draft = null; scheduleSave(); RG.msg = "O próximo semestre segue com as regras atuais."; rerender(); }
});
const RGS_CHANGE2 = (ev => {
  const t = ev.target; if (!t.closest || !t.closest(".rg-body")) return;
  if (t.dataset.rgNum) {
    rgSet(RG.draft, t.dataset.rgNum, t.value === "" ? 0 : +t.value);
    const f = RG.draft.formats; RG.draft = RGU.normalize(RG.draft); RG.draft.formats = f;   // corrige números sem descartar receita em edição
    rgAfter();
  }
  else if (t.dataset.rgPreset) { const k = t.dataset.rgPreset, list = k === "major" ? RGU.PRESETS.major : RGU.PRESETS.evento, p = list.find(x => x.id === t.value);
    RG.draft.formats[k] = p ? RGU.clone(p.r) : RGU.clone(RG.draft.formats[k] || (k === "major" ? RGU.MAJOR_DEFAULT : RGU.PRESETS.evento[1].r)); rgAfter(); }
  else if (t.dataset.rgSt) { const [k, path] = t.dataset.rgSt.split("|"); rgRecipeEdit(k, path, t.type === "number" ? String(+t.value || 0) : t.value); rgAfter(); }
  else if (t.dataset.rgMap) {
    const all = (CS_DATA.maps || []).filter(m => !m.zero).map(m => m.id), cur = new Set(RG.draft.maps.pool || E.defaultPool());
    if (t.checked) cur.add(t.dataset.rgMap); else cur.delete(t.dataset.rgMap);
    RG.draft.maps.pool = all.filter(id => cur.has(id)); rgAfter();
  }
});
defineView("/regras", renderRegras, { title: "Regras da temporada", section: "ferramentas", on: { click: RGS_CLICK1, change: RGS_CHANGE2 } });
  Object.assign(window, { rgStartRules, rgLoadDraft, rgSummary, rgErrors, rgKeep, rgRawDraft, rgSaveDraft });   // usados por outras telas
})();
