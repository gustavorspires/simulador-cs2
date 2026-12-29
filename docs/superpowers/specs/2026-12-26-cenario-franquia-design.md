# Cenário franquia: design

Terceiro cenário de temporada, ao lado de "atual" e "do zero". O circuito aberto de organizadoras dá lugar a ligas
nacionais e regionais com vagas fixas, no molde do LoL, e a um Ascend por liga que roda em segundo plano.


## Nomes (task 18)

Os ids internos não mudam (ligas eu, ru, cei, nor, br, lat, na, apac; pools eu, ruc, nor, brl, na, apac; tiers liga,
msi, asc, major). O que o jogador vê:

| Id | Sigla | Nome completo | Copa do turno | Sede da copa e dos Finals |
|---|---|---|---|---|
| eu | EPL | European Premier League | EPL Cup | Berlin (Max-Schmeling-Halle) |
| ru | VLCS | Vysshaya Liga po Counter-Strike | Kubok VLCS | Moscow (Megasport Arena) |
| cei | SPL | SND Premier-liha | Kubok SPL | Almaty (Almaty Arena) |
| nor | NMCS | Nordiska Mästerskapsserien i Counter-Strike | NMCS-cupen | Stockholm (Hovet) |
| br | CBCS | Campeonato Brasileiro de Counter-Strike | Copa CBCS | São Paulo (Ginásio do Ibirapuera) |
| lat | LLCS | Liga Latinoamericana de Counter-Strike | Copa LLCS | Buenos Aires (Movistar Arena) |
| na | CSPL | Counter-Strike Professional League | CSPL Cup | New York (Hammerstein Ballroom) |
| apac | PPL | Pacific Professional League | PPL Cup | Shanghai (Oriental Sports Center) |

Os playoffs finais se chamam Finals ("EPL Finals 2027.1"). O Ascend virou VPC (Valve Professional Circuit): VPC Europe,
VPC CIS, VPC Nordic, VPC LatAm, VPC North America e VPC APAC. O MSI virou Valve Premier Cup e o Major virou Valve Major,
os dois com cidade em inglês e ano no nome. A copa do turno é em LAN num estúdio na cidade da liga e os Finals são em
LAN numa arena; a liga e o VPC seguem online. Nas seções abaixo, Ascend, MSI e playoffs finais são esses eventos.

## Base de partida

O cenário parte da base do usuário (a base salva do editor, ou a padrão). A referência dos números abaixo é a base
que o usuário montou com movimentos reais noticiados, guardada em `tests/fixtures/franquia-db.json` (versão 10 do
editor, 618 jogadores e 133 equipes).

Antes de criar a temporada, `buildFranchise` transforma uma cópia da base:

| Mudança | Orgs |
|---|---|
| Nome novo, mesmo elenco | FlipSid3 Tactics vira PARIVISION, Winstrike vira 1win, GODSENT vira BC.Game, Gambit vira BetBoom Team |
| Região nova (a da liga) | FaZe Clan vai para as Américas, DEPO para a Europa, Sashi para a Europa |
| Org inativa que volta | Isurus, OG, Monte, ENCE, HAVU, ECSTATIC, Copenhagen Wolves, Apeks, Fluxo, ODDIK, Bounty Hunters, Cloud9, Party Astronauts, ELV |
| Org nova, sem elenco | HellRaisers (UA), AVANGAR (KZ), K23 (KZ), 00 Nation (SE) |

Na franquia não há `fillStart` na criação (task 23): os tetos saem da folha da base como veio (equipe vazia conta 0),
depois vem o desmonte (`teardown`, seção Dinheiro), e a temporada começa na semana 0. Org sem elenco fica vazia até a
semana 0, quando monta o time no mercado livre (`MK.preMarket`) e, se faltar gente, com o preenchimento automático
(`fillTeam`: livres e jogadores do cenário local).

## Ligas

A liga de uma org sai da origem da org, quando conhecida, e só depois da maioria do elenco. O VRS segue o elenco: org
sem elenco não tem VRS e só ganha vaga fundadora quando a liga não tem times com elenco suficientes. As vagas
fundadoras estão fixadas por nome.

