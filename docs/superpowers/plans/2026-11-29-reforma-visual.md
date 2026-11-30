# Reforma visual e de desempenho: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o visual e a navegação do simulador pela direção A (chave estilo Challonge, tema escuro e claro) e tirar a simulação e o save da thread da tela, sem mudar nenhum resultado.

**Architecture:** O site segue estático e sem build. O motor (`js/core/*`) recebe só otimizações que mantêm os resultados. A interface é reescrita em arquivos por tela sobre um roteador por hash e um kit de helpers HTML. Um Web Worker roda "Semana" e "Semestre". O save é compactado fora do clique.

**Tech Stack:** JavaScript puro (scripts clássicos, globais compartilhadas), CSS com custom properties, Web Worker, Archivo (Google Fonts), Node para testes de motor, Python + Playwright (`/usr/bin/google-chrome`) para testes de navegador.

**Spec:** `docs/superpowers/specs/2026-11-29-reforma-visual-design.md`

## Global constraints

- Sem build e sem dependência de runtime. O Netlify publica a raiz (`netlify.toml`).
- A ordem de carga dos scripts está em `SCRIPTS`, em `js/boot.js`. Todo arquivo novo de `js/` entra ali, e `tools/build-single.js` lê a mesma lista.
- Os módulos de `js/core/` continuam com `module.exports` e rodam no Node.
- Mesma semente, mesmo resultado: `tools/replay.js` e `tools/golden.js` passam em todo commit que toca `js/core/`. Se velocidade e resultado idêntico entrarem em conflito, vence o resultado idêntico.
- Chaves de localStorage e formatos que não mudam:
  - `cssim-season-v1`, com prefixo `Z1:`/`Z1P{cursor}:` e compressão LZ;
  - `cssim-db-v1`;
  - `cssim-logos-v1`;
  - arquivos `.cssim` (gzip) e `.json`, com `{app:"cssim", fmt:1, keys}`.
- Chave nova: `cssim-theme`, com valor `"dark"`, `"light"` ou ausente (segue o sistema).
- Cores do tema escuro:
  - `--bg #1b212a`, `--line #2c3542`, `--box #364151`, `--sep #2a3340`;
  - `--ink #e9edf2`, `--mute #98a3b3`, `--low #8692a3`;
  - `--accent #4d74e8`, `--link #465366`.
- Cores do tema claro:
  - `--bg #ffffff`, `--line #dfe3e8`, `--box #c4cbd4`, `--sep #e1e5ea`;
  - `--ink #121821`, `--mute #5b6573`, `--low #6b7583`;
  - `--accent #1f4fd1`, `--link #b8c0ca`.
- Cores de sinal: ao vivo e erro `#e0342b`, ganho `#1f9d55` (escuro `#3fbf7a`), perda `#d23c3c` (escuro `#ef6b6b`).
- Letra: Archivo. Títulos com `font-stretch` entre 80% e 85%, peso 700 a 800 e `letter-spacing:-.02em`. Corpo em 15 ou 16 px. Nada abaixo de 13 px. Números em `tabular-nums`.
- Proibido: rótulos em caixa alta, eyebrows, gradientes, sombras suaves em cards, emoji como ícone, texto que estoure a caixa. O que não couber recebe `text-overflow:ellipsis`.
- Posição e destino nunca vão dentro da caixa de um confronto. Ficam na linha "Classificados".
- Largura mínima de 400 px sem rolagem lateral da página. Chaves e tabelas largas rolam dentro de `.scroll`.
- Toda cópia em português, em sentence case, com verbo de ação nos botões ("Simular semana", "Baixar save").
- O artifact é backup: lá vale o caminho síncrono (sem worker) e a fonte do sistema como reserva.

## Review focus

- Save no meio de uma semana (cursor > 0) aberto na versão nova: precisa continuar do mesmo jogo. Teste na Task 3.
- Clicar em "Semestre" e logo depois numa ação da Gestão ou em "Próximo jogo": os controles ficam desabilitados até o worker devolver, e nada roda duas vezes. Teste na Task 4.
- Hash antigo (`#temporada`, `#equipes`, `#dados`) vindo de favoritos: precisa cair na tela nova certa. Teste na Task 6.
- Torneio do calendário antigo (`tier:"league"`, `gsl16`) num save velho: abre como tabela e lista, sem erro. Teste na Task 7.
- Nome de equipe longo (`Nouns Esports`, `Ninjas in Pyjamas`) em caixa de chave a 400 px: corta com reticências e não empurra o placar. Teste na Task 7.

