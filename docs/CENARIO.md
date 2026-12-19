# Cenário do zero (design)

Modo de temporada que começa num cenário pequeno, com regiões equilibradas, e cresce sozinho ao longo de muitos anos.
Os jogadores são todos fictícios; as organizações são reais, cada uma surgindo perto da época dela. O resto não segue
roteiro: quem cresce, quem fecha, quando surge o Major e como as regras mudam sai dos próprios resultados.

## Fases

1. **Mundo inicial** (feito): catálogo de organizações por época, geração do mundo equilibrado,
   estado do cenário por região e escolha do modo ao começar.
2. **Economia** (feito): público, dinheiro, base de jogadores e profissionalização por região, que se alimentam dos
   resultados; migração de jogadores para onde há dinheiro; organizações surgindo quando a região sustenta e fechando
   com prejuízo; o nível médio subindo com a profissionalização.
3. **Organizadoras e calendário** (feito): organizadoras como agentes (surgem, crescem, fecham), com formatos e premiações
   próprios. O calendário deixa de ser uma grade fixa.
4. **A "Valve"** (feito): o Major surge quando o cenário passa de um tamanho; o caminho até ele (convites, Minors, RMR,
   ranking aberto) muda por pressão das métricas de justiça; versões novas do jogo trocam MR, pool e economia.
5. **Estado do cenário** (feito): tela com métricas ano a ano (por região e global), competitividade (campeões diferentes,
   concentração de títulos, dinastias, zebras), marcos em linha do tempo e gráficos de longo prazo.

Calibragem: em várias sementes de 15 a 20 anos o cenário precisa crescer, as regiões precisam divergir e nenhuma pode
dominar sempre.

## Fase 1

### Organizações (`js/core/orgs.js` e `CSScene.catalogOf`)

São as da base atual mais uma lista de organizações históricas, quase todas de 2001 a 2012. Cada uma tem país e uma
faixa de anos em que surge (fnatic, 2004 a 2006). A cada temporada nova a data exata (`debut`) é sorteada dentro da
faixa. As faixas contam de um começo em 2001; noutro ano inicial, andam junto, como a cronologia do jogo.

Quando abre uma vaga na região (`CSMarket.nextInactive`), entra:

1. uma marca conhecida que já surgiu (marcadas com `*`: NAVI, Astralis, FURIA...), a mais antiga primeiro;
2. senão, a organização que surgiu há menos tempo. Quem perdeu a vez só entra se faltar gente nova;
3. senão, a próxima da fila, adiantada. As de fundação confirmada (marcadas com `!`) são adiantadas por último.

Não há data de saída: quem fecha, e quando, é o cenário que decide. Com 35% de chance a vaga vai para quem já saiu
(renovação do circuito, abaixo). Se a lista acabar, entram equipes fictícias.

- Filiais e academies ficam fora (g3nerationX Argentina, MIBR Academy): o dono não pode ter duas equipes no circuito.
- A Eyeballers de 2004 e a EYEBALLERS de hoje são a mesma marca, então são uma organização só.
- As franquias da CGS (2007 e 2008) entram.
- As faixas são aproximadas. A maior parte vem de torneios da época, o resto é de memória; a planilha de trabalho com as
  fontes é https://claude.ai/artifact/7dfkUbn4tw168ywDYfh3s3.

Medido em 2 sementes de 25 anos (a lista inteira basta: nenhuma equipe fictícia em 4 sementes), de 2002 em diante a metade das entradas acontece a até 1 ano da data sorteada. Na Ásia
até 2005 elas são adiantadas em 1 ano (mediana).

### Mundo inicial

- 40 equipes ativas: 16 na Europa, 16 nas Américas e 8 na Ásia, todas reais. Entram as que surgem em 2001 e, para
  completar, as seguintes adiantadas. Nas Américas, pelo menos 6 são da América do Sul.
- Cada equipe tem um país de origem (o da organização, para as reais) e quase sempre joga com 5 jogadores dele.
- Jogadores gerados (nomes pelo país, como os jovens do mercado), com nível amador: força da equipe sorteada em torno
  de 66 na Europa e nas Américas e de 63 na Ásia, e potencial acima do nível atual para o cenário poder crescer.
- Dois agentes livres por equipe.

### Estado do cenário (`st.scene`)

```js
st.scene = { mode: "zero", start: 2001, eco: 0.1,
  regions: { "Europa": { pub, din, base, prof }, "Américas": {...}, "Ásia": {...} } }
```

- `eco` escala a premiação dos eventos (0,1 no começo: um tier 1 paga perto de 100 mil) e sai da economia (fase 2).
- `pub`, `din`, `base` e `prof` começam iguais na Europa e nas Américas e um pouco menores na Ásia, e andam a cada
  semestre (fase 2). Ficam também `target`, `cohort`, `intl`, `star`, `orgs` e `hist` (ver abaixo).

### Regras do começo

Sem regras personalizadas, o modo usa as regras da época: MR15, sem tier 4 nem Major, o big 5 do CS 1.6 (Dust2,
Inferno, Nuke, Train e Aztec; ver Mapas por época) e imprevistos raros. Os tiers 1 a 3 saem das organizadoras
(fase 3); no começo são duas por tier. Com regras personalizadas, formatos de
tier escolhidos ali valem por cima do formato da organizadora.

Os imprevistos raros vieram da fase 1, quando as sedes ainda eram as da grade (quase todas na Europa) e o risco de
visto dava à Europa 34 títulos de tier 1 contra 14 em 6 sementes de 2 anos. Com as sedes nas regiões das
organizadoras o visto deixou de pesar (zerar os imprevistos não muda a conta), mas ficou como está.

### Tela

O início ganha a escolha "Cenário atual" ou "Do zero" (com o ano padrão 2001). Na aba Calendário das regras, um aviso
diz que os tiers 1 a 3 vêm das organizadoras.

## Fase 2: economia (`CSScene.economy`)

Roda uma vez por semestre, na semana 26, antes de a janela abrir (`CSScene.update`, chamada em `weekGen`). Por região:

- **Resultado** (`rel`): fatia dos prêmios do semestre que a região ganhou dividida pela fatia de equipes que ela
  tem. 1 é ganhar o proporcional ao tamanho.
