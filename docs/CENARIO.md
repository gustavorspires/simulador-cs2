# Cenário do zero (design)

Modo de temporada que começa num cenário pequeno, com regiões equilibradas, e cresce sozinho ao longo de muitos anos.
Os jogadores são todos fictícios; as organizações são reais (as que existiam no começo, e outras surgindo com o tempo)
mais equipes fictícias. Nada segue datas reais: quem cresce, quando surge o Major e como as regras mudam sai dos
próprios resultados.

## Fases

1. **Mundo inicial** (esta entrega): catálogo de organizações por geração, geração do mundo fictício equilibrado,
   estado do cenário por região e escolha do modo ao começar.
2. **Economia**: público, dinheiro, base de jogadores e profissionalização por região, que se alimentam dos
   resultados; migração de jogadores para onde há dinheiro; organizações surgindo quando a região sustenta e fechando
   com prejuízo; o nível médio subindo com a profissionalização.
3. **Organizadoras e calendário**: organizadoras como agentes (surgem, crescem, fecham), com formatos e premiações
   próprios. O calendário deixa de ser uma grade fixa.
4. **A "Valve"**: o Major surge quando o cenário passa de um tamanho; o caminho até ele (convites, Minors, RMR,
   ranking aberto) muda por pressão das métricas de justiça; versões novas do jogo trocam MR, pool e economia.
5. **Estado do cenário**: tela com métricas ano a ano (por região e global), competitividade (campeões diferentes,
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

- `eco` escala a premiação dos eventos (0,1 no começo: um tier 1 de bloco paga perto de 100 mil). Na fase 2 vira
  resultado da economia e passa a valer também para salários e orçamentos.
- `pub`, `din`, `base` e `prof` começam iguais na Europa e nas Américas e um pouco menores na Ásia. Na fase 1 só são
  guardados; a fase 2 faz eles andarem.

### Regras do começo

Sem regras personalizadas, o modo usa as regras da época: MR15, dois eventos de tier 1 e dois de tier 2 por semestre
(GSL de 8 e mata-mata de 8), sem tier 3, tier 4 nem Major, a pool clássica (Dust2, Inferno, Nuke, Train, Mirage,
Cobblestone e Overpass) e imprevistos raros. Com regras personalizadas, valem as escolhidas.

Os imprevistos raros são para o equilíbrio do começo: as sedes da grade ainda ficam quase todas na Europa, e o risco
normal de visto negado para quem vem das Américas dava à Europa 34 títulos de tier 1 contra 14 em 6 sementes de 2
anos, com as duas regiões do mesmo nível. Com imprevistos raros ficou 26 a 22. Sedes nas próprias regiões vêm com as
organizadoras da fase 3.

### Tela

O início ganha a escolha "Cenário atual" ou "Do zero" (com o ano padrão 2012).
