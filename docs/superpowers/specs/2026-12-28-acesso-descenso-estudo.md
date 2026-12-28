# Acesso e descenso na franquia: estudo de viabilidade

Data: 2026-12-28. Base: commit ba38c5f (Last Chance das ligas). Protótipo desligado por padrão. Com a opção desligada,
o jogo não muda: golden 3/3 idênticos e `tools/franquia.test.js` ok.

Perguntas do usuário:

- (a) O time que sobe se mantém viável financeiramente na franquia?
- (b) O time rebaixado domina o VPC e impede a subida de outros?

## Resumo

- O dinheiro não é problema. O promovido fecha o semestre seguinte com caixa mediano de 1,47 mi e folha em 45% do
  teto. Ninguém entra em crise nem vende a vaga em 4 semestres. Caixa negativo: 1%.
- O problema é esportivo. O lado do VPC vence 60% dos playoffs (58% sem os W.O.). Isso dá cerca de 4 trocas de vaga
  por semestre nas 8 ligas. O promovido cai de novo em 29% dos casos em 2 semestres e em 40% em 4.
- O rebaixado não domina o VPC. Ganha o pool no semestre seguinte em 31% dos casos e termina em 2,8º de 6,5 em média.
  O melhor do resto do pool tem 73% de vitórias; o rebaixado, 60%.
- Mas o vaivém é forte. 32% dos rebaixados voltam em 1 semestre e 46% em 2. Cerca de 5 times por corrida sobem 3 vezes
  ou mais em 10 anos.
- O título fica um pouco menos concentrado no VPC e quase igual nas ligas.
- Recomendação: playoff só uma vez por ano, com vantagem para a franquia (MD5 com 1 mapa de vantagem, ou escolha de
  mapas). Sem bônus nem paraquedas por ora. O rebaixado mantém os contratos.

## O protótipo

Opção interna, só para o Node: `S.newSeason(base, 2027, seed, undefined, { cenario: "franquia", promo: true })` ou
`promo: { bo: 3 | 5, bonus, para }`. Ela cria `st.fr.promo`. Sem a opção, `st.fr.promo` não existe e nenhum caminho
novo roda. Não há interface.

### Quem joga

- Franquia: o último da tabela somada da liga (`ligaTable(L, "total")`), entre os que seguem ativos e com vaga.
- VPC: a 1ª org de `queue(st, lg)` que jogou o pool neste semestre e tem 5 titulares. A fila já é a tabela final do
  pool, filtrada pela liga de casa (`t.lg`). No pool que alimenta duas ligas (CIS e LatAm), cada liga recebe o melhor
  dos seus. Em média, o desafiante foi o 1,5º colocado do pool.
- Franquia com menos de 5 titulares perde por W.O. (7 casos por corrida, 5% dos playoffs).

### Quando e como

- Na semana 27: dentro de `endSemester` (`js/core/season.js`), depois do Major (semana 26) e antes do mercado
  (`MK.semesterEnd`). Os elencos são os do fim da temporada.
- Série com `playSeries`, a mesma das ligas: MD3 por padrão, MD5 com `bo: 5`. O evento (`CSLeague.promoEvent`) fica
  fora de `st.events`, com id `ano-sem-acesso-liga`. A semente da série sai de `hash(seedBase, id do evento, índice)`,
  como em toda série. LAN no estúdio da sede da liga. Conta ELO, VRS e estatísticas como qualquer série.
- O resultado vai para `st.fr.promo.res[chave]`. A troca de vaga acontece em `CSLeague.semesterEnd`, antes das vendas:
  o vencedor do VPC herda a posição da vaga, sem custo; o perdedor vai ao pool com o elenco e os contratos. Nenhum dos
  dois pode comprar ou herdar outra vaga na mesma virada.
- Opções `bonus` e `para`: fração do teto da liga paga ao promovido (bônus de acesso) e ao rebaixado (paraquedas).

### Expansão anunciada

- Com a opção ligada, a expansão é anunciada quando `L.top2` chega a 3 (`L.expAt` = chave do semestre seguinte).
- Na virada seguinte a liga ganha as 2 vagas de todo jeito, e o playoff daquele semestre fica suspenso.
- Sem a opção, a regra antiga (4 semestres seguidos no top 2) segue igual.

## Medição

Ferramenta: `node tools/medir-acesso.js --seeds 3,7,11,19 --sems 20 --cfg off,md3,md5,md3b`. Base:
`tests/fixtures/franquia-db.json`. 4 seeds, 20 semestres (10 anos) cada, 4 configurações: sem playoff (off), MD3, MD5
e MD3 com bônus de 0,3 teto e paraquedas de 0,3 teto (md3b). Tempo: 9 minutos em 4 núcleos. Números por corrida são
médias das 4 seeds.

### Playoffs

