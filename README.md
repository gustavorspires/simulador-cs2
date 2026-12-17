# Simulador CS2

Um simulador de temporadas do cenário competitivo de Counter-Strike 2, que roda inteiro no navegador. Ele acompanha 88 equipes por semestres de 26 semanas, com torneios de quatro tiers, RMRs, um Major no fim de cada semestre, mercado de transferências, finanças das organizações, evolução dos jogadores, prêmios e uma imprensa que escreve sobre o que aconteceu.

Site: https://gustavorspires.github.io/simulador-cs2/

> **Aviso: este projeto foi feito com inteligência artificial.**
> A maior parte do código, dos testes e da documentação foi escrita pelo Claude, um assistente de IA da Anthropic, a partir dos pedidos do autor. O autor definiu o que o simulador deveria fazer, tomou as decisões de regra e de design, testou e revisou o resultado. Leve isso em conta ao usar, estudar ou reaproveitar o projeto.

## O que dá para fazer

- Começar uma temporada (com ano e semente opcionais) e simular jogo a jogo, um torneio por vez, semana a semana ou o semestre inteiro.
- Ver cada torneio no formato real: suíço, grupos em eliminação dupla, GSL, playoffs e as três fases do Major, com sede, chaves e estatísticas.
- Abrir qualquer série e ver o detalhe rodada a rodada, com economia, compras e box score.
- Acompanhar o VRS, uma reprodução do ranking da Valve que decide convites, e o ranking CSTV, inspirado no da HLTV.
- Seguir o mercado: contratações, renovações, empréstimos, rumores, disbands, organizações novas, aposentadorias e as novas gerações de jovens.
- Gerenciar equipes no modo gestor, pensado para RPs no Discord: contratar, negociar com clubes e jogadores, renovar, emprestar, responder propostas.
- Ver o Top 20 do ano, a revelação, o time do ano, a Copa das Nações, recordes e o hall da fama.
- Jogar partidas avulsas, prever o resultado de uma série com centenas de simulações e editar equipes e jogadores.

## Como funciona

O documento [docs/COMO-FUNCIONA.md](docs/COMO-FUNCIONA.md) descreve o simulador inteiro: o motor de partida, o calendário, os formatos, o VRS, o ELO interno, o mercado, as finanças, a evolução dos jogadores, os prêmios, a imprensa, o save e os testes.

Em resumo, o motor simula cada rodada com dinheiro, compras e duelos entre jogadores. A força de cada jogador num duelo vem dos atributos dele, da arma, da situação da rodada e de fatores da equipe (entrosamento, desgaste, moral e o domínio do mapa). Tudo é determinístico: a mesma temporada com a mesma semente dá sempre os mesmos resultados, o que permite retomar uma semana no meio e refazer qualquer série antiga.

## Rodar no computador

O site é estático: HTML, CSS, JavaScript puro e o banco em JSON, sem build e sem dependências. O navegador bloqueia a leitura dos JSON quando o `index.html` é aberto direto do disco, então rode um servidor na pasta:

```
npx serve .
# ou
python3 -m http.server 5173
```

e abra `http://localhost:5173`.

Para jogar sem servidor, gere o arquivo único com `node tools/build-single.js`. Ele cria `dist/simulador.html`, que abre direto do disco.

## Estrutura

```
index.html        página única
css/              temas, componentes e telas
data/             banco padrão em JSON (equipes, jogadores, países, mapas, correções)
assets/logos/     escudos das equipes
js/boot.js        lê o banco e carrega os scripts na ordem
js/core/          regras do simulador (rodam no navegador, no worker e no Node)
js/app/           rotas, save e simulação em segundo plano
js/worker/        workers da simulação e da compressão do save
js/ui/            telas e componentes
tools/            testes e scripts
docs/             documentação, pendências, capturas de tela e planos de design
```

## Testes

```
npm test                       # Node: semestre completo, determinismo, referências, worker, formatos e regras
node tools/golden.js --record  # regrava as referências (só quando uma mudança de regra for intencional)
node tools/bench.js            # tempo de um semestre
python3 tools/e2e/all.py       # navegador (Playwright + Chrome): telas, save, worker, chaves, escudos
python3 tools/e2e/shots.py     # capturas em docs/shots/
```

Os testes de navegador usam Python com `playwright` e o Chrome em `/usr/bin/google-chrome` (ou na variável `CHROME`).

## Publicar

O site é publicado pelo GitHub Pages a partir do branch `master`: cada push atualiza o endereço acima. O arquivo `netlify.toml` permite publicar no Netlify também, com o build command vazio e a raiz como pasta publicada.

A constante `VERSION` em `js/boot.js` precisa mudar a cada publicação, para o navegador não misturar arquivos novos com os do cache.

## Editar o banco

O banco padrão é o que o jogo usa numa temporada nova. Edite os JSON em `data/` e publique.

- Equipe em `teams.json`: `name`, `tag`, `region` (`Europa`, `Américas`, `Ásia`), `color`, `vrsPts`, `maps` e `players`.
- Jogador: `[nick, função, IGL?, nível, {atributos que sobrescrevem}, fonte da função]`. Funções: `AWPer`, `Entry`, `Rifler`, `Lurker`, `Suporte`.
- País e ano de nascimento ficam em `bio.json`, pela chave do nick: `"nick": ["BR", 2001, "k"]`.

Também dá para editar pela tela "Criar e editar". Uma temporada em andamento tem a própria cópia do mundo e não recebe mudanças do banco; elas valem para a partida avulsa, a previsão e as temporadas novas.

## Saves

Tudo fica no navegador: a temporada no `localStorage`, comprimida, e três backups automáticos no IndexedDB, feitos antes de cada virada de semestre. Para levar o progresso a outro aparelho, use "Baixar save" e depois "Carregar save" no outro lugar. O arquivo `.cssim` é JSON comprimido com gzip; arquivos `.json` também são aceitos.

## Dados, nomes e marcas

- Os elencos partem do Valve Regional Standings de novembro de 2026, corrigidos por trocas confirmadas até o fim daquele mês. Funções, níveis, atributos e potenciais são estimativas do simulador.
- As organizadoras de torneios do simulador (Nexus, Vertex, CSL, MLG, ESA, CORTEX, CTC, Pulse e Ascend) e o ranking CSTV são fictícios neste universo, mesmo quando o nome lembra uma marca real.
- Nomes e escudos das equipes são marcas das respectivas organizações. Este é um projeto de fã, sem fins comerciais e sem ligação com a Valve, a HLTV, os organizadores reais ou as equipes.
