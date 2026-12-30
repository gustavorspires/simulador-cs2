# Cenário franquia

A franquia é o terceiro jeito de começar uma temporada, ao lado do "Cenário atual" e do "Do zero". Em vez do circuito
aberto, com organizadoras e convites, o CS vira um sistema de ligas, como no LoL. Cada liga tem vagas fixas. Quem não
tem vaga joga o VPC e espera a sua chance.

Para jogar, escolha "Franquia" na tela inicial antes de começar a temporada. O cenário parte da sua base (a que você
salvou no editor, ou a padrão). As regras de detalhe estão no design, em
[superpowers/specs/2026-12-26-cenario-franquia-design.md](superpowers/specs/2026-12-26-cenario-franquia-design.md).
O código fica em `js/core/league.js`. A pirâmide (o layout das temporadas novas) tem o design em
[superpowers/specs/2026-12-29-piramide-design.md](superpowers/specs/2026-12-29-piramide-design.md) e a lista de orgs em
[superpowers/specs/2026-12-29-piramide-lista.json](superpowers/specs/2026-12-29-piramide-lista.json).

## As ligas

Temporada nova começa na pirâmide: 7 ligas e 58 vagas. Cada liga tem a franquia (até 12 vagas), o seu VPC (até 8 orgs)
e uma fila de orgs em espera, que não joga nada.

| Sigla | Nome completo | Idioma do nome | Vagas | VPC | Fila | Quem é da casa |
|---|---|---|---|---|---|---|
| EPL | European Premier League | inglês | 10 | 8 | 15 | Europa fora da Rússia, da CEI e dos nórdicos |
| VLCS | Vysshaya Liga po Counter-Strike | russo | 8 | 8 | 6 | Rússia |
| SPL | SND Premier-liha | ucraniano | 6 | 8 | 4 | Ucrânia, Cazaquistão, Belarus e vizinhos |
| NMCS | Nordiska Mästerskapsserien i Counter-Strike | sueco | 8 | 8 | 9 | Dinamarca, Suécia, Noruega, Finlândia e Islândia |
| CBCS | Campeonato Brasileiro de Counter-Strike | português | 10 | 8 | 14 | Brasil, Argentina, Chile, Uruguai, Paraguai, Bolívia, Peru, Colômbia, Venezuela e Equador |
| CSPL | Counter-Strike Professional League | inglês | 8 | 8 | 7 | Estados Unidos, Canadá, México, Guatemala, América Central e Caribe |
| PPL | Pacific Professional League | inglês | 8 | 8 | 11 | Resto da Ásia e Oceania |

A CBCS da pirâmide é a fusão da CBCS com a LLCS, com o nome CBCS: 6 orgs brasileiras e 4 argentinas na franquia, e
KRÜ, Leviatán, LOUD e Galorys no VPC. O México e a América Central passam para a CSPL. A VLCS e a SPL continuam
separadas. No código, a CBCS fundida é a liga `sa` e a CSPL nova é a `nam`; as chaves antigas (`br`, `lat`, `na`)
ficam para os saves do layout clássico.

Save de antes da pirâmide continua no layout clássico, sem migração: 8 ligas e 62 vagas, com a CBCS só do Brasil (8),
a LLCS da América hispânica (6) e a CSPL só dos Estados Unidos e do Canadá.

As listas e tabelas mostram a sigla; o nome completo aparece no título da liga e ao passar o mouse. Cada liga tem a
copa do turno com nome no idioma da região (EPL Cup, Kubok VLCS, Kubok SPL, NMCS-cupen, Copa CBCS, CSPL Cup e
PPL Cup; a Copa LLCS só no clássico), os playoffs do fim do semestre, os Finals (EPL Finals, CBCS Finals e assim por diante), e o Last Chance, o
quadrangular das últimas vagas do Major (EPL Last Chance, VLCS Last Chance...). Os eventos levam o semestre no nome:
"EPL 2027.1", "Copa CBCS 2027.1", "EPL Finals 2027.1", "EPL Last Chance 2027.1".

A segunda divisão é o VPC (Valve Professional Circuit). Na pirâmide são 7, um por liga: VPC Europe, VPC Russia,
VPC CIS, VPC Nordic, VPC South America, VPC North America e VPC APAC. No clássico são 6: VPC Europe, VPC CIS, VPC
Nordic, VPC LatAm, VPC North America e VPC APAC. Os internacionais são da Valve: o Valve Premier Cup no meio do semestre e o Valve Major no
fim, com a cidade e o ano no nome ("Valve Premier Cup Seoul 2027", "Valve Major Cologne 2027"). As cidades ficam em
inglês. O Premier Cup roda por 6 sedes (Seoul, Berlin, São Paulo, Los Angeles, Almaty e Singapore) e o Major por 10,
alternando regiões (Cologne, Rio de Janeiro, Moscow, Austin, Copenhagen, Shanghai, Paris, Sydney, Stockholm e
Buenos Aires).

Algumas orgs mudam ao entrar no cenário. A FlipSid3 vira PARIVISION, a Winstrike vira 1win, a GODSENT vira BC.Game e a
Gambit vira BetBoom Team. A FaZe vai para as Américas. Algumas orgs inativas voltam, e quatro orgs novas nascem sem
elenco e montam o time com quem estiver livre.