---

### Task 1: Testes de referência do motor

**Files:**
- Create: `tools/world.js` (monta o `db` inicial a partir de `data/`; o mesmo código hoje repetido em `tools/smoke.js`)
- Create: `tools/replay.js` (o `treplay` atual, que está em `/home/claude/cssim/treplay.js`, usando `tools/world.js` e o primeiro evento de tier `t1`)
- Create: `tools/golden.js`
- Create: `tests/golden/seed-1.json`, `tests/golden/seed-7.json`, `tests/golden/seed-42.json`
- Modify: `tools/smoke.js` (passa a usar `tools/world.js`)
- Modify: `package.json` (scripts `test`, `replay`, `golden`, `golden:record`)

**Interfaces:**
- Produces: `buildWorld(): {players, teams}` em `tools/world.js`; `node tools/golden.js [--record]`; `node tools/replay.js`.

- [ ] **Step 1: Escrever `tools/golden.js`.** Para cada semente (1, 7, 42), cria `S.newSeason(buildWorld(), 2027, seed)`, joga 27 semanas, depois mais 27, e grava um resumo canônico:
  - para cada evento: `id`, `winner`, `series.map(c => [c.a, c.b, c.w])`;
  - `st.elo`;
  - `rankList` top 20;
  - `st.press.map(a => a.title)`;
  - `sha1(JSON.stringify(st))`.

  Com `--record`, grava em `tests/golden/seed-N.json`. Sem a flag, compara e imprime a primeira divergência (evento, série).
- [ ] **Step 2: Gravar as referências com o motor atual.** Rodar `node tools/golden.js --record` antes de qualquer otimização. Esperado: três arquivos em `tests/golden/`.
- [ ] **Step 3: Conferir.** `node tools/golden.js` deve imprimir `golden: 3/3 idênticos`. `node tools/replay.js` deve imprimir `replay identical: true` e `full week identical: true`.
- [ ] **Step 4: Commit** com a mensagem `test: referências do motor (golden e replay)`.

### Task 2: Motor mais rápido com resultado idêntico

**Files:**
- Modify: `js/core/engine.js` (`strength` ~223, `playRound` ~260, `kill` ~274, `duel` ~305, `simulateMap` ~417, `ovr` ~50, `blankStats` ~95)
- Create: `tools/bench.js`

**Interfaces:**
- Consumes: `tools/world.js`, `tools/golden.js`.
- Produces: `node tools/bench.js`, que imprime `semestre: X.XX s` (média de 3 semestres, semente 1).

- [ ] **Step 1: Escrever `tools/bench.js` e medir a linha de base.** Esperado hoje: cerca de 4 s.
- [ ] **Step 2: Otimizar sem mudar a ordem nem a quantidade de chamadas ao RNG, nem a ordem das operações de ponto flutuante.**
  - Cache por mapa de `strength(player, ctx)` e `ovr(p)` quando as entradas não mudam dentro do round (memo por `pid` + chave do contexto, limpo a cada round).
  - Objetos de stats reutilizados em vez de recriados por round.
  - Laços `for` no lugar de `map`/`filter` nos caminhos quentes.

  Rodar `node tools/golden.js` depois de cada mudança. Mudança que diverge é desfeita.
- [ ] **Step 3: Verificar.** `node tools/golden.js` deve dar 3/3. `node tools/replay.js` deve dar identical true. `node tools/bench.js` deve ficar abaixo de 2,5 s; se não chegar, registrar o número atingido no commit e seguir.
- [ ] **Step 4: Commit** com a mensagem `perf: motor de rounds sem alocações`.

### Task 3: Save fora do clique

**Files:**
- Create: `js/app/persist.js` (substitui `saveSeason`, `loadStored` e `packSnap` de `js/ui/temporada.js:14-29`)
- Create: `js/worker/lz-worker.js` (importa `js/core/lz.js` via `importScripts`)
- Modify: `js/ui/temporada.js` (passa a chamar `scheduleSave()`), `js/boot.js` (`SCRIPTS`)
- Test: `tools/e2e/save.py`

