# Rework econômico: desenho das camadas 2 a 5

Data: 2026-12-27. Base: commit d0827d6. Só desenho: nenhum código do jogo muda com este documento.

Metas do usuário:

- Franquia: equilíbrio dentro de cada liga.
- Cenários "atual" e "do zero": mobilidade realista. Dinastias podem existir, mas dinheiro e talento circulam.
- O golden pode ser regravado ao fim de cada camada, depois de ver a medição.

A camada 1 (medição em todos os modos, task 21) é feita em paralelo. As metas de cada camada usam as métricas dela e
comparam com `tools/medir-equilibrio.base.json`.

## 0. Resumo

Hoje o preço de um jogador depende de quem paga. O salário oferecido sobe com a posição do time no ranking
(`market.js:139-144`), e a vontade do jogador também (`market.js:1084-1087`). O topo paga até 3,5 vezes o fundo pelo
mesmo jogador e ainda é o destino preferido. O caixa quase não limita ninguém: sobra dinheiro no fundo, que não
consegue gastar.

O rework separa três coisas que hoje andam juntas:

1. Quanto o jogador vale (salário justo, pelo jogador e pelo mercado da região).
2. Quanto o time pode pagar (teto da oferta, pelo orçamento real).
3. Para onde o jogador quer ir (salário, papel, chance de título, idioma, momento).

Depois disso, receitas e custos passam a vir de audiência e resultado, com teto por região (camada 4). Por fim, cada
modo ganha só os ajustes que a meta dele pede (camada 5).

## 1. Ponto de partida

### 1.1 O que já foi medido

Franquia (task 20, `task-20-medicao.md`, seeds 3, 7 e 11, 10 anos):

| métrica | valor |
|---|---:|
| força top 3 menos fundo 3 (teamOvr) | 7,5 |
| top 3 vence o fundo 3 nas séries MD1 | 78% |
| fundo 3 do ano N no top 3 em N+2 | 22% |
| folha/teto do top 3 | 88% |
| folha/teto do fundo 3 | 49% |
| folha/teto mínima | 35% |
| caixa do fundo 3 no ano 10 | 5,5 mi (24 tetos) |
| Gini dos títulos da liga | 0,62 |

### 1.2 Sondas dos modos abertos

Uma sonda simples (seed 3, sem commit), com os times ordenados pelo patrocínio como aproximação do ranking. Os números
da task 21 substituem estes quando saírem. "razão" é o salário pago dividido pela base de `salaryFor` só pelo OVR
(`9.000 × e^((OVR − 65) × 0,105)`).

Cenário atual, 2027 a 2032:

| | início | ano 5 |
|---|---:|---:|
| caixa top 5 | 3,7 mi | 10,2 mi |
| caixa 11º a 20º | 2,9 mi | 3,6 mi |
| caixa 21º a 40º | 1,9 mi | 3,6 mi |
| folha top 5 | 677 mil | 876 mil |
| folha 21º a 40º | 218 mil | 248 mil |
| razão top 5 | 1,36 | 2,03 |
| razão 21º a 40º | 1,16 | 1,18 |
| folha global por semestre | 19,7 mi | 22,2 mi |

Cenário do zero, 2002 a 2011:

| | 2002 | 2006 | 2011 |
|---|---:|---:|---:|
| caixa top 5 | 1,9 mi | 2,5 mi | 6,2 mi |
| caixa 21º a 40º | 0,36 mi | 0,80 mi | 1,56 mi |
| razão top 5 | 1,10 | 1,27 | 1,57 |
| razão 21º a 40º | 0,83 | 0,97 | 1,05 |
| times com caixa negativo | 2 de 43 | 7 de 78 | 2 de 93 |
| folha global por semestre | 2,7 mi | 7,2 mi | 13,6 mi |

Patrocínio médio por região no início do atual: Europa 684 mil, Américas 467 mil, Ásia 251 mil (média do mundo 546 mil).
OVR dos titulares no início: p90 84, mediana 77, p10 70, máximo 96.

### 1.3 Leitura

- O topo paga cada vez mais acima da base (1,36 para 2,03 em 5 anos), o fundo não. A diferença é o fator de porte.
- O caixa do topo cresce sem limite no atual (3,7 para 10,2 mi). O do fundo cresce também e fica parado.
- No zero, o mesmo padrão aparece mais tarde, quando o dinheiro da região cresce.

## 2. Camada 2: salário e oferta (todos os modos)

### 2.1 Hoje

