# Reforma visual e de desempenho do Simulador CS2

Data: 29/11/2026. Projeto: `cs2-simulador` (site estático no Netlify, repositório no GitHub).

## Por que

O simulador já funciona: partidas, temporada com calendário de três tiers, RMR e Major, mercado com regras de região e permanência, entrosamento, prêmios, modo gestor, imprensa, escudos e saves em arquivo. O que incomoda o Gustavo é a aparência e a organização:

- o visual "tem cara de IA": fundo quase preto, acento amarelo, letra condensada, tudo em cards iguais;
- a navegação é confusa: torneios misturados com o calendário, gestão numa página comprida, mercado com letra pequena;
- campeonatos aparecem como tabelas, quando deveriam aparecer no formato do torneio (chave, suíço).

Além disso, simular e salvar são lentos: um semestre leva cerca de 4,7 s, e salvar trava a tela por cerca de 1,1 s.

Quem usa: o Gustavo, que simula temporadas e conduz um RP pelo Discord com 6 ou 7 equipes geridas. Ele recebe as decisões dos jogadores uma equipe por vez e as aplica no site. Também usam outras pessoas que queiram simular as próprias temporadas. Cada pessoa joga no próprio navegador, e o save em arquivo é o que circula. Ninguém vê a temporada de outra pessoa (fica para depois, com algo como Supabase).

## Metas

1. Visual novo, na direção A aprovada: desenho de chave no estilo Challonge, com tema escuro e tema claro.
2. Navegação reorganizada (seção "Navegação"), com os controles de simulação acessíveis de qualquer tela.
3. Torneios exibidos no formato real: chave para a dupla eliminação e os playoffs, colunas por campanha para o suíço.
4. Gestão rápida para trocar entre 6 ou 7 equipes e agir numa delas.
5. Simulação e save sem travar a tela, e o semestre simulado mais rápido.
6. Telas pesadas (Jogadores, Equipes, Criar) abrindo em menos de 100 ms.

## Fora do escopo

- Ver temporadas de outras pessoas, contas, qualquer servidor ou banco remoto.
- Mudanças nas regras da simulação (mercado, calendário, ELO, prêmios). A reforma não altera nenhum resultado.
- Trocar a tecnologia (React, Preact, Vite, TypeScript). Decidido: JavaScript puro, sem build.

## O que tornaria isto um fracasso, mesmo funcionando

- Continuar com cara de template de IA: cards iguais com sombra suave, rótulos em caixa alta, tracinho acima de títulos, gradientes, preto com uma cor neon.
- Texto que passa do limite das caixas. Na chave, a posição e o destino ("1º · semifinal") estouravam o box e foram tirados dela. Regra geral: o que não cabe é cortado com reticências ou vai para outro lugar, nunca quebra o layout.
- Resultados de simulação diferentes dos atuais para a mesma semente. Além do replay, um teste novo grava os resultados do motor atual em algumas sementes e compara com o motor otimizado. Se a meta de velocidade e o resultado idêntico entrarem em conflito, vence o resultado idêntico e a meta de tempo cede (decisão minha: um save no meio da semana precisa continuar igual depois da atualização).
- Saves existentes deixando de abrir (localStorage `cssim-season-v1`, `cssim-db-v1`, `cssim-logos-v1` e os arquivos `.cssim`/`.json`).
- Funcionalidades sumindo na reorganização, como a partida ao vivo, o editor, a previsão, o histórico ou a transferência entre equipes geridas.

## Restrições

- O site no Netlify é o produto. O artifact do Claude é só backup: lá o caminho atual de simulação, que trava a tela, e a fonte do sistema como reserva são aceitáveis. As metas de desempenho valem para o Netlify (decisão do Gustavo).

- Site estático: `index.html`, `css/`, `js/`, `data/*.json`, sem passo de build no Netlify. `tools/build-single.js` gera um HTML único que abre sem servidor; é ele que vai para o artifact do Claude.
- No artifact do Claude, downloads só passam por `claude.use("downloads")`, com extensão `.json`. Isso já está implementado e precisa continuar.
- Determinismo: a semana é gerada por `weekGen` a partir de um snapshot JSON, e um "cursor" conta os jogos já jogados. Ações do gestor só valem com a semana parada no cursor 0 (`gmPrep` restaura o snapshot). Qualquer otimização do motor precisa passar em `treplay`, que hoje vive em `/home/claude/cssim/treplay.js` e deve ser trazido para `tools/`.
- O motor (`js/core/*`) roda no navegador e no Node (`module.exports` + `js/data-node.js`). Isso precisa continuar, porque os testes dependem disso.
- Telas a partir de 400 px de largura, sem rolagem lateral da página. Tabelas e chaves largas rolam dentro do próprio contêiner.

## Caminhos considerados

1. Reformar no lugar (escolhido). Interface em JavaScript puro gerando HTML por funções. CSS reescrito do zero, telas reorganizadas, código da interface quebrado em um arquivo por tela, simulação num Web Worker, save compactado em segundo plano, listas grandes paginadas. Aproveita tudo o que já funciona e mantém o site sem build.
2. Preact com htm, sem build. Dá componentes com re-render parcial, mas exige reescrever cerca de 200 KB de interface, com risco de quebrar o que funciona.
3. Vite com TypeScript. É a estrutura mais organizada, mas tem a mesma reescrita do 2, mais build no Netlify e Node para desenvolver.