**Interfaces:**
- Produces:
  - `scheduleSave(): void` agrupa chamadas e grava o último estado no próximo `requestIdleCallback` (ou num `setTimeout(..., 150)`);
  - `flushSave(): Promise<void>` grava já e é usada antes de exportar ou sair (`pagehide`);
  - `loadSeason(): object|null` mantém o comportamento atual de `loadStored`;
  - compressão via `lzPack(str): Promise<string>` (worker quando disponível; senão `CSLZ.pack` síncrono).

- [ ] **Step 1: Escrever o teste `tools/e2e/save.py`.**
  - Começa uma temporada e joga 5 jogos com "Próximo jogo".
  - Mede com `performance.now()` em volta do clique: nenhum clique pode passar de 100 ms.
  - Chama `flushSave()`, recarrega e confere o mesmo título e o mesmo cursor (`Z1P5`).
  - Repete a carga com um `cssim-season-v1` gravado pela versão anterior (fixture `tests/fixtures/season-z1p5.txt`, gerada agora com o código atual).
- [ ] **Step 2: Rodar e ver falhar** no limite de 100 ms (hoje o save leva cerca de 1,1 s).
- [ ] **Step 3: Implementar `js/app/persist.js` e `js/worker/lz-worker.js`.** O texto salvo é byte a byte igual ao de hoje para o mesmo estado.
- [ ] **Step 4: Rodar `tools/e2e/save.py`.** Esperado: PASS. Rodar também `tools/golden.js`.
- [ ] **Step 5: Commit** com a mensagem `perf: save agrupado e compactado fora do clique`.

### Task 4: Simulação num Web Worker

**Files:**
- Create: `js/worker/sim-worker.js` (carrega `js/core/lz.js`, `engine.js`, `youth.js`, `chem.js`, `market.js`, `awards.js`, `press.js` e `season.js` via `importScripts`; recebe `CS_DATA` na mensagem `init`)
- Create: `js/app/sim.js`
- Modify: `js/ui/temporada.js` (`runWeeks` ~225 passa a chamar `simulate`)
- Test: `tools/e2e/worker.py`

**Interfaces:**
- Consumes: `flushSave`, `scheduleSave` (Task 3).
- Produces:
  - `simulate(mode: "week"|"semester", onProgress?: (week:number) => void): Promise<void>`. Ao terminar, `SS.st` passa a ser o estado devolvido, `LIVE` é zerado como em `finishWeek` e `scheduleSave()` é chamado.
  - `isSimBusy(): boolean`.
  - Mensagens:
    - página → worker: `{type:"run", mode, snap: string, cursor: number, data: CS_DATA}`, onde `snap` é `LIVE.snap` se `LIVE.gen` existir, senão `JSON.stringify(SS.st)`;
    - worker → página: `{type:"progress", week}` e `{type:"done", st: string}`.
  - O worker reproduz `cursor` jogos de `snap` antes de seguir, com a mesma lógica de `stepGame`/`finishWeek`. Sem `Worker` (ou falha ao criar), cai no `runWeeks` síncrono atual.

- [ ] **Step 1: Escrever `tools/e2e/worker.py`.**
  - Partindo de uma temporada nova com semente fixa, simula o semestre pelo worker e grava `JSON.stringify(SS.st)`.
  - Recarrega, refaz pelo caminho síncrono (forçando `window.__noWorker = true`) e compara as duas strings: devem ser iguais.
  - Durante o worker, `performance.now()` entre dois `requestAnimationFrame` nunca passa de 100 ms.
  - Clicar em "Próximo jogo" e numa ação da Gestão enquanto `isSimBusy()` não muda nada (os botões ficam `disabled`).
  - Repete a partir de cursor 3.
- [ ] **Step 2: Rodar e ver falhar** (o worker ainda não existe).
- [ ] **Step 3: Implementar** `js/worker/sim-worker.js` e `js/app/sim.js`.
- [ ] **Step 4: Rodar `tools/e2e/worker.py`.** Esperado: PASS.
- [ ] **Step 5: Commit** com a mensagem `perf: semana e semestre no worker`.

### Task 5: Tokens, tema e componentes base

