// Überschreibt js/config.js nur, wenn GitHub-Variablen gesetzt sind.
// Sonst bleibt die im Repo gespeicherte js/config.js gültig (die Werte darin sind öffentlich gedacht).
import { writeFile } from 'node:fs/promises';
const { SUPABASE_URL, SUPABASE_ANON_KEY, VAPID_PUBLIC_KEY } = process.env;
if (!SUPABASE_URL && !SUPABASE_ANON_KEY && !VAPID_PUBLIC_KEY) {
  console.log('Keine GitHub-Variablen gesetzt, js/config.js aus dem Repo wird verwendet.');
  process.exit(0);
}
const { CONFIG } = await import('../js/config.js');
const cfg = {
  supabaseUrl: SUPABASE_URL || CONFIG.supabaseUrl,
  supabaseAnonKey: SUPABASE_ANON_KEY || CONFIG.supabaseAnonKey,
  vapidPublicKey: VAPID_PUBLIC_KEY || CONFIG.vapidPublicKey,
};
await writeFile(new URL('../js/config.js', import.meta.url), `export const CONFIG = ${JSON.stringify(cfg, null, 2)};\n`);
console.log('config.js geschrieben:', { supabaseUrl: cfg.supabaseUrl, anonKey: cfg.supabaseAnonKey ? 'gesetzt' : 'leer', vapid: cfg.vapidPublicKey ? 'gesetzt' : 'leer' });