| Config | Playoffs | VPC vence | Suspensos | W.O. | Promovidos distintos | Entradas distintas na liga |
|---|---|---|---|---|---|---|
| off | 0 | - | 0 | 0 | 0 | 25,8 |
| md3 | 143,3 | 60% | 3,8 | 7,3 | 61,5 | 73,3 |
| md5 | 142,5 | 58% | 5,3 | 8,3 | 59,8 | 70,8 |
| md3b | 138,3 | 59% | 4,0 | 6,3 | 62,0 | 71,8 |

- Máximo possível: 160 (8 ligas, 20 semestres). Faltam os suspensos e os semestres sem desafiante.
- Expansão suspende 3,8 playoffs por corrida, 2,4% das ligas-semestre. Há cerca de 3 expansões por corrida.
- "Entradas distintas" conta toda org que ganhou vaga fora da expansão. Sem o playoff, quase todas vêm de org que
  fechou ou saiu do CS. Vendas por crise ou caixa negativo quase não acontecem (0,3 por corrida).
- VPC vence por liga, em MD3: EPL 74%, NMCS 69%, SPL 61%, VLCS 60%, CSPL 59%, PPL 57%, CBCS 55%, LLCS 45%.
- MD5 não muda o quadro: 58% contra 60%.

### (a) O promovido

Entradas na liga, no fim do semestre +1, +2 e +4 depois da entrada. Caixa: mediana. Folha/teto: média da folha que
conta no teto sobre o teto da liga. "Compra" é quem herdou ou comprou uma vaga (quase sempre de org que fechou).

| Config | Via | n | Caixa +1 | +2 | +4 | Folha/teto +1 | +2 | +4 | Caixa < 0 em +2 | Crise em 4 | Vende em 4 | Rebaixado em 2 | em 4 | Perde a vaga em 4 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| off | compra | 106 | 1,20 mi | 1,73 mi | 2,32 mi | 0,35 | 0,42 | 0,52 | 0% | 0% | 0% | - | - | 11% |
| md3 | promo | 346 | 1,47 mi | 1,66 mi | 2,21 mi | 0,45 | 0,51 | 0,56 | 1% | 0% | 0% | 29% | 40% | 46% |
| md3 | compra | 92 | 1,39 mi | 1,50 mi | 1,83 mi | 0,39 | 0,48 | 0,50 | 2% | 0% | 1% | 38% | 49% | 51% |
| md5 | promo | 333 | 1,47 mi | 1,65 mi | 2,05 mi | 0,47 | 0,53 | 0,59 | 1% | 0% | 0% | 38% | 43% | 49% |
| md3b | promo | 328 | 1,57 mi | 1,76 mi | 2,35 mi | 0,47 | 0,55 | 0,60 | 1% | 0% | 0% | 28% | 38% | 43% |

Referência, toda franquia com vaga no fim de cada semestre: caixa mediano de 4,2 a 4,6 mi, folha/teto 0,66, caixa
negativo 0%.

Leitura:

- O caixa do promovido sobe a cada semestre. A cota da liga (40% do teto) paga a folha com folga.
- A folha fica bem abaixo do teto (0,45 a 0,56 contra 0,66 da média). O teto não aperta quem sobe. O promovido não
  consegue gastar o que ganha porque o mercado não o põe como destino.
- Crise e venda de vaga: zero em 4 semestres. A crise vem do desgaste no topo (`orgWear`), que o promovido não atinge.
- O que derruba o promovido é a tabela: 29% caem de novo em 2 semestres e 40% em 4. Ele sobe com o elenco do VPC
  e enfrenta franquias com folha 50% maior.
- Bônus de acesso de 0,3 teto: caixa +4 de 2,35 mi contra 2,21 mi e rebaixamento em 4 de 38% contra 40%. Efeito
  pequeno, dentro do ruído.

### (b) O rebaixado

Semestre seguinte ao rebaixamento, no pool do VPC.

| Config | n | Título do pool | Posição média | Vitórias | Média do resto | Melhor do resto | Volta em 1 | Volta em 2 | Volta pelo playoff em 2 |
|---|---|---|---|---|---|---|---|---|---|
| md3 | 346 | 31% | 2,8 de 6,5 | 60% | 48% | 73% | 32% | 46% | 36% |
| md5 | 333 | 34% | 2,7 de 6,4 | 61% | 47% | 71% | 33% | 47% | 38% |
| md3b | 328 | 30% | 2,8 de 6,5 | 60% | 48% | 74% | 30% | 42% | 32% |

- O rebaixado fica acima da média do pool, mas não é o mais forte. O 1º do resto tem 73% de vitórias.
- Ele mantém os contratos. A folha dele fica em 1,24 vez o teto do pool. Sem cota da liga, o caixa mediano para em
  2,3 mi e não cai em 4 semestres. Caixa negativo em +2: 0%.
- "Volta em 1" conta qualquer vaga; "pelo playoff" só a volta pela série. A diferença vem de vagas que reabrem
  (org que fecha) e da expansão, que vão à fila do VPC, onde o rebaixado está no topo.
