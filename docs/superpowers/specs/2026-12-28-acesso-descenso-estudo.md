# Acesso e descenso na franquia: estudo de viabilidade

Data: 2026-12-28. Base: commit ba38c5f (Last Chance das ligas). Protótipo desligado por padrão. Com a opção desligada,
o jogo não muda: golden 3/3 idênticos e `tools/franquia.test.js` ok.

Perguntas do usuário:

- (a) O time que sobe se mantém viável financeiramente na franquia?
- (b) O time rebaixado domina o VPC e impede a subida de outros?
- (c) As finanças do rebaixado se adaptam às regras do VPC ou ficam sempre na exceção? Por quanto tempo?

Decisão (task 26): o usuário escolheu o playoff em todo semestre, em MD5 com a franquia começando 1-0 (variante md5v
desta medição). O anual deixava o último do 1º semestre sem playoff. Números da md5v: o VPC vence 45 ± 2%, cerca de 61
trocas de vaga em 10 anos, 28 ± 3% dos promovidos caem de novo em 4 semestres e 23 ± 3% dos rebaixados voltam pelo
playoff em 2. O jogo agora tem o playoff ligado por padrão; `tools/medir-acesso.js` passa `promo: false` na variante off.

Revisão 2: medição com 15 seeds, duas variantes novas (vantagem de 1 mapa para a franquia e playoff anual) e a seção
"Finanças do rebaixado".

## Resumo

- O dinheiro não é problema para quem sobe. O promovido fecha o 1º semestre com caixa mediano de 1,1 a 1,3 mi e folha
  em 46% do teto. Crise e venda de vaga em 4 semestres: 0% em todas as variantes.
- O problema é esportivo. Em MD3 a cada semestre, o VPC vence 57% dos playoffs. São cerca de 78 trocas de vaga em 10
  anos, e 36% dos promovidos caem de novo em 4 semestres.
- MD5 sozinho não muda nada (59%). A vantagem de 1 mapa para a franquia muda (45%). O playoff anual corta as trocas
  pela metade e derruba o vaivém.
- O rebaixado não domina o VPC. Ganha o pool no semestre seguinte em 24% a 32% dos casos. O melhor do resto do pool
  vence mais que ele (73% contra 60% das séries).
- Finanças do rebaixado: não há regra especial. Vale a regra geral do VPC, com a tolerância de sempre para quem passa
  do teto. Metade cai acima do teto do pool. Desses, a mediana leva 2 semestres para caber e o p90 leva 3. No 4º
  semestre, 6% a 8% dos que seguem no VPC ainda estão acima.
- Recomendação: playoff anual, em MD5, com a franquia começando 1-0 (variante `anualv`). O VPC vence 50%, cerca de 33
  trocas em 10 anos. Só 16% dos promovidos caem em 4 semestres. Sem bônus nem paraquedas. Finanças do rebaixado como
  estão.

## O protótipo

Opção interna, só para o Node:
`S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", promo: { bo, adv, anual, bonus, para } })`
(ou `promo: true`). Ela cria `st.fr.promo`. Sem a opção, `st.fr.promo` não existe e nenhum caminho novo roda. Não há
interface.

### Quem joga

- Franquia: o último da tabela somada da liga (`ligaTable(L, "total")`), entre os que seguem ativos e com vaga.
- VPC: a 1ª org de `queue(st, lg)` que jogou o pool neste semestre e tem 5 titulares. A fila já é a tabela final do
  pool, filtrada pela liga de casa (`t.lg`). No pool que alimenta duas ligas (CIS e LatAm), cada liga recebe o melhor
  dos seus. Em média, o desafiante foi o 1,5º colocado do pool.
- Franquia com menos de 5 titulares perde por W.O. (2 a 7 casos por corrida).

### Quando e como

- Na semana 27: dentro de `endSemester` (`js/core/season.js`), depois do Major (semana 26) e antes do mercado
  (`MK.semesterEnd`). Os elencos são os do fim da temporada.