Na pirâmide, a fundação é a lista do corte final da planilha: quem está na franquia, no VPC e na fila de cada liga. Cada
org da lista é procurada na sua base pelo nome (sem acento nem maiúsculas) e por apelidos conhecidos (Rebels Gaming é
a Rebels, Sharks Esports é a Sharks, 2GAME Esports é a 2GAME). A que não existe na base nasce sem elenco, com sigla,
país e cor. A franquia e o VPC entram ativos e montam o elenco na semana 0. A fila fica inativa e sem jogadores: quem
estava nela na base vira agente livre, e o mesmo vale para as equipes da base que ficaram fora da lista. A JiJieHao
entra na franquia da PPL, dispensa o elenco europeu e passa a contratar na China; a Luminosity entra na franquia da EPL
e a Team Secret começa no VPC da PPL.

No clássico, se uma org fundadora não existe na sua base, a vaga vai para a primeira org do VPC daquela liga.

## O VPC

O VPC roda em segundo plano. Ele não aparece nas notícias nem na tela inicial. Você acompanha pela aba de torneios
ou pela tela Mundo → Ligas. A tabela final do VPC define quem disputa as vagas da franquia.

Na pirâmide, cada liga tem o seu VPC, com no máximo 8 orgs. Na virada do semestre, o VPC perde quem subiu (playoff de
acesso, compra de vaga, expansão), quem fechou e quem ficou sem organização (o elenco se desfaz), e ganha quem caiu da
franquia. Depois sorteia orgs na fila daquela liga até ter 8.
O sorteio usa a semente da temporada, então a mesma seed sorteia a mesma org. A sorteada fica ativa, entra no VPC e
monta o elenco no mercado da semana 0. Com a fila vazia, nasce uma org fictícia da região, com nome no idioma dela e
que não repete nenhuma equipe que já existe (acabando a lista de nomes, o nome ganha um número).

Quem cai da franquia (playoff de acesso ou venda da vaga) vai para o VPC. Se o VPC passar de 8, o último da tabela
final do VPC no semestre volta para o fim da fila e o elenco dele fica livre (quem ela emprestou também). O mercado não
cria orgs na pirâmide. Uma equipe nova do editor entra direto no VPC da liga dela, com o elenco, se o VPC tiver menos
de 8; cheio, ela vai para o fim da fila, sem elenco. Na virada, ela pega a vaga antes do sorteio, e a fila só completa
o que faltar até 8. Os dois casos saem nas notícias. A tela Mundo → Ligas mostra a fila de cada liga em "Em espera".

No clássico, as 44 orgs sem vaga ficam em 6 VPCs de até 12, pelo VRS. Alguns alimentam duas ligas: o da Rússia e da
CEI, e o do Brasil e da LLCS. Nesses, cada org disputa a vaga da própria liga. Org criada pelo mercado entra no fim do
VPC da liga dela.

## O semestre

| Semanas | O que acontece |
|---|---|
| 1 a 9 | Metade 1 da liga e do VPC: todos contra todos completo (1 a 4 turnos, pelo tamanho), 1 ou 2 rodadas MD1 por semana |
| 10 | Copa do turno: os 4 primeiros da metade 1, semifinais MD3 e final MD5 |
| 11 e 12 | Valve Premier Cup, 16 equipes: os dois finalistas de cada copa do turno (na pirâmide, mais o 3º da copa das 2 primeiras ligas do coeficiente). 4 grupos GSL de 4 (dupla eliminação, avançam 2 por grupo) e depois playoffs de 8 |
| 13 a 21 | Metade 2, no mesmo formato da metade 1 |
| 22 | Finals da liga: os 4 primeiros da tabela somada |
| 23 | Last Chance da liga: quadrangular de 4, todos contra todos em MD3, por 1 ou 2 vagas no Major |
| 24 a 26 | Major de 24 equipes, em três fases |
| 26 | Playoff de acesso de cada liga, depois do Major: o último da liga contra o melhor da região no VPC |
| 27 | Janela de transferências |

Cada metade é um todos contra todos completo, repetido para chegar perto de 18 rodadas: 6 equipes jogam 3 turnos (15
rodadas), 8 e 10 jogam 2 (14 e 18), 12 a 16 jogam 1. Nenhuma equipe de liga fica uma semana parada entre 1 e 9 ou 13
e 21. As séries de liga e do VPC são MD1 e a tabela conta vitórias; o desempate é o confronto direto, depois o saldo
de rounds e o VRS. Não há torneios de organizadora, classificatórios nem RMR. A Copa
das Nações continua no fim do ano.

A liga e o VPC são online, sem viagem e sem visto. A copa do turno, os Finals e o Last Chance são em LAN, na sede fixa
da liga: a copa e o Last Chance num estúdio sem público e os Finals numa arena (EPL em Berlin, VLCS em Moscow, SPL em Almaty, NMCS em Stockholm, CBCS em
São Paulo, CSPL em New York e PPL em Shanghai; no clássico, a LLCS em Buenos Aires). A copa, os Finals e o Last Chance não têm custo de viagem nem
de visto para as equipes. LAN conta no
fator LAN do VRS e na parte LAN do CSTV; os jogos online não. O Premier Cup e o Major são presenciais.

## A tela inicial

Na franquia, a tela inicial mostra a tabela da liga ao lado dos jogos da semana. O seletor troca entre as ligas (7 na pirâmide, 8 no clássico). Sem
escolha, aparece a liga da sua equipe no modo gestor. Na semana de copa, Finals, Premier Cup ou Major, a chave aparece no
lugar da tabela. Na semana 23, aparece a tabela do Last Chance da liga.