- **Público** (`pub`): cresce por uma logística com o teto da versão do jogo (4 no CS 1.6, 5,5 no CS: Source, 9 no CS:GO e 12 no CS2) e ritmo
  `GROW` de 0,3 por semestre, 15% para mais ou para menos conforme a semente, puxada por
  `0,75 + 0,15 × rel` (rel limitado a 0 a 2) `+ 0,15 × variedade` (campeões diferentes de tier 1 no semestre divididos
  pelos torneios de tier 1), mais 0,03 por evento recebido e um ruído de ±0,1. O público cresce mais quando não é
  sempre o mesmo que ganha.
- **Dinheiro** (`din`) anda 35% do caminho até o público; **base** (`base`) 18%; **profissionalização** (`prof`) 10% do
  caminho até o dinheiro e quase não cai.
- **eco** = 0,1 × média de `din` ponderada pelo número de equipes, de 0,1 a 1,2.

Efeitos, todos lidos pelo mercado só quando `st.scene` existe:

- `target[região]` = 16 (8 na Ásia) × raiz de `din`, com teto de 52, 40 e 28. O passo 4 de `MK.semesterEnd` repõe até o
  alvo (organização da fila pela data em que surge, senão fictícia) e, se a região passou do alvo em mais de 2, a mais fraca
  sai do CS (uma por semestre e região).
- `cohort.sizes` e `cohort.means`: a geração de jovens tem 2 + 1,2 × `base` × (tamanho inicial / 16) por região e
  potencial médio de 70 (cena amadora) a 78 (o do cenário atual) conforme `prof`.
- `intl[região]`: quantas equipes da região podem contratar estrelas de fora (0 a 6), pela razão entre o dinheiro dela
  e o da região mais pobre. `star` é o OVR do top 4% dos jogadores, a régua de estrela dessas contratações enquanto o
  cenário é fraco (no cenário atual a régua é 84).
- Notícia quando muda a região com mais dinheiro.

## Fase 3: organizadoras (`CSScene.organizers`)

`st.scene.orgs`: `{ id, name, region, tier, n, cash, rep, style, born, closed }`. Estrutura fixa desde o começo: duas
organizadoras em cada tier, uma da Europa e uma das Américas, com um torneio por semestre cada (tier 1: ESA e MLG; tier 2:
CTC e Pulse; tier 3: CORTEX e Copa Sul). O tier 4 é da Ascend.

- **Mínimo**: nunca menos de 2 organizadoras nem de 2 torneios por semestre em cada tier de 1 a 3. Faltando organizadora
  no tier 1 ou 2, a melhor do tier de baixo sobe; faltando no tier 3, nasce uma na região com menos organizadoras.
  Faltando torneio, a de maior reputação do tier faz mais um.
- **Subida em cadeia**: quando uma organizadora sobe do tier 2 para o 1, a melhor do tier 3 ocupa a vaga dela no tier 2,
  e uma organizadora nova, da mesma região, entra no tier 3. Quem sobe do tier 3 também abre a vaga para uma nova.

- **Conta**: cada evento terminado rende `prêmio × (0,9 + 0,04 × pub da região) × (0,85 + 0,45 × q) × ruído`, em que
  `q` é metade a fração do top 10 mundial que jogou e metade a fração das 5 melhores da região da casa (nos tiers 2 e 3,
  do top 30 ou 60 e das 10 ou 15 da casa). O prêmio sai do
  caixa. No tier 1 a reputação sobe ou desce com `q`. Nos tiers 2 e 3 ela compara o evento com os outros do mesmo tier
  no semestre (quantas das 30 ou 60 melhores do mundo e das 10 ou 15 melhores da casa jogaram, contra a média do tier) e
  volta aos poucos para 0,5; com a régua do tier 1, quem fazia tier 2 e 3 caía a zero e nunca subia. A receita depende só da região da organizadora (antes era o público dela
  contra a média das regiões, e as asiáticas fechavam todas).
- Caixa acima de 1,2 prêmio de referência: faz mais um evento por semestre (até 3); com 3 e reputação acima de 0,55,
  sobe de tier. Caixa abaixo de -1 prêmio: um evento a menos; sem eventos, fecha, a não ser que seja a última da
  região (aí segura um evento por semestre).
- **Espaço nos tiers**: o tier 2
  comporta 3 + 8 × eco eventos; faltando, a de tier 3 de maior reputação sobe, se a base
  tiver pelo menos metade dos eventos do tier 2. Sem nenhuma no tier 2 ou no tier 3, nasce
  uma. Ninguém sobe nem cria mais um evento num tier que já está no limite (4 + 6 × eco no tier 1, 3 + 8 × eco no 2).
  Antes, as duas de tier 2 do começo subiam e ele passava até 9 anos sem torneios.
- **Novas**: cada região quer `0,5 + 1,2 × din^0,7` organizadoras vivas; faltando, 40% de chance por semestre de nascer
  uma (tier 2 se `din` > 4 e o tier 3 não tiver menos eventos que o 2, senão tier 3), com nome da lista da região; acabando a lista, os nomes voltam com número
  ("Dragon LAN II").
- **Calendário** (`CSScene.plan` e `setupSemester`): até 7 eventos por tier, um por bloco, das organizadoras de maior
  reputação primeiro. Prêmio = 1 milhão, 300 mil ou 100 mil × (0,7 + 0,6 × reputação) × `eco`. Formato pelo tamanho do
  cenário (`CSScene.orgFmt`): chaves de 8 até 55 equipes, de 16 depois, suíço ou grupos duplos pelo estilo da
  organizadora. Sede numa cidade da região dela (arena grande no tier 1). Classificatório: metade das vagas para a
  região da casa, o resto pelo tamanho das outras. Convites: metade para as melhores da região da casa
  (`src.home`), o resto pelo ranking global.

## Fase 4: a "Valve" (`CSScene.valve`)

Roda depois das organizadoras, na semana 26, e grava a decisão nas regras da temporada (`st.rules`, sempre um objeto
novo) para o semestre seguinte. Estado em `st.scene.valve`: `{ ver, majors, path, press, log, hosts, fixed }`. Se o
usuário escolheu regras ao começar (`fixed`), a Valve não mexe em nada.

