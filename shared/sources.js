// Datenquellen-Adapter. Laufen im Browser (Aktualisieren-Knopf) und in Node (täglicher Lauf).
// Jeder Adapter liefert normalisierte Events:
// { id, league, sport, title, subtitle, home, away, start (ISO), status: pre|in|post, venue, tv: [{c, n}], src }

import { LEAGUES, LEAGUE_BY_ID } from './catalog.js';

const DAY = 86400000;

async function getJson(url, { timeoutMs = 20000 } = {}) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const headers = { Accept: 'application/json' };
    // In Node (täglicher Lauf) einen erkennbaren Absender mitschicken; im Browser nicht (würde CORS-Vorabfragen auslösen)
    if (typeof window === 'undefined') headers['User-Agent'] = 'sport-tv-plan/1.0 (+https://github.com/Adto-05/sport-tv-plan)';
    const r = await fetch(url, { signal: ctrl?.signal, headers });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    if (t) clearTimeout(t);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function inWindow(iso, from, to) {
  const t = Date.parse(iso);
  return Number.isFinite(t) && t >= from && t <= to;
}

function ymd(d) {
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- ESPN
function months(from, to) {
  const out = [];
  const d = new Date(Date.UTC(new Date(from).getUTCFullYear(), new Date(from).getUTCMonth(), 1));
  while (d.getTime() <= to) {
    out.push(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return out;
}

export function normalizeEspn(league, e) {
  const comp = e.competitions?.[0] || {};
  const home = comp.competitors?.find((c) => c.homeAway === 'home')?.team?.displayName || '';
  const away = comp.competitors?.find((c) => c.homeAway === 'away')?.team?.displayName || '';
  const tv = [];
  for (const b of comp.broadcasts || []) {
    if (b.market && b.market !== 'national') continue;
    for (const n of b.names || []) tv.push({ c: 'US', n });
  }
  const title = home && away ? `${home} – ${away}` : e.name || e.shortName || '';
  return {
    id: `espn:${league.id}:${e.id}`,
    league: league.id,
    sport: league.sport,
    title,
    subtitle: home && away ? '' : e.shortName && e.shortName !== title ? e.shortName : '',
    home,
    away,
    start: new Date(e.date).toISOString(),
    status: e.status?.type?.state || 'pre',
    venue: comp.venue?.fullName || '',
    tv: dedupeTv(tv),
    src: 'espn',
  };
}

function dedupeTv(tv) {
  const s = new Set();
  return tv.filter((t) => {
    const k = t.c + t.n;
    if (s.has(k)) return false;
    s.add(k);
    return true;
  });
}

async function fetchEspn(league, from, to) {
  const out = [];
  for (const m of months(from, to)) {
    const url = `https://site.api.espn.com/apis/site/v2/sports/${league.source.path}/scoreboard?dates=${m}&limit=1000`;
    const j = await getJson(url);
    for (const e of j.events || []) {
      if (!inWindow(e.date, from, to)) continue;
      out.push(normalizeEspn(league, e));
    }
  }
  return out;
}

// ---------------------------------------------------------------- Formel 1 (Jolpica)
const F1_SESSIONS = [
  ['FirstPractice', '1. Freies Training'],
  ['SecondPractice', '2. Freies Training'],
  ['ThirdPractice', '3. Freies Training'],
  ['SprintQualifying', 'Sprint-Qualifying'],
  ['SprintShootout', 'Sprint-Shootout'],
  ['Sprint', 'Sprint'],
  ['Qualifying', 'Qualifying'],
];

async function fetchJolpica(league, from, to) {
  const out = [];
  const years = [...new Set([new Date(from).getUTCFullYear(), new Date(to).getUTCFullYear()])];
  for (const y of years) {
    let j;
    try {
      j = await getJson(`https://api.jolpi.ca/ergast/f1/${y}.json?limit=100`);
    } catch (err) {
      if (y !== years[0]) continue; // Kalender fürs nächste Jahr evtl. noch nicht da
      throw err;
    }
    for (const r of j?.MRData?.RaceTable?.Races || []) {
      const sessions = [...F1_SESSIONS.map(([k, n]) => [r[k], n]), [{ date: r.date, time: r.time }, 'Rennen']];
      for (const [s, name] of sessions) {
        if (!s?.date) continue;
        const iso = new Date(`${s.date}T${s.time || '12:00:00Z'}`).toISOString();
        if (!inWindow(iso, from, to)) continue;
        out.push({
          id: `f1:${y}:${r.round}:${name}`,
          league: league.id,
          sport: league.sport,
          title: `${r.raceName.replace('Grand Prix', 'GP')} – ${name}`,
          subtitle: r.Circuit?.circuitName || '',
          home: '',
          away: '',
          start: iso,
          status: Date.parse(iso) < Date.now() ? 'post' : 'pre',
          venue: [r.Circuit?.Location?.locality, r.Circuit?.Location?.country].filter(Boolean).join(', '),
          tv: [],
          src: 'jolpica',
        });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- OpenLigaDB
async function fetchOpenLiga(league, from, to) {
  const now = new Date(from + DAY);
  const season = now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const j = await getJson(`https://api.openligadb.de/getmatchdata/${league.source.key}/${season}`);
  const out = [];
  for (const m of j || []) {
    const iso = m.matchDateTimeUTC || m.matchDateTime;
    if (!iso || !inWindow(iso, from, to)) continue;
    const home = m.team1?.teamName || '';
    const away = m.team2?.teamName || '';
    out.push({
      id: `oldb:${league.id}:${m.matchID}`,
      league: league.id,
      sport: league.sport,
      title: `${home} – ${away}`,
      subtitle: m.group?.groupName || '',
      home,
      away,
      start: new Date(iso).toISOString(),
      status: m.matchIsFinished ? 'post' : 'pre',
      venue: m.location?.locationStadium || '',
      tv: [],
      src: 'openliga',
    });
  }
  return out;
}

// ---------------------------------------------------------------- Biathlon (IBU)
async function fetchIbu(league, from, to) {
  const d = new Date(from + DAY);
  const y = d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  const seasonId = `${String(y).slice(2)}${String(y + 1).slice(2)}`;
  const events = await getJson(`https://api.biathlonresults.com/modules/sportapi/api/Events?RT=385698&SeasonId=${seasonId}&Level=1`);
  const out = [];
  for (const ev of events || []) {
    const evStart = Date.parse(ev.StartDate);
    const evEnd = Date.parse(ev.EndDate);
    if (Number.isFinite(evEnd) && evEnd < from - DAY) continue;
    if (Number.isFinite(evStart) && evStart > to + DAY) continue;
    const comps = await getJson(`https://api.biathlonresults.com/modules/sportapi/api/Competitions?RT=385698&EventId=${ev.EventId}`);
    for (const c of comps || []) {
      if (!c.StartTime || !inWindow(c.StartTime, from, to)) continue;
      out.push({
        id: `ibu:${c.RaceId}`,
        league: league.id,
        sport: league.sport,
        title: `${ev.ShortDescription || ev.Organizer || 'Biathlon'} – ${c.ShortDescription || c.Description || 'Rennen'}`,
        subtitle: '',
        home: '',
        away: '',
        start: new Date(c.StartTime).toISOString(),
        status: Date.parse(c.StartTime) < Date.now() ? 'post' : 'pre',
        venue: ev.ShortDescription || '',
        tv: [],
        src: 'ibu',
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- TheSportsDB (Gratis)
// Der Gratis-Schlüssel liefert pro Tag und Sportart nur 3 Termine. Darum lückenhaft.
export async function fetchTsdbAll(from, to, { leagues = LEAGUES, delayMs = 3000, log = () => {} } = {}) {
  const tsdbLeagues = leagues.filter((l) => l.source.type === 'tsdb');
  const sports = [...new Set(tsdbLeagues.map((l) => l.source.sport))];
  const out = [];
  const status = {};
  for (const l of tsdbLeagues) status[l.id] = { ok: true, count: 0 };
  const startDay = new Date(Math.max(from, Date.now() - DAY));
  const days = [];
  for (let d = new Date(startDay); d.getTime() <= Math.min(to, Date.now() + 10 * DAY); d = new Date(d.getTime() + DAY)) days.push(ymd(d));
  for (const sport of sports) {
    for (const day of days) {
      try {
        const url = `https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d=${day}&s=${encodeURIComponent(sport.replace(/ /g, '_'))}`;
        let j;
        try { j = await getJson(url); } catch (err) {
          if (!/429/.test(err.message)) throw err;
          await sleep(20000); // Gratis-Limit erreicht: einmal warten und neu versuchen
          j = await getJson(url);
        }
        for (const e of j?.events || []) {
          const league = tsdbLeagues.find((l) => l.source.sport === sport && new RegExp(l.source.nameMatch, 'i').test(e.strLeague || ''));
          if (!league) continue;
          const iso = e.strTimestamp ? new Date(e.strTimestamp.endsWith('Z') ? e.strTimestamp : e.strTimestamp + 'Z').toISOString() : null;
          if (!iso) continue;
          const title = e.strHomeTeam && e.strAwayTeam ? `${e.strHomeTeam} – ${e.strAwayTeam}` : e.strEvent;
          out.push({
            id: `tsdb:${e.idEvent}`,
            league: league.id,
            sport: league.sport,
            title,
            subtitle: e.strLeague || '',
            home: e.strHomeTeam || '',
            away: e.strAwayTeam || '',
            start: iso,
            status: /finished|FT|AOT|AET/i.test(e.strStatus || '') ? 'post' : 'pre',
            venue: e.strVenue || '',
            tv: [],
            src: 'tsdb',
          });
          status[league.id].count++;
        }
      } catch (err) {
        log(`TheSportsDB ${sport} ${day}: ${err.message}`);
        for (const l of tsdbLeagues.filter((x) => x.source.sport === sport)) {
          status[l.id].ok = false;
          status[l.id].error = `TheSportsDB: ${err.message} (Gratis-Limit)`;
        }
        if (/429/.test(err.message)) { await sleep(delayMs); break; } // restliche Tage dieser Sportart überspringen
      }
      await sleep(delayMs);
    }
  }
  return { events: out, status };
}

// ---------------------------------------------------------------- Einstieg
const ADAPTERS = { espn: fetchEspn, jolpica: fetchJolpica, openliga: fetchOpenLiga, ibu: fetchIbu };

// Holt die Termine eines einzelnen Wettbewerbs (nicht TheSportsDB, das läuft gesammelt).
export async function fetchLeague(leagueId, from, to) {
  const league = LEAGUE_BY_ID[leagueId];
  const fn = league && ADAPTERS[league.source.type];
  if (!fn) return null;
  return fn(league, from, to);
}

// Welche Quellen der Browser direkt abfragen darf (CORS erlaubt, getestet).
export const BROWSER_SOURCES = new Set(['espn', 'jolpica']);

export function defaultWindow(now = Date.now()) {
  return { from: now - DAY, to: now + 21 * DAY };
}
