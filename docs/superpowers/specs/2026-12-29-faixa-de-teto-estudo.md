# Estudo da faixa de teto na franquia

Data: 2026-12-29. Commit das opções e da ferramenta: e2ebc03 (opções e ferramenta) e cf2fa99 (tabelas do relatório), sobre 9e14867.
Só medição. As opções ficam desligadas por padrão e nada muda no jogo.

## Resumo

- A faixa faz o que promete com os tetos. A razão entre o maior e o menor teto no ano 10 cai de 10,0 para 4,0 (200%/50%), 3,0 (150%/50%) e 2,2 (130%/60%). O teto das ligas pequenas sobe de 159 mil para 257 mil ou 308 mil.
- A fuga de talentos cai pouco. A média dos 20 semestres vai de 9,9 para 7,7 a 9,4 jogadores do top 60. A melhor variante é 130%/60% com bônus de casa de 15%: 7,7 ± 0,9, ou 2,2 ± 1,1 a menos que hoje na mesma seed.
- A fuga é quase toda europeia. De 9,9 jogadores, 4,7 são da SPL e 3,6 da NMCS. Só 1,6 vêm de CBCS, LLCS, CSPL e PPL. A faixa de teto mexe pouco nisso.
- Os jogadores fortes não caem para o VPC com tetos mais apertados. O top 60 no VPC fica entre 3,2 e 4,2 em todas as variantes (hoje 3,9). Nenhum jogador do top 100 chegou ao VPC porque a franquia não tinha teto para renovar com ele.
- O Major fica um pouco menos europeu. As 6 ligas pequenas passam de 57 para até 68 das 160 vagas nos playoffs. Fora da Europa, de 32 para até 41.
- As finanças não pioram. Nenhuma franquia com vaga terminou um semestre com caixa negativo, em nenhuma variante.

## O que foi medido

Opções novas, só por código (tools/medir-tetos.js e os testes podem passar; a interface não passa):
- `band: { max, min, step, pull }` em `S.newSeason(..., { cenario: "franquia", band })`. Todo teto de liga fica entre `min` e `max` vezes a média dos tetos brutos (cap0 vezes o fator) das 8 ligas. Isso substitui o teto mínimo do 3º menor. O fator anda `step` por semestre (3% no estudo, hoje 5%), ainda entre 0,6 e 1,6. Com `pull`, o teto de partida vai até a metade do caminho para a média das ligas: cap0' = (cap0 + média0) / 2.
- `home: X`. Na liga em que o jogador é residente, a oferta conta como (1 + X) vezes o salário. Vale em acceptP (contratação e escolha da pré-temporada) e em renewP (renovação).
- O teto do pool do VPC segue em 40% da média dos tetos das ligas que ele alimenta. Com a faixa, ele usa os tetos já presos na faixa.

Variantes:
- atual: regras de hoje (acesso e descenso ligado, MD5 com 1-0).
- b200, b150 e b130: faixa de 200%/50%, 150%/50% e 130%/60%, passo de 3%, teto de partida puxado.
- b200h, b150h e b130h: as mesmas faixas com bônus de casa de 15%.
- b200h25, b150h25 e b130h25: bônus de 25%.

Corridas: seeds 1 a 15, 20 semestres (10 anos), base tests/fixtures/franquia-db.json. Valores: média entre seeds ± meia largura do IC 95% (t de Student, 14 graus de liberdade). A diferença pareada compara a mesma seed com a variante atual.
Custo: cerca de 150 s por corrida, 150 corridas em 4 núcleos, 1 h 40 min.

Definições:
- Fuga: no top 60 por OVR (ativos com equipe), jogadores de país de liga pequena (CBCS, LLCS, PPL, CSPL, SPL, NMCS, pela leagueOfCountry) em equipe da EPL ou da VLCS, com ou sem vaga. A mesma da task 27. O ano 0 é a 1ª semana, depois da pré-temporada.
- VPC: equipe da franquia sem vaga.
- Motivo de um jogador forte estar no VPC: queda (a equipe dele perdeu a vaga no playoff ou vendeu a vaga com ele no elenco), teto (a franquia não tinha espaço no teto para renovar), dispensa (a franquia não quis renovar ou rescindiu), recusa (ele recusou renovar), ciclo (fim de ciclo: a equipe soltou 3 a 5 titulares), disband (disband da line ou org fechou), transf (saiu por transferência ou empréstimo), desmonte (saiu no desmonte da fundação), nunca_vaga (nunca saiu de uma equipe com vaga).
- Crise: o desgaste da org (t.crisis). Não aconteceu em nenhuma corrida, nem nas regras atuais.

Reproduzir: `node tools/medir-tetos.js --dir pasta` (todas as variantes, grava um JSON por corrida e não refaz o que já existe). Só o relatório: `--relatorio`.

## Resultados

### 1. Fuga de talentos (top 60 de origem pequena na EPL ou VLCS)

| Variante | Ano 0 | Ano 3 | Ano 5 | Ano 8 | Ano 10 | Média 20 sem. |
|---|---|---|---|---|---|---|
| atual | 1,3 ± 0,3 | 7,5 ± 1,1 | 11,5 ± 1,6 | 14,2 ± 1,4 | 13,7 ± 1,9 | 9,9 ± 0,7 |
| b200 | 1,3 ± 0,3 | 5,7 ± 1,0 | 8,7 ± 1,2 | 11,2 ± 1,2 | 11,9 ± 1,8 | 8,3 ± 0,6 |
| b150 | 1,4 ± 0,3 | 7,1 ± 1,4 | 10,3 ± 1,2 | 13,2 ± 1,5 | 11,7 ± 1,6 | 9,4 ± 0,8 |
| b130 | 1,3 ± 0,4 | 6,3 ± 1,0 | 8,9 ± 1,5 | 11,6 ± 2,4 | 12,1 ± 1,8 | 8,4 ± 0,9 |
| b200h | 0,9 ± 0,4 | 6,6 ± 1,0 | 10,3 ± 1,0 | 12,4 ± 1,7 | 12,1 ± 1,1 | 8,9 ± 0,5 |
| b150h | 1,1 ± 0,4 | 6,7 ± 1,2 | 9,9 ± 1,5 | 12,0 ± 1,3 | 11,3 ± 1,2 | 8,6 ± 0,7 |
| b130h | 0,9 ± 0,4 | 6,0 ± 0,9 | 7,1 ± 1,2 | 10,8 ± 2,0 | 10,4 ± 2,0 | 7,7 ± 0,9 |
| b200h25 | 0,8 ± 0,3 | 6,9 ± 1,0 | 9,3 ± 1,1 | 12,1 ± 1,5 | 11,7 ± 1,3 | 8,7 ± 0,6 |
| b150h25 | 1,0 ± 0,4 | 6,1 ± 1,0 | 8,9 ± 1,2 | 11,3 ± 1,5 | 12,0 ± 1,6 | 8,4 ± 0,7 |
| b130h25 | 0,9 ± 0,4 | 5,2 ± 0,9 | 9,4 ± 1,1 | 9,9 ± 1,4 | 10,2 ± 2,0 | 7,8 ± 0,6 |

