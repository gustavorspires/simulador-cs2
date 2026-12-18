// Organizações reais do cenário do zero e a faixa de anos em que cada uma surge no CS. Ver docs/CENARIO.md ("Organizações").
// Só dados e leitura: quem decide a entrada é CSScene.buildZero (a data de cada uma) e CSMarket.nextInactive (a vaga).
const CSOrgs = (() => {
  // Uma por linha: nome|sigla|país|de|até. Um "!" no fim marca fundação confirmada: só é adiantada se não houver outra.
  // Um "*" marca as marcas mais conhecidas: depois que surgem, passam à frente na fila da região.
  // Um "~" marca quem não tinha organização: clã com marca própria, mix de jogadores ou time sem confirmação de que
  // tivesse organização. Entra no circuito sem organização (CSMarket: t.orgless). Ver docs/CENARIO.md.
  // A faixa é aproximada. A maior parte vem de torneios da época (o ano em que a equipe aparece, com folga para trás);
  // a planilha com as fontes está citada em docs/CENARIO.md.
  const OLD = {
    "Europa": `against All authority|aAa|FR|2001|2001
Allstars|AS|FI|2001|2001~
armaTeam|aT|FR|2001|2001~
Clan Z|cZ|FI|2001|2001~
GameOnline|GoL|SE|2001|2001
M19|M19|RU|2001|2001~
mortal Teamwork|mTw|DE|2001|2001*
Spirit of Amiga|SoA|DK|2001|2001~
Infinity-eSports|I-eS|GB|2001|2002
Ocrana|OCR|DE|2001|2002~
4Kings|4K|GB|2001|2003
Dynamic Crew|DC|DE|2002|2002~
eoLithic|eoL|NO|2002|2002~
eSports United|eSu|SE|2002|2002
Nordic Division|ND|NO|2002|2002~
GoodGame|GG|FR|2002|2003~
The Titans|TTN|DK|2002|2003~
a-Losers|aL|DE|2002|2004~
Gamepoint|GP|SE|2003|2003
Team 9|T9|SE|2003|2003
Team NoA|NoA|NO|2003|2003!
Clan-IT|cIT|NO|2003|2004~
ALTERNATE aTTaX|ATX|DE|2003|2005
Begrip Gaming|BEG|SE|2004|2004~
spiXel|SPX|SE|2004|2004~
k23|k23|KZ|2004|2005~
Team Catch-Gamer|CG|NO|2004|2005
x6tence|X6|ES|2004|2005
MeetYourMakers|MYM|DK|2004|2006*
Pentagram|PGS|PL|2004|2006*
Team Dignitas|DIG|GB|2004|2006
Serious Gaming|SG|NL|2005|2005
hoorai|HOO|FI|2005|2006~
A-Gaming|AG|RU|2005|2007
inFerno eSports|iNF|IT|2006|2007
emuLate|emu|FR|2006|2008~
LowLandLions|LLL|NL|2006|2008
Millenium|MIL|FR|2006|2008
n!faculty|n!|DE|2006|2008
VeryGames|VeG|FR|2006|2008*
Team ROCCAT|ROC|FI|2007|2008
KerchNET|KN|UA|2007|2009
DELTA|DLT|PL|2008|2008!~
Frag eXecutors|FX|PL|2008|2009~
Epsilon eSports|EPS|BE|2008|2010
H2k Gaming|H2k|SE|2009|2010
Lions eSportsKlubb|LIO|NO|2009|2010
DTS|DTS|UA|2009|2011~
Moscow Five|M5|RU|2010|2011
Anexis eSports|ANX|DE|2010|2012
LDLC|LDLC|FR|2010|2012
Western Wolves|WW|FR|2010|2012
ESC Gaming|ESC|DE|2011|2012
Titan|TTAN|FR|2013|2013*
HellRaisers|HR|UA|2013|2014*
Space Soldiers|SSO|TR|2015|2016
AVANGAR|AVG|KZ|2016|2017`,
    "Américas": `Domain of Pain|DoP|US|2001|2001~
g3nerationX|g3x|BR|2001|2001
CNB e-Sports|CNB|BR|2005|2007
Infernum|IFN|US|2001|2001~
X3|X3|US|2001|2001~
xeno|XEN|CA|2001|2001~
d6|d6|US|2001|2002~
darkside|DRK|US|2001|2002~
eminence|EMN|US|2001|2002~
eXs|eXs|US|2001|2002~
Gamers-X|GmX|US|2001|2002~
nerve|NRV|CA|2001|2002~
pinnacle|PIN|US|2001|2002~
simply wicked|SW|US|2001|2002~
TSO|TSO|US|2001|2002~
zEx|zEx|US|2001|2002~
Team 3D|3D|US|2002|2002!*
Punto cL|pcL|CL|2003|2004~
FA|FA|AR|2003|2004~
rival|RVL|US|2003|2004~
The Stomping Grounds|TSG|US|2003|2004~
United 5|U5|US|2003|2005~
GamerCompany|GC|US|2004|2004!
CheckSix Gaming|C6|US|2004|2005
GameCrashers|GCR|BR|2004|2005
Revoltz|RVZ|BR|2004|2005~
South Alliance|SA|BR|2004|2005~
JaX Money Crew|JMC|US|2005|2005
Turmoil|TRM|US|2005|2005!~
Team Pandemic|PDC|US|2005|2006
EFGaming|EFG|US|2006|2008
Mug N Mouse|MnM|US|2007|2007
PhrenetiK|PHK|US|2007|2007~
X3O|X3O|US|2007|2007~
Gravitas Gaming|GRV|US|2007|2008
FireGamers|FG|BR|2007|2009
Carolina Core|CORE|US|2007|2008
Chicago Chimera|CHI|US|2007|2008
Dallas Venom|DAL|US|2007|2008
San Francisco Optx|OPTX|US|2007|2008
Mexico City Furia|MCF|MX|2007|2008
Rio Sinistro|RIO|BR|2007|2008
Blight Gaming|BLT|US|2008|2010~
Kaos Latin Gamers|KLG|CL|2009|2012
semXorah|sX|BR|2010|2012~
Curse Gaming|CRS|US|2011|2012
Furious Gaming|FG.A|AR|2011|2013
iBUYPOWER|iBP|US|2011|2013*
ProGaming.TD|PTD|BR|2012|2013
Dexterity Team|DEX|BR|2012|2013
Denial eSports|DNL|US|2013|2014
KaBuM! e-Sports|KBM|BR|2013|2014
Nihilum|NHL|US|2013|2014
INTZ|INTZ|BR|2014|2016
Tempo Storm|TS|US|2014|2016
Counter Logic Gaming|CLG|US|2015|2015
OpTic Gaming|OpTic|US|2015|2016
Immortals|IMT|US|2015|2016
Ghost Gaming|GHO|US|2016|2017
Area 51 Gaming|A51|US|2010|2012
Quantic Gaming|QTC|US|2010|2012`,
    "Ásia": `Pantheon|PAN|AU|2001|2002~
function zer0|fzer0|AU|2002|2002~
iCHOR|iCH|AU|2002|2002~
OLO|OLO|ID|2002|2002~
RageFaction|RF|MY|2002|2003~
XCN|XCN|ID|2002|2003~
MaveN Crew|MVN|KR|2003|2004~
23|23|AU|2004|2004~
EXECUTIONERS|EXE|ID|2004|2005~
Lunatic-hai|LH|KR|2004|2005*
TitaNs eSports|TTS|SG|2004|2005
WhiteBox|WB|SG|2004|2005~
wNv Teamwork|wNv|CN|2004|2005*
Abit Strike|ABS|CN|2005|2005
dk|dk|CN|2005|2005~
NXL|NXL|ID|2005|2005!~
Passionate Future|PF|CN|2005|2005~
project_kr|PKR|KR|2005|2005~
FvW|FvW|KR|2005|2006~
Hacker Gaming|HKR|CN|2005|2006
Team Immunity|iM|AU|2005|2006
e-STRO|eST|KR|2006|2007*
Sequential Gaming|SQL|AU|2006|2007~
Kuala Lumpur Taufan|KLT|MY|2007|2008
Seoul Jinhwa|SJ|KR|2007|2008
Singapore Sword|SGS|SG|2007|2008
Sydney Underground|SYD|AU|2007|2008
Wuhan Dragon|WD|CN|2007|2008
WeMade FOX|WMF|KR|2009|2009!*
CyberZen|CZN|CN|2010|2012~
Vox Eminor|VOX|AU|2010|2012`
  };
  // Organizações da base atual, pela sigla: país (ou "-" para as internacionais), de e até.
  const BASE = `NIP SE 2001 2001*;SK SE 2001 2002*;MOUZ DE 2002 2002*;VP RU 2003 2004*;EYE SE 2003 2004;FNC SE 2004 2006*;NAVI UA 2009 2010*;forZe RU 2009 2010;CPHW DK 2011 2013;
VIT FR 2018 2018*;AUR RU 2022 2024;SPR RU 2015 2016*;GMB RU 2013 2016*;FLC SA 2021 2023*;FUT TR 2022 2024;NMG BY 2016 2018;G2 FR 2014 2016*;WIN RU 2017 2018;AST DK 2015 2016*;F3 UA 2013 2014;HER DK 2016 2016*;FaZe DE 2016 2016*;EF TR 2021 2021*;100T AU 2019 2019;HOTU RU 2022 2024;B8 UA 2021 2023;IC PL 2022 2024;BIG DE 2017 2017*;SIN CZ 2018 2020;K27 KZ 2021 2022;JJH ES 2021 2023;GL DE 2018 2019;NMS RU 2021 2023;LG PL 2015 2016;MGC RU 2023 2024;NORTH DK 2017 2017*;NV FR 2014 2015*;SGL TR 2018 2020;ILL PL 2015 2018;FKS SE 2019 2021;ALL SE 2013 2017;TH ES 2017 2018;MTZ SE 2021 2022;NT RU 2020 2022;PHN PL 2023 2024;SAW PT 2020 2020;UNT CZ 2018 2020;ENCE FI 2013 2016*;PUA UA 2022 2024;OG DK 2019 2019*;HAVU FI 2017 2018;APEKS NO 2018 2020;MONTE UA 2022 2022;SPRT DE 2016 2017;END GB 2016 2018;ECS DK 2021 2022;RBLS PL 2022 2023;JS SE 2022 2023;FF TR 2020 2021;PRTZ RS 2019 2021;BNE XK 2021 2022;ITB GB 2021 2022;PERM PL 2022 2023;ATK ZA 2017 2018;KOI ES 2022 2024;ECLOT CZ 2016 2018;
MIBR BR 2003 2003!*;EG CA 2001 2002*;COL US 2003 2004!*;paiN BR 2010 2012*;ISU AR 2011 2011!;FUR BR 2017 2017*;LGC BR 2022 2024;TL US 2014 2015*;9Z AR 2018 2019;M80 US 2022 2023;DDL BR 2022 2024;IMP BR 2017 2019*;WC US 2019 2022;NRG US 2015 2016*;BST AR 2022 2023;VKS BR 2013 2016;NOUNS US 2021 2022;LOUD BR 2021 2023*;TSM US 2014 2015*;SHD BR 2021 2023;GAL BR 2022 2024;BH BR 2021 2023;RED BR 2016 2018;KRU AR 2021 2023;LEV CL 2021 2023;FLX BR 2021 2023;ODDIK BR 2022 2024;SHK BR 2016 2018;CASE BR 2020 2021;DR US 2021 2023;2GAME BR 2020 2022;FLA BR 2017 2019;C9 US 2014 2014*;PA US 2020 2022;ELV US 2022 2024;PLRS BR 2021 2023;
MGLZ MN 2014 2016*;GODS - 2016 2017;FLY AU 2023 2024;CW MN 2020 2021;LVG CN 2016 2019*;TYL CN 2007 2010*;PRX SG 2019 2020;Secret PH 2017 2019;AE ID 2017 2019;HUNS MN 2019 2021;SASHI AU 2022 2024;DEPO UZ 2018 2021;RA CN 2020 2021;CHF AU 2014 2016;RNG AU 2013 2015*;T1 KR 2017 2019*;GR IN 2022 2023;GRAY AU 2015 2017*;ATOX MN 2021 2022;MF AU 2011 2014;BLEED SG 2021 2023;ROOST AU 2020 2022;TLN TH 2017 2019;VG CN 2012 2015;WU CN 2019 2021;ERU MN 2022 2024;IHC MN 2020 2022;SH CN 2022 2024;TF CN 2022 2024;BTRG MY 2018 2020`;
  const yr = s => ({ to: +s.slice(0, 4), fixed: s.includes("!"), big: s.includes("*"), ...(s.includes("~") ? { orgless: true } : {}) });
  const old = Object.entries(OLD).flatMap(([region, txt]) => txt.split("\n").map(l => { const [name, tag, country, a, b] = l.split("|"); return { name, tag, region, country, from: +a, ...yr(b) }; }));
  const base = Object.fromEntries(BASE.replace(/\n/g, "").split(";").map(x => { const [tag, cc, a, b] = x.trim().split(" "); return [tag, { country: cc === "-" ? null : cc, from: +a, ...yr(b) }]; }));
  // Faixa de uma organização da base que não está na lista (criada no editor).
  const OTHER = { country: null, from: 2016, to: 2022, fixed: false, big: false };
  // Filiais e academies ficam fora: duas equipes do mesmo dono não podem jogar o mesmo circuito.
  const isAcademy = name => /\b(academy|academia|junior|youth|next gen)\b/i.test(name);
  return { old, base, OTHER, isAcademy };
})();
if (typeof module !== "undefined") module.exports = CSOrgs;