**Files:**
- Create: `css/tokens.css` (cores dos dois temas, de Global constraints; `:root[data-theme=dark]`, `:root[data-theme=light]` e `@media (prefers-color-scheme)` quando sem atributo)
- Create: `css/base.css` (reset, tipografia, `.scroll`, foco visível, `prefers-reduced-motion`)
- Create: `css/components.css`:
  - `.btn`, `.btn.primary`, `.tabs`, `.seg`;
  - `.table` (cabeçalho fixo, linhas de 40 px, colunas numéricas à direita);
  - `.team` (sigla ou escudo mais nome com ellipsis);
  - `.chip-tier`, `.drawer` (painel lateral);
  - `.pager`, `.empty`, `.toast`.
- Create: `js/app/theme.js`
- Create: `js/ui/kit.js` (helpers HTML que substituem os de `js/ui/base.js:181-191` e `js/ui/temporada.js:78-95`)
- Delete: `css/style.css` (só ao fim da Task 13)
- Modify: `index.html` (links de CSS e Archivo com `wdth`), `js/boot.js`
- Create: `tools/e2e/kit.py` + `tools/e2e/kit.html` (página que renderiza cada helper do kit nos dois temas, para captura)

**Interfaces:**
- Produces, em `js/app/theme.js`:
  - `getTheme(): "dark"|"light"`;
  - `setTheme(t: "dark"|"light"|null): void`, que grava `cssim-theme` e aplica `data-theme`.
- Produces, em `js/ui/kit.js` (todas devolvem string HTML já escapada):
  - `teamCell(id: string, opts?: {link?: boolean, short?: boolean}): string`;
  - `playerLink(pid: string): string`;
  - `tierChip(tier: string): string`;
  - `eloDelta(n: number): string`;
  - `tabs(items: [key,label][], active: string, attr: string): string`;
  - `pager(page: number, pages: number, attr: string): string`;
  - `drawer(title: string, bodyHtml: string): string`;
  - `empty(text: string, actionHtml?: string): string`.

- [ ] **Step 1: Escrever `tools/e2e/kit.py`.** Abre `kit.html` nos dois temas a 1360 px e a 400 px e captura. Assertivas:
  - nenhum elemento com `scrollWidth > clientWidth` fora de `.scroll`;
  - `getComputedStyle(body).backgroundColor` é `rgb(27, 33, 42)` no escuro e `rgb(255, 255, 255)` no claro;
  - nenhum texto com `font-size` abaixo de 13 px.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar os CSS, `theme.js` e `kit.js`.**
- [ ] **Step 4: Rodar `tools/e2e/kit.py` e olhar as capturas.**
- [ ] **Step 5: Commit** com a mensagem `feat: tokens, tema escuro/claro e kit de componentes`.

### Task 6: Casca, roteador e controles de simulação na barra

**Files:**
- Create: `js/app/router.js`
- Create: `js/ui/shell.js` (barra superior, menus Mundo e Ferramentas, botão de tema, controles de simulação, menu e barra fixa de simular abaixo de 720 px)
- Modify: `index.html` (troca `<header>`/`<main>` por `#app-bar` + `#view`), `js/ui/main.js` (inicia pelo roteador), `js/boot.js`
- Test: `tools/e2e/nav.py`

**Interfaces:**
- Consumes: `simulate`, `isSimBusy` (Task 4); `stepGame` (atual, `js/ui/temporada.js:40`); `kit.js`.
- Produces, em `js/app/router.js`:
  - `defineView(path: string, render: (el: HTMLElement, params: object) => void, opts?: {title: string, section: string}): void`. `path` aceita `:param`, por exemplo `/torneios/:id`.
  - `navigate(path: string): void`.
  - `rerender(): void`.
  - `currentRoute(): {path, params, section}`.
- Rotas:
  - `/inicio`, `/torneios`, `/torneios/:id`, `/calendario`;
  - `/gestao`, `/gestao/:id`, `/mercado`;
  - `/equipes`, `/equipe/:id`, `/jogadores`, `/jogador/:id`;
  - `/ranking`, `/estatisticas`, `/premios`, `/historico`;
  - `/partida`, `/previsao`, `/criar`, `/dados`.
