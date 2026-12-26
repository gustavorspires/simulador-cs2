# Cenário franquia: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um terceiro cenário de temporada ("franquia") com 8 ligas de vagas fixas, Ascend por liga em segundo plano, MSI e Major com vagas por coeficiente, trava de imports por liga, teto salarial e mercado de vagas.

**Architecture:** um módulo novo, `js/core/league.js` (`CSLeague`), guarda as tabelas do cenário e as regras de liga (coeficiente, imports, teto, vagas). `season.js` ganha o cenário em `newSeason`, um ramo de calendário em `setupSemester` e uma fase `liga` que joga uma rodada por semana. `market.js` consulta `CSLeague` só quando `st.fr` existe, então os cenários "atual" e "do zero" não mudam (o golden prova isso).

**Tech Stack:** JavaScript puro, sem dependências; módulos UMD (`const X = (() => {...})(); if (typeof module !== "undefined") module.exports = X;`); testes em Node com `ok(cond, msg)`; e2e com Playwright em Python.

**Spec:** `docs/superpowers/specs/2026-12-26-cenario-franquia-design.md`

## Global constraints

- Com `opts.cenario` diferente de `"franquia"`, nenhum resultado muda: `node tools/golden.js` continua com os 3 seeds idênticos, sem `--record`.
- Determinismo: todo sorteio usa `E.rngFrom(hash(st.seedBase, ...))`. O mesmo seed dá a mesma temporada.
- Toda função de `CSLeague` que recebe `st` retorna sem efeito quando `!st.fr`.
- Textos de interface, notícias, comentários e docs em português, frases curtas, sem travessão, títulos com só a primeira letra maiúscula.
- Ids das ligas: `eu, ru, cei, nor, br, lat, na, apac`. Ids dos pools de Ascend: `eu, ruc, nor, brl, na, apac`.
- Valores do spec: 2 imports; residência em 4 semestres; teto = percentil 75 da folha das fundadoras; piso 50%; cota 40% do teto por semestre; fator de dinheiro ±5% por semestre entre 0,6 e 1,6; preço da vaga 1,5 vez o teto; expansão de 2 vagas após 4 semestres seguidos no top 2, até 12; vagas do Major (24) `[6, 4, 3, 3, 2, 2, 2, 2]`; MSI com 2 por liga; MSI vale 0,75.
- Novo módulo carregado em `js/boot.js` (`SCRIPTS`, depois de `js/core/market.js`) e em `js/worker/sim-worker.js` (`importScripts`, mesma posição). `tools/build-single.js` lê a lista do boot e não precisa mudar.
- Cada tarefa termina com `npm test` passando e um commit no branch `claude/beautiful-tesla-1qtw9d`.

## Review focus

1. Salvar e carregar no meio do semestre (o save é JSON do `st`): a liga continua da rodada certa, sem repetir nem pular rodada. Teste na tarefa 4.
2. Base salva do usuário sem uma das orgs fundadoras (excluída no editor): a vaga vai para a 1ª da fila do Ascend daquela liga, sem erro. Teste na tarefa 2.
3. Time de liga com menos de 5 jogadores numa semana de rodada (venda, aposentadoria, org vazia): completa o elenco antes do jogo, a série acontece. Teste na tarefa 4.
4. Modo gestor tentando contratar acima do teto ou um 3º import: recusa com mensagem, nada muda. Teste nas tarefas 6 e 7.
5. Temporada "atual" e "do zero" e saves antigos: sem `st.fr`, nada de `CSLeague` roda. Teste na tarefa 2 e no golden de toda tarefa.

---

### Task 1: Tabelas do cenário e `buildFranchise`

**Files:**
- Create: `js/core/league.js`
- Create: `tools/franquia.test.js`
- Modify: `package.json` (adicionar `&& node tools/franquia.test.js` ao fim de `scripts.test`)
- Test fixture: `tests/fixtures/franquia-db.json` (já existe: base v10 do usuário)

**Interfaces:**
- Produces:
  - `CSLeague.LEAGUES`: `{ [lg]: { name, region, slots, res } }`, onde `res` é a lista de países residentes ou `"eu"` para a regra da Europeia (país em Europa fora de `ru` e `cei`, via `MK.bigOf(cc) === "Europa"`). Nomes: "Liga Europeia", "Liga Russa", "Liga CEI", "Liga Nórdica", "Liga Brasileira", "Liga Latina", "Liga Norte-americana", "Liga Ásia-Pacífico". `apac.res` é `"apac"`: país com `MK.bigOf(cc) === "Ásia"` que não está em `cei.res`.
  - `CSLeague.POOLS`: `{ [pool]: { name, feeds: [lg] } }`. Nomes: "Ascend Europeu", "Ascend Russo e CEI", "Ascend Nórdico", "Ascend Brasileiro e Latino", "Ascend Norte-americano", "Ascend Ásia-Pacífico".
  - `CSLeague.FOUNDING`: `{ [lg]: [teamId] }`, com os ids abaixo.
  - `CSLeague.ASCEND`: `{ [teamId]: lg }`, a liga que cada org do Ascend disputa.
  - `CSLeague.buildFranchise(gdb) -> gdb2`: cópia nova da base com renomes, regiões, orgs de volta, orgs novas e, em cada equipe ativa, `t.lg` (liga) e `t.slot` (`true` na liga, `false` no Ascend).
  - `CSLeague.homeLeague(db, t) -> lg`: regra geral para org fora das tabelas: país da org (`t.country`, senão `t.recruit.pref[0]`), senão o país de 3 ou mais titulares, senão a região (`Europa → eu`, `Américas → na`, `Ásia → apac`).
  - `CSLeague.leagueOfCountry(cc) -> lg | null`.