A tela Mundo → Ligas mostra todas as tabelas, o teto e o piso de cada liga, o coeficiente, o VPC de cada liga e, na
pirâmide, as orgs em espera na fila.

## Vagas no Major

Cada liga tem um coeficiente. Ele soma os pontos das equipes da liga no Premier Cup e no Major dos últimos 4 semestres,
divididos pelo número de equipes dela em cada evento. Vitória vale 2 pontos. Chegar aos playoffs, à semifinal e à final
dá bônus, e o título dá mais. O Premier Cup vale 75% do Major.

No começo, o coeficiente sai do VRS das 4 melhores equipes de cada liga. Essa semente some aos poucos até o 5º
semestre.

| Posição no coeficiente | 1º | 2º | 3º | 4º | 5º | 6º | 7º | 8º |
|---|---|---|---|---|---|---|---|---|
| Pirâmide (7 ligas) | 6 | 4 | 4 | 3 | 3 | 2 | 2 | |
| Clássico (8 ligas) | 6 | 4 | 3 | 3 | 2 | 2 | 2 | 2 |

As duas somam 24.

A ordem da liga é o campeão dos Finals, o vice, os semifinalistas e depois a tabela. Com N vagas, o Last Chance vale 2
delas se N for 4 ou mais, e 1 nas outras. As outras vão direto, pela ordem da liga. Os 4 seguintes na ordem jogam o
Last Chance na semana 23. Os primeiros dele ficam com as últimas vagas da liga, na ordem do quadrangular.

| Vagas no Major | Direto | Last Chance | Vagas do Last Chance |
|---|---|---|---|
| 6 | Os 4 do Finals | Do 5º ao 8º da tabela | 2 |
| 4 | Os 2 finalistas | Os 2 semifinalistas, o 5º e o 6º | 2 |
| 3 | Os 2 finalistas | Os 2 semifinalistas, o 5º e o 6º | 1 |
| 2 | O campeão | O vice, os 2 semifinalistas e o 5º | 1 |

O Last Chance é todos contra todos entre os 4, em MD3 (como os playoffs, mesmo com a liga em MD1), numa semana. A tabela
usa a pontuação e o desempate da liga em MD3: 2-0 vale 3, 2-1 vale 2 e o perdedor do 2-1 leva 1; depois confronto
direto, saldo de mapas, saldo de rounds e VRS. O prêmio é pequeno (100 mil vezes o fator da liga). O Last Chance é um
qualificatório: não conta no coeficiente e não dá título, MVP nem EVPs. Liga sem 4 equipes depois das diretas joga com as que houver. Com menos de 2,
não há quadrangular e as vagas vão pela ordem da liga. Save antigo, sem o Last Chance no calendário, também usa a ordem
da liga.

A tabela da liga explica quem vai direto e quem joga o Last Chance (chip "Last Chance" nas linhas). Os campeões das 8
ligas entram direto na fase 2 do Major. Na pirâmide, os 8 diretos são os 7 campeões e o vice da 1ª liga do coeficiente.

## Imports

Cada equipe pode ter até 2 titulares de fora da liga. Quem não é da região da liga não é residente e conta como import.
A EPL vale para a Europa, menos os países das outras ligas: russos (VLCS), países da SPL e nórdicos (NMCS) são imports
na EPL. A PPL vale para a Ásia, menos os países da SPL. Equipe da EPL que já tinha nórdicos titulares quando a regra
mudou (task 28) mantém os contratos, mas não põe outro import. Quem joga 6 semestres numa liga, tendo chegado a ela com até 20
anos, passa a ser da casa nela. Quem chega com mais de 20 é import nela para sempre. Equipe
que já começa com mais de 2 mantém os contratos, mas não contrata outro import. Org do VPC segue o limite da liga
que ela quer disputar.

## Dinheiro

Cada liga tem um teto salarial sobre a folha de titulares e reservas. No começo, ele vale 1,1 vez a folha da 2ª
equipe mais cara entre as fundadoras (em liga de 6, a da mais cara), com os elencos da base como vieram (equipe vazia
conta zero). Esse valor vai até a metade do caminho para a média das ligas. Depois, todo teto fica numa faixa entre
60% e 130% da média dos tetos das ligas (faixa de teto, task 28). Na base de referência (seed 3, layout clássico), a média é $457 mil.
A EPL fica presa em $594 mil e a PPL começa em $300 mil. Uma contratação que passa do teto é recusada, para a IA e
para você, com a mensagem "Teto salarial: ...".

Jogador designado (como na MLS): cada franquia pode ter um. Ninguém mais pode ganhar mais de 30% do teto. O designado
pode ganhar acima disso e conta só 30% do teto na folha, qualquer que seja o salário. Um contrato acima de 30% só
cabe se a vaga de designado estiver livre. A renovação segue a mesma regra: o designado pode renovar acima de 30%, os
outros não. Não há mais exceções: quem passou do teto (porque o teto caiu) não dispensa ninguém, só não soma salário.
O elenco, o mercado e a tela Ligas mostram o Designado.

O teto anda com a liga. A cada semestre, as 3 ligas mais bem colocadas no coeficiente ganham 3% e as 3 piores perdem
3%. O fator fica entre 0,6 e 1,6 vez o valor de partida, e a faixa é recalculada a cada vez. Os prêmios da liga
usam o mesmo fator. Save de antes da faixa ganha a faixa e o passo de 3% ao carregar, valendo da virada seguinte, com
uma notícia na virada ("Novo regulamento financeiro"). O teto de partida dele não é refeito.

