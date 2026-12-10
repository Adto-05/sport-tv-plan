// Tor- und Endstand-Nachrichten für Lieblingsteams.
// Merkt sich den letzten bekannten Stand in .state/goals.json (wird zwischen den Läufen im GitHub-Cache gehalten).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { usersWithPush, sendTo } from './push-lib.mjs';
import { fetchLeagueLive, LIVE_SOURCES } from '../shared/sources.js';
import { LEAGUE_BY_ID } from '../shared/catalog.js';
import { isFavTeamIn } from '../shared/teams.js';

const STATE = '.state/goals.json';

function loadState() {
  try { return JSON.parse(readFileSync(STATE, 'utf8')); } catch { return {}; }
}

export async function goalPush(now = Date.now()) {
  const users = (await usersWithPush()).filter((u) => u.settings.goalPush !== false && u.settings.favTeams?.length);
  if (!users.length) { console.log('Tor-Push: keine Nutzer mit Lieblingsteams.'); return; }
  const allTeams = users.flatMap((u) => u.settings.favTeams);
  const data = JSON.parse(readFileSync(new URL('../data/events.json', import.meta.url), 'utf8'));
  // Ligen mit laufenden/gerade beendeten Spielen der Lieblingsteams
  const leagues = new Set();
  for (const ev of data.events) {
    const t = Date.parse(ev.start);
    if (t > now + 10 * 60000 || t < now - 5 * 3600000) continue;
    if (!LIVE_SOURCES.has(LEAGUE_BY_ID[ev.league]?.source.type)) continue;
    if (isFavTeamIn(allTeams, ev.home) || isFavTeamIn(allTeams, ev.away)) leagues.add(ev.league);
  }
  const state = loadState();
  const next = {};
  for (const [k, v] of Object.entries(state)) if (now - (v.seen || 0) < 12 * 3600000) next[k] = v; // alte Einträge vergessen
  let sent = 0;
  for (const id of leagues) {
    let evs = [];
    try { evs = (await fetchLeagueLive(id, now)) || []; } catch (e) { console.log(`Tor-Push ${id}: ${e.message}`); continue; }
    for (const ev of evs) {
      if (ev.status === 'pre' || !ev.score) continue;
      const fans = users.filter((u) => isFavTeamIn(u.settings.favTeams, ev.home) || isFavTeamIn(u.settings.favTeams, ev.away));
      if (!fans.length) continue;
      const prev = state[ev.id];
      const cur = { h: ev.score.h, a: ev.score.a, status: ev.status, seen: now };
      next[ev.id] = cur;
      if (!prev) continue; // erstes Mal gesehen: nur merken, sonst kämen beim ersten Lauf alte Tore
      const line = `${ev.home} ${ev.score.h}:${ev.score.a} ${ev.away}`;
      const msgs = [];
      if (prev.h !== cur.h || prev.a !== cur.a) {
        const icon = LEAGUE_BY_ID[ev.league]?.sport === 'fussball' ? '⚽ Tor!' : '🔔 Spielstand';
        msgs.push({ title: `${icon} ${line}`, body: `${LEAGUE_BY_ID[ev.league]?.name || ''}${ev.clock && ev.clock !== 'läuft' ? ' · ' + ev.clock : ''}` });
      }
      if (prev.status !== 'post' && cur.status === 'post') msgs.push({ title: `🏁 Endstand: ${line}`, body: LEAGUE_BY_ID[ev.league]?.name || '' });
      for (const m of msgs) {
        for (const u of fans) sent += await sendTo(u.subs, { ...m, tag: `${ev.id}:${cur.h}:${cur.a}:${cur.status}`, url: './' }, 1800);
      }
    }
  }
  mkdirSync('.state', { recursive: true });
  writeFileSync(STATE, JSON.stringify(next));
  console.log(`Tor-Push: ${leagues.size} Liga(en) geprüft, ${sent} Nachricht(en) gesendet.`);
}
