// Katalog aller Sportarten und Wettbewerbe.
// source.type:
//   espn      -> öffentliche ESPN-Schnittstelle (site.api.espn.com), path = "<sport>/<liga>"
//   jolpica   -> Formel-1-Zeitplan mit allen Sessions (api.jolpi.ca, Nachfolger von Ergast)
//   openliga  -> OpenLigaDB (api.openligadb.de), key = Liga-Kürzel
//   ibu       -> Biathlon (öffentliche IBU-Schnittstelle von biathlonworld.com)
//   fis       -> Ski alpin/Skispringen/Langlauf/Kombination (öffentliche FIS-Kalenderseiten)
//   tsdb      -> TheSportsDB (Gratis-Schlüssel, max. 3 Termine pro Tag und Sportart!)
//   none      -> keine kostenlose Datenquelle gefunden, nur Link zum offiziellen Kalender

export const SPORTS = [
  { id: 'fussball', name: 'Fußball', icon: '⚽' },
  { id: 'football', name: 'American Football', icon: '🏈' },
  { id: 'basketball', name: 'Basketball', icon: '🏀' },
  { id: 'eishockey', name: 'Eishockey', icon: '🏒' },
  { id: 'motorsport', name: 'Motorsport', icon: '🏎️' },
  { id: 'tennis', name: 'Tennis', icon: '🎾' },
  { id: 'wintersport', name: 'Wintersport', icon: '⛷️' },
  { id: 'handball', name: 'Handball', icon: '🤾' },
  { id: 'darts', name: 'Darts', icon: '🎯' },
  { id: 'kampfsport', name: 'Kampfsport', icon: '🥊' },
  { id: 'golf', name: 'Golf', icon: '⛳' },
  { id: 'baseball', name: 'Baseball', icon: '⚾' },
  { id: 'rugby', name: 'Rugby', icon: '🏉' },
  { id: 'volleyball', name: 'Volleyball', icon: '🏐' },
  { id: 'radsport', name: 'Radsport', icon: '🚴' },
  { id: 'snooker', name: 'Snooker', icon: '🎱' },
];

const espn = (path) => ({ type: 'espn', path });
const tsdb = (sport, nameMatch) => ({ type: 'tsdb', sport, nameMatch });