- Série com `playSeries`, a mesma das ligas. `bo`: 3 ou 5. O evento (`CSLeague.promoEvent`) fica fora de `st.events`,
  com id `ano-sem-acesso-liga`. A semente da série sai de `hash(seedBase, id do evento, índice)`, como em toda série.
  LAN no estúdio da sede da liga. Conta ELO, VRS e estatísticas como qualquer série.
- `adv`: a franquia começa a série 1-0. O mapa de vantagem não é jogado. No motor, `simulateSeries` aceita
  `opts.start` (placar de partida); sem ele, nada muda.
- `anual`: o playoff só acontece no fim do semestre 2.
- O resultado vai para `st.fr.promo.res[chave]`. A troca de vaga acontece em `CSLeague.semesterEnd`, antes das vendas:
  o vencedor do VPC herda a posição da vaga, sem custo; o perdedor vai ao pool com o elenco e os contratos. Nenhum dos
  dois pode comprar ou herdar outra vaga na mesma virada.
- `bonus` e `para`: fração do teto da liga paga ao promovido (bônus de acesso) e ao rebaixado (paraquedas).

### Expansão anunciada

- Com a opção ligada, a expansão é anunciada quando `L.top2` chega a 3 (`L.expAt` = chave do semestre seguinte).
- Na virada seguinte a liga ganha as 2 vagas de todo jeito, e o playoff daquele semestre fica suspenso.
- Sem a opção, a regra antiga (4 semestres seguidos no top 2) segue igual.

## Medição

Ferramenta: `node tools/medir-acesso.js --seeds 3,7,11,19,23,29,31,37,41,43,47,53,59,61,67 --sems 20 --cfg
off,md3,md5,md5v,anual,anualv`. Base: `tests/fixtures/franquia-db.json`. 15 seeds, 20 semestres (10 anos) cada. Tempo:
34 minutos em 4 núcleos. `--relatorio arquivo.json` refaz as tabelas de uma corrida gravada.

Variantes:

| Nome | Formato | Frequência |
|---|---|---|
| off | sem playoff | - |
| md3 | MD3 | todo semestre |
| md5 | MD5 | todo semestre |
| md5v | MD5, franquia começa 1-0 | todo semestre |
| anual | MD3 | só no semestre 2 |
| anualv | MD5, franquia começa 1-0 | só no semestre 2 |

Cada número é a média entre as 15 seeds ± a meia largura do intervalo de confiança de 95% (t de Student, 14 graus de
liberdade). Uma diferença é real quando os intervalos não se cruzam. Exemplo: o VPC vence 57 ± 3% em md3 e 45 ± 2% em
md5v, diferença real; 57 ± 3% em md3 e 59 ± 2% em md5, ruído.

### Playoffs

Por corrida de 10 anos.

| Config | Playoffs | VPC vence (%) | Suspensos | W.O. | Promovidos distintos | Entradas distintas na liga |
|---|---|---|---|---|---|---|
| off | 0 | - | 0 | 0 | 0 | 28,3 ± 3,0 |
| md3 | 136,7 ± 5,5 | 57 ± 3 | 4,3 ± 0,6 | 5,3 ± 1,2 | 58,4 ± 3,3 | 72,7 ± 2,3 |
| md5 | 138,8 ± 3,7 | 59 ± 2 | 4,5 ± 0,7 | 6,6 ± 1,5 | 60,6 ± 2,1 | 73,2 ± 2,2 |
| md5v | 136,5 ± 3,9 | 45 ± 2 | 4,6 ± 0,7 | 5,8 ± 1,0 | 51,6 ± 2,0 | 68,1 ± 3,1 |
| anual | 66,9 ± 2,1 | 62 ± 4 | 4,4 ± 0,7 | 2,2 ± 0,8 | 37,1 ± 2,1 | 58,1 ± 2,7 |
| anualv | 65,9 ± 1,8 | 50 ± 3 | 4,5 ± 0,6 | 3,1 ± 0,7 | 30,5 ± 2,3 | 52,4 ± 3,1 |

- Trocas de vaga em 10 anos (playoffs vezes a taxa do VPC): md3 78, md5 82, md5v 61, anual 41, anualv 33.
- Expansão suspende 4,3 a 4,6 playoffs por corrida.
- "Entradas distintas" conta toda org que ganhou vaga fora da expansão. Sem o playoff, quase todas vêm de org que
  fechou ou saiu do CS.