- `salaryFor` (`market.js:139-144`): `9.000 × e^((OVR − 65) × 0,105) × tier × fin`.
  - `tier = 0,6 + 0,9 × rankPct` (`market.js:141`). O 1º do ranking paga 1,5; o último, 0,6.
  - `fin = caixa / targetBudget`, entre 0,85 e 1,2 (`market.js:142`). `targetBudget` também cresce com `pct²` (`market.js:145`).
  - O mesmo jogador de OVR 90 custa 225 mil no 1º com caixa cheio e 64 mil no último com pouco caixa.
- O salário não olha idade, potencial, forma nem a região. Só o OVR e o time.
- Quem paga é sempre `salaryFor`: contratação (`market.js:1054`), contratos iniciais (`market.js:950`), renovação
  (`market.js:1487`), modo gestor (`market.js:422`, `market.js:432`), teto da franquia (`market.js:1008`) e a moral, que
  compara o salário com o "justo" do time atual (`market.js:1805`).
- O limite de gasto é só a taxa de transferência: `spendable = min(t.tb, caixa livre)` (`market.js:165-167`). A IA
  confere taxa mais salário até o fim do semestre (`market.js:1297-1298`). Não existe teto de folha fora da franquia.
- `t.tb` é 45% a 75% do caixa livre pela ambição (`market.js:2273`, `ambOf` em `market.js:2236`).
- O valor de mercado também muda com a posição de quem vende: `0,7 + 0,5 × pct` (`market.js:132-133`).

### 2.2 Novo modelo

#### Salário justo (`fairSalary`)

Depende só do jogador e do mercado dele.

```
ovrEf  = OVR + 0,3 × potW(idade) × max(0, pa − OVR)
justo  = K × e^((ovrEf − 65) × 0,105) × idadeK × regK × formaK × (1 + tituloK)
```

Números iniciais:

| fator | valor |
|---|---|
| K | 10.000 (calibrar para a folha global inicial do atual ficar a ±5% de 19,7 mi) |
| potW | o de `value` (`market.js:124`): 0,5 até 20 anos, 0,35 até 23, 0,15 até 26, 0,05 depois |
| idadeK | até 20: 0,8; 21 a 23: 0,9; 24 a 29: 1,0; 30 e 31: 0,95; 32 e 33: 0,85; 34+: 0,75 |
| formaK | com 10 mapas ou mais: `1 + (rating ajustado − 1) × 0,6`, entre 0,85 e 1,2 (rating de `seasonRating`, `market.js:110`) |
| tituloK | +0,06 por título de tier 1 ou Major nos 2 últimos semestres, até +0,18 (camada 4 usa isto) |
| regK | mercado da região, abaixo |

Base de K × e^(...) com K = 10.000: OVR 70: 16,9 mil; 77: 35,2 mil; 84: 73,5 mil; 90: 138,6 mil; 95: 233 mil.

Mercado da região (`regK`), recalculado na abertura da janela e guardado em `st.mkt.regK`, andando 20% por semestre:

- Atual: `raiz(patrocínio médio da região / patrocínio médio do mundo)`, entre 0,65 e 1,25. No início: Europa 1,12,
  Américas 0,92, Ásia 0,68.
- Zero: `raiz(zMoney da região / média de zMoney ponderada pelas equipes)`, entre 0,65 e 1,25. `zMoney` em `market.js:151-154`.
  É relativo, para não mudar o nível geral dos salários de 2001.
- Franquia: `raiz(capOf(liga) / média dos tetos)`, entre 0,65 e 1,25. Com o fator de dinheiro entre 0,6 e 1,6
  (`league.js:249-252`), vai de 0,74 a 1,2.

#### Teto da oferta (`offerRoom`)

Quanto o time pode ter de folha por semestre, pelo orçamento real:

```
receita prevista R = patrocínio + cota da liga (franquia com vaga) + 0,5 × média do prêmio da org nos 2 últimos semestres
margem          = R − custos fixos (opsOf)
folhaMax        = max(folha atual, margem × A + max(0, caixa livre) / H)
A               = 0,9 + 1,5 × (ambição − 0,45)        (0,9 a 1,35)
H               = 6 semestres (projeto supertime: 3)
espaço(c)       = folhaMax − (folha − salário de quem sai)
```

`folhaMax` nunca é menor que a folha atual: o teto da oferta não obriga ninguém a cortar. Quem corta é a dívida, como hoje.

Exemplo com os números da sonda do atual (ambição 0,6, A = 1,125):

| time | patrocínio | custos (opsOf de hoje) | prêmio | caixa livre | folhaMax | folha hoje |
|---|---:|---:|---:|---:|---:|---:|
| top 5 | 1,46 mi | 0,66 mi | 0,35 mi | 7,4 mi | 2,3 mi | 0,88 mi |
| 11º a 20º | 0,98 mi | 0,49 mi | 0,05 mi | 3,6 mi | 1,2 mi | 0,37 mi |
| 21º a 40º | 0,66 mi | 0,28 mi | 0 | 3,0 mi | 0,9 mi | 0,25 mi |