| Liga | Região | Residentes | Vagas | Orgs fundadoras |
|---|---|---|---|---|
| Europeia | Europa | Europa fora de Rússia e CEI | 10 | MOUZ, Team Vitality, Aurora, Falcons, FUT Esports, G2 Esports, Eternal Fire, BIG, SINNERS, JiJieHao |
| Russa | Europa | RU | 8 | Team Spirit, BetBoom Team, Nemiga, 1win, PARIVISION, HOTU, Virtus.pro, K27 |
| CEI | Europa | UA, KZ, BY, UZ, KG, TJ, TM, AM, GE, AZ, MD | 6 | Natus Vincere, fnatic, B8, Inner Circle, DEPO, Passion UA |
| Nórdica | Europa | DK, SE, NO, FI, IS | 8 | Astralis, Ninjas in Pyjamas, HEROIC, 100 Thieves, North, FOKUS, Metizport, EYEBALLERS |
| Brasileira | Américas | BR | 8 | FURIA, Legacy, MIBR, DENDELE, Imperial Esports, paiN Gaming, LOUD, Galorys |
| Latina | Américas | América hispânica (AR, CL, UY, MX, PE, CO, VE, EC, BO, PY, GT, CR) | 6 | 9z Team, BESTIA, ShindeN, Isurus, KRÜ Esports, Leviatán |
| Norte-americana | Américas | US, CA | 8 | Team Liquid, M80, NRG, TSM, Evil Geniuses, FaZe Clan, Complexity, Wildcard |
| Ásia-Pacífico | Ásia | resto da Ásia e Oceania | 8 | The MongolZ, FlyQuest, Chinggis Warriors, Lynn Vision, TYLOO, Paper Rex, Team Secret, The Huns |

São 62 vagas. Uma org da base que não aparece em nenhuma lista (criada pelo usuário no editor, por exemplo) cai pela
regra geral e vai para o Ascend da liga dela.

### Pontuação e desempate

Atualização (task 19): a liga e o VPC jogam MD1 e a tabela conta vitórias (1 ponto por vitória; desempate: vitórias,
confronto direto, saldo de rounds, VRS). Cada metade do semestre é um todos contra todos completo com
`legsPerHalf(n) = max(1, min(4, floor(18 / r)))` turnos, em 1 ou 2 rodadas por semana nas semanas 1-9 e 13-21. A
pontuação do vôlei abaixo ficou só como opção interna (`opts.ligaBo: 3`), usada nos testes.

Texto original: a tabela da liga e do Ascend pontua como no vôlei. Nas séries MD3, o 2-0 dá 3 pontos ao vencedor e nenhum ao perdedor;
o 2-1 dá 2 ao vencedor e 1 ao perdedor. Por mapas: quem vence sem perder mapa leva 3; quem vence perdendo mapa leva 2,
e o perdedor que venceu mapa leva 1 (numa MD1, 3 e 0). A mesma regra vale no total e no turno, que define a copa.

Desempate, nesta ordem:

1. pontos;
2. confronto direto: pontos nos jogos entre os empatados (com 3 ou mais, uma mini-tabela entre eles; no turno, só os
   jogos do turno);
3. saldo de mapas;
4. saldo de rounds;
5. VRS (o da última rodada jogada);
6. ordem das vagas no evento.

Num save antigo, o saldo de rounds ausente conta como 0 e os pontos já gravados não são recalculados.

## Ascend

Cada pool de Ascend alimenta as ligas indicadas. Ele roda em segundo plano: não entra no feed, nas notícias nem na
tela inicial, e só aparece na aba de torneios.

| Ascend | Ligas que alimenta | Orgs |
|---|---|---|
| Europeia | Europeia | GamerLegion, Luminosity, Envy, Sangal, Illuminar Gaming, Phantom, SAW, UNiTY, KOI, OG |
| Russa e CEI | Russa, CEI | Nemesis, magic, forZe, Nuclear TigeRES, Monte, HellRaisers, AVANGAR, K23 |
| Nórdica | Nórdica | Alliance, ENCE, HAVU, ECSTATIC, Copenhagen Wolves, Apeks, BC.Game, SK Gaming, Sashi, 00 Nation |
| Brasileira e Latina | Brasileira, Latina | Vivo Keyd Stars, Flamengo Esports, RED Canids, Fluxo, ODDIK, Bounty Hunters |
| Norte-americana | Norte-americana | Nouns Esports, Cloud9, Party Astronauts, ELV |
| Ásia-Pacífico | Ásia-Pacífico | Rare Atom, Chiefs Esports Club, Renegades, Alter Ego, Vici Gaming, T1 |