Nada tem data marcada: cada decisão é sorteada a cada semestre, com uma chance que sai do estado do cenário e da
semente, então cada semente tem a sua história.

- **Versão do jogo**: a ordem real, perto dos anos reais: CS 1.6 (MR15, pool fixa) → CS: Source (a Valve mexe na pool) → CS:GO
  (a pool cresce até 7) → CS2 (MR12, a troca de mapa vira votação). Ver Mapas por época. A distância real da versão anterior é de 3,5, 8 e 11 anos; a troca pode adiantar
  ou atrasar 1,5, 2 e 2,5 anos, sorteada a cada semestre, mais cedo quando o público está perto do teto da versão.
- **Recepção do jogo novo** (`CSScene.launch`): na troca, o público muda na hora de -15% a +15%, com até 4 pontos a mais ou a
  menos por região, e o dinheiro sente metade. Com o público caindo, o alvo de equipes cai e as mais fracas podem sair. O teto
  maior da versão nova deixa o cenário voltar a crescer.
- **Majors**: o primeiro pode ser anunciado do CS: Source em diante, com 44 equipes no circuito. A chance por semestre vai de
  0, com eco 0,12, a 45%, com eco 0,37, vezes o interesse da Valve na semente (0,6 a 1,4); cenário pequeno fica sem Major.
  Depois é um por ano, no 2º semestre. Com 64 equipes e um eco que varia com a semente (0,45 a 0,65), a Valve anuncia
  dois por ano, com 1 chance em 3 por semestre. A
  organizadora de tier 1 de maior reputação organiza, numa arena da região dela, evitando a região do Major anterior.
  A Valve paga o prêmio (2 milhões × eco); a organizadora ganha reputação.
- **Caminho até o Major** (de onde vêm as equipes): `convite` (pelo ranking), `minors` (Minors regionais) e `rmr`
  (RMRs; com o formato de 32, também as vagas diretas por região). Vagas regionais divididas pelo número de equipes
  de cada região, no mínimo 2.
- **Formato do Major** (quantas equipes e como jogam), que cresce com o cenário, como na vida real, e não volta atrás
  (`MAJOR_FMTS`): 16 em grupos GSL → 16 em suíço (64 equipes no circuito e eco 0,35) → 24, com fase de desafiantes e
  fase de lendas de 8 convidados (84 e 0,55) → 32 em três fases suíças, o de hoje (104 e 0,75). O eco pedido varia 15% com a semente. Com as fases de
  lendas, os convidados vêm do ranking; no de 32, das vagas diretas por região, que começam pelo tamanho das regiões.
- **Pressão**: depois de cada Major, cada região soma 5 × (fatia de equipes - fatia de vagas no Major), quando
  positivo; a pressão antiga vale 70%. Passando de 1, a Valve troca para o caminho seguinte, se o circuito já tem
  equipes para ele (48 para os Minors, 72 para os RMRs), e zera a pressão. Ao entrar nos RMRs, as primeiras vagas
  diretas saem do tamanho das regiões.
- Cada decisão vira notícia e marco da linha do tempo (`st.scene.marcos`); o histórico do semestre guarda versão,
  Majors, caminho e formato.

6 sementes de 25 anos (2001 a 2025), com a renovação do circuito ligada:

| Semente | CS: Source | Anúncio do 1º Major | Dois Majors por ano | CS:GO | CS2 | Majors / campeões |
|---|---|---|---|---|---|---|
| 1 | 2003.2 (-10%) | 2005.1 | 2007.1 | 2010.2 (-14%) | 2020.1 (-3%) | 39 / 18 |
| 2 | 2004.2 (+14%) | 2005.1 | 2007.2 | 2013.2 (-4%) | 2024.1 (-9%) | 39 / 19 |
| 3 | 2003.2 (-12%) | 2005.1 | 2011.2 | 2010.2 (+12%) | 2021.1 (-3%) | 35 / 21 |
| 4 | 2003.2 (-13%) | 2005.2 | 2011.2 | 2010.2 (+6%) | 2022.1 (-6%) | 34 / 19 |
| 5 | 2005.1 (-7%) | 2006.1 | 2009.2 | 2013.1 (+4%) | 2023.1 (+6%) | 36 / 17 |
| 6 | 2003.2 (0%) | 2004.2 | 2011.2 | 2010.2 (+14%) | 2020.2 (-13%) | 35 / 16 |

Entre parênteses, o efeito da troca no público. O circuito passa de 40 para 52 a 57 equipes em 2003, 70 a 78 em 2006 e
101 a 112 em 2015. Torneios de tier 1/2/3 por semestre: 2/2/0 no começo, 6/2 a 6/1 a 4 em 2006 e 10 a 11/14/14 no fim, sem nenhum
semestre vazio de tier 2 (o tier 3 só falta no primeiro).

## Fase 5: Estado do cenário (`CSScene.metrics` e `js/ui/screens/cenario.js`)

Tela em Mundo → Estado do cenário, só no cenário do zero. Tudo sai do que já fica salvo (`st.scene` e
`st.history`), sem estado novo:

- Resumo: anos, versão do jogo, Majors e caminho, formato do Major; equipes, organizadoras, títulos de tier 1,
  campeões diferentes, fatia dos títulos com as 5 equipes que mais ganharam e Majors jogados.
- Regiões: equipes, público, dinheiro, base, profissionalização, títulos de tier 1 e Majors.
- Crescimento: linha por região de público, dinheiro, equipes ou profissionalização, semestre a semestre, com o
  valor do semestre ao passar o mouse (ou tocar) e a tabela com os números. Cores das regiões validadas para os dois
  temas (`--reg-eu`, `--reg-am`, `--reg-as`); o nome e o valor ficam na ponta de cada linha.
- Competitividade por ano: torneios de tier 1, campeões diferentes, quem mais ganhou, zebras (título de quem não
  estava no top 8 do ranking no fim do semestre anterior), títulos por região e campeões de Major.