O prêmio do top 5 é estimado pela task 20 (733 mil por ano para o top 3, seção 5).

Quase todo mundo tem espaço. O que muda é que o espaço passa a ser o limite da oferta, e a posição não muda o preço.

#### Oferta

```
urgência = clamp(ganho / 0,08, 0, 1) × (0,5 + 0,5 × min(pressão, 1,5) / 1,5)    (vaga aberta: 1)
prêmio   = 0,10 + 0,25 × urgência                          (até Pmax = 0,35)
oferta   = min(arred500(justo × (1 + prêmio)), espaço(c))
```

- Com `espaço(c) < 0,9 × justo`, o candidato sai da lista (como `fee > cap` em `market.js:1297`).
- A taxa continua limitada por `spendable` (`market.js:1297-1298`). Taxa e salário são conferidos juntos.
- Renovação: `justo × (1 + 0,05 × fase vencedora)`, limitada por `espaço`. A exceção da franquia (`RENEW_UP`,
  `market.js:1015-1016`) continua.
- Modo gestor: `playerTerms` (`market.js:431-442`) usa `justo` como base. O gestor vê o justo e o próprio espaço.

#### O que sai

- `tier` e `fin` de `salaryFor` (`market.js:141-142`).
- `salaryFor(st, db, p, team, pct)` vira `offerFor(...)`, que chama `fairSalary` e `offerRoom`. Os 21 pontos de chamada
  em `market.js` passam a usar uma das duas, conforme o caso: o "quanto custa" (teto, moral, gestor) usa `fairSalary`; o
  "quanto oferece" (contratação, renovação) usa `offerFor`.
- A moral (`market.js:1805`) compara o salário com o justo gravado na assinatura (`p.ct.fair`). Contrato sem `p.ct.fair`
  (save antigo) não mexe na moral pelo salário até renovar.
- O valor de mercado (`market.js:133`) suaviza o peso da posição de quem vende: de `0,7 + 0,5 × pct` para
  `0,85 + 0,25 × pct`. A taxa ainda sobe por contrato longo (`market.js:1347`) e por time vencedor (`market.js:1381-1382`).

### 2.3 Por modo

| modo | o que muda |
|---|---|
| atual | `regK` pelo patrocínio da região. Sem teto de folha. |
| zero | `regK` relativo ao `zMoney`. Salários de 2001 continuam baixos porque o OVR é baixo, não por um fator novo. |
| franquia | `regK` pelo teto da liga. O teto e o piso (`league.js:202-210`) continuam. Oferta acima do teto não existe. |

### 2.4 Riscos

- Deflação: sem o `tier`, o topo paga menos e a folha global cai. K = 10.000 e o prêmio médio de 0,1 a 0,35 compensam.
  Calibrar K antes de regravar o golden.
- Moral: jogadores do fundo hoje ganham 0,6 do "justo antigo". Sem `p.ct.fair` eles não ficam infelizes de uma vez.
- Interação com a camada 3: `acceptP` usa o aumento de salário (`market.js:1086`). Com o salário igual em todo time, o
  aumento deixa de favorecer o topo já nesta camada, antes da decisão nova. Isso é esperado.

### 2.5 Como medir

Métricas da task 21:

- Salário pago / salário justo por faixa de rankPct de quem contratou: hoje sobe com o rankPct (1,18 a 2,03 no atual).
  Meta: razão entre a faixa 0,8-1 e a faixa 0-0,2 de no máximo 1,15.
- Inflação: folha global por ano. Meta: no ano 1 a ±5% da linha de base; depois, crescer no máximo 4% ao ano acima do
  crescimento do OVR médio.
- Franquia: folha/teto do fundo 3 sobe de 49% para pelo menos 60% só com esta camada.

### 2.6 Testes

- `fairSalary` cresce com o OVR, não depende do time e cai com a idade a partir de 30.
- Dois times de rankPct 0 e 1 recebem o mesmo `fairSalary` para o mesmo jogador.
- `offerFor` nunca passa de `espaço(c)` e nunca é menor que 0,9 × justo (sem espaço, não há oferta).
- `folhaMax` nunca é menor que a folha atual.
- Franquia: `capFits` recusa oferta acima do teto, como hoje (`tools/franquia.test.js`).
- Modo gestor: `playerTerms` usa o justo (`tools/gm.test.js`).
- Save antigo sem `p.ct.fair` carrega e não muda a moral pelo salário (`tools/migrate.test.js` com
  `tests/fixtures/save-antes-das-receitas.json.gz`).

## 3. Camada 3: decisão do jogador

### 3.1 Hoje

`acceptP` (`market.js:1082-1104`):