- MD5 contra MD3: sem diferença real. A vantagem de 1 mapa tira 12 a 14 pontos do VPC.

### (a) O promovido

Caixa: mediana entre os promovidos de cada seed. Folha/teto: média da folha que conta no teto sobre o teto da liga.
+k é o fim do k-ésimo semestre depois da entrada.

| Config | Caixa +1 (mi) | Caixa +4 (mi) | Folha/teto +1 | Folha/teto +4 | Caixa < 0 em +2 (%) | Crise em 4 (%) | Vende em 4 (%) | Rebaixado em 2 (%) | Rebaixado em 4 (%) |
|---|---|---|---|---|---|---|---|---|---|
| md3 | 1,33 ± 0,14 | 2,13 ± 0,19 | 0,47 ± 0,02 | 0,59 ± 0,03 | 1 ± 1 | 0 | 0 | 27 ± 2 | 36 ± 3 |
| md5 | 1,28 ± 0,12 | 1,97 ± 0,11 | 0,47 ± 0,01 | 0,58 ± 0,02 | 1 ± 1 | 0 | 0 | 31 ± 3 | 40 ± 3 |
| md5v | 1,18 ± 0,11 | 2,09 ± 0,18 | 0,45 ± 0,01 | 0,59 ± 0,02 | 0 | 0 | 0 | 21 ± 3 | 28 ± 3 |
| anual | 1,20 ± 0,11 | 2,11 ± 0,16 | 0,46 ± 0,02 | 0,65 ± 0,03 | 2 ± 1 | 0 | 0 | 14 ± 3 | 19 ± 3 |
| anualv | 1,10 ± 0,10 | 2,06 ± 0,16 | 0,46 ± 0,02 | 0,63 ± 0,03 | 2 ± 2 | 0 | 0 | 10 ± 2 | 16 ± 3 |

Referência, toda franquia com vaga no fim de cada semestre: caixa mediano de 4,1 a 4,4 mi, folha/teto 0,67.

Leitura:

- O caixa do promovido sobe a cada semestre. A cota da liga (40% do teto) paga a folha com folga.
- A folha fica abaixo do teto (0,46 no 1º semestre contra 0,67 da média). O teto não aperta quem sobe.
- Crise e venda de vaga: zero. A crise vem do desgaste no topo (`orgWear`), que o promovido não atinge.
- O que derruba o promovido é a tabela. A frequência pesa mais que o formato: no anual, quem sobe tem um ano inteiro
  para se firmar antes do próximo playoff. Por isso "rebaixado em 4" cai de 36% (md3) para 19% (anual) e 16% (anualv).
- Na rodada de 4 seeds, um bônus de acesso de 0,3 teto e um paraquedas de 0,3 teto não mudaram a permanência de forma
  visível (38% contra 40% de rebaixados em 4). Essa variante não foi repetida com 15 seeds.

### (b) O rebaixado no VPC

Semestre seguinte à queda, no pool do VPC.

| Config | Título do pool (%) | Posição média | Vitórias (%) | Melhor do resto (%) | Volta em 1 (%) | Volta em 2 (%) | Volta pelo playoff em 2 (%) |
|---|---|---|---|---|---|---|---|
| md3 | 31 ± 4 | 2,8 ± 0,1 | 60 ± 2 | 73 ± 1 | 31 ± 3 | 44 ± 3 | 34 ± 3 |
| md5 | 32 ± 3 | 2,8 ± 0,1 | 60 ± 1 | 73 ± 1 | 32 ± 2 | 44 ± 3 | 34 ± 3 |
| md5v | 28 ± 4 | 3,0 ± 0,2 | 58 ± 2 | 74 ± 1 | 26 ± 3 | 34 ± 3 | 23 ± 3 |
| anual | 30 ± 4 | 2,9 ± 0,2 | 59 ± 2 | 73 ± 2 | 11 ± 3 | 32 ± 4 | 15 ± 3 |
| anualv | 24 ± 6 | 3,0 ± 0,3 | 58 ± 3 | 75 ± 2 | 8 ± 3 | 24 ± 5 | 10 ± 3 |