export const LEAGUES = [
  // Fußball
  { id: 'ger1', sport: 'fussball', name: 'Bundesliga', country: 'DE', source: espn('soccer/ger.1') },
  { id: 'ger2', sport: 'fussball', name: '2. Bundesliga', country: 'DE', source: espn('soccer/ger.2') },
  { id: 'ger3', sport: 'fussball', name: '3. Liga', country: 'DE', source: { type: 'openliga', key: 'bl3' } },
  { id: 'dfbpokal', sport: 'fussball', name: 'DFB-Pokal', country: 'DE', source: espn('soccer/ger.dfb_pokal') },
  { id: 'gersupercup', sport: 'fussball', name: 'DFL-Supercup', country: 'DE', source: espn('soccer/ger.super_cup') },
  { id: 'ucl', sport: 'fussball', name: 'Champions League', country: 'EU', source: espn('soccer/uefa.champions') },
  { id: 'uel', sport: 'fussball', name: 'Europa League', country: 'EU', source: espn('soccer/uefa.europa') },
  { id: 'uecl', sport: 'fussball', name: 'Conference League', country: 'EU', source: espn('soccer/uefa.europa.conf') },
  { id: 'uwcl', sport: 'fussball', name: 'Champions League (Frauen)', country: 'EU', source: espn('soccer/uefa.wchampions') },
  { id: 'nations', sport: 'fussball', name: 'Nations League', country: 'EU', source: espn('soccer/uefa.nations') },
  { id: 'wmquali', sport: 'fussball', name: 'WM-Qualifikation Europa', country: 'EU', source: espn('soccer/fifa.worldq.uefa') },
  { id: 'friendly', sport: 'fussball', name: 'Länderspiele (Testspiele)', country: 'INT', source: espn('soccer/fifa.friendly') },
  { id: 'wm', sport: 'fussball', name: 'Weltmeisterschaft', country: 'INT', source: espn('soccer/fifa.world') },
  { id: 'em', sport: 'fussball', name: 'Europameisterschaft', country: 'EU', source: espn('soccer/uefa.euro') },
  { id: 'eng1', sport: 'fussball', name: 'Premier League', country: 'GB', source: espn('soccer/eng.1') },
  { id: 'eng2', sport: 'fussball', name: 'EFL Championship', country: 'GB', source: espn('soccer/eng.2') },
  { id: 'facup', sport: 'fussball', name: 'FA Cup', country: 'GB', source: espn('soccer/eng.fa') },
  { id: 'eflcup', sport: 'fussball', name: 'EFL Cup (Carabao Cup)', country: 'GB', source: espn('soccer/eng.league_cup') },
  { id: 'esp1', sport: 'fussball', name: 'LaLiga', country: 'ES', source: espn('soccer/esp.1') },
  { id: 'copadelrey', sport: 'fussball', name: 'Copa del Rey', country: 'ES', source: espn('soccer/esp.copa_del_rey') },
  { id: 'ita1', sport: 'fussball', name: 'Serie A', country: 'IT', source: espn('soccer/ita.1') },
  { id: 'coppaitalia', sport: 'fussball', name: 'Coppa Italia', country: 'IT', source: espn('soccer/ita.coppa_italia') },
  { id: 'fra1', sport: 'fussball', name: 'Ligue 1', country: 'FR', source: espn('soccer/fra.1') },
  { id: 'ned1', sport: 'fussball', name: 'Eredivisie', country: 'NL', source: espn('soccer/ned.1') },
  { id: 'por1', sport: 'fussball', name: 'Primeira Liga', country: 'PT', source: espn('soccer/por.1') },
  { id: 'tur1', sport: 'fussball', name: 'Süper Lig', country: 'TR', source: espn('soccer/tur.1') },
  { id: 'aut1', sport: 'fussball', name: 'Österreichische Bundesliga', country: 'AT', source: espn('soccer/aut.1') },
  { id: 'sui1', sport: 'fussball', name: 'Schweizer Super League', country: 'CH', source: espn('soccer/sui.1') },
  { id: 'sco1', sport: 'fussball', name: 'Scottish Premiership', country: 'GB', source: espn('soccer/sco.1') },
  { id: 'bel1', sport: 'fussball', name: 'Belgische Pro League', country: 'BE', source: espn('soccer/bel.1') },
  { id: 'ksa1', sport: 'fussball', name: 'Saudi Pro League', country: 'SA', source: espn('soccer/ksa.1') },
  { id: 'mls', sport: 'fussball', name: 'MLS', country: 'US', source: espn('soccer/usa.1') },
  { id: 'dfbteam', sport: 'fussball', name: 'DFB-Nationalmannschaft (Männer)', country: 'DE', source: { type: 'openliga', key: 'DFBN' } },
  { id: 'clubwm', sport: 'fussball', name: 'Klub-WM', country: 'INT', source: espn('soccer/fifa.cwc') },
  { id: 'ffb1', sport: 'fussball', name: 'Frauen-Bundesliga', country: 'DE', source: { type: 'openliga', key: 'ffb1' } },
  { id: 'ffb2', sport: 'fussball', name: '2. Frauen-Bundesliga', country: 'DE', source: { type: 'openliga', key: 'ffb2' } },
  { id: 'dfbpokalf', sport: 'fussball', name: 'DFB-Pokal Frauen', country: 'DE', source: { type: 'openliga', key: 'dfbf' } },
  { id: 'dfbteamf', sport: 'fussball', name: 'DFB-Frauen-Nationalmannschaft', country: 'DE', source: { type: 'openliga', key: 'fna' } },
  { id: 'wwc', sport: 'fussball', name: 'Frauen-WM', country: 'INT', source: espn('soccer/fifa.wwc') },
  { id: 'weuro', sport: 'fussball', name: 'Frauen-EM', country: 'EU', source: espn('soccer/uefa.weuro') },
  { id: 'wwcq', sport: 'fussball', name: 'Frauen-WM-Qualifikation Europa', country: 'EU', source: espn('soccer/fifa.wworldq.uefa') },
  { id: 'wfriendly', sport: 'fussball', name: 'Frauen-Länderspiele (Testspiele)', country: 'INT', source: espn('soccer/fifa.friendly.w') },
  { id: 'wsl', sport: 'fussball', name: "Women's Super League (England)", country: 'GB', source: espn('soccer/eng.w.1') },
  { id: 'nwsl', sport: 'fussball', name: 'NWSL (USA, Frauen)', country: 'US', source: espn('soccer/usa.nwsl') },
  { id: 'libertadores', sport: 'fussball', name: 'Copa Libertadores', country: 'INT', source: espn('soccer/conmebol.libertadores') },

  // American Football
  { id: 'nfl', sport: 'football', name: 'NFL', country: 'US', source: espn('football/nfl') },
  { id: 'ncaaf', sport: 'football', name: 'College Football (NCAA)', country: 'US', source: espn('football/college-football') },

  // Basketball
  { id: 'nba', sport: 'basketball', name: 'NBA', country: 'US', source: espn('basketball/nba') },
  { id: 'wnba', sport: 'basketball', name: 'WNBA', country: 'US', source: espn('basketball/wnba') },
  { id: 'fibawm', sport: 'basketball', name: 'Basketball-WM (FIBA)', country: 'INT', source: espn('basketball/fiba') },
  { id: 'bbl', sport: 'basketball', name: 'Basketball-Bundesliga (BBL)', country: 'DE', source: tsdb('Basketball', 'German BBL|Basketball Bundesliga|^BBL') },
  { id: 'euroleague', sport: 'basketball', name: 'EuroLeague', country: 'EU', source: tsdb('Basketball', 'EuroLeague') },

  // Eishockey
  { id: 'nhl', sport: 'eishockey', name: 'NHL', country: 'US', source: espn('hockey/nhl') },
  { id: 'del', sport: 'eishockey', name: 'DEL', country: 'DE', source: { type: 'openliga', key: 'del' } },
  { id: 'chl', sport: 'eishockey', name: 'Champions Hockey League', country: 'EU', source: { type: 'openliga', key: 'CHL' } },
  { id: 'iihfwm', sport: 'eishockey', name: 'Eishockey-WM', country: 'INT', source: { type: 'none', link: 'https://www.iihf.com/en/events' } },

  // Motorsport
  { id: 'f1', sport: 'motorsport', name: 'Formel 1 (alle Sessions)', country: 'INT', source: { type: 'jolpica' } },
  { id: 'motogp', sport: 'motorsport', name: 'MotoGP', country: 'INT', source: tsdb('Motorsport', 'MotoGP') },
  { id: 'indycar', sport: 'motorsport', name: 'IndyCar', country: 'US', source: espn('racing/irl') },
  { id: 'nascar', sport: 'motorsport', name: 'NASCAR Cup Series', country: 'US', source: espn('racing/nascar-premier') },

  // Tennis
  { id: 'atp', sport: 'tennis', name: 'ATP (Herren)', country: 'INT', source: espn('tennis/atp') },
  { id: 'wta', sport: 'tennis', name: 'WTA (Damen)', country: 'INT', source: espn('tennis/wta') },

  // Wintersport
  { id: 'biathlon', sport: 'wintersport', name: 'Biathlon-Weltcup & WM', country: 'INT', source: { type: 'ibu' } },
  { id: 'skialpin', sport: 'wintersport', name: 'Ski alpin Weltcup & WM', country: 'INT', source: { type: 'fis', sector: 'AL' } },
  { id: 'skispringen', sport: 'wintersport', name: 'Skispringen Weltcup & WM', country: 'INT', source: { type: 'fis', sector: 'JP' } },
  { id: 'langlauf', sport: 'wintersport', name: 'Langlauf Weltcup & WM', country: 'INT', source: { type: 'fis', sector: 'CC' } },
  { id: 'nordkombi', sport: 'wintersport', name: 'Nordische Kombination Weltcup & WM', country: 'INT', source: { type: 'fis', sector: 'NK' } },
  { id: 'rodeln', sport: 'wintersport', name: 'Rodeln Weltcup', country: 'INT', source: { type: 'none', link: 'https://www.fil-luge.org/en/calendar' } },
  { id: 'bob', sport: 'wintersport', name: 'Bob & Skeleton Weltcup', country: 'INT', source: { type: 'none', link: 'https://www.ibsf.org/en/races-results' } },
  { id: 'eisschnelllauf', sport: 'wintersport', name: 'Eisschnelllauf Weltcup', country: 'INT', source: { type: 'none', link: 'https://www.isu.org/speed-skating/' } },

  // Handball
  { id: 'hwm27', sport: 'handball', name: 'Handball-WM Männer 2027 (Deutschland)', country: 'INT', source: { type: 'ihf', base: 'https://www.ihf.info/competitions/men/308/30th-ihf-mens-handball-world-championship-2027-germany/263667', from: '2027-01-13', to: '2027-01-31', tzOffset: 1 } },
  { id: 'hemw26', sport: 'handball', name: 'Handball-EM Frauen 2026', country: 'EU', source: { type: 'ehf', host: 'https://ehfeuro.eurohandball.com', contentId: '117758', competitionId: 'geUe4-8vreQ-I8HeX-A38w', from: '2026-12-03', to: '2026-12-20' } },
  { id: 'hbf', sport: 'handball', name: 'Handball-Bundesliga Frauen', country: 'DE', source: { type: 'none', link: 'https://www.hbf-info.de/spielplan' } },
  { id: 'hbl', sport: 'handball', name: 'Handball-Bundesliga (HBL)', country: 'DE', source: tsdb('Handball', 'German Handball-Bundesliga|Handball-Bundesliga') },
  { id: 'ehfcl', sport: 'handball', name: 'EHF Champions League', country: 'EU', source: tsdb('Handball', 'EHF Champions League') },

  // Darts
  { id: 'pdcwm', sport: 'darts', name: 'Darts-WM (PDC)', country: 'INT', source: { type: 'openliga', key: 'PDCDWM', season: 2027 } },
  { id: 'pdc', sport: 'darts', name: 'PDC Darts (weitere Turniere)', country: 'INT', source: tsdb('Darts', 'PDC') },

  // Kampfsport
  { id: 'ufc', sport: 'kampfsport', name: 'UFC', country: 'INT', source: espn('mma/ufc') },

  // Golf
  { id: 'pga', sport: 'golf', name: 'PGA Tour', country: 'US', source: espn('golf/pga') },
  { id: 'dpworld', sport: 'golf', name: 'DP World Tour', country: 'INT', source: espn('golf/eur') },
  { id: 'lpga', sport: 'golf', name: 'LPGA Tour', country: 'US', source: espn('golf/lpga') },
  { id: 'liv', sport: 'golf', name: 'LIV Golf', country: 'INT', source: espn('golf/liv') },

  // Baseball
  { id: 'mlb', sport: 'baseball', name: 'MLB', country: 'US', source: espn('baseball/mlb') },

  // Rugby
  { id: 'sixnations', sport: 'rugby', name: 'Six Nations', country: 'EU', source: espn('rugby/180659') },
  { id: 'premrugby', sport: 'rugby', name: 'Premiership Rugby', country: 'GB', source: espn('rugby/267979') },

  // Volleyball, Radsport, Snooker (nur TheSportsDB, lückenhaft)
  { id: 'volleyball', sport: 'volleyball', name: 'Volleyball (alle Ligen)', country: 'INT', source: tsdb('Volleyball', '.') },
  { id: 'radsport', sport: 'radsport', name: 'Radsport (alle Rennen)', country: 'INT', source: tsdb('Cycling', '.') },
  { id: 'snooker', sport: 'snooker', name: 'Snooker (alle Turniere)', country: 'INT', source: tsdb('Snooker', '.') },
];

export const SPORT_BY_ID = Object.fromEntries(SPORTS.map((s) => [s.id, s]));
export const LEAGUE_BY_ID = Object.fromEntries(LEAGUES.map((l) => [l.id, l]));

export const SOURCE_LABEL = {
  espn: 'ESPN',
  jolpica: 'Jolpica F1',
  openliga: 'OpenLigaDB',
  ibu: 'IBU (offizieller Biathlon-Kalender)',
  fis: 'FIS (offizieller Ski-Kalender)',
  tsdb: 'TheSportsDB (Gratis, max. 3 Termine/Tag)',
  ehf: 'EHF (offizieller Spielplan)',
  ihf: 'IHF (offizieller Spielplan)',
  none: 'Keine kostenlose Datenquelle',
};
