# Academias, banco de 1 vaga e venda de jogador (franquia)

## Por que

A pirâmide tem no máximo 8 times por VPC, e o jovem que surge hoje cai direto no mercado livre, com 16 ou 17 anos e
sem lugar para crescer. O usuário quer que toda franquia forme os próprios jogadores: a academia vira parte do custo
de estar na liga, dá um caminho para o jovem até o time principal e cria histórias (a line da academia que sobe
inteira, o garoto que a org perde para o rival). Com a academia como reserva, o banco de 3 vagas perde o sentido.

## Objetivos

- Toda equipe da franquia (com vaga em uma liga) tem uma academia de 5 jogadores.
- Uma liga de academia por liga da franquia, em segundo plano, e uma copa final das academias, visível.
- A leva de jovens do jogo entra direto nas academias, mais nova (14 e 15 anos) e mais crua.
- O jovem sai da academia no ano em que faz 19. Sem time, segue a regra de aposentadoria dos livres; quem nunca jogou pela franquia sai do save.
- Gerações de ouro continuam, agora de preferência dentro de uma academia.
- Banco com no máximo 1 jogador e opção de pôr jogador à venda.
- O save não cresce sem controle.

## Fora do escopo

- Time do VPC não tem academia (decisão do usuário). Quem cai no playoff de acesso fecha a academia.
- Modo aberto e cenário do zero não mudam: sem academia, banco continua com até 3.
- Academia não sobe de liga nem disputa vaga nenhuma.

## O que seria um fracasso

- Save que engorda a cada semestre por causa dos jovens.
- Jovens presos sem destino por causa do perfil de contratação da org (o caso BIG cai, SK sobe).
- Noticiário cheio de resultados de academia.
- VRS ou coeficiente mexidos pela liga de academia (o VRS decide a expansão).

## Abordagens consideradas

1. **8 times do VPC e 8 vagas de academia no mesmo VPC.** Descartada: 8 vagas não bastam para até 12 franquias por
   liga, e os times do VPC ganhariam VRS contra academias, inflando a regra da expansão. Também misturaria a tabela do
   playoff de acesso com times que não podem subir.
2. **Liga de academia por região com copa final (escolhida pelo usuário).** Cada liga da franquia tem a sua liga de
   academia, do mesmo tamanho; a copa final junta os melhores.
3. **Lista de promessas sem time.** Descartada pelo usuário: não gera jogos nem histórias.

## Desenho

### Academia

- Pertence à org (`t.acad`), não à vaga. Elenco de 5. Sem banco.
- Toda equipe com vaga na franquia tem academia. Quem entra na franquia (compra de vaga, expansão, playoff de acesso,
  equipe do editor) monta a academia na virada em que entra, com jovens gerados (ver "Leva de jovens").
- Quem perde a vaga (playoff de acesso, venda, saída do CS) fecha a academia na virada. Os 5 vão para a lista de jovens
  sem academia da região.
- Teto de salário da academia: 15% do teto da liga (`capOf`), com salário por jogador pequeno e fixo pela idade e o
  OVR. Conta na folha do clube, fora do teto do time principal. Equipe em crise paga igual.
- Jogador de academia não tem contrato completo, moral nem desgaste. Esses campos nascem quando ele sobe para um time
  principal.
- Nenhum jogador de academia joga pelo time principal sem subir.

### Liga de academia

- Uma por liga da franquia: `<sigla da liga> Academy <ano>.<semestre>`, com as academias das equipes da liga.
- Todos contra todos ao longo do semestre, nas semanas da liga, em segundo plano (como o VPC: tier próprio, `quiet`,
  fora do noticiário, das pautas e dos lances).
- Não dá VRS, ELO de time principal, coeficiente nem pontos HLTV. Os jogos contam para a evolução dos jovens.
- Guarda só o resultado de cada série e totais do semestre por jogador (mapas, rating). Sem estatística mapa a mapa.

### Copa final das academias

