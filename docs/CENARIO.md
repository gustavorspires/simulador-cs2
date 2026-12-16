# Cenário do zero (design)

Modo de temporada que começa num cenário pequeno, com regiões equilibradas, e cresce sozinho ao longo de muitos anos.
Os jogadores são todos fictícios; as organizações são reais (as que existiam no começo, e outras surgindo com o tempo)
mais equipes fictícias. Nada segue datas reais: quem cresce, quando surge o Major e como as regras mudam sai dos
próprios resultados.

## Fases

1. **Mundo inicial** (feito): catálogo de organizações por geração, geração do mundo fictício equilibrado,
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

### Catálogo de organizações (`js/core/scene.js`)

As organizações são as da base atual (as 80 do circuito, as da franquia e as reservas), cada uma com uma geração:

- **Geração 1**, já existiam no começo: NiP, fnatic, SK, MOUZ, Natus Vincere, Virtus.pro, Copenhagen Wolves, MIBR,
  Complexity, Evil Geniuses, paiN e TYLOO.
- **Geração 2**, do meio do caminho (Astralis, FaZe, G2, Liquid, Cloud9, FURIA, Gambit...).
- **Geração 3**, o resto.

A geração só diz a ordem em que as organizações ficam disponíveis; na fase 2 quem decide se uma organização entra é a
economia da região. Na fase 1 elas ficam inativas, na fila da região (`order`), e entram pelo mecanismo que já
existe: quando uma equipe da região fecha, a próxima inativa da fila assume a vaga.

### Mundo inicial

- 40 equipes ativas: 16 na Europa, 16 nas Américas (metade com país da América do Norte, metade da América do Sul) e
  8 na Ásia. As organizações de geração 1 entram; o resto são equipes fictícias com nomes de clã.
- Cada equipe tem um país de origem (o da organização, para as reais) e quase sempre joga com 5 jogadores dele.
- Jogadores gerados (nomes pelo país, como os jovens do mercado), com nível amador: força da equipe sorteada em torno
  de 66 na Europa e nas Américas e de 63 na Ásia, e potencial acima do nível atual para o cenário poder crescer.
- Dois agentes livres por equipe.

### Estado do cenário (`st.scene`)

```js
st.scene = { mode: "zero", start: 2012, eco: 0.1,
  regions: { "Europa": { pub, din, base, prof }, "Américas": {...}, "Ásia": {...} } }
```

- `eco` escala a premiação dos eventos (0,1 no começo: um tier 1 paga perto de 100 mil) e sai da economia (fase 2).
- `pub`, `din`, `base` e `prof` começam iguais na Europa e nas Américas e um pouco menores na Ásia, e andam a cada
  semestre (fase 2). Ficam também `target`, `cohort`, `intl`, `star`, `orgs` e `hist` (ver abaixo).

### Regras do começo

Sem regras personalizadas, o modo usa as regras da época: MR15, sem tier 4 nem Major, a pool clássica (Dust2,
Inferno, Nuke, Train, Mirage, Cobblestone e Overpass) e imprevistos raros. Os tiers 1 a 3 saem das organizadoras
(fase 3); no começo são dois tier 1 (ESA e MLG) e dois tier 2 (CTC e Pulse). Com regras personalizadas, formatos de
tier escolhidos ali valem por cima do formato da organizadora.

Os imprevistos raros vieram da fase 1, quando as sedes ainda eram as da grade (quase todas na Europa) e o risco de
visto dava à Europa 34 títulos de tier 1 contra 14 em 6 sementes de 2 anos. Com as sedes nas regiões das
organizadoras o visto deixou de pesar (zerar os imprevistos não muda a conta), mas ficou como está.

### Tela

O início ganha a escolha "Cenário atual" ou "Do zero" (com o ano padrão 2012). Na aba Calendário das regras, um aviso
diz que os tiers 1 a 3 vêm das organizadoras.

## Fase 2: economia (`CSScene.economy`)

Roda uma vez por semestre, na semana 26, antes de a janela abrir (`CSScene.update`, chamada em `weekGen`). Por região:

- **Resultado** (`rel`): fatia dos prêmios do semestre que a região ganhou dividida pela fatia de equipes que ela
  tem. 1 é ganhar o proporcional ao tamanho.
