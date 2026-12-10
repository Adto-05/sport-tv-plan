// Läuft einmal morgens: schickt jedem Nutzer mit eingeschalteter Übersicht die heutigen Spiele seiner Favoriten.
import { readFileSync } from 'node:fs';
import { configured, usersWithPush, sendTo, berlinDay } from './push-lib.mjs';
import { digestFor } from './digest-core.mjs';

if (!configured) { console.log('Push ist noch nicht eingerichtet – nichts zu tun.'); process.exit(0); }

const now = Date.now();
const today = berlinDay(now);
const data = JSON.parse(readFileSync(new URL('../data/events.json', import.meta.url), 'utf8'));
const todays = data.events.filter((e) => berlinDay(Date.parse(e.start)) === today && e.status !== 'post');

const users = (await usersWithPush()).filter((u) => u.settings.digest);
let sent = 0;
for (const u of users) {
  const rows = digestFor(u.settings, todays);
  if (!rows.length) continue;
  const top = rows.slice(0, 6).sort((a, b) => a.e.start.localeCompare(b.e.start));
  const body = top.map((r) => r.line).join('\n') + (rows.length > 6 ? `\n… und ${rows.length - 6} weitere` : '');
  const watchable = rows.filter((r) => r.av === 'yes').length;
  sent += await sendTo(u.subs, { title: `Heute: ${rows.length} Termin${rows.length === 1 ? '' : 'e'} deiner Favoriten${watchable ? ` (${watchable} bei deinen Sendern)` : ''}`, body, tag: `digest-${today}`, url: './' }, 6 * 3600);
}
console.log(`Übersicht: ${users.length} Nutzer mit Übersicht, ${sent} Nachricht(en) gesendet.`);