- Uma por semestre, numa semana da reta final (antes do Major), em LAN, visível no noticiário.
- 8 academias: os campeões das 7 ligas de academia e o vice da liga mais bem colocada no coeficiente. Com menos ligas
  ligadas, completa com os vices pela ordem do coeficiente.
- Formato: 2 grupos GSL de 4 e playoffs de 4 (o preset `gsl8` que já existe). Premiação simbólica para o clube dono.
- Guarda estatística completa, como um torneio normal. Não dá VRS nem coeficiente.

### Leva de jovens

- A leva regional de hoje (`Y.cohort`, 10 por região por semestre) e os jovens de reposição de aposentados
  (`Y.replacement`) deixam de cair no mercado livre na franquia. Passam a ser gerados por demanda: cada academia com
  vaga aberta na virada recebe um jovem por vaga.
- País do jovem: 70% pelo perfil de contratação da org (`recruitOf`: país, língua, região) e 30% pelos pesos da região
  ajustados pelo momento do país (o sorteio de hoje). O momento e a fase de ouro continuam puxando o potencial.
- Idade de entrada: 14 ou 15 anos. Mais longe do potencial que hoje (a distância exata fica para o construtor calibrar,
  com o alvo de chegar aos 19 perto do nível de quem hoje surge com 17).
- O total de jovens por semestre passa a seguir as vagas abertas nas academias, não um número fixo.

### IA: quando sobe um jovem

- Em toda janela, a IA compara cada jogador de academia com 16 ou mais com os alvos do mercado para a mesma função:
  nível atual mais um bônus pelo potencial e pelo salário mais baixo. Se o jovem ganha, sobe no lugar da contratação.
  Assim uma line inteira da academia pode subir com os anos. O peso do bônus fica para o construtor calibrar, com o alvo
  de uma parte relevante de cada geração subir antes dos 19.

### Imports e residência na academia

- No máximo 1 import por academia (quem não é residente da liga da org). A geração de jovens e as puxadas da lista
  respeitam esse limite.
- O tempo na academia conta para os 6 semestres que tornam o jogador da casa na liga.

### Saída aos 19 e lista de jovens sem academia

- O jogador deixa a academia na janela do fim do ano em que faz 19 (semana 26 do 2º semestre). Antes disso, a partir dos
  16 e só nas janelas, o dono pode subir ele para o time principal sem taxa, com o salário que o mercado pede. Durante o
  semestre, a única saída é a chamada de emergência.
- Vaga aberta na academia (subida, venda, saída aos 19) é preenchida na hora: primeiro pela lista de jovens sem
  academia, depois por um jovem gerado. A academia nunca joga com menos de 5.
- A partir dos 16, outra equipe da franquia pode comprar um jogador de academia na janela, pagando taxa; o dono da IA
  aceita se a taxa cobre o valor dele.
- Lista de jovens sem academia, por região: quem saiu aos 19 sem subir, quem veio de academia fechada e sobras de
  geração. Qualquer academia da região pode puxar dessa lista de graça, dentro do teto, antes de gerar jovem novo; a
  academia de quem acabou de entrar escolhe primeiro, pelo perfil. Com 16 ou mais, qualquer equipe (inclusive do VPC)
  pode contratar da lista como um livre. Menor de 16 só vai para academia.
- Quem está na lista segue a mesma regra de aposentadoria dos livres de hoje (`windowOpen` em market.js: tempo parado,
  idade e OVR), contando o tempo parado desde que saiu da academia. Se nunca jogou pela franquia (liga, copa, Premier Cup, Major,
  Finals, Last Chance, VPC) nem pela copa das academias, sai do save inteiro, com os registros dele. Quem jogou vira
  aposentado enxuto, como hoje.

### Geração de ouro

- Mesma raridade (cerca de 1 a cada 4 janelas) e mesmo sorteio de país.
- Se alguma franquia da região aceita aquele país no perfil, a geração surge com 15 ou 16 anos e vira a academia dessa
  org, de preferência a de perfil daquele país (depois língua, depois região). Os 5 que estavam lá vão para a lista sem
  academia. Notícia: "A academia da X tirou a sorte grande".
