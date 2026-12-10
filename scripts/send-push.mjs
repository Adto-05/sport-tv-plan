// Läuft alle ~10 Minuten (GitHub Actions): fällige Erinnerungen und Tor-/Endstand-Nachrichten für Lieblingsteams.
import { configured, api, iso, sendTo, berlinTime } from './push-lib.mjs';
import { goalPush } from './goal-push.mjs';

if (!configured) {
  console.log('Push ist noch nicht eingerichtet (Secrets fehlen) – nichts zu tun.');
  process.exit(0);
}

const now = Date.now();

async function reminders() {
  // Alte Erinnerungen aufräumen (älter als 2 Tage)
  await api(`/reminders?start_at=lt.${iso(now - 2 * 86400000)}`, { method: 'DELETE' });
  const candidates = await api(`/reminders?select=*&sent_at=is.null&start_at=gte.${iso(now - 30 * 60000)}&start_at=lte.${iso(now + 6 * 3600000)}`);
  // Fällig, wenn (Beginn - Vorlaufzeit) innerhalb der nächsten 5 Minuten liegt oder schon vorbei ist
  const due = candidates.filter((r) => Date.parse(r.start_at) - (r.lead_minutes ?? 15) * 60000 <= now + 5 * 60000);
  console.log(`${candidates.length} offene Erinnerungen, ${due.length} fällig.`);
  if (!due.length) return;
  const userIds = [...new Set(due.map((r) => r.user_id))];
  const subs = await api(`/push_subscriptions?select=*&user_id=in.(${userIds.join(',')})`);
  for (const r of due) {
    const mins = Math.round((Date.parse(r.start_at) - now) / 60000);
    const when = mins > 0 ? `in ${mins} Min. (${berlinTime.format(new Date(r.start_at))} Uhr)` : `läuft seit ${berlinTime.format(new Date(r.start_at))} Uhr`;
    const body = /Uhrzeit noch offen/.test(r.info || '') ? `Heute · ${r.info}` : `Beginnt ${when}${r.info ? ' · ' + r.info : ''}`;
    const n = await sendTo(subs.filter((s) => s.user_id === r.user_id), { title: r.title, body, tag: r.event_id, url: './' });
    console.log(`Erinnerung „${r.title}“ an ${n} Gerät(e) gesendet.`);
    await api(`/reminders?user_id=eq.${r.user_id}&event_id=eq.${encodeURIComponent(r.event_id)}`, { method: 'PATCH', body: JSON.stringify({ sent_at: iso(now) }) });
  }
}

let failed = false;
try { await reminders(); } catch (e) { failed = true; console.log('Erinnerungen: ' + e.message); }
try { await goalPush(now); } catch (e) { failed = true; console.log('Tor-Push: ' + e.message); }
if (failed) process.exit(1);
