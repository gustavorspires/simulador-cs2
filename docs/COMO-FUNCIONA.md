# Como o simulador funciona

Este documento descreve o simulador inteiro, do motor que joga cada rodada até a tela e o save. Os números citados são os que estão no código. Quando um valor muda no código, este texto precisa mudar junto.

Sumário:

1. [Arquitetura](#1-arquitetura)
2. [Dados de entrada](#2-dados-de-entrada)
3. [Motor de partida](#3-motor-de-partida)
4. [Força da equipe fora do motor](#4-força-da-equipe-fora-do-motor)
5. [Temporada e calendário](#5-temporada-e-calendário)
6. [Formatos de torneio](#6-formatos-de-torneio)
7. [Resultados, VRS, ELO e desgaste](#7-resultados-vrs-elo-e-desgaste)
8. [A semana e a virada do semestre](#8-a-semana-e-a-virada-do-semestre)
9. [Mercado](#9-mercado)
10. [Dinheiro das organizações](#10-dinheiro-das-organizações)
11. [Jogadores ao longo do tempo](#11-jogadores-ao-longo-do-tempo)
12. [Modo gestor](#12-modo-gestor)
13. [Prêmios e rankings](#13-prêmios-e-rankings)
14. [Imprensa e notícias](#14-imprensa-e-notícias)
15. [Determinismo e reprodução](#15-determinismo-e-reprodução)
16. [Interface](#16-interface)
17. [Save, backups e arquivo único](#17-save-backups-e-arquivo-único)
18. [Testes e ferramentas](#18-testes-e-ferramentas)
19. [Limites conhecidos](#19-limites-conhecidos)

---

## 1. Arquitetura

O simulador é um site estático: HTML, CSS e JavaScript puro, sem build e sem dependências. O banco padrão fica em JSON na pasta `data/`.

### Camadas

| Pasta | O que tem | Onde roda |
|---|---|---|
| `js/core/` | Regras: partida, temporada, mercado, entrosamento, base, prêmios, imprensa, ranking CSTV, Copa das Nações, compressão | Navegador, Web Worker e Node |
| `js/app/` | Infraestrutura da interface: tema, rotas, save, simulação em segundo plano | Navegador |
| `js/worker/` | Workers da simulação e da compressão do save | Web Worker |
| `js/ui/` | Telas, componentes e desenho das chaves | Navegador |
| `tools/` | Testes no Node, testes de navegador e scripts | Node e Python |

O core não toca no DOM. Cada módulo do core é uma função que devolve um objeto (`CSEngine`, `CSSeason`, `CSMarket` e assim por diante). No navegador o objeto vira uma variável global; no Node, o mesmo arquivo exporta o objeto com `module.exports`. Quando um módulo precisa de outro, ele usa a global se existir e `require` se não existir. Por isso os mesmos arquivos servem para a tela, para o worker e para os testes.

### Ordem de carga

`index.html` carrega `js/app/theme.js` no `<head>` (aplica o tema antes da primeira pintura) e depois `js/boot.js`. O boot faz duas coisas:

1. Lê os nove JSON de `data/` em paralelo e monta `window.CS_DATA`.
2. Carrega os scripts, um de cada vez, nesta ordem: `lz`, `engine`, `rules`, `youth`, `meta`, `orgs`, `scene`, `chem`, `market`, `league`, `academy`, `coach`, `awards`, `press`, `stories`, `hltv`, `nations`, `vrs`, `season`, `ovrcalc`, `router`, `persist`, `sim`, depois `base`, `temporada`, `kit`, `formats`, `bracket`, `shell`, as telas e, por último, `main`, que desenha a primeira tela.

Todo endereço leva `?v=VERSION` (constante em `js/boot.js`, também exposta como `window.CS_VERSION`). A versão muda a cada publicação para o navegador não misturar arquivos novos com velhos do cache. Os workers recebem a mesma versão e a repassam aos scripts que importam.

Aberto direto do disco (`file://`), o navegador bloqueia a leitura dos JSON, e o boot mostra uma mensagem pedindo um servidor local. A exceção é o arquivo único, descrito na seção 17.

### Módulos do core

| Arquivo | Objeto | Responsabilidade |
|---|---|---|
| `engine.js` | `CSEngine` | Atributos, OVR, economia, compra, duelo, rodada, mapa, veto, série, estatísticas e rating |
| `season.js` | `CSSeason` | Estado da temporada, calendário, convites, formatos, ELO interno, semana, virada do semestre, reconstrução de séries |
| `market.js` | `CSMarket` | Contratos, salários, transferências, caixa, moral, evolução, aposentadoria, novas orgs, modo gestor |
| `chem.js` | `CSChem` | Idioma, entrosamento, crise, rating de mapa, estilos e mapa novo |
| `orgs.js` | `CSOrgs` | Organizações do cenário do zero: país e época em que cada uma surge |
| `league.js` | `CSLeague` | Cenário franquia: ligas, VPC (segunda divisão), calendário do semestre, coeficiente e vagas do Major, imports e residência, teto e piso salarial, venda de vagas e expansão (ver [FRANQUIA.md](FRANQUIA.md)) |
| `academy.js` | `CSAcademy` | Cenário franquia: academias das equipes com vaga, geração de jovens por demanda, saída aos 19, lista de jovens sem academia e exclusão do save de quem nunca jogou (ver [FRANQUIA.md](FRANQUIA.md)) |
| `meta.js` | `CSMeta` | Meta do jogo: o que está forte e como muda (ver [META.md](META.md)) |
| `coach.js` | `CSCoach` | Técnicos: geração, contratação, efeito nas partidas, mercado e a aba da Gestão (ver [TECNICOS.md](TECNICOS.md)) |
| `youth.js` | `CSYouth` | Geração de jovens, nicks, geração de ouro, jogadores do cenário local |
| `awards.js` | `CSAwards` | MVP e EVPs por evento, Top 20 do ano, revelação, time do ano |
| `vrs.js` | `CSVrs` | Ranking oficial (VRS da Valve): fatores de base, ajuste por confrontos, elencos e janela de 6 meses |
| `hltv.js` | `CSHltv` | Ranking CSTV, só de exibição |
| `nations.js` | `CSNations` | Copa das Nações de fim de ano |
| `press.js` | `CSPress` | Matérias, pautas semanais, imprevistos, melhores momentos |
| `stories.js` | `CSStories` | Plantão de notícias, recordes, carreira, hall da fama |
| `simrun.js` | `CSSimRun` | Laço de simulação usado pelo worker e pelos testes |
| `lz.js` | `CSLZ` | Compressão LZ do save |

---

## 2. Dados de entrada

### Arquivos de `data/`

| Arquivo | Conteúdo |
|---|---|
| `teams.json` | As 80 equipes do banco: nome, tag, região, posição e pontos no VRS, cor, nota em cada mapa e os cinco jogadores |
| `free-agents.json` | 216 jogadores sem equipe no começo |
| `bio.json` | País e ano de nascimento por nick, com a fonte (`k` = conferido, `e` = estimado) |
| `countries.json` | 79 países: nome e sub-região (Brasil, América do Sul hispânica, CEI, Leste Asiático...) |
| `maps.json` | Os 13 mapas: nome, vantagem CT, cor, bombsites, estilo favorecido e se está na pool inicial |
| `prospects.json` | Ranking de jovens promessas (sobe o potencial deles) |
| `potential.json` | Potencial mínimo de alguns jogadores |
| `ovr-fix.json` | Correções de OVR: valor antigo, valor novo e lote |
| `meta.json` | A fonte dos elencos |

Cada jogador de `teams.json` é uma lista `[nick, função, IGL?, nível, {atributos que sobrescrevem}, fonte da função]`. As funções são `AWPer`, `Entry`, `Rifler`, `Lurker` e `Suporte`. As regiões são `Europa`, `Américas` e `Ásia` (a interface mostra Ásia-Pacífico).

### Montagem do banco padrão

`buildDefault()` em `js/ui/base.js` transforma o JSON no banco que o jogo usa (`db`, com `players` e `teams`). Para cada jogador:

- Os atributos saem de `genAttrs(nível, função, IGL, nick, sobrescritas)` (seção 3).
- País e nascimento vêm de `bio.json`. Sem registro, o país é o da região da equipe e a idade é sorteada pelo hash do nick, com mais gente entre 19 e 25 e IGLs três anos mais velhos.
- O potencial (PA) é o OVR mais uma folga que depende da idade: de 8 a 15 pontos aos 18 anos, caindo até 0 a 1 ponto depois dos 25. Quem está em `prospects.json` sobe para pelo menos `93 − posição × 0,2`. Quem está em `potential.json` sobe para pelo menos aquele valor. O PA fica escondido; a interface mostra estrelas.

O banco tem versão (`DB_VERSION`, hoje 10). Quem tem um banco antigo salvo no navegador passa pelas migrações em `loadDb()`: países e nascimentos conferidos, organizações renomeadas, agentes livres novos e correções de OVR. Edições feitas pelo usuário (`bioSrc: "u"`, `custom`) são preservadas.

### Mapas

A pool inicial tem sete mapas: Mirage, Ancient, Cache, Nuke, Anubis, Inferno e Dust2. Cobblestone, Train, Overpass, Vertigo, Tuscan e Thera ficam na reserva e entram pela rotação (seção 8). Cada mapa tem uma vantagem CT (`ctEdge`, de −1 na Anubis a 2,2 na Nuke) e um estilo favorecido (Agressivo, Tático, Duelista, Paciente ou Defensivo).

---

## 3. Motor de partida

O motor fica em `js/core/engine.js`. Ele simula rodada por rodada, com dinheiro, compra, duelos, bomba e estatísticas individuais.

### Aleatoriedade

`rngFrom(seed)` é um gerador mulberry32: dada a semente, a sequência é sempre a mesma. Ele oferece `r()` (0 a 1), `r.int`, `r.normal` (Box-Muller) e `r.pick` com pesos. `hashStr` é FNV-1a e transforma textos em sementes. Nenhuma regra usa `Math.random` dentro de uma temporada.

### Atributos e OVR

Cada jogador tem 16 atributos de 0 a 99, em quatro grupos:

| Grupo | Atributos |
|---|---|
| Mira | pontaria, reflexos, controle de spray, precisão de headshot, AWP |
| Tática | posicionamento, leitura de jogo, utilitários, trabalho em equipe |
| Mental | clutch, consistência, sangue-frio |
| Estilo e liderança | entrada, agressividade, liderança |

`genAttrs` parte do nível do jogador, soma o deslocamento da função (um AWPer ganha 8 de AWP e perde 12 de entrada; um Entry ganha 14 de agressividade e perde 34 de AWP) e um ruído de ±4 sorteado pelo nick. A agressividade parte de 55 e a liderança de um IGL fica 10 a 16 acima do nível; a de quem não é IGL, 18 a 28 abaixo. O IGL ganha ainda 4 de leitura de jogo e 3 de utilitários.

O OVR é uma média ponderada dos atributos que importam para a função. O AWPer pesa AWP (0,30) e posicionamento (0,15); o Suporte pesa utilitários (0,22) e trabalho em equipe (0,20); e assim por diante. Para o IGL, 25% do OVR passa a ser `0,6 × liderança + 0,4 × leitura de jogo`.

O OVR da equipe (`teamOvr`) é a média dos cinco mais `(liderança do IGL − 75) / 10`, ou −2 se não houver IGL. Ele é usado fora do motor, para a pressão por resultado (seção 9).

### Regras e equipamento

O padrão é MR12: 12 rodadas por metade, 800 de dinheiro inicial, teto de 16.000. A prorrogação é em MR3 (três rodadas por lado), com 12.500 para cada jogador. Também existe MR15 (prorrogação com 10.000), usado só na partida avulsa.

As armas e preços são os do CS2. Cada arma tem um modificador de força (`pow`): a AK-47 é a referência (0), as M4 ficam pouco abaixo, a AWP fica 1,3 acima e as pistolas iniciais quase 9 abaixo. O prêmio por abate varia (300 no fuzil, 100 na AWP, 600 na SMG).

### Economia e compra

No fim de cada rodada:

- Quem vence ganha 3.250 (eliminação ou tempo) ou 3.500 (bomba explodida ou desarmada).
- Quem perde ganha `1.400 + 500 × min(derrotas seguidas, 4)`, de 1.400 a 3.400. Se o lado TR plantou e perdeu, cada um ganha mais 800. TR vivo quando o tempo acaba não ganha nada.
- O contador de derrotas sobe 1 na derrota (até 5) e cai 1 na vitória.

A decisão de compra da equipe (`decideBuy`) segue esta ordem:

1. Rodada de pistola nas rodadas 1 e 13.
2. Compra completa se o dinheiro total cobre o kit de todos e pelo menos dois conseguem pagar o próprio.
3. Em rodada crítica (um dos lados a uma rodada de fechar ou última rodada da metade) com 7.000 ou mais no total: meia compra se três conseguem comprar sozinhos, força se não.
4. Depois de vencer, com 9.000 ou mais: meia ou força.
5. Se três compram sozinhos mas a próxima rodada não fecha a conta: meia.
6. Se a próxima rodada fecha a conta: eco (às vezes força, 18% com 9.000 ou mais).
7. Se não: força com 10.000 ou mais, eco abaixo disso.

Na compra completa ou meia, quem tem dinheiro sobrando dá um fuzil a quem não consegue (drop). Cada jogador então compra: o AWPer compra AWP se o dinheiro permite, os outros o fuzil do lado; sem dinheiro, Galil ou FAMAS, SMG, Desert Eagle ou pistola. Depois colete e capacete, granadas (até quatro, na ordem smoke, flash, molotov, flash, HE) e kit de desarme no lado CT. Quem sobrevive mantém a arma principal.

### Força num duelo

`strength()` calcula um número para cada jogador no momento do duelo. Os ingredientes:

- Habilidade de mira: `0,32 pontaria + 0,2 reflexos + 0,16 spray + 0,14 headshot + 0,18 posicionamento`. Com AWP, a fórmula troca para `0,46 AWP + 0,2 reflexos + 0,14 pontaria + 0,2 posicionamento`, e quem tem menos de 70 de AWP perde um quarto da diferença.
- O número é centralizado na média da equipe: a diferença entre equipes pesa 0,2 e a diferença dentro da equipe pesa 0,35. O resto da força vem do contexto. O peso entre equipes foi calibrado contra o cenário real (seção 18): com 0,08, um elenco 4 de OVR acima do segundo ganhava os mesmos 29% de títulos que um #1 comum; com 0,2 ele ganha perto da metade e fica no top-4 em mais de 80% dos eventos, e o #1 comum segue abaixo de um terço. As viradas não mudam com esse peso.
- Leitura de jogo, forma do jogador, arma (`pow`), sem colete (−1,6 a −2,4), sem capacete (−1), vida perdida (−1 a cada 9 de dano).
- Vantagem numérica: 0,9 por jogador a mais vivo.
- Clutch: o último vivo soma clutch e sangue-frio.
- Abertura: no primeiro duelo da rodada, o TR soma o atributo de entrada.
- Lado: o CT ganha `3 + vantagem CT do mapa` antes do plant; o TR ganha 1 depois do plant.
- Equipe: táticas (liderança do IGL, trabalho em equipe e encaixe de funções), forma da equipe, forma da rodada, momento (sequência de rodadas), nota do mapa e os modificadores externos (entrosamento, desgaste, desfalques, seção 4).
- Utilitários: granadas vivas multiplicadas pelo atributo de utilitários.

O encaixe de funções (`teamTactics`) dá bônus para exatamente um AWPer e exatamente um IGL e penaliza zero ou dois de cada.

A chance de o jogador X vencer o duelo é logística: `1 / (1 + e^(−(força X − força Y) / 13))`. Num duelo de troca, quem troca ganha 2 mais um bônus de trabalho em equipe.

### Uma rodada

`playRound` simula uma rodada de 115 segundos:

1. O primeiro contato acontece entre 14 e 42 segundos. Com 55% de chance, granadas causam dano sem matar.
2. O laço repete até alguém vencer. Cada passo pode ser um save, um plant ou um duelo.
3. Save: o lado com dois ou menos contra pelo menos dois a mais pode desistir da rodada (8%; 38% se for CT com a bomba perto de explodir). TR com a bomba plantada não salva.
4. Plant: depois do primeiro abate, o TR planta com 32% de chance se estiver em vantagem, 18% empatado e 8% em desvantagem, mais 25% se faltarem menos de 40 segundos. A bomba tem 40 segundos.
5. Duelo: cada lado escolhe quem luta com pesos (o Entry entra mais na abertura, o Lurker menos; o AWPer CT segura a abertura; agressividade aumenta a chance). Com 30% de chance mais um bônus de trabalho em equipe, o duelo é uma troca: quem acabou de matar enfrenta outro inimigo.
6. Com a bomba plantada e todos os TR mortos, o CT tenta desarmar: precisa de 5 segundos com kit, 10 sem, mais 1 a 4.

Cada abate registra headshot (a chance depende da arma e do atributo), assistência (outro jogador que causou 41 ou mais de dano, ou uma flash de um companheiro), dano e troca (a vítima tinha matado alguém nos 5 segundos anteriores). No fim da rodada, o motor marca KAST, multi-kills, clutch (último vivo contra um ou mais), aces e o MVP da rodada.

### Um mapa

`simulateMap` joga as rodadas até alguém fechar o mapa:

- Troca de lado na rodada 13, com o dinheiro zerado para 800.
- Na prorrogação, troca a cada três rodadas e o dinheiro volta a 12.500. Cada time ganha um tempo técnico extra na primeira prorrogação.
- Tempo técnico: um time com três derrotas seguidas para o jogo com 70% de chance (são quatro por mapa). Isso zera o momento dele e corta o do rival.
- A forma de cada jogador e da equipe começa sorteada e oscila ao longo do mapa (coeficiente 0,9 por rodada). A consistência define o quanto a forma de um jogador varia.

O resultado traz o placar, as metades, as estatísticas de cada lado de cada jogador e os lances do mapa: aces, clutches contra três ou mais e a maior desvantagem que cada time teve no placar (vira "virada" se for de 7 ou mais).

O modo rápido (`lite`) não guarda o detalhe de cada rodada. É o modo usado na temporada: o detalhe é refeito pela semente quando alguém abre a série (seção 15).

### Estatísticas e rating

Cada jogador acumula 26 números: abates, mortes, assistências, assistências de flash, headshots, dano, rodadas jogadas, KAST, primeiros abates e mortes, multi-kills de 2 a 5, clutches vencidos e tentados, abates de AWP, plants, desarmes, trocas, rodadas vencidas e os cinco do Rating 3.0 (rodadas com os números novos, abates, mortes e dano com peso de eco, e Round Swing).

### Rating 3.0

O rating exibido é uma reprodução do Rating 3.0 da HLTV, com seis sub-ratings. Cada um vale 1,00 na média do circuito:

| Sub-rating | Como sai | Peso |
|---|---|---|
| Kills | abates por rodada com peso de eco | 25% |
| Round Swing | `1 + swing por rodada / escala` | 33% |
| Dano | dano por rodada, com o dano da kill pesado pelo eco | 14% |
| Sobrevivência | `1 − mortes por rodada com peso de eco` | 14% |
| KAST | KAST | 8% |
| Multi-kills | 2K vale 1, 3K 2,2, 4K 3,6 e ace 5, por rodada | 6% |

Os pesos de kills e Swing são os do ajuste da HLTV de outubro de 2025; a divisão dos 42% restantes é estimativa do simulador. A soma ponderada é levada para média 1,00 e para a mesma dispersão do Rating 2.0.

Peso de eco: cada duelo tem uma chance esperada pelo equipamento dos dois lados (pistola sem colete, pistola com colete, SMG ou scout, rifle, AWP). O peso é `2 × (1 − chance de quem matou)`, entre 0,35 e 1,8. Matar com pistola quem tem rifle vale mais; morrer de rifle para quem tem pistola custa mais.

Round Swing: a rodada tem uma chance de vitória do TR por estado (vivos de cada lado, bomba plantada e a diferença de equipamento em cinco faixas). A cada abate, a variação dessa chance é dividida assim: 40% fixos para quem matou, 60% pela parcela do dano causado na vítima naquela rodada, e 15% saem da parte de quem matou para quem deu a flash. A vítima perde a variação inteira e recupera 30% se for trocada em até 5 segundos. O plant credita quem plantou e debita os CTs vivos; o desarme credita quem desarmou.

As tabelas de chance (rodada e duelo) e as médias de cada sub-rating saem de `node tools/rating3.js`, que simula 6 mil mapas no próprio motor e grava o resultado em `js/core/engine.js`. A tabela é global, não por mapa. Esses cálculos não usam o gerador aleatório, então os placares são os mesmos de antes.

Estatísticas acumuladas antes do Rating 3.0 (saves antigos) continuam no 2.0 até o semestre seguinte, porque não têm os números novos de todas as rodadas. A fórmula do 2.0, ainda calculada como `rating2`:

```
impacto = 2,13 × KPR + 0,42 × APR − 0,41
rating  = 0,0073 × KAST + 0,3591 × KPR − 0,5329 × DPR + 0,2372 × impacto + 0,0032 × ADR + 0,1587
```

KPR, DPR e APR são abates, mortes e assistências por rodada; ADR é dano por rodada; KAST é em porcentagem.

### Veto e lados

O formato de veto depende da série:

| Série | Passos |
|---|---|
| MD1 | seis bans, sobra o decisivo |
| MD2 | dois bans, dois picks |
| MD3 | dois bans, dois picks, dois bans, sobra o decisivo |
| MD5 | dois bans, quatro picks, sobra o decisivo |

A IA escolhe pelo valor de cada mapa: `nota própria − 0,6 × nota do rival ± 3`, mais 4 no mapa em que a equipe está treinando (foco) e menos 4 no mapa que ela jogou demais (gasto). Bane o de menor valor e escolhe o de maior. O sorteio dos ±3 é feito uma vez por mapa antes de ordenar; com o sorteio dentro da comparação, o resultado mudava conforme o navegador otimizava o código.

O lado do mapa escolhido fica com quem não escolheu o mapa. No decisivo, uma faca sorteia quem escolhe. A escolha de lado prefere CT com probabilidade `0,5 + 0,2 × vantagem CT do mapa`, limitada entre 15% e 90%.

### Série

`simulateSeries` joga os mapas do plano até alguém ter a maioria (numa MD2, os dois mapas). A semente de cada mapa é `semente da série + índice × 7919`. Um empate em MD2 tem vencedor −1.

---

## 4. Força da equipe fora do motor

O motor recebe, para cada lado, um modificador somado à força de todos os jogadores. Na temporada ele é a soma de cinco coisas, calculadas em `playSeries`:

| Parcela | Valor |
|---|---|
| Entrosamento | `(entrosamento − 75) × 0,012` |
| Desgaste | `−0,35 × max(0, desgaste − 2)` |
| Função nova | −0,12 por jogador em adaptação de função |
| Desfalque | −0,2 por titular substituído no evento |
| Voo atrasado | −0,25 só na primeira série do evento |

Além disso, a moral muda os atributos (seção 11) e a nota de cada mapa muda com o entrosamento e o estilo do elenco.

### Idioma e comunicação

Cada jogador fala a língua do país (os países da CEI falam russo, Brasil e Portugal português, a América hispânica espanhol, os escandinavos uma língua comum, a ex-Iugoslávia outra). O inglês de cada um parte de uma média por idioma nativo (100 para nativos, 85 para escandinavos, 72 para alemães...) com variação de ±10 por jogador. Línguas próximas começam com alguma noção (português e espanhol 35).

O idioma da equipe é o da maioria se três ou mais titulares o falam; se não, inglês. Entre os dois, fica o que comunica melhor, e só troca quando o outro fica 5 pontos acima. A comunicação num idioma é `0,6 × média + 0,4 × pior nota` dos titulares.

No começo da temporada, quem já joga na equipe já fala a língua dela: o piso é 65, mais 6 por semestre de casa, até 88. Por isso uma equipe que fala inglês, como a FURIA, não começa com o inglês de base de cada jogador.

Toda semana, quem não fala o idioma da equipe aprende 3,5% da distância até 92 (×1,3 até 22 anos, ×0,7 depois dos 30). É uma curva de aprendizado: de 45 chega a uns 75 em um semestre, e perto da fluência sobe devagar. O inglês de todo mundo sobe devagar até 90.

### Tempo junto e crise

O tempo junto é contado por dupla de jogadores, em "mapas". Cada dupla vale `1 − e^(−mapas/100)`, e as duplas com o IGL pesam 1,5. Duplas ganham mapas com jogos oficiais, com treino (1 por semana, incluindo o banco) e com o bootcamp da janela (6). No começo da temporada, cada dupla recebe 45 mapas por semestre que já jogam juntos. Na virada, duplas de quem saiu do elenco são esquecidas.

A crise sobe 3 (4 em derrota por 2 a 0 ou mais) a partir da quarta série perdida seguida, até 30. Cada vitória tira 2 e cada semana tira 1.

O entrosamento, de 0 a 100, é:

```
entrosamento = (55 + 0,45 × comunicação) × (0,5 + 0,5 × tempo junto) − crise
```

O idioma define o teto (100 com todos fluentes, uns 85 com inglês razoável), o tempo junto leva até ele e a crise derruba. Um elenco recém-montado vence uns 40% dos mapas contra o mesmo elenco veterano, o que vale uns 3 de OVR médio. Com 60 mapas juntos, já vence 44%.

### Nota dos mapas

Cada equipe tem uma nota por mapa (`t.maps`, de 55 a 95) e uma referência (`t.mapA`), que é o nível estável dela no mapa. A nota que o motor usa é:

```
nota efetiva = 75 + (nota − 75) × (0,6 + 0,4 × tempo junto) + 2,5 × (titulares com o estilo do mapa − 5 × fatia do estilo no circuito)
```

Uma line nova ainda não domina os mapas do elenco anterior. O estilo conta em relação ao normal do circuito, para que um estilo comum não infle o mapa de todo mundo.

A nota muda de três formas:

- Depois de cada mapa jogado, como num ELO: `2,2 × volatilidade × (venceu − chance esperada pelo ELO)`, com peso maior em placar largo.
- Toda semana, com treino: um ruído de ±0,9 e um puxão para a referência (4% por semana; 15% num mapa novo, sem passar da referência).
- Na virada do semestre, a referência anda um terço do caminho até a nota atual. A média das referências dos mapas da pool não muda com isso (um mapa só sobe se outro descer) e recebe um puxão de 5% para 75, para a base não inflar com os anos.

A volatilidade é até 3 vezes maior nas primeiras semanas de um mapa novo e cai pela metade a cada três semanas.

Toda semana o simulador também escolhe, para cada equipe:

- O mapa em foco: um mapa novo nas oito primeiras semanas dele (40% de chance, caindo até zero) ou, com 30%, um dos mapas mais fracos da equipe. O foco puxa o veto.
- O mapa gasto: o que representou 30% ou mais dos mapas da equipe nas últimas quatro semanas (mínimo de seis mapas). A equipe foge dele no veto.

### Estilos de jogo

Cada jogador tem um estilo, calculado pelos atributos com um bônus pela função (Entry puxa Agressivo, Suporte Tático, AWPer Duelista, Lurker Paciente). Na virada, quem está há dois semestres ou mais na equipe adota o estilo da maioria com 30% de chance (o do IGL conta dobrado). Com 4%, alguém muda de estilo pelo próprio perfil.

---

## 5. Temporada e calendário

### Estado da temporada

`newSeason(banco, ano, semente)` cria o objeto `st`, que guarda tudo da temporada. A temporada tem uma cópia própria do mundo (`st.db`, com jogadores e equipes): o mercado mexe nela, nunca no banco padrão. Os campos principais:

| Campo | Conteúdo |
|---|---|
| `year`, `sem`, `week` | Ano, semestre (1 ou 2) e semana (0 é a pré-temporada, 1 a 26 têm jogos, 27 é a janela) |
| `seedBase` | Semente da temporada; tudo o que é sorteado parte dela |
| `teams` | Equipes do circuito |
| `elo`, `eloHist` | ELO atual e histórico semanal do semestre |
| `events` | Torneios do semestre, com séries, chaves e colocações |
| `pstats` | Estatísticas do ano por jogador |
| `fatigue`, `prov` | Desgaste e ELO provisório |
| `mkt`, `gm` | Mercado e modo gestor |
| `news`, `press` | Notícias e matérias |
| `history` | Resumo de cada semestre encerrado |
| `career`, `honors`, `hof`, `records` | Carreira, honrarias, hall da fama e recordes |

Ao criar a temporada, o simulador também abre o mercado (contratos iniciais, caixa), monta o elenco de quem começa incompleto, define a pool de mapas e monta o primeiro semestre.

As oito organizações da franquia (ENCE, SK Gaming, Passion UA, RED Canids, Complexity, KRÜ Esports, Leviatán e T1) estão na base como equipes ativas, sem elenco e com o padrão de contratação delas, e aparecem no editor como as outras. No começo da temporada, cada equipe ativa sem ninguém monta o elenco com os melhores livres que encaixam no perfil (um AWPer e um IGL quando possível) e, se faltar gente, com jogadores do cenário local. O ELO de partida sai da reta ELO x OVR médio das outras equipes, entre 1250 e 1500 (com 1350 fixo, um elenco bom vencendo parecia zebra toda semana). Uma equipe com 1 a 4 jogadores completa pelo mercado normal e só cria jogadores locais se ainda faltar alguém. Ao carregar, a base salva ganha uma vez as equipes que ela ainda não conhece: equipes novas dos dados (sem elenco, porque os jogadores ficam onde você deixou, mas com o padrão de contratação lido do elenco original), as da franquia e as reservas inativas. Uma equipe que você excluir no editor não volta.

O ELO inicial vem dos pontos do VRS: `1350 + (pontos − 935) / 1025 × 450`. Sem pontos, 1400. Os mesmos pontos reais entram no VRS do simulador como ponto de partida (seção 7).

### Semestres e blocos

Cada semestre tem 26 semanas:

| Semanas | O que acontece |
|---|---|
| 1 a 21 | Sete blocos de três semanas |
| 21 | Corte do ranking: convites do Major e dos RMRs |
| 22 | RMRs |
| 23 a 26 | Major (fases 1, 2 e 3 e playoffs) |
| depois da 26 | Janela de transferências, até o usuário encerrar o semestre |

Cada bloco tem um torneio de tier 1, um de tier 2 e um de tier 3 ao mesmo tempo, mais o Ascend (tier 4). Na primeira semana do bloco rodam os classificatórios; na segunda, a fase de grupos ou o suíço; na terceira, os playoffs.

### Organizadoras e grade

As organizadoras são fictícias. A grade de cada bloco é fixa:

| Bloco | Tier 1 | Tier 2 | Tier 3 |
|---|---|---|---|
| 1 | Nexus Kickoff (1M) | ESA Challenger (300 mil) | CTC Cup (80 mil) |
| 2 | CSL Season (1,25M) | CORTEX Series (250 mil) | ESA Open (100 mil) |
| 3 | Vertex Showdown ou Gauntlet (1M) | CSL Rising (300 mil) | Pulse Series (120 mil) |
| 4 | MLG (1,25M) | ESA Challenger (300 mil) | CTC Cup (80 mil) |
| 5 | CSL Season (1,25M) | MLG Pro Circuit (400 mil) | Pulse Series (120 mil) |
| 6 | Nexus Masters (1,5M) | CORTEX Series (250 mil) | ESA Open (100 mil) |
| 7 | Vertex Finals (1M) | CSL Rising (300 mil) | CTC Cup (80 mil) |

O Ascend paga 50 mil por bloco e o Major paga 2 milhões. RMRs e classificatórios não pagam.

### Sedes

Cada organizadora tem um estúdio e uma lista de arenas. As regras:

- Playoffs de tier 1 em arena de 10 mil lugares ou mais; Major em 15 mil ou mais.
- Tier 2 em pavilhão ou centro de convenções; tier 3 em estúdio ou salão de até 3 mil.
- Se a sede tem até mil lugares ou o evento é de tier 3, grupos e playoffs ficam no mesmo lugar. Se não, a primeira fase fica na mesma cidade da arena: num estúdio da organizadora (tier 1) ou num pavilhão de eventos (tier 2). O Major usa um centro de eventos na cidade da arena.
- A cidade é sorteada sem repetir dentro do semestre.
- RMRs sempre no mesmo estúdio de cada região: Valeta (Europa), Columbus (Américas) e Xangai (Ásia).
- O Major roda entre quatro regiões, uma por semestre: Europa (Nexus), América do Norte (MLG), América do Sul (CSL) e Ásia/Oceania (Vertex). As fases iniciais ficam num centro de eventos de 2 mil lugares e os playoffs na arena.
- O Ascend tem grupos online e a fase final no Estúdio Ascend, em Belgrado.

### Cenário do zero

A temporada pode começar no cenário atual ou "do zero" (`newSeason(..., { cenario: "zero" })`): 40 equipes com
jogadores fictícios, as organizações que existiam em 2001 (NiP, M19, X3, g3nerationX...), Europa e Américas de igual
para igual, e as outras na fila de cada região, cada uma com a época em que surge. O estado do cenário fica em
`st.scene` (economia, público, dinheiro, base de jogadores e profissionalização por região). Design e fases em
[CENARIO.md](CENARIO.md). A cada semestre a economia de cada região anda com os resultados dela (`CSScene.economy`)
e decide o tamanho da região no circuito, as gerações de jovens e quem importa estrelas; as organizadoras de
campeonatos (`CSScene.organizers`) ganham ou perdem dinheiro, crescem, fecham ou surgem, e o calendário dos tiers 1 a 3
sai delas, com sedes, vagas e metade dos convites na região de cada uma. A "Valve" (`CSScene.valve`) muda as regras
da temporada com o tempo: versão do jogo (MR15 e pool fixa, depois pool que muda, depois MR12), quando surgem um e
dois Majors por ano e o caminho até eles (convites, Minors ou RMRs), que muda quando uma região fica com menos vagas do
que o tamanho dela justifica, e o formato do Major, que cresce de 16 para 32 equipes com o cenário. Com regras
escolhidas pelo usuário ao começar, a Valve não mexe nelas. A tela Mundo → Estado do cenário mostra as métricas ano a
ano (`CSScene.metrics`).

### Cenário franquia

O terceiro cenário (`newSeason(..., { cenario: "franquia" })`) troca o circuito aberto por ligas com vagas fixas, como
no LoL. Temporada nova usa o layout pirâmide (`st.fr.layout = "piramide"`, 7 ligas); save sem `st.fr.layout` é o
layout clássico (8 ligas) e não muda. `opts.layout = "classico"` monta o clássico numa temporada nova (só testes). O código fica em `js/core/league.js` (`CSLeague`), e o estado do cenário fica em `st.fr`. Sem `st.fr`, nada de
`CSLeague` roda, e os cenários atual e do zero não mudam. Guia para quem joga e medições de 10 anos em
[FRANQUIA.md](FRANQUIA.md). Design em [superpowers/specs/2026-12-26-cenario-franquia-design.md](superpowers/specs/2026-12-26-cenario-franquia-design.md).

- Base: `buildFranchise(gdb, layout)` muda uma cópia da base do usuário (renomes, regiões, orgs que voltam e orgs
  novas). Cada org ganha `t.lg`, o id da liga, e quem tem vaga fica com `t.slot`. Ligas do clássico: `eu`, `ru`, `cei`,
  `nor`, `br`, `lat`, `na`, `apac`; da pirâmide (`LAYOUTS`): `eu`, `ru`, `cei`, `nor`, `sa` (CBCS fundida com a LLCS:
  BR, AR, CL, UY, PY, BO, PE, CO, VE, EC), `nam` (CSPL com US, CA, MX, GT, América Central e Caribe), `apac`. As ligas
  ativas de um save são as chaves de `st.fr.lg` (`CSLeague.lgs(st)`), e `leagueOfCountry` e `homeLeague` só escolhem
  entre elas. `resident(p, lg)` não precisa do save: cada chave tem a própria lista.
- Pirâmide, fundação (`buildPyramid`, `matchList`): a lista `PYRAMID` (cópia de
  `docs/superpowers/specs/2026-12-29-piramide-lista.json`) dá franquia, VPC e fila de cada liga. A org é casada com a
  base pelo nome normalizado e pelos apelidos (`ALIAS`); a que falta nasce sem elenco (`newOrg`: sigla, cor, mapas e o
  país da org em `recruit.pref`). Franquia e VPC ficam ativos; a fila (`st.fr.wait[lg]`) e as equipes da base fora da
  lista ficam inativas e sem jogadores (quem estava nelas vira agente livre). A JiJieHao (`DISMISS`) dispensa o elenco
  e contrata na China.
- Ligas: no clássico, 62 vagas no começo e as outras 44 orgs em 6 VPCs (CIS e LatAm alimentam duas ligas), até 12 por
  VPC, pelo VRS. Na pirâmide, 58 vagas e um VPC por liga (`st.fr.pools` com as chaves das ligas; `POOL_KEYS`), com até 8
  (`VPC_N`). `poolOf(lg, st)` escolhe entre os pools do save. O VPC roda em segundo plano (fora das notícias e da tela
  inicial), e a tabela final dele é a fila de compra de vagas.
- Fila da pirâmide (`drawWait`, `pyramidTurn`, no fim de `semesterEnd`): o VPC de cada liga sorteia na fila da liga
  até ter 8 (`VPC_N`), venha a vaga de onde vier, com `E.rngFrom` da semente da temporada. A sorteada
  entra no circuito sem elenco (`MK.enlist`) e monta o elenco no `preMarket` da semana 0. Fila vazia: org fictícia
  (`FICT`, `t.gen`), sem repetir nome. Acima de 8: o último da tabela final do VPC volta ao fim da fila (`MK.shelve`:
  elenco e emprestados livres, inativa). Org do VPC sem organização sai do CS
  (`MK.leaveCS`). `adopt` manda org nova para o fim da fila (equipe do editor, `opts.user`, entra no VPC com o elenco se ele tiver menos de 8 vivos; na virada, `joinNewTeams` roda dentro do `pyramidTurn` (`ctx.joinNew`), depois de vendas, expansão e saídas e antes do sorteio, então ela pega a vaga que abrir na mesma virada; notícia na semana 27 e ELO 1400 depois da regressão à média), e `createOrg` não cria org na pirâmide; `nextInactive`
  não pega org da fila.
- Calendário (`CSLeague.plan`, no lugar das organizadoras): metade 1 de 1 a 9, copa do turno na 10, Valve Premier Cup na 11 e na 12,
  metade 2 de 13 a 21, playoffs da liga na 22, Last Chance da liga na 23, Major de 24 equipes de 24 a 26 e janela na 27. Cada metade é um todos
  contra todos completo repetido `legsPerHalf(n)` vezes (`max(1, min(4, floor(18 / r)))`, r = rodadas de um turno:
  6 times jogam 3 turnos, 8 e 10 jogam 2, 12 a 16 jogam 1), em 1 ou 2 rodadas por semana (`ligaWeeks`), sem semana
  parada. A copa usa a tabela da metade 1 e os Finals a das duas metades (`e.liga` guarda a tabela). As séries de liga e
  do VPC são MD1 e a tabela conta vitórias (`st.fr.bo = 1`; desempate: confronto direto, saldo de rounds, VRS). Copa,
  Finals e internacionais seguem MD3/MD5. Internamente, `newSeason` com `opts.ligaBo: 3` ainda joga a liga em MD3 com
  os pontos 3/2/1 do vôlei (só para testes; a interface não oferece). Copa e Finals têm 4 equipes e jogam em LAN na sede da liga (a liga e o VPC são online). Premier Cup e Major têm playoffs de 8.
- Last Chance (`kind: "lc"`, `src.type: "lc"`, `lastChance`, `majorPicks`): quadrangular de cada liga na semana 23, em LAN
  no estúdio da sede. Com N vagas no Major, `lcSplit(N)` dá Q = 2 (N >= 4) ou 1 e D = N - Q diretas pela ordem da liga
  (`leagueOrder`). Os 4 seguintes jogam um turno de todos contra todos em MD3 (`ligaRound`, 3 rodadas, 6 séries; tabela de
  `ligaTable` com bo 3). Os Q primeiros (`e.qualified`) completam as vagas da liga no Major. Sem Last Chance encerrado
  (save antigo, quadrangular cancelado), a ordem da liga. Fecha como classificatório (`lcClose`): paga o prêmio, sem título, MVP nem EVPs. `lcOf(st, lg)` dá N, D e Q. Não conta no coeficiente (`coefAdd` só lê Premier Cup e Major).
  O evento vem no fim da lista do semestre, para não mudar o id dos outros.
- Coeficiente (`coefAdd`, `coefTable`): pontos das equipes de cada liga no Valve Premier Cup (vale 0,75) e no Major nos últimos 4
  semestres, por participante, mais uma semente do VRS que some até o 5º semestre. A posição dá as vagas do Major
  (`MAJOR_SLOTS`, `[6, 4, 3, 3, 2, 2, 2, 2]` com 8 ligas; `MAJOR_SLOTS_7`, `[6, 4, 4, 3, 3, 2, 2]` na pirâmide). Potes
  do Major: campeões na ordem do coeficiente, depois vices; os 8 primeiros vão à fase 2 (com 7 ligas, os 7 campeões e o
  vice da 1ª). Valve Premier Cup (`src.type: "msi"`): os 2 finalistas da copa de cada liga e, com 7 ligas, o 3º da copa
  das 2 primeiras do coeficiente, 16 no total.
- Imports (`importsOk`, chamado por `regionOk` no mercado): até 2 titulares não residentes. Nas regras "eu" (EPL) e "apac"
  (PPL), a região vale menos os países das listas das outras ligas (`resident`, task 28): nórdico, russo e quem é da SPL
  são imports na EPL. Residente é quem tem país da
  liga ou 6 semestres nela (`p.res`), tendo chegado com até 20 anos (`p.resAge`). Quem chega mais velho é import nela
  para sempre.
- Dinheiro (`capOf`, `floorOf`, `capOk`, `money`): teto por liga sobre a folha, piso, cota de 40% do teto na janela e
  fator de ±3% por semestre entre 0,6 e 1,6. Faixa de teto (`st.fr.band`, task 28): todo teto fica entre 60% (`capMin`)
  e 130% da média dos tetos brutos das ligas (`capMean`), e o teto de partida vai até a metade do caminho para a
  média (`capInit`). Save antigo ganha a faixa em `LG.ensure`, valendo do semestre seguinte (`band.from`), com notícia
  na virada. Sem faixa (`band: false`, só testes e medição): o 3º menor teto e ±5%.
- Bônus de casa (`st.fr.home`, 15%): em `acceptP` e `renewP`, na liga em que o jogador é residente, a oferta conta 15%
  a mais contra o salário justo. Save antigo ganha o bônus em `LG.ensure`.
- VPC (`poolCap`): um teto por pool, 40% da média dos tetos das ligas que ele alimenta. No VPC o contrato máximo é 20%
  desse teto, sem designado.
- Designado (`maxSal`, `dpOf`, `capLoad`, `dpMark`): na liga, nenhum contrato passa de 30% do teto, menos o de um
  jogador designado por equipe com vaga. O designado conta 30% do teto na folha, qualquer que seja o salário. A marca
  (`p.ct.dp`) é revista quando a vaga, o teto ou o elenco mudam (`dpRefresh`).
- Desmonte (`teardown`, na fundação): cada franquia fica com um núcleo de até 3 residentes, pelo nível, no máximo um
  acima de 30% (o designado) e a folha dentro do teto. Os outros saem livres, sem multa. No VPC sai quem ganha mais que
  o máximo do pool.
- Mercado: a temporada começa na semana 0 com o mercado livre aberto (`preMarket`), e ele abre de novo na semana 0 de
  todo semestre. Na janela da semana 27 a IA não repõe quem saiu por fim de contrato, aposentadoria ou venda
  (`fillGap` volta cedo): os buracos ficam para o mercado da semana 0. A emergência (`fillTeam`) vem depois dele ou
  na 1ª rodada. As ofertas (`frOffer`) saem do espaço no teto, do caixa e da ambição da equipe.
- Local de emergência (`capLocal`): o jogador gerado para fechar o elenco assina pelo que cabe no teto, nunca abaixo
  de $500. Se nem $500 couber, ele assina por $500 mesmo assim: o contrato conta na folha e a equipe fica acima do
  teto (aparece assim na Gestão e na página da equipe). O gerado que não assina sai do banco de dados.
- Vagas (`semesterEnd`, na virada): franquia em crise ou com caixa negativo vende a vaga por 1,5 vez o teto; org que
  fechou ou saiu do CS libera a vaga. A 1ª da fila com caixa compra; sem ninguém, um investidor entrega a vaga.
- Expansão (`semesterEnd`, `expReady`): não depende do coeficiente. `L.expRun` conta as viradas seguidas em que as 2
  melhores do VPC (VRS) alcançam 60% da mediana do VRS das franquias da liga. Com 3 (playoff de acesso ligado) a liga anuncia
  (`L.expAt`) e no fim do semestre seguinte ganha 2 vagas, até 12; sem playoff, expande na 4ª. Cada entrante, na ordem de
  `queue`, paga a taxa (`slotPrice`, o preço da venda de vaga), dividida entre os donos das vagas; quem não tem caixa
  (`freeCash`) é pulado. `L.top2` de save antigo não é lido.
- Playoff de acesso (`st.fr.promo = { bo: 5, adv: true }`, `kind: "promo"`, `src.type: "promo"`, `promoPair`,
  `promoRun` em season.js): em todo semestre, na semana 26, depois do Major, o último da tabela somada de cada liga joga
  contra o desafiante do VPC (a 1ª org de `queue` que jogou o pool e tem 5 jogadores). MD5 com a franquia começando 1-0
  (`opts.start` em `simulateSeries`; a série guarda `st0` para o box score). Franquia sem 5 perde por W.O. O resultado
  fica em `st.fr.promo.res` (o histórico `hist` guarda os últimos 160) e a vaga troca de dono em `CSLeague.promoTurn`,
  chamado em `endSemester` antes de `MK.semesterEnd`, para as renovações já seguirem a divisão nova: o vencedor do VPC
  herda a posição, sem custo (se ainda existir e tiver org); o rebaixado vai ao pool com os contratos e perde o designado.
  A margem do ELO conta só os mapas jogados. Semestre de expansão da liga: suspenso. Save antigo: `LG.ensure`
  (em `ensureWorld`) cria `st.fr.promo` com `from` no semestre seguinte. `opts.promo = false` em `newSeason` desliga
  (medição). Tabela: `CSLeague.promoMarks` e `CSFormats.prText`. Estudo em
  [superpowers/specs/2026-12-28-acesso-descenso-estudo.md](superpowers/specs/2026-12-28-acesso-descenso-estudo.md).
- Banco e venda (`market.js`): `benchMax` é 1 com `st.fr` (e `newSeason` grava `rules.world.bench = 1`). Acima disso,
  `toBench` e `sign` não dispensam: `listSale` marca `p.sale = { si, k }` (`"gestor"` ou `"excesso"`) e anuncia no feed.
  `askPrice` e as propostas da IA pelos jogadores de equipes geridas (`gmIncoming`) descontam 10% (`SALE_OFF`); quem
  está à venda na IA entra na busca mesmo durante o semestre. `windowOpen` chama `benchExcess` (anuncia o excedente da
  IA, avisa o gestor), `GM.sell` na janela e a virada chamam `saleOffers` (propostas pelos anunciados das geridas), `semesterEnd` e `preseason` chamam `saleWindow` (comprador pela mesma regra da venda forçada,
  `findBuyer`) e `preseason` termina em `saleDeadline` (dispensa o que passou do limite).
- Academias (`academy.js`, `CSAcademy`, só com `st.fr.acad = { v: 1 }`; `false` desliga, `undefined` é save antigo e
  liga na próxima virada): `t.acad = { id: "<org>~ac", ids, since }` em cada org com vaga, e `p.acad = orgId` no
  jogador (sem `ct`, `p.team` null, salário em `p.asal`). `AC.turn` roda no fim de `initState` e de `semesterEnd`
  (depois do `pyramidTurn`): fecha quem perdeu a vaga, abre para quem entrou e completa todas (`fill`: lista da região,
  depois `Y.kid`). `windowOpen` troca a leva (`newGeneration`) e a reposição de aposentados por `AC.windowOpen` (saída
  aos 19 no 2º semestre e vagas repostas), e `betOnYouth` não roda. Lista de jovens sem academia: `p.yl = { reg, si }`.
  `MK.isFree` (sem equipe, sem academia e, na lista, com 16 ou mais) filtra os livres do mercado e do stand-in. Jovem
  da lista que cai na regra de aposentadoria sem `p.pro` (marcado em `playSeries` nos 10 escalados de toda série da
  franquia) sai do save (`AC.purge`). `residency` soma os ids da academia; `weekly` desconta `AC.payroll`.
- Liga de academia (`st.fr.acl = { key, lg, pl, hist }`, fora de `st.events`): `setupSemester` chama `AC.plan` (turno e
  returno em MD1, semanas 1 a 9 e 13 a 21) e `weekGen` chama `AC.week`. Simulação rápida, sem o motor de rounds: vence A
  com probabilidade `1 / (1 + exp(-(sA - sB) / 4))` (`s` = OVR médio), placar 13 x 0 a 11, e o rating de cada um é
  `1 + (OVR - média) × 0,015 ± 0,1 (vitória ou derrota) + ruído de ±0,2`, entre 0,2 e 2,2. `pl[pid] = [mapas, soma do
  rating]`; `hist` guarda campeão e vice (28 linhas).

### Convites e vagas

Os convites saem na semana anterior à primeira fase de cada torneio (os do Major e dos RMRs uma semana antes dos RMRs: semana 21 no padrão). Todos os torneios que convidam na mesma semana são resolvidos juntos: quem recebe dois convites fica com o de maior valor (peso do tier e posição na lista).

De onde vêm os convidados está declarado no próprio evento (`e.src`): `rank` (ranking global; num bloco, os melhores
ficam com o evento mais alto e o seguinte convida a partir daí), `valve` (vagas diretas do Major pela regra da Valve),
`regiao` (RMR: ranking da região sem quem o Major convidou), `aberta` (classificatório: inscrição de quem está livre)
e `livres` (Ascend). Quem se classifica num evento que dá vaga entra no evento pai (`e.parent`): direto na lista, ou na
fila `e.feed` quando o pai recebe convidados em ordem por fase (o Major).

### Propriedades dos tiers

O que cada tipo de evento é fica numa tabela só (`TIERS` em `js/core/rules.js`), e o código pergunta a propriedade em
vez de comparar o nome do tier: importância (`rank`), título grande (`elite`), destaque na imprensa (`spotlight`),
presencial (`inPerson`), se ocupa a semana (`busy`), se só dá vaga (`feeder`), se completa vaga pelo ranking (`fill`),
se convida (`invites`), se trava o elenco desde o convite (`lock`), se a equipe cansada pode recusar (`skippable`),
rodar sem notícia (`quiet`, o VPC), ser a copa das academias (`acad`, o tier `acad`: `k` e `w` zero, `rank` 0,5, sem convite nem
semana ocupada; a série roda sem ELO, VRS nem `st.pstats`, e só o campeão vira notícia), custo de viagem, pesos nos prêmios do ano e nos lances da semana, e o nome da chave na tela. O calendário do
semestre (fim dos blocos, RMRs, começo e fim do Major) também é calculado dos próprios eventos (`calendar` em
`rules.js`), e as notícias marcadas para "a semana antes do Major" ou "o fim do bloco" seguem esse calendário.

| Torneio | Vagas por convite | Vagas por classificatório |
|---|---|---|
| Tier 1 | as 12 melhores do ranking | Europa 2, Américas 1, Ásia 1 |
| Tier 2 | as 8 melhores fora do top 12 | Europa 4, Américas 2, Ásia 2 |
| Tier 3 | nenhuma | Europa 8, Américas 4, Ásia 4 |

Convites de tier 2 podem ser recusados por desgaste: uma equipe do top 10 com desgaste 3 ou mais recusa com 60% de chance, e qualquer equipe com desgaste 4 ou mais, com 50%. Equipes geridas nunca recusam.

### Classificatórios

Há um classificatório por região para cada torneio, todos online. As chaves comportam até 16 equipes na Europa e 8 nas outras regiões para o tier 1, e até 32 na Europa e 16 nas outras regiões para os tiers 2 e 3.

- Entram todas as equipes da região que não estão no torneio principal, não estão ocupadas na semana do torneio com um evento de tier igual ou maior e têm desgaste abaixo de 4,5 (geridas sempre podem).
- A chave é de eliminação simples, completada até uma potência de 2 com byes para as melhores seeds. Joga-se até sobrarem tantas equipes quanto as vagas. As rodadas são MD1 e a rodada que vale vaga é MD3.
- Se as inscritas forem menos que as vagas, todas passam sem jogar.
- Quando as vagas não são potência de 2 (3 ou 6, no cenário do zero), a chave deixa gente a mais: as de pior ranking entre as vencedoras jogam mais uma, o jogo pela vaga.
- Os classificatórios correm em cascata: primeiro os de tier 1, depois os de tier 2, depois os de tier 3. Assim, quem cai no de tier 1 ainda pode tentar o de tier 2.
- Um convidado do tier 2 que passa no classificatório do tier 1 sobe de torneio, e a vaga dele no tier 2 vai para o próximo do ranking que não joga nada no bloco.
- Vaga que sobra num torneio do bloco é completada pelo ranking geral, com quem não joga nada no bloco.

---

## 6. Formatos de torneio

Os formatos abaixo são os padrão. As regras da temporada (`st.rules`, tela `#/regras`, design em
[REGRAS.md](REGRAS.md)) deixam trocar o MR, o veto, a receita de fases de cada tier e do Major, o calendário, a pool
de mapas e regras do mundo.

Todo evento tem uma receita (`e.fmt`): uma lista de fases (`stages`) e um fechamento (`po`). Os tipos de fase são
`suico`, `gsl`, `dupla`, `pontos` e `regional` (o Ascend: grupos por região e chave regional). O fechamento é uma chave
de playoffs (de 2 a 16, ou 6 depois de dupla eliminação, ou nenhuma: a tabela decide), a chave do classificatório
(`type: "chave"`) ou as vagas do RMR (`type: "vagas"`, com a escada da última vaga). Cada entrada de `e.phases` tem a
semana e `run: "stage"` (com o índice `k` da fase) ou `run: "po"`; não existe outra rotina. O registro de cada fase
jogada fica em `e.stages[k]` (quem avançou, quem saiu, grupos, tabela); evento de fase única também guarda os dados em
`e.groups`, `e.swiss` ou `e.table`, como antes.

Cada rodada é aberta com `openRound` antes do primeiro jogo, para a tela já mostrar os confrontos, e leva o tipo
(`tipo`: suico, grupo, pontos, playoffs, chave, desempate ou regional), a fase (`stg`) e o nome da coluna (`col`). Cada
série guarda o tipo da rodada (`c.tp`) e se foi a final (`c.fin`). Tela, imprensa, histórias e viagens leem esses
campos, nunca o texto da fase. Cada série passa por `match()`, que avisa "pending" antes de jogar e "played" depois
(seção 15).

### Suíço de 16 (`swiss16`)

- Primeira rodada: metade de cima contra metade de baixo (1 contra 9, 2 contra 10...).
- Nas seguintes, as equipes são agrupadas pela campanha (2-0, 1-1...). Dentro do grupo, ordenadas por Buchholz (soma do saldo dos adversários já enfrentados) e pela seed, a mais alta enfrenta a mais baixa possível sem revanche. Um emparelhamento sem revanche é buscado por backtracking; se não existir, uma revanche é aceita no fim.
- Três vitórias classificam, três derrotas eliminam.
- Os jogos são MD1, menos os decisivos (quando alguém pode classificar ou cair), que são MD3.
- As oito classificadas vão aos playoffs de 8: quartas e semifinais em MD3 e final em MD5 no tier 1, no tier 2 e no Major, MD3 no tier 3. O chaveamento é 1 contra 8, 4 contra 5, 2 contra 7 e 3 contra 6.

### Grupos em eliminação dupla (`de16`)

- O sorteio é por potes: as 16 equipes ordenadas pelo VRS formam potes de dois, e cada pote é sorteado entre os dois grupos.
- Cada grupo de 8 é uma chave dupla como na IEM: superior 1x8, 4x5, 2x7 e 3x6; quem perde cai para a inferior. Tudo em MD3.
- Classificação do grupo: 1º é o campeão da superior, 2º o vice da superior, 3º o campeão da inferior, 4º o vice da inferior.
- Playoffs de 6: os primeiros esperam na semifinal; as quartas são 2ºA contra 3ºB e 2ºB contra 3ºA. Final em MD5.

### GSL (`gsl8`)

Usado no RMR da Ásia: dois grupos de quatro em formato GSL (aberturas, jogo dos vencedores, jogo da eliminação e decisiva), tudo em MD3. Os dois primeiros de cada grupo passam.

### RMRs

- Europa e Américas: suíço de 16 com seis vagas. Como oito equipes chegam a três vitórias, as duas últimas vagas saem numa escada em MD3: 7º contra 8º, e o vencedor enfrenta o 6º pela última vaga.
- Ásia: GSL de 8 com quatro vagas.
- Os convidados são as melhores da região que não têm vaga direta no Major.

### Major

O Major tem três fases suíças e playoffs, tudo em MD3 nas fases e final em MD5:

| Semana | Fase | Quem joga |
|---|---|---|
| 23 | Fase 1 | 16 equipes dos RMRs (6 Europa, 6 Américas, 4 Ásia) |
| 24 | Fase 2 | 8 com vaga direta na fase 2 e as 8 classificadas da fase 1 |
| 25 | Fase 3 | 8 com vaga direta na fase 3 e as 8 classificadas da fase 2 |
| 26 | Playoffs | as 8 classificadas da fase 3 |

As vagas diretas são decididas por região, como nas regras da Valve. No primeiro Major, a base é 5 na Europa, 2 nas Américas e 1 na Ásia, tanto para a fase 3 quanto para a fase 2. Nos seguintes, a fase 3 de cada região recebe tantas vagas quantas equipes dela chegaram aos playoffs do Major anterior, e a fase 2 recebe tantas quantas passaram da fase 2. As vagas vão para as melhores do ranking em cada região no corte da semana 21. Vaga não preenchida na fase 1 vai para o próximo do ranking.

### Ascend (tier 4)

O Ascend é o torneio de quem ficou fora dos tiers 1 a 3 no bloco.

- Na segunda semana do bloco, entram todas as equipes do circuito que não jogam outro torneio naquela semana ou na seguinte.
- As vagas no playoff são Europa 4, Américas 2 e Ásia 2. Uma região com poucas equipes cede vaga para a Europa (cada região fica com no máximo metade das equipes dela em vagas).
- Cada região é dividida em grupos por sorteio de potes. Se a região tem até cinco equipes por vaga, há um grupo por vaga; se tem mais, o dobro de grupos.
- Os grupos são todos contra todos em MD1, com 3 pontos por vitória e saldo de rounds como desempate.
- Quando há mais grupos que vagas, os primeiros de cada grupo fazem uma chave regional em MD3 na mesma semana (1º contra último).
- Na terceira semana, os oito classificados jogam um playoff de 8 em MD3 em Belgrado.

Desfalques por visto não acontecem no Ascend, e a viagem só é cobrada de quem vai à fase final.

### Colocações e premiação

`finish()` fecha o torneio: monta a ordem final, dá os rótulos (1º, 2º, 3º-4º, 5º-8º...), distribui o prêmio, registra o título e chama os prêmios individuais (seção 13).

O prêmio é dividido assim: 40% para o campeão, 17% para o vice, 8% para cada semifinalista, 3,5% para cada quadrifinalista, e o que sobra (18%) em partes iguais entre os demais. Desse valor, a organização fica com 25% no caixa (seção 10). No Major, todas as participantes ainda recebem dinheiro de stickers.

---

## 7. Resultados, VRS, ELO e desgaste

### VRS (ranking oficial)

O ranking que decide convites, vagas, seeds e potes é uma reprodução do Valve Regional Standings (`js/core/vrs.js`), com a mesma lógica do código que a Valve publica. Ele é recalculado toda semana e na virada do semestre.

Cada série jogada é registrada (semana, os dois elencos, vencedor, premiação do evento, LAN ou online), e cada prêmio pago também. Só contam os últimos 6 meses (26 semanas). Dentro da janela, o peso de um registro sobe em linha reta de 0 no começo até 1 nas últimas 4 semanas.

A pontuação sai em dois passos.

1. Base. Quatro fatores, cada um de 0 a 1, e a média deles é levada para a faixa de 400 a 2.000:
   - prêmios ganhos: soma dos 10 maiores prêmios da equipe, com o peso do tempo, dividida pelo 5º maior valor do circuito;
   - prêmios dos adversários vencidos: para cada vitória, o fator de prêmios do adversário vezes o peso do tempo vezes o tamanho do evento (premiação até US$ 1 milhão); vale a média das 10 melhores;
   - rede dos adversários: quantos adversários diferentes cada rival já venceu, dividido pelo 5º maior valor; vale a média das 10 melhores vitórias;
   - vitórias em LAN: as 10 melhores vitórias presenciais, com o peso do tempo.

   Os fatores passam por `1 / (1 + |log10 x|)` onde a Valve usa a mesma curva.
2. Confrontos. Partindo da base, as séries são aplicadas em ordem com Glicko de desvio fixo (75), pesadas pelo tempo. Quem vence quem é favorito ganha pouco; quem vence com zebra ganha muito.

O VRS segue elencos, não organizações. Cada escalação é comparada com a anterior: com três jogadores em comum, é o mesmo elenco e a referência passa a ser a escalação nova. Assim, trocar um jogador por janela mantém o histórico. Trocar três ou mais de uma vez cria outro elenco, que recomeça em 400 só com o que jogar dali em diante. Saves feitos antes dessa regra são reparados ao carregar: o histórico da janela volta para o elenco atual.

No primeiro semestre a janela ainda está quase vazia. Por isso os pontos reais do VRS do começo da temporada entram como ponto de partida e perdem peso em linha reta: valem tudo na semana 1 e nada depois de 26 semanas. Sem pontos reais, o ponto de partida vem do ELO inicial.

A Valve só lista quem tem pelo menos 5 séries e uma vitória na janela. O simulador mantém essas equipes na tabela com um asterisco.

A página da equipe mostra os quatro fatores, a base, o ajuste dos confrontos e o peso que ainda resta dos pontos reais.

### ELO interno

O ELO continua existindo, mas fora do ranking: ele mede a força para o motor de partida, as zebras, o mercado e as notícias. Nas telas e matérias ele aparece como "força em jogo" (as zebras são medidas em pontos de diferença nela), para não ser confundido com o ranking. Depois de cada série:

```
esperado = 1 / (1 + 10^((ELO rival − ELO próprio) / 400))
variação = K × margem × (resultado − esperado) × provisório
```

- O K depende do tier: Major 40, tier 1 32, tier 2 24, RMR 20, tier 3 18, classificatório 16, tier 4 12.
- A margem é 0,8 em MD1, 1,15 quando o vencedor fez dois mapas de diferença e 1 no resto.
- O resultado é 1, 0 ou 0,5 (empate de MD2).
- Equipe nova, ou com titular novo, tem ELO provisório: a variação é multiplicada por 1,8. Uma equipe nova ou que recomeçou do zero fica provisória por 16 séries; uma contratação de titular feita pela IA deixa a equipe provisória por pelo menos 6.

A tela da série mostra quanto de ELO interno cada lado ganha com a vitória e perde com a derrota. A tela inicial mostra os pontos do VRS das duas equipes antes do jogo.

Entre semestres o ELO volta 10% do caminho até 1500; na virada do ano, 20%. Uma equipe que troca três ou mais titulares em relação ao núcleo do semestre perde a pontuação e recomeça em 1350, com ELO provisório.

O ELO não decide convites nem seeds; isso é do VRS. O ranking CSTV (seção 13) é só de exibição.

### Zebras

Uma vitória com ELO 150 menor (230 num classificatório) vira notícia, no máximo uma por torneio por semana. No Major, uma diferença de 60 a 130 já rende nota, e uma favorita do top 3 eliminada nos playoffs também.

### Desgaste

Cada série soma carga à semana da equipe: 0,42 num evento presencial e 0,2 num online, vezes 0,6 em MD1 e 1,4 em MD5. No fim da semana:

- Com jogos: `desgaste = min(6, desgaste + min(2, carga) − 0,3)`.
- Sem jogos: o desgaste cai 1.

O desgaste tira força acima de 2 (seção 4), zera na virada do semestre e influencia convites e inscrições (seção 5).

### Imprevistos em eventos presenciais

Em eventos presenciais (fora dos classificatórios e do Ascend), cada titular pode ficar de fora. O sorteio é um só por evento, e o desfalque vale do começo ao fim: todas as fases, inclusive as três fases do Major e os playoffs. Como a primeira fase fica na cidade da arena, o país que nega o visto é o mesmo do campeonato inteiro.

- Visto: decidido na semana anterior ao evento, quando saem os convites (`announceVisas`, no fim da semana). A equipe já anuncia quem entra, e a notícia sai antes do torneio, como na vida real. Quem entra depois dos convites (pelos classificatórios ou no tier 3) é checado na primeira série. O risco relativo depende do país-sede e da nacionalidade: Estados Unidos, Canadá, Reino Unido, Austrália e o espaço Schengen são os mais rígidos, sobretudo para jogadores da CEI e de parte da Ásia. A tabela é multiplicada por 0,35 (`VISA_SCALE`): um jogador da CEI tem 1,4% de chance de ter o visto negado nos Estados Unidos. Com a tabela cheia saíam uns 10 vistos negados por semestre, e quase toda semana tinha um; agora são uns 3. Se o substituto anunciado for contratado por outra equipe antes do evento, entra outro, com uma nota.
- Doença: 0,15% por jogador, sorteada na primeira série da equipe no evento.

No máximo dois titulares são substituídos. O substituto vem do banco ou, sem banco, é um agente livre (entre os cinco melhores com chance baixa de visto, preferindo a mesma nacionalidade do elenco). Cada desfalque tira 0,2 de força durante o evento.

Há ainda 0,8% de chance de voo atrasado por equipe, que tira 0,25 só na primeira série. Uma equipe gerida ou do top 10 que chega com desgaste 3,5 ou mais gera uma nota de calendário pesado.

---

## 8. A semana e a virada do semestre

### A semana como gerador

`weekGen(st, db)` é um gerador de JavaScript. Ele não joga a semana de uma vez: devolve um evento a cada passo, e quem chama decide quando pedir o próximo. Os tipos são:

| Tipo | Significado |
|---|---|
| `invites` | Convites resolvidos |
| `pending` | Próximo jogo (ainda não jogado, sem efeito no estado) |
| `played` | Jogo jogado (com o índice da série) |
| `round` | Rodada de um torneio concluída |

Isso permite jogar um jogo por vez, mostrar o próximo antes que ele aconteça e reproduzir a semana a partir de um ponto salvo (seção 15).

A ordem dentro de uma semana:

1. Guarda o top 20 do ranking no começo da semana (base do recorte "contra o top 20").
2. Resolve os convites da semana.
3. Completa elencos de equipes geridas que ficaram com menos de cinco.
4. Completa vagas que sobraram nos torneios do bloco.
5. Roda as fases de todos os torneios da semana, na ordem em que foram criados.
6. Atualiza o desgaste, o histórico de ELO e o VRS da semana.
7. Mercado da semana (caixa, entrosamento, pressão, renovações, reforços, vendas, funções e rumores).
8. Rating de mapa (treino, foco e mapa gasto).
9. Evolução semanal dos jogadores.
10. Moral.
11. Na semana 26: abertura da janela (seção 9), hall da fama e propostas para as equipes geridas.
12. Imprensa, plantão de notícias e ranking CSTV.
13. Notícia de novo líder do ranking, se mudou.
14. `week` passa para a seguinte.

Depois da semana 26, `week` vale 27: é a janela de transferências.

### Virada do semestre

O botão "Encerrar semestre" chama `endSemester`, que faz, em ordem:

1. Guarda o resumo do semestre (campeões, ranking, melhores jogadores e o elenco das 40 melhores equipes, que alimenta a enciclopédia).
2. No fim do 2º semestre, joga a Copa das Nações.
3. Calcula as vagas diretas do próximo Major.
4. Guarda o núcleo de cada equipe e fecha as propostas pendentes das equipes geridas.
5. Aplica o que falta da evolução do semestre.
6. Fecha o mercado do semestre (seção 9).
7. Recalcula o VRS, aplica a regressão do ELO e zera o desgaste.
8. No fim do ano: fecha o Top 20, a revelação e o time do ano, publica as matérias do ano, guarda o ano na carreira de cada jogador e zera as estatísticas do ano.
9. Avança para o próximo semestre, gira a pool de mapas, monta o calendário novo e publica a matéria da janela.
10. O semestre novo começa na semana 0.

### Semana 0 (pré-temporada)

Depois da rotina de fim de semestre vem a semana 0, sem jogos. É uma segunda janela, curta: o gestor pode comprar, emprestar e transferir como na semana 27, já sabendo quem se aposentou, quem saiu da base e qual é o calendário. Um contrato assinado na semana 0 já conta para o semestre que está começando. A equipe gerida que entra na semana 0 com menos de 5 recebe um aviso; nem a virada nem a semana 0 completam o elenco dela, e o jogador de emergência só entra quando a semana 1 começar. Ao avançar, as equipes da IA completam o elenco que a virada deixou incompleto, umas poucas fazem mais um ajuste (12% de chance, mais com pressão), e o semestre segue para a semana 1.

### Rotação de mapas

Na virada, sai da pool o mapa menos jogado no semestre (empate decidido pela semente). O que entra é decidido por votação: dois mapas da reserva são sorteados pela semente no começo do semestre (a tela de recordes mostra os dois) e, na virada, cada equipe do circuito vota no candidato em que vai jogar melhor, pelo mesmo gosto que define o nível dela no mapa depois que ele entra. O voto da campeã do Major do semestre vale dois. O mais votado entra; empate, pela semente. O gestor pode escolher o voto de cada equipe gerida na aba Elenco da gestão (seção 12); sem escolha, ela vota no automático. A notícia da rotação dá o placar, o voto da campeã do Major e o voto escolhido de cada equipe gerida. Cada equipe ganha um nível-alvo no mapa novo: a média dela nos outros mapas mais um "gosto" sorteado com a semente, do tamanho da dispersão que a equipe já tem entre os mapas dela. Assim o mapa novo vira um dos fortes de umas equipes e um dos fracos de outras, como qualquer mapa. Se todo mundo começasse na própria média, o mapa nunca seria o pior de ninguém, escaparia dos bans e viraria o mais jogado. Um mapa que volta à rotação guarda 60% do que cada equipe sabia dele. Todos começam 3,5 pontos abaixo do alvo, o treino fecha a diferença, e o mapa conta como novo por oito semanas (seção 4).

Em 8 sementes de 12 semestres, um mapa com até dois semestres na rotação fica em média em 3,85º entre os 7 mais jogados (o neutro é 4) e sai logo no primeiro semestre um pouco menos do que sairia por sorteio. Saves de antes dessa regra têm os mapas que entraram com a dispersão aberta uma vez, ao carregar. A tela de recordes mostra quantos mapas cada mapa da pool teve e quem sairia se a virada fosse agora.

### Copa das Nações

No fim do 2º semestre, antes do mercado:

- Os 16 países mais fortes (média de OVR dos cinco melhores jogadores da bandeira, estejam onde estiverem) são convocados.
- O IGL da seleção é o de maior liderança entre os IGLs de clube convocados.
- A nota de cada mapa é a média dos clubes dos convocados. O entrosamento depende de quantos dividem clube.
- Quatro grupos de quatro, sorteados por potes de força, todos contra todos em MD3. Os dois primeiros passam.
- Quartas e semifinais em MD3, final em MD5.
- O MVP é o melhor rating da seleção campeã com cinco mapas ou mais.

A Copa fica fora do ELO, do ranking e das estatísticas dos clubes.

---

## 9. Mercado

O mercado fica em `js/core/market.js`. Ele roda toda semana, na abertura da janela (semana 26) e na virada do semestre.

### Unidades

- O semestre tem um índice `si = ano × 2 + semestre − 1`. Contratos terminam num `si`.
- `pct` é a posição da equipe no ranking global, de 1 (primeira) a 0 (última). Quase todo valor de dinheiro e de atração depende dele.

### Regras de elenco

- Cinco titulares e no máximo três reservas.
- Entre os titulares: um IGL e no máximo um AWPer. Uma troca não pode deixar a equipe sem IGL nem com dois AWPers.
- Trava de região: no máximo dois titulares de fora da região de casa. Uma mudança nunca pode levar a três ou mais, nem aumentar o número de quem já está acima disso. Numa equipe asiática, a Ásia Central (Cazaquistão, Uzbequistão, Quirguistão, Tajiquistão e Turcomenistão) conta como da casa; a Rússia não.
- A região de casa é fixa: a do começo da temporada ou a da criação da organização.
- Roster lock: quem chega precisa jogar um semestre inteiro pela equipe antes de sair. Antes disso, só sai se estiver jogando muito mal (rating abaixo de 0,92 em 25 mapas ou mais) ou se chegar uma proposta irrecusável. Na janela, conta o semestre que vem.
- Proposta irrecusável: metade das vezes o clube nem abre conversa. Na outra metade, aceita se a compradora estiver 0,4 acima em `pct`, ou 0,15 acima e com caixa para pagar três vezes o valor. A taxa dobra.
- Elenco travado: equipes num torneio presencial em andamento, ou convidadas para tier 1, RMR ou Major, não mexem nos titulares.
- Durante o semestre, a IA só contrata agentes livres, sobe reservas ou compra jogadores que outro clube colocou à venda. Compras de jogadores com contrato ficam para a janela.

### Valor, salário, multa e preço

| Conta | Fórmula |
|---|---|
| Valor de mercado | `5.000 × e^((habilidade − 60) × 0,18)` |
| Salário por semestre | `9.000 × e^((OVR − 65) × 0,105) × (0,6 + 0,9 × pct) × fator de caixa` |
| Multa rescisória | semestres restantes × salário × 10 |
| Preço pedido | valor × (1 + 0,1 × semestres restantes) |

- A habilidade do valor mistura OVR e potencial pela idade: o potencial pesa 50% até 20 anos, 35% até 23, 15% até 26 e 5% depois.
- O valor é multiplicado pela idade (×0,45 a partir de 33, ×0,7 a partir de 30, ×1,1 até 21), pela situação (×0,65 livre, ×0,6 reserva, ×0,7 a 1,2 titular conforme a equipe) e pelo rating do ano com dez mapas ou mais (×0,7 a ×1,3). O mínimo é 5 mil.
- O fator de caixa do salário vai de 0,85 a 1,2, conforme o caixa da equipe em relação ao porte dela.
- O preço pedido cai para reservas (×0,7), para quem vai sair de graça no fim do contrato (×0,35), para quem pediu para sair (×0,8) e para quem foi colocado à venda (×0,7). Nunca passa da multa.

### Contratos

- Contratos iniciais: de 1 a 6 semestres (mais curtos para veteranos), e todos começam com 2 a 5 semestres de casa.
- Contrato novo: de 2 a 10 semestres, os curtos mais comuns. Com 29 anos ou mais, no máximo 5; com 32 ou mais, no máximo 3.
- Rescisão: dispensar alguém custa 30% do salário por semestre restante.
- Renovação: no último semestre de contrato, numa semana sorteada entre a 6 e a 21, a equipe decide se renova. Ela quer renovar os titulares; o pior titular só fica se for jovem com margem de evolução ou em metade dos casos, e nunca se a equipe estiver pressionada. Veteranos de 33 anos ou mais entre os dois mais fracos saem com 60% de chance. Reservas só são renovados se forem prospectos de até 20 anos. Uma equipe em fase vencedora de 0,5 ou mais (seção abaixo) renova todos os titulares com menos de 33 anos. Quem pediu para sair recusa.
- O jogador aceita renovar com chance `0,45 + 0,45 × pct da equipe + metade do aumento de salário (limitado) + 0,2 × fase vencedora`, entre 5% e 97% (`renewP`). Continente e idioma não pesam, porque ele já está ali. Um titular mais de 3 pontos de OVR acima da média do resto do elenco perde até 0,3, proporcional ao quanto a equipe é fraca: ele prefere testar o mercado. Antes, a renovação usava a disposição de transferência com a origem e o destino iguais, o que anulava o peso do nível da equipe; metade dos titulares do top 10 recusava e saía livre, e essa era a maior fonte de troca nos melhores times.
- No fim do contrato sem renovação, o jogador vira agente livre e não volta para a mesma equipe no semestre seguinte.

### O jogador aceita?

`acceptP` dá a chance de um jogador topar ir para uma equipe:

- Parte de 0,55.
- Soma `1,3 × (pct do destino − pct atual)` e metade do aumento de salário (limitado).
- Titular não troca de equipe por uma do mesmo nível (−0,2).
- Mudar de continente pesa −0,18. Um grupo de três ou mais de outro idioma pesa −0,1 (o inglês é neutro).
- Agente livre soma 0,2; reserva soma 0,25; quem pediu para sair soma 0,2; quem acabou de chegar perde 0,2.
- Titular de uma equipe em fase vencedora perde `0,25 × fase vencedora`: quem está ganhando quer ficar.
- Seletividade: o jogador não vai para uma equipe cujos titulares sejam, em média, bem piores que ele. A tolerância começa em 6 pontos de OVR e cresce para craques, com o tempo parado como livre, com a idade (31+ e 34+) e para quem tem até 19 anos. Acima da tolerância, a chance cai para 2%. Equipes do top 20% do ranking nunca são recusadas por isso.

O resultado fica entre 4% e 97%.

### Como a IA avalia jogadores

A equipe não decide só pelo rating:

- Departamento de análise (`scout`, de 0,25 a 0,9; NAVI e Vitality são 0,9): quanto mais alto, mais a avaliação se apoia no OVR real e menos nos números, e menos ruído há na leitura.
- A expectativa de rating mistura o OVR com o rating do ano ajustado pelo nível dos adversários; o rating real pesa mais conforme os mapas.
- IGL com boa liderança e jogadores de suporte ganham um pequeno bônus, porque o trabalho deles não aparece no rating.
- Perfil de base (`youth`, de 0,1 a 0,95; MOUZ é 0,95 e FaZe 0,1): o quanto a equipe pesa o OVR projetado para daqui a uns dois anos.

### Perfil de contratação

Cada equipe tem um perfil de onde busca jogadores, deduzido do elenco no começo da temporada:

- Só do próprio país (quatro ou mais do mesmo país; FURIA, MIBR e paiN são só Brasil).
- Da mesma sub-região, com os países do elenco como preferidos (três ou mais; 9z busca na América do Sul hispânica, NRG na América do Norte, Sashi na Oceania).
- Do mesmo idioma, com países preferidos (três ou mais da mesma língua em sub-regiões diferentes; o inglês não conta).
- Da mesma região (quatro ou mais da região).
- Do mundo todo (equipes internacionais, como Falcons, FaZe, G2, Vitality, NAVI, Liquid e 100 Thieves).
- Conjunto fixo: a T1 busca Coreia e Japão e aceita chineses.

Com menos de 3 jogadores no elenco não dá para ler o padrão: a equipe contrata na sub-região do país da org (sem país, na própria região) até o elenco existir. Uma equipe que começa sem ninguém só monta o elenco fora da região se o padrão escolhido mandar (uma lista de países, ou o mundo todo marcado no editor).

O perfil é uma parede para a IA: quem está fora dele (outro país e outra língua, outra língua, outra sub-região, outra região ou fora da lista, conforme o escopo) não recebe proposta nem entra na lista de alvos. Perfil flexível e "mundo todo" não barram. O inglês não junta sub-regiões: um perfil dos EUA não toma britânico ou australiano como de casa (a Complexity busca na América do Norte). Continuam valendo a estrela do cenário do zero, o grande de fora da Europa que busca estrela e a regularização de estrangeiros. Se ninguém do perfil serve, surge um jogador local dentro dele, então nenhuma equipe fica incompleta. Dentro do perfil, o encaixe soma ou subtrai na nota: na sub-região, os países preferidos valem mais. No cenário do zero o mercado abre em cinco níveis: país, língua, sub-região, região e mundo. As listas de jogadores, o mercado da gestão e os jovens sem academia têm filtro de sub-região.

No editor (`#/criar`), cada equipe da base pode ter o perfil definido à mão, e ele vale desde o começo de cada temporada nova:

| Campo | Opções | Guardado em |
|---|---|---|
| Nacionalidade | Automático (pelo elenco, como acima), um país, um idioma (rígido ou flexível), uma sub-região, uma região, uma lista de países ou o mundo todo | `t.recruit` com `fixed: 1` |
| Ambição de gasto | Automática (45% a 75% por hash) ou 35%, 55%, 75%, 90% do caixa livre na janela | `t.amb` |
| Jovens ou prontos | Automática ou 0,1 (prontos) a 1 (aposta forte na base) | `t.youth` (o mesmo número que decide apostas em jovens e o peso do potencial) |

### Pressão por resultado

Toda semana, o simulador compara a posição de cada equipe pela força em jogo (ELO interno) com a posição "no papel" (OVR da equipe). Quem está bem abaixo do que o elenco promete fica pressionado (de 0 a 3, com média móvel). A comparação é com a força em jogo, e não com o VRS, porque o VRS leva 6 meses para refletir um elenco novo: com ele, a equipe que acabava de mudar seguia "abaixo do esperado" e voltava a trocar gente. Uma equipe reformulada (3 ou mais titulares trocados) ganha dois semestres de carência. A pressão aumenta a chance de ir ao mercado, a disposição a trocar mais gente (mesmo zerando o ELO), o quanto ela paga e o risco de disband. Com pressão 1,2 ou mais a partir da semana 6, sai uma nota de que a diretoria quer mudanças.

### Fase vencedora

O contrário da pressão: quem está ganhando protege o elenco. Na abertura da janela (`markHot`), cada equipe soma os pontos do semestre que acaba nos torneios de tier 1 e no Major: título 1, final 0,5, semifinal 0,25, e cada top-4 soma mais 0,15 de regularidade. Assim, quem vive nas semifinais sem ganhar também protege o elenco: quatro semifinais dão 1,6 ponto, mais que um título sozinho (1,15). Com as mesmas quatro sementes de 5 anos, a regularidade abriu um pouco o topo: os campeões distintos por ano subiram de 6,9 para 7,8, e os picos de domínio ficaram menores (a maior fatia de títulos de um ano caiu de 63% para 44%), porque o melhor time passa a ter menos de onde tirar reforço. A fase vencedora é `(pontos − 0,5) / 1,5`, entre 0 e 1: até meio ponto não conta, e com 2 pontos ou mais a proteção é cheia. Ela vale da janela até a janela seguinte (`st.mkt.hot`). Efeitos:

- A equipe desiste de procurar reforço com chance `0,75 × fase`; com fase de 0,5 ou mais, faz no máximo uma contratação por semestre; e o ganho mínimo para trocar alguém sobe `0,08 × fase`.
- O clube cobra `1 + 0,8 × fase` vezes o preço por um titular. A multa rescisória continua valendo como teto.
- O titular topa sair com chance menor (seção acima) e renova mais fácil (seção 9, contratos).

Dinastias reais quase não mexeram no elenco no auge (Astralis em 2018, Liquid em 2019, Vitality em 2025). Sem essa regra, os cinco melhores elencos mantinham 4,0 dos 5 titulares por semestre, duas trocas por ano; com ela e a correção da renovação, mantêm uns 4,6.

### Reforço da IA

Toda semana, cada equipe da IA tenta um reforço com chance `0,03 + min(0,2; 0,07 × pressão) + 0,02 × perfil de base`, menos 0,04 se o caixa livre estiver negativo. Na janela, todas tentam em duas passadas, com chance maior.

`tryUpgrade` escolhe quem sai e `search` procura quem entra:

1. Antes de tudo, uma equipe com três ou mais estrangeiros (de antes da trava) tenta trocar o estrangeiro mais fraco por alguém da região.
2. A equipe evita a terceira troca em relação ao núcleo, que zeraria o ELO, a menos que esteja muito pressionada. Também limita as contratações por semestre (duas, três na janela, mais uma com pressão alta).
3. Quem sai é um dos dois mais fracos, olhando agora e daqui a dois anos, desde que já tenha cumprido o semestre de casa ou esteja jogando mal.
4. O filtro olha o mercado inteiro (outros clubes, banco, livres) com o que a equipe precisa: função, IGL, AWPer, trava de região, perfil de contratação, dinheiro e um ganho mínimo de avaliação sobre quem sai (5%, menos com pressão).
5. Um jovem de até 21 anos que vai ser claramente melhor pode entrar como aposta mesmo piorando um pouco agora, se a equipe tem perfil de base, está pressionada ou quem sai tem 29 anos ou mais.
6. A nota de cada candidato considera o ganho, a chance de topar, a região, o perfil, o custo de perder entrosamento, o idioma e se ele é alvo de um rumor.
7. A lista guarda até 12 nomes. A equipe testa os primeiros (de 3 a 6, conforme o departamento de análise e o caixa) em ordem; se todos falharem, tenta mais alguns.

`attempt` testa um nome: primeiro o jogador precisa topar. Depois o clube vendedor negocia. Ele cobra mais caro por um titular que deixaria o próprio elenco com três trocas (×1,6) e por um titular vendido a um rival do mesmo nível (×1,4). A compradora oferece 80% a 100% do valor e sobe até três vezes; o vendedor cede um pouco a cada rodada. Se a multa couber no limite da compradora e for próxima do preço, ela paga a multa direto. Fechada a compra, quem perdeu a vaga vai para o banco e o vendedor repõe o titular (com a cadeia de reposições limitada para não virar um efeito dominó).

### Reposição obrigatória

Quando uma equipe fica com quatro titulares (venda, aposentadoria, fim de contrato), ela usa a mesma busca. Sem acordo, sobe alguém do banco ou contrata o melhor agente livre que caiba. Se não houver ninguém da região, surge um jogador do cenário local. Sem IGL, se o melhor IGL disponível for bem pior que as outras opções, um titular com liderança 60 ou mais assume a call e a equipe contrata pela habilidade.

### Banco e funções

- Com 6% de chance por semana, a equipe dispensa um reserva parado há um semestre ou mais (prospectos de até 20 anos ficam).
- Banco cheio: quem vale menos é dispensado. Na franquia o banco tem 1 vaga e o excedente vai à venda, com prazo até o fim da semana 0 (ver [Cenário franquia](#cenário-franquia)).
- Depois de qualquer contratação, a IA reorganiza as funções para ter exatamente um AWPer, um Entry, um Lurker, um Suporte e um Rifler, mexendo o mínimo: testa as 120 permutações e escolhe a de maior encaixe (OVR na função, +2 para manter a função atual, +1,5 para IGL de Suporte). Quem muda de função passa seis semanas em adaptação.

### Rumores

Nas semanas 21, 23 e 25, até três equipes da IA com dinheiro ou pressão viram assunto de rumor sobre um jogador de outra equipe: alguém da mesma função do titular mais fraco, pelo menos 3 de OVR melhor, de um clube que não seja mais forte, com chance de topar de 50% ou mais e que já possa sair. Metade é "confirmado por fontes" e metade é "especulação".

Na janela, a equipe vai atrás do alvo com 75% de chance (confirmado) ou 35% (especulação), e o alvo ganha prioridade na busca. Quando a contratação acontece, sai a notícia "Rumor confirmado". Um rumor sobre jogador de equipe gerida chega como aviso ao gestor.

### Abertura da janela (semana 26)

Quando o Major termina, `windowOpen` roda:

1. Finanças da janela (seção 10).
2. Aposentadorias (seção 11). Para cada aposentado surge um jovem da mesma região, quase sempre do mesmo país.
3. Nova geração de jovens.
4. Geração de ouro (rara).
5. Propostas da IA pelos jogadores das equipes geridas (seção 12).

Assim as equipes geridas podem contratar os jovens e repor quem parou antes da IA.

### Fechamento do mercado (virada do semestre)

`semesterEnd` roda, em ordem:

1. Empréstimos que terminam: o jogador volta ao dono.
2. Contratos que terminam: renovação ou saída. Vagas de titular abertas são repostas.
3. Disband e saída do circuito: uma organização da IA dá disband na line com 0,4% de chance por semestre, mais 6% se perdeu 120 de ELO no semestre e está na metade de baixo, mais 5% com pressão 1,5 ou mais. Ela dispensa os titulares e monta outro elenco (primeiro o AWPer, depois o IGL). Sair do CS tem 0,1% de chance, mais a da renovação do circuito (abaixo): a organização some e todos ficam livres. Falta de dinheiro não fecha organização.
4. Organizações novas repõem a região que perdeu equipes. O circuito mantém o número de equipes de cada região do começo da temporada (48 na Europa, 24 nas Américas e 16 na Ásia na base padrão). Entra a equipe inativa da região com a menor ordem de entrada (veja Equipes ativas e inativas). Ela fica com os jogadores que tinha na base e completa com os melhores agentes livres que encaixam no perfil dela (um AWPer e um IGL quando possível), com ELO 1350. Sem inativa na região, vale a lista antiga `NEW_ORGS`.

### Renovação do circuito (regra `world.churn`)

Ligada por padrão nos dois cenários (tela de regras, em Mundo: Realista, Moderada, que corta as chances pela metade, e Desligada, que deixa o mercado como era antes da regra). Usa um sorteio próprio, e as equipes geridas não saem do CS nem perdem titulares sozinhas por ela.

- Saída do CS conforme a posição no ranking: 3% por semestre para quem está abaixo do terço de cima, 1,5% no terço de cima e 0,3% no top 10%.
- Fim de ciclo (`cycles`): cada elenco acumula desgaste (`t.cyc`) a cada semestre. Soma 0,25 por seguir junto, até 1 pela pressão, 0,35 sem resultado de tier 1 e 0,2 com média de idade de 28 ou mais; a fase vencedora tira até 0,9 (menos com saciedade), a saciedade soma até 0,3, e 3 ou mais trocas zeram a conta. Cada ponto vale 13% de chance por semestre de o ciclo acabar no top 10 e 6% até o 30º, no máximo 40%.
- Saciedade (`satOf`): títulos de tier 1 e Major no semestre atual e no anterior. Vale o maior entre o número (3 dão 0,25; 6 ou mais, 1) e a fatia dos títulos grandes do período (com 2 ou mais: 60% ou mais dá 1). Tira até 0,5 da força nas partidas e, com o meta ligado, a equipe mais saciada (0,5 ou mais) faz o meta responder ao estilo dela com mais frequência.
- Compra do core (`buyCores`): a cada janela, por região, uma organização de fora do top 40% com pelo menos o dobro do caixa compra o elenco de uma equipe do top 25% (4 ou mais titulares juntos há um ano), com 12% de chance. Paga 90% do valor dos titulares. As duas organizações trocam de vaga: a compradora fica com o elenco e os pontos, a vendedora com a vaga antiga da compradora e o dinheiro, e monta um elenco novo.
  - Na equipe da IA, 3, 4 ou 5 titulares saem juntos e ficam livres: a estrela e quem mais jogou ao lado dela. Por um ano (`t.rebuild`) a organização só contrata jogadores pelo menos 6 pontos abaixo da média do elenco que acabou, ou jovens de até 20 anos. Com 3 ou mais trocas, o VRS recomeça.
  - Na equipe gerida, a estrela e mais dois pedem para sair, com a moral em 25 ou menos. Ninguém sai sem o gestor decidir, e o pedido cai se a moral voltar a 50.
  - Meta: de 8% a 12% do top 10 de um fim de ano fora do top 30 no seguinte (no HLTV, de 2016 a 2026, foram 12%). Medido pelo ranking CSTV:

    | | Cenário atual, antes | Cenário atual | Do zero, antes | Do zero |
    |---|---|---|---|---|
    | Top 10 que sai do top 30 em um ano | 3,6% | 9,2% | 5,3% | 8,2% |
    | Top 10 que segue no top 10 | 74% | 68% | 67% | 64% |
    | 11º a 20º que sai do top 30 | 22% | 28% | 16% | 27% |
    | Novos no top 10 vindos de fora do top 30, por ano | 0,31 | 0,69 | 0,35 | 0,71 |

    Cenário atual: 4 sementes antes e 8 depois, de 10 anos. Do zero: 6 antes e 4 depois, de 25 anos, sem contar os 3 primeiros. Varia bastante entre sementes (de 6% a 13%).
- Explosão coletiva (`breakouts`): cerca de 1,25 vez por janela num circuito de 88 equipes (menos em circuitos menores), um elenco de fora do topo com idade média de até 25 anos sobe junto. Cada titular ganha de 4 a 9 pontos nos atributos, menos liderança e agressividade, e o potencial acompanha. A mesma equipe só explode de novo depois de 3 anos. Vale também para equipes geridas. No cenário do zero o ganho não passa do teto da época (CENARIO.md).
- Volta ao CS: 35% das vagas abertas numa região vão para uma organização que saiu dela há 2 anos ou mais, com os títulos antigos no histórico. Quando a fila de organizações novas acaba, todas.

### Equipes ativas e inativas

Cada equipe da base tem `active`. As ativas jogam desde o começo de cada temporada nova; uma ativa com menos de 5 jogadores completa o elenco com agentes livres no começo. As inativas ficam fora: são as orgs reservas (ENCE, SK Gaming, Apeks e as outras de `NEW_ORGS`, criadas na base como inativas, sem elenco) e qualquer equipe que você desmarcar no editor. Jogadores de uma equipe inativa ficam guardados com ela, sem contrato, até ela entrar. Quando uma equipe vende a vaga por dívida, quem compra também é a primeira inativa da região: os jogadores que ela tinha ficam livres e o nome, a sigla, a cor e o perfil de contratação passam para a vaga.
5. Apostas em jovens: equipes com caixa e vaga no banco contratam um jovem de até 19 anos com potencial 80 ou mais, com salário de 60%, e o colocam no banco.
6. Alvos de rumor.
7. Equipes com projeto de supertime fazem três tentativas de reforço.
8. Todas as equipes tentam reforços em duas passadas.
9. Bootcamp: o elenco treina junto (6 mapas por dupla).
10. Reorganização de funções e mudança de estilos.

### Franquia

No começo da temporada entram oito organizações além das 80 do banco: ENCE, SK Gaming e Passion UA na Europa; RED Canids, Complexity, KRÜ e Leviatán nas Américas; T1 na Ásia. Cada uma monta o elenco com agentes livres que se encaixam no perfil dela. Se faltar gente, cria jogadores do cenário local com OVR de 10 a 18 abaixo do nível da região, de 19 a 29 anos, sempre com um AWPer e um IGL. Saves antigos recebem essas organizações na virada seguinte. No cenário franquia isso não acontece: as orgs saem das tabelas das ligas (ver [Cenário franquia](#cenário-franquia)).

---

## 10. Dinheiro das organizações

### Caixa, reserva e orçamento

Cada organização tem três números:

- Caixa (`t.budget`): o dinheiro total, que passa de um semestre para o outro.
- Reserva: o que precisa ficar guardado para pagar salários e estrutura até o fim do semestre, mais quatro semanas de folga. Na janela, a reserva cobre o semestre seguinte inteiro.
- Orçamento de transferências (`t.tb`): o quanto a diretoria libera para gastar na janela.

```
reserva      = (folha + estrutura) × (semanas restantes + 4) / 26
caixa livre  = caixa − reserva
pode gastar  = min(orçamento de transferências, caixa livre), nunca abaixo de 0
```

Toda compra respeita o "pode gastar". A taxa de transferência sai do caixa e do orçamento; numa venda, o valor inteiro entra no caixa do vendedor e metade dele volta ao orçamento. A IA conta a taxa mais o salário até o fim do semestre dentro do limite de gasto. No modo gestor, uma contratação só passa se o salário até o fim do semestre couber no caixa livre.

### Entradas e saídas

| Item | Valor |
|---|---|
| Patrocínio por semestre | `150.000 + 1.300.000 × pct²` |
| Estrutura por semestre (staff, gaming house, bootcamp) | `60.000 + 600.000 × pct²` |
| Porte de referência do caixa | `300.000 + 4.000.000 × pct²` |
| Prêmios | 25% do prêmio da equipe vai para o caixa |
| Stickers do Major | 1,6M ao campeão, 1,1M ao vice, 800 mil aos semifinalistas, 550 mil aos quadrifinalistas; 300 mil a quem caiu na fase 3, 160 mil na fase 2, 80 mil na fase 1 |
| Viagem por evento presencial | Major, RMR e tier 1: o organizador paga. Tier 2 25 mil, tier 3 12 mil, tier 4 8 mil; ×2,2 fora da região de casa |
| Bootcamp na Europa | 70 mil por semestre (veja abaixo) |

O caixa muda toda semana em `(patrocínio − estrutura − excesso − folha) / 26`. O excesso é 10% do caixa acima de duas vezes o porte de referência: uma organização com dinheiro sobrando investe em estrutura. A viagem é cobrada uma vez por evento; no Ascend, só de quem vai à fase final.

Bootcamp: na abertura da janela, uma equipe de fora da Europa que fez 3 ou mais viagens à Europa no semestre monta uma gaming house lá para o semestre seguinte e paga 70 mil. Durante o bootcamp, viajar para eventos na Europa custa como em casa. Sem a regra, quase todo evento de tier 2 a 4 na Europa custava 2,2 vezes para as equipes asiáticas e americanas, e em 8 semestres 15 das 25 vendas por falta de caixa eram da Ásia.

O caixa inicial de cada equipe é o porte de referência com variação de ±20%, e o patrocínio inicial varia ±15%.

### Dívida

Na abertura de cada janela, a equipe com caixa negativo soma um semestre seguido no vermelho (sair do vermelho zera a conta).

- 2 semestres: venda forçada do titular mais valioso, 25% abaixo do valor, para a equipe mais forte que tenha caixa livre, que respeite o limite de estrangeiros e para quem ele seja reforço na função. O comprador manda o pior da função para o banco (ou dispensa, com o banco cheio) e o vendedor repõe a vaga na mesma janela.
- 4 semestres: a vaga é vendida. Outra organização da mesma região compra a equipe, quita a dívida e põe o caixa no nível de uma equipe daquela posição. O elenco, os pontos e o histórico continuam; mudam nome, sigla e cor, e o nome antigo fica registrado.
- Equipe gerida não perde jogador nem vaga: recebe avisos no registro do gestor.

### Finanças da janela

Na abertura da janela, para cada organização:

1. O patrocínio anda 35% do caminho até o valor que a posição atual atrai.
2. Pode acontecer um evento de organização:
   - Patrocinador novo (4%): o patrocínio sobe de 25% a 60%.
   - Compra por um grupo de investimento (1,5%): entram de 1,5 a 4 milhões no caixa.
   - Projeto supertime (1,2%, só equipes da IA entre 0,3 e 0,92 de pct): entram de 6 a 10 milhões, e a equipe vai atrás de estrelas na janela.
3. O orçamento de transferências vira uma fração do caixa livre: de 45% a 75% conforme a ambição da organização (fixa por hash), ou 95% num projeto supertime.

No cenário do zero, patrocínio, estrutura, caixa de referência e aportes acompanham o dinheiro da região, e o patrocínio cresce em linha com a posição; ver CENARIO.md, Dinheiro que acompanha a cena. Lá também há o desgaste da organização que passa anos no topo.

### Sem dinheiro

Uma equipe da IA com caixa livre negativo, com 35% de chance por semana:

1. Dispensa o reserva de maior salário.
2. Sem reserva, coloca à venda o titular de maior salário. Outras equipes podem comprá-lo no meio do semestre, com 30% de desconto, e o clube aceita menos numa negociação.

A organização nunca fecha por falta de dinheiro.

---

## 11. Jogadores ao longo do tempo

### Moral

A moral vai de 0 a 100 e anda 30% do caminho até um alvo toda semana. O alvo parte de 62:

- Titular: +8. Reserva: de −14 a −38 (pior se for melhor que um titular ou estiver no banco há um semestre; prospecto de até 19 anos perde só 6).
- Salário: −12 abaixo de 75% do justo, −5 abaixo de 90%, +6 acima de 125%.
- Sequência da equipe: 2 por série, de −12 a +10.
- Títulos no semestre: +5 cada, até +10.
- Função em adaptação: −4.

Em jogo, moral abaixo de 30 tira até 2 pontos de todos os atributos (menos liderança e agressividade), e acima de 80 dá até 1. O ajuste de cada série fica guardado nela, para a série poder ser refeita igual depois.

Quem passa quatro semanas abaixo de 30 pede para sair: topa propostas com mais facilidade, sai mais barato e recusa renovar. O pedido some quando a moral volta a 50.

### Evolução

Cada jogador tem um **talento** escondido (`dev.tal`, até 95), uma **folga pessoal** (`dev.sf`: quanto abaixo do talento ele tende a parar mesmo jogando muito; a maioria fica entre 1 e 3, alguns de 4 a 6) e um **ritmo de trabalho** (de 0,75 a 1,25). O alvo real dele é `talento − folga − 3 × (1 − ambiente)`. A evolução acontece toda semana, em 1/26 do valor do semestre.

**Ambiente** (`dev.env`, de 0,1 a 1,2), recalculado toda semana com o que ele jogou no semestre:

- Minutos: mapas jogados no semestre diante de um titular cheio (34 mapas no semestre).
- Nível: média de peso dos mapas (Major 1,2; tier 1 e RMR 1; tier 2 0,8; tier 3 0,6; tier 4 0,45; classificatórios e ligas 0,5).
- `0,2 + 0,8 × minutos × nível` (0,25 de base no banco), mais o momento da equipe (variação da força em jogo no semestre, até ±0,1) e a forma diante do esperado para o OVR (rating da temporada já descontada a força dos adversários, até ±0,12, recalculada a cada 4 semanas).
- Sem equipe: 0,22 até 20 anos (academia e pugs) e 0,12 depois.
- Academia da franquia: `0,18 + 0,12 × mapas da liga de academia / 22 no semestre` (a fração vai até 1,1), entre 0,25 e
  0,6. Calibrado para quem sai aos 19 ficar perto do OVR de quem, fora da franquia, surge com 17.
- Nas quatro primeiras semanas do semestre o ambiente é misturado com o do semestre anterior.

**Crescimento.** Abaixo do alvo, o jogador anda por semestre `(alvo − OVR) × taxa da idade × ambiente × 1,5 × trabalho`. A taxa é 0,2 aos 16 e 17, 0,18 aos 19, 0,14 aos 21, 0,1 aos 23, 0,06 aos 25, 0,03 aos 27 e zero depois. Como a fração nunca é 100%, quem joga pouco ou em nível baixo para mais longe do talento. Acima do alvo ele cede 30% da diferença por semestre (uma explosão não dura para sempre); acima do talento, 50%.

**Queda.** A partir dos 28: 0,25 por semestre aos 28, 0,6 aos 29, 0,95 aos 30, 1,3 aos 31, 1,6 aos 32, 1,9 aos 33 e 2,2 depois, menos para quem trabalha mais.

**Choques.** No começo de cada semestre, cada jogador tem chance de uma explosão ou de uma queda de 2 a 5,5 pontos: 14% até 21 anos, 10% entre 22 e 26 e 11% depois. A chance de ser explosão é 68% até os 21 (80% para quem joga em bom ambiente e está longe do alvo), 50% até os 26, 35% até os 29 e 20% depois. Uma explosão de mais de 5 pontos até os 23 anos revela talento: o talento sobe 40% dela. Uma queda entre os 24 e os 29 é recuperada pela metade nos semestres seguintes (até 1,2 por semestre). Há ainda uma variação pequena por semestre. Nenhum choque passa de 95. No cenário do zero há também o teto da época de cada região, de 80 a 95 conforme a profissionalização (CENARIO.md, Teto da época).

**Atributos.** A variação se divide entre mira (pontaria, reflexos, spray, headshot, AWP, entrada) e leitura de jogo (o resto). Na subida, até 21 anos a mira recebe 1,25 da parte e a leitura 0,75; de 22 a 25, partes iguais; depois, mira 0,65 e leitura 1,35. Na queda, a mira cai 1,6 vez e a leitura 0,2 vez até os 28 e 0,6 vez depois. A função treina os atributos dela: AWPer evolui a AWP; entry, abertura, pontaria e reflexos; rifler, spray, pontaria e headshot; lurker, posicionamento e clutch; suporte, utilitária e trabalho em equipe. Quem não é AWPer quase não evolui a AWP.

- O IGL ganha liderança com o tempo, rápido nos três primeiros semestres na função, mais rápido ainda entre 24 e 30 anos. Depois dos 33, a liderança cai devagar.
- A agressividade cai devagar a partir dos 27.

**Potencial visível (as estrelas).** `p.pa` é a estimativa dos olheiros, refeita no fim de cada semestre: o OVR mais o quanto ele ainda deve crescer no ambiente em que está, com uma incerteza que anda devagar e encolhe com a idade (desvio de 3 até 18 anos, 2 até 21, 1,2 até 24, 0,6 depois). Depois dos 27 é o próprio OVR. Por isso as estrelas de um jovem sobem e descem; o mercado da IA também decide por essa estimativa. Jogador recém-criado já sai com a estimativa no lugar do talento.

Saltos e quedas fortes no semestre viram notícia (no máximo três por semana). O histórico de cada semestre guarda OVR, ambiente e choque.

`node tools/evolucao.js [anos] [semente]` mede tudo isso. Em 8 anos e duas sementes: os jogadores 90+ ficam entre 5 e 11 (eram 12 no começo, com estrelas reais envelhecendo), os 85+ entre 36 e 61; entre os titulares que entram com até 21 anos, uns 80% param abaixo do talento (média de 3 pontos), 10% chegam a ele e 5 a 9% passam; quem não é titular para em média 5 a 6 pontos abaixo; há cerca de 7 explosões ou quedas por semestre no top 50; e as estrelas de uns 55% dos jovens mudam em um ano.

### Aposentadoria

A chance anual de parar é `2% × e^(0,55 × (idade − 30))` a partir dos 30, até 98,5%. Ela é aplicada na abertura da janela, metade por semestre. Um agente livre parado há dois semestres com 28 anos ou mais tem pelo menos 15% por semestre.

Quem não acha equipe desiste, em qualquer idade: um agente livre com OVR abaixo de 70 parado há um ano tem 35% por semestre, e um jovem de até 22 anos sem contrato há dois anos tem 50%. A notícia diz que ele "desiste do CS competitivo". Quem desiste não abre vaga para um jovem novo, como faz o veterano que se aposenta. Sem essa regra, a base de jogadores crescia cerca de 65 por ano e os agentes livres passavam de 300.

O aposentado fica no save, mas enxuto (`slimRetired`, no fim do semestre, inclusive em saves antigos): ficam atributos, o histórico de OVR (gráfico e recordes) e os 6 últimos torneios; saem o resto da evolução, o contrato, a moral e o desgaste. Antes cada aposentado guardava tudo, e o save crescia sem parar: com 10 anos do cenário do zero, os 442 aposentados ocupavam 660 mil caracteres, mais 327 mil das estatísticas por torneio.

### Nova geração

A cada janela surgem jovens de 16 e 17 anos como agentes livres: cerca de 10 de cada região (±1).

- O país é sorteado com pesos (Rússia, Brasil e China são os mais comuns em cada região).
- O talento segue uma normal com média 78 e desvio 6,5, entre 62 e 95, igual nas três regiões. Somam-se o momento do país e, na geração de ouro, 7 pontos. O talento fica escondido; o que aparece é a estimativa dos olheiros (seção "Evolução"), e a maioria para alguns pontos abaixo dele. Antes a média seguia o nível atual de cada região, e a Europa, que já começa mais forte, recebia jovens melhores e se afastava das outras.
- O OVR começa de 13 a 20 abaixo do potencial aos 16 e de 10 a 16 aos 17, com mínimo de 52.
- A função é sorteada (Rifler 40%, Entry 20%, AWPer 18%, Lurker 12%, Suporte 10%), e 8% são IGL.
- O nick é gerado por sílabas típicas do país, com finais, números no lugar de letras e variações de caixa.

### Momento dos países

Cada país que forma jogadores tem uma fase que muda uma vez por semestre: um passeio aleatório que volta ao centro (`fase × 0,85 + sorteio`), de −4 a +4 pontos no potencial dos jovens dali. Um país em alta também forma mais jovens. Assim o Brasil pode viver uma fase forte enquanto a Argentina cai.

### Grandes de fora da Europa

Na abertura de cada janela, as 3 melhores equipes das Américas e as 2 melhores da Ásia no VRS (não geridas) podem contratar estrelas de outras regiões: um jogador estrangeiro com OVR 84 ou mais passa a ter encaixe positivo de idioma, jogando em inglês, como as grandes de lá fazem no cenário real. O limite de dois estrangeiros por elenco continua. A marcação vale só para aquela janela.

### Geração de ouro

Em 25% das janelas, cinco jovens fortes do mesmo país (17 a 19 anos, potencial alto, um de cada função e um IGL) surgem jogando juntos fora do circuito. O país é sorteado com peso maior para cenas em alta. Com 70% de chance, uma organização fraca da mesma região (abaixo de 0,45 de pct, entre as cinco piores) dispensa a line e contrata os cinco por quatro semestres, desde que os salários caibam em 80% do caixa.

### Jogadores do cenário local

Quando uma organização não acha ninguém da região no mercado, ou quando uma organização da franquia nasce sem gente suficiente, o simulador cria um jogador adulto da região com idade, OVR e função escolhidos por quem pediu. Ele aparece com o rótulo "do cenário local".

---

## 12. Modo gestor

Equipes geridas são controladas por pessoas (por exemplo, num RP no Discord). Para a IA, elas são intocáveis: a IA não contrata, não renova, não vende, não dá disband e não tira jogadores delas. As decisões do gestor só podem ser tomadas entre semanas: se a semana foi só preparada (nenhum jogo disputado), ela é descartada e volta ao começo antes da ação.

### O que o gestor pode fazer

| Ação | Quando | Regras |
|---|---|---|
| Contratar livre | sempre | Precisa de lugar (titular, se houver vaga e a trava permitir, ou banco) e de caixa livre para o salário até o fim do semestre |
| Comprar de outro clube | só na janela | Negociação com o clube e com o jogador; roster lock vale |
| Pagar a multa | só na janela | O clube não negocia, mas o jogador precisa topar |
| Pegar emprestado | só na janela | Um semestre; ver abaixo |
| Emprestar um reserva | só na janela | O simulador acha a equipe da IA a quem ele mais serve |
| Renovar | último ano de contrato | Negociação com o jogador |
| Dispensar | sempre | Paga 30% do salário por semestre restante |
| Trocar titular e reserva | sempre | A trava de região vale para os titulares |
| Nomear IGL | sempre | Só um IGL; liderança baixa rende pouco |
| Mudar função | sempre | Seis semanas de adaptação |
| Transferir entre geridas | só na janela | Acerto entre os gestores |
| Votar no mapa novo | até a virada do semestre | Escolhe um dos dois candidatos ou deixa no automático (o mapa em que a equipe vai jogar melhor); vale só para a rotação deste semestre e conta dois se a equipe for a campeã do Major |

Uma equipe gerida que fica com menos de cinco titulares antes dos jogos é completada automaticamente: sobe o melhor reserva ou, sem banco, entra o agente livre mais barato que dê conta.

### Negociação com o clube

O clube abre com o preço pedido e tem um mínimo que não revela. O mínimo parte de 80% do pedido e cai quando o jogador quer sair (−12%), está no banco (−10%), o contrato acaba (−12%) ou o caixa do clube aperta (−6% ou −20%); sobe quando o vendedor é mais forte (+6%, e o pedido sobe 40%) ou a proposta é irrecusável. Cada oferta razoável gera uma contraproposta que cede 45% da diferença. Uma oferta abaixo de 75% do mínimo é recusada, e o clube repete o preço sem ceder nada.

### Negociação com o jogador

O jogador diz o que quer: um salário (pedido) e um tamanho de contrato preferido (2 semestres até 21 anos, 3 até 27, 2 depois), com uma faixa que aceita. Cada semestre fora do preferido custa 7% a mais. O pedido parte de 110% de um mínimo pessoal, que depende da chance de ele topar a equipe e de uma disposição sorteada, fixa no semestre. Uma oferta menor gera contraproposta que cede parte da diferença; abaixo de 80% do mínimo, ele nem considera e repete o pedido. Quem não quer a equipe de jeito nenhum (interesse muito baixo, ou quer sair, na renovação) diz isso logo. A mesma proposta tem sempre a mesma resposta no semestre.

### Empréstimos

O jogador joga o semestre seguinte pela equipe que pegou emprestado, que paga o salário inteiro e uma taxa ao dono. O dono pede pelo menos 8% do preço por um reserva e 30% por um titular, e só empresta um titular se tiver reserva para o lugar dele. Emprestado não pode ser vendido nem comprado. Na virada daquele semestre ele volta ao dono (ou vira livre, se o dono fechou).

### Propostas recebidas

Na abertura da janela, cerca de 35% das equipes da IA com caixa avaliam os jogadores das geridas com a mesma lógica do mercado: o jogador precisa melhorar o time delas em 4,5% ou mais, respeitar a trava e o perfil, ter pelo menos 25% de chance de topar e caber no orçamento. No máximo quatro propostas por equipe gerida. Às vezes (40%), uma equipe rica paga direto uma multa barata (até 130% do valor), e o jogador decide na hora.

O gestor pode aceitar, recusar ou fazer uma contraproposta. A IA aceita se o valor couber no que ela está disposta a pagar. Mesmo com o acordo entre os clubes, o jogador ainda decide se vai. O que não for respondido expira na virada.

---

## 13. Prêmios e rankings

### MVP e EVPs de cada torneio

O rating de evento pesa os playoffs: `0,6 × rating no evento + 0,4 × rating no mata-mata`, com o mata-mata encolhido para o geral quando há poucos mapas.

- Concorre quem jogou pelo menos metade dos mapas da própria equipe (e pelo menos dois).
- MVP: só quem chegou aos playoffs e jogou pelo menos metade dos mapas do campeão. A nota é o rating de evento mais um bônus pela colocação: +0,2 para o campeão, +0,09 para o vice, −0,02 para os semifinalistas, −0,12 para os quadrifinalistas.
- EVPs: os melhores depois do MVP, com bônus menor pela colocação e rating de evento de pelo menos 1,03. Há 5 no Major, 4 no tier 1, 3 no tier 2, 2 no tier 3 e 1 no tier 4. No máximo três da campeã (contando o MVP) e dois de cada outra equipe.

### Top 20 do ano

O Top 20 segue os critérios da HLTV. Cada evento entra com um peso: Major 1, tier 1 0,8, tier 2 0,5, RMR 0,35, tier 3 0,15, classificatório 0,08, tier 4 0,05. A pontuação de cada jogador soma cinco partes e é multiplicada pelo volume:

| Parte | Cálculo | Teto |
|---|---|---|
| Rating | `(rating ponderado − 0,9) × 150`, vezes um fator de nível de 0,2 a 1 (peso médio dos mapas: tier 1 perto de 1, tier 3 perto de 0,25) | 60 |
| Grandes jogos | `(rating contra o top 20 − 0,9) × 80`, com o rating encolhido para o geral com poucos mapas e reduzido abaixo de 25 mapas | 30 |
| Títulos | metade da soma das colocações da equipe (campeã 10, vice 6, semi 3,5, quartas 1,5) vezes o peso do evento | 32 |
| Prêmios | MVP vale 12 no Major, 7 no tier 1, 3 no tier 2, 0,8 no tier 3, 0,3 no tier 4; EVP vale 40% disso | sem teto |
| Constância | eventos de peso 0,5 ou mais com cinco mapas ou mais: +1,2 com rating 1,15+, +0,6 com 1,08+, −1 abaixo de 0,95 | sem teto |

O volume é `(mapas / (70 × fração do ano))^0,6 × (mapas ponderados / (40 × fração do ano))^0,4`, limitado a 1. Para entrar na lista, o jogador precisa de pelo menos 30 mapas e 10 mapas ponderados no fim do ano. Durante o ano, os dois cortes e o volume esperado crescem com a fração do ano já jogada, para que a tabela parcial do começo do ano não fique só com quem jogou classificatório e torneio pequeno.

"Contra o top 20" usa o top 20 do ranking no começo da semana de cada jogo.

### Revelação do ano

A revelação segue o critério da HLTV. É estreante quem, até o fim do ano anterior, tinha:

- menos de 60 mapas contra equipes do top 20;
- menos de 30 desses mapas em LAN;
- menos de 10 mapas em playoffs de tier 1 ou Major;
- nenhum mapa em playoff de Major.

A idade não conta. A ordem usa a mesma pontuação do Top 20, então vence o estreante mais bem colocado nela. A tela mostra os dez primeiros estreantes, com a posição no Top 20 de quem entrou nele.

Esses quatro números são contados por mapa e somados à carreira na virada do ano. Como o simulador não conhece a carreira real de antes do primeiro ano, jogadores reais que começaram com 21 anos ou mais, ou num time do top 20 do ranking inicial, contam como veteranos. Em saves antigos sem esses números, os mapas de tier 1 entram no lugar da contagem contra o top 20.

### Time do ano

Um jogador por função, entre quem tem 40 mapas ou mais: IGL, AWPer, Entry, Lurker e Rifler. O IGL é julgado mais pelos resultados da equipe (a parte de títulos pesa 1,6) do que pelo rating. O Rifler é o melhor que sobrou entre quem não é AWPer. Ninguém ocupa duas vagas.

### Ranking CSTV

O CSTV é o HLTV deste universo. Ele só aparece na tela: convites e chaves seguem o VRS. É recalculado toda semana com três partes:

| Parte | Janela | Teto | Referência |
|---|---|---|---|
| Conquistas | eventos do último ano, perdendo metade do valor a cada 17 semanas | 500 |
| Forma | séries das últimas 8 semanas, pesadas pelo ELO do adversário (mínimo de 6 séries para valor cheio) | 200 |
| LAN | os 10 últimos eventos presenciais nas últimas 13 semanas | 300 |

Como na HLTV, quem lidera uma parte fica com o teto dela e os outros recebem a fração do líder: `teto × valor / valor do líder`. O total é a soma. Por isso o 1º só chega a 1.000 quando lidera as três partes. O valor de um evento é `peso do tier × força do campo × fator da colocação`. Os pesos são Major 2, tier 1 1, tier 2 0,4, RMR 0,25, tier 3 0,15 e tier 4 0,04. A força do campo é a média do ELO dos oito melhores participantes. O fator da colocação é 1 para o campeão, 0,5 para o vice, 0,3 para 3º-4º, 0,15 para 5º-8º, 0,05 para 9º-16º e 0,02 depois.

O resultado de um evento só conta para o elenco que ainda tem pelo menos três dos titulares do núcleo daquela época: com três, vale 90%; com quatro ou cinco, vale inteiro. O núcleo são os titulares com pelo menos 20 mapas pela equipe; com menos de três, vale o elenco inteiro.

---

## 14. Imprensa e notícias

Há três canais de texto, todos gerados pelos dados da temporada.

### Notícias (`st.news`)

Linhas curtas com tipo (título, Major, transferência, rumor, zebra, ranking, jovens, imprevisto...). Elas saem de todo o código: convites, campeões, zebras, transferências grandes, aposentadorias, novos líderes do ranking. O plantão (`js/core/stories.js`) acrescenta histórias:

- Depois de cada série: sequências de 8, 12, 16 e 20 séries sem perder; fases ruins de 5, 8 e 11 derrotas seguidas, só para equipes do top 30 do VRS ou geridas (antes valiam para todas, a partir de 6, e eram umas 36 notas por semestre, quase todas de equipes pequenas; agora são umas 4); fim de sequência invicta; atuações num mapa com rating de 2,25 ou mais (2,0 em tier 1, RMR e Major), no máximo duas por semana. A atuação diz quando foi na final ou contra o ex-time.
- Contexto da série (fora dos classificatórios):
  - Ex-time: um jogador que saiu da equipe derrotada e fez 1,25 ou mais de rating na série. Só em tier 1, RMR e Major ou com uma equipe do top 30.
  - Revanche: em tier 1, RMR e Major, quem perdeu uma final para o mesmo adversário no semestre e agora venceu.
  - Retorno: quem ficou fora de um evento por visto ou doença e voltou a jogar pela mesma equipe, com o rating se foi 1,15 ou mais. O desfalque fica em `st.absent` até ele voltar.
- Os textos têm variações, escolhidas pelo hash da situação, então o mesmo save gera sempre o mesmo texto.
- No fim de cada bloco e do Major: quem está em alta e quem vive fase abaixo do esperado.
- Antes do Major: as favoritas.
- Mercado: contratos no fim e rumores.
- Bastidores: pressão no meio e no fim do semestre.
- Plantão da semana: duas ou três histórias sorteadas entre as que a semana rendeu (mapas, ELO, reencontros, jovens, líder de rating, funções e moral, rumores), uma por família, e a família da semana anterior descansa.

São guardadas as 600 notícias mais recentes.

### Matérias (`st.press`)

Textos com título, linha fina e corpo, gerados por `js/core/press.js`:

- Fim de cada bloco: o tier 1 em destaque, com campanha, final, MVP e contexto; tier 2 e tier 3 em resumo.
- Fim dos RMRs e do Major.
- Começo do semestre: resumo da janela de transferências.
- Começo do semestre: balanço do semestre que terminou e panorama do próximo. Os números são guardados antes de a virada trocar eventos e estatísticas. Para cada nível (o tier 1 junta tier 1, RMR e Major) a matéria traz quem mais ganhou ou se cada torneio teve um campeão diferente, e os três melhores ratings somando os torneios daquele nível (mínimo de 18 mapas no tier 1, 14 no tier 2 e 10 nos tiers 3 e 4). No tier 1 também entram a campeã e o MVP do Major, o 1º do VRS e quem mais subiu no VRS. O panorama, escrito depois da janela e da votação, traz o mapa que sai e o que entra, as três favoritas pelo VRS, até duas equipes que podem surpreender (com elenco no papel entre os 25 melhores e pelo menos 6 posições acima da posição no VRS) e até três jovens de até 21 anos com potencial pelo menos 5 acima do OVR.
- Fim do ano: Top 20, revelação, time do ano e Copa das Nações.
- Imprevistos (visto, doença, voo) em tier 1, RMR e Major.
- Reportagem da semana: uma pauta sorteada entre subida no ranking, crise, domínio de mapa, revelação, líder de rating, rivalidade, contratos, caixa, veterano, sequência, seca de títulos e mapa novo (só o mapa que entrou na rotação neste semestre). A mesma pauta não sai duas semanas seguidas, o mesmo jogador ou equipe só volta a ser assunto depois de 20 semanas e há no máximo duas revelações por semestre.

São guardadas as 80 matérias mais recentes.

### Melhores momentos

Os lances de cada série (aces, clutches contra três ou mais e viradas de 7 rounds ou mais) ficam guardados na própria série. A tela mostra os seis melhores da semana, com nota por tamanho do lance (clutch 1 contra 5 vale 10, contra 4 vale 7, contra 3 vale 3; virada de 9 ou mais vale 9, de 7 ou 8 vale 6; ace vale 2,5), mais 2 se aconteceu no fim de um mapa apertado, vezes o nível do evento e da fase. No máximo um lance por jogador. Em classificatórios só entram clutches contra quatro ou mais.

### Mercado (`st.mkt.feed`)

Toda movimentação vira uma linha do feed do mercado: contratações, buscas sem acordo, renovações, saídas, dispensas, empréstimos, funções, estilos, evolução, gerações, organizações novas, disbands e eventos de organização. São guardadas as 1.500 mais recentes.

### Carreira, recordes e hall da fama

- Carreira: no fim de cada ano, mapas, estatísticas, mapas de tier 1 e os números de estreante entram na carreira de cada jogador. Títulos (tier 1, Major) e MVPs entram na hora.
- Recordes: maior sequência invicta, maior rating num mapa, mais abates num mapa e maior zebra.
- Hall da fama: aposentados com pontuação 18 ou mais. A pontuação soma Majors (8 cada), MVPs de Major (6), títulos de tier 1 (3), MVPs (2), presenças no Top 20 (4 no top 10, 2 no resto), o pico de OVR acima de 84 (2 por ponto) e um bônus de carreira anterior ao simulador para veteranos que pararam com 30 anos ou mais e pico de 82 ou mais.

---

## 15. Determinismo e reprodução

O simulador é determinístico: a mesma temporada, com a mesma semente e o mesmo código, dá os mesmos resultados. Isso sustenta três coisas: retomar uma semana no meio, simular no worker sem divergir da tela e mostrar o detalhe de uma série antiga.

### Sementes

Toda aleatoriedade parte de `st.seedBase` combinado com o contexto: `hash(semente, id do evento, índice da série)` para uma série, `hash(semente, ano, semestre, semana, "mkt")` para o mercado da semana, e assim por diante. Nenhum sorteio depende da ordem em que outra parte do código foi executada.

### A semana em andamento

A tela guarda, no objeto `LIVE` (`js/ui/temporada.js`), o gerador da semana, o estado do começo dela (`snap`) e quantos jogos já foram jogados (`cursor`). Ao recarregar a página, o simulador parte do começo da semana e reproduz os jogos até o cursor. O save no meio da semana guarda o snapshot do começo, o cursor, a versão do código e uma assinatura dos resultados já vistos. Se a versão mudou e os resultados saem diferentes, a tela avisa.

### O detalhe de uma série

A temporada simula em modo rápido e guarda só o resumo de cada série: equipes, elencos, notas de mapa da época, mapa em foco e gasto, placares, semente, modificadores e o ajuste de moral. Para mostrar o detalhe rodada a rodada, `rebuildSeries` refaz a série com a mesma semente e os mesmos dados.

Os jogadores evoluem toda semana, então o simulador mantém um registro das mudanças de atributo e de função no semestre (`st.alog`). `viewAt` desfaz o que mudou a partir da semana do jogo, e o ajuste de moral guardado na série é reaplicado. O registro zera na virada, porque as séries antigas saem da tela.

### Simulação no worker

Simular uma semana, um torneio ou o resto do semestre roda num Web Worker (`js/worker/sim-worker.js`) para não travar a tela. O worker recebe o estado em texto, roda `CSSimRun.run` (a mesma lógica da tela) e devolve o estado final. Se a semana estava em andamento, o worker refaz os jogos já vistos a partir do começo da semana. A tela confere: se algum resultado já visto saiu diferente (por exemplo, logo depois de uma atualização, com código diferente entre o worker e a tela), o resultado do worker é descartado e a simulação termina na própria tela. Sem worker (arquivo único, navegador sem suporte), tudo roda na tela, uma semana por vez.

---

## 16. Interface

### Barra superior

A barra tem a navegação, o botão de tema e os controles de simulação:

| Botão | O que faz |
|---|---|
| Próximo jogo | Joga exatamente um jogo; atravessa semanas sem jogos, mas para no fim do semestre |
| Torneio | Joga, de uma vez, todos os jogos do próximo torneio que ainda acontecem na semana (o suíço inteiro, por exemplo) |
| Semana | Termina a semana atual |
| Semestre | Simula até o fim do Major |
| Parar | Interrompe a simulação em andamento |
| Encerrar semestre | Na janela: pede confirmação, oferece baixar o save, faz um backup e vira o semestre |

### Rotas

O roteador (`js/app/router.js`) usa o hash do endereço (`#/torneios/<id>?aba=grupos`). Cada tela registra um caminho com `defineView`.

| Rota | Tela |
|---|---|
| `#/inicio` | Jogos da semana por torneio e fase, a semana que vem (torneios principais com participantes e desfalques por visto já anunciados), ranking e últimas matérias. Torneio que ainda não sorteou os confrontos mostra os participantes. Os classificatórios ficam recolhidos. Na franquia, a tabela da liga fica ao lado dos jogos, com seletor das ligas (7 na pirâmide, 8 no clássico); na semana de copa, playoffs, MSI ou Major, a chave fica no lugar. Sem temporada: boas-vindas, com ano inicial, semente opcional e a escolha do cenário (atual, do zero ou franquia) |
| `#/torneios` | Torneios do semestre por bloco |
| `#/torneios/<id>` | Página do torneio: visão geral (formato, sede, participantes), chaves e grupos, jogos e estatísticas |
| `#/calendario` | Grade das 26 semanas, uma linha por tipo de torneio |
| `#/gestao`, `#/gestao/<id>` | Modo gestor: elenco, propostas, contratar e histórico, com as ações num painel lateral |
| `#/mercado` | Feed do mercado com filtros por tipo, região e equipe, e o resumo da última janela |
| `#/equipes` | Equipes por região, com escudos |
| `#/equipe/<id>` | Página da equipe em quatro abas (`?aba=`): visão geral (números, VRS e seus fatores, campanha e últimas séries), elenco e mapas (elenco e números, entrosamento, mapas), mercado e finanças (dinheiro e última busca no mercado) e história (história da organização e títulos) |
| `#/jogadores` | Jogadores do maior OVR para o menor |
| `#/jogador/<id>` | Página do jogador em quatro abas (`?aba=`). Visão geral: forma por torneio (uma coluna por evento, altura pelo rating, linha no 1,00, colocação e equipe), números do ano, últimas séries do semestre (abrem a série) e, ao lado, contrato e conquistas. Estatísticas: do ano ou da carreira no simulador, com o percentil entre quem jogou 20 mapas ou mais no ano, e uma tabela por torneio. Atributos: barras por grupo com um traço na média dos titulares da mesma função, evolução do OVR e idiomas. Carreira: totais, prêmios, movimentações e histórico no mercado. Sem temporada: cabeçalho, atributos, partidas salvas e o botão de editar |
| `#/ranking` | VRS (que decide convites) ou CSTV, global ou por região |
| `#/estatisticas` | Melhores jogadores do ano, com mínimo de mapas ajustável |
| `#/premios` | Top 20, revelação e time do ano, parciais durante o ano |
| `#/ligas` | Cenário franquia: tabela de cada liga com teto e piso, coeficiente com as vagas do Major, o VPC de cada liga e, na pirâmide, as orgs em espera ("Em espera"). Só aparece no menu Mundo quando a temporada é de franquia |
| `#/historico` | Campeões e resumos dos semestres |
| `#/noticias` | Matérias, melhores momentos e notícias |
| `#/recordes` | Recordes, hall da fama, mais vitoriosos e mapas do semestre |
| `#/copa` | Copa das Nações de cada ano |
| `#/comparar` | Comparador de jogadores |
| `#/partida` | Partida avulsa |
| `#/partidas` | Histórico de partidas avulsas |
| `#/previsao` | Previsão |
| `#/criar` | Criar e editar equipes e jogadores |
| `#/dados` | Save, backups e banco em JSON |

As páginas de equipe, ranking, estatísticas, prêmios, histórico e notícias ainda usam o código antigo (`js/ui/temporada.js` e `js/ui/base.js`) dentro do visual novo, mas com os componentes do kit: equipe com escudo e nome (`K.team`; nas tabelas estreitas do celular, só o escudo), etiqueta de tier (`K.tier`) e torneios como links. A página da equipe tem caminho e abas como as telas novas. A página do jogador é nova (`js/ui/screens/jogador.js`). O histórico de torneios de cada jogador fica em `st.pev` (os 16 últimos, com rating e colocação), porque o registro do ano (`st.yrEv`) zera no fim de cada ano. As telas novas ficam em `js/ui/screens/`. `js/ui/kit.js` tem os componentes comuns (equipe, abas, painel lateral, estados vazios). `js/ui/formats.js` transforma um torneio em seções para exibir (chave, suíço, grupos, tabela), e `js/ui/bracket.js` desenha as chaves com conectores.

### Ferramentas fora da temporada

- Partida avulsa: escolhe duas equipes do banco, formato (MD1, MD2, MD3 ou MD5), veto automático ou manual, regras (MR12 ou MR15), semente opcional e modo ao vivo ou instantâneo. O modo ao vivo mostra rodada a rodada com velocidade ajustável. O resultado traz o placar por metade, o box score por lado, o gráfico de economia e o detalhe de cada rodada.
- Previsão: simula a mesma série 100, 300 ou 1.000 vezes, com veto automático e sementes diferentes, e mostra a chance de vitória, a distribuição de placares, o resultado por mapa e as estatísticas agregadas.
- Criar e editar: cria e edita jogadores (atributos, função, país, nascimento, potencial) e equipes (elenco, mapas, cor). O editor mexe no banco padrão: vale para a partida avulsa, a previsão e as temporadas novas. Uma temporada em andamento tem a própria cópia do mundo e não recebe essas mudanças.

### Calculadora de OVR pelo HLTV

No editor de jogador, "Calcular OVR pelo HLTV" (`js/core/ovrcalc.js`) transforma o Rating 3.0 da HLTV em OVR e no nível base que gera os atributos. Os números ficam guardados no jogador (`p.hltv`).

1. Rating equivalente vs top 30. Os recortes da HLTV são acumulados (o top 30 inclui o top 20), então cada um entra só com os mapas que acrescenta. Cada mapa pesa 1 nos recortes top 20 e top 30, 0,8 no top 50 e 0,4 no total. Cada recorte leva um ajuste para o nível top 30: +0,01 no top 20, −0,01 no top 50 e −0,04 no total, porque contra times piores todo mundo rende mais.
2. Amostra pequena puxa para o time. O jogador pesa `mapas efetivos / (mapas efetivos + 25)`; o resto é o rating típico de um titular pelo ranking VRS do time (1,05 no top 5, 1,03 até 10, 1,01 até 20, 0,99 até 30, 0,96 até 50, 0,93 até 100, 0,90 depois). Com 2 mapas contra o top 30 e um rating alto contra times fracos, o resultado fica perto do nível do time.
3. Função. IGL +0,07 (o simulador mede IGLs 0,07 abaixo do que o OVR prevê, porque o OVR deles inclui liderança), suporte +0,03, AWPer −0,02.
4. Rating para OVR por pontos de ancoragem calibrados na base: 0,80 → 66, 0,90 → 72, 1,00 → 78, 1,10 → 85, 1,15 → 88, 1,20 → 90, 1,30 → 93, 1,40 → 95, teto 97. A mediana dos titulares da base é 77 e o top 3% passa de 89; frozen (1,14 contra o top 20 em 2025) fica em 88 e donk (1,39) em 95.
5. Nível base: o maior nível cujos atributos gerados dão exatamente esse OVR. Os 7 números opcionais da página do jogador (Firepower, Entrying, Trading, Opening, Closing, Sniping, Utility, de 0 a 100) puxam atributos 0,12 ponto por ponto acima ou abaixo de 50 (Firepower: mira, spray e headshot; Entrying: entrada e agressividade; Trading: trabalho em equipe; Opening: reflexos e entrada; Closing: clutch e sangue-frio; Sniping: AWP; Utility: utilitários); o nível é recalculado para o OVR não mudar.

Exemplo: FalleN com 0,90 em 198 mapas contra o top 20, 0,90 em 221 contra o top 30 e 0,91 em 240 no total, IGL num time top 20: rating equivalente 0,91, pesa 90%, base 0,92, +0,07 de IGL, OVR 78.
- Dados: exportar e importar o banco em JSON, restaurar os elencos padrão, baixar e carregar o save e restaurar backups.

### Escudos

Os 212 escudos ficam em `assets/logos/TAG.webp` (128 px); de onde veio cada um e quais faltam está em [ESCUDOS.md](ESCUDOS.md). As organizações reservas, que entram quando uma equipe fecha ou vende a vaga, têm sigla fixa em `NEW_ORGS` (`market.js`), no formato `Nome:SIGLA`; um escudo com essa sigla, somado a `LOGO_TAGS` em `base.js`, aparece sozinho. O usuário pode enviar outro escudo pela página da equipe ou pelo painel de escudos; ele é reduzido para até 96 px e guardado no navegador, separado da temporada, e tem prioridade sobre o padrão. Escudos brancos ganham uma placa escura no tema claro (`LOGO_PLATE`), e os pretos, uma placa clara no tema escuro (`LOGO_LIGHT`). Equipes sem escudo mostram um badge com a sigla.

### Eventos de cada tela

Cada tela declara os eventos que trata em `defineView(path, render, { on: { click, change, input, keydown } })`, e o
roteador tem um ouvinte por tipo para o app todo que entrega o evento só à tela aberta. Os arquivos de tela ficam
cada um no próprio escopo e só exportam o que outra tela usa (a linha de série do início, o resumo das regras...).
Links que valem em qualquer tela (nome de equipe ou jogador, lance da semana, "ver todos os jogos") ficam em
`shell.js`. O `localStorage` só é usado por `js/app/store.js`, que transforma recusa do navegador em valor padrão ou
`false`. As telas de conteúdo antigo (ranking, estatísticas, prêmios, histórico e notícias em `temporada.js`) ainda
são as de antes, já com os eventos registrados na rota.

### Tema

Escuro ou claro, guardado no navegador. Sem escolha, segue o sistema. O tema é aplicado antes da primeira pintura para não piscar.

---

## 17. Save, backups e arquivo único

### O que fica no navegador

| Chave do `localStorage` | Conteúdo |
|---|---|
| `cssim-season-v1` | A temporada |
| `cssim-db-v1` | O banco (equipes e jogadores, com as edições) |
| `cssim-logos-v1` | Escudos enviados |
| `cssim-theme` | Tema |

A temporada é salva em dois formatos:

- `Z1:` seguido do JSON comprimido com LZ, entre semanas.
- `Z1P<cursor>.<versão>.<assinatura>:` seguido do snapshot comprimido do começo da semana, no meio dela.

A compressão roda num worker (`js/worker/lz-worker.js`) e o resultado é reaproveitado se o texto não mudou. Vários pedidos de save seguidos viram um só, fora do clique. No worker vai um texto por vez: um pedido que chega com ele ocupado espera, e um mais novo toma o lugar do que esperava. Antes cada pedido ia direto para o worker, e numa simulação seguida a fila juntava várias cópias da temporada na memória da aba. O worker da simulação é descartado depois de cada semestre simulado, para não guardar a memória que usou. Ao sair da página com algo pendente, o save é feito na hora. Se outra aba gravar a temporada, esta aba para de salvar e avisa, para não sobrescrever o progresso de lá com um estado mais velho.

### Backups automáticos

Antes de encerrar cada semestre, o simulador guarda uma cópia completa de todas as chaves `cssim-` no IndexedDB (fora do limite do `localStorage`). Ficam as três mais recentes, que podem ser restauradas na tela de dados. O retrato da temporada é tirado no clique, mas a compressão e a gravação do backup correm em segundo plano enquanto o semestre vira: compactar um save de 2 a 3 MB leva de 2 a 3 segundos, e a virada esperava por isso (passou de uns 2,8 s para uns 0,6 s com um save de três semestres).

### Arquivo de save

"Baixar save" junta todas as chaves `cssim-` num JSON (a temporada vai descomprimida, porque o LZ não deixa o gzip trabalhar) e grava um arquivo `.cssim` comprimido com gzip. "Carregar save" aceita `.cssim` e `.json` e substitui o que está no navegador.

### Saves antigos

Ao abrir uma temporada, `ensureWorld` roda as migrações que faltam, em ordem (`MIGRATIONS` em `season.js`; `st.sv`
guarda quantas já rodaram). Elas criam o mundo próprio e o mercado se não existirem, preenchem a pool de mapas,
convertem o VRS, levam a primeira fase para a cidade da arena, removem o sistema de personalidade, reconstroem a
carreira a partir dos prêmios, recalculam o ranking CSTV, definem a região de casa, criam os campos de estado que
faltam e dão uma receita a todo evento de antes das receitas (com o registro das fases já jogadas; ligas regionais do
calendário antigo ficam encerradas). Temporada nova já nasce com todos os campos (`STATE_FIELDS`) e com `st.sv` no
fim da lista. Depois das migrações vem a sincronização com os dados atuais, que roda em toda carga: potencial, teto de
95, mapas novos, estilos e a janela aberta. As correções de OVR por lote seguem na tela (`applyOvrFix`), porque
dependem dos lotes em `data/ovr-fix.json`. Um save de formato muito antigo (sem `v: 3`) é apagado com aviso.
`tools/migrate.test.js` carrega um save de antes das receitas (`tests/fixtures/`) e joga dois semestres.

Saves de antes do teto de 95 têm potencial e talento cortados em 95, uma vez, ao carregar (`st.devFix`). Saves de antes da evolução nova passam a usá-la direto: o potencial que havia vira o talento escondido de cada jogador, e a folga pessoal, o ambiente e a estimativa dos olheiros são criados no primeiro uso.

### Arquivo único

`node tools/build-single.js` gera `dist/simulador.html`: um HTML só, com CSS, scripts, dados e escudos embutidos, que abre direto do disco. Ele não usa workers (simula na tela) e serve de backup offline.

---

## 18. Testes e ferramentas

### Na linha de comando

`npm test` roda no Node.js, em sequência:

| Script | O que confere |
|---|---|
| `tools/smoke.js` | Um semestre inteiro sem erro, com campeões e matérias |
| `tools/replay.js` | Jogar a partir do snapshot do começo da semana dá o mesmo estado que jogar direto |
| `tools/golden.js` | Dois semestres em três sementes dão exatamente os resultados guardados em `tests/golden/` |
| `tools/simrun.test.js` | A lógica do worker dá o mesmo estado que avançar semana a semana, inclusive retomando no meio |
| `tools/formats.test.js` | O modelo de exibição cobre cada série de cada torneio uma vez, com fases nomeadas |
| `tools/gm.test.js` | Regras do mercado, do modo gestor, dos prêmios, do dinheiro e dos formatos |
| `tools/migrate.test.js` | Save de antes das receitas (semana 5) carrega, fecha o semestre com Major e joga o seguinte, com toda série na tela |
| `tools/rules.test.js` | Receitas e validação; quatro semestres com regras fora do padrão (MR9 e MR15, pools de 5 e 9 mapas, todas as receitas, calendário reduzido, mundo alterado): campeões, placares no MR certo, reconstrução do box score e tela de chaves |

`node tools/golden.js --record` regrava as referências. Só deve ser usado quando uma mudança de regra é intencional.

`tools/world.js` monta o banco a partir de `data/` igual à interface, para os scripts. `tools/bench.js` mede o tempo de um semestre. `tools/rating3.js` regenera as tabelas do Rating 3.0. `tools/evolucao.js` mede a evolução dos jogadores contra as metas. `tools/rank-study/` grava saves longos e compara métodos de ranking contra a força real simulada. `tools/calibrate.js` mede a consistência das equipes contra o cenário real (abaixo).

### Calibragem da consistência

`node tools/calibrate.js [--anos 5] [--sementes 1,2,3] [--tune '{"skill":0.2}']` joga várias temporadas e compara com metas tiradas do cenário real. `--tune` troca constantes do motor só nessa execução. Uma semente de 5 anos leva uns 40 segundos.

| Métrica | Meta | Referência real |
|---|---|---|
| Campeões distintos por ano (16 eventos de tier 1 e Major) | 7 a 10 | 9 em 17 eventos grandes de 2018; 11 em 24 em 2025 |
| Fatia de títulos do maior campeão do ano | 28% a 40% | 25-30% em anos abertos; Vitality 9 de 24 em 2025 |
| Maior fatia de um ano | 44% a 70% | Liquid 8 de 14 eventos jogados em 2019 |
| Maior sequência de top-4 | 9 a 19 | recorde 19: Astralis e Vitality 2025 |
| Maior sequência de títulos | 3 a 7 | 6 seguidos de Astralis e Liquid; 7 da Vitality em 2025 |
| Melhor elenco: top-4 no semestre seguinte | 55% a 85% | |
| Top 5 elencos: titulares mantidos por semestre | 4,3 a 4,8 | uma troca por ano |
| Viradas (líder por 2, 4 e 6 no intervalo) e prorrogação | 66%, 80%, 90% e 12%, com folga de 2 a 4 pontos | 30.712 mapas profissionais (seção 3) |

`--dominio` joga um ano com a Vitality normal e outro com +4 em todos os atributos dela (uns 4 de OVR acima da segunda). Metas: o #1 comum ganha até 35% dos títulos; o time superior ganha de 40% a 65% e fica no top-4 em 80% ou mais.

Com `skill` 0,2, quatro sementes de 5 anos ficam dentro de todas as metas menos uma: campeões distintos dá 6,6 por ano, um pouco fechado. O teste de domínio passa (33%; 48% e 81%). Os resultados variam bastante de semente para semente: compare valores com pelo menos quatro sementes. O Major real teve 16 campeões diferentes em 24 edições (2013 a 2026); a temporada simulada fica entre 8 e 15 em 20.

A evolução dos jogadores não deixa o cenário mais caótico com os anos: em 10 anos, os campeões distintos por ano ficam entre 6,7 e 9 sem tendência, e o OVR do melhor elenco cai uns 1,5 nos dois primeiros anos (as estrelas reais envelhecem) e depois estabiliza.

### No navegador

`python3 tools/e2e/all.py` roda os testes de navegador com Playwright e o Chrome (`/usr/bin/google-chrome` ou a variável `CHROME`): todas as telas, save, worker, chaves, consistência de resultados, botão de torneio, escudos e ferramentas. `python3 tools/e2e/shots.py` gera as capturas de `docs/shots/` em 1360 e 400 px nos dois temas.

`python3 tools/e2e/varredura.py` não aprova nem reprova: passa por todas as telas (e pelas abas do detalhe de série) em 390 e 1360 px e lista erros no console, página mais larga que a tela e texto vazado (`undefined`, `NaN`, marcações `[[t:...]]` e decimal com ponto).

No `gm.test.js`, `ONLY=trecho node tools/gm.test.js` roda só os testes com esse trecho no nome.

---

## 19. Limites conhecidos

- O simulador não conhece a carreira real dos jogadores antes do primeiro ano. Isso afeta a revelação do ano e o hall da fama, que usam aproximações (seções 13 e 14).
- Funções, níveis e atributos dos jogadores reais são estimativas e podem ser editados.
- O código de temporada ainda tem formatos que o calendário atual não usa: ligas regionais em todos contra todos e convites de eventos fora dos blocos. Eles não aparecem numa temporada nova.
- O ranking CSTV é só de exibição; o VRS decide convites e seeds, e o ELO interno decide a força em jogo.
- O VRS segue a lógica do código publicado pela Valve, mas com a premiação e os resultados do simulador. Os números não batem com o VRS real depois da primeira semana.
- Os torneios e as séries de um semestre só ficam disponíveis enquanto ele dura. Depois da virada sobra o resumo do semestre: campeões, ranking, melhores jogadores e elencos.
- Cenário franquia: equipes que o mercado cria ou reativa no meio da temporada ficam sem liga (`t.lg`). Elas não jogam liga nem VPC e escapam do teto e do limite de imports. As outras pendências medidas estão em [FRANQUIA.md](FRANQUIA.md#o-que-as-medições-mostram).
