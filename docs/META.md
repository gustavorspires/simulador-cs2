# Meta do jogo

O meta é o que está forte no momento. Fica em `st.meta`, muda ao acaso ao longo da temporada e pesa nas partidas. Código em
`js/core/meta.js` (`CSMeta`), regra `world.meta`: ligada no cenário do zero, desligada no atual (dá para ligar na tela de
regras, em Mundo). A tela Estado do cenário mostra o meta de agora e as últimas mudanças.

## Eixos

Cada um vai de -1 (fraco) a 1 (forte), com 0 no equilíbrio.

| Eixo | O que muda na partida, com o eixo em 1 |
|---|---|
| Lado | CT com 1,2 a mais de força em cada duelo antes do plant (em -1, o TR ganha) |
| AWP, submetralhadoras, pistolas | 2, 2,6 e 2,6 a mais no poder da arma |
| Entry, Rifler, Lurker, Suporte | 0,7 a mais no duelo e 35% a mais de peso na diferença entre o jogador e a equipe |
| Agressivo, Tático, Duelista, Paciente, Defensivo | a equipe soma até 1 ponto, conforme a fatia do elenco com o estilo |

O efeito é leve de propósito: o lado em 1 leva o CT de uns 52% para uns 55% das rodadas.

Fora da partida, função forte vale até 12% a mais no mercado, e nas viradas mais jogadores mudam para o estilo em alta.

## O que faz mudar

Nada tem data marcada. Toda semana, depois dos jogos e fora do Major, há um sorteio com a semente da temporada. A chance
cresce com o tempo desde a última mudança e com o quanto algo está fora do normal nas partidas.

As partidas são contadas desde a última mudança (`M.cnt`): rodadas ganhas de CT, kills por tipo de arma, Round Swing por
função e quanto cada estilo rendeu acima do esperado pelo ELO. Com 300 mapas ou mais, `signals` compara com o normal
(`NORM`, medido por `tools/meta.js`).

- **Atualização menor**, quase uma por ano: mexe em um ou dois de lado, armas, granadas e entrada. Em geral puxa de volta
  o que está forte demais (às vezes passa do ponto); em 20% dos casos mexe em qualquer um.
- **Moda**: o estilo que mais rende acima do esperado é copiado, fica mais forte e leva junto a função que combina com ele.
- **Resposta**: quando a moda fica comum demais, as equipes aprendem a jogar contra. Ela cai e o estilo contrário sobe.
- **Atualização grande**: só CS:GO e CS2, com 5 anos ou mais no ar, e depois a cada 5 anos ou mais. Reembaralha quase tudo
  e traz de 3% a 8% de público.
- **Versão nova do jogo**: o meta recomeça do zero, ao acaso.

Depois de uma versão nova ou de uma atualização grande, cada jogador se adapta de um jeito (`applyShock`, na virada do
semestre): um sorteio em torno de zero mexe no OVR dele, com desvio de 1,7 ponto na versão nova e 0,9 na atualização
grande. Com 28 anos ou mais, o sorteio é um pouco pior.

## Reconstrução das séries

Cada série guarda o número do meta em que foi jogada (`c.mt`), e `st.meta.log` guarda os últimos 40. Por isso o box score
de uma partida antiga sai igual depois de o meta mudar.
