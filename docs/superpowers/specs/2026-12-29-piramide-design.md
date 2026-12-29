# Pirâmide de 20 times por liga (desenho)

Data: 29/12/2026. Lista de orgs: `2026-12-29-piramide-lista.json` (corte final do usuário na planilha "Pirâmide: organizações por liga", revisão 178). Estudo de origem: `2026-12-29-piramide-orgs.md`.

## Intenção

Hoje o VPC (Valve Professional Circuit) mistura ligas (CIS alimenta VLCS e SPL, LatAm alimenta CBCS e LLCS), cresce sem limite com orgs que o mercado cria e a LLCS tem só 6 times. O usuário quer que cada liga seja uma pirâmide fechada: no máximo 12 na franquia e 8 no VPC dela, com uma fila de orgs reais em espera. O VPC vira uma "mini franquia": "saiu uma org, entra uma org". A CBCS e a LLCS viram uma liga só, e o México e a América Central passam para a CSPL.

## Objetivos

- Temporada nova no cenário franquia usa o layout "piramide": 7 ligas, cada uma com franquia, VPC próprio e fila.
- Fundação pela lista do usuário: quem está em franquia, VPC e fila de cada liga.
- O VPC nunca passa de 8. Quando uma org sai do VPC (subiu, comprou vaga, faliu, fechou), entra uma da fila, por sorteio. Com a fila vazia, o jogo cria uma org fictícia da região.
- A fila não joga nada. As orgs dela ficam sem elenco até serem sorteadas.
- Major e Valve Premier Cup continuam com 24 e 16 times com 7 ligas.

## Fora do escopo

- Academias.
- Saves antigos: continuam no layout "classico" (8 ligas, VPCs compartilhados), sem migração. "Essa mudança só vale pra temporadas novas."

## Anti-objetivos

- O VPC passar de 8 ou a franquia passar de 12.
- Org do mercado (criada ou reativada no meio da corrida) entrar direto no VPC: ela vai para a fila.
- Save antigo mudar de comportamento.

## Decisões do usuário

- Fusão CBCS + LLCS com o nome CBCS. MX, GT e América Central na CSPL. VLCS e SPL continuam separadas.
- CBCS fundida com 10 franquias; KRÜ, Leviatán, LOUD e Galorys começam no VPC.
- Entrada no VPC por sorteio na fila ("não igual à entrada na franquia"). Preenche primeiro com orgs reais da fila, depois com org gerada.
- A lista da planilha é a fundação. O VPC da CSPL começa com 8 (Rainbow7, SportsBetExpert e LAG entraram depois): todo VPC com menos de 8 sorteia na fila até ter 8 (29/12/2026, substitui "só repõe quem sair").
- Equipe criada no editor entra direto no VPC da liga dela, com o elenco, se ele tiver menos de 8; cheio, vai para o fim da fila.
- NT e Nuclear TigeRES são a mesma org: NT sai da fila da VLCS.
- JiJieHao vai para a franquia da PPL e dispensa o elenco europeu. Luminosity na franquia da EPL. Team Secret no VPC da PPL.
- Teto 130/60 e bônus de casa (task 28) valem para as 7 ligas.

## Abordagens consideradas

1. **Chaves novas para as ligas que mudam (escolhida).** A CBCS fundida vira a liga `sa` e a CSPL nova vira `nam`, cada uma com a própria lista de residentes. `br`, `lat` e `na` ficam só para saves antigos. Os VPCs da pirâmide são um por liga (`eu`, `ru`, `cei`, `nor`, `sa`, `nam`, `apac`). As ligas ativas de um save são as chaves de `st.fr.lg`. Vantagem: `resident(p, lg)` continua sem precisar do estado, e save antigo não muda. Custo: tabelas por liga (copa, sedes, cidade, país padrão) ganham entradas para `sa` e `nam`.
2. **Mesmas chaves, residência pelo estado.** `br` e `na` mudariam de residentes conforme o layout. Exigiria passar o estado para `resident` e para seus 18 usos, e um erro deixaria um save antigo com residência trocada.
3. **Migrar saves antigos para a pirâmide.** Rejeitada pelo usuário.

## Como fica

### Ligas (layout "piramide")

| Chave | Sigla | Residentes | Franquia | VPC | Fila |
|---|---|---|---|---|---|
| eu | EPL | regra "eu" | 10 | 8 | 15 |
| ru | VLCS | RU | 8 | 8 | 6 |
| cei | SPL | lista atual | 6 | 8 | 4 |
| nor | NMCS | nórdicos | 8 | 8 | 9 |
| sa | CBCS | BR, AR, CL, UY, PY, BO, PE, CO, VE, EC | 10 | 8 | 14 |
| nam | CSPL | US, CA, MX, GT, BZ, HN, SV, NI, CR, PA, CU, DO, PR, JM | 8 | 8 | 7 |
| apac | PPL | regra "apac" | 8 | 8 | 11 |

