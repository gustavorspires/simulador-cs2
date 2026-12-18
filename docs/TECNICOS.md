# Técnicos

Todo técnico é gerado, nos dois cenários. Nenhum é uma pessoa real. O código fica em `js/core/coach.js` (CSCoach) e as telas em `js/ui/screens/tecnicos.js`.

## Fases

1. Fase 1: os técnicos existem, são contratados, saem quando a equipe fecha e aparecem nas telas e nas notícias.
2. Fase 2: as notas entram nas partidas, no entrosamento e na evolução dos jovens.
3. Fase 3: mercado de técnicos (demissão sob pressão, fim de contrato, equipe grande que tira o técnico de outra, compra do core) e a aba Técnico na Gestão.

## O técnico

| Campo | O que é |
|---|---|
| `nick`, `country`, `born` | Nick do país (mesmo gerador dos jovens), país e ano de nascimento |
| `attrs` | Quatro notas de 35 a 95: Preparação (`prep`), Leitura de jogo (`read`), Gestão (`mgmt`), Formação (`dev`) |
| `src` | `novo` (nunca jogou no cenário) ou `ex` (ex-jogador, com `pid`) |
| `team`, `ct` | Equipe e contrato (`since` e `end`, em semestres) |
| `hist` | Contratações e saídas |
| `ret`, `idle` | Parou de trabalhar; semestres livre |

A nota geral pesa 30% Preparação, 30% Leitura, 25% Gestão e 15% Formação. Fica em `db.coaches`; a equipe guarda o id em `t.coach`.

## De onde vêm

- Técnico novo, que nunca jogou: 26 a 45 anos, notas em torno do nível da equipe que contrata (equipe de OVR 70 procura nota 50; cada ponto de OVR vale 1,2 de nota, entre 40 e 85).
- Ex-jogador: ao se aposentar, quem tem liderança e leitura de jogo altas pode virar técnico. A chance vai de 0 (média de liderança e leitura de 66) a 60%, com 8 pontos a mais para IGL. As notas saem dos atributos dele. Quem largou o CS para estudar ou trabalhar não vira técnico.

## Contratação

Na pré-temporada de cada semestre, a equipe sem técnico procura um (a equipe sem organização, não). Fica com o melhor livre que sirva, se a nota dele estiver até 8 pontos abaixo do que a equipe procura. Sem isso, surge um técnico novo.

Quem serve:

- Cenário do zero: o mesmo escopo de contratação dos jogadores. Com o mercado fechado, só técnico do país da equipe; depois da mesma língua, da região e, por fim, do mundo. A nacionalidade começa travada e abre junto com o mercado.
- Cenário atual: técnico da língua da maioria do elenco (elenco que fala inglês aceita qualquer um da região). Elenco sem maioria aceita qualquer um.

Quando contratam:

- Cenário atual: todas as equipes começam com técnico.
- Cenário do zero: ninguém começa com técnico. A chance de contratar por semestre é (profissionalização da região - 1,5) / 3: zero com profissionalização até 1,5 e certa a partir de 4,5. Numa medição (semente 7), o primeiro técnico chegou em 2006, metade das equipes tinha um em 2009 e quase todas em 2012.

Equipe que fecha libera o técnico. Técnico livre para de trabalhar aos 60 anos ou depois de quatro anos sem equipe.

## Efeito (fase 2)

Sem técnico, a equipe joga como se tivesse um de nota 50 em tudo (e Formação 60, para os jovens evoluírem como antes). A média dos técnicos fica perto de 62.

| Nota | Efeito | Melhor técnico (95) |
|---|---|---|
| Preparação e Leitura de jogo | Força no mapa: 0,06 cada para 30 pontos de diferença da nota 62 | +0,13 de força, uns 2 pontos percentuais por mapa contra um técnico médio e uns 4 contra o pior |
| Leitura de jogo | Diminui o prejuízo quando o meta não favorece o estilo da equipe | 30% menos |
| Gestão | Diminui a perda de força da saciedade (quem ganhou demais) e acelera o entrosamento | 35% menos saciedade; entrosamento 50% mais rápido |
| Formação | Ambiente de evolução dos jogadores de até 23 anos (o ambiente vai de 0,1 a 1,2) | +0,08 (nota 25: -0,08) |

A conta de 1 ponto de força valer uns 17 pontos percentuais por mapa saiu de 3.000 mapas entre duas cópias da mesma equipe (força +0,1: 49,9%; +0,2: 51,9%; +0,4: 55,3%, contra 48,4% sem diferença).

## Mercado (fase 3)

- Pressão: com pressão de 0,6 ou mais (CSMarket.pressOf) e pelo menos um ano de trabalho, a diretoria pode demitir o técnico (35% por ponto acima de 0,3, até 50%). Quando demite, o desmonte do elenco nessa janela fica com 35% da chance.
- Fim de contrato: renova com 75% de chance, menos 25% por ponto de pressão (entre 15% e 85%). Contratos de 2 a 4 semestres.
- Equipe do terço de cima do ranking: 25% de chance por janela de ir atrás de um técnico com 6 ou mais de nota acima do dela, livre ou de uma equipe bem abaixo no ranking. A equipe que perdeu o técnico contrata outro.
- Compra do core: o técnico vai junto com o elenco, a não ser que o da compradora tenha 5 ou mais de nota acima; aí ela fica com o dela e o do core fica na organização vendedora.
- Equipe sem organização não tem técnico (ver CENARIO.md).

Equipes geridas não demitem nem perdem técnico para a IA; se ficarem sem, contratam sozinhas na pré-temporada.

## Telas

- Página da equipe: o técnico na linha do cabeçalho.
- Gestão, aba Técnico: o atual (com Demitir), os livres que servem à equipe (com Contratar) e Procurar técnicos novos, que traz três nomes uma vez por semestre.
- Mundo, Técnicos (`/tecnicos`): os contratados e os livres, com as quatro notas.
- Página do técnico (`/tecnico/:id`): notas, o efeito delas na equipe, títulos de tier 1 e Major no tempo dele, carreira (contratações, demissões com o motivo, fins de contrato).
- Notícias do mercado: tipo "Técnico", no filtro de equipes. Viram também notícia: contratação, demissão e fim de contrato de técnico de equipe do terço de cima do ranking; demissão por pressão de equipe da metade de cima; técnico tirado de outra equipe; técnico que segue o core comprado; e o técnico campeão do Major (o primeiro da carreira ou o enésimo).

## Testes

`tools/coach.test.js` e o trecho de técnicos em `tools/e2e/mundo.py`.
