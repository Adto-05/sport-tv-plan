// Übertragungsrechte pro Wettbewerb (Stand: Dezember 2026, Saison 2026/27).
//
// WICHTIG: Für Deutschland, Österreich und die Schweiz gibt es keine kostenlose Schnittstelle,
// die pro Spiel den Sender liefert. Deshalb steht hier, wer die Rechte hat und – wo es feste
// Sendeplätze gibt – welcher Dienst welchen Anstoßtermin zeigt.
//   partial: true -> der Dienst zeigt nur einen Teil der Spiele (welche genau, steht nicht fest)
//   when          -> Regel, wann der Eintrag gilt (Uhrzeit/Wochentag in deutscher Zeit)
//       dow: Wochentage (0 = Sonntag … 6 = Samstag), from/to: "HH:MM", name: Regex auf den Titel,
//       dateFrom/dateTo: "YYYY-MM-DD"
// Jedes Jahr zum Saisonstart prüfen und anpassen! Quellen stehen bei jedem Wettbewerb.

const SRC = {
  blcom: 'https://www.bundesliga.com/de/bundesliga/news/bundesliga-spiele-im-fernsehen-tv-sender-rtl-dazn-sky-prime-363',
  dslBl: 'https://www.dslweb.de/bundesliga-rechte.php',
  dslFb: 'https://www.dslweb.de/fussball-live-im-tv.php',
  pcwCl: 'https://www.pcwelt.de/article/3228525/champions-league-2026-27-so-sehen-sie-bodo-glimt-gegen-den-bvb-live.html',
  daznR: 'https://www.dazn.com/de-DE/news/sonstiges/was-laeuft-auf-dazn-rechte-programm-livestream-kosten/1aadg9gor6j431dnazylpied9p',
  skyNfl: 'https://sport.sky.de/nfl/artikel/nfl-2026-bei-rtl-und-sky-neue-sky-nfl-konferenz-startet-zum-saisonauftakt/13571975/35311',
  ranNba: 'https://ran.joyn.de/sports/basketball/nba/nba202627-im-tv-livestream-infos-zu-uebertragungen-terminen-favoriten-und-den-deutschen-basketball-stars-196655',
  nhl: 'https://www.nhl.com/de/news/so-kannst-du-die-nhl-im-tv-anschauen-in-2026-27',
  amsF1: 'https://www.auto-motor-und-sport.de/formel-1/2026-rennen-live-tv-sender-streams/',
  ranDarts: 'https://ran.joyn.de/sports/darts/darts-wm/darts-wm2027-live-alle-infos-zu-spielplan-und-uebertragungen-im-free-tv-und-joyn-livestream-220285',
  dslTennis: 'https://www.dslweb.de/tennis-live.php',
  skyAtp: 'https://www.broadbandtvnews.com/2026/05/31/sky-deutschland-extends-atp-rights-deal-until-2033/',
  golf: 'https://www.telekom.com/de/newsroom/aktuelles/medieninformationen/2025/12/golf-hat-eine-neue-heimat',
  hbl: 'https://www.sport1.de/news/handball/handball-bundesliga/2026/07/handball-hbl-verlaengert-vorzeitig-mit-dyn',
  ehf: 'https://ehfcl.eurohandball.com/news/en/dyn-set-to-broadcast-premium-european-club-handball-as-of-202627/',
  del: 'https://www.telekom.com/de/newsroom/aktuelles/medieninformationen/2022/05/magentasport-telekom-sichert-sich-del-medienrechte-bis-2027-28',
  biathlon: 'https://www.zdfheute.de/sport/biathlon-weiter-zdf-100.html',
  dynVolley: 'https://www.netzwelt.de/dyn/dyn-volleyball.html',
  hemw26: 'https://ran.joyn.de/sports/handball/em-frauen/handball-em2026-alle-spiele-der-deutschen-frauen-im-free-tv-und-joyn-stream-die-wichtigsten-infos-im-ueberblick-222829',
  hwm27: 'https://ran.joyn.de/sports/handball/wm/handball-wm2027-alle-deutschland-spiele-im-free-tv-und-joyn-stream-die-wichtigsten-informationen-zum-heimturnier-222886',
};

