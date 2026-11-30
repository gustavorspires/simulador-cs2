# Simulador CS2

Simulador de partidas e temporadas de CS2, com mercado, entrosamento, prêmios, modo gestor e imprensa. Site estático: HTML, CSS, JavaScript e o banco em JSON, sem build e sem dependências.

## Estrutura

```
index.html            página única; carrega js/boot.js
css/style.css         todo o visual
data/                 o banco padrão, em JSON
  meta.json           fonte dos elencos
  teams.json          equipes e elencos (um jogador por linha)
  bio.json            país e ano de nascimento por nick
  free-agents.json    agentes livres
  prospects.json      jovens promessas
  countries.json      países, região e idioma
  maps.json           mapa a mapa: vantagem CT e afins
  ovr-fix.json        correções pontuais de OVR
js/boot.js            lê data/*.json e carrega os scripts na ordem
js/core/              motor (roda no navegador e no Node)
  engine.js           partida, rodada a rodada
  season.js           calendário, torneios, ELO, Major
  market.js           transferências e modo gestor
  chem.js             entrosamento e idioma
  youth.js            novas gerações
  awards.js           MVP, EVP, Top 20, time do ano
  press.js            matérias da imprensa
  lz.js               compressão dos saves
js/ui/                interface
  base.js             partida, equipes, jogadores, editor, dados
  temporada.js        tela da temporada
  main.js             inicia o app
js/data-node.js       monta o banco a partir de data/ no Node
tools/smoke.js        teste: simula um semestre no Node
tools/build-single.js gera dist/simulador.html, tudo num arquivo só
```

## Rodar no computador

Os JSON são lidos com `fetch`, que o navegador bloqueia quando o `index.html` é aberto direto do disco. Rode um servidor na pasta:

```
npx serve .
# ou
python3 -m http.server 5173
```

e abra `http://localhost:5173`.

## Publicar no Netlify

1. Suba a pasta para um repositório no GitHub (pode ser privado, na sua conta pessoal).
2. No Netlify: Add new site, Import an existing project, GitHub, escolha o repositório.
3. Deixe o build command vazio e o publish directory como `.`. O `netlify.toml` já define isso.

Cada `git push` publica de novo.

## Editar o banco

O banco padrão é o que o jogo usa ao começar do zero. Edite os JSON em `data/` e faça push.

- Equipe em `teams.json`: `name`, `tag`, `region` (`Europa`, `Américas`, `Ásia`), `color`, `vrsPts`, `maps` e `players`.
- Jogador: `[nick, função, IGL?, nível, {atributos que sobrescrevem}, fonte da função]`. Funções: `AWPer`, `Entry`, `Rifler`, `Lurker`, `Suporte`.
- País e ano de nascimento ficam em `bio.json`, pela chave do nick: `"nick": ["BR", 2001, ...]`.

Quem já tem dados salvos no navegador continua com eles. O banco novo só entra numa temporada nova ou depois de "Restaurar elencos padrão" na aba Dados.

## Saves

Tudo fica no `localStorage` do navegador. Para levar a outro aparelho, use "Baixar save" na tela da temporada ou na aba Dados, e "Carregar save" no outro lugar. O arquivo `.cssim` é JSON compactado com gzip. O `.json` baixado pelo artifact do Claude também é aceito.

## Testes

```
node tools/smoke.js          # simula um semestre e confere o básico
node tools/build-single.js   # gera dist/simulador.html, que abre sem servidor
```