- **Público** (`pub`): cresce por uma logística com teto 12 (`GROW` 0,14 por semestre), puxada por
  `0,75 + 0,15 × rel` (rel limitado a 0 a 2) `+ 0,15 × variedade` (campeões diferentes de tier 1 no semestre divididos
  pelos torneios de tier 1), mais 0,03 por evento recebido e um ruído de ±0,1. O público cresce mais quando não é
  sempre o mesmo que ganha.
- **Dinheiro** (`din`) anda 35% do caminho até o público; **base** (`base`) 18%; **profissionalização** (`prof`) 10% do
  caminho até o dinheiro e quase não cai.
- **eco** = 0,1 × média de `din` ponderada pelo número de equipes, de 0,1 a 1,2.

Efeitos, todos lidos pelo mercado só quando `st.scene` existe:

- `target[região]` = 16 (8 na Ásia) × raiz de `din`, com teto de 52, 40 e 28. O passo 4 de `MK.semesterEnd` repõe até o
  alvo (organização da fila por geração, senão fictícia) e, se a região passou do alvo em mais de 2, a mais fraca
  sai do CS (uma por semestre e região).
- `cohort.sizes` e `cohort.means`: a geração de jovens tem 2 + 1,2 × `base` × (tamanho inicial / 16) por região e
  potencial médio de 70 (cena amadora) a 78 (o do cenário atual) conforme `prof`.
- `intl[região]`: quantas equipes da região podem contratar estrelas de fora (0 a 6), pela razão entre o dinheiro dela
  e o da região mais pobre. `star` é o OVR do top 4% dos jogadores, a régua de estrela dessas contratações enquanto o
  cenário é fraco (no cenário atual a régua é 84).
- Notícia quando muda a região com mais dinheiro.

## Fase 3: organizadoras (`CSScene.organizers`)

`st.scene.orgs`: `{ id, name, region, tier, n, cash, rep, style, born, closed }`. Começa com ESA e CTC na Europa e MLG
e Pulse nas Américas.

- **Conta**: cada evento terminado rende `prêmio × (0,9 + 0,04 × pub da região) × (0,85 + 0,45 × q) × ruído`, em que
  `q` é metade a fração do top 10 mundial que jogou e metade a fração das 5 melhores da região da casa. O prêmio sai do
  caixa. A reputação sobe ou desce com `q`. A receita depende só da região da organizadora (antes era o público dela
  contra a média das regiões, e as asiáticas fechavam todas).
- Caixa acima de 1,2 prêmio de referência: faz mais um evento por semestre (até 3); com 3 e reputação acima de 0,55,
  sobe de tier. Caixa abaixo de -1 prêmio: um evento a menos; sem eventos, fecha, a não ser que seja a última da
  região (aí segura um evento por semestre).
- **Novas**: cada região quer `0,5 + 1,2 × din^0,7` organizadoras vivas; faltando, 40% de chance por semestre de nascer
  uma (tier 2 se `din` > 4, senão tier 3), com nome da lista da região; acabando a lista, os nomes voltam com número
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

- **Versão do jogo**: CS 1.6 (MR15, pool fixa) → CS:GO quando o eco passa de 0,25 e já se foram 3 anos (a pool passa a
  mudar pela rotação de sempre) → CS2 com eco acima de 0,8 e 11 anos (MR12).
- **Majors**: nenhum até eco 0,22 e 44 equipes; depois um por ano, no 2º semestre; com eco 0,5 e 64 equipes, dois. A
  organizadora de tier 1 de maior reputação organiza, numa arena da região dela, evitando a região do Major anterior.
  A Valve paga o prêmio (2 milhões × eco); a organizadora ganha reputação.
- **Caminho até o Major** (de onde vêm as equipes): `convite` (pelo ranking), `minors` (Minors regionais) e `rmr`
  (RMRs; com o formato de 32, também as vagas diretas por região). Vagas regionais divididas pelo número de equipes
  de cada região, no mínimo 2.
- **Formato do Major** (quantas equipes e como jogam), que cresce com o cenário, como na vida real, e não volta atrás
  (`MAJOR_FMTS`): 16 em grupos GSL → 16 em suíço (64 equipes no circuito e eco 0,35) → 24, com fase de desafiantes e
  fase de lendas de 8 convidados (84 e 0,55) → 32 em três fases suíças, o de hoje (104 e 0,75). Com as fases de
  lendas, os convidados vêm do ranking; no de 32, das vagas diretas por região, que começam pelo tamanho das regiões.
