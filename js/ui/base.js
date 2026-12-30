// Interface: partida, equipes, jogadores, editor, histórico, previsão e dados.
const E = CSEngine;
E.setMaps(CS_DATA.maps);
const MAPS_ALL = CS_DATA.maps;
// Mapas em uso: a pool do semestre da temporada (ou a pool inicial, sem temporada)
const curMaps = () => { const ids = (typeof SS !== "undefined" && SS.st && SS.st.pool) || E.defaultPool(); return ids.map(id => MAPS_ALL.find(m => m.id === id)).filter(Boolean); };
const mapById = id => MAPS_ALL.find(m => m.id === id);
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt$ = n => (n < 0 ? "−$" : "$") + Math.abs(Math.round(n)).toLocaleString("pt-BR");
// Números na tela com vírgula decimal (pt-BR), como nas matérias. Coordenadas de SVG não passam por aqui.
const f2 = n => n.toFixed(2).replace(".", ","), f1 = n => n.toFixed(1).replace(".", ","), f0 = n => Math.round(n).toString();
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";
const toast = (msg, ms = 2600) => { const t = $("#toast"); t.textContent = msg; t.style.display = "block"; clearTimeout(toast.h); toast.h = setTimeout(() => t.style.display = "none", ms); };
const SIDE = { CT: "CT", T: "TR" };
const REASON = { elim: "Eliminação", bomb: "Bomba explodiu", defuse: "Bomba desarmada", time: "Tempo esgotado" };