### 1b. Origem da fuga (média dos 20 semestres)

| Variante | SPL | NMCS | CBCS, LLCS, CSPL e PPL |
|---|---|---|---|
| atual | 4,7 ± 0,5 | 3,6 ± 0,3 | 1,6 ± 0,3 |
| b200 | 4,1 ± 0,6 | 3,0 ± 0,5 | 1,3 ± 0,3 |
| b150 | 4,7 ± 0,5 | 3,4 ± 0,5 | 1,3 ± 0,3 |
| b130 | 4,6 ± 0,8 | 2,6 ± 0,5 | 1,1 ± 0,3 |
| b200h | 4,5 ± 0,5 | 3,1 ± 0,3 | 1,3 ± 0,2 |
| b150h | 4,1 ± 0,4 | 3,3 ± 0,6 | 1,1 ± 0,4 |
| b130h | 3,8 ± 0,6 | 2,8 ± 0,4 | 1,1 ± 0,3 |
| b200h25 | 4,2 ± 0,4 | 3,0 ± 0,5 | 1,5 ± 0,4 |
| b150h25 | 4,2 ± 0,5 | 2,7 ± 0,5 | 1,4 ± 0,4 |
| b130h25 | 4,2 ± 0,4 | 2,6 ± 0,4 | 0,9 ± 0,3 |

### 2a. Top 60 em equipe sem vaga (VPC)

| Variante | Ano 3 | Ano 5 | Ano 8 | Ano 10 | Média 20 sem. |
|---|---|---|---|---|---|
| atual | 3,6 ± 1,2 | 4,4 ± 1,2 | 4,5 ± 1,2 | 3,1 ± 0,9 | 3,9 ± 0,3 |
| b200 | 3,7 ± 1,0 | 2,9 ± 1,0 | 4,1 ± 1,5 | 3,1 ± 1,2 | 3,2 ± 0,3 |
| b150 | 3,1 ± 0,9 | 2,3 ± 0,7 | 4,7 ± 1,6 | 3,6 ± 1,4 | 3,6 ± 0,5 |
| b130 | 4,3 ± 1,2 | 3,8 ± 1,4 | 5,0 ± 1,6 | 4,5 ± 1,4 | 4,2 ± 0,5 |
| b200h | 3,5 ± 1,1 | 3,4 ± 1,0 | 2,9 ± 1,0 | 3,5 ± 1,0 | 3,5 ± 0,3 |
| b150h | 3,1 ± 1,1 | 3,5 ± 1,3 | 3,1 ± 0,9 | 3,3 ± 1,1 | 3,4 ± 0,4 |
| b130h | 3,1 ± 1,1 | 3,0 ± 1,2 | 4,1 ± 1,4 | 3,9 ± 1,0 | 3,6 ± 0,5 |
| b200h25 | 4,7 ± 1,2 | 2,8 ± 1,1 | 4,2 ± 1,2 | 3,9 ± 1,0 | 3,6 ± 0,4 |
| b150h25 | 3,3 ± 1,1 | 4,1 ± 1,4 | 3,3 ± 0,9 | 4,9 ± 1,8 | 3,8 ± 0,5 |
| b130h25 | 2,9 ± 0,8 | 4,5 ± 1,5 | 5,2 ± 1,3 | 4,3 ± 1,4 | 4,0 ± 0,4 |

### 2b. Top 100 em equipe sem vaga (VPC)

| Variante | Ano 3 | Ano 5 | Ano 8 | Ano 10 |
|---|---|---|---|---|
| atual | 7,6 ± 1,8 | 8,6 ± 1,4 | 8,6 ± 1,5 | 7,3 ± 1,4 |
| b200 | 6,9 ± 1,6 | 6,1 ± 1,6 | 7,6 ± 1,9 | 6,3 ± 1,6 |
| b150 | 6,9 ± 1,3 | 4,6 ± 1,1 | 7,9 ± 2,1 | 6,4 ± 2,1 |
| b130 | 7,5 ± 2,0 | 8,0 ± 1,7 | 8,3 ± 2,2 | 7,2 ± 2,1 |
| b200h | 6,9 ± 1,8 | 6,9 ± 1,8 | 5,7 ± 1,2 | 6,4 ± 1,5 |
| b150h | 7,1 ± 1,4 | 6,1 ± 1,8 | 5,9 ± 1,5 | 6,6 ± 2,0 |
| b130h | 6,3 ± 1,5 | 6,4 ± 1,8 | 6,9 ± 1,6 | 6,7 ± 1,6 |
| b200h25 | 8,5 ± 2,4 | 5,5 ± 1,4 | 7,2 ± 1,9 | 7,7 ± 1,5 |
| b150h25 | 6,9 ± 1,9 | 6,8 ± 1,2 | 5,9 ± 1,6 | 8,1 ± 2,2 |
| b130h25 | 6,1 ± 1,3 | 7,5 ± 2,1 | 7,4 ± 1,7 | 7,4 ± 1,7 |

### 2d. Top 60 no VPC por motivo, média dos 20 semestres