- Hashes antigos são redirecionados:
  - `#temporada` → `/inicio`; `#partida` → `/partida`;
  - `#equipes` → `/equipes`; `#jogadores` → `/jogadores`;
  - `#criar` → `/criar`; `#historico` → `/historico`;
  - `#previsao` → `/previsao`; `#dados` → `/dados`.
- Os `data-team`/`data-player` atuais passam a chamar `navigate("/equipe/"+id)` e `navigate("/jogador/"+id)`.
- Cada tela mantém a posição de rolagem ao voltar (`history.scrollRestoration = "manual"`, com a posição salva por path).

- [ ] **Step 1: Escrever `tools/e2e/nav.py`.**
  - Cada rota abre sem erro no console, em menos de 100 ms.
  - Cada hash antigo cai na rota nova.
  - Voltar do navegador refaz a tela anterior.
  - "Gestão (n)" mostra o total de propostas pendentes de `st.gm.inbox`.
  - Os três botões de simular aparecem em `/equipes` quando há temporada.
  - A 400 px a barra vira menu, e os botões ficam numa barra fixa no rodapé.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** Telas ainda não refeitas usam um adaptador que chama a função de render atual (`renderEquipes` etc.) dentro de `#view`, para o site seguir inteiro entre as tasks.
- [ ] **Step 4: Rodar `tools/e2e/nav.py`.** Esperado: PASS.
- [ ] **Step 5: Commit** com a mensagem `feat: barra nova, roteador e simulação acessível de qualquer tela`.

### Task 7: Formato dos torneios (modelo + desenho)

**Files:**
- Create: `js/ui/formats.js` (puro, com `module.exports` para o Node)
- Create: `js/ui/bracket.js` (HTML + conectores SVG; mesmo desenho do mockup `/home/claude/mockups/a-temas.html`)
- Create: `css/bracket.css`
- Test: `tools/formats.test.js` (Node), `tools/e2e/bracket.py`

**Interfaces:**
- Consumes: os eventos de `st.events`: `e.series[i]` com `{a, b, w:[x,y], stage, bo}`, `e.groups`, `e.swiss`, `e.stages`, os slots de rodada com `idx`, e os rótulos de `stage` emitidos em `js/core/season.js:388-661`. Exemplos:
  - `"Grupo A · superior, rodada 1"`, `"Grupo A · abertura"`, `"Grupo A · vencedores"`, `"Grupo A · eliminação"`, `"Grupo A · decisiva"`;
  - `"Playoffs · Final"`, `"Desempate · ..."`, `"Rodada N"`, `"<label> · rodada N"`.
- Produces: `layoutEvent(e: Event, st: Season): EventLayout`. Tipos:
  - `EventLayout = {sections: Section[]}`.
  - `Section = {title, kind: "bracket"|"swiss"|"table"|"list", lanes?, swiss?, table?, list?, standing?: Standing[]}`.
  - `Lane = {title, cols: Col[]}`.
  - `Col = {title, matches: Match[]}`.
  - `Match = {id, a, b, wa, wb, played: boolean, series: number|null, next: string|null}`.
  - `swiss = {rounds: {title, pools: {record: "2–0", matches: Match[]}[]}[], advanced: string[], eliminated: string[]}`.
  - `Standing = {pos, team, dest}`.
- Formatos: dupla eliminação de 8 por grupo (de16 e GSL16 novo), GSL de 4 (gsl8), suíço (swiss16, RMR e cada Stage do Major), playoffs de 6, 8 e 4, e o Desempate do RMR.
- `kind:"table"` para `tier:"league"`. `kind:"list"` para qualquer formato que não for reconhecido.
- `renderLayout(layout: EventLayout): string` e `wireBracket(root: HTMLElement): void` (desenha os conectores e redesenha com `ResizeObserver`).

- [ ] **Step 1: Escrever `tools/formats.test.js`.** Simula um semestre (semente 1) e, para cada evento encerrado:
  - toda série de `e.series` aparece em exatamente um `Match`;
  - todo `Col.title` é não vazio;
  - nenhum `Match` de chave tem `next` apontando para um id que não existe;
  - nos grupos de dupla eliminação, `standing` tem 3 linhas, com destinos `"semifinal"`, `"quartas"`, `"quartas"`;
  - nos suíços, a soma dos jogos nos `pools` é igual ao total de séries.

  Inclui um evento falso com `tier:"league"` e `e.table`, que deve dar `kind:"table"`, e um formato desconhecido, que deve dar `kind:"list"`.
