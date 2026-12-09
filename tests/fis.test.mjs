import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFisCalendar, parseFisEvent, parseFisDateRange } from '../shared/sources.js';

test('FIS-Datumsbereiche', () => {
  assert.equal(new Date(parseFisDateRange('12-13 Dec 2026').start).toISOString().slice(0, 10), '2026-12-12');
  assert.equal(new Date(parseFisDateRange('30 Dec-01 Jan 2027').start).toISOString().slice(0, 10), '2026-12-30');
  assert.equal(new Date(parseFisDateRange('30 Dec-01 Jan 2027').end).toISOString().slice(0, 10), '2027-01-01');
  assert.equal(parseFisDateRange('Val d Isere'), null);
});

test('FIS-Kalenderzeile', () => {
  const html = `<div class="table-row reset-padding" id="62811"><a href="https://www.fis-ski.com/DB/general/event-details.html?sectorcode=AL&amp;eventid=62811&amp;seasoncode=2027"><span>D</span><span>P</span></a>
    <a href="x">09-13 Dec 2026 <span>live</span></a><a href="x"><div>09-13 Dec 2026</div></a><a href="x"><div>Beaver Creek</div><div>live</div></a><a><div>USA</div></a></div>`;
  const [e] = parseFisCalendar(html);
  assert.equal(e.id, '62811');
  assert.equal(e.place, 'Beaver Creek');
  assert.equal(e.nation, 'USA');
});

test('FIS-Rennzeile', () => {
  const html = `<div class="table-row reset-padding "><a href="https://www.fis-ski.com/DB/general/results.html?sectorcode=AL&amp;raceid=131706">
    <span class="status__item" title="No results available">D</span></a><div class="timezone-date" data-iso-date="2026-12-12T10:00:00+01:00">12 Dec</div>
    <div class="timezone-time" data-iso-date="2026-12-12T10:00:00+01:00">10:00</div><div>0012</div><div>Giant Slalom</div><div>Giant Slalom</div><div>WC</div><div>M</div><div>WC</div><div>M</div></div>`;
  const [r] = parseFisEvent(html);
  assert.equal(r.raceId, '131706');
  assert.equal(r.iso, '2026-12-12T10:00:00+01:00');
  assert.equal(r.discipline, 'Giant Slalom');
  assert.equal(r.category, 'WC');
  assert.equal(r.gender, 'M');
});