Ids (todos existem em `tests/fixtures/franquia-db.json`):

```js
FOUNDING = {
  eu: ["mouz", "vit", "aur", "flc", "fut", "g2", "ef", "big", "sin", "jjh"],
  ru: ["spr", "gmb", "nmg", "win", "f3", "hotu", "vp", "k27"],
  cei: ["navi", "fnc", "b8", "ic", "depo", "passion-ua"],
  nor: ["ast", "nip", "her", "100t", "north", "fks", "mtz", "eye"],
  br: ["fur", "lgc", "mibr", "ddl", "imp", "pain", "loud", "gal"],
  lat: ["9z", "bst", "shd", "isu", "kru-esports", "leviatan"],
  na: ["tl", "m80", "nrg", "tsm", "eg", "faze", "complexity", "wc"],
  apac: ["mglz", "fly", "cw", "lvg", "tyl", "prx", "secret", "huns"]
};
// Ascend: org -> liga disputada
eu: gl lg nv sgl ill phn saw unt koi og
ru: nms mgc forze nt        cei: monte hellraisers avangar k23
nor: all ence havu ecs cphw apeks gods sk-gaming sashi 00nation
br: vks fla red-canids flx oddik        lat: bh
na: nouns c9 pa elv
apac: ra chf rng ae vg t1
```

Renomes (o id não muda): `f3` vira PARIVISION (tag PARI), `win` vira 1win (1WIN), `gods` vira BC.Game (BCG), `gmb` vira BetBoom Team (BB). Região: `faze → "Américas"`, `depo → "Europa"`, `sashi → "Europa"`. Orgs novas, sem elenco: `hellraisers` HellRaisers HR UA, `avangar` AVANGAR AVG KZ, `k23` K23 K23 KZ, `00nation` 00 Nation 00N SE, cada uma com `recruit: { scope: "country", pref: [país], fixed: 1 }` e cor qualquer fixa. Org de volta: `active = true`. Equipe ativa da base que não está em nenhuma tabela: `t.lg = homeLeague(db, t)`, `t.slot = false`. Equipe que não está em nenhuma tabela e já é inativa continua inativa.

- [ ] **Step 1: Write the failing test** em `tools/franquia.test.js`, no mesmo molde de `tools/scene.test.js` (`let fail = 0; const ok = ...`, `process.exit(fail ? 1 : 0)` no fim):

```js
const LG = require("../js/core/league.js"), base = require("../tests/fixtures/franquia-db.json");
const g = LG.buildFranchise(base), T = Object.values(g.teams).filter(t => t.active !== false);
const inLg = lg => T.filter(t => t.lg === lg && t.slot).map(t => t.id).sort();
ok(T.filter(t => t.slot).length === 62, "62 vagas");
for (const lg of Object.keys(LG.FOUNDING)) ok(JSON.stringify(inLg(lg)) === JSON.stringify([...LG.FOUNDING[lg]].sort()), `fundadoras da ${lg}`);
ok(T.filter(t => !t.slot).length === 44, "44 orgs no Ascend");
ok(g.teams.f3.name === "PARIVISION" && g.teams.win.name === "1win" && g.teams.gods.name === "BC.Game" && g.teams.gmb.name === "BetBoom Team", "renomes");
ok(g.teams.faze.region === "Américas" && g.teams.depo.region === "Europa" && g.teams.sashi.region === "Europa", "regiões");
ok(["hellraisers", "avangar", "k23", "00nation"].every(id => g.teams[id] && g.teams[id].players.length === 0 && g.teams[id].lg), "orgs novas sem elenco");
ok(g.teams.bh.lg === "lat" && g.teams.monte.lg === "cei" && g.teams.nms.lg === "ru", "liga de cada org do Ascend");
ok(base.teams.f3.name === "FlipSid3 Tactics", "a base original não muda");
ok(LG.leagueOfCountry("BR") === "br" && LG.leagueOfCountry("RU") === "ru" && LG.leagueOfCountry("UA") === "cei" && LG.leagueOfCountry("DE") === "eu" && LG.leagueOfCountry("MN") === "apac", "liga por país");
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tools/franquia.test.js`
Expected: FAIL com `Cannot find module '../js/core/league.js'`

- [ ] **Step 3: Implement `js/core/league.js`** com as tabelas e as três funções. Para `bigOf` e os países, use `MK.bigOf` (`typeof CSMarket !== "undefined" ? CSMarket : require("./market.js")`, com `MK.setCountries(D.countries)` já feito pelo chamador; no teste, chame `require("./world.js")` antes, que faz isso). Clone com `JSON.parse(JSON.stringify(gdb))`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node tools/franquia.test.js`
Expected: nenhuma linha `FALHOU`, saída 0

- [ ] **Step 5: Commit**

```bash
git add js/core/league.js tools/franquia.test.js package.json tests/fixtures/franquia-db.json
git commit -m "Cenário franquia: tabelas das ligas e do Ascend"
```

### Task 2: O cenário em `newSeason` e na tela inicial

**Files:**
- Modify: `js/core/season.js` (`newSeason`, linha 133)
- Modify: `js/core/league.js`
- Modify: `js/boot.js`, `js/worker/sim-worker.js` (carregar `js/core/league.js` depois de `market.js`)
- Modify: `js/ui/screens/inicio.js` (terceiro botão em `#t-cen`: `["franquia", "Franquia"]`)
- Test: `tools/franquia.test.js`