- [ ] **Step 2: Rodar `node tools/formats.test.js` e ver falhar.**
- [ ] **Step 3: Implementar `formats.js`, `bracket.js` e `bracket.css`.**
- [ ] **Step 4: Escrever e rodar `tools/e2e/bracket.py`.** Abre um grupo de dupla eliminação, um suíço e playoffs a 1360 px e a 400 px, nos dois temas. Assertivas:
  - nenhum `.m .nm` com `scrollWidth > clientWidth` sem `text-overflow: ellipsis`;
  - o placar fica dentro da caixa, com a equipe "Ninjas in Pyjamas" incluída à força num confronto;
  - os conectores existem (um `path` por `next`).
- [ ] **Step 5: Commit** com a mensagem `feat: chave, suíço e tabelas no formato do torneio`.

### Task 8: Início

**Files:**
- Create: `js/ui/screens/inicio.js`
- Modify: `js/ui/temporada.js` (tira `seasonRound`, `matchRow` e `pressFeed` de lá ou os reaproveita)
- Test: `tools/e2e/inicio.py`

**Interfaces:**
- Consumes: `kit.js`, `layoutEvent` (para nomear a fase), `stakes` de `CSSeason` (ELO em jogo), `pressCard`.
- Produces: `defineView("/inicio", renderInicio)`.

O conteúdo segue a spec (Telas > Início). Detalhes:
- Cabeçalho do grupo: `<torneio> · <fase>`, com a fase vinda de `series.stage` ou do slot pendente.
- Linha de jogo: as duas equipes, o placar ou "a jogar", e o ELO de cada lado com `+x/−y` (como `matchRow` hoje).
- Na coluna lateral, o ranking mostra a variação contra o início da semana (`st.eloHist[id]` penúltimo valor).
- Sem temporada, aparece a tela de boas-vindas, com `Começar temporada` e `Carregar save`.

- [ ] **Step 1: Escrever `tools/e2e/inicio.py`.**
  - Sem temporada aparece o texto "Começar temporada".
  - Na semana 5 de uma temporada nova, cada grupo de jogos tem um cabeçalho com nome de torneio e fase.
  - Cada jogo a jogar mostra `+`/`−`.
  - A coluna lateral tem 20 linhas de ranking e no máximo 3 matérias.
  - A 400 px a coluna lateral vai para baixo.
- [ ] **Step 2: Rodar e ver falhar. Implementar. Rodar e ver passar.**
- [ ] **Step 3: Commit** com a mensagem `feat: tela inicial com jogos da semana e ranking`.

### Task 9: Torneios e página do torneio

**Files:**
- Create: `js/ui/screens/torneios.js` (lista)
- Create: `js/ui/screens/torneio.js` (página, que substitui `renderEvento` de `js/ui/temporada.js:606`)
- Test: `tools/e2e/torneios.py`

**Interfaces:**
- Consumes: `layoutEvent`, `renderLayout`, `wireBracket` (Task 7); `openSeries` (atual, `js/ui/temporada.js:68`) para abrir o detalhe de uma série.
- Produces: `defineView("/torneios", ...)` e `defineView("/torneios/:id", ...)`. A aba da página fica em `?aba=` no hash: `visao`, `grupos`, `playoffs`, `jogos`, `stats`.

O conteúdo segue a spec. Os classificatórios (`tier:"qual"`, ligados por `e.parent`) aparecem dentro da Visão geral do torneio-pai, numa seção "Classificatórios", e não na lista.

- [ ] **Step 1: Escrever `tools/e2e/torneios.py`.**
  - A lista agrupa por bloco e não contém eventos `tier:"qual"`.
  - O filtro por tier reduz a lista.
  - A página de um T1 encerrado tem campeão, MVP e as abas.
  - Em "Jogos", cada série abre o detalhe com placar mapa a mapa.
  - Num save com `tier:"league"`, a página mostra a tabela. A fixture `tests/fixtures/season-league.txt` é uma temporada nova com o evento falso de liga de `tools/formats.test.js` injetado em `st.events`, já que o código do calendário antigo não existe mais.