| Variante | queda | teto | dispensa | recusa | ciclo | disband | transf | desmonte | nunca_vaga |
|---|---|---|---|---|---|---|---|---|---|
| atual | 0,73 ± 0,09 | 0,00 ± 0,00 | 0,10 ± 0,05 | 0,41 ± 0,10 | 1,28 ± 0,25 | 0,68 ± 0,21 | 0,06 ± 0,06 | 0,39 ± 0,12 | 0,30 ± 0,07 |
| b200 | 0,64 ± 0,16 | 0,00 ± 0,00 | 0,11 ± 0,08 | 0,41 ± 0,08 | 0,88 ± 0,17 | 0,52 ± 0,12 | 0,04 ± 0,04 | 0,35 ± 0,09 | 0,25 ± 0,08 |
| b150 | 0,87 ± 0,22 | 0,00 ± 0,00 | 0,12 ± 0,06 | 0,39 ± 0,11 | 1,00 ± 0,27 | 0,61 ± 0,27 | 0,04 ± 0,02 | 0,27 ± 0,06 | 0,34 ± 0,12 |
| b130 | 0,92 ± 0,21 | 0,00 ± 0,00 | 0,11 ± 0,06 | 0,53 ± 0,12 | 1,34 ± 0,35 | 0,59 ± 0,16 | 0,05 ± 0,04 | 0,36 ± 0,08 | 0,31 ± 0,10 |
| b200h | 0,70 ± 0,15 | 0,00 ± 0,00 | 0,11 ± 0,07 | 0,29 ± 0,11 | 1,11 ± 0,22 | 0,65 ± 0,16 | 0,07 ± 0,04 | 0,30 ± 0,09 | 0,28 ± 0,11 |
| b150h | 0,71 ± 0,12 | 0,00 ± 0,00 | 0,13 ± 0,04 | 0,35 ± 0,13 | 1,10 ± 0,16 | 0,51 ± 0,11 | 0,05 ± 0,03 | 0,31 ± 0,08 | 0,28 ± 0,12 |
| b130h | 0,73 ± 0,09 | 0,00 ± 0,01 | 0,13 ± 0,10 | 0,39 ± 0,15 | 1,09 ± 0,16 | 0,59 ± 0,24 | 0,06 ± 0,04 | 0,35 ± 0,09 | 0,29 ± 0,09 |
| b200h25 | 0,61 ± 0,14 | 0,00 ± 0,00 | 0,11 ± 0,08 | 0,26 ± 0,09 | 1,31 ± 0,21 | 0,64 ± 0,15 | 0,05 ± 0,04 | 0,40 ± 0,10 | 0,25 ± 0,10 |
| b150h25 | 0,82 ± 0,19 | 0,00 ± 0,00 | 0,12 ± 0,06 | 0,23 ± 0,07 | 1,43 ± 0,25 | 0,63 ± 0,17 | 0,04 ± 0,03 | 0,29 ± 0,05 | 0,29 ± 0,11 |
| b130h25 | 0,83 ± 0,24 | 0,00 ± 0,00 | 0,10 ± 0,04 | 0,26 ± 0,10 | 1,37 ± 0,32 | 0,70 ± 0,14 | 0,03 ± 0,02 | 0,41 ± 0,11 | 0,32 ± 0,12 |

### 2d. Top 100 no VPC por motivo, média dos 20 semestres

| Variante | queda | teto | dispensa | recusa | ciclo | disband | transf | desmonte | nunca_vaga |
|---|---|---|---|---|---|---|---|---|---|
| atual | 1,81 ± 0,17 | 0,00 ± 0,00 | 0,34 ± 0,17 | 0,73 ± 0,13 | 1,93 ± 0,37 | 1,24 ± 0,28 | 0,15 ± 0,08 | 0,73 ± 0,18 | 1,07 ± 0,18 |
| b200 | 1,64 ± 0,20 | 0,00 ± 0,00 | 0,31 ± 0,15 | 0,79 ± 0,13 | 1,42 ± 0,27 | 0,97 ± 0,21 | 0,13 ± 0,06 | 0,71 ± 0,15 | 1,04 ± 0,13 |
| b150 | 1,83 ± 0,30 | 0,00 ± 0,00 | 0,28 ± 0,08 | 0,66 ± 0,11 | 1,43 ± 0,29 | 1,08 ± 0,32 | 0,10 ± 0,04 | 0,60 ± 0,13 | 1,12 ± 0,21 |
| b130 | 1,85 ± 0,33 | 0,00 ± 0,00 | 0,27 ± 0,11 | 0,85 ± 0,21 | 1,81 ± 0,40 | 1,04 ± 0,24 | 0,10 ± 0,06 | 0,72 ± 0,14 | 1,15 ± 0,22 |
| b200h | 1,62 ± 0,22 | 0,00 ± 0,00 | 0,29 ± 0,12 | 0,46 ± 0,12 | 1,59 ± 0,25 | 1,17 ± 0,29 | 0,11 ± 0,05 | 0,66 ± 0,09 | 1,10 ± 0,24 |
| b150h | 1,45 ± 0,20 | 0,00 ± 0,00 | 0,29 ± 0,10 | 0,62 ± 0,21 | 1,65 ± 0,25 | 0,94 ± 0,15 | 0,12 ± 0,06 | 0,71 ± 0,14 | 1,02 ± 0,19 |
| b130h | 1,62 ± 0,23 | 0,01 ± 0,02 | 0,28 ± 0,14 | 0,57 ± 0,19 | 1,56 ± 0,19 | 1,03 ± 0,29 | 0,16 ± 0,09 | 0,78 ± 0,15 | 1,25 ± 0,20 |
| b200h25 | 1,57 ± 0,31 | 0,00 ± 0,00 | 0,25 ± 0,08 | 0,45 ± 0,09 | 1,86 ± 0,20 | 1,12 ± 0,21 | 0,13 ± 0,07 | 0,86 ± 0,17 | 1,04 ± 0,14 |
| b150h25 | 1,71 ± 0,34 | 0,00 ± 0,00 | 0,30 ± 0,09 | 0,37 ± 0,10 | 1,99 ± 0,30 | 1,00 ± 0,28 | 0,09 ± 0,06 | 0,68 ± 0,14 | 1,07 ± 0,19 |
| b130h25 | 1,70 ± 0,30 | 0,00 ± 0,00 | 0,21 ± 0,08 | 0,44 ± 0,13 | 1,86 ± 0,42 | 1,18 ± 0,20 | 0,09 ± 0,05 | 0,80 ± 0,16 | 1,04 ± 0,19 |

### 3. Teto por liga no ano 1 (mil)