São 44 orgs. Num pool que alimenta duas ligas, cada org disputa as vagas da própria liga.

O Ascend é uma liga em pontos corridos com o mesmo calendário das ligas (turno e returno, MD3). A tabela final do
semestre é a fila de compra de vagas da liga.

## Calendário do semestre

| Semanas | Evento |
|---|---|
| 1 a 9 | Turno da liga e do Ascend, uma rodada MD3 por semana |
| 10 | Copa do turno: top 4 do turno, semifinais MD3 e final MD5 |
| 11 e 12 | MSI: 16 equipes, os dois finalistas da copa do turno de cada liga. Suíço na 11, playoffs de 8 na 12 |
| 13 a 21 | Returno, uma rodada por semana |
| 22 | Playoffs finais: top 4 da tabela somada, semifinais MD3 e final MD5 |
| 23 | Last Chance de cada liga: quadrangular de 4 em MD3, todos contra todos, por 1 ou 2 vagas no Major |
| 24 a 26 | Major: 24 equipes. Fase 1 na 24 (suíço de 16), fase 2 na 25 (suíço de 16: as 8 da fase 1 e 8 convidadas direto), playoffs de 8 na 26 |
| 27 | Janela de transferências |

Liga com menos de 10 times joga as rodadas que tem nas primeiras semanas de cada metade e folga nas outras. Não há
torneios de organizadora, classificatórios nem RMR neste cenário. A Copa das Nações continua como está.

Os playoffs finais têm 4 times, não 6: o motor já faz chave de 4, e a de 6 só existe depois de dupla eliminação.
Do 5º lugar em diante, vale a tabela.

## Prêmios

| Evento | Prêmio por semestre |
|---|---|
| Liga (tabela somada) | 300 mil, vezes o fator de dinheiro da liga |
| Copa do turno | 100 mil, vezes o fator |
| Playoffs finais | 300 mil, vezes o fator |
| Last Chance | 100 mil, vezes o fator |
| MSI | 1 milhão |
| Major | 2 milhões |
| Ascend | 50 mil |

O fator de dinheiro da liga é o mesmo que move o teto (seção Dinheiro). Os prêmios entram no VRS como hoje. A liga é
online, em estúdio: não tem viagem nem visto. MSI e Major são presenciais.

## Coeficiente das ligas

- Pontos por série no MSI e no Major: vitória 2, empate 1. Bônus por fase: chegar aos playoffs +2, semifinal +2,
  final +2, título +4. O MSI vale 0,75 do Major.
- Coeficiente do semestre de uma liga: soma dos pontos dos times dela dividida pelo número de times dela que jogaram
  o evento.
- Coeficiente da liga: soma dos últimos 4 semestres, sem decaimento.
- Semente: no começo, cada liga recebe o VRS médio dos 4 melhores times dela, convertido para a escala do coeficiente.
  A semente vale inteira no 1º semestre e perde 1/4 por semestre até sumir no 5º.

Vagas no Major pela posição no coeficiente:

| Posição | 1º | 2º | 3º | 4º | 5º | 6º | 7º | 8º |
|---|---|---|---|---|---|---|---|---|
| Vagas | 6 | 4 | 3 | 3 | 2 | 2 | 2 | 2 |

Dentro da liga, as vagas vão nesta ordem: campeão dos playoffs finais, vice, os dois semifinalistas pela tabela e
depois a tabela. Com N vagas, Q = 2 se N >= 4, senão 1, saem do Last Chance da semana 23; as D = N - Q primeiras
da ordem vão direto. O Last Chance junta as 4 seguintes na ordem (todos contra todos em MD3, LAN no estúdio da sede) e
os Q primeiros dele entram depois das diretas. Ele é qualificatório: não conta no coeficiente. O coeficiente também monta os potes do Major: os 8 primeiros dos potes (os campeões das 8 ligas, na
ordem do coeficiente) entram direto na fase 2, e os outros 16 jogam a fase 1.

No MSI e no Major, os playoffs têm 8 times. Nas ligas (copa do turno e playoffs finais), 4.

## Imports e residência

- Até 2 não residentes entre os titulares, por liga. Quem não é da região da liga não é residente: a regra "eu" exclui os
  países das listas das outras ligas, nórdicos inclusos (task 28); a "apac" exclui os da SPL.