export const RIGHTS = {
  ger1: {
    sources: [SRC.blcom, SRC.dslBl],
    entries: [
      { c: 'DE', svc: 'sky', note: 'Freitagsspiel', when: { dow: [5] } },
      { c: 'DE', svc: 'sat1', partial: true, note: 'nur wenige Freitagsspiele (z. B. Saisonauftakt, Rückrundenstart)', when: { dow: [5] } },
      { c: 'DE', svc: 'sky', note: 'Einzelspiel', when: { dow: [6], from: '15:00', to: '16:00' } },
      { c: 'DE', svc: 'dazn', note: 'Konferenz', when: { dow: [6], from: '15:00', to: '16:00' } },
      { c: 'DE', svc: 'sky', note: 'Topspiel', when: { dow: [6], from: '17:45', to: '19:00' } },
      { c: 'DE', svc: 'rtl', partial: true, note: 'ca. 10 Samstagsspiele pro Saison live (laut dslweb.de)', when: { dow: [6] } },
      { c: 'DE', svc: 'dazn', note: 'Sonntagsspiel', when: { dow: [0] } },
      { c: 'DE', svc: 'sky', note: 'Einzelspiel (englische Woche)', when: { dow: [1, 2, 3, 4] } },
      { c: 'DE', svc: 'dazn', partial: true, note: 'Konferenz (englische Woche)', when: { dow: [2, 3] } },
    ],
  },
  ger2: {
    sources: [SRC.blcom, SRC.dslBl],
    entries: [
      { c: 'DE', svc: 'sky', note: 'alle Spiele' },
      { c: 'DE', svc: 'rtl', note: 'Samstagabendspiel (oft auf NITRO)', when: { dow: [6], from: '20:00', to: '21:00' } },
      { c: 'DE', svc: 'rtlplus', note: 'Samstagabendspiel', when: { dow: [6], from: '20:00', to: '21:00' } },
    ],
  },
  ger3: {
    sources: [SRC.dslFb],
    entries: [
      { c: 'DE', svc: 'magenta', note: 'alle Spiele' },
      { c: 'DE', svc: 'ard', partial: true, note: 'ausgewählte Spiele in den Dritten Programmen' },
    ],
  },
  dfbpokal: {
    sources: [SRC.dslFb],
    entries: [
      { c: 'DE', svc: 'sky', note: 'alle Spiele' },
      { c: 'DE', svc: 'rtlplus', note: 'alle Spiele' },
      { c: 'DE', svc: 'ard', partial: true, note: 'ausgewählte Spiele (zusammen mit ZDF und RTL 15 Spiele)' },
      { c: 'DE', svc: 'zdf', partial: true, note: 'ausgewählte Spiele' },
      { c: 'DE', svc: 'rtl', partial: true, note: 'ausgewählte Spiele' },
    ],
  },
  gersupercup: { sources: [SRC.blcom], entries: [{ c: 'DE', svc: 'sat1', note: 'Free-TV' }] },
  ucl: {
    sources: [SRC.pcwCl],
    entries: [
      { c: 'DE', svc: 'dazn', note: 'alle Spiele außer dem Prime-Spiel', when: { dow: [2] }, partial: true },
      { c: 'DE', svc: 'prime', partial: true, note: 'ein Dienstagsspiel pro Spieltag exklusiv', when: { dow: [2] } },
      { c: 'DE', svc: 'dazn', note: 'alle Spiele', when: { dow: [0, 1, 3, 4, 5, 6] } },
      { c: 'DE', svc: 'zdf', note: 'Finale im Free-TV', when: { dateFrom: '2027-06-05', dateTo: '2027-06-05' } },
    ],
  },
  uel: {
    sources: [SRC.dslFb],
    entries: [
      { c: 'DE', svc: 'sky', note: 'alle Spiele' },
      { c: 'DE', svc: 'rtlplus', note: 'alle Spiele' },
      { c: 'DE', svc: 'rtl', partial: true, note: 'ein Spiel pro Spieltag (RTL oder NITRO)' },
    ],
  },
  uecl: {
    sources: [SRC.dslFb],
    entries: [
      { c: 'DE', svc: 'sky', note: 'alle Spiele' },
      { c: 'DE', svc: 'rtlplus', note: 'alle Spiele' },
      { c: 'DE', svc: 'rtl', partial: true, note: 'ein Spiel pro Spieltag (RTL oder NITRO)' },
    ],
  },
  nations: {
    sources: [SRC.dslFb, SRC.daznR],
    entries: [
      { c: 'DE', svc: 'dazn', note: 'Nations League' },
      { c: 'DE', svc: 'rtl', partial: true, note: 'Spiele der deutschen Nationalmannschaft (teilweise)' },
      { c: 'DE', svc: 'rtlplus', partial: true, note: 'Spiele der deutschen Nationalmannschaft (teilweise)' },
    ],
  },
  wmquali: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', note: 'WM-Qualifikation' }] },
  friendly: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', partial: true, note: 'ausgewählte Länderspiele' }] },
  eng1: {
    sources: [SRC.dslFb],
    entries: [
      { c: 'DE', svc: 'sky', note: '232 Spiele (fast alle)' },
      { c: 'DE', svc: 'rtlplus', partial: true, note: 'ein Topspiel pro Woche' },
    ],
  },
  eng2: { sources: [SRC.dslFb], entries: [{ c: 'DE', svc: 'sport1plus', note: 'EFL Championship' }] },
  facup: {
    sources: [SRC.daznR, SRC.dslFb],
    entries: [
      { c: 'DE', svc: 'dazn', note: 'FA Cup' },
      { c: 'DE', svc: 'sport1', partial: true, note: 'ausgewählte Spiele' },
    ],
  },
  esp1: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', note: 'LaLiga' }] },
  copadelrey: {
    sources: [SRC.daznR],
    entries: [
      { c: 'DE', svc: 'dazn', note: 'Copa del Rey' },
      { c: 'DE', svc: 'sportdigital', partial: true, note: 'Copa del Rey' },
    ],
  },
  ita1: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', note: 'Serie A' }] },
  coppaitalia: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', note: 'Coppa Italia' }] },
  fra1: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', note: 'Ligue 1' }] },
  bel1: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', note: 'Jupiler Pro League' }] },
  ksa1: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', note: 'Saudi Pro League' }] },
  ned1: {
    sources: [SRC.dslFb, SRC.daznR],
    entries: [{ c: 'DE', svc: 'sportdigital', note: 'Eredivisie (Sender auch über DAZN buchbar)' }],
  },
  por1: {
    sources: [SRC.dslFb, SRC.daznR],
    entries: [{ c: 'DE', svc: 'sportdigital', note: 'Primeira Liga (Sender auch über DAZN buchbar)' }],
  },
  sco1: { sources: [SRC.dslFb], entries: [{ c: 'DE', svc: 'sport1plus', note: 'Scottish Premiership' }] },
  aut1: { sources: [SRC.dslFb], entries: [{ c: 'DE', svc: 'sky', note: 'Admiral Bundesliga' }] },
  mls: { sources: [SRC.dslFb], entries: [{ c: 'DE', svc: 'appletv', note: 'alle Spiele (MLS Season Pass)' }] },
  libertadores: {
    sources: [SRC.dslFb],
    entries: [
      { c: 'DE', svc: 'sport1plus', partial: true, note: 'Copa Libertadores' },
      { c: 'DE', svc: 'sportdigital', partial: true, note: 'Copa Libertadores' },
    ],
  },

  nfl: {
    sources: [SRC.skyNfl],
    entries: [
      { c: 'DE', svc: 'rtl', partial: true, note: 'ausgewählte Spiele im Free-TV (welches Spiel wo, wird wöchentlich festgelegt)' },
      { c: 'DE', svc: 'rtlplus', partial: true, note: 'ein Live-Spiel pro Spieltag (RTL+ Premium)' },
      { c: 'DE', svc: 'sky', partial: true, note: 'zwei Einzelspiele pro Sonntag, NFL-Konferenz, RedZone, Night Games' },
    ],
  },
  nba: {
    sources: [SRC.ranNba],
    entries: [
      { c: 'DE', svc: 'prime', partial: true, note: '67 Spiele exklusiv' },
      { c: 'DE', svc: 'sky', partial: true, note: 'über 100 Spiele' },
      { c: 'DE', svc: 'nbaleaguepass', note: 'alle Spiele (englisch)' },
    ],
  },
  nhl: {
    sources: [SRC.nhl],
    entries: [
      { c: 'DE', svc: 'sky', partial: true, note: 'ca. 300 Spiele exklusiv' },
      { c: 'DE', svc: 'dazn', partial: true, note: 'alle übrigen Spiele (NHL.tv über DAZN)' },
      { c: 'AT', svc: 'sky', partial: true, note: 'ca. 300 Spiele exklusiv' },
      { c: 'AT', svc: 'dazn', partial: true, note: 'alle übrigen Spiele (NHL.tv über DAZN)' },
      { c: 'CH', svc: 'mysports', partial: true, note: '200–300 Spiele' },
      { c: 'CH', svc: 'chmedia', partial: true, note: 'bis zu 20 Spiele im Free-TV' },
    ],
  },
  mlb: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', partial: true, note: 'MLB Network über DAZN (nicht alle Spiele)' }] },
  ufc: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', note: 'UFC' }] },

  f1: {
    sources: [SRC.amsF1],
    entries: [
      { c: 'DE', svc: 'sky', note: 'alle Trainings, Qualifyings und Rennen' },
      { c: 'DE', svc: 'rtl', partial: true, note: 'nur wenige Rennen im Free-TV' },
      { c: 'AT', svc: 'orf', partial: true, note: 'ORF und ServusTV teilen sich die Rennen' },
      { c: 'AT', svc: 'servustv', partial: true, note: 'ORF und ServusTV teilen sich die Rennen' },
      { c: 'CH', svc: 'srf', note: 'Qualifying und Rennen' },
    ],
  },

  atp: {
    sources: [SRC.dslTennis, SRC.skyAtp],
    entries: [
      { c: 'DE', svc: 'eurosport', note: 'Grand Slam', when: { name: 'Australian Open|French Open|Roland' } },
      { c: 'DE', svc: 'prime', note: 'Wimbledon exklusiv', when: { name: 'Wimbledon' } },
      { c: 'DE', svc: 'sky', note: 'US Open', when: { name: 'US Open' } },
      { c: 'DE', svc: 'sporteurope', note: 'US Open, alle Matches', when: { name: 'US Open' } },
      { c: 'DE', svc: 'sky', note: 'ATP Tour', when: { notName: 'Australian Open|French Open|Roland|Wimbledon|US Open' } },
    ],
  },
  wta: {
    sources: [SRC.dslTennis],
    entries: [
      { c: 'DE', svc: 'eurosport', note: 'Grand Slam', when: { name: 'Australian Open|French Open|Roland' } },
      { c: 'DE', svc: 'prime', note: 'Wimbledon exklusiv', when: { name: 'Wimbledon' } },
      { c: 'DE', svc: 'sky', note: 'US Open', when: { name: 'US Open' } },
      { c: 'DE', svc: 'sporteurope', note: 'US Open, alle Matches', when: { name: 'US Open' } },
      { c: 'DE', svc: 'sky', note: 'WTA Tour', when: { notName: 'Australian Open|French Open|Roland|Wimbledon|US Open' } },
    ],
  },

  pga: { sources: [SRC.golf], entries: [{ c: 'DE', svc: 'magenta', note: 'PGA Tour (MS Golf)' }] },
  dpworld: { sources: [SRC.golf], entries: [{ c: 'DE', svc: 'magenta', note: 'DP World Tour (MS Golf)' }] },
  liv: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'dazn', partial: true, note: 'LIV Golf (laut DAZN-Rechteliste)' }] },

  biathlon: {
    sources: [SRC.biathlon, SRC.daznR],
    entries: [
      { c: 'DE', svc: 'ard', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'zdf', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'eurosport', note: 'Biathlon-Weltcup' },
      { c: 'AT', svc: 'orf', partial: true, note: 'Biathlon-Weltcup' },
      { c: 'CH', svc: 'srf', partial: true, note: 'Biathlon-Weltcup' },
    ],
  },
  skialpin: {
    sources: [SRC.daznR],
    entries: [
      { c: 'DE', svc: 'ard', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'zdf', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'eurosport', note: 'Ski-alpin-Weltcup' },
      { c: 'AT', svc: 'orf', note: 'Ski-alpin-Weltcup' },
      { c: 'CH', svc: 'srf', note: 'Ski-alpin-Weltcup' },
    ],
  },
  skispringen: {
    sources: [SRC.daznR],
    entries: [
      { c: 'DE', svc: 'ard', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'zdf', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'eurosport', note: 'Skispringen-Weltcup' },
      { c: 'AT', svc: 'orf', note: 'Skispringen-Weltcup' },
    ],
  },
  langlauf: {
    sources: [SRC.daznR],
    entries: [
      { c: 'DE', svc: 'ard', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'zdf', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'eurosport', note: 'Langlauf-Weltcup' },
    ],
  },

  nordkombi: {
    sources: [SRC.daznR],
    entries: [
      { c: 'DE', svc: 'ard', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'zdf', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'eurosport', note: 'Nordische Kombination' },
    ],
  },
  rodeln: {
    sources: [],
    entries: [
      { c: 'DE', svc: 'ard', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'zdf', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'eurosport', partial: true, note: 'Rodel-Weltcup' },
    ],
  },
  bob: {
    sources: [],
    entries: [
      { c: 'DE', svc: 'ard', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'zdf', partial: true, note: 'ARD und ZDF wechseln sich ab' },
      { c: 'DE', svc: 'eurosport', partial: true, note: 'Bob- und Skeleton-Weltcup' },
    ],
  },
  eisschnelllauf: {
    sources: [],
    entries: [
      { c: 'DE', svc: 'eurosport', partial: true, note: 'Eisschnelllauf-Weltcup' },
      { c: 'DE', svc: 'ard', partial: true, note: 'gelegentlich in ARD/ZDF' },
    ],
  },
  hbl: { sources: [SRC.hbl], entries: [{ c: 'DE', svc: 'dyn', note: 'alle Spiele' }] },
  ehfcl: { sources: [SRC.ehf], entries: [{ c: 'DE', svc: 'dyn', note: 'EHF Champions League' }] },
  bbl: { sources: [SRC.dynVolley], entries: [{ c: 'DE', svc: 'dyn', note: 'easyCredit BBL' }] },
  del: { sources: [SRC.del], entries: [{ c: 'DE', svc: 'magenta', note: 'alle Spiele' }] },
  pdc: {
    sources: [SRC.daznR, SRC.ranDarts],
    entries: [
      { c: 'DE', svc: 'dazn', note: 'PDC-Turniere' },
      { c: 'DE', svc: 'prosieben', note: 'Darts-WM frei bei ProSieben/Joyn', when: { name: 'World Darts Championship|World Championship|WM' } },
    ],
  },
  radsport: { sources: [SRC.daznR], entries: [{ c: 'DE', svc: 'eurosport', partial: true, note: 'große Rundfahrten (Tour, Giro, Vuelta)' }] },
  snooker: { sources: [], entries: [{ c: 'DE', svc: 'eurosport', partial: true, note: 'große Snooker-Turniere' }] },
  // --- Welt- und Europameisterschaften, Frauen-Wettbewerbe
  hemw26: {
    sources: [SRC.hemw26],
    entries: [
      { c: 'DE', svc: 'ard', partial: true, note: 'Spiele der deutschen Frauen (ARD/ZDF im Wechsel)', when: { name: 'Germany|Deutschland' } },
      { c: 'DE', svc: 'zdf', partial: true, note: 'Spiele der deutschen Frauen (ARD/ZDF im Wechsel)', when: { name: 'Germany|Deutschland' } },
      { c: 'DE', svc: 'prosieben', note: 'Joyn-Stream der Deutschland-Spiele (kostenlos)', when: { name: 'Germany|Deutschland' } },
      { c: 'DE', svc: 'dyn', note: 'alle 65 Spiele' },
    ],
  },
  hwm27: {
    sources: [SRC.hwm27],
    entries: [
      { c: 'DE', svc: 'prosieben', note: 'ProSieben/Joyn: alle Deutschland-Spiele', when: { name: 'Germany|Deutschland' } },
      { c: 'DE', svc: 'prosieben', partial: true, note: 'ausgewählte weitere Spiele inkl. Finale', when: { notName: 'Germany|Deutschland' } },
      { c: 'DE', svc: 'dyn', note: 'alle Spiele' },
    ],
  },
  pdcwm: {
    sources: [SRC.ranDarts, SRC.daznR],
    entries: [
      { c: 'DE', svc: 'prosieben', note: 'Darts-WM frei bei ProSieben/Joyn' },
      { c: 'DE', svc: 'dazn', note: 'alle Sessions' },
    ],
  },
  ffb1: {
    sources: [SRC.dslFb],
    entries: [
      { c: 'DE', svc: 'magenta', note: 'alle Spiele' },
      { c: 'DE', svc: 'dazn', partial: true, note: 'ausgewählte Spiele' },
      { c: 'DE', svc: 'ard', partial: true, note: 'einzelne Topspiele' },
    ],
  },
  dfbteamf: { sources: [SRC.dslFb], entries: [{ c: 'DE', svc: 'ard', partial: true, note: 'ARD/ZDF im Wechsel' }, { c: 'DE', svc: 'zdf', partial: true, note: 'ARD/ZDF im Wechsel' }] },
  dfbpokalf: { sources: [SRC.dslFb], entries: [{ c: 'DE', svc: 'ard', partial: true, note: 'ab Halbfinale/Finale' }, { c: 'DE', svc: 'zdf', partial: true, note: 'einzelne Spiele' }] },
  dfbteam: {
    sources: [SRC.dslFb],
    entries: [
      { c: 'DE', svc: 'rtl', partial: true, note: 'je nach Wettbewerb (Quali/Testspiele)' },
      { c: 'DE', svc: 'ard', partial: true, note: 'je nach Wettbewerb (Nations League/Turniere)' },
      { c: 'DE', svc: 'zdf', partial: true, note: 'je nach Wettbewerb (Nations League/Turniere)' },
    ],
  },
  wwc: { sources: [SRC.dslFb], entries: [{ c: 'DE', svc: 'ard', partial: true, note: 'bisher ARD/ZDF' }, { c: 'DE', svc: 'zdf', partial: true, note: 'bisher ARD/ZDF' }] },
  weuro: { sources: [SRC.dslFb], entries: [{ c: 'DE', svc: 'ard', partial: true, note: 'bisher ARD/ZDF' }, { c: 'DE', svc: 'zdf', partial: true, note: 'bisher ARD/ZDF' }] },
};

