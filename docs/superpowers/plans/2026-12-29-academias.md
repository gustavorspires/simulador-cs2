# Academias, banco de 1 vaga e venda de jogador: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na franquia, banco de 1 vaga com venda de jogador, e uma academia de 5 por equipe com vaga, alimentada por jovens de 14 e 15 anos, com liga de academia em segundo plano, copa final visível, saída aos 19 e lista de jovens sem academia.

**Architecture:** Módulo novo `js/core/academy.js` (`CSAcademy`, apelido `AC`) guarda toda a regra da academia; market.js, league.js e season.js só chamam ganchos dele, sempre atrás de `AC.on(st)`. A academia não é uma equipe em `db.teams`: é `t.acad` na org, com uma visão virtual (`AC.team(db, "<org>~ac")`) que a copa final e a interface usam. A liga de academia vive em `st.fr.acl`, fora de `st.events`, com simulação rápida de série (sem motor de rounds).

**Tech Stack:** JavaScript puro (navegador e Node), testes Node em `tools/academia.test.js` (novo) e `tools/franquia.test.js`, e2e Python + Playwright em `tools/e2e/`.

**Spec:** `docs/superpowers/specs/2026-12-29-academias-design.md`

## Global constraints

- Só a franquia muda (`st.fr`). Modo aberto e cenário do zero idênticos: `node tools/golden.js` imprime "golden: 3/3 idênticos" ao fim de toda tarefa.
- Todo gancho de academia fica atrás de `AC.on(st)` (`!!(st.fr && st.fr.acad)`). `st.fr.acad`: `{ v: 1 }` ligado; `false` desligado (`opts.acad === false` em `CSSeason.newSeason`, só para testes e medição); `undefined` = save antigo, liga na próxima virada.
- Save antigo carrega em qualquer tarefa publicada: franquia sem academias ganha academias na próxima virada; banco com 2 ou 3 se resolve na próxima janela.
- Valores do spec: banco 1 (`FR_BENCH = 1`); venda pelo gestor com 10% de desconto (`SALE_OFF = 0.1`); venda por falta de caixa (`sellForCash`, pedido ×0,7) sem mudança; academia de 5, sem banco, no máximo 1 import; teto da academia 15% de `capOf`; entrada com 14 ou 15 anos; saída na semana 26 do 2º semestre do ano em que faz 19; subida e compra a partir dos 16, só nas janelas; país do jovem 70% perfil e 30% região; copa com 8, preset `gsl8`, sem VRS, ELO de time principal nem coeficiente.
- Janelas: semana 26 depois dos jogos (`MK.windowOpen`), semana 27 (`MK.semesterEnd`) e semana 0 (`MK.preseason`). Prazo do banco: fim da semana 0.
- Cada tarefa sobe `VERSION` em `js/boot.js` (hoje `202612300500`): Task 1 `202612300600`, Task 2 `202612300700`, e assim por diante até Task 8 `202612301300`.
- Arquivo novo do core entra em `js/boot.js` (SCRIPTS, depois de `js/core/league.js`) e em `js/worker/sim-worker.js` (importScripts, na mesma posição); no Node, `season.js` faz `require("./academy.js")` e market.js/league.js usam busca preguiçosa (`const ACm = () => typeof CSAcademy !== "undefined" ? CSAcademy : require("./academy.js")`).
- Textos de interface, notícias e docs em português, sem travessão, aspas retas, títulos com só a primeira letra maiúscula.
- `tools/academia.test.js` entra no script "test" do `package.json` logo depois de `node tools/revelacao.test.js` e termina com "academia: ok".
- Antes de cada commit: `git checkout -- tools/e2e/__pycache__`; nenhum .pyc no commit. Commit só com os caminhos da tarefa (`git add -- <caminhos> && git commit -m "..." -- <caminhos>`), mensagem terminando com:

  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01A4vAuz1ngzaBsxa9SrSUXE
  ```
- Verificação de fim de tarefa (todas): `node tools/academia.test.js` ("academia: ok"), `node tools/golden.js` ("golden: 3/3 idênticos"), `npm test` (exit 0), e nas tarefas com interface `CHROME=/opt/pw-browsers/chromium python3 tools/e2e/all.py` ("e2e: tudo passou").
- Publicação: a Task 1 é publicável sozinha. As Tasks 2 a 8 deixam o jogo jogável e o save compatível a cada passo, mas a academia só aparece na tela com a Task 7; o ideal é publicar 2 a 7 juntas.

## Review focus

- Save de franquia antigo carregado no meio do semestre (semana 10, sem `st.fr.acad`, uma equipe com 3 no banco): carrega, joga até a virada sem erro, ganha academias para toda equipe com vaga e termina a semana 0 com banco de no máximo 1. Teste: Task 2, Step 1 ("save antigo").
- Proposta pendente da IA por um jovem da academia gerida que subiu, foi dispensado ou ficou sem academia (vaga perdida) antes da resposta: `GM.respond` devolve "não está mais na academia" e a proposta não executa. Teste: Task 4, Step 1 ("proposta velha").
- Jogador apagado do save (nunca jogou) com link antigo no feed ou na URL: a página do jogador mostra "Jogador não encontrado" e o feed não quebra. Teste: Task 7, e2e `academia.py`.
- Academia com 1 import e o gestor puxando da lista outro não residente: recusa com mensagem; a geração e a IA nunca passam de 1. Teste: Task 4, Step 1 ("import cheio"), e Task 2, checagem por semestre.
- Contratação fora da janela que estoura o banco (emergência ou limite de imports no `sign`): o excedente vai à venda na hora e, sem comprador, sai no prazo da semana 0 seguinte; nenhuma equipe começa a semana 1 com mais de 1 no banco. Teste: Task 1, Step 1 ("banco no meio do semestre").

---

### Task 1: Banco de 1 vaga e pôr à venda

**Files:**
- Modify: `js/core/market.js` (benchMax, toBench, askPrice, search, gmPlace, gmIncoming, gmRespond, preseason, windowOpen, betOnYouth, GM, return), `js/core/season.js` (newSeason grava `rules.world.bench = 1` na franquia), `js/ui/screens/gestao.js` (botão e selo), `js/ui/screens/regras.js` (linha "Reservas por equipe" fixa em 1 na franquia), `js/boot.js` (VERSION)
- Create: `tools/academia.test.js`
- Modify: `package.json`, `tools/franquia.test.js` (checagem de banco no modo `--dez`), `tools/e2e/franquia.py`
- Docs: `docs/FRANQUIA.md` (seção "Banco e venda"), `docs/COMO-FUNCIONA.md` (Cenário franquia)

**Interfaces:**
- Produces:
  - `MK.benchMax(st) -> number`: 1 com `st.fr`; fora dela, como hoje (regra ou 3).
  - `p.sale = { si, k }`, k `"gestor"` ou `"excesso"`; `MK.listSale(st, db, t, p, k) -> void` (feed "venda": "X põe Y à venda"), `MK.unlist(p) -> void`. `sign` e `release` apagam `p.sale`.
  - `MK.saleWindow(st, db, pct, ctx) -> number` (vendas feitas): para cada jogador à venda de equipe da IA, o comprador é achado como no `forcedSale` (extrair `findBuyer(st, db, seller, p, fee, pct, locked) -> { b, out } | null` e usar nos dois), taxa `round(value × (1 - SALE_OFF), 5000)`.
  - `MK.saleDeadline(st, db, ctx) -> void`: equipe da franquia com banco acima de `benchMax`: dispensa (`release(..., "dispensa")`, com a rescisão de hoje) os do banco à venda, do menor valor ao maior, até caber; se ainda passar (gerida sem ninguém à venda), põe à venda e dispensa o de maior salário. Gerida: `gmLog` em cada caso.
  - `MK.benchExcess(st, db, ctx) -> void`: na abertura da janela, equipe da IA com banco acima do limite põe à venda o excedente de menor `value`; gerida recebe só um `gmLog` avisando o prazo.
  - `MK.GM.sell(st, db, tid, pid, on, ctx) -> { ok, msg }`: põe ou tira da venda (só jogador do elenco gerido, sem empréstimo).
  - `MK.askPrice(st, db, p, pct)` exportado; com `p.sale` o pedido é ×(1 − SALE_OFF).
  - `tools/academia.test.js`: `ok(cond, msg)`, `run(seed, sems, opts) -> Promise<report>` (processo filho com `--anos`, como o `--dez` de `tools/franquia.test.js`, sobre `tests/fixtures/franquia-db.json`), e a lista `CHECKS` de funções `(st, db, tag, rep) => void` que o filho roda no começo de cada semestre (depois da semana 0). As tarefas seguintes só acrescentam checagens e asserções.

- [ ] **Step 1: testes que falham** em `tools/academia.test.js`:
  - `MK.benchMax` vale 1 numa temporada de franquia e 3 no modo aberto; `st.rules.world.bench === 1` na franquia nova.
  - `askPrice` de um jogador com `p.sale` é 0,9 vez o do mesmo jogador sem `p.sale` (arredondado a 1000).
  - toBench na franquia com banco cheio: ninguém é dispensado na hora; o que desce fica com `p.sale.k === "excesso"` e o banco fica com 2 durante a janela.
  - "banco no meio do semestre": na semana 5, forçar um 2º reserva via `sign` com limite de imports estourado; ele fica à venda; na semana 1 do semestre seguinte o banco tem no máximo 1.
  - `GM.sell` liga e desliga `p.sale`; jogador à venda de equipe gerida recebe ao menos uma proposta em `st.gm.inbox` ao longo de 1 ano (seed 3) com taxa `round(value × 0,9)` no momento da proposta.
  - `run(3, 4)`: em todo semestre, depois da semana 0, toda equipe da franquia com banco de no máximo 1; ao menos uma venda de `p.sale` executada (feed "venda" com "à venda").
  - "save antigo de banco": franquia com uma equipe da IA e uma gerida com 3 no banco (montado à mão na semana 10): na semana 1 seguinte as duas têm no máximo 1; a da IA vendeu ou dispensou os de menor valor; a gerida, sem ação do gestor, perdeu o de maior salário.
  - Em `tools/franquia.test.js`, modo `--dez`: depois da semana 0 de cada semestre, `bad.push` para equipe da franquia com banco acima de 1.
- [ ] **Step 2: rodar** `node tools/academia.test.js` e ver falhar ("benchMax" e as demais).
- [ ] **Step 3: implementar** conforme as interfaces. Decisões:
  - `benchMax`: `st && st.fr ? FR_BENCH : <regra de hoje>`; `newSeason` da franquia grava `rules.world.bench = 1` (a tela de regras mostra "1 (franquia)" desabilitado).
  - `toBench` na franquia: sem a dispensa do pior; quem passa do limite ganha `listSale(..., "excesso")`.
  - `search`: jogador com `p.sale` de equipe da IA entra como candidato também durante o semestre (como `forSale`); `askPrice` aplica o desconto.
  - `gmPlace` na franquia, dentro da janela: com banco cheio devolve `"banco"` e a mensagem do `gmOffer` avisa que o banco passa do limite até o fim da semana 0.
  - `gmIncoming`: jogador gerido à venda entra sempre na lista de alvos, sem o sorteio de 35% e com ganho mínimo 0; taxa `round(value × 0,9)`.
  - Ordem na janela: `windowOpen` chama `benchExcess`; `semesterEnd` chama `saleWindow` depois das passadas de `tryUpgrade`; `preseason` chama `saleWindow` e por último `saleDeadline`.
  - `betOnYouth`: troca `>= 2` por `>= benchMax(st)`.
  - Gestão: no painel do jogador gerido, botão `data-gm-sell` ("Pôr à venda" / "Tirar da venda"); selo "à venda" na linha do elenco.
- [ ] **Step 4: rodar** `node tools/academia.test.js` ("academia: ok"), `node tools/franquia.test.js` ("franquia: ok"), `node tools/golden.js`, `npm test`.
- [ ] **Step 5: e2e** em `tools/e2e/franquia.py`: gerir uma equipe, abrir o painel de um titular, clicar "Pôr à venda", ver o selo "à venda" na linha; a tela de regras mostra "Reservas por equipe" com 1 e desabilitado. Rodar `CHROME=/opt/pw-browsers/chromium python3 tools/e2e/all.py` ("e2e: tudo passou").
- [ ] **Step 6: docs** FRANQUIA.md "Banco e venda" (1 vaga, venda com 10%, limite flexível na janela, prazo da semana 0, venda por caixa com 30% como antes, saves antigos) e COMO-FUNCIONA.md.
- [ ] **Step 7: commit** "Franquia: banco de 1 vaga e pôr jogador à venda".

### Task 2: Academia: modelo, abertura, fechamento, geração, saída aos 19 e lista

**Files:**
- Create: `js/core/academy.js`
- Modify: `js/core/youth.js` (`kid`, `makeOne` com `opts.floor`, exportar `momWeights`), `js/core/market.js` (filtro de livre, windowOpen, weekly, betOnYouth, sign), `js/core/league.js` (initState, residency, semesterEnd), `js/core/season.js` (require, newSeason passa `acad`), `js/boot.js`, `js/worker/sim-worker.js`
- Test: `tools/academia.test.js`
- Docs: `docs/FRANQUIA.md` (seção "Academias"), `docs/COMO-FUNCIONA.md` (módulos do core, ordem de carga, cenário franquia)

**Interfaces:**
- Consumes: `MK.benchMax`, `CHECKS` e `run` (Task 1).
- Produces (estado): `t.acad = { id: "<org>~ac", ids: [5 pids], since: S }`; `p.acad = orgId` (sem `ct`, `mor`, `wear`; `p.team` fica null); `p.asal` (salário do semestre); `p.yl = { reg, si }` (lista de jovens sem academia); `p.pro = 1` (jogou série oficial da franquia).
- Produces (`CSAcademy`):
  - `AC.on(st) -> boolean`; `AC.id(orgId) -> string`; `AC.ownerOf(db, x) -> team | null` (x: id de academia ou jogador).
  - `AC.team(db, aid) -> { id, name: "<org> Academy", tag: "<tag>A", color, region, lg, players, maps, acadOf } | null` (visão, não guardada).
  - `AC.open(st, db, t, ctx) -> void`, `AC.close(st, db, t, ctx) -> void` (os 5 vão para a lista), `AC.fill(st, db, t, ctx) -> number` (vagas preenchidas: lista primeiro, depois jovem gerado), `AC.turn(st, db, ctx) -> void` (virada: migra save antigo, fecha quem não tem vaga, abre para quem tem, novas primeiro, e completa todas).
  - `AC.toList(st, db, p, why) -> void`, `AC.exits(st, db, ctx) -> number` (só no 2º semestre: idade >= 19 vai para a lista), `AC.retire(st, db, p) -> boolean` (true quando apaga), `AC.purge(st, db, pid) -> void`.
  - `AC.salOf(st, t, p) -> number`, `AC.payroll(st, db, t) -> number`, `AC.importsOk(db, t, ids) -> boolean`.
  - `MK.isFree(st, p) -> boolean`: `!p.team && !p.ret && !p.acad && !(p.yl && ageOf(st, p) < 16)`.
  - `Y.kid(st, db, countries, reg, seedKey, opts) -> player` (idade 14 ou 15, `opts.country` decidido pela academia).

- [ ] **Step 1: testes que falham** em `tools/academia.test.js`:
  - Franquia nova (pirâmide, seed 3): toda equipe com vaga tem `t.acad` com 5 jogadores de 14 ou 15 anos, `p.acad === t.id`, `p.team === null`; nenhuma org do VPC tem academia; `AC.importsOk` vale em todas; soma de `p.asal` de cada academia <= 15% de `LG.capOf(st, t.lg)`.
  - País: em 200 jovens gerados para uma org de perfil `country` (FURIA, BR), pelo menos 60% são do país do perfil; para uma org de perfil `region`, todos da região.
  - `MK.isFree`: jogador de academia e jovem da lista com 15 anos não são livres; jovem da lista com 16 é. `preMarket` e `fillGap` nunca assinam quem não é livre.
  - `run(3, 8)` (4 anos), checagens por semestre: toda equipe com vaga com academia de 5; nenhuma academia com 2 imports; ninguém com 19 ou mais em academia depois da semana 26 do 2º semestre; jogador de academia nunca em `t.players` nem `t.bench`; sem `Y.cohort` nem reposição de aposentado na franquia (nenhum jogador novo com 16 ou 17 anos e `hist[0].k === "surge"` fora de academia, exceto geração de ouro).
  - Fechamento: forçar a venda da vaga de uma org (crise) e virar o semestre: a academia dela some e os 5 ficam com `p.yl.reg` da região, `faSince` do semestre.
  - Lista: um jovem de 15 anos da lista é puxado por uma academia da região antes de gerar outro; com 16 ou mais, uma equipe do VPC pode contratá-lo como livre.
  - Residência: o semestre na academia soma 1 em `p.res[t.lg]`; com 6 semestres e chegada com até 20 anos, `LG.resident` vira true.
  - Aposentadoria: jovem da lista que nunca jogou (`!p.pro`) e cai na regra dos livres é apagado de `db.players`, `st.pstats`, `st.pev`, `st.tmaps`, `st.career` e `st.fr.acl.pl`; com `p.pro`, vira aposentado enxuto como hoje.
  - "save antigo": franquia com `acad: false` até a semana 10, depois `delete st.fr.acad`, ida e volta em JSON, `S.ensureWorld`: joga até a virada sem erro; os livres jovens de antes seguem livres; na semana 0 toda equipe com vaga tem academia e `st.fr.acad.v === 1`.
  - `opts.acad === false`: nenhuma academia em 2 anos.
- [ ] **Step 2: rodar** `node tools/academia.test.js` e ver falhar (`CSAcademy` não existe).
- [ ] **Step 3: implementar** `js/core/academy.js` e os ganchos. Decisões:
  - Ligação: `LG.initState` grava `st.fr.acad = opts.acad === false ? false : { v: 1 }` e chama `AC.turn` no fim (as academias da fundação nascem na semana 0); `newSeason` passa `acad: opts.acad` ao `initState`. `AC.turn` roda no fim de `LG.semesterEnd` (depois do `pyramidTurn`), nos dois layouts; com `st.fr.acad === undefined`, grava `{ v: 1 }` e abre todas.
  - Geração (`AC.fill` quando a lista não tem ninguém): `Y.kid` com idade 14 ou 15 (50%), potencial como hoje (`means`, `mom`, `boom` do mercado) e OVR `max(45, pa - (idade 14 ? 24 : 21) - floor(r() * 6))` (valores de partida; a Task 3 calibra). País: com 70%, pelo `recruitOf` da org (country: o país; lang: sorteio entre os `pref` ou os países da língua na região; set: `pref`; region e world: pesos de `ORIGINS` da região); com 30%, `Y.momWeights` da região. Se a academia já tem 1 import e o país sorteado não é residente da liga da org, sorteia de novo entre os países residentes da região (pesos de `ORIGINS`).
  - Lista: quem tem até 18 anos pode ir para qualquer academia da região; a ordem é `recruitFit` e depois potencial, sem barrar por perfil (para nenhum jovem ficar preso). Puxada respeita o limite de import.
  - Salário: `p.asal = round500(capOf(lg) × min(0.03, 0.01 + 0.002 × (idade - 14) + 0.0004 × max(0, OVR - 55)))`, revisto em cada janela; 5 × 3% fecha os 15%. `MK.weekly` desconta `AC.payroll` junto da folha; não entra em `payroll`, `capLoad` nem no piso.
  - Saída: `MK.windowOpen` chama `AC.exits` (2º semestre) e `AC.fill` em todas, no lugar de `Y.replacement` e `newGeneration`, quando `AC.on(st)`. `betOnYouth` não roda com `AC.on(st)`.
  - `p.pro`: `playSeries` marca `db.players[pid].pro = 1` nos 10 escalados quando `st.fr`.
  - Aposentadoria: no laço de `windowOpen`, quem cai na regra e tem `p.yl && !p.pro` passa por `AC.purge` em vez de virar aposentado (não abre vaga de técnico).
  - Residência: `LG.residency` soma também `t.acad.ids` na liga da org.
  - Filtro de livre: trocar `!c.team && !c.ret` por `MK.isFree(st, c)` em market.js (stock, gmEmergency, gapFallback, search, preMarket, createOrg, homegrown, frSign, betOnYouth) e no `pickStandin` de season.js. `gmFilter` ignora `p.acad`. `sign` apaga `p.yl` e `p.acad`.
- [ ] **Step 4: rodar** `node tools/academia.test.js`, `node tools/franquia.test.js`, `node tools/migrate.test.js`, `node tools/golden.js`, `npm test`.
- [ ] **Step 5: docs** FRANQUIA.md "Academias" (quem tem, 5 sem banco, 1 import, teto de 15%, entrada aos 14 e 15, país 70/30, saída aos 19, lista, aposentadoria e exclusão do save, saves antigos); COMO-FUNCIONA.md (academy.js nos módulos e na ordem de carga).
- [ ] **Step 6: commit** "Academias: modelo, geração por demanda, saída aos 19 e lista de jovens".

### Task 3: Liga de academia em segundo plano e evolução

**Files:**
- Modify: `js/core/academy.js` (plan, week, table), `js/core/season.js` (setupSemester e weekGen chamam o AC), `js/core/market.js` (envOf), `js/boot.js`
- Test: `tools/academia.test.js`
- Docs: `docs/FRANQUIA.md`, `docs/COMO-FUNCIONA.md`

**Interfaces:**
- Consumes: `t.acad`, `AC.team`, `AC.on` (Task 2).
- Produces:
  - `st.fr.acl = { key: "<ano>-<sem>", lg: { [lg]: { name, teams: [aid], sched: [[[a, b]]], wk: [semana por rodada], tab: { [aid]: { j, w, l, pts, md } }, res: [[a, b, ma, mb, wk]] } }, pl: { [pid]: [mapas, somaRating] }, hist: [{ key, lg, champ, vice }] }` (hist com no máximo 28 linhas).
  - `AC.plan(st, db) -> void` (chamado por `setupSemester` na franquia, depois de `LG.plan`), `AC.week(st, db, w) -> void` (chamado em `weekGen` depois do laço de `runPhase`), `AC.table(st, lg) -> [{ id, j, w, l, pts, md }]`, `AC.maps(st, pid) -> number`.

- [ ] **Step 1: testes que falham**:
  - Semestre completo (seed 3): uma liga por liga ativa em `st.fr.acl.lg`, nome `<sigla> Academy <ano>.<sem>`, com as academias das equipes com vaga; turno e returno em MD1, rodadas nas semanas 1 a 9 e 13 a 21; toda série jogada na semana 22; `AC.table` ordenada por pontos.
  - Nada em `st.events` com academia; nenhum id `~ac` em `st.elo`, `st.vrs.pts`, `st.pstats`, `st.titles`; nenhuma notícia com "Academy" no semestre.
  - `st.fr.acl.pl` tem mapas e rating de cada jogador de academia; nada mapa a mapa guardado.
  - Calibração (`run(3, 10)` e `run(7, 10)`): a média do OVR na saída aos 19 fica entre B - 2 e B + 3, com B = média do OVR de 200 jovens de 17 anos de `Y.cohort(..., { sizes: { "Europa": 200 }, age: 17 })` (quem hoje surge com 17).
- [ ] **Step 2: rodar** e ver falhar.
- [ ] **Step 3: implementar**. Algoritmo da série (decisão; os testes não o fixam):

  ```
  sA, sB = média do OVR dos 5; pA = 1 / (1 + exp(-(sA - sB) / 4)); rng = E.rngFrom(hash(seedBase, key, lg, rd, a, b))
  vence A se r() < pA; placar 13 x floor(r() * 12)
  rating de cada um = clamp(1 + (OVR - (sA + sB) / 2) * 0.015 + (venceu ? 0.1 : -0.1) + (r() - 0.5) * 0.4, 0.2, 2.2)
  ```
  Tabela: vitória 3 pontos; desempate por saldo de rounds (`md`) e depois ordem de `teams`. Fechada a liga, empurra `{ key, lg, champ, vice }` em `hist`. Evolução: `envOf` com `p.acad` usa `clamp(ACAD_ENV.base + ACAD_ENV.k × min(1.1, mapas / (ACAD_ENV.full × max(4, semanas) / 26)), 0.25, 0.6)`, começando com `base 0.3, k 0.25, full 22`; calibrar `ACAD_ENV` e a distância de entrada da Task 2 até o teste de calibração passar.
- [ ] **Step 4: rodar** os testes e medir o semestre da franquia (`tools/bench.js` ganha `--franquia` e `--sem-academia`): anotar o tempo médio ligado e desligado; ligado no máximo 10% mais lento. Se passar, `developWeek` roda os jogadores de academia de 2 em 2 semanas com escala dobrada.
- [ ] **Step 5: rodar** `node tools/golden.js`, `npm test`.
- [ ] **Step 6: docs** FRANQUIA.md (liga de academia, em segundo plano, sem VRS e sem notícia) e COMO-FUNCIONA.md (simulação rápida).
- [ ] **Step 7: commit** "Academias: liga de academia em segundo plano".

### Task 4: Subida, compra, emergência e academia do time gerido

**Files:**
- Modify: `js/core/academy.js`, `js/core/market.js` (search, attempt, preMarket, semesterEnd, preseason, fillGap, gmEmergency, gmIncoming, gmExecute, gmRespond, GM), `js/boot.js`
- Test: `tools/academia.test.js`
- Docs: `docs/FRANQUIA.md`

**Interfaces:**
- Consumes: `AC.fill`, `AC.ownerOf`, `MK.isFree`, `MK.listSale` (Tasks 1 e 2).
- Produces:
  - `AC.bonus(st, t, p) -> number`: bônus do jovem na comparação, `ACAD_BONUS.pot × max(0, projScore - evalFor) + ACAD_BONUS.sal` (partida `pot 0.5, sal 0.03`).
  - `AC.promote(st, db, t, p, out, pct, ctx, why) -> boolean`: `sign(..., 0, "academia", pct)` com o salário do mercado (precisa caber no teto), `out` vai ao banco (`toBench`, venda se cheio), `AC.fill` na hora; feed "academia" e notícia se a org é do terço de cima.
  - `AC.price(st, db, p, pct) -> number` (= `MK.value`), `AC.buy(st, db, b, p, fee, pct, ctx) -> boolean` (dono recebe a taxa, `AC.fill` na hora).
  - `AC.emergency(st, db, t, pct, ctx) -> boolean`: chama de graça o melhor da academia com 16 ou mais que cabe no teto e no limite de imports; sem ninguém, false.
  - `AC.windowPass(st, db, pct, locked, ctx, r) -> number`: para cada equipe da IA com vaga, cada jovem com 16 ou mais (do melhor ao pior) contra o titular mais fraco da mesma função, via `search(..., { outId, acadOnly: true })`.
  - `search` com `o.acadOnly`: só segue se o 1º da lista for da própria academia.
  - `MK.GM.acadUp(st, db, tid, pid, ctx)`, `MK.GM.acadRelease(st, db, tid, pid, ctx)`, `MK.GM.acadPull(st, db, tid, pid, outPid, ctx)`, todas `-> { ok, msg }`.

- [ ] **Step 1: testes que falham**:
  - `run(3, 8)` e `run(7, 8)`: dos jogadores que chegaram ao ano da saída, entre 20% e 70% subiram ou foram comprados antes dos 19 (`hist` com `k` "academia" ou "compra-academia"); ninguém sobe com menos de 16; subida e compra só nas semanas 26, 27 e 0, menos a emergência; nenhum time do VPC compra jovem de academia.
  - Compra: jovem de 17 anos da academia de uma org da IA comprado por outra com vaga paga `AC.price`; o dono recebe a taxa no ledger; a academia volta a ter 5 na mesma semana.
  - Emergência: equipe da IA da franquia com 4 titulares na semana 5 e um jovem de 16 na academia: sobe o jovem, sem contratar livre; sem jovem de 16 ou mais, contrata livre como hoje. O mesmo com `gmEmergency`.
  - Gestor: `acadUp` fora da janela ou com 15 anos devolve `ok: false`; na janela com 16, sobe e a academia repõe. `acadRelease` manda para a lista e repõe. "import cheio": `acadPull` de um não residente com a academia já tendo 1 import devolve `ok: false` com mensagem de import.
  - "proposta velha": proposta da IA por jovem da academia gerida em `st.gm.inbox`; depois `acadUp` dele; `GM.respond(..., "aceitar")` devolve `ok: false` e a proposta fica "jogador já saiu".
  - A academia gerida recebe proposta da IA por um jovem de 16 ou mais (aceitar executa a venda com a taxa ao gestor).
- [ ] **Step 2: rodar** e ver falhar.
- [ ] **Step 3: implementar**. Decisões:
  - `search`: jovem da própria academia (16+) entra como candidato `own`, sem taxa, com `u += AC.bonus`; jovem de outra academia (16+, dono da IA) entra só na janela e só para equipe com vaga, com `fee = AC.price`; jovem de academia gerida nunca. `attempt` desvia para `AC.promote` ou `AC.buy` (o jogador ainda pode recusar a compra, `accepts`).
  - `preMarket`: os jovens da própria academia com 16+ entram em `look` com o bônus; se um deles é o melhor, `AC.promote` direto, sem oferta.
  - `semesterEnd` (depois das passadas de `tryUpgrade`) e `preseason` chamam `AC.windowPass`.
  - `fillGap` fora da janela na franquia e `gmEmergency` (depois do banco) tentam `AC.emergency` antes do livre.
  - `gmIncoming` inclui os jovens 16+ da academia gerida; `gmExecute` e `gmRespond` reconhecem o dono por `AC.ownerOf` e executam com `AC.buy`.
  - Calibrar `ACAD_BONUS` até o teste dos 20% a 70% passar.
- [ ] **Step 4: rodar** `node tools/academia.test.js`, `node tools/franquia.test.js`, `node tools/gm.test.js`, `node tools/golden.js`, `npm test`.
- [ ] **Step 5: docs** FRANQUIA.md (subida pela comparação com o mercado, compra a partir dos 16, emergência, controle do gestor).
- [ ] **Step 6: commit** "Academias: subida, compra e emergência".

### Task 5: Geração de ouro na academia

**Files:**
- Modify: `js/core/market.js` (goldenGeneration), `js/core/academy.js`, `js/core/youth.js` (golden aceita `opts.ageMin` e `opts.ageSpan`), `js/boot.js`
- Test: `tools/academia.test.js`
- Docs: `docs/FRANQUIA.md`

**Interfaces:**
- Consumes: `AC.toList`, `AC.importsOk` (Task 2) e `MK.recruitOf`, `MK.recruitFit` (exportar se ainda não estiverem).
- Produces:
  - `MK.goldenGeneration(st, db, pct, ctx, o = {}) -> void` com `o.force` (pula o sorteio de 25%) e `o.cc` (país), só para testes.
  - `AC.goldTarget(st, db, cc, reg) -> team | null`: entre as orgs com vaga da região, não geridas, cuja liga tem `cc` como residente e cujo perfil aceita `cc`; ordem: perfil de país (`pref[0] === cc`), depois língua, depois região, depois world; empate pela pior posição (`boardPct`) e depois `hash`.
  - `AC.goldIn(st, db, t, five, ctx) -> void`: os 5 da academia vão para a lista; os 5 da geração entram com `p.gold = S`, idade 15 ou 16.

- [ ] **Step 1: testes que falham** (pirâmide, seed 3, `force`):
  - `cc: "DK"`: os 5 entram na academia de uma org da `nor` que aceita DK; idades 15 ou 16; os 5 de antes estão na lista; notícia "A academia da <org> tirou a sorte grande"; fase de ouro do país iniciada como hoje (`st.booms`, com a regra ligada).
  - Equipe gerida nunca recebe: geridas todas as candidatas, a geração vai para outra ou cai no caminho de hoje.
  - Sem org que aceite: todas as franquias com perfil `{ scope: "country", pref: ["FI"], fixed: 1 }` e `cc: "BR"`: 5 livres de 17 a 19 anos, nenhuma academia mudou.
  - Raridade: em `run(3, 20)`, gerações de ouro entre 2 e 9 (cerca de 1 a cada 4 janelas).
- [ ] **Step 2: rodar** e ver falhar.
- [ ] **Step 3: implementar** o ramo da franquia em `goldenGeneration`, antes do caminho de hoje: mesmo sorteio de país; com `AC.goldTarget`, gera com `Y.golden` (idade 15 ou 16, mesma distância e potencial de hoje) e chama `AC.goldIn`; sem alvo, o caminho de hoje sem mudança. Notícia com a frase do spec, tipo "jovens".
- [ ] **Step 4: rodar** os testes, `node tools/golden.js`, `npm test`.
- [ ] **Step 5: docs** FRANQUIA.md (geração de ouro na academia).
- [ ] **Step 6: commit** "Academias: geração de ouro vai para uma academia".

### Task 6: Copa das academias

**Files:**
- Modify: `js/core/rules.js` (tier `acad`), `js/core/league.js` (plan, entrants), `js/core/academy.js` (cupField), `js/core/season.js` (playSeries, drawGroups, finish, runPhase), `js/core/stories.js`, `js/core/press.js`, `js/core/hltv.js`, `js/boot.js`
- Test: `tools/academia.test.js`
- Docs: `docs/FRANQUIA.md`, `docs/COMO-FUNCIONA.md` (propriedades dos tiers)

**Interfaces:**
- Consumes: `st.fr.acl` e `AC.table` (Task 3), `AC.team`, `AC.ownerOf` (Task 2).
- Produces:
  - `RU.TIERS.acad`: base `t4`, `label: "Academias"`, `k: 0`, `w: 0`, `rank: 0.5`, `invites: false`, `busy: false`, `aw: 0`, `evps: 0`, `mvp: 0`, `travel: 0`, `acad: true`.
  - Evento em `LG.plan`, no fim da lista (os ids dos outros não mudam): `{ name: "Copa das Academias <ano>.<sem>", kind: "acad", tier: "acad", size: 8, fmt: preset gsl8, phases: [{ week: 22, run: "stage", k: 0 }, { week: 23, run: "po" }], src: { type: "acad" }, prize: round(20000 × prize da regra) }`, LAN na sede do Major do semestre.
  - `AC.cupField(st, db) -> aid[]`: campeões das ligas de academia pela ordem do coeficiente e depois os vices pela mesma ordem, até 8; `LG.entrants` devolve isso para `src.type === "acad"` (e `runPhase` inclui "acad" na lista de tipos).

- [ ] **Step 1: testes que falham** (semestre completo, pirâmide, seed 3):
  - Copa com 8: os 7 campeões e o vice da 1ª do coeficiente; status "done", campeão e MVP; `e.pstats` com estatística completa.
  - Sem efeito em VRS, ELO e coeficiente: `st.vrs` e `st.elo` sem ids `~ac`; `LG.coefTable` igual antes e depois da semana 23; `st.pstats` sem jogador que só jogou a copa.
  - Prêmio no ledger da org dona ("Copa das Academias"); título em `st.titles[dono]` com `tier: "acad"`; nenhuma carreira (`st.career`) ganha título por ela.
  - Notícia do campeão da copa; nenhuma pauta (press) ou lance com a copa.
  - Quem jogou a copa ganha `p.pro`.
  - Layout clássico (8 ligas): 8 campeões.
- [ ] **Step 2: rodar** e ver falhar.
- [ ] **Step 3: implementar**. Decisões em `playSeries` quando `TP(e).acad`: times por `db.teams[id] || AC.team(db, id)`; sem `CH.initTeam`, entrosamento neutro, sem `MK.travel`, sem desfalques (`lineupFor` devolve os 5), sem ELO, `VR.logMatch`, `st.tmaps`, `st.wload`, `st.played` nem `st.pstats` (só `e.pstats`); mapas da academia = os da org dona. `drawGroups` e a chave semeiam pela ordem de `e.teams`. `finish`: prêmio para o dono (`MK.prize`), sem `st.earnings` nem `VR.logPrize`, título no dono, `ST.champion` sem títulos de carreira, notícia com o nome da visão. Stories e press tratam o tier `acad` como `quiet` (sem sequências, recordes, pautas e lances); `HL.week` ignora o tier.
- [ ] **Step 4: rodar** os testes, `node tools/formats.test.js`, `node tools/golden.js`, `npm test`.
- [ ] **Step 5: docs** FRANQUIA.md (copa das academias) e COMO-FUNCIONA.md (tier `acad`).
- [ ] **Step 6: commit** "Academias: copa final das academias".

### Task 7: Telas da academia

**Files:**
- Modify: `js/ui/temporada.js` (`ST` resolve academia; aba "Academia" na página da equipe; `acadTable`), `js/ui/screens/gestao.js` (aba "Academia" com ações; exporta `gmAct` como `GM_ACT`; filtro "Jovens sem academia" no Contratar), `js/core/market.js` (`gmFilter` com `f.status === "semacad"`), `js/ui/screens/jogador.js` (selo de academia e de lista), `js/ui/screens/mercado.js` (painel "Jovens sem academia" com filtro de região), `js/ui/screens/ligas.js` (tabela da liga de academia recolhida), `css` do projeto se preciso, `js/boot.js`
- Create: `tools/e2e/academia.py`
- Modify: `tools/e2e/all.py` (TESTS ganha "academia" depois de "franquia")
- Docs: `docs/FRANQUIA.md` (seção "A tela")

**Interfaces:**
- Consumes: `AC.team`, `AC.table`, `AC.ownerOf`, `MK.GM.acadUp/acadRelease/acadPull`, `MK.GM.sell` (Tasks 1 a 6).
- Produces: `acadTable(st, W, t, { actions }) -> string` (global em temporada.js, usada pela página da equipe e pela gestão); atributos de clique `data-ac-up`, `data-ac-rel`, `data-ac-pull` (com selects `#ac-pull-in` e `#ac-pull-out`); `GM_ACT(f)`.