- Ninguém fica bloqueado de vez: 61 promovidos distintos em 10 anos por corrida. Mas cerca de 5 times por corrida
  sobem 3 vezes ou mais (3,3 no md3b). É vaivém, não domínio.

### Efeitos na liga

| Config | Gini dos Finals | Campeões distintos de Finals por liga | Campeões distintos de Major | Top 60 em times com vaga | Máx. de títulos de um time por pool | Campeões distintos por pool |
|---|---|---|---|---|---|---|
| off | 0,68 | 6,0 | 9,8 | 54,9 | 5,1 | 8,7 |
| md3 | 0,72 | 6,3 | 10,3 | 56,5 | 4,3 | 11,5 |
| md5 | 0,72 | 6,3 | 9,0 | 56,1 | 4,4 | 11,2 |
| md3b | 0,73 | 6,0 | 8,8 | 56,3 | 3,7 | 11,7 |

- O Gini dos Finals sobe de 0,68 para 0,72. Cuidado: ele conta todo time que teve vaga em algum momento, com zero
  títulos. Com o playoff, entram muitos times que não ganham nada, e o Gini sobe por isso. Os campeões distintos por
  liga quase não mudam (6,0 para 6,3).
- Campeões distintos de Major: 9,8 sem playoff, de 8,8 a 10,3 com. Ruído; o topo das ligas não é afetado.
- Top 60 em times com vaga: 54,9 para 56,5. O talento fica um pouco mais dentro das ligas, porque o VPC perde seus
  melhores times e recebe os piores da liga.
- No VPC, a concentração cai: o maior colecionador de títulos de um pool tem 4,3 em vez de 5,1, e o pool tem 11,5
  campeões distintos em 20 semestres em vez de 8,7.

## Escolhas de desenho que os números sugerem

1. Frequência. Um playoff por semestre gera 4 trocas por semestre. É rotatividade demais para uma liga de franquias.
   Proposta: playoff só no fim do ano (semestre 2). Fica 1 troca por liga por ano, no máximo.
2. Vantagem da franquia. O VPC vence 60%, e MD5 puro não muda isso (58%). Proposta: MD5 com 1 mapa de vantagem para a
   franquia (começa 1-0), ou a franquia escolhe o 1º mapa e o lado do decisivo. Meta: o VPC vencer perto de 40%.
3. Quem é o melhor do VPC. Manter a regra do protótipo: o 1º da fila da liga (tabela final do pool, liga de casa).
   No pool que alimenta duas ligas, cada liga recebe o melhor dos seus. A LLCS mostra o custo: o desafiante latino é
   fraco (VPC vence 45%), mas isso é o esperado para uma liga com poucos times no VPC. Pedir 5 titulares e pool jogado.
   Alternativa a estudar: exigir top 3 do pool; o desafiante já é, em média, o 1,5º.
4. Teto do promovido. Não precisa de regra especial. A folha dele fica bem abaixo do teto. Se a meta for dar chance de
   ficar, o que falta é contratar. Uma janela de prioridade no mercado para o promovido ajudaria mais que dinheiro.
5. Bônus de acesso e paraquedas. Não são necessários para a viabilidade financeira. O bônus de 0,3 teto quase não muda
   a permanência. O paraquedas só engorda o caixa do rebaixado, que já é bom. Proposta: sem os dois por ora.
6. Contratos do rebaixado. Manter os contratos (como na venda de vaga). O rebaixado fica forte no VPC, mas não domina.
   Se o vaivém incomodar, a alternativa é soltar sem multa quem passa do máximo do VPC, ou proibir o rebaixado de ser o
   desafiante no semestre seguinte (carência de 1 semestre).
7. MD3 ou MD5. MD5 só faz sentido junto com a vantagem do item 2. Sozinho, não muda o resultado.
8. Mando. O motor não tem mando de campo. O playoff já é LAN no estúdio da sede da liga. A vantagem deve vir do
   formato (item 2), não de um modificador novo no motor.
9. Expansão. O anúncio com `top2` = 3 funciona. Suspende 3,8 playoffs por corrida (2,4%). Com o playoff anual, a
   suspensão só importa quando a expansão cai no fim do ano.

## Riscos e limites

- O protótipo conta ELO, VRS e estatísticas da série. Isso muda o ranking de quem joga, como qualquer série real.
- O W.O. da franquia sem 5 titulares conta como vitória do VPC (5% dos playoffs). Talvez devesse completar o elenco antes.
- 4 seeds e uma base só. As diferenças entre MD3, MD5 e md3b estão dentro do ruído entre seeds.
- O playoff fica fora de `st.events`. Para ir à interface, ele precisa de evento próprio no calendário (semana 27 ou
  junto ao Last Chance) e de notícia.
- A expansão anunciada muda a regra antiga só com a opção ligada: a liga expande mesmo que saia do top 2 no semestre
  do anúncio.