// --- Auswertung -----------------------------------------------------------

const berlinFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Berlin',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hourCycle: 'h23',
});
const DOW = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function berlinParts(iso) {
  const p = Object.fromEntries(berlinFmt.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { dow: DOW[p.weekday], time: `${p.hour}:${p.minute}`, date: `${p.year}-${p.month}-${p.day}` };
}

function ruleMatches(when, ev) {
  if (!when) return true;
  const p = berlinParts(ev.start);
  if (when.dow && !when.dow.includes(p.dow)) return false;
  if (when.from && p.time < when.from) return false;
  if (when.to && p.time > when.to) return false;
  if (when.dateFrom && p.date < when.dateFrom) return false;
  if (when.dateTo && p.date > when.dateTo) return false;
  if (when.name && !new RegExp(when.name, 'i').test(ev.title + ' ' + (ev.subtitle || ''))) return false;
  if (when.notName && new RegExp(when.notName, 'i').test(ev.title + ' ' + (ev.subtitle || ''))) return false;
  return true;
}

// Liefert die Rechte-Einträge (Land, Dienst, Hinweis), die für ein Event gelten.
export function rightsFor(ev) {
  const r = RIGHTS[ev.league];
  if (!r) return [];
  const seen = new Set();
  const out = [];
  for (const e of r.entries) {
    if (!ruleMatches(e.when, ev)) continue;
    const k = e.c + ':' + e.svc;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ c: e.c, svc: e.svc, note: e.note || '', partial: !!e.partial, origin: 'rights' });
  }
  return out;
}