| Variante | EPL | VLCS | SPL | NMCS | CBCS | LLCS | CSPL | PPL | máx/mín |
|---|---|---|---|---|---|---|---|---|---|
| atual | 1086 ± 52 | 630 ± 28 | 573 ± 34 | 346 ± 13 | 521 ± 27 | 243 ± 11 | 243 ± 11 | 243 ± 11 | 4,49 ± 0,26 |
| b200 | 761 ± 27 | 541 ± 16 | 516 ± 21 | 400 ± 10 | 488 ± 17 | 316 ± 6 | 335 ± 7 | 280 ± 5 | 2,72 ± 0,08 |
| b150 | 682 ± 12 | 541 ± 16 | 517 ± 23 | 398 ± 8 | 487 ± 16 | 315 ± 6 | 338 ± 10 | 280 ± 6 | 2,44 ± 0,05 |
| b130 | 591 ± 11 | 541 ± 16 | 517 ± 23 | 399 ± 11 | 487 ± 17 | 315 ± 6 | 337 ± 7 | 282 ± 5 | 2,10 ± 0,04 |
| b200h | 761 ± 27 | 541 ± 16 | 515 ± 21 | 398 ± 10 | 490 ± 16 | 315 ± 6 | 338 ± 9 | 279 ± 5 | 2,73 ± 0,09 |
| b150h | 682 ± 12 | 541 ± 16 | 518 ± 18 | 399 ± 10 | 488 ± 17 | 315 ± 6 | 336 ± 9 | 280 ± 5 | 2,44 ± 0,05 |
| b130h | 591 ± 11 | 541 ± 16 | 515 ± 22 | 399 ± 8 | 489 ± 16 | 316 ± 6 | 336 ± 8 | 281 ± 5 | 2,10 ± 0,03 |
| b200h25 | 761 ± 27 | 541 ± 16 | 508 ± 18 | 396 ± 8 | 490 ± 16 | 315 ± 6 | 340 ± 10 | 282 ± 6 | 2,70 ± 0,08 |
| b150h25 | 682 ± 12 | 541 ± 16 | 518 ± 21 | 395 ± 10 | 488 ± 15 | 315 ± 6 | 339 ± 8 | 280 ± 5 | 2,44 ± 0,04 |
| b130h25 | 591 ± 11 | 541 ± 16 | 517 ± 22 | 395 ± 11 | 488 ± 16 | 316 ± 6 | 339 ± 8 | 282 ± 6 | 2,10 ± 0,03 |

### 3. Teto por liga no ano 5 (mil)

| Variante | EPL | VLCS | SPL | NMCS | CBCS | LLCS | CSPL | PPL | máx/mín |
|---|---|---|---|---|---|---|---|---|---|
| atual | 1575 ± 75 | 912 ± 40 | 699 ± 57 | 321 ± 49 | 552 ± 60 | 176 ± 9 | 176 ± 10 | 176 ± 9 | 9,01 ± 0,45 |
| b200 | 948 ± 25 | 686 ± 20 | 598 ± 38 | 377 ± 19 | 488 ± 29 | 252 ± 5 | 272 ± 8 | 259 ± 13 | 3,88 ± 0,08 |
| b150 | 728 ± 14 | 685 ± 19 | 593 ± 54 | 380 ± 25 | 483 ± 22 | 254 ± 6 | 272 ± 9 | 264 ± 20 | 2,99 ± 0,02 |
| b130 | 630 ± 13 | 630 ± 13 | 574 ± 43 | 395 ± 26 | 471 ± 34 | 291 ± 6 | 294 ± 8 | 294 ± 7 | 2,17 ± 0,00 |
| b200h | 946 ± 23 | 686 ± 20 | 560 ± 50 | 385 ± 30 | 493 ± 28 | 252 ± 5 | 277 ± 14 | 261 ± 14 | 3,86 ± 0,08 |
| b150h | 729 ± 14 | 684 ± 19 | 594 ± 30 | 371 ± 21 | 513 ± 27 | 253 ± 5 | 266 ± 9 | 256 ± 11 | 2,97 ± 0,04 |
| b130h | 630 ± 13 | 630 ± 13 | 548 ± 45 | 413 ± 28 | 500 ± 34 | 291 ± 6 | 293 ± 8 | 294 ± 8 | 2,17 ± 0,00 |
| b200h25 | 946 ± 24 | 686 ± 20 | 558 ± 27 | 386 ± 27 | 492 ± 25 | 252 ± 5 | 275 ± 11 | 261 ± 12 | 3,85 ± 0,08 |
| b150h25 | 729 ± 14 | 685 ± 19 | 611 ± 36 | 369 ± 21 | 489 ± 29 | 255 ± 7 | 271 ± 11 | 254 ± 7 | 2,94 ± 0,04 |
| b130h25 | 630 ± 13 | 630 ± 13 | 565 ± 42 | 388 ± 29 | 492 ± 27 | 291 ± 6 | 292 ± 6 | 294 ± 5 | 2,17 ± 0,00 |

### 3. Teto por liga no ano 10 (mil)

| Variante | EPL | VLCS | SPL | NMCS | CBCS | LLCS | CSPL | PPL | máx/mín |
|---|---|---|---|---|---|---|---|---|---|
| atual | 1575 ± 75 | 903 ± 42 | 864 ± 94 | 248 ± 35 | 560 ± 90 | 159 ± 7 | 159 ± 7 | 159 ± 7 | 9,98 ± 0,59 |
| b200 | 1026 ± 19 | 817 ± 24 | 655 ± 73 | 333 ± 37 | 484 ± 57 | 257 ± 5 | 257 ± 5 | 271 ± 17 | 4,00 ± 0,00 |
| b150 | 771 ± 16 | 766 ± 17 | 644 ± 77 | 343 ± 42 | 466 ± 59 | 257 ± 5 | 263 ± 6 | 281 ± 30 | 3,00 ± 0,00 |
| b130 | 666 ± 16 | 666 ± 16 | 574 ± 70 | 405 ± 51 | 441 ± 60 | 308 ± 8 | 308 ± 7 | 321 ± 20 | 2,17 ± 0,00 |
| b200h | 1026 ± 18 | 809 ± 30 | 633 ± 97 | 341 ± 50 | 498 ± 48 | 257 ± 5 | 266 ± 13 | 264 ± 10 | 4,00 ± 0,00 |
| b150h | 770 ± 16 | 756 ± 19 | 665 ± 68 | 318 ± 25 | 508 ± 66 | 257 ± 5 | 257 ± 6 | 265 ± 10 | 3,00 ± 0,00 |
| b130h | 660 ± 15 | 660 ± 15 | 541 ± 64 | 391 ± 50 | 483 ± 64 | 305 ± 7 | 308 ± 11 | 311 ± 11 | 2,17 ± 0,00 |
| b200h25 | 1017 ± 18 | 817 ± 24 | 600 ± 50 | 380 ± 57 | 441 ± 41 | 255 ± 5 | 259 ± 5 | 277 ± 22 | 4,00 ± 0,00 |
| b150h25 | 775 ± 16 | 775 ± 16 | 663 ± 60 | 350 ± 41 | 494 ± 40 | 258 ± 5 | 264 ± 8 | 260 ± 5 | 3,00 ± 0,00 |
| b130h25 | 669 ± 13 | 666 ± 13 | 586 ± 63 | 390 ± 56 | 493 ± 48 | 308 ± 6 | 308 ± 6 | 313 ± 8 | 2,17 ± 0,00 |

### 3b. Teto do pool do VPC no ano 10 (mil)

