// Speichert Einstellungen und Erinnerungen: in Supabase (mit Konto) oder lokal im Browser.
import { CONFIG } from './config.js';
import { defaultServices } from '../shared/services.js';

export const DEFAULT_SETTINGS = {
  favSports: [],
  favLeagues: [],
  services: defaultServices(),
  countries: ['DE', 'AT', 'CH', 'US'],
  leadMinutes: 15,
  scope: 'favs', // favs | all
  onlyAvailable: false,
  onlyFree: false,
  theme: 'dark', // dark | light | auto
  fontScale: 1,
  digest: false, // morgendliche Übersicht per Push
  favTeams: [], // Lieblingsteams für Tor-/Endstand-Push
  goalPush: true,
};

export const cloudEnabled = !!(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);

let sb = null;
async function client() {
  if (!cloudEnabled) return null;
  if (!sb) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return sb;
}

const LS = {
  get(k, d) {
    try { const v = localStorage.getItem('stp:' + k); return v ? JSON.parse(v) : d; } catch { return d; }
  },
  set(k, v) { localStorage.setItem('stp:' + k, JSON.stringify(v)); },
};

function withDefaults(s) {
  return { ...DEFAULT_SETTINGS, ...(s || {}) };
}

function germanError(err) {
  const m = String(err?.message || err || '');
  if (/Invalid login credentials/i.test(m)) return 'E-Mail oder Passwort falsch.';
  if (/Email not confirmed/i.test(m)) return 'Bitte bestätige zuerst deine E-Mail (Link im Postfach).';
  if (/already registered|already exists/i.test(m)) return 'Für diese E-Mail gibt es schon ein Konto. Bitte anmelden.';
  if (/Password should be at least/i.test(m)) return 'Das Passwort muss mindestens 6 Zeichen haben.';
  if (/email rate limit/i.test(m)) return 'Der kostenlose Mail-Versand der App ist gerade ausgelastet (nur 2 Bestätigungs-Mails pro Stunde für alle zusammen). Das liegt nicht an dir. Bitte in einer Stunde noch einmal versuchen oder dem App-Betreiber Bescheid geben.';
  if (/rate limit|too many/i.test(m)) return 'Zu viele Anfragen kurz hintereinander. Bitte in ein paar Minuten noch einmal.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Keine Verbindung zum Server. Bist du online?';
  return m || 'Unbekannter Fehler';
}