// ---------- Base de dados ----------
// Nacionalidade, idade e potencial (PA). O PA fica escondido: a interface mostra só estrelas.
const BIO_YEAR = 2026;
const SEMW = CSRules.SEM_WEEKS;   // semanas do semestre; a janela de transferências é a SEMW + 1
const COUNTRIES = CS_DATA.countries || {};
const REGION_CC = { "Américas": "BR", "Ásia": "CN", "Europa": "SE" };
function estBorn(nick, igl) {
  // Distribuição de idades do cenário: muitos entre 19 e 25, poucos acima de 28; IGLs mais velhos.
  const r = (E.hashStr("born|" + nick) % 1000) / 1000;
  const ages = [[17, .02], [18, .05], [19, .08], [20, .10], [21, .12], [22, .12], [23, .11], [24, .10], [25, .09], [26, .07], [27, .05], [28, .04], [29, .02], [30, .02], [31, .01]];
  let acc = 0, age = 23; for (const [a, w] of ages) { acc += w; if (r < acc) { age = a; break; } }
  return BIO_YEAR - (age + (igl ? 3 : 0));
}
function calcPA(p) {
  const ca = E.ovr(p), age = BIO_YEAR - p.born;
  const h = (E.hashStr("pa|" + p.nick) % 1000) / 1000;
  const band = age <= 18 ? [8, 15] : age === 19 ? [6, 12] : age === 20 ? [5, 10] : age === 21 ? [3, 8] : age === 22 ? [2, 6] : age === 23 ? [1, 5] : age <= 25 ? [0, 3] : [0, 1];
  let pa = ca + Math.round(band[0] + h * (band[1] - band[0]));
  const rk = (CS_DATA.prospects || {})[p.nick];
  if (rk) pa = Math.max(pa, Math.round(93 - rk * 0.2 + h * 2));
  const fx = (CS_DATA.potential || {})[p.nick];
  if (fx) pa = Math.max(pa, fx);
  return Math.max(ca, Math.min(99, pa));
}
function applyBio(p, teamRegion) {
  const b = (CS_DATA.bio || {})[p.nick];
  if (!p.country) p.country = b ? b[0] : (REGION_CC[teamRegion] || "SE");
  if (!p.born) p.born = b && b[1] ? b[1] : estBorn(p.nick, p.igl);
  if (!p.bioSrc) p.bioSrc = b ? (b[1] ? b[2] : "e") : "e";
  if (p.pa == null) p.pa = calcPA(p);
  return p;
}
function buildDefault() {
  const players = {}, teams = {};
  for (const t of CS_DATA.teams) {
    const tid = slug(t.tag);
    const ids = t.players.map(([nick, role, igl, lvl, ov, src]) => {
      const id = slug(nick);
      players[id] = applyBio({ id, nick, name: "", role, igl, team: tid, level: lvl, src: src || "e", attrs: E.genAttrs(lvl, role, igl, nick, ov) }, t.region);
      return id;
    });
    teams[tid] = { id: tid, name: t.name, tag: t.tag, region: t.region, ...(t.orgless ? { orgless: true } : {}), vrsRank: t.vrsRank, vrsPts: t.vrsPts, color: t.color, maps: { ...t.maps }, players: ids };
  }
  for (const [nick, role, igl, lvl, ov, src] of CS_DATA.freeAgents || []) {
    let id = slug(nick); while (players[id]) id += "-fa";
    players[id] = applyBio({ id, nick, name: "", role, igl, team: null, level: lvl, src: src || "e", fa: true, attrs: E.genAttrs(lvl, role, igl, nick, ov) });
  }
  return { v: DB_VERSION, players, teams };
}
const DB_VERSION = 10;
// v4: organizações novas (times sem org e banimento das casas de apostas). O id interno da equipe não muda.
const ORG_RENAMES = {"BAR": ["LOUD", "LOUD", "#2bd94a"], "WAR": ["Evil Geniuses", "EG", "#2a6ebb"], "NXV": ["Team Secret", "Secret", "#d9d9d9"], "OC": ["Renegades", "RNG", "#d72638"], "BBL": ["North", "NORTH", "#4fc3f7"], "IS": ["Team Heretics", "TH", "#e0b84a"], "SBE": ["Nouns Esports", "NOUNS", "#f5d000"], "BB": ["Gambit", "GMB", "#e03131"], "1W": ["Winstrike", "WIN", "#14c9b5"], "PARI": ["FlipSid3 Tactics", "F3", "#ff7a00"], "BTC": ["Illuminar Gaming", "ILL", "#9b5cff"], "BCG": ["GODSENT", "GODS", "#e8c547"], "5S": ["Paper Rex", "PRX", "#ff4fa8"], "ABY": ["Chiefs Esports Club", "CHF", "#e8742c"], "PRV": ["forZe", "forZe", "#ffa31a"], "VOC": ["TSM", "TSM", "#a8a8a8"], "FLX": ["Vivo Keyd Stars", "VKS", "#8a3ffc"]};
function loadDb() {
  const stored = store.get("cssim-db-v1", null);
  if (stored && stored.v === DB_VERSION) return stored;
  if (stored && stored.v === 2 && stored.players) {
    // v2 -> v3: mantém tudo que já existe (inclusive edições) e só acrescenta nacionalidade, idade, potencial e os agentes livres.
    const fresh = buildDefault();
    for (const p of Object.values(stored.players)) applyBio(p, p.team && stored.teams[p.team] ? stored.teams[p.team].region : "");
    const nicks = new Set(Object.values(stored.players).map(p => p.nick.toLowerCase()));
    for (const p of Object.values(fresh.players)) if (p.fa && !nicks.has(p.nick.toLowerCase())) { let id = p.id; while (stored.players[id]) id += "-fa"; stored.players[id] = { ...p, id }; }
    stored.v = 3;
  }
  if (stored && stored.v === 3 && stored.players) {
    for (const [old, [name, tag, color]] of Object.entries(ORG_RENAMES)) {
      const t = stored.teams[slug(old)];
      if (t && !t.custom && t.tag === old) Object.assign(t, { name, tag, color });
    }
    for (const p of Object.values(stored.players)) { const b = (CS_DATA.bio || {})[p.nick]; if (b && p.bioSrc !== "u") p.country = b[0]; }
    stored.v = 4;
  }
  if (stored && (stored.v === 4 || stored.v === 5) && stored.players) {
    // v5: países e nascimentos conferidos (planilha do usuário e sites de estatística). O potencial acompanha a idade nova.
    for (const p of Object.values(stored.players)) {
      const b = (CS_DATA.bio || {})[p.nick]; if (!b || p.bioSrc === "u") continue;
      const born = b[1] || p.born;
      if (born !== p.born) { p.born = born; p.pa = null; }
      p.country = b[0]; p.bioSrc = b[2] === "k" && b[1] ? "k" : "e";
      if (p.pa == null) p.pa = calcPA(p);
    }
    stored.v = 6;
  }
  if (stored && (stored.v === 6 || stored.v === 7) && stored.players) {
    // v7/v8: entram como agentes livres os jogadores de times do top 100 do VRS em 2026 que não estão nas 80 equipes.
    const fresh = buildDefault();
    const nicks = new Set(Object.values(stored.players).map(p => p.nick.toLowerCase()));
    for (const p of Object.values(fresh.players)) if (p.fa && !nicks.has(p.nick.toLowerCase())) { let id = p.id; while (stored.players[id]) id += "-fa"; stored.players[id] = { ...p, id }; }
    stored.v = 8;
  }
  if (stored && (stored.v === 8 || stored.v === 9) && stored.players) {
    // v9: OVR corrigido de jogadores relevantes que estavam baixos (HLTV top 20 de 2024/2025 e titulares de times top 10 do VRS).
    // Só mexe em quem ainda está com o nível original (quem você editou fica como está).
    const fresh = buildDefault(), byNick = {};
    Object.values(fresh.players).forEach(p => byNick[p.nick] = p);
    for (const p of Object.values(stored.players)) {
      const f = (CS_DATA.ovrFix || {})[p.nick], np = byNick[p.nick];
      if (!f || !np || p.level !== f[0] || (stored.v === 9 && (f[2] || 1) < 2)) continue;   // v10: só o lote 2 (nilo)
      p.level = f[1]; p.attrs = { ...np.attrs }; p.pa = Math.max(p.pa || 0, calcPA(p));
    }
    stored.v = DB_VERSION; store.set("cssim-db-v1", stored); return stored;
  }
  const fresh = buildDefault();
  if (stored && stored.players) {
    // Migração: mantém o que o usuário criou; os elencos padrão vêm da base nova.
    for (const p of Object.values(stored.players)) if (p.custom) { if (fresh.players[p.id]) p.id = p.id + "-c"; fresh.players[p.id] = { ...p, team: null }; }
    for (const t of Object.values(stored.teams || {})) if (t.custom) {
      let id = t.id; while (fresh.teams[id]) id += "-c";
      const ids = t.players.filter(x => fresh.players[x] && !Object.values(fresh.teams).some(o => o.players.includes(x)));
      fresh.teams[id] = { ...t, id, players: ids };
      ids.forEach(x => fresh.players[x].team = id);
    }
  }
  store.set("cssim-db-v1", fresh);
  return fresh;
}
// Equipes que a base salva ainda não conhece entram uma vez (depois o editor manda nelas; excluir é para sempre):
// equipes novas dos dados (sem elenco: os jogadores continuam onde você deixou), as orgs da franquia (ativas, sem
// elenco: a temporada monta), as reservas (inativas) e as orgs que só a franquia cria (inativas).
function ensureReserves(d) {
  const known = new Set(d.knownTeams || []), had = Object.values(d.teams), before = JSON.stringify(d.knownTeams || []);
  const has = (name, tag) => had.some(t => t.name.toLowerCase() === name.toLowerCase() || t.tag === tag) || known.has(tag);
  const add = t => { let id = t.id; while (d.teams[id]) id += "-n"; d.teams[id] = { ...t, id }; had.push(d.teams[id]); };
  let ref = null;   // base padrão, só para ler o padrão de contratação do elenco original
  for (const t of CS_DATA.teams) if (!has(t.name, t.tag)) {
    ref = ref || buildDefault();
    const rt = Object.values(ref.teams).find(x => x.tag === t.tag), recruit = rt ? { ...CSMarket.recruitOf(ref, { ...rt, recruit: null }), fixed: 1 } : null;
    add({ id: slug(t.tag), name: t.name, tag: t.tag, region: t.region, ...(t.orgless ? { orgless: true } : {}), vrsRank: t.vrsRank, vrsPts: t.vrsPts, color: t.color, maps: { ...t.maps }, players: [], ...(recruit ? { recruit } : {}) });
  }
  for (const t of CSMarket.franchiseTeams(d)) if (!has(t.name, t.tag)) add(t);
  // Conserto: equipes dos dados que já tinham voltado sem elenco e sem padrão (versão de 10/12) ganham o padrão do elenco original.
  if (!d.recruitFix) {
    for (const t of Object.values(d.teams)) if (!t.players.length && !t.recruit && CS_DATA.teams.some(x => x.tag === t.tag)) {
      ref = ref || buildDefault();
      const rt = Object.values(ref.teams).find(x => x.tag === t.tag); if (rt) t.recruit = { ...CSMarket.recruitOf(ref, { ...rt, recruit: null }), fixed: 1 };
    }
    d.recruitFix = 1; store.set("cssim-db-v1", d);
  }
  if (!d.reserves) { for (const t of CSMarket.reserveTeams(d)) if (!has(t.name, t.tag)) add(t); d.reserves = 1; }
  if (!d.pyr) { for (const t of CSLeague.editorOrgs(d, new Set(CS_DATA.teams.map(t => t.tag)))) if (!has(t.name, t.tag)) add(t); d.pyr = 1; store.set("cssim-db-v1", d); }
  d.knownTeams = [...new Set([...known, ...Object.values(d.teams).map(t => t.tag)])];
  if (JSON.stringify(d.knownTeams) !== before) store.set("cssim-db-v1", d);
  return d;
}
let db = ensureReserves(loadDb());
let hist = store.get("cssim-hist-v1", []);
const saveDb = () => store.set("cssim-db-v1", db);
const saveHist = () => { while (hist.length && !store.set("cssim-hist-v1", hist)) hist.pop(); };
const P = id => db.players[id], Tm = id => db.teams[id];
const playable = t => t && t.players.length === 5 && t.players.every(id => P(id));
const teamOvr = t => E.teamOvr(t, db.players);
const REGIONS = ["Américas", "Ásia", "Europa"];
const regionOf = t => REGIONS.includes(t.region) ? t.region : "Outras";
const vrsLabel = t => t.vrsRank ? `#${t.vrsRank} ${regionOf(t)} · ${t.vrsPts} pts VRS` : (t.custom ? "Equipe criada" : esc(t.region || ""));
function teamOptions(selected, { onlyPlayable = false, disableIncomplete = true, extra = "" } = {}) {
  const groups = {};
  for (const t of Object.values(db.teams)) (groups[regionOf(t)] = groups[regionOf(t)] || []).push(t);
  return [...REGIONS, "Outras"].filter(g => groups[g]).map(g => `<optgroup label="${g}">${groups[g]
    .sort((a, b) => (a.vrsRank || 999) - (b.vrsRank || 999) || a.name.localeCompare(b.name))
    .filter(t => !onlyPlayable || playable(t))
    .map(t => `<option value="${esc(t.id)}" ${t.id === selected ? "selected" : ""} ${disableIncomplete && !playable(t) ? "disabled" : ""}>${t.vrsRank ? t.vrsRank + ". " : ""}${esc(t.name)}${playable(t) ? "" : " (incompleta)"}${extra ? extra(t) : ""}</option>`).join("")}</optgroup>`).join("");
}
const srcMark = p => p.src === "e" ? ' <span class="mute small" title="Função estimada: sem registro público encontrado">est.</span>' : "";
const teamsSorted = () => Object.values(db.teams).sort((a, b) => teamOvr(b) - teamOvr(a));
const grp = (p, gid) => { const g = E.ATTR_GROUPS.find(x => x.id === gid); return Math.round(g.attrs.filter(a => a[0] !== "awp" || p.role === "AWPer").reduce((s, a, _, arr) => s + p.attrs[a[0]] / arr.length, 0)); };
function inkOn(hex) { const h = hex.replace("#", ""); const [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255); return 0.299 * r + 0.587 * g + 0.114 * b > 0.55 ? "#0e1014" : "#ffffff"; }
// Escudos dos clubes: imagens pequenas (reduzidas no envio), guardadas à parte da temporada.
const LOGO_KEY = "cssim-logos-v1";
const LOGOS = (() => { const o = store.get(LOGO_KEY, {}); return o && typeof o === "object" ? o : {}; })();
// Escudos que vêm com o site (assets/logos/TAG.webp). Um escudo enviado pelo navegador tem prioridade. Os de PLATE são
// brancos: no tema claro ganham uma placa escura (o "#p" no endereço só marca isso para o CSS).
const LOGO_TAGS = new Set("100T 2GAME 3D 4K 9Z A51 aAa AE aL ALL ANX APEKS AST ATK ATOX ATX AUR AVG B8 BEG BH BIG BLEED BLT BNE BST BTRG C6 C9 CASE CG CHF CLG CNB COL CPHW CRS CW CZN DDL DEPO DEX DIG DLT DNL DR DTS ECLOT ECS EF EG ELV emu ENCE END eoL EPS ERU ESC EXE EYE F3 FaZe FF FG FG.A FKS FLA FLC FLX FLY FNC forZe FUR FUT FX G2 g3x GAL GG GHO GL GMB GODS GR GRAY H2k HAVU HER HOO HOTU HR HUNS iBP IC IHC ILL iM IMP IMT INTZ ISU ITB JJH JMC JS k23 K27 KBM KLG KN KOI KRU LDLC LEV LG LGC LH LLL LOUD LVG M19 M5 M80 MF MGC MGLZ MIBR MIBRA MIL MONTE MOUZ mTw MTZ MYM n! NAVI NHL NIP NMG NMS NoA NORTH NOUNS NRG NT NV NXL OCR ODDIK OG OpTic PA paiN PDC PERM PGS PHN PLRS PRTZ PRX PTD PUA QTC RA RBLS RED RNG ROC ROOST RVL SASHI SAW Secret SG SGL SH SHD SHK SIN SJ SK SoA SPR SPRT SSO sX T1 TF TH TL TLN TS TSM TTAN TTS TYL U5 UNT VeG VG VIT VKS VOX VP WC WIN WU WW X6 XCN zEx BCG BB 1WIN PARI CYBE QUAZ WBT BJ SBE LAG NEXV 5STA BBL BA NEXU 9INE GENO BH2 LC BAKS DONS AMKA BB2 MASO 00N JANO TRIC W7M BD FURI RP NOCT MARS DETO BLUE OPTI GZ KALE RAIN ZOTI LUNA GH ALTA OMEG INFI VOCA".split(" "));
const LOGO_PLATE = new Set("100T B8 BIG BST DEPO ERU FG.A FLX forZe FUT GHO HOTU MIBR MIBRA MIL mTw NORTH NV paiN PERM PHN PRX PUA SAW Secret SPR SPRT TSM WU ZOTI".split(" "));
// Os de LIGHT são pretos ou muito escuros: no tema escuro ganham uma placa clara ("#l").
const LOGO_LIGHT = new Set("3D ANX BEG CG EPS JMC LDLC LH OpTic PGS TTAN TTS k23 CYBE LAG 5STA BBL AMKA MASO FURI NOCT MARS BA BAKS DONS BB2 OPTI BCG OMEG VOCA".split(" "));
// No arquivo único (dist/simulador.html) os escudos vêm embutidos em window.CS_LOGOS.
// Mesma organização com sigla de época diferente (só maiúsculas): um arquivo só, para não quebrar em disco sem distinção.
const LOGO_ALIAS = { K23: "k23" };
const defCrest = t => { const g = t && (LOGO_ALIAS[t.tag] || t.tag); return t && (!t.custom || (t.own && t.name === t.pyr)) && t.src !== "ficticia" && LOGO_TAGS.has(g) ? (window.CS_LOGOS ? window.CS_LOGOS[g] : `assets/logos/${encodeURIComponent(g)}.webp?v=${window.CS_VERSION || ""}`) + (LOGO_PLATE.has(g) ? "#p" : LOGO_LIGHT.has(g) ? "#l" : "") : null; };
// Escudo enviado pelo usuário: vale pela sigla e, guardado pela equipe, só enquanto ela tiver a sigla de quando foi
// enviado. A equipe que muda de organização (compra da vaga, elenco sem organização contratado, compra do core) guarda o
// mesmo id, e sem essa trava a organização nova aparecia com o escudo da antiga. Escudo antigo, sem a sigla guardada,
// vale para a primeira sigla da equipe.
const crestTagOf = t => LOGOS["idtag:" + t.id] || ((t.formerly || [])[0] || t).tag;
const ownCrest = t => t && ((t.tag ? LOGOS["tag:" + t.tag] : null) || (LOGOS[t.id] && crestTagOf(t) === t.tag ? LOGOS[t.id] : null));
const crestOf = t => t && (t.parent ? crestOf(t.parent) : ownCrest(t) || defCrest(t));   // academia: escudo da org dona
function setCrest(t, url) {
  if (url) { LOGOS[t.id] = url; LOGOS["idtag:" + t.id] = t.tag; if (t.tag) LOGOS["tag:" + t.tag] = url; }
  else { delete LOGOS[t.id]; delete LOGOS["idtag:" + t.id]; if (t.tag && LOGOS["tag:" + t.tag]) delete LOGOS["tag:" + t.tag]; }
  if (!store.set(LOGO_KEY, LOGOS)) toast("Não coube mais escudos no armazenamento do navegador.");
}
// Lê a imagem, reduz para um quadrado de até 96 px (proporção mantida) e devolve como texto (webp, ou png se o navegador não fizer webp).
function readCrest(file) {
  return new Promise((ok, fail) => {
    const fr = new FileReader();
    fr.onerror = () => fail(new Error("Não deu para ler o arquivo."));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => fail(new Error("O arquivo não é uma imagem que o navegador consiga abrir."));
      img.onload = () => {
        const draw = sz => { const c = document.createElement("canvas"); c.width = c.height = sz; const g = c.getContext("2d"); const k = Math.min(sz / img.width, sz / img.height); const w = img.width * k, h = img.height * k; g.drawImage(img, (sz - w) / 2, (sz - h) / 2, w, h); return c; };
        let url = draw(96).toDataURL("image/webp", 0.86);
        if (!url.startsWith("data:image/webp")) url = draw(64).toDataURL("image/png");
        ok(url);
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
const badge = (t, cls = "") => { const c = crestOf(t); return c ? `<span class="badge crest ${cls}" title="${esc(t.tag)}"><img src="${c}" alt="${esc(t.tag)}"></span>` : `<span class="badge ${cls}" style="background:${esc(t.color)};color:${inkOn(t.color)}">${esc(t.tag)}</span>`; };
const miniBadge = t => { const c = crestOf(t); return c ? `<span class="badge crest" title="${esc(t.tag)}" style="width:24px;min-width:24px;height:24px"><img src="${c}" alt="${esc(t.tag)}"></span>` : `<span class="badge" style="min-width:38px;height:24px;font-size:13px;background:${esc(t.color)};color:${inkOn(t.color)}">${esc(t.tag)}</span>`; };
function similar(a, b) { const c = h => [0, 2, 4].map(i => parseInt(h.slice(1).substr(i, 2), 16)); const [x, y] = [c(a), c(b)]; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 90; }
const lineColor = (sn, ti) => ti === 0 ? sn[0].color : (similar(sn[0].color, sn[1].color) ? "#9aa3b1" : sn[1].color);
// Bandeira do país (emoji de duas letras regionais); código que não é ISO aparece como texto.
const flagOf = cc => /^[A-Z]{2}$/.test(cc || "") ? String.fromCodePoint(...[...cc].map(c => 0x1F1A5 + c.charCodeAt(0))) : (cc || "");
const ccChip = cc => cc ? `<span class="cc flag" title="${esc((COUNTRIES[cc] || [cc])[0])}" aria-label="${esc((COUNTRIES[cc] || [cc])[0])}">${flagOf(cc)}</span>` : "";
const ageOf = p => p.born ? ((typeof SS !== "undefined" && SS.st ? SS.st.year : BIO_YEAR) - p.born) : null;
const moraleLabel = m => m == null ? "—" : m >= 80 ? "ótima" : m >= 60 ? "boa" : m >= 40 ? "normal" : m >= 25 ? "baixa" : "péssima";
const moraleHtml = p => p.mor == null ? '<span class="mute">—</span>' : `<span class="mor ${p.mor >= 60 ? "good" : p.mor < 30 ? "bad" : ""}" title="Moral ${p.mor} de 100">${moraleLabel(p.mor)} <span class="mute small">${p.mor}</span></span>${p.wantsOut ? ' <span class="chip warn" title="Pediu para sair">quer sair</span>' : ""}${p.pause != null ? ' <span class="chip warn" title="Afastado por burnout: volta no fim do semestre">afastado</span>' : p.burn ? ` <span class="chip" title="Desgaste ${String(p.wear || 0).replace(".", ",")}: joga com ${String(p.burn).replace(".", ",")} ponto(s) a menos em todos os atributos">desgastado</span>` : ""}`;
const starsOf = pa => MK.potStars(pa);
const starsHtml = p => p.pa == null ? "" : K.stars(starsOf(p.pa), `Potencial: ${String(starsOf(p.pa)).replace(".", ",")} de 5 estrelas`);
const bioLine = p => `${ccChip(p.country)} ${esc((COUNTRIES[p.country] || [p.country || "?"])[0])} · ${esc((COUNTRIES[p.country] || ["", "?"])[1])} · ${ageOf(p) ?? "?"} anos${p.bioSrc === "e" ? ' <span class="mute small" title="Idade ou país estimados">est.</span>' : ""}`;
const roleChip = p => `<span class="role">${esc(p.role)}</span>${p.igl ? ' <span class="role igl">IGL</span>' : ""}`;
const ratingCls = r => r >= 1.1 ? "good" : r < 0.9 ? "bad" : "";

// ---------- Ícones ----------
const ICON = {
  elim: '<svg viewBox="0 0 16 16"><path fill="currentColor" d="M8 1.5a6 6 0 0 0-6 6c0 2 1 3.4 2.4 4.2V14h7.2v-2.3C13 10.9 14 9.5 14 7.5a6 6 0 0 0-6-6zm-2.4 7.7a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8zm4.8 0a1.4 1.4 0 1 1 0-2.8 1.4 1.4 0 0 1 0 2.8z"/></svg>',
  bomb: '<svg viewBox="0 0 16 16"><circle cx="7" cy="9.5" r="5" fill="currentColor"/><path d="M10.5 5.5 12.5 3.5M12 2h2v2" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>',
  defuse: '<svg viewBox="0 0 16 16"><path fill="currentColor" d="M3 2h4v5H3zM9 2h4v5H9zM4 8h8l-1.5 6h-5z"/></svg>',
  time: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="2" fill="none"/><path d="M8 4.5V8l2.5 1.5" stroke="currentColor" stroke-width="2" fill="none"/></svg>'
};
function mapArt(m) {
  const s = E.rngFrom(E.hashStr(m.id));
  let blocks = "";
  for (let i = 0; i < 9; i++) blocks += `<rect x="${s.int(0, 140)}" y="${s.int(0, 100)}" width="${s.int(18, 60)}" height="${s.int(10, 40)}" fill="#000" opacity="${(0.08 + s() * 0.14).toFixed(2)}"/>`;
  return `<svg viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g${m.id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${m.color}"/><stop offset="1" stop-color="#15171c"/></linearGradient></defs><rect width="160" height="120" fill="url(#g${m.id})"/>${blocks}<path d="M0 92 L160 70 L160 120 L0 120Z" fill="#000" opacity=".25"/></svg>`;
}


// ================= PARTIDA =================
const firstTwo = teamsSorted().filter(playable);
const M = {
  stage: "setup", a: firstTwo[0]?.id, b: firstTwo[2]?.id || firstTwo[1]?.id, bo: 3, veto: "auto", mode: "live", rules: "MR12", seed: "",
  vetoLog: [], sides: [], rng: null, seedNum: 0, series: null, snap: null, live: null, tab: 0, side: "both", detail: false, round: null
};
function renderPartida() {
  if (M.stage === "setup") return renderSetup();
  if (M.stage === "veto") return renderVeto();
  if (M.stage === "live") return renderLive();
  return renderResult();
}
function rosterTable(t) {
  return `<div class="scroll"><table><thead><tr><th>Jogador</th><th>Função</th><th class="n">OVR</th><th class="n">Mira</th><th class="n">Tática</th><th class="n">Mental</th></tr></thead><tbody>${
    t.players.map(P).filter(Boolean).map(p => `<tr><td><b>${esc(p.nick)}</b></td><td>${roleChip(p)}${srcMark(p)}</td><td class="n ovr">${E.ovr(p)}</td><td class="n">${grp(p, "mira")}</td><td class="n">${grp(p, "tatica")}</td><td class="n">${grp(p, "mental")}</td></tr>`).join("")
  }</tbody></table></div>`;
}
function mapPool(t, other) {
  return `<div style="display:grid;gap:5px">${curMaps().map(m => { const v = t.maps[m.id] || 75; const o = other ? other.maps[m.id] || 75 : null;
    return `<div class="mp"><span>${m.name}</span><div class="bar"><i style="width:${v}%;background:${o !== null && v > o ? "var(--good)" : "var(--ct)"}"></i></div><span class="n">${v}</span></div>`; }).join("")}</div>`;
}
function teamColumn(side) {
  const t = Tm(M[side]), o = Tm(M[side === "a" ? "b" : "a"]);
  const opts = teamOptions(M[side]);
  return `<div class="panel" style="display:grid;gap:14px">
    <label>Equipe ${side === "a" ? "A" : "B"}<select id="sel-${side}">${opts}</select></label>
    ${t ? `<div class="row">${badge(t, "lg")}<div><h2>${esc(t.name)}</h2><div class="mute small">${vrsLabel(t)} · força ${teamOvr(t)}</div></div></div>
    ${rosterTable(t)}<div><h3 style="margin-bottom:6px">Mapas</h3>${mapPool(t, o)}</div>` : '<p class="mute">Escolha uma equipe.</p>'}
  </div>`;
}
const seg = (id, val, opts) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(v) === String(val) ? "on" : ""}">${l}</button>`).join("")}</div>`;
function renderSetup() {
  const el = $("#v-partida");
  el.innerHTML = `<div class="row sp" style="margin-bottom:16px"><div><h1>Nova partida</h1><p class="mute" style="margin:6px 0 0">Escolha as equipes, o formato da série e como o pick &amp; ban será feito.</p></div></div>
  <div class="panel row" style="gap:18px;margin-bottom:16px;align-items:flex-end">
    <label>Formato${seg("s-bo", M.bo, [[1, "MD1"], [2, "MD2"], [3, "MD3"], [5, "MD5"]])}</label>
    <label>Pick &amp; ban${seg("s-veto", M.veto, [["auto", "Automático"], ["manual", "Manual"]])}</label>
    <label>Simulação${seg("s-mode", M.mode, [["live", "Ao vivo"], ["instant", "Instantânea"]])}</label>
    <label>Regras<select id="s-rules"><option value="MR12" ${M.rules === "MR12" ? "selected" : ""}>MR12 (CS2)</option><option value="MR15" ${M.rules === "MR15" ? "selected" : ""}>MR15 (CS:GO)</option></select></label>
    <label>Seed (opcional)<input type="text" id="s-seed" inputmode="numeric" placeholder="aleatória" value="${esc(M.seed)}" style="width:130px"></label>
    <button class="btn go" id="s-start" style="margin-left:auto">Ir para o pick &amp; ban</button>
  </div>
  <div class="grid2">${teamColumn("a")}${teamColumn("b")}</div>`;
  el.querySelector("#sel-a").onchange = e => { M.a = e.target.value; renderSetup(); };
  el.querySelector("#sel-b").onchange = e => { M.b = e.target.value; renderSetup(); };
  for (const [id, key] of [["s-bo", "bo"], ["s-veto", "veto"], ["s-mode", "mode"]]) el.querySelector("#" + id).onclick = e => { const b = e.target.closest("button"); if (!b) return; M[key] = key === "bo" ? +b.dataset.v : b.dataset.v; renderSetup(); };
  el.querySelector("#s-rules").onchange = e => M.rules = e.target.value;
  el.querySelector("#s-seed").oninput = e => M.seed = e.target.value.replace(/\D/g, "");
  el.querySelector("#s-start").onclick = () => {
    if (!playable(Tm(M.a)) || !playable(Tm(M.b))) return toast("As duas equipes precisam de 5 jogadores.");
    if (M.a === M.b) return toast("Escolha duas equipes diferentes.");
    M.seedNum = M.seed ? (+M.seed >>> 0) : Math.floor(Math.random() * 2 ** 31);
    M.rng = E.rngFrom(M.seedNum ^ 0x9e3779b9);
    M.vetoLog = []; M.sides = [];
    M.stage = "veto";
    if (M.veto === "auto") runAutoVeto(); else renderVeto();
  };
}

// ---------- Veto ----------
const vetoTeams = () => [Tm(M.a), Tm(M.b)];
function remainingMaps() { const used = new Set(M.vetoLog.map(x => x.map)); return curMaps().map(m => m.id).filter(id => !used.has(id)); }
function vetoDone() { return M.vetoLog.length === E.vetoSteps(M.bo).length + (M.bo === 2 ? 0 : 1); }
function applyVeto(map) {
  const steps = E.vetoSteps(M.bo); const s = steps[M.vetoLog.length];
  M.vetoLog.push({ ...s, map });
  if (M.vetoLog.length === steps.length) { if (M.bo !== 2) M.vetoLog.push({ action: "decider", team: -1, map: remainingMaps()[0] }); prepareSides(); }
}
function prepareSides() {
  M.sides = M.vetoLog.filter(e => e.action === "pick" || e.action === "decider").map(e => {
    const knife = e.action === "decider";
    const chooser = knife ? (M.rng() < 0.5 ? 0 : 1) : 1 - e.team;
    return { map: e.map, pickedBy: knife ? -1 : e.team, sideChooser: chooser, knife, side: null };
  });
  if (M.veto === "auto") M.sides.forEach(s => s.side = E.aiSideChoice(vetoTeams()[s.sideChooser], s.map, M.rng));
}
function runAutoVeto() {
  const teams = vetoTeams();
  const step = () => {
    if (M.stage !== "veto") return;
    if (!vetoDone()) {
      const s = E.vetoSteps(M.bo)[M.vetoLog.length];
      applyVeto(E.aiVetoChoice(s.action, teams[s.team], teams[1 - s.team], remainingMaps(), M.rng));
      renderVeto();
      setTimeout(step, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 420);
    }
  };
  renderVeto(); setTimeout(step, 300);
}
function renderVeto() {
  const el = $("#v-partida"), teams = vetoTeams(), steps = E.vetoSteps(M.bo);
  const done = vetoDone(), cur = steps[M.vetoLog.length];
  const status = id => M.vetoLog.find(x => x.map === id);
  const canClick = M.veto === "manual" && !done;
  const verb = { ban: "removeu", pick: "escolheu" };
  const prompt = done ? "Veto concluído." : `Vez de <b>${esc(teams[cur.team].name)}</b>: ${cur.action === "ban" ? "banir" : "escolher"} um mapa.`;
  const sidesReady = done && M.sides.every(s => s.side);
  el.innerHTML = `<div class="row sp" style="margin-bottom:14px"><div><h1>Pick &amp; ban · MD${M.bo}</h1><p class="mute" style="margin:6px 0 0">${badge(teams[0])} ${esc(teams[0].name)} &nbsp;vs&nbsp; ${esc(teams[1].name)} ${badge(teams[1])}</p></div>
    <button class="btn" id="v-back">Voltar</button></div>
  <div class="livegrid" style="margin-top:0"><div class="panel"><p style="margin:0 0 12px">${prompt}</p><div class="maps">${curMaps().map(m => {
    const st = status(m.id); const cls = st ? (st.action === "ban" ? "ban" : st.action === "pick" ? "pick" : "dec") : (canClick ? "can" : "");
    const lab = st ? (st.action === "decider" ? "Decisivo" : `${esc(teams[st.team].tag)} ${st.action === "ban" ? "baniu" : "escolheu"}`) : "";
    return `<button type="button" class="mapc ${cls}" data-m="${m.id}" ${canClick && !st ? "" : "disabled"} aria-label="${m.name}">${mapArt(m)}${lab ? `<span class="st">${lab}</span>` : ""}<span class="nm">${m.name}</span></button>`;
  }).join("")}</div></div>
  <div class="panel"><h3 style="margin-bottom:10px">Sequência</h3><ol class="steps">${steps.map((s, i) => { const d = M.vetoLog[i];
      return `<li class="${i === M.vetoLog.length ? "now" : ""}">${i + 1}. ${esc(teams[s.team].name)} ${d ? `${verb[s.action]} <b>${mapById(d.map).name}</b>` : `<span class="mute">${s.action === "ban" ? "bane" : "escolhe"}…</span>`}</li>`; }).join("")}
    <li>${done ? `<b>${mapById(M.vetoLog[M.vetoLog.length - 1].map).name}</b> sobrou como decisivo` : '<span class="mute">Mapa decisivo: o que sobrar</span>'}</li></ol>
    ${done ? `<h3 style="margin:16px 0 8px">Lados</h3><div style="display:grid;gap:8px">${M.sides.map((s, i) => `<div class="row sp" style="background:#13161b;padding:8px 10px;border-radius:4px">
      <span><b>${mapById(s.map).name}</b> <span class="mute small">${s.knife ? `${esc(teams[s.sideChooser].tag)} venceu a faca` : `escolha de ${esc(teams[s.pickedBy].tag)}`}</span></span>
      ${s.side ? `<span>${esc(teams[s.sideChooser].tag)} começa de <b class="${s.side === "CT" ? "ctc" : "tc"}">${SIDE[s.side]}</b></span>` :
        `<span class="row" style="gap:6px"><span class="small">${esc(teams[s.sideChooser].tag)} escolhe:</span><button class="btn sm ctb" data-i="${i}" data-s="CT">CT</button><button class="btn sm go" data-i="${i}" data-s="T">TR</button></span>`}</div>`).join("")}</div>` : ""}
    ${sidesReady ? `<button class="btn go" id="v-play" style="width:100%;margin-top:14px">Começar a série</button>` : ""}
  </div></div>`;
  el.querySelector("#v-back").onclick = () => { M.stage = "setup"; renderSetup(); };
  el.querySelectorAll(".mapc.can").forEach(b => b.onclick = () => { applyVeto(b.dataset.m); renderVeto(); });
  el.querySelectorAll("[data-s]").forEach(b => b.onclick = () => { M.sides[+b.dataset.i].side = b.dataset.s; renderVeto(); });
  const play = el.querySelector("#v-play"); if (play) play.onclick = startSeries;
}
function startSeries() {
  const [A, B] = vetoTeams();
  const plan = M.sides.map(s => ({ ...s, startSideA: s.sideChooser === 0 ? s.side : (s.side === "CT" ? "T" : "CT") }));
  const series = E.simulateSeries(A, B, db.players, plan, { seed: M.seedNum, rules: E.RULESETS[M.rules] });
  series.rules = M.rules; series.veto = M.vetoLog; series.plan = plan; series.date = new Date().toISOString();
  series.snap = [A, B].map(t => ({ id: t.id, name: t.name, tag: t.tag, color: t.color }));
  M.series = series; M.tab = 0; M.side = "both"; M.round = null;
  hist.unshift({ id: Date.now(), series }); hist = hist.slice(0, 25); saveHist();
  if (M.mode === "live") { M.live = { mi: 0, ri: 0, ei: 0, speed: M.live?.speed || 1, paused: false, timer: null }; M.stage = "live"; renderLive(); tickLive(); }
  else { M.stage = "result"; renderResult(); }
}

// ---------- Ao vivo ----------
function liveDelay() { return 700 / M.live.speed; }
function tickLive() {
  clearTimeout(M.live.timer);
  if (M.stage !== "live" || M.live.paused) return;
  const L = M.live, s = M.series, map = s.maps[L.mi];
  if (!map) { M.stage = "result"; return renderResult(); }
  const rd = map.rounds[L.ri];
  let wait = liveDelay();
  if (!rd) { // mapa terminou
    L.mi++; L.ri = 0; L.ei = 0; wait = liveDelay() * 4;
    if (!s.maps[L.mi]) { M.stage = "result"; renderResult(); return; }
  } else if (L.ei < rd.events.length) { L.ei++; }
  else { L.ri++; L.ei = 0; wait = liveDelay() * 1.8; }
  renderLive();
  L.timer = setTimeout(tickLive, wait);
}
function liveStats(map, uptoRound, uptoEvent) {
  const st = {};
  for (const id of Object.keys(map.stats)) st[id] = { k: 0, d: 0, a: 0 };
  map.rounds.slice(0, uptoRound + 1).forEach((r, i) => {
    const evs = i === uptoRound ? r.events.slice(0, uptoEvent) : r.events;
    for (const e of evs) if (e.type === "kill") { st[e.killer].k++; st[e.victim].d++; if (e.assist) { const aid = Object.keys(map.stats).find(id => map.stats[id].nick === e.assist); if (aid) st[aid].a++; } }
  });
  return st;
}
function sbHtml(s, map, score, sides, label) {
  const sn = s.snap;
  const sd = i => sides ? `<div class="sd ${sides[i] === "CT" ? "ctc" : "tc"}">${SIDE[sides[i]]}</div>` : "";
  return `<div class="sb"><div class="tm">${badge(sn[0], "lg")}<div><div class="tn">${esc(sn[0].name)}</div>${sd(0)}</div></div>
    <div><div class="sc"><span>${score[0]}</span><span class="mute" style="font-size:.5em">:</span><span>${score[1]}</span></div><div class="ser">${label}</div></div>
    <div class="tm r">${badge(sn[1], "lg")}<div><div class="tn">${esc(sn[1].name)}</div>${sd(1)}</div></div></div>`;
}
function eventLine(e, snap) {
  if (e.type === "kill") {
    const kc = e.ks === "CT" ? "ct" : "t", vc = e.ks === "CT" ? "t" : "ct";
    return `<div><b class="${kc}">${esc(e.kn)}</b>${e.assist ? `<span class="mute">+ ${esc(e.assist)}${e.flash ? " (flash)" : ""}</span>` : ""}<span class="mute">${esc(e.w)}</span>${e.hs ? '<span class="hs">HS</span>' : ""}<b class="${vc}">${esc(e.vn)}</b></div>`;
  }
  if (e.type === "plant") return `<div class="sys">${esc(e.p)} plantou a bomba no bomb ${e.site}</div>`;
  if (e.type === "defuse") return `<div class="sys">${esc(e.p)} desarmou a bomba${e.kit ? " com kit" : " sem kit"}</div>`;
  if (e.type === "explode") return `<div class="sys">A bomba explodiu</div>`;
  if (e.type === "save") return `<div class="sys">${esc(e.team)} salvou ${e.n} jogador${e.n > 1 ? "es" : ""}</div>`;
  if (e.type === "clutch") return `<div class="sys"><b>${esc(e.p)}</b> venceu um clutch 1v${e.vs}</div>`;
  if (e.type === "timeout") return `<div class="sys">${esc(e.team)} pediu pausa tática</div>`;
  return "";
}
function stripHtml(map, snap, upto, sel) {
  const rows = [0, 1].map(ti => {
    let prevSide = null;
    return `<div class="lab">${miniBadge(snap[ti])}</div><div class="strip" style="margin:0">${map.rounds.slice(0, upto).map((r, i) => {
      const half = i > 0 && r.sides[0] !== map.rounds[i - 1].sides[0];
      const won = r.winner === ti;
      return `<button type="button" class="rd ${won ? (r.sides[ti] === "CT" ? "ct" : "t") : ""} ${half ? "half" : ""} ${sel === i ? "sel" : ""}" data-r="${i}" title="Rodada ${r.n}: ${REASON[r.reason]}">${won ? ICON[r.reason] : ""}</button>`;
    }).join("")}</div>`;
  });
  return `<div class="strips">${rows.join("")}</div>`;
}
// ELO em jogo numa série da temporada (e o resultado, depois que ela termina).
function eloStakes(s, done) {
  const x = M.back && M.back.elo; if (!x) return "";
  const sg = v => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v);
  const side = i => `<div><b>${esc(s.snap[i].tag)}</b> <span class="mute small">ELO ${x.el[i]}</span><div class="small">vitória <span class="good">${sg(x.stk[i][0])}</span> · derrota <span class="bad">${sg(x.stk[i][1])}</span>${done ? ` · <b>${sg(x.ed[i])}</b> (fica com ${x.el[i] + x.ed[i]})` : ""}</div></div>`;
  return `<div class="panel" style="margin-top:12px"><div class="row sp" style="gap:16px;flex-wrap:wrap"><h3>ELO interno em jogo</h3>${side(0)}${side(1)}<span class="note" style="margin:0;max-width:340px">${esc(x.tier)} (peso ${x.k}). Quanto maior a diferença de ELO, menos o favorito ganha e mais perde.${x.sw ? " Vitória por 2 ou mais mapas de diferença vale 15% a mais." : " MD1 vale 80%."} Equipe com elenco novo ganha e perde 80% a mais até o ELO se acertar. Esse ELO mede a força para o motor e as zebras; o ranking que vale para convites é o VRS.</span></div></div>`;
}
function renderLive() {
  const el = $("#v-partida"), s = M.series, L = M.live, map = s.maps[Math.min(L.mi, s.maps.length - 1)];
  const ri = Math.min(L.ri, map.rounds.length - 1);
  const rd = map.rounds[ri];
  const shown = L.ri >= map.rounds.length ? map.rounds.length : L.ri + (L.ei >= rd.events.length ? 1 : 0);
  const done = L.ri >= map.rounds.length || (L.ri === map.rounds.length - 1 && L.ei >= rd.events.length);
  const score = shown ? map.rounds[shown - 1].score : [0, 0];
  const wins = [0, 0]; s.maps.slice(0, L.mi).forEach(m => wins[m.winner]++);
  if (done) wins[map.winner]++;
  const lab = `Mapa ${L.mi + 1} · ${map.mapName} · série ${wins[0]}–${wins[1]}${rd.ot ? " · prorrogação " + rd.ot : ""}`;
  const st = liveStats(map, ri, L.ri > ri ? rd.events.length : L.ei);
  const evs = rd.events.slice(0, L.ri > ri ? rd.events.length : L.ei);
  const endShown = L.ei >= rd.events.length || L.ri > ri;
  const tables = [0, 1].map(ti => {
    const lo = rd.loadout[ti];
    return `<div class="scroll"><table><thead><tr><th>${esc(s.snap[ti].tag)} <span class="mute">${esc(s.snap[ti].name)}</span></th><th class="n">K</th><th class="n">D</th><th class="n">A</th><th>Arma</th><th class="n">$</th></tr></thead><tbody>${lo.map(p => {
      const nick = map.stats[p.id].nick, dead = evs.some(e => e.type === "kill" && e.victim === p.id);
      return `<tr style="${dead ? "opacity:.45" : ""}"><td><b>${esc(nick)}</b></td><td class="n">${st[p.id].k}</td><td class="n">${st[p.id].d}</td><td class="n">${st[p.id].a}</td><td class="small">${esc(p.w)}${p.ar === 2 ? " · capacete" : p.ar ? " · colete" : ""}${p.kit ? " · kit" : ""}</td><td class="n small">${fmt$(p.m)}</td></tr>`;
    }).join("")}</tbody></table></div>`;
  }).join("");
  const buyLine = `${esc(s.snap[0].tag)}: ${E.BUY_LABEL[rd.buys[0]]} (${fmt$(rd.equip[0])}) · ${esc(s.snap[1].tag)}: ${E.BUY_LABEL[rd.buys[1]]} (${fmt$(rd.equip[1])})`;
  el.innerHTML = `<div class="row sp" style="margin-bottom:12px"><h2><span class="dot"></span>Ao vivo</h2>
    <div class="row">${seg("l-speed", L.speed, [[1, "1x"], [2, "2x"], [4, "4x"], [10, "10x"]])}
    ${M.back ? '<button class="btn" id="l-back">Voltar à temporada</button>' : ""}<button class="btn" id="l-pause">${L.paused ? "Continuar" : "Pausar"}</button><button class="btn" id="l-skipmap">Pular mapa</button><button class="btn go" id="l-end">Ver resultado</button></div></div>
  ${sbHtml(s, map, score, rd.sides, lab)}
  <div class="panel" style="margin-top:12px">${stripHtml(map, s.snap, shown, -1)}</div>
  <div class="livegrid"><div class="panel" style="display:grid;gap:14px">${tables}</div>
    <div class="panel"><h3>Rodada ${rd.n}${rd.ot ? ` <span class="mute small">prorrogação ${rd.ot}</span>` : ""}</h3><p class="small mute" style="margin:4px 0 10px">${buyLine}</p>
    <div class="feed">${evs.map(e => eventLine(e, s.snap)).join("")}${endShown ? `<div class="sys"><b>${esc(s.snap[rd.winner].name)}</b> vence a rodada (${REASON[rd.reason]}, ${SIDE[rd.winSide]})${rd.mvp ? " · MVP " + esc(rd.mvp) : ""}</div>` : ""}</div></div></div>`;
  el.insertAdjacentHTML("beforeend", eloStakes(s, false));
  el.querySelector("#l-speed").onclick = e => { const b = e.target.closest("button"); if (!b) return; L.speed = +b.dataset.v; renderLive(); };
  el.querySelector("#l-pause").onclick = () => { L.paused = !L.paused; renderLive(); if (!L.paused) tickLive(); };
  el.querySelector("#l-skipmap").onclick = () => { L.ri = map.rounds.length - 1; L.ei = map.rounds[L.ri].events.length; renderLive(); };
  el.querySelector("#l-end").onclick = () => { clearTimeout(L.timer); M.stage = "result"; renderResult(); };
  const lb = el.querySelector("#l-back"); if (lb) lb.onclick = () => { clearTimeout(L.timer); SS.event = M.back.event; M.back = null; M.stage = "setup"; go("temporada"); };
}

// ---------- Resultado / box score ----------
const BASIC = [["K–D", r => `${r.s.k}–${r.s.d}`], ["+/–", r => `<span class="${r.d.diff > 0 ? "good" : r.d.diff < 0 ? "bad" : ""}">${r.d.diff > 0 ? "+" : ""}${r.d.diff}</span>`], ["ADR", r => f1(r.d.adr)], ["KAST", r => f1(r.d.kast) + "%"]];
const DETAIL = [["HS%", r => f0(r.d.hsp) + "%"], ["A (flash)", r => `${r.s.a} (${r.s.fa})`], ["Abertura", r => `${r.s.fk}–${r.s.fd}`], ["2K", r => r.s.mk2], ["3K", r => r.s.mk3], ["4K", r => r.s.mk4], ["Ace", r => r.s.mk5], ["Clutch", r => `${r.s.cw}/${r.s.ca}`], ["Trocas", r => r.s.trades], ["AWP K", r => r.s.awpk], ["Bombas", r => `${r.s.plants}/${r.s.defuses}`], ["Swing", r => r.d.swing == null ? "" : `<span class="${r.d.swing > 0 ? "good" : r.d.swing < 0 ? "bad" : ""}">${r.d.swing > 0 ? "+" : r.d.swing < 0 ? "−" : ""}${f2(Math.abs(r.d.swing))}%</span>`]];
function boxScore(maps, snap, side, detail) {
  const agg = E.aggregate(maps, side);
  const cols = detail ? [...BASIC, ...DETAIL] : BASIC;
  return [0, 1].map(ti => {
    const rows = Object.values(agg).filter(r => r.team === snap[ti].id).sort((a, b) => b.d.rating - a.d.rating);
    return `<div class="scroll"><table class="boxt"><thead><tr><th>${miniBadge(snap[ti])} <span class="tn">${esc(snap[ti].name)}</span></th>${cols.map(c => `<th class="n">${c[0]}</th>`).join("")}<th class="n">Rating</th></tr></thead><tbody>${
      rows.map(r => `<tr><td><b>${esc(r.nick)}</b> <span class="mute small rl">${esc(r.role)}</span></td>${cols.map(c => `<td class="n">${c[1](r)}</td>`).join("")}<td class="n rt ${ratingCls(r.d.rating)}">${f2(r.d.rating)}</td></tr>`).join("")
    }</tbody></table></div>`;
  }).join('<div style="height:10px"></div>');
}
function mvpOf(maps) {
  const agg = Object.values(E.aggregate(maps)); agg.sort((a, b) => b.d.rating - a.d.rating); return agg[0];
}
function econChart(map, snap) {
  return `<div class="fig" id="econ"><svg></svg></div>`;
}
function drawEcon(map, snap) {
  const box = document.getElementById("econ"); if (!box) return;
  const s = box.querySelector("svg");
  const c0 = lineColor(snap, 0), c1 = lineColor(snap, 1);
  const draw = () => {
    const Wd = s.clientWidth, H = s.clientHeight, ml = 46, mr = 10, mt = 10, mb = 24;
    const n = map.rounds.length, max = Math.max(30000, ...map.rounds.flatMap(r => r.equip));
    const x = i => ml + (n === 1 ? 0 : i * (Wd - ml - mr) / (n - 1)), y = v => mt + (H - mt - mb) * (1 - v / max);
    let g = "";
    for (const v of [0, 10000, 20000, 30000].filter(v => v <= max)) g += `<line x1="${ml}" x2="${Wd - mr}" y1="${y(v)}" y2="${y(v)}" stroke="#2a2f39"/><text x="${ml - 6}" y="${y(v) + 4}" text-anchor="end">${v / 1000}k</text>`;
    map.rounds.forEach((r, i) => { if (i > 0 && r.sides[0] !== map.rounds[i - 1].sides[0]) g += `<line x1="${(x(i) + x(i - 1)) / 2}" x2="${(x(i) + x(i - 1)) / 2}" y1="${mt}" y2="${H - mb}" stroke="#4a5160" stroke-dasharray="3 3"/>`; });
    const step = Wd < 520 ? 4 : 2;
    map.rounds.forEach((r, i) => { if (i % step === 0) g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${r.n}</text>`; });
    [c0, c1].forEach((c, ti) => {
      g += `<polyline fill="none" stroke="${esc(c)}" stroke-width="2.5" points="${map.rounds.map((r, i) => x(i) + "," + y(r.equip[ti])).join(" ")}"/>`;
      map.rounds.forEach((r, i) => { g += `<circle cx="${x(i)}" cy="${y(r.equip[ti])}" r="${r.winner === ti ? 3.5 : 2}" fill="${esc(c)}"/>`; });
    });
    s.innerHTML = g;
  };
  draw();
  if (window.__econRO) window.__econRO.disconnect();
  window.__econRO = new ResizeObserver(draw); window.__econRO.observe(s);
}
function roundDetail(map, snap, i) {
  const r = map.rounds[i]; if (!r) return "";
  return `<div class="panel" style="margin-top:12px"><div class="row sp"><h3>Rodada ${r.n}: ${esc(snap[r.winner].name)} vence (${REASON[r.reason]})</h3><span class="mute small">placar ${r.score[0]}–${r.score[1]}</span></div>
    <p class="small mute" style="margin:6px 0 10px">${[0, 1].map(t => `${esc(snap[t].tag)} ${SIDE[r.sides[t]]}: ${E.BUY_LABEL[r.buys[t]]}, equipamento ${fmt$(r.equip[t])}, caixa inicial ${fmt$(r.moneyStart[t])}`).join(" · ")}</p>
    <div class="feed" style="max-height:none">${r.events.map(e => eventLine(e, snap)).join("")}</div></div>`;
}
function halvesText(map) {
  return map.halves.map((h, i) => `${i < 2 ? (i + 1) + "º tempo" : "Prorr. " + Math.ceil((i - 1) / 2) + (i % 2 ? " (2ª)" : " (1ª)")} ${h[0]}–${h[1]}`).join(" · ");
}
function renderResult() {
  const el = $("#v-partida"), s = M.series, sn = s.snap;
  const tabs = ["Série", ...s.maps.map((m, i) => `${m.mapName} ${m.score[0]}–${m.score[1]}`)];
  const isMap = M.tab > 0, maps = isMap ? [s.maps[M.tab - 1]] : s.maps, map = maps[0];
  const mvp = mvpOf(maps);
  const sel = M.round;
  const backBar = M.back ? `<div class="panel row sp" style="margin-bottom:12px"><span class="small">Série da temporada · ${esc(M.back.stage)}${M.back.warn ? ' · <span class="bad">o elenco mudou desde o jogo; os detalhes re-simulados podem diferir do placar salvo</span>' : ""}</span><button class="btn sm" id="r-back">${M.back.event ? "Voltar ao torneio" : "Voltar à temporada"}</button></div>` : "";
  el.innerHTML = backBar + `<div class="row sp" style="margin-bottom:12px"><h1>Resultado</h1><div class="row"><button class="btn" id="r-copy">Copiar box score</button><button class="btn" id="r-rematch">Revanche</button><button class="btn go" id="r-new">Nova partida</button></div></div>
  ${sbHtml(s, null, s.bo > 1 ? s.wins : s.maps[0].score, null, `MD${s.bo} · ${s.winner === -1 ? "empate" : esc(sn[s.winner].name) + " vence"} · seed ${s.seed}`)}
  <div class="row" style="margin-top:10px;gap:8px">${s.maps.map((m, i) => `<span class="role" style="padding:5px 10px;font-size:13px">${m.mapName} <b>${m.score[0]}–${m.score[1]}</b> · ${m.plan.knife ? "decisivo" : "escolha " + esc(sn[m.plan.pickedBy].tag)}${m.ot ? " · " + m.ot + "x prorr." : ""}</span>`).join("")}</div>
  <div class="tabs" id="r-tabs">${tabs.map((t, i) => `<button type="button" data-t="${i}" class="${i === M.tab ? "on" : ""}">${t}</button>`).join("")}</div>
  ${isMap ? `<div class="panel"><div class="row sp"><h2>${map.mapName}</h2><span class="mute small">${halvesText(map)}</span></div>
     <p class="small mute" style="margin:4px 0 12px">${esc(sn[map.plan.sideChooser].name)} escolheu começar de ${SIDE[map.plan.side]}${map.plan.knife ? " após vencer a faca" : ""}. Clique numa rodada para ver os detalhes.</p>
     ${stripHtml(map, sn, map.rounds.length, sel)}</div>
     ${sel !== null ? roundDetail(map, sn, sel) : ""}` : ""}
  <div class="livegrid"><div class="panel"><div class="row sp" style="margin-bottom:10px"><h3>Box score${isMap ? "" : " da série"}</h3>
      <div class="row">${seg("r-side", M.side, [["both", "Ambos"], ["CT", "CT"], ["T", "TR"]])}<label class="chk"><input type="checkbox" id="r-detail" ${M.detail ? "checked" : ""}>Detalhado</label></div></div>
      ${boxScore(maps, sn, M.side, M.detail)}
      <p class="note" style="margin:10px 0 0">Rating 3.0: kills (25%), Round Swing (33%), dano, sobrevivência, KAST e multi-kills, com kills, mortes e dano pesados pelo equipamento de cada duelo. Swing: quanto o jogador mudou, em média por rodada, a chance de o time vencer a rodada. Clutch: vencidos/tentados. Bombas: plantadas/desarmadas.</p></div>
    <div style="display:grid;gap:16px;align-content:start">
      <div class="panel"><h3 style="margin-bottom:10px">MVP ${isMap ? "do mapa" : "da série"}</h3>${mvp ? `<div class="mvp">${badge(sn[sn[0].id === mvp.team ? 0 : 1], "lg")}<div><div class="cond" style="font-size:30px;font-weight:700">${esc(mvp.nick)}</div><div class="mute small">${mvp.s.k}–${mvp.s.d} · ADR ${f1(mvp.d.adr)} · KAST ${f1(mvp.d.kast)}% · rating <b class="good">${f2(mvp.d.rating)}</b></div></div></div>` : ""}</div>
      ${isMap ? `<div class="panel"><h3>Economia</h3><p class="small mute" style="margin:2px 0 8px">Valor do equipamento por rodada. Pontos maiores marcam rodadas vencidas.</p>
        <div class="row small" style="gap:14px;margin-bottom:6px"><span><b style="color:${esc(sn[0].color)}">━</b> ${esc(sn[0].tag)}</span><span><b style="color:${esc(lineColor(sn, 1))}">━</b> ${esc(sn[1].tag)}</span></div>${econChart(map, sn)}</div>
        <div class="panel"><h3 style="margin-bottom:8px">Resumo do mapa</h3>${mapSummary(map, sn)}</div>` : `<div class="panel"><h3 style="margin-bottom:8px">Pick &amp; ban</h3><ol class="steps">${s.veto.map(v => `<li>${v.action === "decider" ? `<b>${mapById(v.map).name}</b> sobrou` : `${esc(sn[v.team].name)} ${v.action === "ban" ? "removeu" : "escolheu"} <b>${mapById(v.map).name}</b>`}</li>`).join("")}</ol></div>`}
    </div></div>`;
  el.querySelector("#r-tabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; M.tab = +b.dataset.t; M.round = null; renderResult(); };
  el.querySelector("#r-side").onclick = e => { const b = e.target.closest("button"); if (!b) return; M.side = b.dataset.v; renderResult(); };
  el.querySelector("#r-detail").onchange = e => { M.detail = e.target.checked; renderResult(); };
  el.querySelectorAll(".strip .rd").forEach(b => b.onclick = () => { M.round = +b.dataset.r === M.round ? null : +b.dataset.r; renderResult(); });
  el.querySelector("#r-new").onclick = () => { M.back = null; M.stage = "setup"; renderSetup(); };
  const rb = el.querySelector("#r-back"); if (rb) rb.onclick = () => { SS.event = M.back.event; M.back = null; M.stage = "setup"; go("temporada"); };
  el.querySelector("#r-rematch").onclick = () => {
    if (!Tm(s.teams[0]) || !Tm(s.teams[1])) return toast("Uma das equipes não existe mais.");
    M.a = s.teams[0]; M.b = s.teams[1]; M.bo = s.bo; M.vetoLog = s.veto.map(v => ({ ...v }));
    M.sides = s.plan.map(p => ({ ...p }));
    M.seedNum = Math.floor(Math.random() * 2 ** 31); M.rng = E.rngFrom(M.seedNum); M.stage = "veto"; renderVeto();
  };
  el.insertAdjacentHTML("beforeend", eloStakes(s, true));
  el.querySelector("#r-copy").onclick = async () => {
    const lines = [`${sn[0].name} ${s.wins[0]}–${s.wins[1]} ${sn[1].name} (MD${s.bo}, seed ${s.seed})`, ...s.maps.map(m => `${m.mapName}: ${m.score[0]}–${m.score[1]}`), ""];
    const agg = E.aggregate(maps, M.side);
    for (const t of sn) { lines.push(t.name); for (const r of Object.values(agg).filter(r => r.team === t.id).sort((a, b) => b.d.rating - a.d.rating)) lines.push(`  ${r.nick.padEnd(12)} ${String(r.s.k).padStart(2)}-${String(r.s.d).padEnd(2)}  ADR ${f1(r.d.adr).padStart(5)}  KAST ${f1(r.d.kast).padStart(5)}%  ${f2(r.d.rating)}`); }
    try { await navigator.clipboard.writeText(lines.join("\n")); toast("Box score copiado."); } catch (e) { toast("O navegador bloqueou a cópia."); }
  };
  if (isMap) drawEcon(map, sn);
}
function mapSummary(map, sn) {
  const c = (ti, f) => map.rounds.filter(r => r.winner === ti && f(r)).length;
  const rows = [
    ["Rodadas de CT vencidas", ti => c(ti, r => r.sides[ti] === "CT")],
    ["Rodadas de TR vencidas", ti => c(ti, r => r.sides[ti] === "T")],
    ["Pistolas vencidas", ti => c(ti, r => r.buys[0] === "pistol")],
    ["Rodadas de eco/força vencidas", ti => c(ti, r => ["eco", "force"].includes(r.buys[ti]) && r.buys[1 - ti] === "full")],
    ["Bombas explodidas", ti => c(ti, r => r.reason === "bomb")],
    ["Desarmes", ti => c(ti, r => r.reason === "defuse")],
    ["Clutches", ti => c(ti, r => r.clutch)],
    ["Maior sequência", ti => { let best = 0, cur = 0; for (const r of map.rounds) { cur = r.winner === ti ? cur + 1 : 0; best = Math.max(best, cur); } return best; }]
  ];
  return `<table><thead><tr><th></th><th class="n">${esc(sn[0].tag)}</th><th class="n">${esc(sn[1].tag)}</th></tr></thead><tbody>${rows.map(([l, f]) => `<tr><td>${l}</td><td class="n">${f(0)}</td><td class="n">${f(1)}</td></tr>`).join("")}</tbody></table>`;
}

// ================= EQUIPES =================
const EQ = { region: "Todas", sort: "vrs" };
// Escudos: todas as equipes da base e as da temporada (as organizações novas só existem nela).
const CREST = { open: false, q: "" };
function crestTeams() {
  const m = {};
  for (const t of Object.values(db.teams)) m[t.id] = t;
  try { if (SS && SS.st && SS.st.db) for (const t of Object.values(SS.st.db.teams)) if (!m[t.id] && !t.disbanded) m[t.id] = t; } catch (e) { }
  return Object.values(m).sort((a, b) => a.name.localeCompare(b.name));
}
function crestPanel() {
  const all = crestTeams(), n = all.filter(t => crestOf(t)).length;
  const ts = all.filter(t => !CREST.q || (t.name + " " + t.tag).toLowerCase().includes(CREST.q.toLowerCase()));
  return `<details class="panel" style="margin-bottom:14px" ${CREST.open ? "open" : ""} id="cr-box"><summary style="cursor:pointer"><b>Escudos dos clubes</b> <span class="mute small">${n} de ${all.length} com escudo</span></summary>
    <div class="row" style="gap:8px;margin:10px 0;flex-wrap:wrap;align-items:flex-end"><label>Buscar<input id="cr-q" value="${esc(CREST.q)}" placeholder="nome ou tag" style="width:160px"></label><span class="small mute">Clique no escudo (ou na etiqueta) para enviar uma imagem. PNG com fundo transparente fica melhor; ela é reduzida para 96 px.</span></div>
    <div class="crestgrid">${ts.map(t => `<div class="cg"><label style="cursor:pointer" title="Enviar escudo">${badge(t)}<input type="file" accept="image/*" data-crest="${esc(t.id)}" style="display:none"></label><span class="nm">${esc(t.name)}</span>${ownCrest(t) ? `<button type="button" class="btn sm" data-crestdel="${esc(t.id)}" title="${defCrest(t) ? "Voltar ao escudo padrão" : "Remover escudo"}">✕</button>` : ""}</div>`).join("")}</div></details>`;
}
function bindCrests(el, rerender) {
  const box = el.querySelector("#cr-box"); if (box) box.ontoggle = () => { CREST.open = box.open; };
  const q = el.querySelector("#cr-q"); if (q) q.onchange = () => { CREST.q = q.value.trim(); CREST.open = true; rerender(); };
  const find = id => crestTeams().find(t => t.id === id);
  el.querySelectorAll("[data-crest]").forEach(inp => inp.onchange = async () => {
    const f = inp.files && inp.files[0], t = find(inp.dataset.crest); if (!f || !t) return;
    try { setCrest(t, await readCrest(f)); CREST.open = true; toast(`Escudo da ${t.name} salvo.`); rerender(); } catch (e) { toast(e.message); }
  });
  el.querySelectorAll("[data-crestdel]").forEach(b => b.onclick = () => { const t = find(b.dataset.crestdel); if (!t) return; setCrest(t, null); CREST.open = true; rerender(); });
}
function renderEquipes() {
  const el = $("#v-equipes");
  let ts = Object.values(db.teams).filter(t => t.active !== false && (EQ.region === "Todas" || regionOf(t) === EQ.region));   // inativas só no editor
  ts.sort(EQ.sort === "vrs" ? (a, b) => (b.vrsPts || 0) - (a.vrsPts || 0) || teamOvr(b) - teamOvr(a) : (a, b) => teamOvr(b) - teamOvr(a));
  el.innerHTML = `<div class="row sp" style="margin-bottom:16px"><div><h1>Equipes</h1><p class="mute" style="margin:6px 0 0">${ts.length} equipes. Elencos titulares do ranking regional da Valve de 2 de novembro de 2026, sem stand-ins. "est." marca função estimada.</p></div><button class="btn go" id="e-new">Nova equipe</button></div>
  <div class="panel row" style="margin-bottom:14px;align-items:flex-end"><label>Região${seg("e-region", EQ.region, [["Todas", "Todas"], ["Américas", "Américas"], ["Ásia", "Ásia e Oceania"], ["Europa", "Europa"]])}</label>
    <label>Ordenar${seg("e-sort", EQ.sort, [["vrs", "Ranking VRS"], ["forca", "Força no simulador"]])}</label></div>
  ${crestPanel()}
  <div class="cards">${ts.map(t => `<div class="panel" style="display:grid;gap:12px">
    <div class="row">${badge(t, "lg")}<div style="flex:1"><h2>${esc(t.name)}</h2><div class="mute small">${vrsLabel(t)}</div></div><div class="ovr" style="font-size:30px">${teamOvr(t)}</div></div>
    ${playable(t) ? "" : `<div class="bad small">Elenco incompleto (${t.players.length}/5): não pode jogar.</div>`}
    <div style="display:grid;gap:4px">${t.players.map(P).filter(Boolean).map(p => `<div class="row sp small"><span>${ccChip(p.country)} <b>${esc(p.nick)}</b> <span class="mute">${ageOf(p) ?? ""}</span> ${roleChip(p)}${srcMark(p)}</span><span class="row" style="gap:8px">${starsHtml(p)}<span class="ovr" style="font-size:17px">${E.ovr(p)}</span></span></div>`).join("")}</div>
    ${mapPool(t)}
    <div class="row"><button class="btn sm" data-edit="${esc(t.id)}">Editar</button><button class="btn sm" data-a="${esc(t.id)}">Usar como A</button><button class="btn sm" data-b="${esc(t.id)}">Usar como B</button></div>
  </div>`).join("")}</div>`;
  el.querySelector("#e-new").onclick = () => { C.team = null; go("criar"); };
  bindCrests(el, renderEquipes);
  el.querySelector("#e-region").onclick = e => { const b = e.target.closest("button"); if (!b) return; EQ.region = b.dataset.v; renderEquipes(); };
  el.querySelector("#e-sort").onclick = e => { const b = e.target.closest("button"); if (!b) return; EQ.sort = b.dataset.v; renderEquipes(); };
  el.querySelectorAll("[data-edit]").forEach(b => b.onclick = () => { C.team = b.dataset.edit; go("criar"); });
  el.querySelectorAll("[data-a],[data-b]").forEach(b => b.onclick = () => { const id = b.dataset.a || b.dataset.b; if (!playable(Tm(id))) return toast("Elenco incompleto."); M[b.dataset.a ? "a" : "b"] = id; M.stage = "setup"; go("partida"); });
}

// ================= JOGADORES =================
const J = { q: "", team: "", role: "", sort: "ovr", open: null, region: "" };
function careerOf(id) {
  const maps = hist.flatMap(h => h.series.maps).filter(m => m.stats[id]);
  if (!maps.length) return null;
  const a = E.aggregate(maps)[id]; return a;
}
function attrBars(p) {
  return `<div class="attrs">${E.ATTR_GROUPS.map(g => `<div><h3 style="margin-bottom:8px">${g.name} <span class="mute">${grp(p, g.id)}</span></h3><div style="display:grid;gap:8px">${g.attrs.map(([k, l]) => `<div class="attr"><span>${l}</span><span class="n ovr" style="font-size:16px">${p.attrs[k]}</span><div class="bar"><i style="width:${p.attrs[k]}%;background:${p.attrs[k] >= 85 ? "var(--good)" : p.attrs[k] < 60 ? "var(--bad)" : "var(--ct)"}"></i></div></div>`).join("")}</div></div>`).join("")}</div>`;
}
function renderJogadores() {
  const el = $("#v-jogadores");
  const sortOpts = [["ovr", "OVR"], ["pa", "Potencial"], ["age", "Mais jovens"], ...E.ATTR_KEYS.map(k => [k, E.ATTR_LABEL[k]])];
  let list = Object.values(db.players).filter(p => (!J.q || p.nick.toLowerCase().includes(J.q.toLowerCase())) && (!J.team || (J.team === "_free" ? !p.team && !p.acad : p.team === J.team)) && (!J.role || p.role === J.role) && (!J.region || (p.team && Tm(p.team) && regionOf(Tm(p.team)) === J.region)));
  const val = p => J.sort === "ovr" ? E.ovr(p) : J.sort === "pa" ? (p.pa || 0) * 100 + E.ovr(p) : J.sort === "age" ? -(ageOf(p) || 99) * 100 + E.ovr(p) : p.attrs[J.sort];
  list.sort((a, b) => val(b) - val(a));
  const op = J.open && P(J.open);
  const car = op && careerOf(op.id);
  el.innerHTML = `<div style="margin-bottom:16px"><h1>Jogadores</h1><p class="mute" style="margin:6px 0 0">${Object.keys(db.players).length} jogadores, ${Object.values(db.players).filter(p => !p.team).length} agentes livres. Clique em um para ver os atributos. O potencial é escondido: só aparece em estrelas, de 0,5 a 5.</p></div>
  ${op ? `<div class="panel" style="margin-bottom:16px"><div class="row sp" style="margin-bottom:14px"><div class="row">${op.team && Tm(op.team) ? badge(Tm(op.team), "lg") : '<span class="badge lg" style="background:#333;color:#fff">FA</span>'}<div><h2>${esc(op.nick)}</h2><div class="mute small">${op.name ? esc(op.name) + " · " : ""}${op.team && Tm(op.team) ? esc(Tm(op.team).name) : "Agente livre"} · ${roleChip(op)} · função ${({ c: "conferida no csdb.gg", n: "conferida em notícia", e: "estimada" })[op.src] || "definida por você"}</div></div></div>
    <div class="row"><div style="text-align:right"><div class="small">${bioLine(op)}</div><div class="small">Potencial ${starsHtml(op)}</div></div><div class="ovr" style="font-size:40px" title="Habilidade atual (CA)">${E.ovr(op)}</div><button class="btn sm" id="j-edit">Editar</button><button class="btn sm" id="j-close">Fechar</button></div></div>
    ${attrBars(op)}
    <h3 style="margin:16px 0 6px">No simulador</h3>${car ? `<p style="margin:0">${car.maps} mapas · ${car.s.k}–${car.s.d} · ADR ${f1(car.d.adr)} · KAST ${f1(car.d.kast)}% · HS ${f0(car.d.hsp)}% · clutches ${car.s.cw}/${car.s.ca} · rating <b class="${ratingCls(car.d.rating)}">${f2(car.d.rating)}</b></p>` : '<p class="mute" style="margin:0">Ainda não jogou nas partidas salvas no histórico.</p>'}</div>` : ""}
  <div class="panel row" style="margin-bottom:12px;align-items:flex-end">
    <label>Buscar<input type="text" id="j-q" value="${esc(J.q)}" placeholder="nick"></label>
    <label>Equipe<select id="j-team"><option value="">Todas</option><option value="_free" ${J.team === "_free" ? "selected" : ""}>Agentes livres</option>${teamOptions(J.team, { disableIncomplete: false })}</select></label>
    <label>Região<select id="j-region"><option value="">Todas</option>${REGIONS.map(r => `<option ${J.region === r ? "selected" : ""}>${r}</option>`).join("")}</select></label>
    <label>Função<select id="j-role"><option value="">Todas</option>${E.ROLES.map(r => `<option ${J.role === r ? "selected" : ""}>${r}</option>`).join("")}</select></label>
    <label>Ordenar por<select id="j-sort">${sortOpts.map(([k, l]) => `<option value="${k}" ${J.sort === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <button class="btn go" id="j-new" style="margin-left:auto">Novo jogador</button></div>
  <div class="panel scroll"><table><thead><tr><th class="n">#</th><th>Jogador</th><th>Equipe</th><th>País</th><th class="n">Idade</th><th>Função</th><th class="n">OVR</th><th>Potencial</th><th class="n">Mira</th><th class="n">Tática</th><th class="n">Mental</th>${E.ATTR_LABEL[J.sort] ? `<th class="n">${E.ATTR_LABEL[J.sort]}</th>` : ""}</tr></thead><tbody>${
    list.map((p, i) => `<tr data-p="${esc(p.id)}" style="cursor:pointer"><td class="n mute">${i + 1}</td><td><b>${esc(p.nick)}</b></td><td>${p.team && Tm(p.team) ? esc(Tm(p.team).tag) : '<span class="mute">livre</span>'}</td><td>${ccChip(p.country)}</td><td class="n">${ageOf(p) ?? ""}</td><td>${roleChip(p)}${srcMark(p)}</td><td class="n ovr">${E.ovr(p)}</td><td>${starsHtml(p)}</td><td class="n">${grp(p, "mira")}</td><td class="n">${grp(p, "tatica")}</td><td class="n">${grp(p, "mental")}</td>${E.ATTR_LABEL[J.sort] ? `<td class="n"><b>${p.attrs[J.sort]}</b></td>` : ""}</tr>`).join("") || '<tr><td colspan="12" class="mute">Nenhum jogador encontrado.</td></tr>'
  }</tbody></table></div>`;
  const q = el.querySelector("#j-q"); q.oninput = e => { J.q = e.target.value; const pos = e.target.selectionStart; renderJogadores(); const n = $("#j-q"); n.focus(); n.setSelectionRange(pos, pos); };
  el.querySelector("#j-team").onchange = e => { J.team = e.target.value; renderJogadores(); };
  el.querySelector("#j-role").onchange = e => { J.role = e.target.value; renderJogadores(); };
  el.querySelector("#j-region").onchange = e => { J.region = e.target.value; renderJogadores(); };
  el.querySelector("#j-sort").onchange = e => { J.sort = e.target.value; renderJogadores(); };
  el.querySelector("#j-new").onclick = () => { C.player = null; go("criar"); };
  el.querySelectorAll("[data-p]").forEach(r => r.onclick = () => { J.open = r.dataset.p; renderJogadores(); window.scrollTo({ top: 0 }); });
  if (op) { el.querySelector("#j-close").onclick = () => { J.open = null; renderJogadores(); }; el.querySelector("#j-edit").onclick = () => { C.player = op.id; go("criar"); }; }
}

// ================= CRIAR E EDITAR =================
const C = { player: null, team: null, pDraft: null, tDraft: null };
function newPlayerDraft() { const lvl = 75; return { id: null, nick: "", name: "", role: "Rifler", igl: false, team: "", level: lvl, country: "BR", born: BIO_YEAR - 20, pa: 85, attrs: E.genAttrs(lvl, "Rifler", false, "novo" + Date.now()) }; }
function newTeamDraft() { return { id: null, name: "", tag: "", region: "", color: "#5ab0f0", players: ["", "", "", "", ""], maps: Object.fromEntries(MAPS_ALL.filter(m => !m.zero).map(m => [m.id, 75])), active: true }; }
// Seletor de equipe do editor: ativas por região e inativas na ordem de entrada.
// Calculadora de OVR pelo HLTV (js/core/ovrcalc.js). Os números ficam guardados no jogador (p.hltv).
const HL_ROWS = [["r20", "m20", "vs top 20"], ["r30", "m30", "vs top 30"], ["r50", "m50", "vs top 50"], ["r", "m", "Total"]];
const HL_SHAPE = [["firepower", "Firepower"], ["entrying", "Entrying"], ["trading", "Trading"], ["opening", "Opening"], ["closing", "Closing"], ["sniping", "Sniping"], ["utility", "Utility"]];
function hltvInput(d) {
  const h = d.hltv || {}, tm = d.team && db.teams[d.team];
  return { ...h, role: d.role, igl: d.igl, rank: h.rank ?? (tm && tm.vrsRank) ?? "" };
}
function hltvResult(d) {
  const x = hltvInput(d);
  if (!HL_ROWS.some(([r, m]) => +x[r] > 0 && +x[m] > 0)) return `<p class="mute small">Preencha pelo menos um rating com o número de mapas.</p>`;
  const c = CSOvrCalc.calc(x), f = v => v.toFixed(2).replace(".", ",");
  return `<p class="hl-out"><b>OVR ${c.ovr}</b> · rating equivalente vs top 30 ${f(c.own)} em ${Math.round(c.maps)} mapas efetivos; o jogador pesa ${Math.round(c.weight * 100)}% e o nível do time (${f(c.prior)}) o resto = ${f(c.base)}${c.roleAdj ? `; ${d.igl ? "IGL" : d.role} ${c.roleAdj > 0 ? "+" : "−"}${f(Math.abs(c.roleAdj))}` : ""} → ${f(c.adj)}</p>`;
}
function hltvCalc(d) {
  const x = hltvInput(d), h = d.hltv || {}, v = k => x[k] ?? "";
  return `<details class="hl-calc"${d.hltv ? " open" : ""}><summary>Calcular OVR pelo HLTV</summary>
    <p class="mute small">Rating 3.0 do mesmo período para todos, sem "eco-adjust". Os recortes da HLTV são acumulados (o top 30 inclui o top 20); deixe em branco o que não existir.</p>
    <div class="hl-grid"><span></span><span class="mute small">Rating</span><span class="mute small">Mapas</span>
      ${HL_ROWS.map(([r, m, l]) => `<span>${l}</span><input type="number" step="0.01" min="0" max="3" data-hl="${r}" value="${v(r)}" aria-label="Rating ${l}"><input type="number" step="1" min="0" data-hl="${m}" value="${v(m)}" aria-label="Mapas ${l}">`).join("")}
      <span>Ranking VRS do time</span><input type="number" step="1" min="1" data-hl="rank" value="${v("rank")}" aria-label="Ranking VRS do time"><span class="mute small">pesa quando há poucos mapas</span></div>
    <details><summary class="small">Perfil (opcional): os 7 números da página do jogador</summary>
      <div class="hl-grid hl-7">${HL_SHAPE.map(([k, l]) => `<span>${l}</span><input type="number" step="1" min="0" max="100" data-hls="${k}" value="${(h.shape || {})[k] ?? ""}" aria-label="${l}">`).join("")}</div>
      <p class="mute small">De 0 a 100, "Compared to: Everyone". Mudam quais atributos ficam acima ou abaixo do nível, não o OVR.</p></details>
    <div id="hl-out">${hltvResult(d)}</div>
    <button type="button" class="btn" id="hl-apply">Aplicar: nível base e atributos para esse OVR</button>
  </details>`;
}
function teamPickOpts(sel) {
  const ts = Object.values(db.teams), o = x => `<option value="${esc(x.id)}" ${x.id === sel ? "selected" : ""}>${esc(x.name)}${x.players.length < 5 ? ` (${x.players.length}/5)` : ""}</option>`;
  const act = ts.filter(x => x.active !== false).sort((a, b) => regionOf(a).localeCompare(regionOf(b)) || a.name.localeCompare(b.name));
  const ina = ts.filter(x => x.active === false).sort((a, b) => regionOf(a).localeCompare(regionOf(b)) || (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name));
  return `<optgroup label="Ativas">${act.map(o).join("")}</optgroup>${[...REGIONS, "Outras"].filter(g => ina.some(x => regionOf(x) === g)).map(g => `<optgroup label="Inativas · ${g}">${ina.filter(x => regionOf(x) === g).map(o).join("")}</optgroup>`).join("")}`;
}
const REC_SCOPES = [["", "Automático"], ["country", "Só um país"], ["lang", "Um idioma"], ["sub", "Uma sub-região"], ["region", "Uma região"], ["set", "Lista de países"], ["world", "Mundo todo"]];
const AMB_OPTS = [["", "Automática"], ["0.35", "Contida (35% do caixa livre)"], ["0.55", "Média (55%)"], ["0.75", "Alta (75%)"], ["0.9", "Agressiva (90%)"]];
const YOUTH_OPTS = [["", "Automática"], ["0.1", "Prefere prontos"], ["0.4", "Equilibrada"], ["0.75", "Gosta de jovens"], ["1", "Aposta forte na base"]];
function recruitFields(t) {
  const r = t.recruit || {}, sc = t.recruit ? r.scope : "", cs = Object.entries(COUNTRIES).sort((a, b) => a[1][0].localeCompare(b[1][0]));
  const cOpt = (sel, multi) => cs.map(([cc, [nm]]) => `<option value="${cc}" ${(multi ? (sel || []).includes(cc) : sel === cc) ? "selected" : ""}>${esc(nm)}</option>`).join("");
  const auto = (() => { try { return CSMarket.recruitAuto(db, t); } catch (e) { return ""; } })();
  return `<label>Nacionalidade<select id="t-rscope">${REC_SCOPES.map(([v, l]) => `<option value="${v}" ${sc === v ? "selected" : ""}>${l}${!v && auto ? ` (${esc(auto)})` : ""}</option>`).join("")}</select></label>
    ${sc === "country" ? `<label>País<select id="t-rcc">${cOpt((r.pref || [])[0])}</select></label>` : ""}
    ${sc === "lang" ? `<div class="grid2" style="gap:10px"><label>Idioma<select id="t-rlang">${Object.entries(CSMarket.LANG_NAME).map(([k, l]) => `<option value="${k}" ${r.lang === k ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label><label class="chk" style="align-self:end"><input type="checkbox" id="t-rsoft" ${r.soft ? "checked" : ""}>Flexível (aceita outros com menos vontade)</label></div>` : ""}
    ${sc === "sub" ? `<label>Sub-região<select id="t-rsub">${CSMarket.subsOf().map(g => `<option ${r.sub === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></label>` : ""}
    ${sc === "region" ? `<label>Região<select id="t-rreg">${REGIONS.map(g => `<option ${r.region === g ? "selected" : ""}>${g}</option>`).join("")}</select></label>` : ""}
    ${sc === "set" ? `<label>Países (segure Ctrl ou Cmd para escolher vários)<select id="t-rset" multiple size="6">${cOpt(r.pref, true)}</select></label>` : ""}
    <div class="grid2" style="gap:10px"><label>Ambição de gasto na janela<select id="t-amb">${AMB_OPTS.map(([v, l]) => `<option value="${v}" ${String(t.amb ?? "") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>Jovens ou prontos<select id="t-youth">${YOUTH_OPTS.map(([v, l]) => `<option value="${v}" ${String(t.youth ?? "") === v ? "selected" : ""}>${l}</option>`).join("")}</select></label></div>`;
}
function renderCriar() {
  const el = $("#v-criar");
  if (!C.pDraft || C.pDraft.id !== C.player) C.pDraft = C.player && P(C.player) ? JSON.parse(JSON.stringify({ ...P(C.player), team: P(C.player).team || "" })) : newPlayerDraft();
  if (!C.tDraft || C.tDraft.id !== C.team) { const t = C.team && Tm(C.team); C.tDraft = t ? { ...JSON.parse(JSON.stringify(t)), players: [...t.players, "", "", "", "", ""].slice(0, 5) } : newTeamDraft(); }
  const d = C.pDraft, t = C.tDraft;
  const allPlayers = Object.values(db.players).sort((a, b) => a.nick.localeCompare(b.nick));
  const groupsOpt = sel => [["", "Agentes livres"], ...teamsSorted().map(x => [x.id, x.name])].map(([tid, nm]) => {
    const ps = allPlayers.filter(p => (p.team || "") === tid); if (!ps.length) return "";
    return `<optgroup label="${esc(nm)}">${ps.map(p => `<option value="${esc(p.id)}" ${p.id === sel ? "selected" : ""}>${esc(p.nick)} · ${p.role} · ${E.ovr(p)}</option>`).join("")}</optgroup>`;
  }).join("");
  const preview = { role: d.role, igl: d.igl, attrs: d.attrs };
  el.innerHTML = `<div style="margin-bottom:16px"><h1>Criar e editar</h1><p class="mute" style="margin:6px 0 0">Crie ou edite jogadores (atributos de 0 a 99) e equipes de 5. As mudanças ficam salvas neste navegador.</p>${SS.st ? '<p class="note" style="margin:8px 0 0">Esta tela mexe na base: vale para a próxima temporada nova, não para a que está em andamento.</p>' : ""}</div>
  <div class="grid2">
  <form class="panel" id="f-player" style="display:grid;gap:14px;align-content:start">
    <label>Jogador para editar<select id="p-pick"><option value="">Novo jogador</option>${groupsOpt(d.id)}</select></label>
    <div class="row sp"><h2>${d.id ? "Editar jogador" : "Novo jogador"}</h2><div class="row"><span class="mute small">OVR</span><span class="ovr" style="font-size:34px" id="p-ovr">${E.ovr(preview)}</span></div></div>
    <div class="grid2" style="gap:10px"><label>Nick<input type="text" id="p-nick" value="${esc(d.nick)}" maxlength="20" required></label><label>Nome (opcional)<input type="text" id="p-name" value="${esc(d.name)}" maxlength="40"></label></div>
    <div class="grid2" style="gap:10px"><label>Função<select id="p-role">${E.ROLES.map(r => `<option ${d.role === r ? "selected" : ""}>${r}</option>`).join("")}</select></label>
      <label>Equipe<select id="p-team"><option value="">Agente livre</option>${teamOptions(d.team, { disableIncomplete: false, extra: x => ` (${x.players.length}/5)` })}</select></label></div>
    <div class="grid2" style="gap:10px"><label>País<select id="p-cc">${Object.entries(COUNTRIES).sort((a, b) => a[1][0].localeCompare(b[1][0])).map(([cc, [nm, rg]]) => `<option value="${cc}" ${d.country === cc ? "selected" : ""}>${esc(nm)} (${esc(rg)})</option>`).join("")}</select></label>
      <label>Ano de nascimento<input type="number" id="p-born" min="1980" max="2015" value="${d.born || BIO_YEAR - 20}"></label></div>
    <div class="sl"><span>Potencial (PA, escondido nas outras telas)</span><input type="range" id="p-pa" min="40" max="99" value="${d.pa || 80}"><span class="n" id="p-pav">${d.pa || 80}</span></div>
    <label class="chk"><input type="checkbox" id="p-igl" ${d.igl ? "checked" : ""}>Capitão (IGL)</label>
    ${hltvCalc(d)}
    <div class="sl"><span>Nível base para gerar atributos</span><input type="range" id="p-level" min="40" max="99" value="${d.level || 75}"><span class="n" id="p-lv">${d.level || 75}</span></div>
    <button type="button" class="btn" id="p-gen">Gerar atributos pela função e nível</button>
    ${E.ATTR_GROUPS.map(g => `<fieldset style="border:1px solid var(--line);border-radius:4px;padding:10px 12px;display:grid;gap:6px"><legend class="cond" style="font-size:17px;padding:0 6px">${g.name}</legend>${g.attrs.map(([k, l]) => `<div class="sl"><span>${l}</span><input type="range" min="0" max="99" value="${d.attrs[k]}" data-k="${k}" aria-label="${l}"><span class="n" id="v-${k}">${d.attrs[k]}</span></div>`).join("")}</fieldset>`).join("")}
    <div class="row"><button class="btn go" type="submit">Salvar jogador</button><button class="btn" type="button" id="p-clear">Limpar</button>${d.id ? '<button class="btn" type="button" id="p-del">Excluir</button>' : ""}</div>
  </form>
  <form class="panel" id="f-team" style="display:grid;gap:14px;align-content:start">
    <label>Equipe para editar<select id="t-pick"><option value="">Nova equipe</option>${teamPickOpts(t.id)}</select></label>
    <h2>${t.id ? "Editar equipe" : "Nova equipe"}</h2>
    <div class="grid2" style="gap:10px"><label>Nome<input type="text" id="t-name" value="${esc(t.name)}" maxlength="30" required></label><label>Sigla<input type="text" id="t-tag" value="${esc(t.tag)}" maxlength="5" required></label></div>
    <div class="grid2" style="gap:10px"><label>Região<select id="t-region">${[...REGIONS, ""].map(r => `<option value="${r}" ${t.region === r ? "selected" : ""}>${r || "Outra"}</option>`).join("")}</select></label><label>Cor<input type="color" id="t-color" value="${esc(t.color)}" style="height:44px;width:100%;background:none;border:1px solid var(--line);border-radius:4px"></label></div>
    <h3>Situação</h3>
    <label class="chk"><input type="checkbox" id="t-active" ${t.active !== false ? "checked" : ""}>Ativa: joga desde o começo de cada temporada nova</label>
    ${t.active === false ? `<label>Ordem de entrada na região<input type="number" id="t-order" min="-99" max="999" value="${t.order ?? 0}"></label><p class="mute small" style="margin:-8px 0 0">Inativa fica na reserva. Quando uma equipe da região fecha ou vende a vaga, entra a inativa de menor ordem.${t.franq ? " Org da franquia: fora dela não entra no mundo; na franquia valem nome, sigla, cor, escudo, contratação, mapas e elenco (região e liga são as da lista; na fila, o elenco espera o sorteio). Excluída aqui, a franquia a cria de novo." : ""}</p>` : ""}
    <h3>Padrão de contratação</h3>
    ${recruitFields(t)}
    <h3>Elenco</h3><p class="note" style="margin:-8px 0 0">Até 5 jogadores. Uma equipe ativa com menos de 5 completa com agentes livres no começo da temporada; uma inativa completa quando entrar. Escolher um jogador de outra equipe faz a transferência.</p>
    ${t.players.map((pid, i) => `<label>Jogador ${i + 1}<select data-slot="${i}"><option value="">—</option>${groupsOpt(pid)}</select></label>`).join("")}
    <h3>Força por mapa</h3>
    ${MAPS_ALL.filter(m => !m.zero).map(m => `<div class="sl"><span>${m.name}</span><input type="range" min="40" max="99" value="${t.maps[m.id] || 75}" data-map="${m.id}" aria-label="${m.name}"><span class="n" id="m-${m.id}">${t.maps[m.id] || 75}</span></div>`).join("")}
    <div class="row"><button class="btn go" type="submit">Salvar equipe</button><button class="btn" type="button" id="t-clear">Limpar</button>${t.id ? '<button class="btn" type="button" id="t-del">Excluir</button>' : ""}</div>
  </form></div>`;
  const fp = el.querySelector("#f-player"), ft = el.querySelector("#f-team");
  const upOvr = () => { el.querySelector("#p-ovr").textContent = E.ovr({ role: d.role, igl: d.igl, attrs: d.attrs }); };
  fp.querySelector("#p-pick").onchange = e => { C.player = e.target.value || null; C.pDraft = null; renderCriar(); };
  ft.querySelector("#t-pick").onchange = e => { C.team = e.target.value || null; C.tDraft = null; renderCriar(); };
  fp.querySelector("#p-nick").oninput = e => d.nick = e.target.value;
  fp.querySelector("#p-name").oninput = e => d.name = e.target.value;
  fp.querySelector("#p-role").onchange = e => { d.role = e.target.value; upOvr(); };
  fp.querySelector("#p-team").onchange = e => d.team = e.target.value;
  fp.querySelector("#p-igl").onchange = e => { d.igl = e.target.checked; upOvr(); };
  fp.querySelector("#p-cc").onchange = e => d.country = e.target.value;
  fp.querySelector("#p-born").oninput = e => d.born = +e.target.value;
  fp.querySelector("#p-pa").oninput = e => { d.pa = +e.target.value; fp.querySelector("#p-pav").textContent = d.pa; };
  fp.querySelector("#p-level").oninput = e => { d.level = +e.target.value; fp.querySelector("#p-lv").textContent = d.level; };
  const hlOut = () => { fp.querySelector("#hl-out").innerHTML = hltvResult(d); };
  fp.querySelectorAll("[data-hl]").forEach(i => i.oninput = () => { d.hltv = d.hltv || {}; d.hltv[i.dataset.hl] = i.value === "" ? null : +i.value; hlOut(); });
  fp.querySelectorAll("[data-hls]").forEach(i => i.oninput = () => { d.hltv = d.hltv || {}; d.hltv.shape = d.hltv.shape || {}; d.hltv.shape[i.dataset.hls] = i.value === "" ? null : +i.value; });
  fp.querySelector("#hl-apply").onclick = () => {
    const x = hltvInput(d);
    if (!HL_ROWS.some(([r, m]) => +x[r] > 0 && +x[m] > 0)) return toast("Preencha pelo menos um rating com o número de mapas.");
    const c = CSOvrCalc.calc(x), sh = d.hltv && d.hltv.shape && Object.values(d.hltv.shape).some(v => v != null) ? d.hltv.shape : null;
    const g = CSOvrCalc.levelFor(c.ovr, d.role, d.igl, d.id || d.nick || "novo", sh);
    d.level = g.level; d.attrs = g.attrs; d.hltv = { ...(d.hltv || {}), ovr: c.ovr }; renderCriar(); toast(`OVR ${g.ovr} (nível base ${g.level}).`);
  };
  fp.querySelector("#p-gen").onclick = () => { d.attrs = E.genAttrs(d.level || 75, d.role, d.igl, (d.nick || "novo") + Date.now()); renderCriar(); };
  fp.querySelectorAll("[data-k]").forEach(r => r.oninput = () => { d.attrs[r.dataset.k] = +r.value; fp.querySelector("#v-" + r.dataset.k).textContent = r.value; upOvr(); });
  fp.querySelector("#p-clear").onclick = () => { C.player = null; C.pDraft = null; renderCriar(); };
  if (d.id) fp.querySelector("#p-del").onclick = function () {
    if (!this.dataset.sure) { this.dataset.sure = 1; this.textContent = "Clique de novo para excluir"; return; }
    const p = P(d.id); if (p.team && Tm(p.team)) Tm(p.team).players = Tm(p.team).players.filter(x => x !== d.id);
    delete db.players[d.id]; saveDb(); C.player = null; C.pDraft = null; toast("Jogador excluído."); renderCriar();
  };
  fp.onsubmit = e => {
    e.preventDefault();
    const nick = d.nick.trim(); if (!nick) return toast("Informe o nick.");
    const clash = Object.values(db.players).find(p => p.nick.toLowerCase() === nick.toLowerCase() && p.id !== d.id);
    if (clash) return toast("Já existe um jogador com esse nick.");
    const old = d.id ? P(d.id) : null;
    if (d.team && (!old || old.team !== d.team) && Tm(d.team).players.length >= 5) return toast("Essa equipe já tem 5 jogadores. Edite a equipe para trocar alguém.");
    let id = d.id; if (!id) { id = slug(nick); while (db.players[id]) id += "-1"; }
    if (old && old.team && old.team !== d.team && Tm(old.team)) Tm(old.team).players = Tm(old.team).players.filter(x => x !== id);
    db.players[id] = { id, nick, name: d.name.trim(), role: d.role, igl: d.igl, team: d.team || null, level: d.level, attrs: { ...d.attrs }, custom: true, src: "u", country: d.country, born: d.born, bioSrc: "u", pa: Math.max(d.pa || 0, E.ovr({ role: d.role, igl: d.igl, attrs: d.attrs })), ...(d.hltv ? { hltv: { ...d.hltv } } : {}) };
    if (d.team && !Tm(d.team).players.includes(id)) Tm(d.team).players.push(id);
    saveDb(); C.player = id; C.pDraft = null; toast("Jogador salvo."); renderCriar();
  };
  ft.querySelector("#t-name").oninput = e => t.name = e.target.value;
  ft.querySelector("#t-tag").oninput = e => t.tag = e.target.value;
  ft.querySelector("#t-region").onchange = e => t.region = e.target.value;
  ft.querySelector("#t-color").oninput = e => t.color = e.target.value;
  ft.querySelector("#t-active").onchange = e => { t.active = e.target.checked; if (!t.active && t.order == null) t.order = 99; renderCriar(); };
  const q = s => ft.querySelector(s);
  if (q("#t-order")) q("#t-order").oninput = e => t.order = +e.target.value;
  q("#t-rscope").onchange = e => { const v = e.target.value; t.recruit = v ? { scope: v, pref: [], fixed: 1, user: 1, ...(v === "lang" ? { lang: "en" } : v === "region" ? { region: t.region || "Europa" } : v === "sub" ? { sub: (COUNTRIES[t.country] || [])[1] || CSMarket.subsOf(t.region)[0] } : {}) } : null; if (v === "country") { t.recruit.pref = ["BR"]; t.recruit.lang = "pt"; } renderCriar(); };
  if (q("#t-rcc")) q("#t-rcc").onchange = e => { t.recruit.pref = [e.target.value]; t.recruit.lang = null; };
  if (q("#t-rlang")) q("#t-rlang").onchange = e => t.recruit.lang = e.target.value;
  if (q("#t-rsoft")) q("#t-rsoft").onchange = e => t.recruit.soft = e.target.checked;
  if (q("#t-rsub")) q("#t-rsub").onchange = e => { t.recruit.sub = e.target.value; t.recruit.pref = []; };
  if (q("#t-rreg")) q("#t-rreg").onchange = e => t.recruit.region = e.target.value;
  if (q("#t-rset")) q("#t-rset").onchange = e => t.recruit.pref = [...e.target.selectedOptions].map(o => o.value);
  q("#t-amb").onchange = e => t.amb = e.target.value === "" ? null : +e.target.value;
  q("#t-youth").onchange = e => t.youth = e.target.value === "" ? null : +e.target.value;
  ft.querySelectorAll("[data-slot]").forEach(s => s.onchange = () => t.players[+s.dataset.slot] = s.value);
  ft.querySelectorAll("[data-map]").forEach(r => r.oninput = () => { t.maps[r.dataset.map] = +r.value; ft.querySelector("#m-" + r.dataset.map).textContent = r.value; });
  ft.querySelector("#t-clear").onclick = () => { C.team = null; C.tDraft = null; renderCriar(); };
  if (t.id) ft.querySelector("#t-del").onclick = function () {
    if (!this.dataset.sure) { this.dataset.sure = 1; this.textContent = "Clique de novo para excluir"; return; }
    for (const pid of Tm(t.id).players) if (P(pid)) P(pid).team = null;
    delete db.teams[t.id]; saveDb(); if (M.a === t.id) M.a = null; if (M.b === t.id) M.b = null; C.team = null; C.tDraft = null; toast("Equipe excluída; jogadores viraram agentes livres."); renderCriar();
  };
  ft.onsubmit = e => {
    e.preventDefault();
    const name = t.name.trim(), tag = t.tag.trim();
    if (!name || !tag) return toast("Informe nome e sigla.");
    const ids = t.players.filter(Boolean);
    if (new Set(ids).size !== ids.length) return toast("Escolha jogadores diferentes.");
    if (t.recruit && t.recruit.scope === "set" && !t.recruit.pref.length) return toast("Escolha pelo menos um país na lista.");
    let id = t.id; if (!id) { id = slug(tag); while (db.teams[id]) id += "-1"; }
    const prev = db.teams[id]?.players || [];
    for (const pid of prev) if (!ids.includes(pid) && P(pid)) P(pid).team = null;
    for (const pid of ids) { const p = P(pid); if (p.team && p.team !== id && Tm(p.team)) Tm(p.team).players = Tm(p.team).players.filter(x => x !== pid); p.team = id; }
    const keep = { ...(db.teams[id] || {}) };
    db.teams[id] = { ...keep, id, name, tag, region: t.region.trim(), vrsRank: keep.vrsRank || null, vrsPts: keep.vrsPts || null, color: t.color, maps: { ...t.maps }, players: ids, custom: true, active: t.active !== false };
    const nt = db.teams[id];
    if (nt.active) delete nt.order; else nt.order = t.order ?? 99;
    if (t.recruit) nt.recruit = { ...t.recruit, fixed: 1, user: 1 }; else delete nt.recruit;
    for (const k of ["amb", "youth"]) if (t[k] == null) delete nt[k]; else nt[k] = t[k];
    saveDb(); C.team = id; C.tDraft = null; toast("Equipe salva."); renderCriar();
  };
}

// ================= HISTÓRICO =================
function renderHistorico() {
  const el = $("#v-historico");
  const allMaps = hist.flatMap(h => h.series.maps);
  const agg = Object.entries(E.aggregate(allMaps)).filter(([, v]) => v.maps >= 2).sort((a, b) => b[1].d.rating - a[1].d.rating).slice(0, 15);
  const rec = {};
  for (const h of hist) { const s = h.series; s.snap.forEach((t, i) => { rec[t.id] = rec[t.id] || { name: t.name, w: 0, l: 0, mw: 0, ml: 0 }; if (s.winner !== -1) rec[t.id][s.winner === i ? "w" : "l"]++; s.maps.forEach(m => rec[t.id][m.winner === i ? "mw" : "ml"]++); }); }
  el.innerHTML = `<div class="row sp" style="margin-bottom:16px"><div><h1>Histórico</h1><p class="mute" style="margin:6px 0 0">As últimas 25 séries ficam salvas neste navegador.</p></div>${hist.length ? '<button class="btn" id="h-clear">Limpar histórico</button>' : ""}</div>
  ${hist.length ? `<div class="livegrid" style="margin-top:0"><div class="panel scroll"><table><thead><tr><th>Data</th><th>Série</th><th>Mapas</th><th></th></tr></thead><tbody>${hist.map((h, i) => { const s = h.series;
    return `<tr><td class="small mute">${new Date(s.date).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</td><td><b>${esc(s.snap[0].tag)} ${s.wins[0]}–${s.wins[1]} ${esc(s.snap[1].tag)}</b> <span class="mute small">MD${s.bo}</span></td><td class="small">${s.maps.map(m => `${m.mapName} ${m.score[0]}–${m.score[1]}`).join(", ")}</td><td><button class="btn sm" data-h="${i}">Abrir</button></td></tr>`; }).join("")}</tbody></table></div>
    <div style="display:grid;gap:16px;align-content:start"><div class="panel scroll"><h3 style="margin-bottom:8px">Melhores ratings (2+ mapas)</h3><table><thead><tr><th>Jogador</th><th class="n">Mapas</th><th class="n">K–D</th><th class="n">ADR</th><th class="n">Rating</th></tr></thead><tbody>${agg.map(([, v]) => `<tr><td><b>${esc(v.nick)}</b></td><td class="n">${v.maps}</td><td class="n">${v.s.k}–${v.s.d}</td><td class="n">${f1(v.d.adr)}</td><td class="n rt ${ratingCls(v.d.rating)}">${f2(v.d.rating)}</td></tr>`).join("") || '<tr><td colspan="5" class="mute">Jogue mais mapas para formar o ranking.</td></tr>'}</tbody></table></div>
    <div class="panel scroll"><h3 style="margin-bottom:8px">Campanha das equipes</h3><table><thead><tr><th>Equipe</th><th class="n">Séries</th><th class="n">Mapas</th></tr></thead><tbody>${Object.values(rec).sort((a, b) => b.w - a.w).map(r => `<tr><td>${esc(r.name)}</td><td class="n">${r.w}–${r.l}</td><td class="n">${r.mw}–${r.ml}</td></tr>`).join("")}</tbody></table></div></div></div>` : '<div class="panel"><p class="mute" style="margin:0">Nenhuma série jogada ainda. Comece em Partida.</p></div>'}`;
  el.querySelectorAll("[data-h]").forEach(b => b.onclick = () => { M.back = null; M.series = hist[+b.dataset.h].series; M.tab = 0; M.round = null; M.stage = "result"; go("partida"); });
  const c = el.querySelector("#h-clear"); if (c) c.onclick = function () { if (!this.dataset.sure) { this.dataset.sure = 1; this.textContent = "Clique de novo para apagar"; return; } hist = []; saveHist(); renderHistorico(); };
}

// ================= PREVISÃO =================
const PV = { a: M.a, b: M.b, bo: 3, n: 300, res: null, running: false };
function renderPrevisao() {
  const el = $("#v-previsao");
  const ok = teamsSorted().filter(playable);
  const sel = k => `<select id="pv-${k}">${teamOptions(PV[k])}</select>`;
  const r = PV.res;
  el.innerHTML = `<div style="margin-bottom:16px"><h1>Previsão</h1><p class="mute" style="margin:6px 0 0">Simula a mesma série centenas de vezes, com pick &amp; ban automático e seeds diferentes, para estimar as chances.</p></div>
  <div class="panel row" style="align-items:flex-end;margin-bottom:16px"><label>Equipe A${sel("a")}</label><label>Equipe B${sel("b")}</label>
    <label>Formato${seg("pv-bo", PV.bo, [[1, "MD1"], [3, "MD3"], [5, "MD5"]])}</label>
    <label>Simulações<select id="pv-n">${[100, 300, 1000].map(n => `<option ${PV.n === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <button class="btn go" id="pv-run" style="margin-left:auto" ${PV.running ? "disabled" : ""}>${PV.running ? "Simulando…" : "Simular"}</button></div>
  <div id="pv-out">${r ? previsaoOut(r) : '<div class="panel"><p class="mute" style="margin:0">Escolha as equipes e clique em Simular.</p></div>'}</div>`;
  el.querySelector("#pv-a").onchange = e => PV.a = e.target.value;
  el.querySelector("#pv-b").onchange = e => PV.b = e.target.value;
  el.querySelector("#pv-n").onchange = e => PV.n = +e.target.value;
  el.querySelector("#pv-bo").onclick = e => { const b = e.target.closest("button"); if (!b) return; PV.bo = +b.dataset.v; renderPrevisao(); };
  el.querySelector("#pv-run").onclick = runPrevisao;
}
function runPrevisao() {
  if (PV.a === PV.b) return toast("Escolha duas equipes diferentes.");
  const A = Tm(PV.a), B = Tm(PV.b), N = PV.n, bo = PV.bo;
  const res = { A: { id: A.id, name: A.name, tag: A.tag, color: A.color }, B: { id: B.id, name: B.name, tag: B.tag, color: B.color }, bo, n: 0, wins: [0, 0], scores: {}, maps: {}, allMaps: [] };
  PV.running = true; renderPrevisao();
  let i = 0; const base = Math.floor(Math.random() * 1e9);
  const chunk = () => {
    for (let k = 0; k < 25 && i < N; k++, i++) {
      const rng = E.rngFrom(base + i * 101);
      const log = E.autoVeto([A, B], bo, rng, curMaps().map(m => m.id));
      const plan = E.seriesMaps(log, [A, B], rng);
      const s = E.simulateSeries(A, B, db.players, plan, { seed: base + i * 977 });
      res.n++; res.wins[s.winner]++;
      const key = `${s.wins[0]}–${s.wins[1]}`; res.scores[key] = (res.scores[key] || 0) + 1;
      for (const m of s.maps) { const x = res.maps[m.map] = res.maps[m.map] || { n: 0, a: 0 }; x.n++; if (m.winner === 0) x.a++; res.allMaps.push({ stats: m.stats }); }
    }
    if (i < N) { const b = $("#pv-run"); if (b) b.textContent = `Simulando ${i}/${N}`; setTimeout(chunk, 0); }
    else { res.agg = E.aggregate(res.allMaps); delete res.allMaps; PV.res = res; PV.running = false; renderPrevisao(); }
  };
  setTimeout(chunk, 0);
}
function previsaoOut(r) {
  const pa = 100 * r.wins[0] / r.n, pb = 100 - pa;
  const scores = Object.entries(r.scores).sort((a, b) => b[1] - a[1]);
  const top = Object.values(r.agg).sort((a, b) => b.d.rating - a.d.rating);
  return `<div class="livegrid" style="margin-top:0"><div class="panel" style="display:grid;gap:16px">
    <div class="grid2"><div class="row">${badge(r.A, "lg")}<div><div class="mute small">${esc(r.A.name)}</div><div class="cond" style="font-size:48px;font-weight:700">${f1(pa)}%</div></div></div>
      <div class="row" style="justify-content:flex-end;text-align:right"><div><div class="mute small">${esc(r.B.name)}</div><div class="cond" style="font-size:48px;font-weight:700">${f1(pb)}%</div></div>${badge(r.B, "lg")}</div></div>
    <div class="bar" style="height:14px;display:flex"><i style="width:${pa}%;background:${esc(r.A.color)}"></i><i style="width:${pb}%;background:${esc(r.B.color)};opacity:.8"></i></div>
    <div><h3 style="margin-bottom:8px">Placar da série (${r.n} simulações, MD${r.bo})</h3><div class="dist">${scores.map(([k, v]) => `<div class="r"><span>${esc(r.A.tag)} ${k} ${esc(r.B.tag)}</span><div class="bar"><i style="width:${100 * v / scores[0][1]}%"></i></div><span class="n">${f1(100 * v / r.n)}%</span></div>`).join("")}</div></div>
    <div class="scroll"><h3 style="margin-bottom:8px">Por mapa</h3><table><thead><tr><th>Mapa</th><th class="n">Jogado</th><th class="n">Vitória ${esc(r.A.tag)}</th></tr></thead><tbody>${Object.entries(r.maps).sort((a, b) => b[1].n - a[1].n).map(([m, x]) => `<tr><td>${mapById(m).name}</td><td class="n">${x.n}</td><td class="n">${f1(100 * x.a / x.n)}%</td></tr>`).join("")}</tbody></table></div></div>
  <div class="panel scroll"><h3 style="margin-bottom:8px">Rating médio esperado</h3><table><thead><tr><th>Jogador</th><th>Equipe</th><th class="n">ADR</th><th class="n">KAST</th><th class="n">Rating</th></tr></thead><tbody>${top.map(v => `<tr><td><b>${esc(v.nick)}</b></td><td>${esc(v.team === r.A.id ? r.A.tag : r.B.tag)}</td><td class="n">${f1(v.d.adr)}</td><td class="n">${f1(v.d.kast)}%</td><td class="n rt ${ratingCls(v.d.rating)}">${f2(v.d.rating)}</td></tr>`).join("")}</tbody></table></div></div>`;
}

// ================= DADOS =================
// ---------- Arquivo de save: temporada + banco + escudos num arquivo só ----------
const SAVE_KEYS = k => k.startsWith("cssim-");
// Dentro do visualizador de artifacts, downloads passam pelo canal da plataforma (aceita .json, não .cssim).
let DLNS = null;
try { if (window.claude && typeof window.claude.use === "function") window.claude.use("downloads").then(n => { DLNS = n; }).catch(() => { }); } catch (e) { }
async function gz(bytes, dir) {
  const cs = dir ? new CompressionStream("gzip") : new DecompressionStream("gzip");
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer());
}
async function exportSave() {
  if (typeof flushSave === "function") await flushSave();
  saveDb();
  const keys = store.dump(SAVE_KEYS);
  // a temporada fica compactada no navegador num formato que o gzip não reduz; no arquivo vai em texto puro
  for (const [k, v] of Object.entries(keys)) { const m = /^Z1(P\d+)?:/.exec(v); if (m) keys[k] = `U1${m[1] || ""}:` + CSLZ.unpack(v.slice(m[0].length)); }
  let st = null; try { st = SS.st; } catch (e) { }
  const payload = JSON.stringify({ app: "cssim", fmt: 1, at: new Date().toISOString(), label: st ? `Temporada ${st.year} · ${st.sem}º sem · semana ${Math.min(st.week, SEMW)}` : "Sem temporada", keys });
  const base = `cs2sim-${st ? `${st.year}-${st.sem}s-sem${Math.min(st.week, SEMW)}` : "dados"}`;
  if (DLNS) {
    try { await DLNS.save({ filename: base + ".json", data: payload }); toast(`Save exportado: ${base}.json`); }
    catch (e) { if (e && e.code === "declined") return; if (e && e.code === "host_unavailable") { toast("Este app não salva arquivos. Abra o simulador num navegador ou computador."); return; } toast("Não foi possível baixar o save aqui" + (e && e.message ? `: ${e.message}` : ".")); }
    return;
  }
  await downloadSave(payload, base);
}
async function downloadSave(payload, base) {
  let bytes = new TextEncoder().encode(payload);
  if (typeof CompressionStream !== "undefined") { try { bytes = await gz(bytes, true); } catch (e) { } }
  const name = base + ".cssim";
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(`Save exportado: ${name}`);
}
async function readSaveFile(file) {
  let bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream === "undefined") throw new Error("Este navegador não consegue abrir saves compactados.");
    bytes = await gz(bytes, false);
  }
  let x; try { x = JSON.parse(new TextDecoder().decode(bytes)); } catch (e) { throw new Error("O arquivo não é um save do simulador."); }
  if (!x || x.app !== "cssim" || !x.keys || typeof x.keys !== "object") throw new Error("O arquivo não é um save do simulador.");
  if (!x.keys["cssim-db-v1"]) throw new Error("O save não tem o banco de equipes e jogadores.");
  return x;
}
function importSave(x) {
  if (typeof cancelSaves === "function") cancelSaves();
  const entries = {};
  for (let [k, v] of Object.entries(x.keys)) if (SAVE_KEYS(k) && typeof v === "string") { const m = /^U1(P\d+)?:/.exec(v); if (m) v = `Z1${m[1] || ""}:` + CSLZ.pack(v.slice(m[0].length)); entries[k] = v; }
  try { store.replace(SAVE_KEYS, entries); } catch (e) { throw new Error("Não coube no armazenamento deste navegador. O save anterior foi mantido."); }
  location.hash = "#temporada"; location.reload();
}
function savePanel() {
  let st = null; try { st = SS.st; } catch (e) { }
  return `<div class="panel" style="margin-bottom:14px;display:grid;gap:10px"><h3>Arquivo de save</h3>
    <p class="mute small" style="margin:0">Um arquivo com tudo: temporada em andamento (até no meio da semana), equipes, jogadores, equipes geridas e escudos. Abra em outro navegador ou aparelho com "Carregar save".${st ? ` Agora: Temporada ${st.year}, ${st.sem}º semestre, semana ${Math.min(st.week, SEMW)}.` : ""}</p>
    <div class="row"><button class="btn go" id="sv-exp">Baixar save</button><label class="btn" style="cursor:pointer">Carregar save<input type="file" id="sv-imp" accept=".cssim,.json,application/json,application/octet-stream" style="display:none"></label><span class="mute small" id="sv-msg"></span></div></div>`;
}
function backupPanel() {
  return `<div class="panel" style="margin-bottom:14px;display:grid;gap:10px"><h3>Backups automáticos</h3>
    <p class="mute small" style="margin:0">Antes de cada virada de semestre o simulador guarda uma cópia completa do save neste navegador. Ficam as ${typeof BACKUP_MAX !== "undefined" ? BACKUP_MAX : 3} mais recentes.</p>
    <div id="bk-list" class="mute small">Carregando…</div></div>`;
}
function bindBackupPanel(el) {
  const box = el.querySelector("#bk-list"); if (!box || typeof listBackups !== "function") return;
  listBackups().then(list => {
    if (!list.length) { box.textContent = "Nenhum backup ainda. O primeiro sai quando você encerrar um semestre."; return; }
    box.classList.remove("mute", "small");
    box.innerHTML = `<table class="table"><tbody>${list.map(b => `<tr><td><b>${esc(b.label)}</b><div class="mute small">${esc(b.reason || "")} · ${esc(new Date(b.at).toLocaleString("pt-BR"))}</div></td><td style="text-align:right;white-space:nowrap"><button type="button" class="btn sm" data-bk-dl="${b.id}">Baixar</button> <button type="button" class="btn sm" data-bk-rs="${b.id}">Restaurar</button></td></tr>`).join("")}</tbody></table><p class="small mute" id="bk-msg"></p>`;
    box.onclick = async ev => {
      const dl = ev.target.closest("[data-bk-dl]"), rs = ev.target.closest("[data-bk-rs]");
      if (dl) { const b = await getBackup(+dl.dataset.bkDl); if (!b) return; const keys = {}; for (const [k, v] of Object.entries(b.keys)) { const m = /^Z1(P\d+)?:/.exec(v); keys[k] = m ? `U1${m[1] || ""}:` + CSLZ.unpack(v.slice(m[0].length)) : v; } return downloadSave(JSON.stringify({ app: "cssim", fmt: 1, at: b.at, label: b.label, keys }), "cs2sim-backup-" + b.label.replace(/[^0-9a-z]+/gi, "-").toLowerCase()); }
      if (rs) {
        const msg = box.querySelector("#bk-msg");
        if (msg.dataset.sure !== rs.dataset.bkRs) { msg.dataset.sure = rs.dataset.bkRs; msg.innerHTML = 'Restaurar substitui o save atual. Se quiser guardar o atual, baixe antes. <button type="button" class="btn sm go" data-bk-rs="' + rs.dataset.bkRs + '">Confirmar restauração</button>'; return; }
        const b = await getBackup(+rs.dataset.bkRs); if (b) try { importSave(b); } catch (e) { toast(e.message); }
      }
    };
  });
}
function bindSavePanel(el) {
  bindBackupPanel(el);
  el.querySelector("#sv-exp").onclick = () => exportSave().catch(e => toast("Não foi possível exportar: " + e.message));
  const inp = el.querySelector("#sv-imp");
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return; inp.value = "";
    const msg = el.querySelector("#sv-msg");
    try {
      const x = await readSaveFile(f);
      msg.innerHTML = `${esc(x.label || "Save")} · salvo em ${esc(new Date(x.at).toLocaleString("pt-BR"))}. <button class="btn sm go" id="sv-ok">Substituir o save atual</button> <button class="btn sm" id="sv-no">Cancelar</button>`;
      msg.querySelector("#sv-ok").onclick = () => { try { importSave(x); } catch (e) { toast(e.message); } };
      msg.querySelector("#sv-no").onclick = () => { msg.textContent = ""; };
    } catch (e) { toast(e.message); }
  };
}
function renderDados() {
  const el = $("#v-dados");
  el.innerHTML = `<div style="margin-bottom:16px"><h1>Dados</h1><p class="mute" style="margin:6px 0 0">Equipes e jogadores ficam no armazenamento deste navegador. Para levar para outro aparelho, copie o JSON e cole lá.</p></div>
  ${savePanel()}${backupPanel()}<div class="grid2"><div class="panel" style="display:grid;gap:10px"><h3>Exportar</h3><textarea id="d-out" readonly>${esc(JSON.stringify(db))}</textarea><button class="btn" id="d-copy">Copiar JSON</button></div>
  <div class="panel" style="display:grid;gap:10px"><h3>Importar</h3><textarea id="d-in" placeholder='Cole aqui um JSON exportado'></textarea><div class="row"><button class="btn go" id="d-imp">Importar</button><button class="btn" id="d-reset">Restaurar elencos padrão</button></div>
  <p class="note" style="margin:0">Fonte dos elencos padrão: ${esc(CS_DATA.rosterSource)}. Funções, níveis e atributos são estimativas do simulador e podem ser editados.</p></div></div>`;
  bindSavePanel(el);
  el.querySelector("#d-copy").onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(db)); toast("JSON copiado."); } catch (e) { el.querySelector("#d-out").select(); toast("Selecione e copie manualmente."); } };
  el.querySelector("#d-imp").onclick = () => {
    try {
      const x = JSON.parse(el.querySelector("#d-in").value);
      if (!x.players || !x.teams) throw new Error();
      for (const p of Object.values(x.players)) { if (!p.id || !p.nick || !E.ROLES.includes(p.role)) throw new Error(); for (const k of E.ATTR_KEYS) p.attrs[k] = Math.max(0, Math.min(99, +p.attrs[k] || 50)); }
      for (const t of Object.values(x.teams)) { if (!t.id || !t.name || !Array.isArray(t.players)) throw new Error(); t.color = /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : "#888888"; t.maps = t.maps || {}; }
      db = x; saveDb(); toast("Dados importados."); renderDados();
    } catch (e) { toast("JSON inválido."); }
  };
  el.querySelector("#d-reset").onclick = function () { if (!this.dataset.sure) { this.dataset.sure = 1; this.textContent = "Clique de novo para restaurar"; return; } db = ensureReserves(buildDefault()); saveDb(); const f = teamsSorted().filter(playable); M.a = f[0].id; M.b = f[2].id; toast("Elencos padrão restaurados."); renderDados(); };
}