- [ ] **Step 1: e2e que falha** `tools/e2e/academia.py` (franquia, seed 5, depois da semana 0):
  - página da equipe com vaga: aba "Academia" com 5 linhas (nick, função, idade, OVR, potencial em estrelas, selo de import); equipe do VPC sem a aba;
  - equipe gerida na janela (avançar até a semana 26 do 2º semestre): botão "Subir para o time principal" só em quem tem 16 ou mais; clicar sobe o jovem e a aba continua com 5;
  - página de jogador de academia: selo "Academia" com link para a org; jovem da lista: selo "Sem academia";
  - mercado: painel "Jovens sem academia" filtra por região; gestão, Contratar, status "Jovens sem academia" lista só jovens da lista;
  - ligas: seção recolhida "Academias" com a tabela de cada liga;
  - torneios: a copa das academias aparece como torneio, com os nomes "<org> Academy";
  - `#/jogador/<id apagado>` mostra "Jogador não encontrado".
- [ ] **Step 2: rodar** `CHROME=/opt/pw-browsers/chromium python3 tools/e2e/academia.py` e ver falhar.
- [ ] **Step 3: implementar** as telas. Ações só para equipe gerida, pelos `MK.GM.*`, via `GM_ACT`; mensagens dos `{ ok, msg }` no toast. Textos: "Subir para o time principal", "Dispensar da academia", "Puxar da lista", "Jovens sem academia".
- [ ] **Step 4: rodar** `CHROME=/opt/pw-browsers/chromium python3 tools/e2e/all.py` ("e2e: tudo passou"), `node tools/golden.js`, `npm test`.
- [ ] **Step 5: docs** FRANQUIA.md (onde ver e mexer na academia).
- [ ] **Step 6: commit** "Academias: telas da equipe, jogador, mercado, ligas e gestão".