- Dinastias: 3 ou mais semestres seguidos com título de tier 1 ou Major.
- Linha do tempo: marcos (organizadoras que surgem, sobem ou fecham, troca da região mais rica, decisões da Valve) e
  os primeiros títulos de cada região e o primeiro Major.

## Ranking com memória de 12 meses (cenário do zero)

Elenco do top 10 sem nenhuma troca caía para o top 20 ou 30 num semestre. Medido: o resultado de cada equipe no
semestre varia quase só por sorte (variância 1,1 a 1,4 vez a de uma moeda com a chance dada pelo OVR), mas o top 20
fica a poucos pontos de OVR, então um semestre de azar reordena tudo, e o VRS com janela de 6 meses (peso cheio só no
último mês) leva isso direto para o ranking, e daí para os convites. Com a janela de 12 meses (regra
`world.rankWindow`, que a Valve do cenário do zero passa a usar), em 20 semestres: variação média de posição dos
elencos do top 10 sem troca de 3,6 para 2,2; pior queda de 26 para 8 posições; saídas do top 20 de 3 para 0. No
cenário atual a regra também está disponível (12 meses na tela de regras): 4,2 para 2,8, pior queda de 19 para 9.

## Calendário livre (cenário do zero)

O calendário dos tiers 1 a 3 continua saindo das organizadoras, mas sem o molde de um evento por tier e bloco:

- **Eventos simultâneos**: até 14 eventos por tier no semestre. Os 7 primeiros se espalham pelos blocos e os seguintes
  caem em blocos que já têm um evento do mesmo tier. Os convites da semana se resolvem juntos (cada equipe escolhe o
  que vale mais), então eventos simultâneos dividem as equipes.
- **Eventos regionais** (`e.regional`, convites `src.only`): só equipes da região, com todas as vagas de
  classificatório para ela, prêmio de 60% do internacional e 80% do valor na escolha das equipes. O primeiro evento de
  uma organizadora de tier 1 é sempre internacional; os outros são regionais com chance de 25% (tier 1), 50% (tier 2)
  e 65% (tier 3), e de 10% enquanto o circuito tem menos de 56 equipes. No máximo um regional por região em cada bloco, e
  só se a região tem equipes para encher a chave duas vezes. Qualquer torneio de organizadora sem equipes para a chave vira grupos GSL de 16, 8 ou 4, e sem 4
  equipes é cancelado sem prêmio.
- **Organizadoras**: até 3 eventos por semestre no tier 1 e 4 nos outros; sobem de tier com 2 eventos e reputação 0,5.
  O tier 1 comporta 4 + 6 × eco eventos; faltando, a organizadora de tier 2 de maior reputação (preferindo a região com
  menos tier 1) recebe investimento e sobe.
- **Ascend** (tier 4: grupos regionais para quem está fora dos tiers 1 a 3 no bloco): única organizadora do tier 4 desde
  o começo. Começa com 2 etapas por semestre e vai fechando os blocos do calendário: mais uma a cada 2 anos (ou uma a cada
  8 equipes acima de 40 no circuito, o que for maior), até as 7. Nunca diminui.

Numa semente (3) de 15 anos: o tier 1 sai de 2 eventos por semestre para 9 a partir de 2017 (ESA, MLG e Pulse com 3
cada), com 2 a 5 blocos de eventos simultâneos; tier 2 e 3 chegam a 14 cada; 4 a 8 regionais por semestre; 7 Copas
Abertas; e de 93% a 100% das equipes jogam algum torneio no semestre (antes, 56% a 67% nos primeiros anos e sem tier 4).
Noutra semente (5), a CTC também chega ao tier 1 (12 eventos por semestre de 4 organizadoras).

## Contratação por época (`CSMarket.eraHiring` e `CSScene.openness`)

No começo quase não havia elenco internacional, e isso foi mudando. Aqui a mudança sai do próprio cenário, sem ano marcado.

- **Abertura** (`st.scene.open`, 0 a 1 por região): `(profissionalização - 1,5) / 7,5`, mais até 0,12 para cima ou para
  baixo pelo exemplo. Elenco misto ganhando mais títulos de tier 1 do que a fatia dele no top 30 abre o mercado.
- **Cada organização no seu ritmo**: 20% nunca saem do próprio país; as outras somam de -0,85 a +0,05 à abertura da
  região. Até 0,25, só o próprio país; até 0,5, quem fala a mesma língua; até 0,75, a região inteira; acima, o mundo.
- **Trava de região**: só quem está no último nível joga com gente de outra região, até 2 titulares. O limite de 2 não
  muda. Equipe gerida não tem a trava da época, só a de sempre.
- **Jogador**: com o mercado fechado, mudar de região ou de língua pesa mais na resposta dele.
- **Equipe nova** procura gente do próprio país. Faltando, completa com jogadores locais de nível baixo.
- **Jovens**: com o mercado fechado, aparecem mais nos países que têm equipes (peso de 80%, caindo a 20%).

### País de origem de cada equipe

Cada organização tem o país onde o primeiro elenco começou (MOUZ na Alemanha, SK na Suécia, Liquid nos EUA), no catálogo
de `js/core/orgs.js`. Alguns casos: FaZe na Alemanha (a org é americana, mas monta elencos europeus), OG na Dinamarca,
GamerLegion na Alemanha, Falcons na Arábia Saudita, Nemesis na Rússia, Monte na Ucrânia. A JiJieHao é chinesa, mas joga na
Europa e fica na Espanha. GODSENT fica sem país e a 100 Thieves na Austrália, porque o país de origem é de outra região
que a delas neste universo.

- **Elenco inicial**: 99% dos jogadores gerados são do país da equipe.
- **Equipe que entra depois**: em 97% das vezes monta o elenco com gente do próprio país, criando jogadores locais se
  faltar livre.
- **Org que assume um elenco sem dono**: só uma org do catálogo, do mesmo país do elenco. Sem nenhuma, a vaga fica sem
  dono. O cenário do zero não cria organização que não esteja na base, nem para assumir elenco nem para abrir vaga.
