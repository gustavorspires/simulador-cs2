# Regras da temporada (design)

As regras ficam escolhidas ao começar a temporada e são guardadas em `st.rules`. Sem `st.rules` (save antigo), valem
as regras padrão, que reproduzem o simulador de antes, série por série (os testes de golden continuam iguais).

## Onde mora cada coisa

- `js/core/rules.js` (`CSRules`): regras padrão, modelos prontos, `normalize` (completa e corrige), `validate`
  (diz o que não fecha numa receita), `describe` (texto do formato para a página do torneio), a tabela de
  propriedades dos tiers (`TIERS`, `T`) e o calendário do semestre calculado dos eventos (`calendar`).
- `js/core/engine.js`: lê o tamanho da metade, a prorrogação, o dinheiro e os timeouts (`opts.rules`), o peso do nível
  (`opts.skill`) e o veto (`autoVeto(..., { decider })`), que se adapta ao tamanho do pool.
- `js/core/season.js`: monta o calendário com as receitas, roda as fases com um executor genérico e aplica as regras
  do mundo.
- `js/ui/screens/regras.js`: tela `#/regras`. Antes da temporada edita o rascunho; durante, mostra as regras e deixa
  mudar formatos, mapas e mundo para o próximo semestre (`st.rulesNext`, aplicado na virada).

## Modelo

```js
st.rules = {
  v: 1,
  match: { half: 12, otHalf: 3, startMoney: 800, otMoney: 0, maxMoney: 16000, timeouts: 4, decider: "veto" },
  formats: { t1: null, t2: null, t3: null, major: RECEITA, t4: { bo: 1, po: 8, poBo: 3, final: 3 }, qual: { bo: 1, last: 3 } },
  calendar: { t1: 7, t2: 7, t3: 7, t4: 7, majors: 2 },
  major: { rmr: true, legends: false, slots: { Europa: 6, "Américas": 6, "Ásia": 4 } },
  maps: { pool: ["mirage", ...], rotate: true },
  world: { incidents: 1, fatigue: true, growth: 1, balance: "realista", prize: 1, share: "padrao", draw: "potes", rankWindow: 26, bench: 3, burnout: false, scrims: false, booms: false, churn: 1 }
}
```

- `otMoney: 0` quer dizer automático: 12.500 até MR12 e 10.000 acima, como o motor já fazia para MR15.
- `formats.t1 = null` é a grade de sempre: cada organizadora com o seu formato (grupos de dupla eliminação ou suíço).
  Uma receita no lugar vale para todos os eventos daquele tier.
- Não existe "sem prorrogação": toda série precisa de vencedor em todo mapa.

### Receita de evento

```js
{ stages: [{ type: "suico", n: 16, bo: "misto", inv: 0 }, ...], po: { n: 8, bo: 3, final: 5 } }
```

| Tipo | Equipes (`n`) | Avançam | Melhor de |
|---|---|---|---|
| `suico` | 8, 16 ou 32 | metade (com log2(n) − 1 vitórias) | `misto` (MD1, decisivas em MD3), 1 ou 3 |
| `gsl` | múltiplo de 4, até 32 | 2 por grupo | 1 ou 3 |
| `dupla` | 16 (dois grupos de 8) | 3, 4 ou 2 por grupo (`adv`) | 1 ou 3 |
| `pontos` | 4 a 32, grupos de `g` | `adv` por grupo | 1 ou 3 |

- `inv`: equipes que entram direto naquela fase (as mais bem colocadas do ranking vão para a fase mais adiantada,
  como no Major). Na primeira fase, `n` inteiro vem dos convites e classificatórios (ou dos RMRs, no Major).
- Fase seguinte: `n` = quem avançou da anterior + `inv` dela.
- Playoffs (`po.n`): 2, 4 ou 8, igual ao número de quem avança da última fase. 6 só depois de `dupla` com 3 por grupo
  (os primeiros esperam na semifinal). 0 só depois de `pontos` com um grupo: a tabela decide.
- Grupos de 8 e de 16 no Major viram, na tela, o mesmo desenho de antes (suíço por campanha, GSL e dupla em chave,
  pontos em tabela).

### Calendário

- Eventos por semestre de cada tier, de 0 a 7: ocupam blocos espalhados ao longo das 21 semanas.
- Fases de grupo de um evento de bloco jogam na semana do meio do bloco, uma depois da outra; os playoffs, na última.
- Major: uma semana por fase, terminando com os playoffs na semana 26. RMRs na semana 22, convites na 21.
- Majors por ano: 2, 1 (só no 2º semestre) ou 0.

### Vagas do Major

- Com a receita padrão (três suíços de 16, com 8 convidados nas fases 2 e 3), valem as regras da Valve de antes.
- Com outra receita: convidados diretos pelo ranking, em ordem; o resto da primeira fase sai dos RMRs, divididos por
  região na proporção de `major.slots` (até metade da chave de cada RMR; o que sobrar vem do ranking).
- `major.rmr = false`: sem RMRs, as vagas da primeira fase também saem do ranking.
- `major.legends = true`: as 8 equipes dos playoffs do Major anterior entram direto (Lendas), fora do formato de 32 da
  Valve. Num Major de fase única, a fase 1 pode ter convidadas diretas (`inv`); o resto vem dos classificatórios.

### Mundo

| Regra | Valores | Efeito |
|---|---|---|
| `incidents` | 1, 0,4 ou 0 | multiplica visto negado, doença e voo atrasado |
| `fatigue` | sim ou não | desgaste por calendário pesado |
| `growth` | 1, 0,5 ou 0 | evolução por semana e no semestre; 0 também desliga aposentadorias e nova geração |
| `balance` | realista (0,2), zebras (0,13), previsivel (0,28) | peso do nível da equipe no duelo (`TUNE.skill`) |
| `prize` | 0,5, 1 ou 2 | multiplica a premiação de todos os eventos |
| `share` | padrao, topo, plana | divisão do prêmio entre as colocações |
| `draw` | potes ou aleatorio | sorteio de grupos e ordem inicial do suíço |
| `rankWindow` | 13, 26 ou 52 semanas | janela do VRS |
| `bench` | 0 a 3 | reservas por equipe |
| `burnout` | sim/não | burnout: calendário cheio e sequência de títulos desgastam os jogadores; desgastados rendem menos e podem se afastar um semestre (ver CENARIO.md) |
| `scrims` | sim/não | nível do treino: jogador evolui mais numa região com equipes fortes |
| `booms` | sim/não | cenas em alta: geração de ouro ou título histórico dá ao país mais jovens, e melhores, por 8 semestres |

## Séries antigas

Cada série guarda as regras de partida e o veto com que foi jogada (`c.rl`, só quando diferem do padrão) e o peso do
nível (`c.sk`). A reconstrução do box score usa esses valores, então mudar regras no meio do save não estraga
partidas antigas.

## Fora por enquanto

- Evitar confronto da mesma região no começo do suíço.
- Janelas de transferência configuráveis e proibição de stand-in.
- Subida e queda entre tiers (o cenário é de convite e ranking).