O Gustavo escolheu o 1. O problema dele é visual e de organização, não de tecnologia, e a lentidão está no motor, no save e em telas que desenham milhares de elementos.

## Decisões de visual (aprovadas no mockup)

Referência: página "Direções visuais do simulador", versão "A clara e escura".

- Tema escuro e tema claro, com botão na barra superior. Abre no tema do sistema e lembra a escolha em `localStorage` (`cssim-theme`).
  - Escuro: fundo grafite azulado `#1b212a` (não preto), linhas `#2c3542`, caixas com borda `#364151`, texto `#e9edf2`, texto secundário `#98a3b3`, destaque `#4d74e8`.
  - Claro: fundo `#ffffff`, texto `#121821`, linhas `#dfe3e8`, bordas `#c4cbd4`, texto secundário `#5b6573`, destaque `#1f4fd1`.
- A interface usa uma cor só: o azul marca vencedor, aba ativa e posição. As cores das equipes aparecem apenas na sigla ou no escudo. Vermelho fica reservado para "ao vivo" e erro, verde e vermelho para ganho e perda de ELO.
- A letra é Archivo, com eixo de largura. Títulos em largura 80 a 85%, peso 700 a 800 e tracking levemente negativo. Texto corrido em 100%. Números em `tabular-nums`. Letra mínima de 13 px. O mercado e as listas usam 15 a 16 px, porque hoje estão pequenas demais.
- A chave usa caixas com duas linhas (sigla ou escudo, nome, placar), placar do vencedor com fundo azul, conectores em linha fina, cabeçalho com a fase acima de cada coluna ("Superior · rodada 1", "Semifinal superior", "Final superior"; "Inferior · rodada 1/2", "Final inferior"). Chave superior e chave inferior em faixas separadas. Abaixo, a linha "Classificados" com posição em círculo azul, nome e destino. Nada de posição ou destino dentro das caixas. Nome longo é cortado com reticências.
- O suíço vira colunas por rodada; dentro de cada coluna, blocos por campanha ("1–0", "0–1", e depois "2–0", "1–1"...) com os confrontos. Fechando a tela, as listas de classificados e eliminados.
- Os playoffs são uma chave simples com conectores. Na dupla eliminação de grupos GSL16 e GSL8, mesma chave do mockup.
- Ficam de fora: cards com sombra suave, caixa alta em rótulos, eyebrows, gradientes, emojis, numeração decorativa.

## Navegação

Barra superior fixa:

```
[CS2 Sim]  Início  Torneios  Calendário  Gestão (n)  Mercado  Mundo ▾  Ferramentas ▾     [tema]  [Próximo jogo] [Semana ▸] [Semestre ▸▸]
```

- Os três botões de simular aparecem em todas as telas quando existe uma temporada. Durante a simulação, viram uma barra de progresso com "Parar".
- O número em Gestão é o total de propostas em aberto das equipes geridas.
- Mundo: Equipes, Jogadores, Ranking, Estatísticas, Prêmios, Histórico.
- Ferramentas: Partida avulsa (a tela "Partida" atual), Previsão, Criar e editar, Dados e save.
- Em telas estreitas, a barra vira um menu, e os botões de simular viram uma barra fixa no rodapé.
- A URL usa hash com caminho (`#/torneios/<id>`, `#/equipe/<id>`, `#/jogador/<id>`, `#/gestao/<id>`), para o botão Voltar do navegador funcionar e links poderem ser copiados.

## Telas

### Início
- Cabeçalho com temporada, semestre, semana e datas. No fim do semestre, aparece "Encerrar semestre".
- Coluna principal: os jogos da semana agrupados por torneio. Cada grupo tem um cabeçalho com nome do torneio, tier e fase ou rodada (ex.: "Nexus Kickoff Colônia · Grupo A · Semifinal superior"; "RMR Europa · Suíço · 2–0").
  - Cada jogo mostra as duas equipes, o placar (ou "a jogar"), o ELO de cada lado e o ganho/perda em jogo (o que hoje aparece na Rodada).
  - Os jogos ao vivo levam a "Assistir ao vivo".
- Coluna lateral: ranking ELO (top 20 com a variação da semana, e um link para o completo) e as três últimas matérias da imprensa.
- Sem temporada: uma tela de boas-vindas que explica em três frases o que é, com "Começar temporada" e "Carregar save".

### Torneios
- Lista do semestre agrupada por bloco: nome, tier, semanas, status (a jogar, em andamento, encerrado) e campeão com escudo. Filtro por tier.
- Página do torneio com as abas:
  - Visão geral: campeão, prêmio, MVP e EVPs, participantes e convites;
  - Grupos ou Suíço, desenhado;
  - Playoffs, desenhado;
  - Jogos: lista por fase, com placar mapa a mapa, e cada série abrindo o detalhe;
  - Estatísticas.
