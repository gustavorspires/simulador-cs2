// Monta o CS_DATA a partir de data/*.json quando o motor roda no Node (testes e scripts).
const d = f => require(`../data/${f}.json`);
module.exports = {
  rosterSource: d("meta").rosterSource,
  maps: d("maps"),
  teams: d("teams"),
  bio: d("bio"),
  prospects: d("prospects"),
  freeAgents: d("free-agents"),
  countries: d("countries"),
  ovrFix: d("ovr-fix"),
  potential: d("potential"),
};