- [ ] **Step 2: Rodar e ver falhar. Implementar. Rodar e ver passar.**
- [ ] **Step 3: Commit** com a mensagem `feat: lista de torneios e página do torneio`.

### Task 10: Calendário

**Files:**
- Create: `js/ui/screens/calendario.js` (substitui `seasonCalendar`, `js/ui/temporada.js:372`)
- Test: `tools/e2e/calendario.py`

**Interfaces:**
- Consumes: `eventWeeks` (atual, `js/ui/temporada.js:152`), `S.weekDates`.
- Produces: `defineView("/calendario", ...)`.

O layout é uma grade CSS de `26` colunas (largura mínima de 28 px cada, dentro de `.scroll`), com uma linha por tipo: `T1`, `T2`, `T3`, `RMR`, `Major`. Um evento de tier `league` ganha linha própria, "Ligas", só quando existir. A barra de cada evento ocupa `grid-column: <primeira semana> / <última semana + 1>`. Eventos que se sobrepõem na mesma linha vão para uma sublinha. A semana atual tem uma marca vertical.

- [ ] **Step 1: Escrever `tools/e2e/calendario.py`.**
  - Existem 5 linhas.
  - Cada evento não-`qual` aparece uma vez.
  - Clicar numa barra leva a `/torneios/<id>`.
  - A semana atual está marcada.
  - A 400 px a grade rola dentro de `.scroll` e a página não rola de lado.
- [ ] **Step 2: Rodar e ver falhar. Implementar. Rodar e ver passar.**
- [ ] **Step 3: Commit** com a mensagem `feat: calendário em grade de 26 semanas`.

### Task 11: Gestão

**Files:**
- Create: `js/ui/screens/gestao.js` (substitui `seasonManager` e `bindManager`, de `js/ui/temporada.js:433-523`)
- Test: `tools/e2e/gestao.py`

**Interfaces:**
- Consumes: `MK.GM.*` (ensure, offer, renew, release, swap, transfer, respond, filter, setTeam, chanceLabel, inWindow), `gmIdle`, `gmPrep` (atuais), `drawer`, `pager`, `tabs` (Task 5).
- Produces:
  - `defineView("/gestao", ...)` e `defineView("/gestao/:id", ...)`;
  - aba em `?aba=`: `elenco`, `propostas`, `contratar`, `historico`;
  - a aba se mantém ao trocar de equipe.

O conteúdo segue a spec (Telas > Gestão). Os textos de regra que hoje são notas (renovação, multa de dispensa, como chegam as propostas) passam para um `<details>` "Como funciona" em cada aba. A transferência entre geridas vira uma ação no painel do jogador ("Transferir para...").

- [ ] **Step 1: Escrever `tools/e2e/gestao.py`.**
  - Adiciona 6 equipes geridas.
  - A fileira mostra 6 equipes, e a contagem de propostas confere com `st.gm.inbox`.
  - Trocar de equipe na aba Contratar continua em Contratar.
  - Propor a um agente livre abre o painel e, ao confirmar, aparece no Histórico.
  - Renovar abre o painel com salário e semestres.
  - Com semana em andamento (cursor > 0), as ações ficam desabilitadas e aparece "Terminar a semana".
  - Contratar pagina de 25 em 25.
- [ ] **Step 2: Rodar e ver falhar. Implementar. Rodar e ver passar.**
- [ ] **Step 3: Commit** com a mensagem `feat: gestão por equipe com abas e painel lateral`.

### Task 12: Mercado e Mundo

**Files:**
- Create: `js/ui/screens/mercado.js` (substitui `seasonMarket` e `feedRows`)
- Create:
  - `js/ui/screens/equipes.js`, `js/ui/screens/equipe.js` (página; substitui `renderEquipeTemp` e reaproveita `chemPanel`, `teamMoney`, `searchPanel`, `crestPanel`);
  - `js/ui/screens/jogadores.js`, `js/ui/screens/jogador.js` (substitui `renderJogadorTemp`; mantém `langPanel`, `honorsPanel`, `devPanel`);
  - `js/ui/screens/ranking.js`, `js/ui/screens/estatisticas.js`, `js/ui/screens/premios.js`, `js/ui/screens/historico.js`.
