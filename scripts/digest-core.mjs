// Baut die Morgen-Übersicht für einen Nutzer (ohne Netz, gut testbar)
import { LEAGUES } from '../shared/catalog.js';
import { broadcastsFor, availability } from '../shared/broadcast.js';
import { hasService } from '../shared/services.js';
import { isFavTeamIn } from '../shared/teams.js';

const berlinTime = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });

export function digestFor(settings, events) {
  const favLeagues = new Set(settings.favLeagues || []);
  for (const l of LEAGUES) if ((settings.favSports || []).includes(l.sport)) favLeagues.add(l.id);
  const services = settings.services || [];
  const countries = settings.countries || ['DE'];
  const mine = events.filter((e) => favLeagues.has(e.league) || isFavTeamIn(settings.favTeams, e.home) || isFavTeamIn(settings.favTeams, e.away));
  const rows = mine.map((e) => {
    const bcs = broadcastsFor(e).filter((b) => countries.includes(b.c));
    const av = availability(bcs, services);
    const own = bcs.filter((b) => hasService(services, b.svc)).map((b) => b.name.replace(/ \(.*\)$/, '').split(' / ')[0]);
    const fav = isFavTeamIn(settings.favTeams, e.home) || isFavTeamIn(settings.favTeams, e.away);
    return { e, av, fav, line: `${e.timeUnknown ? 'offen' : berlinTime.format(new Date(e.start))} ${e.title}${own.length ? ' · ' + [...new Set(own)].slice(0, 2).join(', ') : ''}` };
  });
  // Lieblingsteams und Spiele mit eigenen Sendern zuerst
  const rank = (r) => (r.fav ? 0 : 2) + (r.av === 'yes' ? 0 : r.av === 'maybe' ? 1 : 3);
  return rows.sort((a, b) => rank(a) - rank(b) || a.e.start.localeCompare(b.e.start));
}