- Parte de 0,55 e soma `1,3 × (pct do destino − pct atual)` (`market.js:1087`). Ir do último para o 1º soma 1,3.
- Soma metade do aumento de salário, que hoje já carrega o `tier` do destino (`market.js:1085-1087`). A posição conta duas vezes.
- Titular não troca por time do mesmo nível: −0,2 com diferença de pct abaixo de 0,15 (`market.js:1088`).
- Continente −0,18 − 0,25 × fechamento; idioma −0,1 − 0,2 × fechamento (`market.js:1091-1092`).
- Livre +0,2, banco +0,25, pediu para sair +0,2, chegou há pouco −0,2, time vencedor −0,25 × fase (`market.js:1089-1097`).
- Seletividade: o jogador recusa time com titulares 6 pontos ou mais abaixo dele (`levelGap` e `levelTol`,
  `market.js:1070-1077`), mas o top 20% do ranking nunca é recusado (`market.js:1078`).
- Não existe papel (vai ser titular?) nem chance de título. A posição no ranking global faz o papel dos dois.
- Renovação: `renewP` (`market.js:1462-1468`) soma `0,45 × pct` do time e metade do aumento.

### 3.2 Novo modelo

A chance de aceitar compara o destino com ficar onde está. Cada termo tem um peso.

```
aceitar = clamp(0,50 + ΔU + extras, 0,04, 0,97)
ΔU = 1,0 × ln(oferta / salárioRef)
   + 0,30 × (papel no destino − papel atual)
   + wT × (título no destino − título atual)
   + idioma e região
   + momento
```

| termo | definição e números iniciais |
|---|---|
| salárioRef | salário atual (com contrato); 0,85 × justo (livre); 0,7 × justo (banco) |
| papel | 1 titular garantido; 0,5 titular sob risco (seria o pior dos 5 por `evalFor`); 0 banco |
| título | `clamp((8 − posição + 1) / 8, 0, 1)²`, posição = lugar do time pela força (teamOvr com o jogador) na região (abertos) ou na liga (franquia). 1º: 1; 2º: 0,77; 4º: 0,39; 8º: 0,02 |
| wT | 0,35; × 1,5 com OVR 85+; × 1,3 de 27 a 31 anos; × 0,7 até 21 anos |
| idioma e região | os de hoje (`market.js:1091-1092`); +0,10 para org do país do jogador |
| momento | os extras de hoje: livre +0,2, banco +0,25, pediu para sair +0,2, chegou há pouco −0,2, time atual vencedor −0,25 × fase |
| jovem | até 22 anos, o peso do papel vai a 0,45 (quer jogar) |
| veterano | 30+ anos, o peso do salário vai a 1,2 (último contrato grande) |

Sai `1,3 × (pct destino − pct atual)` e sai o −0,2 do "mesmo nível": a chance de título faz os dois.

A seletividade continua, mas a exceção deixa de ser o top 20% do ranking e passa a ser título no destino de 0,5 ou mais.

Exemplos (cenário atual, OVR 90, 28 anos, wT = 0,35 × 1,5 × 1,3 = 0,68):

| caso | salário | título | outros | aceitar |
|---|---:|---:|---:|---:|
| estrela do 1º, time vencedor, oferta do 4º com +20% | +0,18 | −0,42 | −0,25 | 0,04 |
| estrela do 1º, sem fase vencedora, oferta do 4º com +35% | +0,30 | −0,42 | 0 | 0,38 |
| estrela do 4º, oferta do 1º com +35% | +0,30 | +0,42 | 0 | 0,97 |
| livre OVR 77, oferta do 10º pelo justo | +0,16 | 0 | +0,5 | 0,97 |

Isso deixa a dinastia segurar o elenco enquanto vence, e abre a porta quando a fase acaba. Hoje, com +1,3 por pct, o
1º quase sempre leva o que quer.

Renovação (`renewP` novo):

```
renovar = clamp(0,55 + 1,0 × ln(oferta / justo) + wT × (título atual − 0,4) + 0,2 × fase + 0,05 × min(4, semestres no time), 0,05, 0,97)
```

O desconto de quem fica na franquia (`market.js:1500-1503`) continua.

Custo: `título` precisa da força do time depois da troca. Uma lista de teamOvr por região ou liga é montada uma vez por
semana (já existe a ordem `paper` em `updatePressure`, `market.js:1423-1424`), e a troca é estimada pela diferença de
OVR dividida por 5, sem recalcular `teamOvr` para cada candidato.

### 3.3 Por modo

| modo | o que muda |
|---|---|
| atual | título pela região grande (`bigOf`). |
| zero | igual. O fechamento do mercado (`openAvg`, `market.js:274`) e `starMove` (`market.js:271`) continuam. |
| franquia | título pela liga. O limite de 2 imports (`league.js:150-155`) continua antes da decisão. |

