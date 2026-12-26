# Cenário franquia

A franquia é o terceiro jeito de começar uma temporada, ao lado do "Cenário atual" e do "Do zero". Em vez do circuito
aberto, com organizadoras e convites, o CS vira um sistema de ligas, como no LoL. Cada liga tem vagas fixas. Quem não
tem vaga joga o Ascend e espera a sua chance.

Para jogar, escolha "Franquia" na tela inicial antes de começar a temporada. O cenário parte da sua base (a que você
salvou no editor, ou a padrão). As regras de detalhe estão no design, em
[superpowers/specs/2026-12-26-cenario-franquia-design.md](superpowers/specs/2026-12-26-cenario-franquia-design.md).
O código fica em `js/core/league.js`.

## As ligas

São 8 ligas e 62 vagas no começo.

| Liga | Vagas | Quem é da casa |
|---|---|---|
| Europeia | 10 | Europa fora da Rússia e da CEI |
| Russa | 8 | Rússia |
| CEI | 6 | Ucrânia, Cazaquistão, Belarus e vizinhos |
| Nórdica | 8 | Dinamarca, Suécia, Noruega, Finlândia e Islândia |
| Brasileira | 8 | Brasil |
| Latina | 6 | América hispânica |
| Norte-americana | 8 | Estados Unidos e Canadá |
| Ásia-Pacífico | 8 | Resto da Ásia e Oceania |

Algumas orgs mudam ao entrar no cenário. A FlipSid3 vira PARIVISION, a Winstrike vira 1win, a GODSENT vira BC.Game e a
Gambit vira BetBoom Team. A FaZe vai para as Américas. Algumas orgs inativas voltam, e quatro orgs novas nascem sem
elenco e montam o time com quem estiver livre.

Se uma org fundadora não existe na sua base, a vaga vai para a primeira org do Ascend daquela liga.

## O Ascend

As 44 orgs sem vaga ficam em 6 Ascends. Alguns alimentam duas ligas: o da Rússia e da CEI, e o do Brasil e da Latina.
Nesses, cada org disputa a vaga da própria liga.

O Ascend roda em segundo plano. Ele não aparece nas notícias nem na tela inicial. Você acompanha pela aba de torneios
ou pela tela Mundo → Ligas. A tabela final do Ascend é a fila para as vagas da liga.

## O semestre

| Semanas | O que acontece |
|---|---|
| 1 a 9 | Turno da liga e do Ascend, uma rodada MD3 por semana |
| 10 | Copa do turno: os 4 primeiros do turno, semifinais MD3 e final MD5 |
| 11 e 12 | MSI: os dois finalistas de cada copa do turno, 16 equipes. Suíço e depois playoffs de 8 |
| 13 a 21 | Returno |
| 22 | Playoffs da liga: os 4 primeiros da tabela somada |
| 23 | Sem jogos |
| 24 a 26 | Major de 24 equipes, em três fases |
| 27 | Janela de transferências |

Liga com menos de 10 equipes folga em algumas semanas. Não há torneios de organizadora, classificatórios nem RMR. A Copa
das Nações continua no fim do ano.

A liga é online, em estúdio, sem viagem e sem visto. O MSI e o Major são presenciais.

## A tela inicial

Na franquia, a tela inicial mostra a tabela da liga ao lado dos jogos da semana. O seletor troca entre as 8 ligas. Sem
escolha, aparece a liga da sua equipe no modo gestor. Na semana de copa, playoffs, MSI ou Major, a chave aparece no
lugar da tabela.

A tela Mundo → Ligas mostra todas as tabelas, o teto e o piso de cada liga, o coeficiente e a fila de cada Ascend.

## Vagas no Major

Cada liga tem um coeficiente. Ele soma os pontos das equipes da liga no MSI e no Major dos últimos 4 semestres,
divididos pelo número de equipes dela em cada evento. Vitória vale 2 pontos. Chegar aos playoffs, à semifinal e à final
dá bônus, e o título dá mais. O MSI vale 75% do Major.