- O rebaixado fica acima da média do pool, mas não é o mais forte. O 1º do resto vence 73% a 75% das séries.
- "Volta em 1" e "volta em 2" contam qualquer vaga. "Pelo playoff" conta só a volta pela série. A diferença vem de
  vagas que reabrem (org que fecha) e da expansão, que vão à fila do VPC, onde o rebaixado costuma estar no topo.
- No anual, "volta em 1" é baixo porque não há playoff no semestre 1.
- Ninguém fica bloqueado de vez: 30 a 60 promovidos distintos em 10 anos. O vaivém é o efeito colateral, e o playoff
  anual com vantagem para a franquia é o que mais o reduz (volta pelo playoff em 2: 10% contra 34% em md3).

### Efeitos na liga

| Config | Gini dos Finals | Campeões distintos de Finals por liga | Campeões distintos de Major | Top 60 em times com vaga | Máx. de títulos de um time por pool | Campeões distintos por pool |
|---|---|---|---|---|---|---|
| off | 0,67 ± 0,01 | 6,0 ± 0,2 | 9,7 ± 0,9 | 55,2 ± 0,3 | 5,1 ± 0,3 | 8,8 ± 0,4 |
| md3 | 0,72 ± 0,01 | 6,3 ± 0,2 | 9,5 ± 1,3 | 56,2 ± 0,3 | 4,1 ± 0,2 | 11,5 ± 0,3 |
| md5 | 0,74 ± 0,01 | 6,2 ± 0,2 | 8,9 ± 0,9 | 56,0 ± 0,4 | 3,8 ± 0,3 | 11,6 ± 0,4 |
| md5v | 0,72 ± 0,02 | 6,3 ± 0,4 | 9,3 ± 1,0 | 56,4 ± 0,3 | 4,1 ± 0,2 | 11,3 ± 0,5 |
| anual | 0,70 ± 0,01 | 6,5 ± 0,3 | 9,7 ± 0,9 | 55,2 ± 0,5 | 4,2 ± 0,2 | 10,6 ± 0,4 |
| anualv | 0,71 ± 0,01 | 6,1 ± 0,2 | 9,0 ± 1,1 | 55,8 ± 0,4 | 4,4 ± 0,3 | 10,3 ± 0,3 |

- O Gini dos Finals sobe com o playoff, mas é efeito de conta: ele inclui todo time que teve vaga em algum momento, com
  zero títulos, e o playoff põe mais times na lista. Os campeões distintos por liga quase não mudam (6,0 para 6,1 a
  6,5).
- Campeões distintos de Major: sem diferença real.
- Top 60 em times com vaga: sobe 1 jogador nas variantes semestrais. No anual, igual ao off.
- No VPC, a concentração cai de forma real: o maior colecionador de títulos de um pool tem cerca de 4 em vez de 5,1,
  e o pool tem 10 a 12 campeões distintos em 20 semestres em vez de 8,8.

## Finanças do rebaixado

### A regra, no código

Não existe regra especial para o rebaixado. Ele cai na regra geral do VPC, com a mesma tolerância que já vale para
qualquer time acima do teto. Leitura do código, conferida:

- Na queda, `dpRefresh` tira a marca de designado. Sem vaga, ninguém é designado (`max = Infinity` em `dpRefresh`). O
  ex-designado passa a contar o salário inteiro na folha.
- O teto do rebaixado vira o teto do pool (`capOf` com `team.slot` falso): 40% da média dos tetos das ligas que o pool
  alimenta. O máximo por contrato vira 20% desse teto (`maxSal`).
- Ninguém é forçado a sair. `capOk` só bloqueia contrato novo que passe do máximo ou que leve a folha acima do teto.
- Renovação é uma contratação: a oferta (`frOffer`) é no máximo o menor entre o desejo do time, o máximo do VPC e o
  espaço no teto (`renewOk`). Sem espaço nem para o mínimo, o contrato acaba.
- A única exceção é a de emergência: o jogador local que completa o elenco assina por $500 (`LOCAL_MIN`), mesmo com a
  folha acima do teto (`capLocal`).