### 3.4 Riscos

- Topo perde estrelas rápido demais: wT baixo demais. Medir a rotatividade do top 10 antes de regravar.
- Ninguém sai do topo: wT alto demais. Medir anos consecutivos no top 5.
- Desempenho: `acceptP` roda para cada candidato da busca (`market.js:1300`), que percorre todos os jogadores
  (`market.js:1265`). Medir com `tools/bench.js`; meta: no máximo 10% mais lento.

### 3.5 Como medir

- Para onde vão as estrelas (top 30): hoje a maioria vai para rankPct maior. Meta nos abertos: entre 45% e 65% para
  maior; pelo menos 15% para menor.
- Rotatividade do top 10 mundial ano a ano: de 3 a 5 saídas por ano.
- Anos consecutivos no top 5: o máximo de pelo menos 3 anos em pelo menos 1 seed (dinastia possível) e a média de no
  máximo 2,5.

### 3.6 Testes

- `acceptP` cresce com a oferta, com o papel e com a chance de título.
- Com tudo igual e só o rankPct diferente, a chance é a mesma.
- Estrela de time vencedor recusa oferta de time mais fraco com +20%; aceita do mais forte.
- Jovem pesa mais o papel; veterano pesa mais o salário.
- Seletividade: time fraco demais continua recusado; a exceção é a chance de título.
- `renewP` sobe com a oferta e com a fase vencedora; o desconto da franquia segue monótono (teste da task 16).

## 4. Camada 4: receitas e custos

### 4.1 Hoje

- Patrocínio: `150.000 + 1.300.000 × pct²`; no zero, `zMoney × (200.000 + 900.000 × pct)` (`market.js:157`).
  Anda 35% por janela até o alvo (`market.js:2252-2253`). Depende só do ranking de hoje.
- Custos fixos: `60.000 + 600.000 × pct²`; no zero, `zMoney × (50.000 + 450.000 × pct²)` (`market.js:158`).
- Excesso: 10% do caixa acima de 2 × `targetBudget` vira estrutura por semestre (`market.js:1534`).
- Caixa semanal: `(patrocínio − custos − excesso − folha) / 26` (`market.js:1535`).
- Prêmio: 25% fica com a org (`market.js:45`, `market.js:1618-1621`); stickers no Major (`market.js:46-47`).
- Eventos de org: patrocinador novo, grupo de investimento de 1,5 a 4 mi, supertime de 6 a 10 mi (`market.js:2255-2271`).
- Desgaste da org no topo (`orgWear`, `market.js:2688-2709`) e dívida (`debtWindow`, `market.js:2517-2531`).
- Não existe audiência. O patrocínio esquece o passado em 2 ou 3 janelas e não tem teto por região: um líder asiático
  recebe o mesmo que um europeu.

### 4.2 Novo modelo

#### Audiência (`t.fans`, de 0 a 1)

Na abertura da janela, antes do patrocínio:

```
resultado = 0,65 × pctReg + 0,35 × fase vencedora (markHot, market.js:1443)
fans      = fans + 0,25 × (resultado − fans)   se o resultado subiu
fans      = fans + 0,15 × (resultado − fans)   se caiu (torcida sai devagar)
piso      = 0,35 para marca conhecida (t.big)
início    = pctReg²
```

`pctReg` é a posição na região (abertos) ou na liga (franquia), de 0 a 1.

#### Patrocínio

```
alvo do patrocínio = P_reg × (0,12 + 0,88 × fans)
```

| modo | P_reg (por semestre) |
|---|---|
| atual | Europa 1,5 mi; Américas 1,5 mi; Ásia 0,9 mi |
| zero | 1,1 mi × zMoney da região (0,55 a 1,32 mi) |
| franquia | 2,0 × teto da liga (anda com o fator de dinheiro) |

Com `fans = pct²`, o 1º europeu começa com 1,5 mi (hoje 1,45 mi), o do meio com 0,51 mi (hoje 0,48 mi) e o último com
0,18 mi (hoje 0,15 mi). O total de partida fica perto do de hoje; calibrar P_reg para ±5% de 48 mi por semestre no atual.
O patrocínio continua andando 35% por janela até o alvo, e os eventos de org continuam.

#### Custos fixos pelo porte

```
custos = 40.000 + 0,32 × patrocínio + 0,08 × folha        (zero: os 40 mil × zMoney)
```

1º europeu: 40 mil + 480 mil + 70 mil = 590 mil (hoje 660 mil). Meio: 40 + 163 + 30 = 233 mil (hoje 210 mil).
Último: 40 + 58 + 18 = 116 mil (hoje 60 mil). A estrutura cresce com o tamanho da org, não com o quadrado do ranking.