- **Compra de núcleo**: só entre equipes do mesmo país.
- **Mercado fechado**: com o nível no país ou na língua, jogador de outra língua fica de fora de todos os caminhos de
  contratação (livre, proposta, multa, venda forçada por dívida). A exceção é a estrela (OVR acima do nível de estrela
  do cenário) indo para uma equipe do terço de cima.
- **Elenco que não acha ninguém**: completa com um jogador local do país da equipe, perto do nível do elenco.

Semente 7, 2001 a 2011: no top 15 de 2011 sobram 9 jogadores de outra língua em 75. Seis são estrelas; os outros 3 estão
num elenco que a Anexis herdou do mTw. Antes desta regra a SK tinha jogadores de 5 países, e o mTw de 5.

Medido em 4 sementes de 25 anos, com as equipes de todo o circuito:

| Ano | De um país (4 ou 5 titulares) | Mesma língua ou região | Com gente de outra região |
|---|---|---|---|
| 2005 | 85% | 15% | 0% |
| 2010 | 80% | 20% | 0% |
| 2016 | 66% | 34% | 0% |
| 2019 | 51% | 42% | 7% |
| 2025 | 40% | 40% | 21% |

No top 30 a abertura vai mais longe: 48% com gente de outra região em 2025. A Ásia sai perdendo: de 2013 em diante ganha
7% dos títulos de tier 1 e Major (antes desta regra, 16%).

O cenário atual não usa nada disso.

## Teto da época (`CSMarket.eraCap`)

No começo, com a cena amadora, a média era baixa, mas alguns jogadores disparavam: em dois anos já havia jogadores de 86
a 88 e times de 80 com a mediana em 68. O potencial dos jogadores iniciais vai até o OVR + 17, os jovens têm o mesmo
desvio e o mesmo teto (95) do cenário atual, e quem joga tier 1 evolui mais rápido. Nada ligava o nível máximo à
maturidade da cena.

Agora cada região tem um teto que sai da profissionalização dela: 80 com prof 1 (o começo), subindo em linha reta até 95
com prof 6. Nas medições a prof chega a 3,5 por volta de 2008 (teto 87,5) e a 6 entre 2013 e 2016. O teto vale para a
região da equipe do jogador; sem equipe, para a região do país dele.

- O talento escondido não muda. O alvo da evolução usa o menor entre o talento e o teto, então o talento acima do teto
  aparece quando a cena amadurece (ou quando o jogador vai para uma região mais profissional).
- A 2 pontos do teto, a subida do semestre (crescimento e choques positivos) desacelera e para no teto. Quem já está
  acima não cai por causa dele: só deixa de subir.
- O olheiro (`p.pa`, as estrelas) estima pelo teto de hoje, para a IA não pagar por um potencial que a cena ainda não
  deixa aparecer.
- A explosão coletiva (`breakouts`) não passa do teto e só escolhe elencos com pelo menos 3 pontos de folga até ele, em
  média. Era ela que criava os times de 85+ no meio de um cenário de 75: um elenco inteiro ganhava de 4 a 9 pontos.
- Fora do cenário do zero o teto é 95, como antes.

Sementes 7 e 11, 2001 a 2009, antes e depois:

| | Antes | Depois |
|---|---|---|
| Melhor equipe em 2003 | 80 | 77 a 78 |
| Melhor equipe em 2005 | 81 a 82 | 78 a 79 |
| Melhor equipe em 2009 | 84 a 88 | 82 a 83 |
| Titulares com 85+ em 2005 | 3 a 9 | 0 a 1 |
| Titulares com 85+ em 2009 | 21 a 27 | 5 a 6 |

A mediana dos titulares quase não muda (68 a 72). Sobram 0 a 2 jogadores acima do teto por semestre, de troca de função
(o OVR é calculado pela função, e um AWPer que vira entry pode subir vários pontos de uma vez).

## Dinheiro que acompanha a cena (`CSMarket.zMoney`)

No cenário do zero os prêmios eram escalados pela economia, mas o patrocínio não: o líder recebia 1,45 milhão por semestre
desde 2001, quando um tier 1 pagava uns 100 mil. Como o orçamento de contratação é uma fração do caixa, entre 2005 e 2013
a mediana de caixa do top 10 ficou entre 3 e 10 milhões, e a das equipes do 11º ao 40º, entre 0,4 e 1,9 milhão.

Agora, só no cenário do zero:

- Patrocínio, estrutura da organização, caixa de referência (o do começo, o de quem nasce e o da conta do salário) e os
  aportes (grupo de investimento e supertime) são multiplicados por `0,4 + 0,08 × dinheiro da região`, de 0,5 a 1,2.
- O patrocínio cresce em linha com a posição no ranking (200 mil + 900 mil × percentil) em vez do quadrado. A estrutura
  (50 mil + 450 mil × percentil², vezes o mesmo multiplicador) continua crescendo com o quadrado, então ficar no topo
  custa caro e o meio da tabela guarda quase tanto quanto o líder.

Semente 7, mediana do caixa: no top 10, de 0,5 a 3,5 milhões entre 2001 e 2012 (antes, 1,1 a 6,6); do 11º ao 40º, de
0,3 a 1,2 milhão. O topo fica com 2 a 5 vezes o caixa do meio (antes, 5 a 13 vezes), e o que sobra de diferença vem dos
prêmios. Com o piso de 0,3 e a estrutura antiga, metade das equipes do meio ficava no vermelho em 2005 e era obrigada a
vender.

## Desgaste da organização (`CSMarket.orgWear`)

Organização que passa muito tempo no topo entra em crise uma hora, como fnatic, NiP e SK. `t.topRun` conta os semestres
no top 10 (fora dele, perde 2). A partir de 6 (3 anos), cada semestre tem 4% de chance a mais de crise, até 35%:

- metade das vezes o patrocinador principal não renova, na outra metade o dono tira dinheiro;
- o patrocínio cai pela metade (e volta aos poucos, como sempre, para o que a posição atrai) e 60% do caixa sai;
- a diretoria congela as contratações por um ano (`t.crisis`, orçamento de transferências zerado);
- metade das vezes a estrela é vendida para quem puder pagar.

Depois da crise a conta zera. Equipe gerida e sem organização ficam de fora.

Com o dinheiro que acompanha a cena e o desgaste, em 4 sementes de 25 anos (3, 7, 11 e 21):

