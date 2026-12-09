// Täglicher Lauf (GitHub Actions): holt alle Termine und schreibt data/events.json
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { LEAGUES } from '../shared/catalog.js';
import { fetchLeague, fetchTsdbAll, defaultWindow } from '../shared/sources.js';

const OUT = new URL('../data/events.json', import.meta.url);
const { from, to } = defaultWindow();
const skipTsdb = process.argv.includes('--no-tsdb');

let previous = { events: [] };
try { previous = JSON.parse(await readFile(OUT, 'utf8')); } catch {}

const status = {};
const events = [];
const queue = LEAGUES.filter((l) => !['tsdb', 'none'].includes(l.source.type));

async function worker() {
  while (queue.length) {
    const l = queue.shift();
    try {
      const evs = await fetchLeague(l.id, from, to);
      events.push(...evs);
      status[l.id] = { ok: true, count: evs.length };
      console.log(`OK   ${l.id.padEnd(14)} ${evs.length}`);
    } catch (err) {
      // Bei Fehler alte Daten dieses Wettbewerbs behalten
      const old = (previous.events || []).filter((e) => e.league === l.id && Date.parse(e.start) >= from);
      events.push(...old);
      status[l.id] = { ok: false, count: old.length, error: String(err.message || err), stale: true };
      console.log(`FAIL ${l.id.padEnd(14)} ${err.message} (behalte ${old.length} alte Termine)`);
    }
  }
}
await Promise.all([worker(), worker(), worker(), worker()]);

if (!skipTsdb) {
  const t = await fetchTsdbAll(from, to, { log: console.log });
  events.push(...t.events);
  Object.assign(status, t.status);
  for (const [id, s] of Object.entries(t.status)) console.log(`${s.ok ? 'OK  ' : 'FAIL'} ${id.padEnd(14)} ${s.count} (TheSportsDB)`);
}
for (const l of LEAGUES.filter((x) => x.source.type === 'none')) status[l.id] = { ok: false, count: 0, error: 'Keine kostenlose Datenquelle', none: true };

const byId = new Map();
for (const e of events) byId.set(e.id, e);
const all = [...byId.values()].sort((a, b) => a.start.localeCompare(b.start));

await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), from: new Date(from).toISOString(), to: new Date(to).toISOString(), status, events: all }));
console.log(`\n${all.length} Termine gespeichert.`);