- Sem franquia que aceite o país: fica como hoje (5 de 17 a 19 fora do circuito, org fraca da região pode contratar).
- A fase de ouro do país (cybercafés lotados) continua igual.

### Banco de 1 vaga e venda

- Franquia: banco com no máximo 1 jogador (`rules.world.bench` = 1 na franquia). Continua na folha e no teto.
- Pôr à venda: o gestor marca um jogador; ele entra na lista de transferências e recebe propostas da IA com desconto
  pequeno (10%). A IA também usa a venda para o excedente. A venda forçada por falta de caixa continua com 30%.
- Contratação com banco cheio: o titular que perde a vaga vai à venda. Durante a janela o limite é flexível: ele fica no
  elenco, na folha e no teto. Sem comprador até a semana 0 (pré-temporada), é dispensado com a rescisão que o jogo já
  cobra.
- Emergência (elenco com menos de 5): o clube chama um jogador da academia de graça, em vez de contratar o livre mais
  barato. Sem ninguém com 16 ou mais na academia, vale a regra de hoje.

### Academia do time gerido

- A reposição é automática, como na IA. O gestor pode subir (a partir dos 16, nas janelas), dispensar um jovem (a vaga
  é reposta na hora), puxar alguém da lista de jovens sem academia e aceitar ou recusar propostas por jogadores da
  academia.
- Geração de ouro nunca cai na academia do time gerido.

### Telas

- Página da equipe: aba Academia com o elenco, idade, OVR, potencial estimado e botão "Subir para o time principal".
- Página do jogador: marca de academia e a org dona.
- Mercado: filtro "Jovens sem academia" e botão "Pôr à venda" no elenco gerido.
- Ligas: tabela da liga de academia em seção recolhida; a copa final aparece como torneio normal.

### Saves antigos

- Save de franquia sem academias: na próxima virada, cada equipe com vaga ganha uma academia gerada. Os jovens livres
  de hoje ficam no mercado com as regras de hoje.
- Banco com 2 ou 3: fica até a próxima janela; aí o excedente vai à venda pela IA (no time gerido, o gestor decide até o
  fim da janela, senão a IA põe à venda o de maior salário).

### Prêmio de revelação

- Sem mudança: menor de 21 no ano, primeiro ano de franquia com 20 mapas de liga. Mapas de academia e da copa das
  academias não contam.

## Decisões do usuário

- Liga de academia por região com copa final.
- Toda franquia tem academia, obrigatória, como custo da vaga.
- Time do VPC não tem academia.
- Jovens entram com 14 ou 15, saem aos 19; sem time, seguem a regra de aposentadoria dos livres.
- A leva de jovens vai direto para as academias.
- Banco de 1 vaga e opção de pôr à venda.
- IA sobe jovens comparando com os alvos do mercado em toda janela.
- Academia com no máximo 1 import; tempo de academia conta para a residência.

## Minhas escolhas (o usuário pode trocar)

- Academia de 5 sem banco; teto de 15% do teto da liga; academia da org, não da vaga.
- Copa final com 8, formato `gsl8`, sem VRS.
- 70% perfil e 30% região no país do jovem.
- Venda pelo gestor com 10% de desconto; compra de jogador de academia a partir dos 16.
- Só a franquia muda; modo aberto e cenário do zero ficam como estão.
- Saída aos 19 na janela do fim do ano; subida só nas janelas e a partir dos 16; vaga reposta na hora.
- Banco flexível durante a janela, dispensa na semana 0.
- Controle do gestor sobre a academia e a geração de ouro fora da academia gerida, como em "Academia do time gerido".

## Deixado para o construtor

- Semana exata da copa das academias e quantas rodadas por semana na liga de academia.
- Curva de salário da academia e a distância entre OVR e potencial na entrada.
- Como a liga de academia entra no calendário sem atrasar a simulação (meta: semestre no máximo 10% mais lento).
- Nomes de campos novos no estado, além de `t.acad`.