| Variante | eu | ruc | nor | brl | na | apac |
|---|---|---|---|---|---|---|
| atual | 630 ± 30 | 353 ± 21 | 99 ± 14 | 144 ± 18 | 63 ± 3 | 63 ± 3 |
| b200 | 411 ± 8 | 294 ± 16 | 133 ± 15 | 148 ± 11 | 103 ± 2 | 109 ± 7 |
| b150 | 308 ± 6 | 282 ± 17 | 137 ± 17 | 145 ± 12 | 105 ± 2 | 113 ± 12 |
| b130 | 267 ± 6 | 248 ± 16 | 162 ± 20 | 150 ± 13 | 123 ± 3 | 129 ± 8 |
| b200h | 411 ± 7 | 289 ± 19 | 136 ± 20 | 151 ± 10 | 106 ± 5 | 106 ± 4 |
| b150h | 308 ± 7 | 284 ± 14 | 127 ± 10 | 153 ± 14 | 103 ± 2 | 106 ± 4 |
| b130h | 264 ± 6 | 240 ± 15 | 156 ± 20 | 157 ± 13 | 123 ± 4 | 124 ± 4 |
| b200h25 | 407 ± 7 | 283 ± 10 | 152 ± 23 | 139 ± 9 | 103 ± 2 | 111 ± 9 |
| b150h25 | 310 ± 7 | 288 ± 13 | 140 ± 17 | 150 ± 8 | 106 ± 3 | 104 ± 2 |
| b130h25 | 268 ± 5 | 251 ± 14 | 156 ± 22 | 160 ± 9 | 123 ± 3 | 125 ± 3 |

### 4. Equilíbrio competitivo

| Variante | Campeões distintos Finals/liga | Campeões distintos Major | Gini Finals | Top 60 com vaga |
|---|---|---|---|---|
| atual | 6,3 ± 0,2 | 9,3 ± 0,7 | 0,72 ± 0,01 | 56,1 ± 0,3 |
| b200 | 6,3 ± 0,3 | 10,3 ± 1,0 | 0,72 ± 0,02 | 56,8 ± 0,3 |
| b150 | 6,5 ± 0,2 | 10,5 ± 0,9 | 0,71 ± 0,01 | 56,4 ± 0,5 |
| b130 | 6,5 ± 0,3 | 10,9 ± 1,0 | 0,71 ± 0,02 | 55,8 ± 0,5 |
| b200h | 6,3 ± 0,3 | 10,8 ± 1,0 | 0,72 ± 0,02 | 56,5 ± 0,3 |
| b150h | 6,3 ± 0,2 | 10,9 ± 1,2 | 0,72 ± 0,01 | 56,6 ± 0,4 |
| b130h | 6,2 ± 0,4 | 10,3 ± 1,0 | 0,72 ± 0,02 | 56,4 ± 0,5 |
| b200h25 | 6,3 ± 0,2 | 10,3 ± 0,8 | 0,71 ± 0,01 | 56,4 ± 0,4 |
| b150h25 | 6,3 ± 0,2 | 11,3 ± 1,3 | 0,71 ± 0,01 | 56,2 ± 0,5 |
| b130h25 | 6,3 ± 0,2 | 11,3 ± 1,2 | 0,72 ± 0,02 | 56,0 ± 0,4 |

### 4b. Campeões distintos de Finals por liga (20 semestres)

| Variante | EPL | VLCS | SPL | NMCS | CBCS | LLCS | CSPL | PPL |
|---|---|---|---|---|---|---|---|---|
| atual | 6,6 ± 0,8 | 5,7 ± 0,8 | 5,1 ± 0,6 | 7,3 ± 1,0 | 5,9 ± 0,6 | 5,7 ± 0,6 | 7,0 ± 0,7 | 6,8 ± 0,8 |
| b200 | 7,1 ± 0,7 | 6,1 ± 0,6 | 4,9 ± 0,5 | 7,0 ± 0,6 | 5,9 ± 0,6 | 5,4 ± 0,6 | 6,9 ± 0,8 | 6,8 ± 0,8 |
| b150 | 7,5 ± 0,7 | 5,9 ± 0,7 | 5,3 ± 0,6 | 7,3 ± 0,6 | 6,5 ± 0,7 | 5,9 ± 0,9 | 7,2 ± 0,8 | 6,7 ± 0,8 |
| b130 | 7,1 ± 0,9 | 6,6 ± 0,5 | 5,1 ± 0,5 | 6,8 ± 0,6 | 6,7 ± 0,9 | 5,3 ± 0,8 | 6,8 ± 0,5 | 7,3 ± 0,7 |
| b200h | 6,4 ± 0,9 | 6,0 ± 0,6 | 5,3 ± 0,3 | 7,4 ± 0,7 | 6,5 ± 0,7 | 5,3 ± 0,6 | 6,7 ± 0,8 | 7,1 ± 0,8 |
| b150h | 6,8 ± 0,7 | 5,9 ± 0,8 | 4,8 ± 0,5 | 7,2 ± 0,7 | 6,3 ± 0,6 | 5,5 ± 0,7 | 6,9 ± 0,7 | 6,8 ± 0,7 |
| b130h | 6,9 ± 0,9 | 6,1 ± 0,6 | 5,1 ± 0,6 | 6,8 ± 0,7 | 6,0 ± 0,7 | 5,5 ± 0,5 | 6,7 ± 0,7 | 7,0 ± 0,7 |
| b200h25 | 6,9 ± 0,6 | 6,3 ± 0,6 | 5,2 ± 0,6 | 6,5 ± 0,7 | 6,6 ± 0,9 | 5,5 ± 0,4 | 7,2 ± 0,8 | 6,7 ± 0,9 |
| b150h25 | 7,3 ± 0,9 | 5,9 ± 0,5 | 5,7 ± 0,5 | 6,7 ± 0,7 | 6,1 ± 0,8 | 5,5 ± 0,5 | 7,2 ± 0,8 | 6,4 ± 0,7 |
| b130h25 | 6,7 ± 0,7 | 6,9 ± 0,6 | 4,9 ± 0,4 | 6,5 ± 0,7 | 6,2 ± 0,6 | 5,1 ± 0,5 | 6,9 ± 0,7 | 6,9 ± 0,6 |

### 5. Finanças