### Task 8: Saves antigos, documentação final e medição

**Files:**
- Create: `tools/medir-academias.js`
- Modify: `tools/academia.test.js`, `tools/migrate.test.js` (se o caso franquia couber lá), `docs/FRANQUIA.md` (seção "Medições"), `docs/COMO-FUNCIONA.md`, `js/boot.js`

**Interfaces:**
- Consumes: tudo das Tasks 1 a 7.
- Produces: `node tools/medir-academias.js [seed] [anos]` imprime, com academias ligadas e desligadas (`acad: false`), jogadores ativos, aposentados e total, e o tamanho do `JSON.stringify(st)` em MB nos anos 0, 1, 3 e 5, e o tempo médio do semestre.

- [ ] **Step 1: teste que falha**: "save antigo completo" em `tools/academia.test.js`: franquia com `acad: false` jogada 1 ano e meio (gerida uma equipe, com 3 no banco, uma geração de ouro livre e jovens livres de 16 e 17), `delete st.fr.acad`, apagar `p.pro` e `p.sale` de todos, ida e volta em JSON, `S.ensureWorld`, e jogar 2 anos: sem erro; academias abertas na 1ª virada; liga de academia e copa no semestre seguinte; banco de no máximo 1 a partir da 1ª semana 1; nenhum jogador de antes apagado (só quem tem `p.yl`); `tools/migrate.test.js` segue "migrações: ok".
- [ ] **Step 2: rodar** e corrigir o que falhar.
- [ ] **Step 3: medir** `node tools/medir-academias.js 3 5`. Aceite: tempo do semestre ligado <= 1,10 × desligado; no ano 3, total de jogadores ligado - desligado <= 450 e save ligado <= 1,3 × desligado; crescimento do total do ano 3 ao 5 ligado <= 1,15 × desligado. Referência de hoje (antes da Task 2): cerca de 616 jogadores no começo, 870 depois de 3 anos e save de cerca de 3,2 MB. Fora do aceite: voltar à Task 2 (exclusão e aposentadoria) ou à Task 3 (evolução de 2 em 2 semanas) antes de seguir.
- [ ] **Step 4: docs** FRANQUIA.md "Medições" com a tabela da medição e uma frase do que ela mostra; revisão final de FRANQUIA.md e COMO-FUNCIONA.md contra o spec (banco, venda, academia, liga, copa, saída, lista, ouro, telas, saves antigos, revelação sem mudança).
- [ ] **Step 5: rodar** `node tools/academia.test.js`, `node tools/franquia.test.js`, `node tools/golden.js`, `npm test`, `CHROME=/opt/pw-browsers/chromium python3 tools/e2e/all.py`.
- [ ] **Step 6: commit** "Academias: saves antigos, medição e documentação".