Bônus de casa: na liga em que é residente, o jogador avalia a oferta como se ela fosse 15% maior. Vale para contratar,
para a escolha do livre na pré-temporada e para renovar. Fora da liga de residência, nada muda. Save antigo ganha o
bônus ao carregar.

Cada equipe com vaga recebe uma cota de 40% do teto por semestre. Quem fecha o semestre com a folha abaixo do piso paga
a diferença como multa. O piso é metade da folha mediana das fundadoras, vezes o fator, e sobe na mesma proporção
quando a faixa levanta o teto da liga (e cai quando a faixa o segura).

O VPC tem um teto por pool: 40% da média dos tetos das ligas que o pool alimenta. O contrato máximo no VPC é 20% desse
teto, e no VPC não há designado. Org do VPC não tem piso nem cota.

### Fundação e semana 0

A temporada começa na semana 0, com os elencos da base como vieram. Primeiro saem os tetos, depois o desmonte: cada
franquia fica com o núcleo da casa, até 3 residentes da liga escolhidos pelo nível. Só um deles pode ganhar mais de 30%
do teto (vira o designado; um segundo acima disso sai e entra o próximo residente), e a folha do núcleo cabe no teto.
Os outros saem livres, sem multa e sem corte de salário, e negociam no mercado. No VPC sai quem ganha mais que o
máximo do pool. Equipe sem elenco na base fica vazia até a semana 0.

Na semana 0 abre o mercado livre, sem ordem de draft. A cada rodada, cada equipe incompleta faz uma proposta ao livre
que mais quer e que cabe no teto, no máximo por contrato e no limite de imports. Cada jogador fica com a proposta que
mais o atrai. Depois disso o preenchimento automático completa quem ainda tiver menos de 5.

O mercado livre da semana 0 abre em todo semestre, não só no primeiro. Na janela da semana 27 a IA não repõe quem
sai por fim de contrato, aposentadoria ou venda. Quem fica com menos de 5 espera o mercado da semana 0, onde os livres
escolhem entre as propostas. A equipe gerida também não é completada na virada nem na semana 0. O gestor recebe um
aviso nas notícias e na tela inicial e contrata na janela. Se ela ainda tiver menos de 5 quando a semana 1 começar,
entra um jogador de emergência.

Quando nada cabe no teto (a folha já passou dele), o local de emergência assina por $500 mesmo assim. O contrato conta
na folha, e a equipe aparece acima do teto na Gestão e na página dela.

A Gestão e a aba Mercado da página de cada equipe mostram o espaço que sobra no teto, com o teto embaixo, e o maior
salário que um jogador pode ter sem ser designado (30% do teto; no VPC, o máximo por jogador, 20% do teto do pool).
Acima do teto, o espaço sai negativo e em vermelho.

### Negociação de salário

A oferta do time não depende mais do ranking. Ela parte do salário justo do jogador (só pelo nível), muda um pouco com
a ambição da org e com o caixa livre, e fica limitada pelo espaço no teto (guardando 5% do teto para cada vaga ainda
aberta) e pelo máximo por contrato. Só a vaga de designado paga acima de 30% do teto. O jogador compara a oferta com o
salário justo, pesa a vaga de titular e a vaga de designado, e a força do time conta menos que antes. Assim um craque
pode preferir ser designado num time menor a uma vaga limitada pelo teto num time grande. Fora da franquia nada muda.

## Banco e venda

Na franquia cada equipe tem 1 vaga no banco. O reserva continua na folha e no teto.

O gestor pode pôr um jogador do elenco à venda (painel do jogador na Gestão). Ele ganha o selo "à venda", pode receber
propostas da IA, sempre 10% abaixo do valor, e o preço que o clube pede por ele também cai 10%. As propostas chegam
quando a janela abre, na hora em que ele é anunciado com a janela aberta (semana 27 ou semana 0) e de novo na semana 0
se ele seguir à venda. Só faz proposta quem tem vaga entre os titulares ou melhora um deles; pode não vir nenhuma. A IA faz o mesmo com o
excedente do banco: quem vale menos é anunciado, as outras equipes podem comprar durante o semestre ou na janela, e
quem sobra é vendido a uma equipe que ele reforce.

O limite é flexível na janela. Uma contratação com o banco cheio passa: o titular que perde a vaga desce e fica no
elenco, na folha e no teto. O prazo é o fim da semana 0. Sem comprador até lá, o anunciado é dispensado, do menor valor
ao maior, com a rescisão de sempre (30% do salário que falta). Se o gestor não anunciou nem dispensou ninguém, sai o
reserva de maior salário. Proposta da IA sem resposta por um reserva excedente é aceita automaticamente nesse prazo (a melhor delas),
sem rescisão; a dispensa só acontece quando não há proposta. Um reserva que entra no meio do semestre acima do limite (pelo limite de imports) também vai à
venda e espera o mesmo prazo.

A venda por falta de caixa continua como antes, com 30% de desconto. Save antigo com 2 ou 3 no banco fica assim até a
próxima janela, quando o excedente é anunciado, e termina a semana 0 com no máximo 1.

## Academias

Toda equipe com vaga numa liga tem uma academia de 5 jovens, sem banco. A academia é da organização: quem perde a vaga
(playoff de acesso, venda da vaga, saída do CS) fecha a academia na virada, e quem entra na liga (compra de vaga,
expansão, playoff de acesso) abre a sua na mesma virada. Equipe do VPC não tem academia. As da fundação nascem com a
temporada.