- Residente é quem tem nacionalidade de um país da liga, ou o "formado em casa": chegou na liga com até 20 anos (idade no
  1º semestre creditado, `p.resAge`) e jogou 6 semestres por times dela (`RES_AGE = 20`, `RES_SEM = 6`). Quem chegou com
  21 ou mais é import para sempre naquela liga. Save antigo sem `resAge`: idade atual menos metade dos semestres, gravada
  na 1ª residência. Quem perde a residência com a regra nova vira import existente (a transição de `importsOk` vale).
- Regra de transição: elenco que já passa de 2 no começo mantém os contratos, mas não pode contratar outro import. É a
  mesma regra de `regionOk` hoje: a mudança nunca aumenta a contagem de quem está acima do limite.
- Sem liga (org do Ascend), vale o limite da liga para a qual o pool dela dá vaga.

## Dinheiro

- Teto salarial por liga sobre a folha de titulares e reservas (`payroll`). Valor de partida: 1,1 vez o percentil 90
  da folha das fundadoras daquela liga, arredondado para cima a 1000 (com 8 fundadoras, o p90 é a 2ª maior folha; com
  6, a maior). Contratação que passa do teto é recusada, para a IA e para o modo gestor, com o texto
  "Teto salarial: ...".
- Faixa de teto (task 28, no lugar do teto mínimo da task 23): todo teto entre 60% e 130% da média dos tetos brutos das 8
  ligas, recalculada a cada consulta; fator de ±3% por semestre; teto de partida na metade do caminho para a média. O
  piso acompanha o teto. Bônus de casa de 15% na liga de residência (`acceptP`, `renewP`).
- Jogador designado: até 1 por franquia com vaga, marcado no contrato (`p.ct.dp`). Conta 30% do teto na folha
  (`capLoad`), qualquer que seja o salário. Nenhum outro contrato passa de 30% do teto (`maxSal`); acima disso, só na vaga
  de designado livre (`capOk`, `dpMark` depois de cada contrato). Vale para assinatura e renovação, IA e gestor.
- Sem exceções: acabaram `capGrand`, `capFill` e o +20% da renovação. Equipe acima do teto (o teto caiu ou a org perdeu a
  vaga) nunca é obrigada a dispensar alguém: só não pode somar salário.
- Oferta da franquia (`frOffer`, no lugar do porte pelo ranking em `salaryFor`): salário justo (`fairSal`, só pelo
  nível, 1,1 vez a base) vezes a ambição (0,85 + 0,3 x `ambOf`) e o caixa livre em tetos (0,85 a 1,2). Limite: o
  máximo por contrato e o espaço no teto guardando 5% do teto por vaga aberta. Acima do máximo, só na vaga de designado
  (sem outro designado, espaço para os 30% e caixa para meio semestre do salário). Mínimo de $1.000.
- Decisão do jogador (`acceptP`, `renewP` na franquia): a oferta contra o justo pesa mais que a força do time (0,5 em vez
  de 1,3 na diferença de posição), mais um pouco o aumento sobre o atual, +0,1 pela vaga de designado e +0,05 pela vaga
  de titular. Pela vaga de designado o craque tolera um elenco 8 pontos mais fraco.
- Renovação da IA: a oferta já cabe no teto. Chance de aceitar: `renewP` mais o desconto para ficar (+0,15 com o time
  entre os 2 primeiros da liga ou em fase vencedora, +0,1 com 28 anos ou mais) até o salário atual; acima dele, nunca
  menos que a chance no salário atual. Sem espaço nem para o mínimo, o contrato acaba ("sem espaço no teto salarial").
- O teto acompanha a receita da liga: a cada semestre, as 3 ligas mais bem colocadas no coeficiente ganham 5% e as 3
  piores perdem 5%, entre 0,6 e 1,6 vez o valor de partida.
- Piso: metade da mediana da folha das fundadoras, vezes o mesmo fator de dinheiro. A franquia abaixo do piso paga a
  diferença como multa da liga no fim do semestre.
- Cota da liga: cada franquia recebe 40% do teto da liga por semestre, na janela.
- VPC: um teto por pool, 40% da média dos tetos das ligas que ele alimenta (`poolCap`, `capOf(st, lg, t)` com org sem
  vaga). Máximo por contrato de 20% desse teto, sem designado, sem piso e sem cota. Org que ganha vaga usa o teto cheio
  na hora; org que perde a vaga vai ao teto do pool e não dispensa ninguém.