**Interfaces:**
- Consumes: `LG.buildFranchise`, `LG.FOUNDING`, `LG.ASCEND`, `LG.POOLS`.
- Produces:
  - `newSeason(gdb, year, seed, rules, { cenario: "franquia" })`: aplica `buildFranchise` antes de `cloneWorld`, chama `LG.initState(st, db)` depois de `MK.fillStart` e não chama `MK.addFranchise`.
  - `CSLeague.initState(st, db)`: cria `st.fr = { lg: { [lg]: { slots: [ids], cap0, k: 1, top2: 0 } }, pools: { [pool]: [ids] }, coef: { hist: [], seed: { [lg]: x } }, sale: {} }`. Uma fundadora que não existe em `db` é trocada pela 1ª org do Ascend daquela liga, na ordem de `LG.ASCEND`. `cap0` fica para a tarefa 7 (por ora `0`); `coef.seed` fica para a tarefa 5 (por ora `{}`).

- [ ] **Step 1: Write the failing tests** (acrescentar ao arquivo):

```js
const { buildWorld, S } = require("./world.js");
const st = S.newSeason(base, 2027, 5, undefined, { cenario: "franquia" }), db = st.db;
ok(st.fr && Object.keys(st.fr.lg).length === 8, "estado da franquia");
ok(st.teams.length === 106, `106 equipes ativas (${st.teams.length})`);
ok(st.teams.every(id => db.teams[id].players.length === 5), "todas com 5 jogadores");
ok(!st.scene, "sem estado do cenário do zero");
const b2 = JSON.parse(JSON.stringify(base)); delete b2.teams.big;
const s2 = S.newSeason(b2, 2027, 5, undefined, { cenario: "franquia" });
ok(s2.fr.lg.eu.slots.length === 10 && s2.fr.lg.eu.slots.includes("gl") && !s2.fr.lg.eu.slots.includes("big"), "fundadora excluída: vaga para a 1ª do Ascend");
const s3 = S.newSeason(buildWorld(), 2027, 5);
ok(!s3.fr, "cenário atual sem franquia");
```

- [ ] **Step 2: Run to verify it fails**

Run: `node tools/franquia.test.js`
Expected: FAIL em "estado da franquia"

- [ ] **Step 3: Implement** o ramo em `newSeason` e `LG.initState`. Na tela inicial, o botão novo segue o padrão `data-cen` que já existe.

- [ ] **Step 4: Run to verify it passes**

Run: `node tools/franquia.test.js && npm test`
Expected: sem `FALHOU`; golden "3/3 idênticos"

- [ ] **Step 5: Commit**

```bash
git add js/core/season.js js/core/league.js js/boot.js js/worker/sim-worker.js js/ui/screens/inicio.js tools/franquia.test.js
git commit -m "Cenário franquia: temporada nova e escolha na tela inicial"
```

### Task 3: Tiers novos e a fase `liga` semanal

**Files:**
- Modify: `js/core/rules.js` (`TIERS`, `validate`, `TYPE_NAME`)
- Modify: `js/core/season.js` (`runPhase` na linha 1314, função nova `ligaRound` perto de `rrStage`)
- Test: `tools/formats.test.js`

**Interfaces:**
- Produces:
  - `TIERS.liga`: como `t1`, mas `{ label: "Liga", k: 28, w: 6, rank: 4, fill: false, lock: false, invites: false, inPerson: false, travel: 0, group: "liga" }`.
  - `TIERS.msi`: como `major`, mas `{ label: "MSI", k: 36, w: 8, rank: 4.5, invites: false }`.
  - `TIERS.asc`: como `t4`, mas `{ label: "Ascend", rank: 1, invites: false, inPerson: false, travel: 0, quiet: true }`.
  - Fase `{ type: "liga", n, bo: 3, legs: 2 }`: `validate` aceita `n` de 4 a 12 e `po: { n: 0 }` depois dela. `TYPE_NAME.liga = "liga em turno e returno"`.
  - Cada fase do evento leva a rodada: `{ week, run: "stage", k: 0, rd }`. `runPhase` com `ph.rd != null` chama `yield* ligaRound(st, db, e, ph.k, ph.rd)`.
  - `function* ligaRound(st, db, e, k, rd)`: na rodada 0 monta `e.liga = { sched, table }` (o nome `e.lg` fica para o id da liga, usado na tarefa 4), com `sched` igual a `circle(e.teams)` seguido do mesmo com mandos trocados (turno tem `n - 1` rodadas, ou `n` com número ímpar de times). Joga só a rodada `rd`; sem rodada `rd` no `sched`, não faz nada. `table[id] = { j, w, l, pts, rd, t: { j, w, pts, rd } }`, onde `t` é só o turno. Vitória vale 3, saldo de mapas em `rd`. Depois da última rodada, chama `finish` com a ordem da tabela somada (pontos, saldo, VRS).
  - `CSSeason.ligaTable(e, from)` exportado: `from` é `"turno"` ou `"total"` e devolve os ids em ordem.