- O rebaixado perde a cota da liga. Não há multa do piso no VPC.

Então a exceção dura enquanto durarem os contratos de quem ganha acima do que o VPC permite, ou até alguém vendê-los.

### Quanto tempo, na medição

Os rebaixados foram seguidos por até 7 semestres. A contagem para quando o time volta a ter vaga, fecha, ou a corrida
acaba. Folha/teto do pool no começo de cada semestre depois da queda (k = 0 é logo depois da virada):

| Config | k=0 | k=1 | k=2 | k=4 | k=6 | % acima k=0 | k=1 | k=2 | k=4 | k=6 |
|---|---|---|---|---|---|---|---|---|---|---|
| md3 | 1,31 ± 0,09 | 0,99 ± 0,07 | 0,74 ± 0,05 | 0,62 ± 0,03 | 0,62 ± 0,03 | 51 ± 4 | 33 ± 5 | 18 ± 3 | 6 ± 3 | 6 ± 3 |
| md5 | 1,26 ± 0,04 | 0,93 ± 0,06 | 0,74 ± 0,05 | 0,63 ± 0,03 | 0,63 ± 0,03 | 50 ± 3 | 30 ± 4 | 15 ± 4 | 5 ± 2 | 4 ± 2 |
| md5v | 1,27 ± 0,05 | 0,97 ± 0,04 | 0,78 ± 0,04 | 0,62 ± 0,04 | 0,60 ± 0,04 | 49 ± 4 | 32 ± 4 | 21 ± 4 | 8 ± 4 | 4 ± 4 |
| anual | 1,36 ± 0,05 | 1,03 ± 0,06 | 0,83 ± 0,05 | 0,62 ± 0,04 | 0,64 ± 0,04 | 54 ± 3 | 36 ± 3 | 27 ± 5 | 8 ± 3 | 3 ± 2 |
| anualv | 1,34 ± 0,06 | 1,03 ± 0,07 | 0,83 ± 0,06 | 0,67 ± 0,05 | 0,62 ± 0,04 | 54 ± 4 | 37 ± 5 | 23 ± 6 | 7 ± 4 | 5 ± 3 |

- Metade dos rebaixados já cabe no teto do pool logo na queda. A outra metade fica acima: em média 1,3 vez o teto, e
  o p90 passa de 2,5 vezes.
- Dos que caem acima do teto (md3, 589 casos somando as seeds): 249 chegam abaixo dele ainda no VPC. Semestres até
  caber: mediana 2, p90 3, máximo 7. Distribuição: 1 semestre 124, 2 em 70, 3 em 33, 4 em 13, 5 ou mais em 9.
- Os outros 340 não chegam a caber enquanto estão no VPC. 253 voltam à franquia antes (por playoff, vaga que reabre
  ou expansão), 56 chegam ao fim da corrida e 30 fecham. Só 1 passa dos 7 semestres acima do teto.
- No anualv o quadro é o mesmo: mediana 2, p90 4, máximo 6. Mas só 40 de 260 voltam à franquia antes de caber.
- Resposta curta: o rebaixado se adapta às regras do VPC, mas devagar. A exceção dura em geral 1 a 3 semestres e
  quase nunca passa de 4. No 4º semestre, 5% a 8% dos que seguem no VPC ainda estão acima do teto.

### Os contratos na queda

- Tempo restante de contrato na queda (md3, 6.386 jogadores): mediana de 3 semestres. 22% têm 1 semestre, 22% têm 2,
  16% têm 3, 13% têm 4 e 28% têm 5 ou mais.
- Acima do máximo do VPC (20% do teto do pool): 2,2 jogadores por rebaixado (2.510 no total). O tempo restante deles
  é o mesmo dos outros.
- O que acontece com esses 2.510 jogadores, em md3:
  - 959 saem: 661 no fim do contrato e 298 antes, vendidos ou dispensados (na contagem do último registro: venda 184,
    contratado como livre depois de dispensa 185, dispensa 43, aposentadoria 28, fim do elenco 20).
  - 221 renovam. 198 deles aceitam um corte, ficando com a mediana de 67% do salário antigo. Isso é o que o máximo do
    VPC obriga.
  - 1.411 seguem sob contrato quando a contagem para, a maioria porque o time voltou à franquia.