export const store = {
  user: null,

  async init(onEvent = () => {}) {
    if (!cloudEnabled) { this.user = { id: 'local', email: null, local: true }; return this.user; }
    const c = await client();
    const { data } = await c.auth.getSession();
    this.user = data.session?.user || null;
    c.auth.onAuthStateChange((event, session) => {
      this.user = session?.user || null;
      onEvent(event);
    });
    return this.user;
  },

  async signUp(email, password, name) {
    const c = await client();
    const { data, error } = await c.auth.signUp({
      email, password,
      options: { data: { display_name: name }, emailRedirectTo: location.origin + location.pathname },
    });
    if (error) throw new Error(germanError(error));
    this.user = data.session?.user || null;
    return { needsConfirm: !data.session };
  },

  async signIn(email, password) {
    const c = await client();
    const { data, error } = await c.auth.signInWithPassword({ email, password });
    if (error) throw new Error(germanError(error));
    this.user = data.user;
  },

  async resetPassword(email) {
    const c = await client();
    const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) throw new Error(germanError(error));
  },

  async updatePassword(password) {
    const c = await client();
    const { error } = await c.auth.updateUser({ password });
    if (error) throw new Error(germanError(error));
  },

  async signOut() {
    if (!cloudEnabled) return;
    const c = await client();
    await c.auth.signOut();
    this.user = null;
  },

  async loadSettings() {
    if (!cloudEnabled) return withDefaults(LS.get('settings'));
    const c = await client();
    const { data, error } = await c.from('profiles').select('settings').eq('id', this.user.id).maybeSingle();
    if (error) throw new Error(germanError(error));
    if (!data) {
      const s = withDefaults(LS.get('settings:' + this.user.id));
      await this.saveSettings(s);
      return s;
    }
    return withDefaults(data.settings);
  },

  async saveSettings(settings) {
    if (!cloudEnabled) { LS.set('settings', settings); return; }
    LS.set('settings:' + this.user.id, settings);
    const c = await client();
    const { error } = await c.from('profiles').upsert({
      id: this.user.id,
      display_name: this.user.user_metadata?.display_name || null,
      settings,
      updated_at: new Date().toISOString(),
    });
    if (error) throw new Error(germanError(error));
  },

  async listReminders() {
    if (!cloudEnabled) return LS.get('reminders', []);
    const c = await client();
    const { data, error } = await c.from('reminders').select('event_id,title,start_at,info,lead_minutes,sent_at').gte('start_at', new Date(Date.now() - 86400000).toISOString());
    if (error) throw new Error(germanError(error));
    return data || [];
  },

  async addReminder(r) {
    if (!cloudEnabled) {
      const list = LS.get('reminders', []).filter((x) => x.event_id !== r.event_id);
      list.push(r);
      LS.set('reminders', list);
      return;
    }
    const c = await client();
    const { error } = await c.from('reminders').upsert({ ...r, user_id: this.user.id, sent_at: null });
    if (error) throw new Error(germanError(error));
  },

  async removeReminder(eventId) {
    if (!cloudEnabled) { LS.set('reminders', LS.get('reminders', []).filter((x) => x.event_id !== eventId)); return; }
    const c = await client();
    const { error } = await c.from('reminders').delete().eq('user_id', this.user.id).eq('event_id', eventId);
    if (error) throw new Error(germanError(error));
  },

  async savePushSubscription(sub) {
    if (!cloudEnabled) return;
    const j = sub.toJSON();
    const c = await client();
    // Gerät evtl. vorher von anderem Konto genutzt: eigene alte Zeile ersetzen
    const { error } = await c.from('push_subscriptions').upsert({ endpoint: j.endpoint, user_id: this.user.id, p256dh: j.keys.p256dh, auth: j.keys.auth });
    if (error) throw new Error(germanError(error));
  },

  async removePushSubscription(endpoint) {
    if (!cloudEnabled) return;
    const c = await client();
    await c.from('push_subscriptions').delete().eq('endpoint', endpoint);
  },

  // ---------------------------------------------- Gruppen ("wer schaut was")
  // groupsReady: false, wenn die Tabellen in Supabase noch fehlen (supabase/groups.sql nicht ausgeführt)
  async listGroups() {
    if (!cloudEnabled) return { ready: false, groups: [] };
    const c = await client();
    const { data, error } = await c.from('group_members').select('group_id, user_id, display_name, groups(id, name, code, created_by)');
    if (error) {
      if (/relation|does not exist|schema cache|404/i.test(error.message + error.code)) return { ready: false, groups: [] };
      throw new Error(germanError(error));
    }
    const byId = new Map();
    for (const r of data || []) {
      if (!r.groups) continue;
      const g = byId.get(r.group_id) || { ...r.groups, members: [] };
      g.members.push({ user_id: r.user_id, name: r.display_name || 'Unbekannt' });
      byId.set(r.group_id, g);
    }
    return { ready: true, groups: [...byId.values()] };
  },

  displayName() {
    return this.user?.user_metadata?.display_name || (this.user?.email || '').split('@')[0] || 'Ich';
  },

  async createGroup(name) {
    const c = await client();
    const { data, error } = await c.rpc('create_group', { p_name: name, p_display: this.displayName() });
    if (error) throw new Error(germanError(error));
    return data;
  },

  async joinGroup(code) {
    const c = await client();
    const { data, error } = await c.rpc('join_group', { p_code: code, p_display: this.displayName() });
    if (error) throw new Error(/nicht gefunden/.test(error.message) ? 'Keine Gruppe mit diesem Code gefunden.' : germanError(error));
    return data;
  },

  async leaveGroup(groupId) {
    const c = await client();
    const { error } = await c.from('group_members').delete().eq('group_id', groupId).eq('user_id', this.user.id);
    if (error) throw new Error(germanError(error));
  },

  async listWatching() {
    if (!cloudEnabled) return [];
    const c = await client();
    const { data, error } = await c.from('watching').select('user_id,event_id,title,start_at').gte('start_at', new Date(Date.now() - 6 * 3600000).toISOString());
    if (error) return [];
    return data || [];
  },

  async setWatching(ev, on) {
    const c = await client();
    const q = on
      ? c.from('watching').insert({ user_id: this.user.id, event_id: ev.id, title: ev.title, start_at: ev.start })
      : c.from('watching').delete().eq('user_id', this.user.id).eq('event_id', ev.id);
    const { error } = await q;
    if (error && error.code !== '23505') throw new Error(germanError(error)); // 23505 = schon eingetragen
  },
};