- [ ] **Step 1: Write the failing test** em `tools/formats.test.js`: um evento de liga montado à mão com 6 times de `buildWorld()`, `phases` com `rd` de 0 a 9 nas semanas 1 a 10 e `po: { n: 0 }`. Avança `S.advanceWeek` semana a semana:

```js
ok(e.series.length === 3, "semana 1: 3 séries (6 times)");
// depois da semana 5
ok(Object.values(e.liga.table).every(x => x.t.j === 5 && x.j === 5), "turno completo: 5 jogos cada");
// depois da semana 10
ok(Object.values(e.liga.table).every(x => x.j === 10), "returno completo");
ok(e.status === "done" && Object.keys(e.place).length === 6, "liga encerrada com colocações");
ok(JSON.stringify(S.ligaTable(e, "total")) === JSON.stringify(Object.keys(e.place).sort((a, b) => e.place[a] - e.place[b])), "ordem da tabela = colocações");
const pairs = e.series.map(c => [c.a, c.b].sort().join()); ok(new Set(pairs).size === 15 && pairs.length === 30, "cada dupla se enfrenta duas vezes");
```

- [ ] **Step 2: Run to verify it fails**

Run: `node tools/formats.test.js`
Expected: FAIL (`validate` recusa a fase `liga`, ou `e.liga` indefinido)

- [ ] **Step 3: Implement** `TIERS`, `validate` e `ligaRound`. Use `openRound(e, \`Rodada ${rd + 1}\`, list, "pontos", \`Rodada ${rd + 1}\`)` e `match(...)` como em `rrStage`. Evento com `tier === "asc"` não chama `news` e não faz `yield { type: "round" }`.

- [ ] **Step 4: Run to verify it passes**

Run: `node tools/formats.test.js && npm test`
Expected: sem `FALHOU`; golden "3/3 idênticos"

- [ ] **Step 5: Commit**

```bash
git add js/core/rules.js js/core/season.js tools/formats.test.js
git commit -m "Liga em turno e returno, uma rodada por semana"
```

### Task 4: Calendário da franquia

**Files:**
- Modify: `js/core/league.js`
- Modify: `js/core/season.js` (`setupSemester`: com `st.fr`, `st.events = LG.plan(st, db)` com os ids e campos de `add`, e pula o resto; `runPhase`: na primeira fase de um evento com `e.src.type` em `["tabela", "msi", "franquia"]` e sem times, `e.teams = LG.entrants(st, db, e)`; antes de cada rodada de liga, `MK.fillStart` para o time com menos de 5)
- Test: `tools/franquia.test.js`

**Interfaces:**
- Consumes: `ligaRound`, `ligaTable`, os tiers da tarefa 3, `st.fr` da tarefa 2.
- Produces:
  - `CSLeague.plan(st, db) -> [evento]`, nesta ordem: as 8 ligas (`tier: "liga", kind: "liga", lg`, `src: { type: "liga", lg }`, times = `st.fr.lg[lg].slots`, rodadas do turno nas semanas 1 a 9 e do returno de 13 a 21), as 6 do Ascend (`tier: "asc", pool`, mesmo calendário, times = `st.fr.pools[pool]`), 8 copas do turno (`kind: "copa"`, semana 10, `po: { n: 4, bo: 3, final: 5 }`, `src: { type: "tabela", lg, from: "turno", n: 4 }`), o MSI (`tier: "msi"`, suíço de 16 na 11, playoffs de 8 na 12, `src: { type: "msi" }`), 8 playoffs finais (`kind: "playoffs"`, semana 22, `src: { type: "tabela", lg, from: "total", n: 4 }`) e o Major (`tier: "major"`, 24 equipes, receita do preset `duas` de `RU.PRESETS.major`: fase 1 `{ type: "suico", n: 16, bo: 3, inv: 0 }` na semana 24, fase 2 `{ type: "suico", n: 16, bo: 3, inv: 8 }` na 25, playoffs `{ n: 8, bo: 3, final: 5 }` na 26; `invSize: 8`, `keepOrder: true`, `src: { type: "franquia" }`, `inviteWeek: -1`). Prêmios do spec. Nomes: `${LEAGUES[lg].name} ${year}.${sem}`, `Copa do turno · ${nome}`, `Playoffs · ${nome}`, `MSI ${year}.${sem}`, `Major ${year}.${sem}`, `${POOLS[pool].name} ${year}.${sem}`.
  - `CSLeague.entrants(st, db, e) -> [ids]`: `tabela` lê `ligaTable` do evento de liga `lg`; `msi` pega os 2 finalistas de cada copa do turno; `franquia` usa `CSLeague.majorSlots(st)` (tarefa 5; até lá, 3 por liga) e a ordem do spec (campeão, vice, semifinalistas pela tabela, tabela).

- [ ] **Step 1: Write the failing tests:**

