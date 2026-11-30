# Simulador CS2

Simulador de partidas e temporadas de CS2, com mercado, entrosamento, prêmios, modo gestor e imprensa. Site estático: HTML, CSS, JavaScript e o banco em JSON, sem build e sem dependências.

## Estrutura

```
index.html              página única; carrega js/app/theme.js (tema antes da pintura) e js/boot.js
css/
  tokens.css            cores dos temas escuro e claro, letra
  base.css              reset, tipografia, utilitários
  components.css        botões, abas, tabelas, equipe, painel lateral, paginação
  shell.css             barra superior e menu do celular
  bracket.css           chaves, suíço e classificados
  screens.css           telas novas (Início, Torneios, Calendário, Gestão, Mercado, Mundo)
  legacy.css            telas que mantêm o conteúdo antigo (partida ao vivo, editor, páginas de equipe e jogador)
data/                   o banco padrão, em JSON (veja "Editar o banco")
js/boot.js              lê data/*.json e carrega os scripts na ordem
js/app/                 infraestrutura da interface
  theme.js              tema escuro/claro
  router.js             rotas por hash (#/torneios/<id>?aba=...)
  persist.js            save agrupado e compactado fora do clique
  sim.js                simulação no worker, com reserva na thread da tela
js/worker/              sim-worker.js (semanas) e lz-worker.js (compressão do save)
js/core/                motor (navegador e Node): partida, temporada, mercado, entrosamento, base, prêmios, imprensa, simrun, lz
js/ui/
  kit.js                helpers de HTML (K.team, K.tabs, K.drawer...)
  formats.js            modelo dos formatos de torneio (chave, suíço, tabela), puro e testado no Node
  bracket.js            desenho das chaves com conectores
  shell.js              barra superior e rotas das telas antigas
  screens/              Início, Torneios, Calendário, Gestão, Mercado, Mundo
  base.js, temporada.js telas antigas ainda usadas (partida, editor, dados, páginas de equipe e jogador)
tools/                  testes e scripts (veja "Testes")
docs/                   design, plano e capturas de tela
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
npm test                       # Node: smoke, replay, golden (resultados idênticos), simrun, formatos
node tools/bench.js            # tempo de um semestre
node tools/golden.js --record  # regrava as referências (só quando uma mudança de regra for intencional)
python3 tools/e2e/all.py       # navegador (Playwright + Chrome): todas as telas, save, worker, ferramentas
python3 tools/e2e/shots.py     # capturas em docs/shots/
node tools/build-single.js     # gera dist/simulador.html, que abre sem servidor
```

Os testes de navegador usam Python com `playwright` e o Chrome em `/usr/bin/google-chrome` (ou na variável `CHROME`).
