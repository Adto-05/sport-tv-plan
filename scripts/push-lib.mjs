// Gemeinsame Helfer für die Push-Skripte (Supabase-REST mit Service-Key, Web-Push)
import webpush from 'web-push';
import { CONFIG } from '../js/config.js';

const { SUPABASE_SERVICE_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
const SUPABASE_URL = process.env.SUPABASE_URL || CONFIG.supabaseUrl;
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || CONFIG.vapidPublicKey;

export const configured = !!(SUPABASE_URL && SUPABASE_SERVICE_KEY && VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
if (configured) webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:sport-tv-plan@example.invalid', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const base = (SUPABASE_URL || '').replace(/\/$/, '') + '/rest/v1';
const headers = { apikey: SUPABASE_SERVICE_KEY, 'Content-Type': 'application/json' };
if (SUPABASE_SERVICE_KEY && !SUPABASE_SERVICE_KEY.startsWith('sb_')) headers.Authorization = `Bearer ${SUPABASE_SERVICE_KEY}`;

export async function api(path, opts = {}) {
  const r = await fetch(base + path, { ...opts, headers: { ...headers, ...(opts.headers || {}) } });
  if (!r.ok) throw new Error(`${opts.method || 'GET'} ${path}: HTTP ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

export const iso = (ms) => new Date(ms).toISOString();

// Schickt eine Nachricht an alle Geräte der Liste; entfernt abgelaufene Abos.
export async function sendTo(subs, payload, ttl = 3600) {
  let n = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: ttl });
      n++;
    } catch (err) {
      console.log(`Fehler beim Senden (${err.statusCode || ''}): ${err.message}`);
      if (err.statusCode === 404 || err.statusCode === 410) await api(`/push_subscriptions?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'DELETE' });
    }
  }
  return n;
}

export async function usersWithPush() {
  const subs = await api('/push_subscriptions?select=*');
  const ids = [...new Set(subs.map((s) => s.user_id))];
  const profiles = ids.length ? await api(`/profiles?select=id,settings&id=in.(${ids.join(',')})`) : [];
  return profiles.map((p) => ({ id: p.id, settings: p.settings || {}, subs: subs.filter((s) => s.user_id === p.id) }));
}

export const berlinTime = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });
export const berlinDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