```js
const f = S.newSeason(base, 2027, 9, undefined, { cenario: "franquia" });
const ev = f.events, of = t => ev.filter(e => e.tier === t);
ok(of("liga").length === 24 && of("asc").length === 6 && of("msi").length === 1 && of("major").length === 1, "eventos do semestre");
ok(!ev.some(e => ["t1", "t2", "t3", "t4", "qual", "rmr"].includes(e.tier)), "sem organizadoras nem RMR");
while (f.week <= 12) S.advanceWeek(f, f.db);
const msi = of("msi")[0];
ok(msi.teams.length === 16 && Object.keys(LG.LEAGUES).every(lg => msi.teams.filter(id => f.db.teams[id].lg === lg).length === 2), "MSI: 2 por liga");
// Review Focus 1: salvar e carregar no meio
const mid = JSON.parse(JSON.stringify(f)); while (mid.week <= 21) S.advanceWeek(mid, mid.db);
ok(mid.events.filter(e => e.kind === "liga" && e.lg).every(e => Object.values(e.liga.table).every(x => x.j === 2 * (e.teams.length - 1))), "carregado no meio: returno completo, sem rodada repetida");
// Review Focus 3: time com 4 na semana de rodada
const g4 = S.newSeason(base, 2027, 9, undefined, { cenario: "franquia" }), lt = g4.db.teams[g4.fr.lg.br.slots[0]];
const out = lt.players.pop(); g4.db.players[out].team = null; S.advanceWeek(g4, g4.db);
ok(lt.players.length === 5 && g4.events.find(e => e.lg === "br" && e.kind === "liga").series.some(c => c.a === lt.id || c.b === lt.id), "time com 4 completa e joga");
while (f.week <= 26) S.advanceWeek(f, f.db);
ok(of("major")[0].teams.length === 24 && of("major")[0].status === "done", "Major de 24 jogado");
ok(of("msi")[0].fmt.po.n === 8 && of("major")[0].fmt.po.n === 8, "playoffs de 8 no MSI e no Major");
```

- [ ] **Step 2: Run to verify it fails**

Run: `node tools/franquia.test.js`
Expected: FAIL em "eventos do semestre"

- [ ] **Step 3: Implement** `plan`, `entrants` e os ganchos em `season.js`. A virada do semestre (`endSemester`) já chama `setupSemester`, que agora usa `plan`.

- [ ] **Step 4: Run to verify it passes**

Run: `node tools/franquia.test.js && npm test`
Expected: sem `FALHOU`; golden "3/3 idênticos"

- [ ] **Step 5: Commit**

```bash
git add js/core/league.js js/core/season.js tools/franquia.test.js
git commit -m "Cenário franquia: calendário com ligas, copa do turno, MSI, playoffs e Major"
```

### Task 5: Coeficiente e vagas do Major

**Files:**
- Modify: `js/core/league.js`
- Modify: `js/core/season.js` (`finish`: com `st.fr` e evento `msi` ou `major`, chama `LG.coefAdd(st, db, e)`)
- Test: `tools/franquia.test.js`

**Interfaces:**
- Produces:
  - `CSLeague.coefAdd(st, db, e)`: soma pontos por liga no semestre atual (`st.fr.coef.hist[si] = { [lg]: { pts, n } }`, com `si = (year - firstYear) * 2 + sem - 1`): 2 por vitória, 1 por empate, +2 playoffs, +2 semifinal, +2 final, +4 título; tudo vezes 0,75 no MSI. `n` = times da liga no evento (o MSI e o Major somam os seus `n`).
  - `CSLeague.coefTable(st) -> [{ lg, v }]`, do maior para o menor: `v` = soma, nos últimos 4 semestres, de `pts / n` (0 se `n = 0`), mais `seed[lg] * max(0, 1 - s / 4)`, onde `s` é o número de semestres já encerrados. Empate pelo id da liga.
  - `seed[lg]` em `initState`: `(média do VRS dos 4 melhores times da liga − 1000) / 25`.
  - `CSLeague.majorSlots(st) -> { [lg]: n }`, com `[6, 4, 3, 3, 2, 2, 2, 2]` na ordem de `coefTable`.
  - Potes do Major: `entrants` com `franquia` devolve os inscritos em ordem de pote, Primeiro os campeões de cada liga na ordem do coeficiente, depois os vices, e assim por diante. Os 8 primeiros (os campeões) são as convidadas diretas da fase 2; os outros 16 jogam a fase 1.

- [ ] **Step 1: Write the failing tests:**

```js
const f2 = S.newSeason(base, 2027, 8, undefined, { cenario: "franquia" });
const slots = LG.majorSlots(f2);
ok(Object.values(slots).reduce((a, b) => a + b, 0) === 24 && Object.values(slots).every(n => n >= 2), "24 vagas, pelo menos 2 por liga");
ok(JSON.stringify(Object.values(slots).sort((a, b) => b - a)) === "[6,4,3,3,2,2,2,2]", "tabela de vagas");
// média por participante: 2 times com 4 pontos valem o mesmo que 1 time com 2
f2.fr.coef.seed = {}; f2.fr.coef.hist = [{ eu: { pts: 4, n: 2 }, br: { pts: 2, n: 1 } }];
const v = lg => LG.coefTable(f2).find(x => x.lg === lg).v;
ok(v("eu") === 2 && v("br") === 2, "média por participante");
// semente: inteira no 1º semestre, zerada depois de 4 encerrados
f2.fr.coef.hist = []; f2.fr.coef.seed = { eu: 8 };
ok(v("eu") === 8, "semente inteira no começo");
f2.year += 2; ok(v("eu") === 0, "semente zerada no 5º semestre");
// potes: a ordem dos inscritos segue o coeficiente
const order = LG.entrants(f2, f2.db, { src: { type: "franquia" } });
ok(order.length === 24, "24 inscritos no Major");
ok(order.slice(0, 8).every(id => order.indexOf(id) < 8) && new Set(order.slice(0, 8).map(id => f2.db.teams[id].lg)).size === 8, "os 8 primeiros são um campeão de cada liga");
```