| Variante | Crises com vaga/10 anos | Crises (todas)/10 anos | Caixa<0 com vaga (média/sem.) | Caixa<0 VPC | Vendas de vaga/10 anos | Acessos pelo playoff | Folha/teto | Acima do teto (fração) |
|---|---|---|---|---|---|---|---|---|
| atual | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,9 ± 0,1 | 0,3 ± 0,3 | 60,7 ± 3,5 | 0,66 ± 0,01 | 0,09 ± 0,01 |
| b200 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,9 ± 0,2 | 0,3 ± 0,3 | 58,7 ± 3,1 | 0,68 ± 0,01 | 0,05 ± 0,01 |
| b150 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,8 ± 0,1 | 0,3 ± 0,3 | 56,8 ± 2,9 | 0,70 ± 0,01 | 0,05 ± 0,01 |
| b130 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,8 ± 0,2 | 0,2 ± 0,2 | 56,7 ± 2,9 | 0,71 ± 0,01 | 0,03 ± 0,01 |
| b200h | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,9 ± 0,1 | 0,1 ± 0,1 | 59,1 ± 3,5 | 0,68 ± 0,01 | 0,05 ± 0,01 |
| b150h | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,8 ± 0,1 | 0,1 ± 0,1 | 58,2 ± 3,4 | 0,70 ± 0,01 | 0,06 ± 0,01 |
| b130h | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,9 ± 0,2 | 0,3 ± 0,3 | 56,9 ± 2,5 | 0,70 ± 0,01 | 0,05 ± 0,01 |
| b200h25 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,9 ± 0,1 | 0,4 ± 0,3 | 58,9 ± 3,3 | 0,68 ± 0,01 | 0,05 ± 0,01 |
| b150h25 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,8 ± 0,1 | 0,1 ± 0,2 | 57,2 ± 3,9 | 0,70 ± 0,01 | 0,05 ± 0,01 |
| b130h25 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,0 ± 0,0 | 0,8 ± 0,2 | 0,0 ± 0,0 | 57,2 ± 4,2 | 0,71 ± 0,01 | 0,03 ± 0,01 |

### 5b. Folha/teto médio por liga (franquias com vaga)

| Variante | EPL | VLCS | SPL | NMCS | CBCS | LLCS | CSPL | PPL |
|---|---|---|---|---|---|---|---|---|
| atual | 0,39 ± 0,02 | 0,51 ± 0,02 | 0,58 ± 0,04 | 0,81 ± 0,03 | 0,61 ± 0,04 | 0,87 ± 0,02 | 0,87 ± 0,01 | 0,86 ± 0,01 |
| b200 | 0,57 ± 0,02 | 0,58 ± 0,02 | 0,65 ± 0,04 | 0,76 ± 0,02 | 0,65 ± 0,03 | 0,75 ± 0,02 | 0,75 ± 0,02 | 0,79 ± 0,01 |
| b150 | 0,68 ± 0,02 | 0,60 ± 0,02 | 0,67 ± 0,04 | 0,76 ± 0,02 | 0,64 ± 0,02 | 0,76 ± 0,02 | 0,76 ± 0,02 | 0,79 ± 0,02 |
| b130 | 0,71 ± 0,02 | 0,64 ± 0,02 | 0,68 ± 0,04 | 0,75 ± 0,02 | 0,65 ± 0,03 | 0,74 ± 0,03 | 0,74 ± 0,02 | 0,75 ± 0,02 |
| b200h | 0,57 ± 0,02 | 0,59 ± 0,02 | 0,67 ± 0,04 | 0,74 ± 0,02 | 0,64 ± 0,03 | 0,77 ± 0,02 | 0,75 ± 0,02 | 0,79 ± 0,01 |
| b150h | 0,68 ± 0,01 | 0,59 ± 0,02 | 0,66 ± 0,03 | 0,76 ± 0,02 | 0,64 ± 0,02 | 0,77 ± 0,02 | 0,75 ± 0,02 | 0,79 ± 0,01 |
| b130h | 0,71 ± 0,01 | 0,64 ± 0,02 | 0,69 ± 0,03 | 0,74 ± 0,03 | 0,65 ± 0,02 | 0,74 ± 0,02 | 0,73 ± 0,02 | 0,76 ± 0,01 |
| b200h25 | 0,57 ± 0,01 | 0,59 ± 0,02 | 0,68 ± 0,03 | 0,74 ± 0,02 | 0,65 ± 0,02 | 0,77 ± 0,02 | 0,75 ± 0,02 | 0,78 ± 0,01 |
| b150h25 | 0,66 ± 0,02 | 0,60 ± 0,02 | 0,65 ± 0,03 | 0,77 ± 0,03 | 0,65 ± 0,02 | 0,77 ± 0,01 | 0,75 ± 0,02 | 0,78 ± 0,01 |
| b130h25 | 0,73 ± 0,02 | 0,65 ± 0,02 | 0,68 ± 0,04 | 0,75 ± 0,03 | 0,64 ± 0,03 | 0,74 ± 0,02 | 0,73 ± 0,02 | 0,76 ± 0,01 |

### 6. Vagas nos playoffs do Major por liga (20 Majors, 8 vagas cada)

| Variante | EPL | VLCS | SPL | NMCS | CBCS | LLCS | CSPL | PPL | 6 pequenas | Fora da Europa |
|---|---|---|---|---|---|---|---|---|---|---|
| atual | 61,1 ± 3,2 | 41,6 ± 3,7 | 19,2 ± 3,1 | 6,4 ± 2,0 | 13,0 ± 3,5 | 4,4 ± 1,7 | 6,4 ± 2,0 | 7,9 ± 2,5 | 57,3 ± 3,2 | 31,7 ± 4,6 |
| b200 | 60,8 ± 3,0 | 38,2 ± 3,3 | 16,6 ± 2,5 | 9,3 ± 2,5 | 13,0 ± 3,7 | 4,7 ± 1,1 | 6,4 ± 1,8 | 10,9 ± 2,1 | 61,0 ± 4,2 | 35,1 ± 3,7 |
| b150 | 56,7 ± 3,2 | 42,2 ± 4,4 | 16,5 ± 3,2 | 10,5 ± 2,6 | 12,3 ± 2,4 | 3,7 ± 1,5 | 7,3 ± 1,5 | 10,9 ± 3,3 | 61,1 ± 3,0 | 34,1 ± 3,4 |
| b130 | 52,4 ± 4,8 | 42,6 ± 3,4 | 17,1 ± 3,8 | 12,3 ± 3,3 | 11,2 ± 2,9 | 4,5 ± 2,0 | 6,8 ± 1,4 | 13,1 ± 3,8 | 65,0 ± 3,4 | 35,6 ± 3,9 |
| b200h | 56,4 ± 3,5 | 42,4 ± 4,6 | 17,7 ± 4,5 | 9,5 ± 3,5 | 12,5 ± 1,9 | 5,4 ± 1,5 | 5,6 ± 2,0 | 10,5 ± 1,7 | 61,2 ± 5,1 | 34,0 ± 3,1 |
| b150h | 53,9 ± 4,1 | 39,4 ± 5,2 | 20,7 ± 4,2 | 8,1 ± 1,3 | 14,6 ± 2,6 | 6,5 ± 1,5 | 5,4 ± 1,4 | 11,4 ± 2,5 | 66,7 ± 3,3 | 37,9 ± 3,2 |
| b130h | 47,6 ± 5,1 | 44,4 ± 3,3 | 14,3 ± 2,7 | 12,3 ± 2,3 | 13,5 ± 2,7 | 7,4 ± 1,8 | 7,8 ± 2,3 | 12,7 ± 1,8 | 68,0 ± 4,4 | 41,4 ± 3,1 |
| b200h25 | 60,1 ± 3,2 | 43,1 ± 4,8 | 14,7 ± 2,5 | 11,5 ± 2,7 | 9,9 ± 1,9 | 4,2 ± 1,2 | 6,0 ± 1,7 | 10,5 ± 2,2 | 56,7 ± 4,0 | 30,6 ± 2,5 |
| b150h25 | 52,2 ± 5,5 | 42,1 ± 4,2 | 18,9 ± 3,2 | 11,6 ± 2,0 | 13,4 ± 2,4 | 5,0 ± 1,1 | 7,3 ± 2,3 | 9,6 ± 2,4 | 65,7 ± 4,6 | 35,3 ± 4,3 |
| b130h25 | 51,6 ± 3,8 | 41,9 ± 4,0 | 17,3 ± 3,3 | 11,6 ± 2,9 | 15,4 ± 2,4 | 3,5 ± 1,1 | 6,3 ± 1,4 | 12,3 ± 2,5 | 66,5 ± 5,0 | 37,5 ± 3,9 |