- No máximo 1 import por academia (quem não é residente da liga da org). O semestre na academia conta para os 6
  semestres que fazem o jogador ser da casa na liga, desde que ele tenha chegado com até 20 anos.
- O salário de cada jovem vai de 1% a 3% do teto da liga, pela idade e pelo OVR, revisto a cada janela; a academia
  inteira fica em no máximo 15% do teto. Sai do caixa toda semana, junto com a folha, mas fica fora do teto, do piso e
  da folha do time principal. Equipe em crise paga igual.
- O jogador de academia não tem contrato, moral nem desgaste, e não joga pelo time principal.
- A leva de jovens do jogo deixa de cair no mercado livre: não há mais leva por região nem jovem de reposição de
  aposentado na franquia. Cada vaga aberta numa academia recebe um jovem de 14 ou 15 anos, mais cru que os de hoje
  (o OVR começa de 21 a 29 pontos abaixo do potencial, no mínimo 45). O potencial segue o momento e a fase de ouro do país,
  como antes.
- O país do jovem sai 70% do perfil de contratação da org (o país dela, a língua, os países preferidos, a sub-região ou a região) e
  30% dos pesos da região com o momento de cada país. Com 1 import já na academia, o jovem novo é de um país residente.
- O jovem sai da academia na janela do fim do ano em que faz 19 (semana 26 do 2º semestre) e vai para a lista de jovens
  sem academia. Vaga aberta é preenchida na hora: primeiro pela lista, depois por um jovem gerado.

### Liga de academia

Cada liga da franquia tem a sua liga de academia, `<sigla> Academy <ano>.<semestre>`, com as academias das equipes com
vaga: turno nas semanas 1 a 9 e returno nas semanas 13 a 21, tudo em MD1. Vitória vale 3 pontos; o empate em pontos se
decide pelo saldo de rounds. Ela roda em segundo plano: não dá VRS, ELO nem coeficiente, não gera notícia e não guarda
mapa a mapa (de cada jogador ficam os mapas e o rating do semestre). Os mapas jogados são o que faz o jovem evoluir na
academia.

### Copa das academias

Uma por semestre, em LAN na sede do Major: grupos na semana 22 e playoffs na semana 23. Jogam 8 academias, os campeões
das ligas de academia na ordem do coeficiente e depois os vices na mesma ordem (com 7 ligas, os 7 campeões e o vice da
primeira). São 2 grupos GSL de 4 e playoffs de 4, sorteados pela ordem de classificação. A academia usa os mapas da
organização, sem entrosamento, desgaste, viagem nem desfalques. A premiação é simbólica (US$ 20 mil vezes o fator de
prêmio das regras) e, como o título, vai para a organização dona. A copa guarda a estatística completa do torneio e o
MVP, e o campeão vira notícia. Não dá VRS, ELO, coeficiente, título de carreira, honraria nem entra em pautas, lances
ou nos números do semestre. Os mapas da liga e da copa das academias também não contam para o prêmio de revelação.

### Geração de ouro

Tem a mesma raridade e o mesmo sorteio de país de antes. Se uma org com vaga na região, fora do time gerido, está numa
liga em que o país é residente e tem um perfil que o aceita, os cinco surgem com 15 ou 16 anos e viram a academia dela.
A preferência é o perfil daquele país, depois língua, sub-região, região e mundo; no empate, a org pior colocada. Os cinco que
estavam na academia vão para a lista de jovens sem academia. Sem org que aceite, a geração surge como antes (cinco de
17 a 19 anos fora do circuito). A fase de ouro do país começa nos dois casos.

### Lista de jovens sem academia

Cada região tem uma lista: quem saiu aos 19, quem veio de uma academia que fechou e quem sobrou. Qualquer academia da
região pode puxar dessa lista quem tem até 18 anos, de graça, antes de gerar um jovem novo. A academia que acabou de
abrir escolhe primeiro. A ordem é o encaixe no perfil da org e depois o potencial, sem barrar ninguém pelo perfil: o
jovem da BIG rebaixada não fica preso porque a SK, que subiu, contrata pela região. Com 16 anos ou mais, o jovem da
lista é um agente livre e qualquer equipe pode contratá-lo, inclusive do VPC. Com menos de 16, só vai para academia.

Quem está na lista segue a regra de aposentadoria dos livres (tempo parado desde que saiu da academia, idade e OVR).
Se nunca jogou uma série oficial da franquia, sai do save inteiro, com os registros dele. Quem jogou vira aposentado
como os outros.

### Saves antigos

Save de franquia sem academias ganha uma academia gerada para cada equipe com vaga na próxima virada. Até lá, o mercado
segue como antes, e os jovens livres de antes continuam livres, com as regras de sempre.

### Subida, compra e emergência

Nas janelas (semanas 26, 27 e 0) a equipe da IA compara cada jovem de 16 anos ou mais da academia com o mercado inteiro. Ele ganha um bônus pelo potencial acima do nível atual e pelo salário mais baixo (`ACAD_BONUS` em `js/core/academy.js`). Se for o primeiro da lista, sobe no lugar do titular mais fraco da mesma função, ou na vaga aberta, e a academia repõe na hora.

A partir dos 16, outra equipe com vaga pode comprar um jovem de academia na janela. A taxa é o valor de mercado e vai para o dono, que repõe a vaga. O VPC não compra, e a IA não compra da academia de equipe gerida (ela faz uma proposta ao gestor).