(O teste dos potes roda depois de um semestre simulado até a semana 24, no mesmo arquivo, para as tabelas existirem.)

- [ ] **Step 2: Run to verify it fails**

Run: `node tools/franquia.test.js`
Expected: FAIL com `LG.majorSlots is not a function`

- [ ] **Step 3: Implement** as três funções e o gancho em `finish`. Em `entrants`, `franquia` passa a usar `majorSlots`.

- [ ] **Step 4: Run to verify it passes**

Run: `node tools/franquia.test.js && npm test`
Expected: sem `FALHOU`; golden "3/3 idênticos"

- [ ] **Step 5: Commit**

```bash
git add js/core/league.js js/core/season.js tools/franquia.test.js
git commit -m "Cenário franquia: coeficiente das ligas e vagas do Major"
```

### Task 6: Imports e residência

**Files:**
- Modify: `js/core/league.js`
- Modify: `js/core/market.js` (`regionOk`, linha 966: com `t.lg`, devolve `LG.importsOk(db, t, after)`; `semesterEnd`: chama `LG.residency(st, db)`)
- Test: `tools/franquia.test.js`

**Interfaces:**
- Produces:
  - `CSLeague.resident(p, lg) -> bool`: país em `LEAGUES[lg].res` (com as regras `"eu"` e `"apac"`) ou `(p.res || {})[lg] >= 4`.
  - `CSLeague.importCount(db, t, ids = t.players) -> number`: titulares (os 5 primeiros de `ids`) não residentes em `t.lg`.
  - `CSLeague.importsOk(db, t, after) -> bool`: `importCount(after) <= 2 || importCount(after) < importCount(t.players)`.
  - `CSLeague.residency(st, db)`: `p.res[t.lg] += 1` para cada titular ou reserva de equipe com `t.lg`, uma vez por semestre.
- Consumes: `t.lg` de `buildFranchise`.

- [ ] **Step 1: Write the failing tests:**

```js
const h = S.newSeason(base, 2027, 3, undefined, { cenario: "franquia" }), hb = h.db, fur = hb.teams.fur;
ok(LG.importCount(hb, fur) === 2, "FURIA: 2 imports (KZ e LV)");
const ru = Object.values(hb.players).find(p => !p.team && p.country === "RU");
const br = fur.players.filter(id => hb.players[id].country === "BR"), fora = fur.players.filter(id => hb.players[id].country !== "BR");
ok(!LG.importsOk(hb, fur, [...br.slice(0, 2), ru.id, ...fora]), "trocar um brasileiro por um russo gera o 3º import e é recusado");
ok(LG.importCount(hb, hb.teams.navi) === 3 && LG.importsOk(hb, hb.teams.navi, hb.teams.navi.players), "NaVi em transição mantém o elenco");
const pl = hb.players[fur.players.find(id => hb.players[id].country === "KZ")]; pl.res = { br: 4 }; ok(LG.resident(pl, "br"), "4 semestres viram residência");
// Review Focus 4 (imports): gestor tentando o 3º import
h.gm = { teams: { fur: {} } }; const r = S.MK.GM.offer(h, hb, "fur", ru.id, { fee: 0, sal: 10000, len: 2 }, S.CTX);
ok(r && r.ok === false && /import/i.test(r.msg), "gestor: 3º import recusado com mensagem");
```

- [ ] **Step 2: Run to verify it fails**

Run: `node tools/franquia.test.js`
Expected: FAIL com `LG.importCount is not a function`

- [ ] **Step 3: Implement.** A mensagem do gestor: `Limite de imports: com ${nick} a ${t.name} teria 3 titulares de fora da ${LEAGUES[t.lg].name}.` no lugar do texto da trava de região (linha 738) quando `t.lg` existe.

- [ ] **Step 4: Run to verify it passes**

Run: `node tools/franquia.test.js && npm test`
Expected: sem `FALHOU`; golden "3/3 idênticos"

- [ ] **Step 5: Commit**

```bash
git add js/core/league.js js/core/market.js tools/franquia.test.js
git commit -m "Cenário franquia: limite de imports por liga e residência"
```

### Task 7: Teto, piso e cota

**Files:**
- Modify: `js/core/league.js`
- Modify: `js/core/market.js` (nos filtros de contratação que chamam `regionOk`: linhas 403, 495, 516, 817, 854, 1093, 1222, 1509, 2125 e 2447; em `gmOffer` e `gmTransfer`; em `financeWindow`: cota e multa do piso)
- Test: `tools/franquia.test.js`