| | Antes | Depois |
|---|---|---|
| Das 10 do top 10, seguem depois de 1 ano | 5,8 a 6,2 | 5,7 a 6,0 |
| Depois de 3 anos | 3,6 a 4,4 | 2,8 a 3,5 |
| Depois de 5 anos | 2,8 a 3,1 | 2,1 a 2,5 |
| Depois de 10 anos | 1,1 a 1,9 | 0,9 a 1,7 |
| Organizações diferentes no top 10 em 25 anos | 59 a 65 | 65 a 72 |
| Sequência mais longa no top 10 | 11 a 16 anos | 7 a 10 anos |

De um ano para o outro o top 10 muda quase o mesmo; o que muda é quanto tempo uma organização fica lá. A distribuição de
força no fim (2025) não muda: melhor jogador 94 a 96, mediana dos titulares 77 a 79.

## Quebra do domínio no começo

Com poucos times e o mercado fechado, uma equipe podia ganhar quase tudo por anos. Além da saciedade e da compra do core
(que valem nos dois cenários, ver COMO-FUNCIONA.md), o cenário do zero tem três regras ligadas à profissionalização da
região (prof 1 no começo; nenhuma delas vale com 4 ou mais):

- **Estrela não fica presa** (`starMove`): jogador no nível de estrela (`st.scene.star`) pode ir para uma equipe do terço
  de cima mesmo com o mercado dela fechado, com até um estrangeiro de outra região, e topa mais fácil.
- **Organização que fecha** (`takeOver`): até 5% por semestre o patrocinador sai. Metade das vezes o elenco segue junto numa
  organização nova, com os pontos; na outra metade, cada um vai para um lado.
- **Estudar ou trabalhar** (`jobQuit`): até 4% por semestre com 21 anos ou mais (2% antes), metade para estrelas. Abre vaga
  para um jovem da região, como uma aposentadoria.

Em 4 simulações de 25 anos, a fatia dos dois maiores campeões em títulos grandes ficou assim (antes, depois):

| Período | Antes | Depois |
|---|---|---|
| 2001 a 2005 | 48% a 77% | 37% a 57% |
| 2006 a 2010 | 33% a 46% | 27% a 33% |
| 2011 a 2015 | 24% a 35% | 24% a 30% |
| 2016 a 2025 | 19% a 23% | 14% a 21% |

A queda do top 10 para fora do top 30 em um ano foi de 10,1% para 13,9%.

### Fim de ciclo no cenário do zero

Duas mudanças na regra de fim de ciclo (`cycles`), só no cenário do zero:

- **Elenco subindo**: fora do top 10, ir bem no tier 2 (a mesma conta do resultado de tier 1, `st.mkt.hot2`) ou subir 10
  posições no ranking em um semestre tira desgaste. Antes, quem dominava o tier 2 somava desgaste por não ter título de
  tier 1 e acabava o ciclo antes de chegar ao topo.
- **Tempo do núcleo**: o núcleo é o elenco de quando ele se formou e acaba quando restam 2 ou menos daqueles jogadores.
  Depois de 3 anos juntos, cada semestre soma 2,5% à chance de fim de ciclo no top 30, mesmo ganhando.

Duas sementes, 2001 a 2013, fins de ciclo pela posição no ranking antes:

| | 1º a 5º | 6º a 10º | 11º a 30º |
|---|---|---|---|
| Antes, semente 7 | 6 | 21 | 47 |
| Depois, semente 7 | 11 | 19 | 26 |
| Antes, semente 11 | 9 | 23 | 47 |
| Depois, semente 11 | 8 | 14 | 25 |

O núcleo mais longo no top 10 ficou em 6,5 anos (semente 7) e 5 (semente 11). O cenário atual não muda: 12,1% do top 10
fora do top 30 um ano depois, antes e depois.

## Equipes sem organização (`CSMarket.orgLeave`, `goOrgless`)

Vale nos dois cenários. Quando uma organização sai do CS (decisão rara, renovação do circuito, patrocinador que sai no cenário do zero, região encolhendo) e o elenco está completo, metade das vezes os jogadores seguem juntos sem organização, como "ex-Nome" (60% quando a região ainda é amadora, com profissionalização abaixo de 2). A equipe guarda o elenco e os pontos.

Sem organização, a equipe:

- recebe um quarto do patrocínio que a posição no ranking atrairia, fica com 10% do caixa e não tem técnico nem escudo;
- perde jogadores com mais facilidade: quem joga nela aceita proposta de uma equipe com organização com 0,25 a mais de chance.

A partir da janela seguinte, uma organização contrata o elenco com chance de 30% mais 45% vezes o percentil no ranking (de 30% para a última a 75% para a primeira), e fica com os pontos. Depois de um ano sem organização, o elenco se desfaz com 60% de chance por janela (30% na metade de cima do ranking).

Nas equipes do banco de dados (cenário atual), uma equipe pode ser marcada com `"orgless": true` em `data/teams.json`. Em dezembro de 2026 nenhuma está marcada: as que pareciam mix (magic, FOKUS, DENDELE, Phantom, JiJieHao, K27, UNiTY) têm organização, e a DEPO ficou sem confirmação.

No catálogo do cenário do zero (`js/core/orgs.js`), um `~` no fim da linha marca quem não tinha organização. São 64 das 149:

- clãs com marca própria: Clan Z, Spirit of Amiga, M19, Ocrana, Dynamic Crew, eoLithic, GoodGame, a-Losers, Clan-IT, Begrip, spiXel, k23, hoorai, emuLate, Frag eXecutors, armaTeam; os da CAL americana (Domain of Pain, Infernum, X3, xeno, d6, darkside, eminence, eXs, Gamers-X, nerve, pinnacle, simply wicked, TSO, zEx, rival, Turmoil, PhrenetiK); Punto cL, Revoltz, semXorah; na Ásia e na Oceania, Pantheon, function zer0, iCHOR, OLO, RageFaction, XCN, MaveN Crew, EXECUTIONERS, WhiteBox, NXL, Passionate Future;
- mix de verdade: Allstars (finlandesa, 2001 a 2003), The Titans, United 5;
- sem confirmação: Nordic Division, DELTA, DTS, FA, The Stomping Grounds, South Alliance, X3O, Blight Gaming, 23, dk, project_kr, FvW, Sequential Gaming, CyberZen.

