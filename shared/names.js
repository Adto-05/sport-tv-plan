// Deutsche Anzeigenamen für Teams, die die Datenquellen (v. a. ESPN) auf Englisch liefern.
// Nur zur Anzeige: Vergleiche (Lieblingsteams, Push) laufen weiter über die Originalnamen.
const DE = {
  // Bundesliga & 2. Liga
  'Bayern Munich': 'FC Bayern München', 'FC Cologne': '1. FC Köln', 'Hamburg SV': 'Hamburger SV', 'Mainz': 'Mainz 05',
  'Hertha Berlin': 'Hertha BSC', 'Nuremberg': '1. FC Nürnberg', 'Greuther Furth': 'SpVgg Greuther Fürth', 'Kaiserslautern': '1. FC Kaiserslautern',
  'Munich 1860': 'TSV 1860 München', 'Heidenheim': '1. FC Heidenheim', 'St. Pauli': 'FC St. Pauli', 'Hannover 96': 'Hannover 96',
  // Europa
  'Internazionale': 'Inter Mailand', 'Inter Milan': 'Inter Mailand', 'AC Milan': 'AC Mailand', 'Napoli': 'SSC Neapel', 'Roma': 'AS Rom', 'AS Roma': 'AS Rom',
  'Sparta Prague': 'Sparta Prag', 'Slavia Prague': 'Slavia Prag', 'Benfica': 'Benfica Lissabon', 'Sporting CP': 'Sporting Lissabon', 'FC Porto': 'FC Porto',
  'Red Star Belgrade': 'Roter Stern Belgrad', 'Olympiacos': 'Olympiakos Piräus', 'Besiktas': 'Beşiktaş', 'Fenerbahce': 'Fenerbahçe',
  'Shakhtar Donetsk': 'Schachtar Donezk', 'Bodo/Glimt': 'Bodø/Glimt', 'Viktoria Plzen': 'Viktoria Pilsen', 'Lech Poznan': 'Lech Posen',
  'Ferencvaros': 'Ferencváros', 'Atletico Madrid': 'Atlético Madrid', 'Sevilla': 'FC Sevilla', 'Seville': 'FC Sevilla', 'Barcelona': 'FC Barcelona',
  'Copenhagen': 'FC Kopenhagen', 'FC Copenhagen': 'FC Kopenhagen', 'Club Brugge': 'FC Brügge', 'Lillestrom': 'Lillestrøm', 'Marseille': 'Olympique Marseille',
  'Lyon': 'Olympique Lyon', 'Paris Saint-Germain': 'Paris Saint-Germain', 'Celta Vigo': 'Celta Vigo', 'Jagiellonia Bialystok': 'Jagiellonia Białystok',
  // Nationalteams
  Germany: 'Deutschland', Austria: 'Österreich', Switzerland: 'Schweiz', Netherlands: 'Niederlande', France: 'Frankreich', Spain: 'Spanien',
  Italy: 'Italien', Belgium: 'Belgien', Denmark: 'Dänemark', Sweden: 'Schweden', Norway: 'Norwegen', Poland: 'Polen', Croatia: 'Kroatien',
  Czechia: 'Tschechien', 'Czech Republic': 'Tschechien', Hungary: 'Ungarn', Turkey: 'Türkei', 'Türkiye': 'Türkei', Greece: 'Griechenland',
  Scotland: 'Schottland', 'Republic of Ireland': 'Irland', Ireland: 'Irland', 'Northern Ireland': 'Nordirland', Serbia: 'Serbien',
  Slovakia: 'Slowakei', Slovenia: 'Slowenien', Romania: 'Rumänien', Brazil: 'Brasilien', Argentina: 'Argentinien', 'United States': 'USA',
  USA: 'USA', Mexico: 'Mexiko', 'South Korea': 'Südkorea', Morocco: 'Marokko', Iceland: 'Island', Finland: 'Finnland', Canada: 'Kanada',
  Ukraine: 'Ukraine', Georgia: 'Georgien', Albania: 'Albanien', 'Bosnia-Herzegovina': 'Bosnien-Herzegowina', 'North Macedonia': 'Nordmazedonien',
  Montenegro: 'Montenegro', Luxembourg: 'Luxemburg', Lithuania: 'Litauen', Latvia: 'Lettland', Estonia: 'Estland', Bulgaria: 'Bulgarien',
  Cyprus: 'Zypern', Egypt: 'Ägypten', Tunisia: 'Tunesien', Algeria: 'Algerien', 'Saudi Arabia': 'Saudi-Arabien', Australia: 'Australien',
  Colombia: 'Kolumbien', Uruguay: 'Uruguay', Japan: 'Japan', England: 'England', Wales: 'Wales', Portugal: 'Portugal',
};

export const deTeam = (n) => (n && DE[n]) || n || '';

// Titel "Heim – Gast" mit deutschen Namen; andere Titel bleiben unverändert
export function deTitle(ev) {
  if (ev.home && ev.away && ev.title === `${ev.home} – ${ev.away}`) return `${deTeam(ev.home)} – ${deTeam(ev.away)}`;
  return ev.title;
}