- Desmonte na fundação (`teardown`, depois de `capInit`): cada franquia fica com até 3 residentes pelo nível, no máximo
  1 acima de 30% do teto (o designado; um 2º acima disso sai e entra o próximo residente), e a folha do núcleo cabe no
  teto. Os outros saem livres, sem multa e sem corte de salário. No VPC sai quem ganha mais que o máximo do pool. Os
  dispensados ficam em `st.fr.pre.out` até a semana 0. Opção interna `desmonte: false` (para testes de outras regras).
- Semana 0 do 1º semestre (`MK.preMarket`, chamado por `preseason`): mercado livre sem ordem de draft. A cada rodada, cada
  equipe incompleta olha os 8 livres que mais quer (`evalFor` e perfil) que cabem no teto, no máximo e no limite de
  imports, e faz uma oferta ao melhor, pesando a chance de aceitar. Cada livre aceita a proposta com maior `acceptP`, se
  passar de 0,25. Sem ofertas, `fillTeam` completa quem tiver menos de 5. A ordem das equipes vem do VRS (`boardPct`),
  porque na semana 0 o ranking normal só tem quem está com 5.
- Venda: uma franquia em crise (`orgWear`) ou com caixa negativo na janela coloca a vaga à venda. O preço é 1,5 vez o
  teto da liga. O desgaste da organização (`orgWear`), que hoje só roda no cenário do zero,
  passa a rodar também neste cenário. Aqui o semestre conta para o desgaste quando o time termina entre os 2 primeiros
  da tabela da sua liga ou no top 10 mundial (fora dos dois, perde 2, como no cenário do zero).
- Compra: a primeira da fila do Ascend da liga que tem caixa para o preço fica com a vaga e paga. Se ninguém puder,
  entra um investidor: a vaga vai para a 1ª da fila sem custo para ela.
- Quem vende vai para o Ascend da própria liga, com o elenco.
- A troca acontece na virada do semestre. A liga em andamento não muda.
- Expansão: uma liga que fica 4 semestres seguidos no top 2 do coeficiente ganha 2 vagas, até 12. As vagas vão para
  as duas primeiras da fila. Com o playoff de acesso (task 26), a expansão é anunciada com 3 semestres no top 2 e
  acontece no fim do semestre seguinte, qualquer que seja o coeficiente dele (ver Acesso e descenso).
- Rebaixamento: ver Acesso e descenso.
- Org que fecha ou sai do CS com a fila do Ascend vazia: a vaga vai para a org sem vaga mais bem ranqueada (VRS) da
  mesma região. Sem ninguém, a vaga fica aberta (`L.open`) e entra na virada seguinte. A liga não encolhe.
- Org que o mercado cria ou reativa no meio da corrida ganha liga pela regra geral (`homeLeague`), fica sem vaga e
  vai para o fim do pool do Ascend dela. Monta o elenco dentro do teto e do limite de imports da liga.
- Antes da 1ª rodada do semestre, time de liga ou do Ascend com menos de 5 completa o elenco (`MK.fillTeam`).

## Rankings

O VRS continua global e calculado como hoje, para seeds e para a tela de ranking. O CSTV continua só de exibição. O
ELO interno não muda.

## Acesso e descenso (task 26)

Decisão do usuário, a partir do estudo em `2026-12-28-acesso-descenso-estudo.md`:

- Todo semestre, na semana 26, depois do Major: o último da tabela somada de cada liga contra o melhor da região no
  VPC (1º da fila da liga que jogou o pool e tem 5 jogadores; no pool de duas ligas, cada liga recebe o melhor da sua
  liga de casa).
- MD5 com a franquia começando 1-0. Vencedor fica com a vaga; perdedor vai ao VPC, com os contratos. Sem bônus nem
  paraquedas. Franquia sem 5 jogadores perde por W.O.; desafiante sem 5 é pulado.
- Expansão anunciada um semestre antes (top 2 do coeficiente por 3 semestres); no semestre da expansão, o playoff da
  liga fica suspenso.
- Evento visível ("EPL Promotion 2027.1", `kind: "promo"`), em LAN no estúdio da sede, sem prêmio nem título. Conta
  ELO, VRS e estatísticas.
- Ligado por padrão; saves antigos ganham a regra ao carregar, com o 1º playoff no fim do semestre seguinte.

## Fora do escopo desta versão

Academias, fusão e extinção de ligas, ligas que nascem sozinhas no cenário do zero e a liga ser criada no meio de uma
temporada já começada.
