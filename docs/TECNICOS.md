# Técnicos

Todo técnico é gerado, nos dois cenários. Nenhum é uma pessoa real. O código fica em `js/core/coach.js` (CSCoach) e as telas em `js/ui/screens/tecnicos.js`.

## Entrega em três fases

1. Fase 1 (feita): os técnicos existem, são contratados, saem quando a equipe fecha e aparecem nas telas e nas notícias. Ainda não mudam nenhuma partida. A referência do golden mudou só no estado salvo; os resultados das séries ficaram iguais.
2. Fase 2: as notas entram no motor (veto, timeouts, entrosamento, evolução dos jovens), com efeito máximo de uns 4 a 5 pontos percentuais por mapa, e calibragem.
3. Fase 3: mercado de técnicos (demissão sob pressão antes de mexer no elenco, técnico que acompanha o core na compra) e a seção na Gestão.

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

Na pré-temporada de cada semestre, a equipe sem técnico procura um. Fica com o melhor livre que sirva, se a nota dele estiver até 8 pontos abaixo do que a equipe procura. Sem isso, surge um técnico novo.

Quem serve:

- Cenário do zero: o mesmo escopo de contratação dos jogadores. Com o mercado fechado, só técnico do país da equipe; depois da mesma língua, da região e, por fim, do mundo. A nacionalidade começa travada e abre junto com o mercado.
- Cenário atual: técnico da língua da maioria do elenco (elenco que fala inglês aceita qualquer um da região). Elenco sem maioria aceita qualquer um.

Quando contratam:

- Cenário atual: todas as equipes começam com técnico.
- Cenário do zero: ninguém começa com técnico. A chance de contratar por semestre é (profissionalização da região - 1,5) / 3: zero com profissionalização até 1,5 e certa a partir de 4,5. Numa medição (semente 7), o primeiro técnico chegou em 2006, metade das equipes tinha um em 2009 e quase todas em 2012.

Equipe que fecha libera o técnico. Técnico livre para de trabalhar aos 60 anos ou depois de quatro anos sem equipe.

## Telas

- Página da equipe: o técnico na linha do cabeçalho.
- Mundo, Técnicos (`/tecnicos`): os contratados e os livres, com as quatro notas.
- Página do técnico (`/tecnico/:id`): notas, títulos de tier 1 e Major no tempo dele, carreira.
- Notícias do mercado: tipo "Técnico", no filtro de equipes.

## Testes

`tools/coach.test.js` e o trecho de técnicos em `tools/e2e/mundo.py`.
