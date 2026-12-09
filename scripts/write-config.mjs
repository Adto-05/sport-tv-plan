// Schreibt js/config.js aus den GitHub-Variablen (keine Geheimnisse: diese Werte sind öffentlich gedacht).
import { writeFile } from 'node:fs/promises';
const cfg = {
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || '',
};
await writeFile(new URL('../js/config.js', import.meta.url), `export const CONFIG = ${JSON.stringify(cfg, null, 2)};\n`);
console.log('config.js geschrieben:', { supabaseUrl: cfg.supabaseUrl, anonKey: cfg.supabaseAnonKey ? 'gesetzt' : 'leer', vapid: cfg.vapidPublicKey ? 'gesetzt' : 'leer' });
