// Läuft alle ~10 Minuten (GitHub Actions): verschickt fällige Erinnerungen als Push-Nachricht.
import webpush from 'web-push';

import { CONFIG } from '../js/config.js';

const { SUPABASE_SERVICE_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
const SUPABASE_URL = process.env.SUPABASE_URL || CONFIG.supabaseUrl;
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || CONFIG.vapidPublicKey;
if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
  console.log('Push ist noch nicht eingerichtet (Secrets fehlen) – nichts zu tun.');
  process.exit(0);
}
webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:sport-tv-plan@example.invalid', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const base = SUPABASE_URL.replace(/\/$/, '') + '/rest/v1';
const headers = { apikey: SUPABASE_SERVICE_KEY, 'Content-Type': 'application/json' };
if (!SUPABASE_SERVICE_KEY.startsWith('sb_')) headers.Authorization = `Bearer ${SUPABASE_SERVICE_KEY}`;

async function api(path, opts = {}) {
  const r = await fetch(base + path, { ...opts, headers: { ...headers, ...(opts.headers || {}) } });
  if (!r.ok) throw new Error(`${opts.method || 'GET'} ${path}: HTTP ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const now = Date.now();
const iso = (ms) => new Date(ms).toISOString();

// Alte Erinnerungen aufräumen (älter als 2 Tage)
await api(`/reminders?start_at=lt.${iso(now - 2 * 86400000)}`, { method: 'DELETE' });

const candidates = await api(`/reminders?select=*&sent_at=is.null&start_at=gte.${iso(now - 30 * 60000)}&start_at=lte.${iso(now + 6 * 3600000)}`);
// Fällig, wenn (Beginn - Vorlaufzeit) innerhalb der nächsten 5 Minuten liegt oder schon vorbei ist
const due = candidates.filter((r) => Date.parse(r.start_at) - (r.lead_minutes ?? 15) * 60000 <= now + 5 * 60000);
console.log(`${candidates.length} offene Erinnerungen, ${due.length} fällig.`);
if (!due.length) process.exit(0);

const userIds = [...new Set(due.map((r) => r.user_id))];
const subs = await api(`/push_subscriptions?select=*&user_id=in.(${userIds.join(',')})`);

const fmt = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
for (const r of due) {
  const mins = Math.round((Date.parse(r.start_at) - now) / 60000);
  const when = mins > 0 ? `in ${mins} Min. (${fmt.format(new Date(r.start_at))} Uhr)` : `läuft seit ${fmt.format(new Date(r.start_at))} Uhr`;
  const body = /Uhrzeit noch offen/.test(r.info || '') ? `Heute · ${r.info}` : `Beginnt ${when}${r.info ? ' · ' + r.info : ''}`;
  const payload = JSON.stringify({ title: r.title, body, tag: r.event_id, url: './' });
  const mine = subs.filter((s) => s.user_id === r.user_id);
  for (const s of mine) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 3600 });
      console.log(`Gesendet: ${r.title}`);
    } catch (err) {
      console.log(`Fehler beim Senden (${err.statusCode || ''}): ${err.message}`);
      if (err.statusCode === 404 || err.statusCode === 410) {
        await api(`/push_subscriptions?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'DELETE' });
      }
    }
  }
  await api(`/reminders?user_id=eq.${r.user_id}&event_id=eq.${encodeURIComponent(r.event_id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ sent_at: iso(now) }),
  });
}