- Os classificatórios aparecem dentro do torneio a que dão vaga, não soltos na lista.

### Calendário
- Grade de 26 semanas (colunas), com uma linha por tipo: T1, T2, T3, RMR e Major.
- Cada torneio é uma barra nas semanas que ocupa, com o campeão quando termina. A semana atual fica marcada.
- Clicar na barra abre o torneio.
- Semestres anteriores ficam na tela Histórico, que já existe. O save não passa a guardar o calendário antigo.

### Gestão
- Topo: uma fileira com as equipes geridas (escudo, nome, número de propostas em aberto) e "Adicionar equipe". Clicar troca de equipe e mantém a aba atual.
- Abas:
  - Elenco: titulares e banco com OVR, idade, função, salário e contrato. A ação fica num painel lateral ao clicar no jogador: renovar, dispensar, mandar para o banco, subir, transferir para outra gerida.
  - Propostas: as recebidas, com aceitar e recusar, e o histórico.
  - Contratar: filtros numa coluna à esquerda e resultados com paginação. "Propor" abre o painel lateral com salário, semestres e a chance.
  - Histórico: as ações da gestão.
- Indicadores no topo da equipe: caixa, folha, ranking, entrosamento, titulares + banco, e se a janela está aberta.
- Quando a semana está em andamento, os botões de ação ficam desabilitados, com uma frase dizendo por quê e um botão "Terminar a semana".

### Mercado (movimentações da liga)
- Feed em letra normal: escudo de origem, seta, escudo de destino, jogador, valor, data.
- Filtros por tipo (compras, livres, dispensas, aposentadorias, disbands), por região e por equipe.
- Resumo da janela no topo, com números e as maiores compras.

### Mundo
- Equipes: grade de escudos por região, que leva à página da equipe.
- Jogadores: tabela paginada (50 por página) com busca e filtros.
- Ranking, Estatísticas, Prêmios e Histórico mantêm o conteúdo atual com o visual novo.
- Página da equipe e do jogador: conteúdo atual, reorganizado em cabeçalho e seções.

### Ferramentas

As telas atuais (Partida avulsa, Previsão, Criar e editar, Dados e save) com o visual novo. O editor de jogadores deixa de renderizar todos de uma vez.

## Desempenho

- A simulação roda num Web Worker.
  - "Semana" e "Semestre" rodam num worker que recebe o snapshot da temporada e o banco, joga e devolve o estado final. A tela mostra o progresso (semana N de 26) e continua respondendo.
  - "Próximo jogo" e a partida ao vivo continuam na thread principal, como hoje.
  - Se a semana está pela metade (cursor > 0), o worker recebe o snapshot do começo da semana e o cursor, reproduz e continua, para o resultado ser idêntico.
  - Sem suporte a worker (ou em `file://` no HTML único), cai no caminho atual.
- O save sai da thread da tela.
  - A compressão LZ roda no worker, ou em pedaços ociosos, nunca bloqueando o clique.
  - Saves seguidos são agrupados: só o último vale.
  - O formato salvo não muda.
- O motor fica mais rápido. Os pontos quentes medidos são `playRound`, `kill`, `duel`, `strength` e `simulateMap` (cerca de 2,5 s de 4,1 s), mais coleta de lixo. Cache de `strength`/`ovr` por jogador durante a série, menos objetos temporários por round e laços sem alocação. Critério: `treplay` idêntico e semestre no Node abaixo de 2,5 s.
- As telas ficam leves. Listas com mais de 100 linhas são paginadas. O editor monta só o jogador ou a equipe aberta. Re-render de uma tela só, sem redesenhar a temporada inteira a cada clique.

## Testes de aceitação

- `node tools/smoke.js` e `node tools/replay.js` (o `treplay` trazido para o repositório) passam, e o replay continua idêntico.
- Um script de navegador (Playwright) passa por todas as telas, joga um semestre com "Semestre", abre um torneio de cada formato e a gestão com uma equipe gerida, sem erros no console. Ele também mede:
  - nenhuma tela leva mais de 100 ms para abrir;
  - nenhum clique trava a página mais de 100 ms durante a simulação ou o save.
- Saves antigos (localStorage e arquivo) abrem na versão nova.
- O HTML único gerado por `tools/build-single.js` funciona aberto do disco e no artifact.
- Capturas de tela em 1360 px e 400 px, nos dois temas, conferidas.

## Saves com o calendário antigo

Saves criados antes da reforma do calendário (ligas regionais com tabela, `gsl16`, vagas "Frontier") só têm esse formato no semestre em andamento. A partir da virada, o motor já monta o calendário novo. Esses torneios aparecem numa visão simples: tabela de classificação para liga e lista de jogos para o resto. Não ganham desenho próprio (decisão minha).

## Decisões deixadas para quem constrói

- A divisão dos arquivos de interface (um por tela) e os nomes.
- O tamanho exato de espaçamentos, raios e a escala de tipos, dentro das regras acima.
- Como desenhar os conectores da chave (SVG sobreposto, como no mockup, ou CSS).
- A ordem de implementação, desde que cada etapa deixe o site funcionando.