#### Topo caro de manter

- `tituloK` (camada 2): cada título soma 6% ao justo de quem ganhou, até 18%. Renovar um elenco campeão custa mais.
- A parte de 0,08 × folha nos custos (staff, analistas, encargos).
- A camada 3 já faz o rival oferecer mais quando a fase do campeão acaba.

#### Retirada do dono (no lugar do excesso)

O excesso de 10% (`market.js:1534`) sai. No lugar, na abertura da janela:

```
retirada = 0,10 × max(0, caixa − 4 × (folha + custos))       ledger "Retirada do dono"
```

1º europeu com 8 mi de caixa e 1,47 mi de folha mais custos: 4 × 1,47 = 5,9 mi, retirada de 210 mil. Dinheiro parado sai do
jogo devagar, e quem gasta na folha (camada 2) não perde nada.

#### O que continua

Prêmios, stickers, viagens, bootcamp, eventos de org, dívida, venda forçada, `orgWear` e `takeOver` continuam como hoje.
`targetBudget` (`market.js:145`) continua para o caixa inicial, o aporte de quem compra a vaga (`market.js:2578`) e a
seleção da busca (`market.js:1326`).

### 4.3 Por modo

| modo | o que muda |
|---|---|
| atual | P_reg por região grande. A Ásia passa a ter teto menor. |
| zero | P_reg segue o `zMoney`. A audiência começa baixa em 2001 e cresce com os resultados. |
| franquia | P_reg pelo teto da liga. `pctReg` pela tabela da liga. |

### 4.4 Riscos

- Orgs falindo: com a audiência caindo, a receita cai e contratos longos ficam caros. `folhaMax` usa a receita prevista,
  e a dívida já força a venda (`market.js:2528-2529`). Meta: no máximo 5% dos times com caixa negativo por semestre
  (no zero, a linha de base é de 2 a 9 times, ver 1.2).
- Bola de neve: a audiência dá inércia ao topo. O piso de `0,12 × P_reg` e a subida mais rápida que a descida protegem
  quem sobe. Medir o caixa top 5 / 11º a 20º: hoje 2,8 no atual (10,2 / 3,6 mi).
- Ásia: com P_reg 0,9 mi, os times asiáticos ficam mais pobres que hoje. Ver decisão aberta 4.

### 4.5 Como medir

- Patrocínio e caixa do top 5 contra 11º a 20º por ano: razão de caixa entre 1,5 e 2,5 no ano 10.
- Fluxo do top 3 contra fundo 3 (task 20, seção 5): o "resto" passa a ser custos mais retirada, e ambos aparecem no ledger.
- Orgs que fecham por ano e times com caixa negativo: no máximo a linha de base mais 1 por ano.

### 4.6 Testes

- Audiência sobe mais rápido do que cai; fica entre 0 e 1; respeita o piso de marca conhecida.
- Patrocínio nunca passa de P_reg; dois times com a mesma audiência em regiões diferentes recebem P_reg diferentes.
- Custos crescem com o patrocínio e com a folha.
- Retirada só acontece acima de 4 vezes os custos do semestre; nunca deixa o caixa abaixo disso.
- Save antigo sem `t.fans` ganha `pctReg²` na primeira janela.

## 5. Camada 5: ajustes por modo

### 5.1 Hoje

- Franquia: teto `cap0 × k` (`league.js:202-205`), piso `med0 × k / 2` (`league.js:206-210`), multa igual ao que faltou
  para o piso (`market.js:2249-2250`), cota de 40% do teto (`market.js:2248`).
- Prêmio da liga: 300 mil × k na fase de liga, 100 mil × k na copa e 300 mil × k nos Finals (`league.js:312`,
  `league.js:321-326`), divididos pela tabela de colocação (`season.js:1421-1430`, 40% para o 1º em `rules.js:22`).
- Abertos: sem teto, sem piso. O que tira o topo do lugar é o desgaste da org (`market.js:2688-2709`), a saciedade
  (`satOf`, `market.js:2671`) e a renovação do circuito (`market.js:2711`).

### 5.2 Franquia: equilíbrio

#### Piso real

```
piso       = 0,70 × teto da liga (hoje cerca de 0,3 a 0,5 do teto)
multa      = faltou × min(3, 1 + 0,5 × n)       n = semestres seguidos abaixo do piso antes deste
destino    = a multa vai para as franquias da liga que cumpriram o piso, em partes iguais
```

1º semestre abaixo: paga o que faltou. 2º seguido: 1,5 vez. 3º: 2 vezes. 5º em diante: 3 vezes.

Para o piso não ficar só como multa, a IA recebe pressão para gastar quando a folha estiver abaixo de 0,85 × piso na
abertura da janela (`t.floorNeed`):