- Test: `tools/e2e/mundo.py`

**Interfaces:**
- Consumes: `kit.js`, `pager`.
- Produces: as rotas de Mercado e Mundo listadas na Task 6.

Detalhes:
- Mercado:
  - o feed fica em 15 px, com `teamCell` de origem, uma seta, `teamCell` de destino, o jogador e o valor;
  - filtros por tipo, usando os `MGROUP` atuais, mais região e equipe;
  - no topo, o resumo da janela, que reaproveita `CSPress.windowArticle` só para os números.
- Jogadores: tabela de 50 por página, com busca por nick e filtros de região, função e equipe.
- Equipes: grade de escudos por região.
- Fora de temporada, Equipe e Jogador mostram os dados do banco (`db`), como as telas atuais `renderEquipes` e `renderJogadores`.

- [ ] **Step 1: Escrever `tools/e2e/mundo.py`.**
  - Cada rota abre em menos de 100 ms. Hoje Jogadores leva 260 ms.
  - `/jogadores` tem no máximo 50 linhas, e a busca "nilo" acha o jogador.
  - O feed do Mercado tem fonte de pelo menos 15 px.
  - A página da equipe mostra o escudo e permite enviar um escudo (`#tm-crest`).
  - As páginas de equipe e jogador funcionam com e sem temporada.
- [ ] **Step 2: Rodar e ver falhar. Implementar. Rodar e ver passar.**
- [ ] **Step 3: Commit** com a mensagem `feat: mercado legível e telas de mundo paginadas`.

### Task 13: Ferramentas, limpeza e entrega

**Files:**
- Create:
  - `js/ui/screens/partida.js` (setup, veto, ao vivo e resultado, a partir de `js/ui/base.js:219-560`);
  - `js/ui/screens/previsao.js`;
  - `js/ui/screens/criar.js` (monta só o jogador ou a equipe aberta, com lista paginada de 50);
  - `js/ui/screens/dados.js` (painel de save atual mais exportar e importar JSON).
- Delete: o que restar sem uso em `js/ui/base.js`, `js/ui/temporada.js` e `css/style.css`. Funções ainda usadas vão para `js/ui/kit.js` ou para a tela dona.
- Modify: `js/boot.js` (`SCRIPTS` final), `tools/build-single.js` (inclui os CSS novos e o worker como fallback síncrono), `README.md` (estrutura nova e comandos de teste)
- Test: `tools/e2e/all.py` (roda todos os e2e), `tools/e2e/shots.py`

**Interfaces:**
- Consumes: tudo o que foi produzido antes.
- Produces: `dist/simulador.html`, gerado por `node tools/build-single.js`.

- [ ] **Step 1: Escrever `tools/e2e/ferramentas.py`.**
  - Uma partida avulsa Bo3 vai do veto ao resultado, ao vivo, sem erro.
  - A previsão roda com 300 simulações.
  - `/criar` abre em menos de 100 ms (hoje leva 390 ms), e editar um jogador salva.
  - `/dados` baixa e carrega um save (o mesmo fluxo de `/tmp/fexp2.py`).
- [ ] **Step 2: Rodar e ver falhar. Implementar. Rodar e ver passar.**
- [ ] **Step 3: Limpeza.** Remover código morto. `grep` por cada função removida não pode achar uso.
- [ ] **Step 4: Escrever `tools/e2e/shots.py`.** Captura Início, Torneio (grupo, suíço, playoffs), Calendário, Gestão, Mercado e Jogadores a 1360 px e a 400 px, nos dois temas, em `docs/shots/`.
- [ ] **Step 5: Verificação final.**
  - `node tools/golden.js`, `node tools/replay.js`, `node tools/formats.test.js` e `node tools/smoke.js` passam.
  - `python3 tools/e2e/all.py` passa.
  - `node tools/build-single.js` gera o HTML único. Ele é aberto via `file://` com `tools/e2e/nav.py --single`.
  - As capturas são revisadas uma a uma contra a seção Global constraints: nada estourando, nada em caixa alta, nenhum texto abaixo de 13 px.
- [ ] **Step 6: Commit** com a mensagem `feat: ferramentas no visual novo, limpeza e build único`.