**Interfaces:**
- Produces:
  - `cap0` em `initState`: percentil 75 de `MK.payroll(db, t)` das fundadoras da liga, arredondado a 1000.
  - `CSLeague.capOf(st, lg) -> number` = `round(cap0 * k, 1000)`; `CSLeague.floorOf(st, lg)` = metade.
  - `CSLeague.capOk(st, db, t, addSal, dropIds = []) -> bool`: sem `st.fr`, sem `t.lg` ou com `t.slot === false`, `true`. Senão, `payroll` sem os `dropIds` mais `addSal` cabe em `capOf`.
  - `CSLeague.money(st)`: na virada, `k` de cada liga sobe 5% para as 3 primeiras do coeficiente e cai 5% para as 3 últimas, entre 0,6 e 1,6.
  - `financeWindow`: franquia recebe `0.4 * capOf` (lançado como "Cota da liga") e paga `floorOf - payroll` quando a folha está abaixo do piso (lançado como "Multa do piso salarial").
- Consumes: `MK.payroll(db, t)`, o `ledger` de caixa já usado em `financeWindow`.

- [ ] **Step 1: Write the failing tests:**

```js
const c = S.newSeason(base, 2027, 4, undefined, { cenario: "franquia" }), cb = c.db;
ok(Object.keys(LG.LEAGUES).every(lg => LG.capOf(c, lg) > 0 && LG.floorOf(c, lg) === LG.capOf(c, lg) / 2), "teto e piso de cada liga");
const vit = cb.teams.vit; ok(!LG.capOk(c, cb, vit, LG.capOf(c, "eu")), "contratar uma folha inteira passa do teto");
ok(LG.capOk(c, cb, cb.teams.gl, 1e9), "Ascend sem teto");
// Review Focus 4 (teto)
c.gm = { teams: { vit: {} } }; const star = Object.values(cb.players).find(p => !p.team && p.country === "FR");
const r = S.MK.GM.offer(c, cb, "vit", star.id, { fee: 0, sal: LG.capOf(c, "eu"), len: 2 }, S.CTX);
ok(r && r.ok === false && /teto/i.test(r.msg), "gestor: acima do teto recusado com mensagem");
// um semestre inteiro: nenhuma franquia termina acima do teto por contratação nova
while (c.sem === 1) S.advanceWeek(c, cb);
ok(c.teams.filter(id => cb.teams[id].slot).every(id => S.MK.payroll(cb, cb.teams[id]) <= LG.capOf(c, cb.teams[id].lg) || cb.teams[id].capGrand), "folhas dentro do teto");
```

`t.capGrand` é marcado em `initState` para a franquia que já começa acima do teto (contratos antigos valem até acabar).

- [ ] **Step 2: Run to verify it fails**

Run: `node tools/franquia.test.js`
Expected: FAIL com `LG.capOf is not a function`

- [ ] **Step 3: Implement.** Mensagem do gestor: `Teto salarial: com ${nick} a folha da ${t.name} passaria do teto da ${LEAGUES[t.lg].name} (${fmt(capOf)}).`

- [ ] **Step 4: Run to verify it passes**

Run: `node tools/franquia.test.js && npm test`
Expected: sem `FALHOU`; golden "3/3 idênticos"

- [ ] **Step 5: Commit**

```bash
git add js/core/league.js js/core/market.js tools/franquia.test.js
git commit -m "Cenário franquia: teto e piso salarial e cota da liga"
```

### Task 8: Vagas mudam de dono

**Files:**
- Modify: `js/core/league.js`
- Modify: `js/core/market.js` (`semesterEnd`, linha 2103: `orgWear` roda com `st.scene || st.fr`)
- Modify: `js/core/season.js` (`endSemester`: `LG.semesterEnd(st, db, CTX)` depois de `MK.semesterEnd` e antes de `setupSemester`)
- Test: `tools/franquia.test.js`

**Interfaces:**
- Produces:
  - `CSLeague.queue(st, lg) -> [ids]`: orgs do Ascend com `t.lg === lg`, na ordem da tabela final do pool no semestre que acabou (`ligaTable(e, "total")`).
  - `CSLeague.semesterEnd(st, db, ctx)`: nesta ordem, `residency`, `money`, vendas, expansão. Venda: franquia com `t.crisis` novo ou caixa negativo coloca a vaga à venda; a 1ª da `queue` com caixa ≥ `1.5 * capOf` paga e entra; se ninguém puder, a 1ª entra sem pagar ("investidor"). Quem vende passa a `slot = false` e entra no pool. Expansão: `top2` conta semestres seguidos no top 2 de `coefTable`; em 4, a liga ganha 2 vagas (até 12) para as 2 primeiras da `queue` e `top2` volta a 0. Cada mudança gera uma notícia com `news(st, 27, texto)`.
- Consumes: `t.crisis` (`orgWear`), `MK.freeCash`, `coefTable`, `ligaTable`.

- [ ] **Step 1: Write the failing tests:**

