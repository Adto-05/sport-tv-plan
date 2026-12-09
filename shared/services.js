// Alle Sender und Streamingdienste, die man in der App als "hab ich" markieren kann.
// free: true  -> frei empfangbar (wird bei neuen Konten automatisch angehakt)
// countries   -> in welchen Ländern der Dienst gilt
// includes    -> Dienste, deren Inhalte man mit diesem Abo ebenfalls sieht

export const COUNTRIES = [
  { id: 'DE', name: 'Deutschland', flag: '🇩🇪' },
  { id: 'AT', name: 'Österreich', flag: '🇦🇹' },
  { id: 'CH', name: 'Schweiz', flag: '🇨🇭' },
  { id: 'US', name: 'USA', flag: '🇺🇸' },
];

export const SERVICES = [
  // Deutschland – Bezahl
  { id: 'sky', name: 'Sky / WOW', countries: ['DE', 'AT'], aliases: ['sky', 'wow'] },
  { id: 'dazn', name: 'DAZN', countries: ['DE', 'AT', 'CH'], aliases: ['dazn'], includes: ['eurosport'] },
  { id: 'prime', name: 'Prime Video', countries: ['DE', 'AT'], aliases: ['prime video', 'amazon'] },
  { id: 'rtlplus', name: 'RTL+', countries: ['DE'], aliases: ['rtl+'] },
  { id: 'magenta', name: 'MagentaSport / MagentaTV', countries: ['DE'], aliases: ['magenta'] },
  { id: 'dyn', name: 'Dyn', countries: ['DE', 'AT', 'CH'], aliases: ['dyn'] },
  { id: 'eurosport', name: 'Eurosport / HBO Max', countries: ['DE', 'AT', 'CH'], aliases: ['eurosport', 'hbo max'] },
  { id: 'sportdigital', name: 'Sportdigital1+', countries: ['DE', 'AT'], aliases: ['sportdigital'] },
  { id: 'sport1plus', name: 'Sport1+', countries: ['DE'], aliases: ['sport1+'] },
  { id: 'appletv', name: 'Apple TV (MLS Season Pass)', countries: ['DE', 'AT', 'CH', 'US'], aliases: ['apple tv', 'mls season pass'] },
  { id: 'nbaleaguepass', name: 'NBA League Pass', countries: ['DE', 'AT', 'CH'], aliases: ['league pass'] },
  { id: 'sporteurope', name: 'Sporteurope.TV', countries: ['DE'], aliases: ['sporteurope'] },
  // Deutschland – frei empfangbar
  { id: 'ard', name: 'ARD / Das Erste', countries: ['DE'], free: true, aliases: ['ard', 'das erste', 'sportschau'] },
  { id: 'zdf', name: 'ZDF', countries: ['DE'], free: true, aliases: ['zdf'] },
  { id: 'rtl', name: 'RTL / NITRO', countries: ['DE'], free: true, aliases: ['rtl', 'nitro'] },
  { id: 'sat1', name: 'SAT.1', countries: ['DE'], free: true, aliases: ['sat.1', 'sat1'] },
  { id: 'prosieben', name: 'ProSieben / Joyn', countries: ['DE'], free: true, aliases: ['prosieben', 'joyn', 'ran'] },
  { id: 'sport1', name: 'Sport1 (Free-TV)', countries: ['DE'], free: true, aliases: ['sport1'] },
  // Österreich
  { id: 'orf', name: 'ORF', countries: ['AT'], free: true, aliases: ['orf'] },
  { id: 'servustv', name: 'ServusTV', countries: ['AT'], free: true, aliases: ['servus'] },
  // Schweiz
  { id: 'srf', name: 'SRF', countries: ['CH'], free: true, aliases: ['srf'] },
  { id: 'mysports', name: 'MySports', countries: ['CH'], aliases: ['mysports'] },
  { id: 'chmedia', name: 'CH Media (3+, TV24 …)', countries: ['CH'], free: true, aliases: ['ch media', '3+', 'tv24'] },
  // USA (Angaben kommen direkt aus der ESPN-Datenquelle, pro Spiel)
  { id: 'us_espn', name: 'ESPN / ESPN+ (USA)', countries: ['US'], aliases: ['espn'] },
  { id: 'us_paramount', name: 'Paramount+ / CBS (USA)', countries: ['US'], aliases: ['paramount', 'cbs'] },
  { id: 'us_peacock', name: 'Peacock / NBC / USA Net (USA)', countries: ['US'], aliases: ['peacock', 'nbc', 'usa net', 'telemundo', 'universo'] },
  { id: 'us_prime', name: 'Prime Video (USA)', countries: ['US'], aliases: ['prime video', 'amazon'] },
  { id: 'us_fox', name: 'FOX / FS1 / Fox One (USA)', countries: ['US'], aliases: ['fox', 'fs1', 'fs2'] },
  { id: 'us_tnt', name: 'TNT / TBS / HBO Max (USA)', countries: ['US'], aliases: ['tnt', 'tbs', 'trutv', 'hbo max', 'max'] },
  { id: 'us_abc', name: 'ABC (USA)', countries: ['US'], aliases: ['abc'] },
  { id: 'us_netflix', name: 'Netflix (USA)', countries: ['US'], aliases: ['netflix'] },
  { id: 'us_nfln', name: 'NFL Network / NBA TV / NHL Network / MLB Network', countries: ['US'], aliases: ['nfl net', 'nba tv', 'nhl net', 'mlb net'] },
  { id: 'us_dazn', name: 'DAZN (USA)', countries: ['US'], aliases: ['dazn'] },
];

export const SERVICE_BY_ID = Object.fromEntries(SERVICES.map((s) => [s.id, s]));

// Ordnet einen Sendernamen aus einer Datenquelle (z. B. "Paramount+") einem Dienst zu.
export function matchService(name, country) {
  const n = String(name || '').toLowerCase();
  let best = null;
  let bestLen = 0;
  for (const s of SERVICES) {
    if (!s.countries.includes(country)) continue;
    for (const a of s.aliases) {
      if (n.includes(a) && a.length > bestLen) {
        best = s.id;
        bestLen = a.length;
      }
    }
  }
  return best;
}

export function defaultServices() {
  return SERVICES.filter((s) => s.free && s.countries.includes('DE')).map((s) => s.id);
}

// Hat der Nutzer Zugriff auf einen Dienst (direkt oder weil ein Abo ihn enthält)?
export function hasService(userServices, serviceId) {
  if (!serviceId) return false;
  if (userServices.includes(serviceId)) return true;
  return userServices.some((u) => (SERVICE_BY_ID[u]?.includes || []).includes(serviceId));
}
