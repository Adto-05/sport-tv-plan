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
    ...espnScore(comp, e.status),
    tv: dedupeTv(tv),
    src: 'espn',
  };
}

// Spielstand und Spielzeit (nur bei laufenden oder beendeten Spielen mit zwei Teams)
function espnScore(comp, status) {
  const st = status?.type?.state;
  if (st !== 'in' && st !== 'post') return {};
  const h = comp.competitors?.find((c) => c.homeAway === 'home');
  const a = comp.competitors?.find((c) => c.homeAway === 'away');
  const out = {};
  if (h && a && h.score != null && a.score != null && h.score !== '' && a.score !== '') out.score = { h: String(h.score), a: String(a.score) };
  if (st === 'in') out.clock = espnClock(status);
  return out;
}

function espnClock(status) {
  const t = status?.type || {};
  const d = t.shortDetail || t.detail || '';
  if (/halftime|^HT$/i.test(d) || t.name === 'STATUS_HALFTIME') return 'Halbzeit';
  if (/end of/i.test(d)) return d.replace(/End of (\d+)\w*/i, 'Ende $1.').replace(/Quarter|Qtr/i, 'Viertel').replace(/Period/i, 'Drittel').replace(/Inning/i, 'Inning');
  return d.replace(/^(\d+)(?:st|nd|rd|th) (Quarter|Qtr)/i, '$1. Viertel').replace(/\bQ(\d)\b/, '$1. V.').replace(/(\d)(?:st|nd|rd|th) Period/i, '$1. Drittel')
    .replace(/(\d)(?:st|nd|rd|th) Half/i, '$1. Halbzeit').replace(/Top (\d+)\w*/i, '$1. Inning ▲').replace(/Bot(?:tom)? (\d+)\w*/i, '$1. Inning ▼').replace(/Overtime|\bOT\b/i, 'Verlängerung');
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
  const season = league.source.season ?? (now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1);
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
      ...openLigaScore(m, iso),
      venue: m.location?.locationStadium || '',
      tv: [],
      src: 'openliga',
    });
  }
  return out;
}

export function openLigaScore(m, iso = m.matchDateTimeUTC, now = Date.now()) {
  const t = Date.parse(iso);
  const started = t <= now;
  const status = m.matchIsFinished ? 'post' : started && now - t < 3 * 3600000 ? 'in' : started ? 'post' : 'pre';
  if (status === 'pre') return { status };
  let score = null;
  const res = [...(m.matchResults || [])].sort((x, y) => (y.resultOrderID || 0) - (x.resultOrderID || 0));
  const end = res.find((r) => r.resultTypeID === 2) || res[0];
  if (end) score = { h: String(end.pointsTeam1), a: String(end.pointsTeam2) };
  const goals = (m.goals || []).filter((g) => g.scoreTeam1 != null);
  const last = goals.sort((x, y) => (x.scoreTeam1 + x.scoreTeam2) - (y.scoreTeam1 + y.scoreTeam2)).at(-1);
  if (last && (!score || last.scoreTeam1 + last.scoreTeam2 > +score.h + +score.a)) score = { h: String(last.scoreTeam1), a: String(last.scoreTeam2) };
  if (!score && status === 'in') score = { h: '0', a: '0' };
  const out = { status };
  if (score) out.score = score;
  if (status === 'in') out.clock = 'läuft';
  return out;
}