- `tryUpgrade` com +0,15 de chance e limiar de ganho −0,03 (`market.js:1217-1250`, `market.js:1556`).
- Prêmio máximo da oferta Pmax sobe de 0,35 para 0,5. Com o peso 1,0 do salário (camada 3), +50% soma 0,41, o que
  compensa a diferença de título entre o 1º e o 4º da liga (0,42 com wT 0,68).
- Renovação pelo justo × 1,1.

#### Divisão de receita

- Prêmio da fase de liga: 50% em partes iguais entre as franquias, 50% pela tabela de hoje. Copa e Finals seguem iguais.
- Fundo da liga: 25% do patrocínio de cada franquia vai para um fundo dividido em partes iguais na janela (ledger
  "Fundo da liga"). Com a medição da task 20 (927 mil e 533 mil por semestre no top 3 e fundo 3), e uma média da liga de
  cerca de 730 mil, o top 3 perde cerca de 50 mil e o fundo 3 ganha cerca de 50 mil por semestre.
- A cota de 40% do teto continua.

#### O que continua

Teto, `capGrand`, exceção de renovação, limite de imports, venda da vaga por 1,5 vez o teto (`league.js:514`) e Ascend
sem piso nem cota.

### 5.3 Atual e zero: mobilidade

- Sem teto, sem piso, sem taxa. Nenhuma trava nova.
- A mobilidade vem das camadas 2 a 4: preço igual para todos, decisão por título e papel, receita com teto por região,
  dinheiro parado saindo.
- `orgWear` continua, mas é revisto depois da medição da camada 4: se a rotatividade do top 10 passar da meta, a chance
  dele cai (`WEAR_STEP` de 0,04 para 0,03, `market.js:2687`).

### 5.4 Riscos

- Franquia: com o piso de 70%, times fracos pagam caro por jogadores médios e afundam no caixa. Hoje o fundo 3 tem
  5,5 mi no ano 10; a multa crescente só pesa para quem não gasta.
- Franquia: o fundo da liga tira dinheiro do topo da EPL e da VLCS, que alimentam o coeficiente. Medir os títulos
  internacionais por liga antes de regravar.
- Abertos: sem trava, uma dinastia pode durar mais que hoje se a camada 3 for fraca. A meta de anos consecutivos no top 5
  pega isso.

### 5.5 Como medir

Franquia (métricas da task 20 e 21):

| métrica | hoje | meta |
|---|---:|---:|
| força top 3 menos fundo 3 | 7,5 | até 5,0 |
| top 3 vence o fundo 3 (MD1) | 78% | 65% a 72% |
| fundo 3 do ano N no top 3 em N+2 | 22% | pelo menos 30% |
| folha/teto mínima | 35% | pelo menos 70% (menos quem paga multa) |
| folha/teto do fundo 3 | 49% | pelo menos 75% |
| campeões distintos por liga em 10 anos | 6,5 | pelo menos 7 |
| Gini dos títulos da liga | 0,62 | até 0,50 |

Atual e zero:

| métrica | meta |
|---|---|
| salário pago / justo, faixa 0,8-1 contra 0-0,2 | até 1,15 |
| estrelas do top 30 que vão para rankPct maior | 45% a 65% |
| rotatividade do top 10 por ano | 3 a 5 saídas |
| anos seguidos no top 5 | máximo de 3 ou mais em pelo menos 1 seed; média até 2,5 |
| campeões distintos de Major em 10 anos | pelo menos a linha de base |
| times de fora do top 20 ao top 5 em 3 anos | pelo menos a linha de base mais 1 |
| caixa top 5 / 11º a 20º no ano 10 | 1,5 a 2,5 |
| times com caixa negativo | até 5% por semestre |
| zero, 2001 a 2005: fatia dos 2 maiores campeões | 37% a 57% (faixa de hoje, CENARIO.md) |

### 5.6 Testes

- Piso de 70% e multa crescente (1; 1,5; 2; até 3) com `n` zerando quando o time cumpre o piso.
- A multa vai só para quem cumpriu o piso; a soma distribuída é igual à soma das multas.
- Fundo da liga: a soma entra e sai igual; cada franquia recebe a mesma parte.
- Prêmio da fase de liga: metade igual, metade pela tabela; soma igual ao prêmio.
- `t.floorNeed` liga a pressão de gasto e Pmax de 0,5 só na franquia.
- Abertos: nenhum teto, piso, multa ou fundo é aplicado (`tools/scene.test.js` e `tools/golden.js`).

## 6. Riscos transversais

### 6.1 Inflação

- O justo não depende de ofertas: só do OVR, idade, forma, títulos e região. A inflação vem só de prêmio de oferta
  (até 35%, ou 50% abaixo do piso) e de `tituloK` (até 18%).