Fora da janela, quem fica com menos de 5 e não tem ninguém no banco chama de graça o melhor da academia com 16 ou mais que cabe no teto e no limite de imports. Sem ninguém, contrata um agente livre como antes.

### Academia do time gerido

O gestor pode subir um jovem (janelas, 16 anos ou mais), dispensar (a vaga é reposta na hora), puxar alguém da lista da região no lugar de um da academia (máximo de 1 import) e aceitar ou recusar propostas pelos seus jovens. Também pode comprar jovens de outras academias na janela, pagando o valor de mercado.

### A tela

- Página da equipe: a aba "Academia" mostra os cinco jovens (função, idade, OVR, potencial estimado e import). Só quem
  tem vaga numa liga tem a aba; o link da "<org> Academy" abre essa mesma aba.
- Equipe gerida: na aba "Academia" da equipe ou da Gestão dá para "Subir para o time principal" (16 anos ou mais, nas
  janelas), "Dispensar da academia" (a vaga é reposta na hora) e "Puxar da lista". Jovem de outra academia se compra em
  Gestão → Contratar.
- Página do jogador: selo "Academia" com a org dona, ou "Sem academia".
- Mercado: painel "Jovens sem academia", com filtro de região. Em Gestão → Contratar há a situação "Jovens sem
  academia".
- Mundo → Ligas: seção recolhida "Academias" com a tabela de cada liga. A copa das academias aparece em Torneios.

## Vagas que mudam de dono

Uma franquia em crise ou com caixa negativo na janela põe a vaga à venda. O preço é 1,5 vez o teto da liga. A primeira
da fila do VPC que tem o dinheiro compra. Se ninguém puder, um investidor entrega a vaga para a primeira da fila. Quem
vende vai para o VPC com o elenco.

Se uma org fecha ou sai do CS, a vaga vai para a primeira da fila, sem custo. A troca acontece na virada do semestre.

A liga expande pelo próprio nível; o coeficiente não conta (ele só decide as vagas do Major e da Valve Premier Cup). Em
toda virada, cada liga confere se as 2 melhores do VPC dela, pelo VRS, têm VRS igual ou acima de 60% da mediana do VRS das
franquias (o VPC só joga o VPC e soma menos VRS). No clássico, o VPC da liga são as orgs do pool que a têm como liga de casa. Org que ainda não tem pontos no ranking não conta. Condição cumprida soma 1 no
contador da liga; não cumprida, o contador volta a zero.

Na 3ª virada seguida a liga anuncia a expansão com um semestre de antecedência: "A EPL terá 12 vagas a partir de 2029.1.
As 2 vagas novas vão para a fila do VPC no fim de 2028.2". No fim desse semestre ela ganha 2 vagas, até 12, mesmo que a
condição tenha deixado de valer. O playoff de acesso daquela liga nesse semestre fica suspenso. Sem playoff de acesso
(opção interna), a expansão acontece direto na 4ª virada seguida.

Quem entra paga a taxa de expansão, o mesmo preço da venda de vaga (1,5 vez o teto da liga), e a soma é dividida em
partes iguais entre as donas das vagas que já existiam. A ordem é a da fila. Org sem caixa para a taxa é pulada, com
notícia, e a seguinte é chamada. Se só uma puder pagar, entra só ela; se nenhuma puder, a liga não cresce. Nos dois
casos o contador recomeça do zero. A equipe gerida entra como as outras, pagando.

## Playoff de acesso

No fim de cada semestre, na semana 26, depois do Major, cada liga tem um playoff de acesso ("EPL Promotion 2027.1"):

- Da liga, o último da tabela somada.
- Do VPC, o desafiante: a melhor org da fila da liga que jogou o VPC no semestre e tem 5 jogadores. No VPC que alimenta
  duas ligas, cada liga recebe a melhor org da sua liga de casa. Org sem 5 jogadores é pulada; vem a seguinte.
- MD5, em LAN no estúdio da sede da liga. A franquia começa com 1 mapa de vantagem: a série já começa 1-0, e o mapa de
  vantagem não é jogado. Franquia sem 5 jogadores perde por W.O.
- Quem vence fica com a vaga. Se o VPC vence, a org dele entra na liga na virada, na mesma posição, sem pagar nada. A
  franquia rebaixada vai para o VPC da liga com o elenco e os contratos. A troca é a primeira coisa da virada, antes das
  renovações: o rebaixado já renova pela regra do VPC e o promovido pela da liga. Org vencedora que fechou ou ficou sem
  organização não entra.
- Sem prêmio nem título. A série conta ELO, VRS e estatísticas como qualquer jogo oficial.
- Liga sem desafiante possível ou com expansão na virada: sem playoff, com notícia, e a tabela não marca ninguém.

O rebaixado segue a regra geral do VPC. Ele perde a marca de designado, o teto vira o do VPC e o máximo por contrato vira
20% dele. Ninguém é forçado a sair: a equipe acima do teto só não soma salário (a exceção é o jogador local de
emergência, por $500). A renovação cabe no máximo do VPC, então quem ganhava mais aceita um corte ou sai. No estudo
de 15 sementes, metade dos rebaixados cai acima do teto do VPC e leva em geral 1 a 3 semestres para caber (ver
[o estudo](superpowers/specs/2026-12-28-acesso-descenso-estudo.md)).