### Diferença pareada contra atual (mesma seed)

| Variante | Fuga média | Fuga ano 10 | Top 60 no VPC (média) | Vagas PO Major 6 pequenas | Campeões Major |
|---|---|---|---|---|---|
| b200 | -1,6 ± 0,7 | -1,8 ± 2,2 | -0,7 ± 0,4 | 3,7 ± 4,9 | 1,0 ± 1,0 |
| b150 | -0,5 ± 1,0 | -2,0 ± 1,6 | -0,3 ± 0,6 | 3,9 ± 3,8 | 1,2 ± 1,1 |
| b130 | -1,5 ± 1,1 | -1,6 ± 2,4 | 0,3 ± 0,6 | 7,7 ± 4,2 | 1,6 ± 1,4 |
| b200h | -1,0 ± 0,8 | -1,6 ± 2,4 | -0,4 ± 0,4 | 3,9 ± 4,6 | 1,5 ± 1,1 |
| b150h | -1,3 ± 0,9 | -2,5 ± 2,3 | -0,5 ± 0,6 | 9,4 ± 3,4 | 1,7 ± 1,2 |
| b130h | -2,2 ± 1,1 | -3,3 ± 2,4 | -0,3 ± 0,5 | 10,7 ± 6,7 | 1,1 ± 1,5 |
| b200h25 | -1,2 ± 0,9 | -2,0 ± 2,3 | -0,3 ± 0,3 | -0,5 ± 5,0 | 1,0 ± 1,1 |
| b150h25 | -1,6 ± 0,9 | -1,7 ± 1,7 | -0,1 ± 0,6 | 8,5 ± 5,3 | 2,0 ± 1,3 |
| b130h25 | -2,2 ± 0,8 | -3,5 ± 2,3 | 0,1 ± 0,3 | 9,2 ± 5,1 | 2,0 ± 1,6 |

### Resumo das métricas principais

| Variante | Fuga ano 5 | Fuga ano 10 | Fuga média | Top 60 no VPC (média) | Top 100 no VPC ano 10 | Teto máx/mín ano 10 | Campeões Major | Gini Finals | Vagas PO Major 6 pequenas | Folha/teto |
|---|---|---|---|---|---|---|---|---|---|---|
| atual | 11,5 ± 1,6 | 13,7 ± 1,9 | 9,9 ± 0,7 | 3,9 ± 0,3 | 7,3 ± 1,4 | 9,98 ± 0,59 | 9,3 ± 0,7 | 0,72 ± 0,01 | 57,3 ± 3,2 | 0,66 ± 0,01 |
| b200 | 8,7 ± 1,2 | 11,9 ± 1,8 | 8,3 ± 0,6 | 3,2 ± 0,3 | 6,3 ± 1,6 | 4,00 ± 0,00 | 10,3 ± 1,0 | 0,72 ± 0,02 | 61,0 ± 4,2 | 0,68 ± 0,01 |
| b150 | 10,3 ± 1,2 | 11,7 ± 1,6 | 9,4 ± 0,8 | 3,6 ± 0,5 | 6,4 ± 2,1 | 3,00 ± 0,00 | 10,5 ± 0,9 | 0,71 ± 0,01 | 61,1 ± 3,0 | 0,70 ± 0,01 |
| b130 | 8,9 ± 1,5 | 12,1 ± 1,8 | 8,4 ± 0,9 | 4,2 ± 0,5 | 7,2 ± 2,1 | 2,17 ± 0,00 | 10,9 ± 1,0 | 0,71 ± 0,02 | 65,0 ± 3,4 | 0,71 ± 0,01 |
| b200h | 10,3 ± 1,0 | 12,1 ± 1,1 | 8,9 ± 0,5 | 3,5 ± 0,3 | 6,4 ± 1,5 | 4,00 ± 0,00 | 10,8 ± 1,0 | 0,72 ± 0,02 | 61,2 ± 5,1 | 0,68 ± 0,01 |
| b150h | 9,9 ± 1,5 | 11,3 ± 1,2 | 8,6 ± 0,7 | 3,4 ± 0,4 | 6,6 ± 2,0 | 3,00 ± 0,00 | 10,9 ± 1,2 | 0,72 ± 0,01 | 66,7 ± 3,3 | 0,70 ± 0,01 |
| b130h | 7,1 ± 1,2 | 10,4 ± 2,0 | 7,7 ± 0,9 | 3,6 ± 0,5 | 6,7 ± 1,6 | 2,17 ± 0,00 | 10,3 ± 1,0 | 0,72 ± 0,02 | 68,0 ± 4,4 | 0,70 ± 0,01 |
| b200h25 | 9,3 ± 1,1 | 11,7 ± 1,3 | 8,7 ± 0,6 | 3,6 ± 0,4 | 7,7 ± 1,5 | 4,00 ± 0,00 | 10,3 ± 0,8 | 0,71 ± 0,01 | 56,7 ± 4,0 | 0,68 ± 0,01 |
| b150h25 | 8,9 ± 1,2 | 12,0 ± 1,6 | 8,4 ± 0,7 | 3,8 ± 0,5 | 8,1 ± 2,2 | 3,00 ± 0,00 | 11,3 ± 1,3 | 0,71 ± 0,01 | 65,7 ± 4,6 | 0,70 ± 0,01 |
| b130h25 | 9,4 ± 1,1 | 10,2 ± 2,0 | 7,8 ± 0,6 | 4,0 ± 0,4 | 7,4 ± 1,7 | 2,17 ± 0,00 | 11,3 ± 1,2 | 0,72 ± 0,02 | 66,5 ± 5,0 | 0,71 ± 0,01 |