O resto é organização: tinha estrutura e patrocínio, e a marca passou por mais de uma line (mTw, aAa, 4Kings, NoA, team9, Team 3D, compLexity, as franquias da CGS, wNv e as outras). Uma organização inativa do catálogo pode contratar um elenco sem organização; um clã ou mix inativo, não.

No cenário do zero, com a região amadora, quase não há organização para contratar e o clã dura mais: as duas chances (ser contratado e se desfazer) são multiplicadas por (profissionalização - 1) / 3, com piso de 15% e 12%.

Quem tem organização também é protegido:

- Fim de patrocínio (cenário do zero): o top 10% do ranking tem 15% da chance e o terço de cima, 50%; marca conhecida do catálogo (`*`), metade. A renovação do circuito também tira marca conhecida com metade da chance.
- Com muitas equipes sem organização na região, a organização que quer um elenco pronto contrata uma delas em vez de comprar a line de outra: no fim de patrocínio, a chance de outra organização ficar com o elenco cai de 50% para 50% × (1 - 1,5 × fatia sem organização), com piso de 20% disso; a compra do core cai para (1 - 2 × fatia), também com piso de 20%.

Em 12 anos (sementes 7 e 3), as contratações de equipes sem organização foram de 66 a 68, contra 7 a 10 compras de line de uma organização por outra (fim de patrocínio, dívida e compra do core). Antes do ajuste, a SK, a NiP, a Team 3D e a TitaNs tinham saído até 2003 na semente 7; depois, em 2012 seguiam NiP, Evil Geniuses, MIBR, fnatic e 4Kings (semente 7) e SK, NiP, Evil Geniuses, MIBR, Virtus.pro e 4Kings (semente 3). Equipe sem organização que fica com menos de 4 jogadores se desfaz na janela. Numa simulação (semente 7), eram 30 das 40 equipes sem organização em 2001, 29 de 64 em 2005, 13 de 89 em 2009 e 3 de 92 em 2011.

Numa simulação do cenário do zero (semente 7, 18 anos), havia de 1 a 4 equipes sem organização por vez; no cenário atual (semente 11, 8 anos), de 0 a 5.

## Notícias do cenário do zero

Além das notícias de sempre, viram notícia:

- abertura do mercado de cada região, uma vez por passo: outros países da mesma língua, a região inteira, o mundo (`CSScene.openNews`, pela equipe típica da região);
- cada etapa nova da Ascend no tier 4;
- saída do CS para estudar ou trabalhar de jogador de equipe da metade de cima do ranking, e um resumo da janela quando 3 ou mais largam o CS;
- organizadoras, versões do jogo, Valve e mapas (como antes, pelos marcos).

Nos dois cenários: técnicos (ver TECNICOS.md) e acomodação, quando uma equipe passa de 0,5 de saciedade (`CSMarket.satOf`), no máximo uma vez a cada um ano e meio por equipe.

## Mapas por época (`CSScene.rotatePool`, `MAP_ERA`)

No cenário do zero quem decide a pool é a Valve do simulador, na virada do semestre. A rotação do cenário atual (sai o menos jogado, entra o votado) fica desligada até o CS2.

- **CS 1.6**: pool fixa com o big 5, Dust2, Inferno, Nuke, Train e Aztec (a WCG 2002, por exemplo, usou esses cinco).
- **Chegada do CS: Source**: a Valve troca 1 ou 2 mapas, mantendo 5.
- **Depois de cada Major** (a partir do primeiro): sai um mapa e entra um candidato. Sai por sorteio, com peso 3 para o menos jogado do semestre, 1,5 para os abaixo da mediana e 1 para os outros; o que acabou de entrar não sai, e mapa que a época já não permite sai primeiro (peso 51). Entra um candidato da época, com peso 1,5 para quem nunca esteve na pool; os 2 últimos que saíram esperam.
- **CS:GO**: chega com a pool que estava, menos os mapas que não existem nele (Prodigy, Forge). Nos dois primeiros Majors a pool cresce até 7 (entra um, nenhum sai); depois, a troca de sempre.
- **CS2**: a troca depois de cada Major vira a votação do cenário atual (sai o menos jogado; as equipes votam entre dois candidatos da época; a campeã do Major vota com peso 2).

Candidatos, um punhado por época, com as datas reais de lançamento (ou de quando ficaram prontos para o competitivo); 2013,5 é o 2º semestre de 2013:

| Mapa | Quando pode entrar | Versões |
|---|---|---|
| Dust2, Inferno, Nuke, Train | sempre | todas |
| Aztec | 2000 a 2017,5 | 1.6, Source, CS:GO |
| Cobblestone | desde 2000 | todas |
| Prodigy | 1999 a 2012,5 | 1.6, Source |
| Mirage (o cpl_strike da CPL) | desde 2004 | todas |
| Tuscan (a versão livre do cpl_mill) | 2005 a 2012,5 e 2022,5 a 2023,5 | todas |
| Forge | 2011 a 2012,5 | 1.6, Source |
| Cache | 2013,5 a 2023,5 e desde 2026 | CS:GO, CS2 |
| Overpass | desde 2013,5 | CS:GO, CS2 |
| Season | 2013 a 2015,5 | CS:GO, CS2 |
| Vertigo (a versão de 2019) | desde 2019 | CS:GO, CS2 |
| Anubis | desde 2020 | CS:GO, CS2 |
| Ancient | desde 2020,5 | CS:GO, CS2 |
| Thera, Mills | 2024,5 | CS2 |
| Grail | 2025 a 2025,5 | CS2 |

Aztec, Prodigy, Forge, Season, Mills e Grail só existem no cenário do zero (`data/maps.json`, `"zero": true`): não aparecem na rotação, nas regras nem na criação de equipe do cenário atual.

Numa simulação (semente 7): o Source chegou em 2005 e trocou Aztec e Train por Tuscan e Mirage; o primeiro Major veio em 2008, e a partir daí a pool mudou depois de cada Major; o CS:GO chegou em 2013 (o Prodigy saiu) e a pool chegou a 7 em 2015,5.