No começo, o coeficiente sai do VRS das 4 melhores equipes de cada liga. Essa semente some aos poucos até o 5º
semestre.

| Posição no coeficiente | 1º | 2º | 3º | 4º | 5º a 8º |
|---|---|---|---|---|---|
| Vagas no Major | 6 | 4 | 3 | 3 | 2 |

Dentro da liga, as vagas vão para o campeão dos playoffs, o vice, os semifinalistas e depois a tabela. Os campeões das
8 ligas entram direto na fase 2 do Major.

## Imports

Cada equipe pode ter até 2 titulares de fora da liga. Quem joga 4 semestres numa liga passa a ser da casa nela. Equipe
que já começa com mais de 2 mantém os contratos, mas não contrata outro import. Org do Ascend segue o limite da liga
que ela quer disputar.

## Dinheiro

Cada liga tem um teto salarial sobre a folha de titulares e reservas. No começo, ele vale 1,1 vez a folha da 2ª
equipe mais cara entre as fundadoras (em liga de 6, a da mais cara). Uma contratação que passa do teto é recusada, para
a IA e para você, com a mensagem "Teto salarial: ...".

Algumas exceções:

- Quem já começa acima do teto mantém os contratos até o fim. Só não pode somar salário.
- Renovar com um jogador do elenco pode passar do teto, com aumento de até 20%.
- O jogador local criado para a equipe ter 5 assina pelo mínimo se o salário dele não couber.

O teto anda com a liga. A cada semestre, as 3 ligas mais bem colocadas no coeficiente ganham 5% e as 3 piores perdem
5%. O fator fica entre 0,6 e 1,6 vez o valor de partida. Os prêmios da liga usam o mesmo fator.

Cada equipe com vaga recebe uma cota de 40% do teto por semestre. Quem fecha o semestre com a folha abaixo do piso paga
a diferença como multa. O piso é metade da folha mediana das fundadoras, vezes o fator.

Org do Ascend segue o teto da liga que ela quer disputar, mas não tem piso nem cota.

## Vagas que mudam de dono

Uma franquia em crise ou com caixa negativo na janela põe a vaga à venda. O preço é 1,5 vez o teto da liga. A primeira
da fila do Ascend que tem o dinheiro compra. Se ninguém puder, um investidor entrega a vaga para a primeira da fila. Quem
vende vai para o Ascend com o elenco.

Se uma org fecha ou sai do CS, a vaga vai para a primeira da fila, sem custo. A troca acontece na virada do semestre.

Uma liga que fica 4 semestres seguidos entre as 2 primeiras do coeficiente ganha 2 vagas, até 12. As vagas novas vão
para as duas primeiras da fila. Não há rebaixamento.

## Modo gestor

Tudo vale também para você. O mercado recusa a contratação que passa do teto ou que seria o 3º import, com a
mensagem do motivo. A tela Ligas mostra o teto e o piso da sua liga.

## Medições

Dez anos (20 semestres) com as sementes 3, 7 e 11, a partir de `tests/fixtures/franquia-db.json`, em 26/12/2026.

### Campeões

Campeões dos playoffs de cada liga em 20 semestres. O número é de campeões diferentes, e depois o maior vencedor.

| Liga | Semente 3 | Semente 7 | Semente 11 |
|---|---|---|---|
| Europeia | 8 (Vitality 8) | 7 (Vitality 7) | 7 (MOUZ 6) |
| Russa | 7 (Spirit 7) | 6 (Spirit 7) | 5 (PARIVISION 6) |
| CEI | 6 (NAVI 6) | 5 (NAVI 8) | 4 (fnatic 8) |
| Nórdica | 7 (100 Thieves 5) | 7 (Astralis 7) | 8 (Astralis 5) |
| Brasileira | 7 (MIBR 4) | 6 (MIBR 5) | 5 (MIBR 11) |
| Latina | 7 (9z 6) | 4 (Isurus 12) | 6 (BESTIA 7) |
| Norte-americana | 9 (TSM 6) | 8 (Liquid 5) | 7 (Wildcard 5) |
| Ásia-Pacífico | 7 (MongolZ 11) | 8 (Vici 7) | 8 (MongolZ 6) |

