# Pendências

Mudanças combinadas e ainda não feitas.

## Meta que muda com o que acontece nas partidas

Hoje o simulador não tem meta: armas, funções, lados e jeitos de jogar valem o mesmo do começo ao fim da temporada.

- As mudanças de meta precisam acontecer ao acaso, sem data marcada (nada de uma por semestre).
- A chance e a direção saem do que acontece nas partidas. Uma arma, função, estilo, lado ou mapa que ganha demais fica
  mais perto de virar meta, de ser copiado pelas outras equipes ou de levar um ajuste da Valve.
- O sorteio usa a semente da temporada, para ela continuar reproduzível.

A decidir antes de começar:

- O que o meta altera no motor (economia e armas, peso das funções, vantagem de cada lado, estilos de equipe).
- Que números das partidas disparam a mudança, e em quantas semanas são medidos.
- Se os jogadores e as equipes se adaptam em ritmos diferentes.
- Se vale nos dois cenários ou só no do zero, junto com as versões do jogo (CS 1.6, CS: Source, CS:GO e CS2).

## Padrão de contratação que muda com o tempo

No começo do CS quase não havia times internacionais, e isso foi mudando ao longo dos anos. Hoje o simulador usa a mesma
regra em qualquer época: até 2 titulares de fora da região de casa, e cada organização com o seu perfil de contratação
(`recruitOf`). No cenário do zero, só muda quantas equipes ricas de cada região podem buscar estrelas de fora
(`st.scene.intl`).

- No começo, os elencos são quase todos de um país só. Com o tempo aparecem os mistos de países vizinhos, depois os da
  região inteira e, por fim, os internacionais.
- A abertura vem do estado do cenário (dinheiro, profissionalização e torneios internacionais), não de um ano marcado.
- Cada organização se abre no seu ritmo: umas cedo, outras nunca. Um elenco internacional que ganha incentiva os outros.

A decidir antes de começar:

- Se o limite de 2 estrangeiros também muda com o tempo.
- Quanto o idioma pesa em cada época (hoje ele já entra no entrosamento).
- Se vale no cenário atual ou só no do zero.