A tabela da liga marca o último com o chip "Playoff de acesso", e a do VPC marca o desafiante de cada liga. A tela das
ligas mostra o confronto e o placar, com link para o evento. O resultado sai no noticiário.

Saves de antes do playoff ganham a regra ao carregar. O primeiro playoff é no fim do semestre seguinte ao da carga.

## Modo gestor

Tudo vale também para você. O mercado recusa a contratação que passa do teto ou que seria o 3º import, com a
mensagem do motivo. A tela Ligas mostra o teto e o piso da sua liga.

## Medições

Dez anos (20 semestres) com as sementes 3, 7 e 11, a partir de `tests/fixtures/franquia-db.json`, em 26/12/2026, no
layout clássico (8 ligas; as medições são de antes da pirâmide). As seções de campeões a imports são
dessas rodadas, com as regras de dinheiro antigas. A seção "Regras de dinheiro novas" compara antes e depois.

### Academias

Custo das academias, medido com `node tools/medir-academias.js <semente> 5` em 30/12/2026, semente 3, com as academias
ligadas e desligadas:

| Ano | Academias | Ativos | Aposentados | Total | Save (MB) |
|---|---|---|---|---|---|
| 0 | ligadas | 908 | 0 | 908 | 0,65 |
| 0 | desligadas | 618 | 0 | 618 | 0,45 |
| 1 | ligadas | 985 | 8 | 993 | 2,50 |
| 1 | desligadas | 706 | 8 | 714 | 2,16 |
| 3 | ligadas | 1087 | 93 | 1180 | 3,74 |
| 3 | desligadas | 765 | 102 | 867 | 3,26 |
| 5 | ligadas | 1202 | 173 | 1375 | 4,82 |
| 5 | desligadas | 800 | 216 | 1016 | 4,17 |

As academias acrescentam cerca de 300 jogadores e 15% de tamanho ao save no 3º ano, e o semestre fica 7% mais lento
(4,82 s contra 4,52 s nesta máquina). Do ano 3 ao 5 o total cresce 195 com academias e 149 sem na semente 3 (1,31
vezes), 140 e 155 na 7 e 163 e 143 na 11, ou 1,11 vezes na média das três.

### Pirâmide

Dez anos com as sementes 3 e 7 no layout pirâmide (`node tools/franquia.test.js`, 29/12/2026): nenhuma franquia passou
de 12, todo VPC teve 8 orgs em todos os semestres depois da primeira virada, e todo time do VPC veio do VPC, da
franquia ou da fila no semestre anterior. A fila sorteou 48 e 54 orgs (contando cada semestre em que a sorteada estava
no VPC) e gerou 12 e 20 orgs fictícias quando a fila de alguma liga esvaziou. Nenhuma org voltou à fila pelo corte.

### Campeões

Campeões dos playoffs de cada liga em 20 semestres. O número é de campeões diferentes, e depois o maior vencedor.

| Liga | Semente 3 | Semente 7 | Semente 11 |
|---|---|---|---|
| EPL | 8 (Vitality 8) | 7 (Vitality 7) | 7 (MOUZ 6) |
| VLCS | 7 (Spirit 7) | 6 (Spirit 7) | 5 (PARIVISION 6) |
| SPL | 6 (NAVI 6) | 5 (NAVI 8) | 4 (fnatic 8) |
| NMCS | 7 (100 Thieves 5) | 7 (Astralis 7) | 8 (Astralis 5) |
| CBCS | 7 (MIBR 4) | 6 (MIBR 5) | 5 (MIBR 11) |
| LLCS | 7 (9z 6) | 4 (Isurus 12) | 6 (BESTIA 7) |
| CSPL | 9 (TSM 6) | 8 (Liquid 5) | 7 (Wildcard 5) |
| PPL | 7 (MongolZ 11) | 8 (Vici 7) | 8 (MongolZ 6) |

Major por liga do campeão: semente 3, EPL 14, VLCS 5 e SPL 1. Semente 7, EPL 14, VLCS 4, NMCS 1 e
CBCS 1. Semente 11, EPL 12 e VLCS 8. O Premier Cup tem o mesmo desenho: EPL de 9 a 14, VLCS de 4 a 9, e no
máximo 2 títulos para as outras.

### Coeficiente e vagas no Major

A EPL fica em 1º quase o tempo todo, com 6 vagas. A VLCS fica em 2º, com 4 (na semente 11 ela passa a EPL
por alguns semestres). CBCS, SPL e NMCS dividem as 3 vagas do 3º e do 4º. CSPL, PPL e
LLCS ficam com 2 vagas em todos os semestres das três sementes.

### Vagas que mudaram de dono

| | Semente 3 | Semente 7 | Semente 11 |
|---|---|---|---|
| Vaga de org que fechou ou saiu do CS | 17 | 17 | 24 |
| Venda por crise ou caixa negativo | 0 | 0 | 0 |
| Vagas de expansão (regra antiga, pelo coeficiente) | 4 | 5 | 7 |
| Vagas no fim (eu, ru, cei, nor, br, lat, na, apac) | 12, 9, 6, 8, 8, 5, 8, 8 | 12, 10, 6, 8, 8, 5, 8, 8 | 12, 11, 6, 8, 8, 6, 8, 8 |

Na regra antiga, pelo coeficiente, EPL e VLCS ganhavam a expansão no 4º semestre nas três sementes. Nenhuma liga passou
de 12.

### Teto salarial