Major por liga do campeão: semente 3, Europeia 14, Russa 5 e CEI 1. Semente 7, Europeia 14, Russa 4, Nórdica 1 e
Brasileira 1. Semente 11, Europeia 12 e Russa 8. O MSI tem o mesmo desenho: Europeia de 9 a 14, Russa de 4 a 9, e no
máximo 2 títulos para as outras.

### Coeficiente e vagas no Major

A Europeia fica em 1º quase o tempo todo, com 6 vagas. A Russa fica em 2º, com 4 (na semente 11 ela passa a Europeia
por alguns semestres). Brasileira, CEI e Nórdica dividem as 3 vagas do 3º e do 4º. Norte-americana, Ásia-Pacífico e
Latina ficam com 2 vagas em todos os semestres das três sementes.

### Vagas que mudaram de dono

| | Semente 3 | Semente 7 | Semente 11 |
|---|---|---|---|
| Vaga de org que fechou ou saiu do CS | 17 | 17 | 24 |
| Venda por crise ou caixa negativo | 0 | 0 | 0 |
| Vagas de expansão | 4 | 5 | 7 |
| Vagas no fim (eu, ru, cei, nor, br, lat, na, apac) | 12, 9, 6, 8, 8, 5, 8, 8 | 12, 10, 6, 8, 8, 5, 8, 8 | 12, 11, 6, 8, 8, 6, 8, 8 |

Europeia e Russa ganham a expansão no 4º semestre nas três sementes. Nenhuma liga passou de 12.

### Teto salarial

O fator de dinheiro separa as ligas rápido. Do 6º ano em diante, Europeia e Russa ficam em 1,6 e Latina,
Norte-americana e Ásia-Pacífico ficam em 0,6. No 10º ano, a folha média das equipes com vaga é de 39% a 55% do teto na
Europeia e na Russa, e de 94% a 108% do teto nas três ligas de baixo. De 6 a 12 equipes ficam com `capGrand` a cada
semestre, e de 0 a 18 jogadores locais assinam pelo mínimo (`capFill`).

### Os 60 melhores jogadores

| | 2º ano | Ano 10, semente 3 | Ano 10, semente 7 | Ano 10, semente 11 |
|---|---|---|---|---|
| Em equipe com vaga | 54 a 55 | 45 | 43 | 47 |
| No Ascend ou em equipe sem liga | 5 | 6 | 14 | 12 |
| Livres | 0 a 1 | 9 | 3 | 1 |

### Imports

No 1º semestre, 5 equipes com vaga têm 3 imports (regra de transição). Depois disso, quase todas têm 0, 1 ou 2. Há de
5 a 10 casos de 3 imports em 19 semestres, sempre de elencos que já tinham esses titulares.

### O que as medições mostram

- Equipes criadas ou reativadas pelo mercado no meio da temporada ficam sem liga. Chegam a 6 a 18 equipes por semente.
  Elas não jogam liga nem Ascend, e fora de liga não há teto nem limite de imports. Parte dos 60 melhores vai para elas.
- Nenhuma vaga foi vendida por crise ou caixa negativo. Todas as trocas vieram de orgs que fecharam ou saíram do CS.
- Russa e Latina perdem vagas quando a fila do Ascend fica vazia: a vaga de quem fecha some.
- O dinheiro só cresce. O caixa mediano das equipes vai de cerca de 0,8 milhão no 1º semestre para 4,4 a 5 milhões no
  10º ano, e o maior caixa fica entre 14 e 18 milhões.
- Europeia e Russa ganham quase todos os Majors e MSIs. O teto alto delas e o fator de 0,6 das outras reforçam isso.