- `regK` é relativo à média do mundo, então não infla com o tempo.
- Meta: folha global no máximo 4% ao ano acima do OVR médio. Se passar, baixar a parte fixa do prêmio de 0,10 para 0,05.

### 6.2 Orgs falindo

- `folhaMax` usa receita prevista e só 1/6 do caixa por semestre.
- A dívida continua: 2 semestres no vermelho vende o titular mais valioso, 4 vendem a vaga (`market.js:2528-2529`).
- Meta: até 5% dos times com caixa negativo por semestre; orgs que fecham por ano até a linha de base mais 1.

### 6.3 Saves antigos

- `migrate` (`season.js:227`) ganha um passo por camada, com o campo novo só quando falta:
  - camada 2: `st.mkt.regK` calculado na primeira janela; contratos sem `p.ct.fair` ficam como estão até acabar e não
    mexem na moral pelo salário;
  - camada 4: `t.fans = pctReg²` na primeira janela; `t.spon` continua e anda 35% até o alvo novo;
  - camada 5: `t.floorN = 0`; fundo da liga começa na primeira janela.
- Nenhum salário antigo é recalculado. Um contrato de 2,0 vezes o justo no topo continua até acabar. Ver decisão aberta 6.
- `tools/migrate.test.js` com `tests/fixtures/save-antes-das-receitas.json.gz`: carregar, rodar 2 semestres, sem erro e
  sem caixa NaN.

### 6.4 Cenário histórico de 2001 (zero)

- O salário de 2001 continua baixo porque o OVR é baixo (salário de OVR 66: 11 mil por semestre com K = 10.000).
  `regK` relativo não muda isso.
- A audiência começa em `pctReg²`, com o mesmo P_reg × zMoney de hoje. Os primeiros anos (NiP, SK, Team 3D) dependem da
  chance de título; sem o +1,3 por pct, os primeiros grandes podem perder força.
- `jobQuit` (`market.js:2087-2092`) não usa salário e não muda. `eraCap` (`market.js:1876-1883`) não muda.
- Meta: a fatia dos 2 maiores campeões em 2001 a 2005 fica na faixa de hoje (37% a 57%). Rodar 4 seeds de 25 anos
  (3, 7, 11 e 21), como em CENARIO.md, antes de regravar.

### 6.5 Determinismo

- Nada usa sorteio novo além dos que já existem. Os pontos que mudam (oferta, decisão, patrocínio) só mudam a conta.
- O golden muda em cada camada. Ordem: implementar, rodar `npm test` menos o golden, medir com a task 21 (`--compare`),
  mostrar ao usuário, regravar com `npm run golden:record`.

## 7. Ordem de implementação

| passo | camada | arquivos | golden |
|---|---|---|---|
| 1 | 2: `fairSalary`, `offerRoom`, `offerFor`, moral por `p.ct.fair`, `value` suavizado | market.js, season.js (migrate) | regravar |
| 2 | 3: `acceptP` e `renewP` novos, lista semanal de força | market.js | regravar |
| 3 | 4: audiência, patrocínio, custos, retirada | market.js, season.js (migrate) | regravar |
| 4 | 5: piso, multa, fundo, prêmio da liga, pressão de gasto | league.js, market.js | regravar |

Cada passo atualiza docs/COMO-FUNCIONA.md (seções 9 e 10), CENARIO.md (dinheiro do zero) e FRANQUIA.md (dinheiro), e
roda a medição da task 21 nos 3 modos. Um teste novo, `tools/economia.test.js`, entra no `npm test` com os testes das
seções 2.6, 3.6, 4.6 e 5.6.

## 8. Decisões abertas

| # | decisão | proposta | alternativa |
|---|---|---|---|
| 1 | Piso da franquia | 70% do teto, multa de 1 a 3 vezes o que faltou | 60% (mais folga para o fundo) ou 80% (liga mais apertada) |
| 2 | Divisão de receita na franquia | 25% do patrocínio para o fundo da liga e prêmio da fase de liga 50% igual | só o prêmio dividido, sem fundo |
| 3 | Peso da chance de título (wT) | 0,35 (estrela de 28 anos: 0,68) | 0,5 (mais dinastias) ou 0,25 (mais circulação) |
| 4 | Mercado da região no salário e no patrocínio | `regK` 0,65 a 1,25 e P_reg da Ásia 0,9 mi | regiões iguais (sem `regK`, P_reg único) |
| 5 | Dinheiro parado | retirada do dono de 10% do caixa acima de 4 semestres de custos | manter o excesso de hoje (10% acima de 2 × porte) |
| 6 | Contratos antigos ao carregar um save | ficam como estão até acabar | recalcular todos pelo justo na primeira janela |