- **Pressão**: depois de cada Major, cada região soma 5 × (fatia de equipes - fatia de vagas no Major), quando
  positivo; a pressão antiga vale 70%. Passando de 1, a Valve troca para o caminho seguinte, se o circuito já tem
  equipes para ele (48 para os Minors, 72 para os RMRs), e zera a pressão. Ao entrar nos RMRs, as primeiras vagas
  diretas saem do tamanho das regiões.
- Cada decisão vira notícia e marco da linha do tempo (`st.scene.marcos`); o histórico do semestre guarda versão,
  Majors, caminho e formato.

Numa semente (21) de 15 anos: primeiro Major em 2016 (ESA, Belgrado, 16 por convite em grupos), CS:GO em 2016, Major
de 16 em suíço em 2018, Minors e dois Majors por ano em 2020 (pressão da Ásia), Major de 24 em 2021, de 32 em 2023 e
CS2 em 2023. Os Majors se alternam entre ESA e MLG.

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

## Fim de dinastia (regra `world.dynasty`)

Ligada nas regras do começo do cenário do zero, desligada no cenário atual (e na tela de regras, em Mundo).
`MK.dynastyEnd`, no fim de cada semestre:

- `st.reign[equipe]`: semestres seguidos com título de tier 1 ou Major.
- A partir de 3, a moral dos titulares cai 5 por semestre a mais (até 16).
- A partir de 4, os titulares jogam com 0,4 ponto a menos em todos os atributos por semestre a mais, até 2
  (`p.sat`, entra no ajuste da série junto com a moral; some quando a sequência acaba ou o jogador sai).
- A partir de 4, cada titular de até 30 anos tem 12% de chance por semestre a mais (até 40%) de querer um novo
  desafio (`p.challenge`): pede para sair (não renova, sai mais barato, aceita mais fácil outra equipe) e não aceita ir
  para outra equipe com 2 ou mais semestres seguidos de título.
- Na ficha: "quer novo desafio" e "saciado".

## Quinze temporadas, antes e depois das correções

6 sementes de 15 anos (2012 a 2026), mesmo código fora as correções (receita das organizadoras, última organizadora
da região, nomes, variedade no público, fim de dinastia):

| | Antes | Depois |
|---|---|---|
| Títulos de tier 1 (Europa / Américas / Ásia) | 69% / 28% / 3% | 61% / 34% / 4% |
| Majors (Europa / Américas / Ásia) | 71 / 34 / 3 | 64 / 35 / 5 |
| Maior sequência com título (média das sementes) | 13,8 semestres | 8,8 |
| Maior sequência (pior semente) | 22 | 12 |
| Títulos com as 5 equipes que mais ganharam | 71% | 62% |
| Campeões diferentes de tier 1 | 17,7 | 19,0 |
| Organizadoras asiáticas vivas no fim | 4 de 30 | 36 de 36 |

Sem erros nem travas em nenhuma; save comprimido de uns 0,65 milhão de caracteres no fim (menor que 15 anos do
cenário atual). A Europa ainda ganha mais, com variação grande entre sementes (de 40% a 75% dos títulos), e a Ásia
continua fraca nos títulos mesmo com torneios em casa.

## O que as simulações mostram

Numa semente (21) de 10 anos: o eco vai de 0,1 a 0,7, o circuito de 40 para 99 equipes (45, 40 e 14), as
organizadoras de 4 para 13 vivas (3 fecharam, todas na Ásia), a Europa tem mais dinheiro desde o começo e as Américas
chegam perto (público 9,5 contra 7,6 no fim). A Europa ficou com 79 títulos de tier 1, as Américas com 23.

A Europa ganha mais do que deveria. Em 6 sementes de 3 anos, 78 títulos de tier 1 contra 34 das Américas e nenhum da
Ásia. Nos 2 primeiros semestres a conta é parecida com a da fase 1 (25 a 13 contra 23 a 16 em 10 sementes); a
diferença cresce depois, porque a região que ganha recebe mais equipes, mais jovens e mais vagas de tier 1, e quem
joga tier 1 evolui mais. Medido e descartado como causa: força inicial dos elencos (iguais), visto, alvo de equipes,
gerações de jovens e importação de estrelas (desligar cada um não muda a conta). A fase 4 não mexe nos tiers 1 a 3,
então a calibragem continua pendente.