### Contratações acima do teto

- Os rebaixados fizeram 3.425 contratações no período seguido (md3). 418 delas (12%) aconteceram com a folha acima do
  teto.
- Dessas 418, 322 foram pelo salário mínimo de emergência ($500). Mediana do salário: $500, contra $16 mil das
  contratações abaixo do teto.
- As outras 96 pagam mais de $500 (38 "apostas" em jovens, 10 compras, 48 livres). Parte delas pode vir de um time que
  caiu abaixo do teto na mesma semana, por venda ou fim de contrato; a medição lê a folha da semana anterior. Vale
  conferir se nenhum caminho do mercado pula o `capOk`.

### A folha explica a força no VPC?

Em parte. Vitórias no VPC por semestre, pelo estado da folha no começo do semestre (md3):

- Acima do teto: 60% das séries.
- Abaixo do teto: 49% das séries.
- Mesmo time, nos dois estados (257 times): +7 pontos acima do teto. Nas outras variantes, +5 a +9.

A comparação mistura o efeito da folha com o tempo: o time acima do teto é o recém-rebaixado, com o elenco ainda
inteiro. Mesmo assim, a vantagem some junto com os contratos. O rebaixado forte é o rebaixado caro, e isso dura 1 a 3
semestres.

## Escolhas de desenho que os números sugerem

1. Frequência. Playoff anual, no fim do semestre 2. Corta as trocas pela metade, dá ao promovido um ano para se firmar
   (rebaixado em 4: 19% contra 36%) e corta a volta imediata do rebaixado.
2. Vantagem da franquia. MD5 com a franquia começando 1-0. MD5 puro não muda nada. Com a vantagem, o VPC vence perto de
   50% no anual e 45% no semestral. Com a frequência anual, 50% parece justo: o desafiante é o melhor da região depois
   de um ano.
3. Quem é o melhor do VPC. Manter a regra do protótipo: o 1º da fila da liga (tabela final do pool, liga de casa). No
   pool que alimenta duas ligas, cada liga recebe o melhor dos seus. Pedir 5 titulares e pool jogado. Com o playoff
   anual, a tabela é a do semestre 2; somar os dois semestres do ano é uma alternativa a testar.
4. Teto do promovido. Sem regra especial. A folha dele fica bem abaixo do teto.
5. Bônus de acesso e paraquedas. Não são necessários. O promovido tem caixa; o rebaixado também (sem cota, mas com
   folha que só cai).
6. Contratos do rebaixado. Manter como está: sem regra especial, com a tolerância de sempre acima do teto. A exceção
   dura 1 a 3 semestres e se resolve sozinha. Se o rebaixado caro incomodar, a opção mais simples é deixá-lo soltar,
   sem multa, quem ganha acima do máximo do VPC na virada da queda.
7. Mando. O motor não tem mando de campo. A vantagem vem do formato (item 2), não de um modificador novo no motor.
8. Expansão. O anúncio com `top2` = 3 funciona. Suspende 4,3 a 4,6 playoffs por corrida. No anual, a suspensão só pesa
   quando a expansão cai no fim do ano.

## Riscos e limites

- O protótipo conta ELO, VRS e estatísticas da série, como qualquer série real.
- O W.O. da franquia sem 5 titulares conta como vitória do VPC. Talvez devesse completar o elenco antes.
- Uma base só (`franquia-db.json`).
- O playoff fica fora de `st.events`. Para ir à interface, ele precisa de evento próprio no calendário (semana 27 ou
  junto ao Last Chance) e de notícia.
- A expansão anunciada muda a regra antiga só com a opção ligada: a liga expande mesmo que saia do top 2 no semestre
  do anúncio.
- Na medição do rebaixado, a corrida gravada tinha um erro na ferramenta: o retrato de um rebaixamento antigo seguia
  depois de o mesmo time cair de novo. O relatório corta esses retratos (`clean` em `tools/medir-acesso.js`), e a
  ferramenta já está corrigida.