- `st.fr.layout = "piramide"` em temporada nova; ausente quer dizer "classico". `opts.layout = "classico"` fica como opção interna para os testes das regras antigas.
- `sa` usa o nome completo "Campeonato Brasileiro de Counter-Strike", a copa "Copa CBCS" e as sedes da CBCS. `nam` usa as da CSPL.
- VPCs: "VPC Europe", "VPC Russia", "VPC CIS", "VPC Nordic", "VPC South America", "VPC North America", "VPC APAC". Cada um alimenta só a sua liga.

### Fundação

- Cada org da lista é casada com uma equipe da base pelo nome (e apelidos conhecidos, como WBT/WhiteBIT, Rebels Gaming/RBLS, forZe). A que não existe na base é criada sem elenco, com nome, tag, país e cor (como `NEW_ORGS` faz hoje).
- Franquia e VPC: equipes ativas, com `t.lg` e `t.slot`. A semana 0 completa os elencos como hoje.
- Fila: `st.fr.wait[lg]`, lista de ids na ordem da planilha. As equipes ficam na base, inativas e sem jogadores. Quem tinha elenco na base solta os jogadores como agentes livres.
- Equipe da base fora da lista: inativa, elenco solto como agente livre.
- JiJieHao: o elenco europeu é dispensado na fundação; a semana 0 monta o elenco pela regra de imports da PPL.

### Saiu uma, entra uma

- Na virada, o VPC de cada liga perde quem sobe (playoff, compra de vaga, expansão), fecha ou fica sem organização, ganha quem cai da franquia e sorteia na fila daquela liga, com o RNG da temporada, até ter 8. A sorteada vira ativa, entra no VPC e monta elenco no próximo mercado.
- Fila vazia: cria uma org fictícia com nome da região (lista curta de nomes por liga, sem repetir org existente) e tag.
- Quem cai da franquia (playoff de acesso, venda) vai para o VPC. Se o VPC passar de 8, o último da tabela final do VPC no semestre volta para a fila.
- Org que o mercado cria ou reativa no meio da corrida vai para o fim da fila, sem elenco no VPC. Equipe do editor entra no VPC com o elenco se houver vaga (menos de 8); senão, fim da fila. Na virada, ela entra antes do sorteio da fila. As duas saídas viram notícia.
- A CSPL também começa com 8 no VPC: Rainbow7, SportsBetExpert e LAG se juntam às 5 da planilha.

### Expansão

- A liga expande pelo próprio nível, não pelo coeficiente: 3 viradas seguidas com as 2 melhores do VPC (VRS) em 60% da mediana das franquias ou acima anunciam +2 vagas, até 12. Quem entra, na ordem da fila, paga o preço de uma vaga, dividido entre os donos; o VPC repõe por sorteio na fila.

### Classificação para o Major e para a Premier Cup

- Vagas do Major com 7 ligas, pela posição no coeficiente: 6, 4, 4, 3, 3, 2, 2 (soma 24). Com 8 ligas (saves antigos), as de hoje: 6, 4, 3, 3, 2, 2, 2, 2.
- Last Chance: a regra de hoje vale para todas (Q = 2 com N >= 4, senão 1; D = N - Q diretos).
- Potes do Major: campeões na ordem do coeficiente, depois vices. Com 7 ligas, os 8 que vão direto à fase 2 são os 7 campeões e o vice da 1ª liga do coeficiente.
- Valve Premier Cup (16): os 2 finalistas da copa do turno de cada liga (14) e o 3º da copa das 2 primeiras ligas do coeficiente. Sem copa jogada, a tabela do turno, como hoje.
- Time do VPC não vai ao Major nem à Premier Cup (como hoje).

### Telas

- A tela de ligas mostra cada liga com o seu VPC e a fila ("Em espera: " e os nomes). A fila não tem tabela.
- Nada novo nas outras telas; as que listam ligas já filtram por `st.fr.lg`.

## O que fica para o construtor

- Onde o código percorre `Object.keys(LEAGUES)` e `POOLS` sem olhar o save, passar a usar as ligas e pools ativos (`st.fr.lg`, `st.fr.pools`). `poolOf` precisa do save.
- `leagueOfCountry` e `homeLeague` só escolhem ligas ativas do layout.
- A lista de nomes fictícios por liga.
- Testes: os cenários atuais rodam com `layout: "classico"` quando dependem das 8 ligas; testes novos cobrem a pirâmide (fundação pela lista, VPC <= 8 e franquia <= 12 em 10 anos, saiu uma entra uma, fila vazia gera org, residência de MX na CSPL e de AR na CBCS, vagas do Major 24 e Premier Cup 16 com 7 ligas). `golden.js` não muda (modo clássico).
