import test from 'node:test';
import assert from 'node:assert/strict';
import { rightsFor, berlinParts, RIGHTS } from '../shared/rights.js';
import { broadcastsFor, availability } from '../shared/broadcast.js';
import { matchService, SERVICE_BY_ID } from '../shared/services.js';
import { LEAGUE_BY_ID, LEAGUES, SPORT_BY_ID } from '../shared/catalog.js';
import { normalizeEspn } from '../shared/sources.js';

const ev = (league, start, title = 'A – B') => ({ id: 'x', league, sport: 'fussball', title, start, tv: [] });
const svcs = (e) => rightsFor(e).map((r) => r.svc + (r.partial ? '?' : '')).sort();

test('Berliner Zeit inkl. Winterzeit', () => {
  assert.deepEqual(berlinParts('2026-12-12T14:30:00Z'), { dow: 6, time: '15:30', date: '2026-12-12' });
  assert.deepEqual(berlinParts('2026-08-29T13:30:00Z'), { dow: 6, time: '15:30', date: '2026-08-29' });
});

test('Bundesliga-Sendeplätze', () => {
  assert.deepEqual(svcs(ev('ger1', '2026-12-11T19:30:00Z')), ['sat1?', 'sky']); // Fr 20:30
  assert.deepEqual(svcs(ev('ger1', '2026-12-12T14:30:00Z')), ['dazn', 'rtl?', 'sky']); // Sa 15:30
  assert.deepEqual(svcs(ev('ger1', '2026-12-12T17:30:00Z')), ['rtl?', 'sky']); // Sa 18:30
  assert.deepEqual(svcs(ev('ger1', '2026-12-13T16:30:00Z')), ['dazn']); // So 17:30
});

test('Champions League: Dienstag Prime teilweise, Mittwoch DAZN', () => {
  assert.deepEqual(svcs(ev('ucl', '2026-12-08T20:00:00Z')), ['dazn?', 'prime?']);
  assert.deepEqual(svcs(ev('ucl', '2026-12-09T20:00:00Z')), ['dazn']);
  assert.ok(svcs(ev('ucl', '2027-06-05T19:00:00Z')).includes('zdf'));
});

test('Tennis: Wimbledon bei Prime, sonst Sky', () => {
  assert.deepEqual(svcs({ ...ev('atp', '2027-07-01T10:00:00Z'), title: 'Wimbledon' }), ['prime']);
  assert.deepEqual(svcs({ ...ev('atp', '2027-03-10T10:00:00Z'), title: 'BNP Paribas Open' }), ['sky']);
});

test('Verfügbarkeit', () => {
  const bcs = broadcastsFor(ev('ger1', '2026-12-12T14:30:00Z'));
  assert.equal(availability(bcs, ['dazn']), 'yes');
  assert.equal(availability(bcs, ['rtl']), 'maybe');
  assert.equal(availability(bcs, ['prime']), 'no');
  assert.equal(availability([], ['prime']), 'unknown');
  // Eurosport ist in DAZN enthalten
  const bi = broadcastsFor({ ...ev('biathlon', '2026-12-12T10:00:00Z'), sport: 'wintersport' });
  assert.equal(availability(bi, ['dazn']), 'yes');
});

test('US-Sender aus ESPN zuordnen', () => {
  assert.equal(matchService('Paramount+', 'US'), 'us_paramount');
  assert.equal(matchService('Prime Video', 'US'), 'us_prime');
  assert.equal(matchService('ESPN+', 'US'), 'us_espn');
  assert.equal(matchService('Prime Video', 'DE'), 'prime');
});

test('Katalog und Rechte passen zusammen', () => {
  for (const l of LEAGUES) assert.ok(SPORT_BY_ID[l.sport], l.id);
  for (const [id, r] of Object.entries(RIGHTS)) {
    assert.ok(LEAGUE_BY_ID[id], 'Rechte für unbekannten Wettbewerb ' + id);
    for (const e of r.entries) assert.ok(SERVICE_BY_ID[e.svc], `${id}: unbekannter Dienst ${e.svc}`);
  }
  assert.equal(new Set(LEAGUES.map((l) => l.id)).size, LEAGUES.length);
});

test('ESPN-Event normalisieren', () => {
  const e = normalizeEspn(LEAGUE_BY_ID.nfl, {
    id: '1', date: '2026-12-11T01:15Z', name: 'Minnesota Vikings at New England Patriots',
    status: { type: { state: 'pre' } },
    competitions: [{ competitors: [{ homeAway: 'home', team: { displayName: 'New England Patriots' } }, { homeAway: 'away', team: { displayName: 'Minnesota Vikings' } }],
      broadcasts: [{ market: 'national', names: ['Prime Video'] }, { market: 'home', names: ['WBZ'] }], venue: { fullName: 'Gillette Stadium' } }],
  });
  assert.equal(e.title, 'New England Patriots – Minnesota Vikings');
  assert.deepEqual(e.tv, [{ c: 'US', n: 'Prime Video' }]);
  assert.equal(e.start, '2026-12-11T01:15:00.000Z');
});