## Meta do jogo

Ver [META.md](META.md).

## Burnout, nível do treino e cenas em alta (regras `world.burnout`, `world.scrims`, `world.booms`)

Ligadas nas regras do começo do cenário do zero e desligadas no cenário atual (tela de regras, em Mundo). Vieram da
pesquisa sobre cenários reais: a Astralis caiu em 2020 com dois titulares afastados por burnout depois de anos de
calendário cheio; regiões com muitas equipes fortes treinam melhor; e países pequenos explodem quando aparece uma
geração ou um título (Brasil em 2016, Mongólia nos anos 2020). A regra "Fim de dinastia" (`world.dynasty`) foi
trocada pelo burnout; saves com ela ligada passam a ter o burnout ligado.

**Burnout** (`MK.burnoutEnd`, no fim de cada semestre). O desgaste de cada jogador (`p.wear`) cai pela metade e soma:
mapas jogados no semestre acima de 1,8 vez um semestre cheio (`FULL_MAPS`), vezes 1,5; e, para titular de equipe
com 2 ou mais semestres seguidos de título (`st.reign`), 0,6 por semestre a mais, até 2. Acima de 3, joga com até 2
pontos a menos em todos os atributos (`p.burn`, no ajuste da série). Titular com desgaste 5 ou mais tem chance (20%
por ponto acima de 4, até 45%) de se afastar um semestre: vai para o banco, não pode ser promovido nem dispensado e
volta descansado. Na ficha: "desgastado" e "afastado".

**Nível do treino** (`MK.scrimMap`, a cada semana da evolução). Termo somado ao ambiente de evolução de cada jogador:
0,02 por ponto de diferença entre a média das 6 melhores outras equipes da região (os parceiros de treino) e essa
média no circuito todo, de -0,08 a +0,08.

**Cenas em alta** (`st.booms[país]`). Por 8 semestres o país forma mais jovens (peso ×(1 + 2s), mais s × metade do
maior peso da região, para país pequeno aparecer) e melhores (+4s de potencial), com `s` caindo de 1 a 0; a
geração de ouro também passa a sair mais desse país. Começa com uma geração de ouro do país, com um título
histórico (primeiro Major do país, ou primeiro tier 1 de país com menos de 4% dos jogadores, contando equipes com 3
titulares do país) e, no cenário do zero, por acaso (6% por semestre, país fora dos 3 maiores da região). No cenário do
zero, o país em alta também puxa o público da região. Cada fase vira notícia e marco da linha do tempo.

## Lendas (regra `major.legends`)

As 8 equipes dos playoffs de um Major entram direto no seguinte (`st.legends`, fonte de convites `lendas`); faltando
alguma, entra a melhor do ranking. A Valve do cenário do zero liga a regra nos formatos de 16 e 24 equipes e desliga
no de 32, que tem vagas diretas por região. Nos Majors de fase única, 8 entram direto já na fase 1 (a validação aceita
convidadas na fase 1 só no Major) e os classificatórios dão as outras 8. RMR de região pequena com menos equipes do que
a chave vira grupos GSL de 8 ou 4, com no máximo metade das vagas.

## Quinze temporadas, antes e depois das correções

Medido com o começo antigo (2012, no CS 1.6, com crescimento mais lento e datas fixas da Valve).

6 sementes de 15 anos (2012 a 2026). "Correções": receita das organizadoras, última organizadora da região, nomes,
variedade no público e fim de dinastia. Última coluna: burnout no lugar do fim de dinastia, nível do treino, cenas
em alta e Lendas. Numa semente de 12 anos houve 12 fases de ouro (6 por geração de ouro, 4 por título histórico, 2 por
acaso) e 9 afastamentos por burnout.

| | Antes | Correções | Burnout, treino, cenas em alta e Lendas |
|---|---|---|---|
| Títulos de tier 1 (Europa / Américas / Ásia) | 69% / 28% / 3% | 61% / 34% / 4% | 58% / 33% / 9% |
| Majors (Europa / Américas / Ásia) | 71 / 34 / 3 | 64 / 35 / 5 | 54 / 37 / 17 |
| Maior sequência com título (média das sementes) | 13,8 semestres | 8,8 | 7,7 |
| Maior sequência (pior semente) | 22 | 12 | 10 |
| Títulos com as 5 equipes que mais ganharam | 71% | 62% | 61% |
| Campeões diferentes de tier 1 | 17,7 | 19,0 | 18,0 |
| Organizadoras asiáticas vivas no fim | 4 de 30 | 36 de 36 | 37 de 37 |

Sem erros nem travas em nenhuma; save comprimido de uns 0,65 milhão de caracteres no fim (menor que 15 anos do
cenário atual). A Europa ainda ganha mais, com variação grande entre sementes (de 40% a 75% dos títulos), e a Ásia
continua fraca nos títulos mesmo com torneios em casa.

## O que as simulações mostram

Também do começo antigo.

Numa semente (21) de 10 anos: o eco vai de 0,1 a 0,7, o circuito de 40 para 99 equipes (45, 40 e 14), as
organizadoras de 4 para 13 vivas (3 fecharam, todas na Ásia), a Europa tem mais dinheiro desde o começo e as Américas
chegam perto (público 9,5 contra 7,6 no fim). A Europa ficou com 79 títulos de tier 1, as Américas com 23.

A Europa ganha mais do que deveria. Em 6 sementes de 3 anos, 78 títulos de tier 1 contra 34 das Américas e nenhum da
Ásia. Nos 2 primeiros semestres a conta é parecida com a da fase 1 (25 a 13 contra 23 a 16 em 10 sementes); a
diferença cresce depois, porque a região que ganha recebe mais equipes, mais jovens e mais vagas de tier 1, e quem
joga tier 1 evolui mais. Medido e descartado como causa: força inicial dos elencos (iguais), visto, alvo de equipes,
gerações de jovens e importação de estrelas (desligar cada um não muda a conta). A fase 4 não mexe nos tiers 1 a 3,
então a calibragem continua pendente.