O fator de dinheiro separa as ligas rápido. Do 6º ano em diante, EPL e VLCS ficam em 1,6 e LLCS,
CSPL e PPL ficam em 0,6. No 10º ano, a folha média das equipes com vaga é de 39% a 55% do teto na
EPL e na VLCS, e de 94% a 108% do teto nas três ligas de baixo. Essas rodadas ainda tinham `capGrand` (de 6 a 12
equipes por semestre) e `capFill` (de 0 a 18 locais pelo mínimo). As duas exceções saíram com as regras novas.

### Regras de dinheiro novas

Regras de 27/12/2026 (o teto mínimo saiu na task 28, trocado pela faixa de teto): teto mínimo (o 3º menor teto das 8 ligas), teto do VPC em 40% da média das ligas que ele
alimenta, contrato máximo de 30% do teto (20% do teto do VPC), um designado por equipe com vaga contando 30% do
teto, desmonte na fundação (núcleo de até 3 locais) e mercado livre na semana 0. O jogador local gerado para fechar
o elenco assina pelo maior salário que cabe no teto, nunca abaixo de $500 (se nem isso couber, assina por $500 acima
do teto). Média das sementes 3, 7 e 11 em dez anos, com `node tools/medir-equilibrio.js --cenario franquia --compare`.
Essas rodadas são de antes do mercado da semana 0 em todo semestre:

| Medida | Antes | Depois |
|---|---|---|
| Folha do topo sobre a do fundo (mundo) | 2,07 | 1,90 |
| Folha do topo sobre a do fundo (na liga) | 1,95 | 1,71 |
| Salário sobre o valor justo, 20% de cima | 1,60 | 1,33 |
| Salário sobre o valor justo, 20% de baixo | 0,81 | 1,30 |
| Craques que trocam de equipe para cima | 85% | 62% |
| Craques que trocam de equipe para baixo | 5% | 25% |
| Campeões diferentes de Major | 9,7 | 8,3 |
| Campeões diferentes nas finais | 51,7 | 43,3 |
| Gini dos títulos | 0,59 | 0,66 |
| Distância de força, mundo | 6,0 | 6,2 |
| Distância de força, liga | 6,9 | 6,6 |
| Inflação da folha | 38% | 23% |
| Dos 60 melhores, nas 2 equipes mais ricas (média) | 19,4 | 20,8 |
| Dos 60 melhores, nas 2 equipes mais ricas (1º ano) | 28,3 | 24,7 |
| Campeões diferentes por liga | 6,5 | 5,6 |

Distância de força por região, antes e depois: eu 7,9 e 8,5, ru 11,0 e 11,1, lat 5,0 e 2,6, na 5,5 e 6,0, apac
5,2 e 4,8. No 10º ano, os 60 melhores em equipe com vaga passam de 48 para 44 na semente 3 e de 55 para 53 na 7.

A folha do fundo chega mais perto da do topo. O salário sobre o valor justo se inverte em parte: o fundo passa de 0,81
para 1,30 e o topo cai de 1,60 para 1,33. Um em cada quatro craques que troca de equipe desce para uma menor. Os
títulos foram para o outro lado: os campeões diferentes nas finais caem de 51,7 para 43,3 e o Gini sobe de 0,59 para
0,66. Com o mercado aberto na semana 0, os craques escolhem cedo e as equipes que
juntam um designado e um bom núcleo ficam fortes por muitos semestres.

### Os 60 melhores jogadores

| | 2º ano | Ano 10, semente 3 | Ano 10, semente 7 | Ano 10, semente 11 |
|---|---|---|---|---|
| Em equipe com vaga | 54 a 55 | 45 | 43 | 47 |
| No VPC ou em equipe sem liga | 5 | 6 | 14 | 12 |
| Livres | 0 a 1 | 9 | 3 | 1 |

### Imports

No 1º semestre, 5 equipes com vaga têm 3 imports (regra de transição). Depois disso, quase todas têm 0, 1 ou 2. Há de
5 a 10 casos de 3 imports em 19 semestres, sempre de elencos que já tinham esses titulares.

### O que as medições mostram

- Equipes criadas ou reativadas pelo mercado no meio da temporada ficam sem liga. Chegam a 6 a 18 equipes por semente.
  Elas não jogam liga nem VPC, e fora de liga não há teto nem limite de imports. Parte dos 60 melhores vai para elas.
- Nenhuma vaga foi vendida por crise ou caixa negativo. Todas as trocas vieram de orgs que fecharam ou saíram do CS.
- VLCS e LLCS perdem vagas quando a fila do VPC fica vazia: a vaga de quem fecha some.
- O dinheiro só cresce. O caixa mediano das equipes vai de cerca de 0,8 milhão no 1º semestre para 4,4 a 5 milhões no
  10º ano, e o maior caixa fica entre 14 e 18 milhões.
- EPL e VLCS ganham quase todos os Majors e Premier Cups. O teto alto delas e o fator de 0,6 das outras reforçam isso.

## Orgs da franquia no editor

As orgs da pirâmide que não estão na base entram no editor como equipes inativas, sem elenco (uma vez; excluir é para sempre
no editor, mas a franquia as cria de novo). Fora da franquia elas não entram no mundo, a não ser que você as marque como
ativas. Na temporada de franquia valem nome, sigla, cor, escudo, país de contratação, mapas e elenco salvos; a região e a
parte (liga, VPC, fila) continuam as da lista, e o desmonte da fundação vale para elas como para as outras.
Na fila, o elenco salvo fica com a org e assina quando ela é sorteada (respeitando o teto e o limite de imports).