// Nur laufende/gleich beginnende Spiele frisch holen (für den Live-Stand beim Öffnen der App)
export async function fetchLeagueLive(leagueId, now = Date.now()) {
  const league = LEAGUE_BY_ID[leagueId];
  if (!league) return null;
  const from = now - 5 * 3600000;
  const to = now + 3 * 3600000;
  if (league.source.type === 'espn') {
    const days = [...new Set([ymd(new Date(from)), ymd(new Date(now)), ymd(new Date(to))])].map((d) => d.replace(/-/g, ''));
    const out = [];
    for (const d of days) {
      const j = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${league.source.path}/scoreboard?dates=${d}&limit=200`);
      for (const e of j.events || []) if (inWindow(e.date, from, to)) out.push(normalizeEspn(league, e));
    }
    return out;
  }
  if (league.source.type === 'openliga') {
    // aktueller Spieltag der Liga (klein und schnell)
    const j = await getJson(`https://api.openligadb.de/getmatchdata/${league.source.key}`);
    const out = [];
    for (const m of j || []) {
      const iso = m.matchDateTimeUTC || m.matchDateTime;
      if (!iso || !inWindow(iso, from, to)) continue;
      const home = m.team1?.teamName || '';
      const away = m.team2?.teamName || '';
      out.push({ id: `oldb:${league.id}:${m.matchID}`, league: league.id, sport: league.sport, title: `${home} – ${away}`, subtitle: m.group?.groupName || '',
        home, away, start: new Date(iso).toISOString(), ...openLigaScore(m, iso, now), venue: m.location?.locationStadium || '', tv: [], src: 'openliga' });
    }
    return out;
  }
  return null;
}

export const LIVE_SOURCES = new Set(['espn', 'openliga']);

// ---------------------------------------------------------------- Biathlon (IBU)
// Öffentliche Schnittstelle, die auch der offizielle Kalender auf biathlonworld.com nutzt.
const IBU = 'https://bw.biathlonresults.com/modules/sportapi/api';

function seasonStartYear(ms) {
  const d = new Date(ms);
  return d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
}

async function fetchIbu(league, from, to) {
  const y = seasonStartYear(from + DAY);
  const seasonId = `${String(y).slice(2)}${String(y + 1).slice(2)}`;
  const events = await getJson(`${IBU}/Events?SeasonId=${seasonId}`);
  const out = [];
  for (const ev of events || []) {
    if (ev.Level !== 1) continue; // nur Weltcup und WM
    const evStart = Date.parse(ev.StartDate);
    const evEnd = Date.parse(ev.EndDate);
    if (Number.isFinite(evEnd) && evEnd < from - DAY) continue;
    if (Number.isFinite(evStart) && evStart > to + DAY) continue;
    const comps = await getJson(`${IBU}/Competitions?EventId=${encodeURIComponent(ev.EventId)}&Language=EN`);
    const wm = /World Championships/i.test(ev.Description || '');
    for (const c of comps || []) {
      if (!c.StartTime || !inWindow(c.StartTime, from, to)) continue;
      const desc = (c.ShortDescription || c.Description || 'Rennen')
        .replace(/^Women's /, 'Damen ').replace(/^Men's /, 'Herren ').replace(/^Mixed /, 'Mixed ')
        .replace(/Sprint/, 'Sprint').replace(/Pursuit/, 'Verfolgung').replace(/Mass Start/, 'Massenstart')
        .replace(/Individual/, 'Einzel').replace(/Relay/, 'Staffel').replace(/Single Mixed/, 'Single-Mixed');
      out.push({
        id: `ibu:${c.RaceId}`,
        league: league.id,
        sport: league.sport,
        title: `${ev.Organizer || ev.ShortDescription}: ${desc}`,
        subtitle: wm ? 'Biathlon-WM' : 'Biathlon-Weltcup',
        home: '',
        away: '',
        start: new Date(c.StartTime).toISOString(),
        status: c.IsLive ? 'in' : /FINAL|OFFICIAL|UNOFFICIAL/i.test(c.ResultStatus || '') ? 'post' : 'pre',
        venue: [ev.Organizer, ev.NatLong].filter(Boolean).join(', '),
        tv: [],
        src: 'ibu',
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- FIS (Ski alpin, Skispringen, Langlauf, Kombination)
// Liest die öffentlichen Kalenderseiten von fis-ski.com (nur im täglichen Lauf, nicht im Browser).
const FIS_SECTOR_PATH = { AL: 'alpine-skiing', JP: 'ski-jumping', CC: 'cross-country', NK: 'nordic-combined' };
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const GENDER = { M: 'Herren', W: 'Damen', L: 'Damen', X: 'Mixed', A: 'Mixed' };

const decode = (t) => t.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ');
const segments = (html) => decode(html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, '|')).split('|').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);

export function parseFisDateRange(text) {
  // "12-13 Dec 2026", "28 Dec 2026-01 Jan 2027", "30 Dec-01 Jan 2027", "05 Jan 2027"
  const m = text.match(/^(\d{1,2})(?: (\w{3}))?(?: (\d{4}))?(?:-(\d{1,2}) (\w{3}) (\d{4}))?$/);
  if (!m) return null;
  let [, d1, m1, y1, d2, m2, y2] = m;
  if (!d2) { d2 = d1; m2 = m1; y2 = y1; }
  if (!m2 || !(m2 in MONTHS)) return null;
  const end = Date.UTC(+y2, MONTHS[m2], +d2);
  let sm = m1 ? MONTHS[m1] : MONTHS[m2];
  let sy = y1 ? +y1 : +y2;
  if (!m1 && +d1 > +d2) sm -= 1;
  if (m1 && !y1 && MONTHS[m1] > MONTHS[m2]) sy -= 1;
  const start = Date.UTC(sy, sm, +d1);
  return { start, end: end + DAY - 1 };
}

export function parseFisCalendar(html) {
  const out = [];
  for (const chunk of html.split('<div class="table-row').slice(1)) {
    const id = chunk.match(/eventid=(\d+)/)?.[1];
    if (!id) continue;
    const seg = segments('<x ' + chunk);
    const i = seg.findIndex((x) => parseFisDateRange(x));
    if (i < 0) continue;
    const range = parseFisDateRange(seg[i]);
    const placeSeg = seg.slice(i + 1).find((x) => !parseFisDateRange(x) && !/^live$/i.test(x) && !/^[DPC]$/.test(x)) || '';
    const place = placeSeg.replace(/\s(WC|WSC|OWG|COC|TRA)\b.*$/, '').trim();
    const nation = seg.find((x) => /^[A-Z]{3}$/.test(x)) || '';
    out.push({ id, ...range, place, nation });
  }
  return out;
}

export function parseFisEvent(html) {
  const out = [];
  for (const chunk of html.split('<div class="table-row').slice(1)) {
    const raceId = chunk.match(/raceid=(\d+)/)?.[1];
    let iso = chunk.match(/data-iso-date="([^"]+)"/)?.[1];
    let timeUnknown = false;
    if (!iso) {
      // Manche Sportarten (z. B. Skispringen) haben im Kalender nur das Datum, keine Uhrzeit
      const date = chunk.match(/data-date="(\d{4}-\d{2}-\d{2})"/)?.[1];
      if (!date) continue;
      iso = `${date}T08:00:00Z`;
      timeUnknown = true;
    }
    if (!raceId) continue;
    const text = segments('<x ' + chunk).join(' ');
    const m = text.match(/\b\d{4} (.+?) \1 ([A-Z]{2,4}) ([MWLXA])\b/) || text.match(/\b\d{4} (.+?) ([A-Z]{2,4}) ([MWLXA])\b/);
    out.push({ raceId, iso, timeUnknown, discipline: m?.[1] || '', category: m?.[2] || '', gender: m?.[3] || '', cancelled: /title="Cancelled"/.test(chunk) });
  }
  return out;
}

const FIS_DISC_DE = [
  [/Super G/i, 'Super-G'], [/Giant Slalom/i, 'Riesenslalom'], [/Parallel/i, 'Parallel'], [/Slalom/i, 'Slalom'],
  [/Downhill Training/i, 'Abfahrtstraining'], [/Downhill/i, 'Abfahrt'], [/Alpine combined|Team Combined/i, 'Kombination'],
  [/Large Hill/i, 'Großschanze'], [/Normal Hill/i, 'Normalschanze'], [/Flying Hill|Ski Flying/i, 'Skifliegen'],
  [/Team Sprint/i, 'Teamsprint'], [/Sprint/i, 'Sprint'], [/Relay/i, 'Staffel'], [/Mass Start/i, 'Massenstart'],
  [/Pursuit/i, 'Verfolgung'], [/Gundersen/i, 'Gundersen'], [/Interval Start|Individual/i, 'Einzel'], [/Skiathlon/i, 'Skiathlon'],
];
function fisDiscipline(d) {
  const hit = FIS_DISC_DE.find(([re]) => re.test(d));
  const de = hit ? d.replace(hit[0], hit[1]) : d;
  return de.replace(/\bFree\b/, 'Freistil').replace(/\bClassic\b/, 'klassisch').replace(/Qualification/, 'Qualifikation')
    .replace(/^Individual (?=Großschanze|Normalschanze|Skifliegen)/, '').replace(/^Team (Großschanze|Normalschanze|Skifliegen)/, 'Team $1');
}

let fisLast = 0;
async function fisGet(url) {
  const wait = fisLast + 1500 - Date.now(); // höflich: max. ein Abruf pro 1,5 s
  if (wait > 0) await sleep(wait);
  fisLast = Date.now();
  const r = await fetch(url, { headers: { Accept: 'text/html', 'User-Agent': 'sport-tv-plan/1.0 (+https://github.com/Adto-05/sport-tv-plan)' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

async function fetchFis(league, from, to) {
  const sector = league.source.sector;
  const path = FIS_SECTOR_PATH[sector];
  const season = seasonStartYear(from + DAY) + 1; // FIS zählt die Saison 2026/27 als 2027
  const events = [];
  for (const cat of ['WC', 'WSC']) {
    const html = await fisGet(`https://www.fis-ski.com/DB/${path}/calendar-results.html?sectorcode=${sector}&seasoncode=${season}&categorycode=${cat}`);
    for (const e of parseFisCalendar(html)) if (e.end >= from && e.start <= to && !events.some((x) => x.id === e.id)) events.push({ ...e, cat });
  }
  const out = [];
  for (const e of events) {
    const html = await fisGet(`https://www.fis-ski.com/DB/general/event-details.html?sectorcode=${sector}&eventid=${e.id}&seasoncode=${season}`);
    for (const r of parseFisEvent(html)) {
      if (r.cancelled || r.category === 'TRA' || /Training/i.test(r.discipline)) continue;
      const iso = new Date(r.iso).toISOString();
      if (!inWindow(iso, from, to)) continue;
      const g = GENDER[r.gender] ? ` ${GENDER[r.gender]}` : '';
      out.push({
        id: `fis:${sector}:${r.raceId}`,
        league: league.id,
        sport: league.sport,
        title: `${e.place}: ${fisDiscipline(r.discipline) || league.name}${g}`,
        subtitle: e.cat === 'WSC' ? 'Weltmeisterschaft' : 'Weltcup',
        home: '',
        away: '',
        start: iso,
        status: Date.parse(iso) < Date.now() - 3 * 3600000 ? 'post' : 'pre',
        venue: [e.place, e.nation].filter(Boolean).join(', '),
        timeUnknown: r.timeUnknown || undefined,
        tv: [],
        src: 'fis',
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

// ---------------------------------------------------------------- EHF (Handball-EM)
// Offizielle Turnierseite (eurohandball.com) liefert den Spielplan als JSON.
function overlap(source, from, to) {
  const a = Math.max(from, Date.parse(source.from + 'T00:00:00Z') - DAY);
  const b = Math.min(to, Date.parse(source.to + 'T23:59:59Z') + DAY);
  return a <= b ? { a, b } : null;
}

export function normalizeEhf(league, m) {
  const iso = m?.venue?.date?.utc;
  if (!iso || !m.matchID) return null;
  const ph = (t) => t.replace(/^(\d+)\.\/([A-Z]) PR$/, '$1. Gruppe $2').replace(/^MR (\d+)\. ([IV]+)$/, '$1. Hauptrunde $2')
    .replace(/^W\.M(\d+)$/, 'Sieger Spiel $1').replace(/^L\.M(\d+)$/, 'Verlierer Spiel $1');
  const home = ph(m.homeTeam?.team?.fullName || m.homeTeam?.team?.name || '');
  const away = ph(m.guestTeam?.team?.fullName || m.guestTeam?.team?.name || '');
  let start = new Date(/Z|[+-]\d\d:?\d\d$/.test(iso) ? iso : iso + 'Z').toISOString();
  // Ohne feste Anwurfzeit liefert die EHF Mitternacht UTC: als "Zeit offen" markieren
  const noTime = m.venue?.hasTime === false || start.endsWith('T00:00:00.000Z');
  if (noTime) start = start.slice(0, 10) + 'T08:00:00.000Z';
  return {
    id: `ehf:${m.matchID}`,
    league: league.id,
    sport: league.sport,
    title: home && away ? `${home} – ${away}` : league.name,
    subtitle: [m.phase?.name, m.round?.name].filter(Boolean).join(' · '),
    home,
    away,
    start,
    status: m.isFinished ? 'post' : m.isLive ? 'in' : 'pre',
    venue: [m.venue?.place?.hallName, m.venue?.place?.cityName].filter(Boolean).join(', '),
    timeUnknown: noTime || undefined,
    tv: [],
    src: 'ehf',
  };
}

function ehfList(j) {
  return j?.matches || j?.items || j?.data?.matches || (Array.isArray(j) ? j : []);
}

async function fetchEhf(league, from, to) {
  const s = league.source;
  if (!overlap(s, from, to)) return [];
  const q = `contentId=${s.contentId}&competitionId=${encodeURIComponent(s.competitionId)}`;
  const seen = new Map();
  let j = await getJson(`${s.host}/umbraco/api/competitionmatchesapi/GetInitMatches?${q}`);
  for (let page = 0; page < 12; page++) {
    const list = ehfList(j);
    let added = 0;
    for (const m of list) if (m?.matchID && !seen.has(m.matchID)) { seen.set(m.matchID, m); added++; }
    if (!j?.hasFutureMatches || !added) break;
    const newest = [...seen.values()].sort((x, y) => Date.parse(y.venue?.date?.utc || 0) - Date.parse(x.venue?.date?.utc || 0))[0];
    await sleep(500);
    j = await getJson(`${s.host}/umbraco/api/competitionmatchesapi/GetMatches?${q}&matchId=${newest.matchID}&futureMatches=true`);
  }
  const out = [];
  for (const m of seen.values()) {
    const ev = normalizeEhf(league, m);
    if (ev && inWindow(ev.start, from, to)) out.push(ev);
  }
  return out;
}

// ---------------------------------------------------------------- IHF (Handball-WM)
// ihf.info hat keine offene Schnittstelle; die Tages-Spielpläne sind normale HTML-Seiten.
const stripTags = (h) => h.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, ' ').trim();

export function parseIhfDay(html, tzOffset = 1) {
  const out = [];
  const parts = html.split(/class="matchDetails/).slice(1);
  for (const p of parts) {
    const id = p.match(/data-ihf-competitions-match-id="(\d+)"/)?.[1];
    const dt = p.match(/<time[^>]*datetime="([^"]+)"/)?.[1];
    if (!id || !dt) continue;
    const teams = [...p.matchAll(/<a[^>]*class="black-color[^"]*"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => stripTags(m[1])).filter(Boolean);
    const group = p.match(/class="groupName[^"]*"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    const arena = p.match(/<p class="arena[^"]*"[^>]*>([\s\S]*?)<\/p>/)?.[1];
    // Die Seite schreibt Ortszeit mit "Z" dahinter: Versatz abziehen.
    const local = Date.parse(dt.replace(/Z$/, '') + 'Z');
    if (!Number.isFinite(local)) continue;
    out.push({ id, start: new Date(local - tzOffset * 3600000).toISOString(), home: teams[0] || '', away: teams[1] || '', group: group ? stripTags(group) : '', arena: arena ? stripTags(arena) : '' });
  }
  return out;
}

async function fetchIhf(league, from, to) {
  const s = league.source;
  const o = overlap(s, from, to);
  if (!o) return [];
  const out = [];
  const seen = new Set();
  for (let d = Date.parse(s.from + 'T00:00:00Z'); d <= Date.parse(s.to + 'T00:00:00Z'); d += DAY) {
    if (d < o.a - DAY || d > o.b) continue;
    const r = await fetch(`${s.base}/matches/${ymd(new Date(d))}`, { headers: { Accept: 'text/html', 'User-Agent': 'sport-tv-plan/1.0 (+https://github.com/Adto-05/sport-tv-plan)' } });
    if (r.status === 404) continue;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    for (const m of parseIhfDay(await r.text(), s.tzOffset ?? 1)) {
      if (seen.has(m.id) || !inWindow(m.start, from, to)) continue;
      seen.add(m.id);
      out.push({
        id: `ihf:${m.id}`,
        league: league.id,
        sport: league.sport,
        title: m.home && m.away ? `${m.home} – ${m.away}` : league.name,
        subtitle: m.group,
        home: m.home,
        away: m.away,
        start: m.start,
        status: Date.parse(m.start) < Date.now() - 2 * 3600000 ? 'post' : 'pre',
        venue: m.arena,
        tv: [],
        src: 'ihf',
      });
    }
    await sleep(1000);
  }
  return out;
}

// ---------------------------------------------------------------- Einstieg
const ADAPTERS = { espn: fetchEspn, jolpica: fetchJolpica, openliga: fetchOpenLiga, ibu: fetchIbu, fis: fetchFis, ehf: fetchEhf, ihf: fetchIhf };

// Holt die Termine eines einzelnen Wettbewerbs (nicht TheSportsDB, das läuft gesammelt).
export async function fetchLeague(leagueId, from, to) {
  const league = LEAGUE_BY_ID[leagueId];
  const fn = league && ADAPTERS[league.source.type];
  if (!fn) return null;
  return fn(league, from, to);
}

// Welche Quellen der Browser direkt abfragen darf (CORS erlaubt, getestet).
export const BROWSER_SOURCES = new Set(['espn', 'jolpica', 'ibu', 'openliga']);

export function defaultWindow(now = Date.now()) {
  return { from: now - DAY, to: now + 21 * DAY };
}