## Leitura

### Tetos

A faixa prende os tetos como desenhado. Na 200%/50%, a EPL para em 1,03 milhão e as ligas pequenas sobem para 257 mil. Na 130%/60%, EPL e VLCS param juntas em 666 mil e o piso fica em 308 mil.
O teto bruto da EPL continua subindo pelo fator. Ele só não aparece. Na 150% e na 130%, EPL e VLCS ficam iguais, presas no máximo. O dinheiro do coeficiente deixa de diferenciar as duas primeiras.
A folha da EPL passa de 39% para 57% a 71% do teto. A das ligas pequenas cai de 87% para 74% a 79%. As equipes acima do teto no fim do semestre caem de 9% para 3% a 6%.

### Fuga de talentos

O efeito existe, mas é pequeno. Na diferença pareada, a fuga média cai 1,6 ± 0,7 (b200), 1,5 ± 1,1 (b130) e 2,2 ± 1,1 (b130h). A b150 sozinha não se separa do ruído (0,5 ± 1,0). No ano 10, nenhuma variante tem diferença pareada fora do ruído com folga.
O motivo está na origem. A SPL e a NMCS respondem por 8,3 dos 9,9 jogadores. Os nórdicos são residentes da EPL pela regra "eu", então não ocupam vaga de import e o bônus de casa vale para eles na EPL também. A SPL já tem teto alto (864 mil no ano 10 hoje, perto da VLCS), então a faixa não muda o lado dela.
A fuga das Américas e da Ásia cai de 1,6 para 0,9 a 1,5. É o grupo onde o teto pesava mais, mas ele já era pequeno.
O bônus de casa ajuda pouco e sem padrão claro. 15% melhora a b150 e a b130, piora um pouco a b200. 25% não é melhor que 15%.

### Jogadores fortes no VPC

Não há aumento. O top 60 no VPC tem média de 3,9 hoje e fica entre 3,2 e 4,2 nas variantes. A b130 sem bônus tem 4,2 ± 0,5, a única acima de hoje, e a diferença pareada é de 0,3 ± 0,6.
O motivo "teto" é zero em todas as variantes, com uma exceção de 0,01 jogador na b130h. A renovação negada por falta de teto nunca levou um top 100 ao VPC.
Os caminhos principais são o fim de ciclo (0,9 a 1,4 jogadores do top 60), a queda da equipe (0,6 a 0,9) e o disband (0,5 a 0,7). A faixa não muda nenhum deles de forma clara.
Um limite: o motivo "ciclo" ou "disband" não diz por que o jogador solto assinou com o VPC e não com uma franquia. Parte disso pode ser falta de espaço nas franquias. Medir isso pede guardar as ofertas recusadas.

### Equilíbrio e Major

Campeões distintos do Major sobem de 9,3 para 10,3 a 11,3 (pareado, +1,0 a +2,0, no limite do ruído). O Gini dos títulos de Finals não muda (0,71 a 0,72). Campeões distintos de Finals por liga também não (6,2 a 6,5).
Nos playoffs do Major, a EPL cai de 61 para 48 a 61 vagas em 160. As 6 ligas pequenas sobem de 57 para 57 a 68. A b130h é a que mais espalha: EPL 48, fora da Europa 41 (hoje 32).

### Finanças

Nenhuma variante mostra risco. Nenhuma franquia com vaga fechou semestre com caixa negativo. Vendas de vaga: 0 a 0,4 em 10 anos, como hoje. No VPC, cerca de 0,9 equipe por semestre com caixa negativo, igual em todas.
Os acessos pelo playoff caem um pouco com a faixa (de 61 para 57 a 59 em 10 anos). A causa não foi isolada. O teto do VPC europeu também cai, de 630 mil para 264 a 411 mil no ano 10.

## Recomendação

Adotar a faixa 130%/60% com bônus de casa de 15% (b130h), se o objetivo for espalhar o nível e o Major. Ela tem a menor fuga (7,7 ± 0,9 contra 9,9 ± 0,7), o Major menos europeu e nenhum sinal de jogadores fortes presos no VPC ou de franquias quebrando.
Se o usuário quiser que o coeficiente ainda separe EPL e VLCS em dinheiro, a b200h é o meio-termo. Ela perde pouco na fuga (8,9) e mantém a EPL cerca de 25% acima da VLCS.
Não esperar que a faixa resolva a fuga sozinha. A maior parte dela é SPL e NMCS indo para EPL e VLCS. Para isso, as alavancas são outras e precisam de estudo próprio:
- tirar os nórdicos da residência da EPL (hoje contam como residentes das duas ligas) ou não dar a eles o bônus de casa fora da NMCS;
- um limite de imports por liga de origem, ou um bônus de casa que valha para a região do VPC (CIS para SPL e VLCS);
- olhar o fim de ciclo, que é a maior porta para o VPC.

## Preocupações

- O passo de 3% e o teto de partida puxado foram medidos juntos com a faixa. Não sei quanto de cada efeito vem de cada peça.
- Com a 130% e a 150%, EPL e VLCS ficam presas no máximo quase o tempo todo. O fator de dinheiro dessas ligas vira número escondido. Na interface, o teto exibido não mudaria mais com o coeficiente.
- A média que define a faixa é a dos tetos brutos. Ela sobe com o fator da EPL, que pode chegar a 1,6, mesmo quando o teto da EPL já está preso. Isso puxa o piso para cima com o tempo. É desejável aqui, mas é bom saber.
- O bônus de casa usa a residência. Quem é "formado em casa" numa liga estrangeira ganha o bônus lá também.
- A crise (t.crisis) não ocorreu em nenhuma corrida. A métrica de crise não discrimina nada neste cenário.
- Os outros agentes mexem em league.js (playoff de acesso) e market.js (teto de empréstimo). O código das opções é curto e fica atrás de `st.fr.band` e `st.fr.home`: capInit, capMin, capOf, money e duas linhas em acceptP e renewP.