test('IHF-Tagesseite lesen (Ortszeit -> UTC)', async () => {
  const { parseIhfDay } = await import('../shared/sources.js');
  const html = `<div class="matchDetails x" data-ihf-competitions-match-id="123"><div class="groupName">Group A</div>
  <p class="arena small">LANXESS arena, Köln</p><a class="black-color" href="#">Germany</a><a class="black-color" href="#">Poland</a>
  <time datetime="2027-01-13T18:00:00Z">18:00</time></div>`;
  const [m] = parseIhfDay(html, 1);
  assert.equal(m.id, '123');
  assert.equal(m.start, '2027-01-13T17:00:00.000Z');
  assert.equal(m.home, 'Germany');
  assert.equal(m.away, 'Poland');
  assert.equal(m.group, 'Group A');
});

test('EHF-Spiel normalisieren und Rechte für Deutschland-Spiel', async () => {
  const { normalizeEhf } = await import('../shared/sources.js');
  const { rightsFor } = await import('../shared/rights.js');
  const ev = normalizeEhf(LEAGUE_BY_ID.hemw26, { matchID: 9, venue: { date: { utc: '2026-12-10T17:00:00Z' }, hasTime: true, place: { cityName: 'Basel' } },
    homeTeam: { team: { fullName: 'Germany' } }, guestTeam: { team: { fullName: 'Norway' } }, phase: { name: 'Main Round' } });
  assert.equal(ev.title, 'Germany – Norway');
  const svcs = rightsFor(ev).map((r) => r.svc);
  assert.ok(svcs.includes('ard') && svcs.includes('dyn') && svcs.includes('prosieben'));
});

test('Live-Stand aus OpenLigaDB und ESPN', async () => {
  const { openLigaScore, normalizeEspn } = await import('../shared/sources.js');
  const now = Date.parse('2026-12-12T15:10:00Z');
  const m = { matchIsFinished: false, matchResults: [{ resultTypeID: 1, resultOrderID: 1, pointsTeam1: 1, pointsTeam2: 0 }], goals: [{ scoreTeam1: 1, scoreTeam2: 0 }, { scoreTeam1: 1, scoreTeam2: 1 }, { scoreTeam1: 2, scoreTeam2: 1 }] };
  assert.deepEqual(openLigaScore(m, '2026-12-12T14:30:00Z', now), { status: 'in', score: { h: '2', a: '1' }, clock: 'läuft' });
  assert.deepEqual(openLigaScore({ matchIsFinished: false }, '2026-12-12T17:30:00Z', now), { status: 'pre' });
  const e = normalizeEspn(LEAGUE_BY_ID.ucl, { id: '5', date: '2026-12-09T17:45Z', status: { type: { state: 'in', shortDetail: "20'" } },
    competitions: [{ competitors: [{ homeAway: 'home', score: '0', team: { displayName: 'Real Betis' } }, { homeAway: 'away', score: '1', team: { displayName: 'Como' } }] }] });
  assert.deepEqual(e.score, { h: '0', a: '1' });
  assert.equal(e.clock, "20'");
});

test('Ticker: ESPN-Fußball und OpenLigaDB', async () => {
  globalThis.window ??= undefined;
  const { espnTickerItems, oldbTickerItems } = await import('../js/ticker.js');
  const items = espnTickerItems({ sport: 'fussball' }, { keyEvents: [
    { type: { type: 'kickoff' }, clock: { displayValue: '' } },
    { type: { type: 'goal' }, clock: { displayValue: "12'" }, participants: [{ athlete: { displayName: 'Kane' } }], team: { displayName: 'Bayern' } },
  ] });
  assert.equal(items[0].text, 'Tor: Kane (Bayern)');
  assert.equal(items[1].text, 'Anpfiff');
  const o = oldbTickerItems({ goals: [{ matchMinute: 30, goalGetterName: 'Müller', scoreTeam1: 1, scoreTeam2: 0 }] });
  assert.equal(o[0].score, '1:0');
});

test('Morgen-Übersicht und Teamnamen', async () => {
  const { digestFor } = await import('../scripts/digest-core.mjs');
  const { sameTeam } = await import('../shared/teams.js');
  assert.ok(sameTeam('Borussia Dortmund', 'Dortmund'));
  assert.ok(!sameTeam('Bayern München', 'Borussia Dortmund'));
  const evs = [
    { id: 'a', league: 'ucl', sport: 'fussball', title: 'Borussia Dortmund – Inter', home: 'Borussia Dortmund', away: 'Inter', start: '2026-12-09T20:00:00Z', tv: [] },
    { id: 'b', league: 'nba', sport: 'basketball', title: 'Lakers – Celtics', home: 'Lakers', away: 'Celtics', start: '2026-12-09T01:00:00Z', tv: [] },
  ];
  const rows = digestFor({ favLeagues: ['nba'], favTeams: ['Dortmund'], services: ['dazn'], countries: ['DE'] }, evs);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].e.id, 'a');
  assert.match(rows[0].line, /21:00 Borussia Dortmund – Inter · DAZN/);
});