```js
const v = S.newSeason(base, 2027, 6, undefined, { cenario: "franquia" }), vb = v.db;
while (v.week <= 26) S.advanceWeek(v, vb);
const seller = vb.teams.gal; seller.budget = -1e6;   // caixa negativo na janela
const q0 = LG.queue(v, "br")[0];
S.endSemester(v, vb);
ok(!v.fr.lg.br.slots.includes("gal") && v.fr.lg.br.slots.includes(q0) && v.fr.lg.br.slots.length === 8, "vaga vendida vai para a 1ª da fila");
ok(vb.teams.gal.slot === false && v.fr.pools.brl.includes("gal"), "quem vende vai para o Ascend");
// expansão
v.fr.lg.nor.top2 = 3; v.fr.coef.hist.push({ nor: { pts: 1e6, n: 1 } });
const before = v.fr.lg.nor.slots.length; while (v.week <= 26) S.advanceWeek(v, vb); S.endSemester(v, vb);
ok(v.fr.lg.nor.slots.length === before + 2, "expansão: +2 vagas");
```

Se `endSemester` não estiver exportado em `CSSeason`, exporte (é o que a interface usa para fechar a janela).

- [ ] **Step 2: Run to verify it fails**

Run: `node tools/franquia.test.js`
Expected: FAIL em "vaga vendida vai para a 1ª da fila"

- [ ] **Step 3: Implement** `queue` e `semesterEnd`, e o gancho em `endSemester`.

- [ ] **Step 4: Run to verify it passes**

Run: `node tools/franquia.test.js && npm test`
Expected: sem `FALHOU`; golden "3/3 idênticos"

- [ ] **Step 5: Commit**

```bash
git add js/core/league.js js/core/market.js js/core/season.js tools/franquia.test.js
git commit -m "Cenário franquia: venda de vagas, fila do Ascend e expansão"
```

### Task 9: Tela das ligas e Ascend discreto

**Files:**
- Create: `js/ui/screens/ligas.js` (rota `#/ligas`, seção "mundo", `defineView` como em `js/ui/screens/cenario.js`)
- Modify: `js/boot.js` (`SCRIPTS`: `js/ui/screens/ligas.js` antes de `js/ui/main.js`)
- Modify: as telas que listam eventos ou notícias do semestre fora da aba de torneios (tela inicial, feed, calendário): filtram `TIERS[e.tier].quiet`
- Test: `tools/e2e/franquia.py` (novo) e `tools/e2e/all.py` (incluir)

**Interfaces:**
- Consumes: `st.fr`, `LG.coefTable`, `LG.majorSlots`, `LG.capOf`, `LG.queue`, `ligaTable`.
- Produces: a tela mostra, por liga, a tabela (posição, time, J, V, D, pontos, saldo, com o turno numa coluna), o teto e o piso; depois o coeficiente com as vagas do Major; depois cada pool do Ascend com a fila. Sem `st.fr`, mostra `K.empty("Esta tela acompanha uma temporada no cenário franquia: escolha \"Franquia\" no início.", ...)`.

- [ ] **Step 1: Write the failing e2e** em `tools/e2e/franquia.py`, no molde dos outros de `tools/e2e`: abre o app, escolhe "Franquia", começa a temporada, simula 3 semanas e confere que `#/ligas` mostra 8 tabelas, que a tela inicial não cita "Ascend" e que a aba de torneios lista os 6 Ascends.

- [ ] **Step 2: Run to verify it fails**

Run: `CHROME=/opt/pw-browsers/chromium python3 tools/e2e/franquia.py`
Expected: FAIL (rota `#/ligas` não existe)

- [ ] **Step 3: Implement** a tela e os filtros `quiet`.

- [ ] **Step 4: Run to verify it passes**

Run: `CHROME=/opt/pw-browsers/chromium python3 tools/e2e/all.py`
Expected: "tudo passou"

- [ ] **Step 5: Commit**

```bash
git add js/ui/screens/ligas.js js/boot.js js/ui tools/e2e/franquia.py tools/e2e/all.py
git commit -m "Cenário franquia: tela das ligas e Ascend em segundo plano"
```

### Task 10: Medir, documentar e mergear

**Files:**
- Modify: `docs/COMO-FUNCIONA.md` (seção nova "Cenário franquia" depois de "Cenário do zero", e a tabela de módulos do core com `league.js`)
- Create: `docs/FRANQUIA.md` (o spec, com as medições do passo 1)
- Modify: `js/boot.js` (`VERSION`)
- Test: tudo

- [ ] **Step 1: Medir** 10 anos do cenário franquia com os seeds 3, 7 e 11 (script no scratchpad, no molde de `zdyn.js`): campeões de cada liga, vagas do Major por liga a cada ano, quantas vagas trocaram de dono, folha média por liga contra o teto, e se alguma liga passou de 12 vagas ou ficou com time de menos de 5. Anotar os números em `docs/FRANQUIA.md`.

- [ ] **Step 2: Rodar tudo**

Run: `npm test && CHROME=/opt/pw-browsers/chromium python3 tools/e2e/all.py`
Expected: golden "3/3 idênticos", todas as suítes ok, e2e "tudo passou"

- [ ] **Step 3: Commit e merge**

```bash
git checkout -- tools/e2e/__pycache__
git add docs js/boot.js
git commit -m "Cenário franquia: documentação e medições"
git push -u origin claude/beautiful-tesla-1qtw9d
git checkout master && git pull origin master && git merge --no-ff claude/beautiful-tesla-1qtw9d -m "Merge dev: cenário franquia" && git push origin master
git checkout claude/beautiful-tesla-1qtw9d
```
