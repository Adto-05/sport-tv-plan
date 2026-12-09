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
