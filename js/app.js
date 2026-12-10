import { CONFIG } from './config.js';
import { store, cloudEnabled, DEFAULT_SETTINGS } from './store.js';
import { SPORTS, LEAGUES, SPORT_BY_ID, LEAGUE_BY_ID, SOURCE_LABEL } from '../shared/catalog.js';
import { SERVICES, COUNTRIES, SERVICE_BY_ID } from '../shared/services.js';
import { RIGHTS } from '../shared/rights.js';
import { broadcastsFor, availability } from '../shared/broadcast.js';
import { sameTeam, isFavTeamIn } from '../shared/teams.js';
import { loadStandings, loadResults, tableLeague, hasStandings } from './tables.js';
import { loadTicker, renderTicker, externalTicker, hasOwnTicker } from './ticker.js';
import { icon } from './icons.js';
import { deTeam, deTitle } from '../shared/names.js';
import { fetchLeague, fetchLeagueLive, BROWSER_SOURCES, LIVE_SOURCES, defaultWindow } from '../shared/sources.js';

// ------------------------------------------------------------------ Hilfen
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FLAG = Object.fromEntries(COUNTRIES.map((c) => [c.id, c.flag]));
const timeFmt = new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const fullFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function toast(msg, ms = 3200) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), ms);
}

// Platzhalter beim Laden (graue Balken statt „Lade …“)
function skeleton(n = 4) {
  return `<div class="skel" aria-busy="true" aria-label="Lädt">${Array.from({ length: n }, () => '<div class="skel-card"><div class="skel-line w30"></div><div class="skel-line w80"></div><div class="skel-line w50"></div></div>').join('')}</div>`;
}

function dayKey(d) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function dayLabel(d) {
  const today = new Date();
  const tomorrow = new Date(Date.now() + 86400000);
  if (dayKey(d) === dayKey(today)) return 'Heute · ' + dayFmt.format(d);
  if (dayKey(d) === dayKey(tomorrow)) return 'Morgen · ' + dayFmt.format(d);
  return dayFmt.format(d);
}

const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// ------------------------------------------------------------------ Zustand
const state = {
  tab: 'plan',
  settings: { ...DEFAULT_SETTINGS },
  data: { events: [], status: {}, generatedAt: null },
  reminders: new Map(),
  sportFilter: null,
  search: '',
  expanded: new Set(),
  openSports: new Set(),
  limit: 250,
  authMode: 'login',
  recovery: false,
  loading: false,
  groups: { ready: false, groups: [] },
  watching: [],
};

let saveTimer = null;
// Darstellung: Hell/Dunkel und Schriftgröße
function applyDisplay() {
  const s = state.settings;
  document.documentElement.dataset.theme = s.theme || 'dark';
  document.documentElement.style.setProperty('--fs', String(s.fontScale || 1));
  const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0e1116' : '#f4f6f9');
}

function saveSettings() {
  applyDisplay();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    try { await store.saveSettings(state.settings); } catch (e) { toast('Speichern fehlgeschlagen: ' + e.message, 5000); }
  }, 400);
}

// ------------------------------------------------------------------ Daten
async function loadData() {
  try {
    const r = await fetch('data/events.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    state.data = await r.json();
  } catch (e) {
    toast('Zeitplan konnte nicht geladen werden: ' + e.message, 5000);
  }
  updateStamp();
}

function favLeagueIds() {
  const s = state.settings;
  const ids = new Set(s.favLeagues);
  for (const l of LEAGUES) if (s.favSports.includes(l.sport)) ids.add(l.id);
  return [...ids].filter((id) => LEAGUE_BY_ID[id]);
}

async function liveRefresh() {
  const ids = favLeagueIds().filter((id) => BROWSER_SOURCES.has(LEAGUE_BY_ID[id]?.source.type));
  const { from, to } = defaultWindow();
  let ok = 0;
  const failed = [];
  const queue = [...ids];
  const fresh = [];
  async function worker() {
    while (queue.length) {
      const id = queue.shift();
      try {
        const evs = await fetchLeague(id, from, to);
        fresh.push([id, evs]);
        ok++;
      } catch (e) {
        failed.push(LEAGUE_BY_ID[id].name);
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  if (fresh.length) {
    const replaced = new Set(fresh.map(([id]) => id));
    const keep = state.data.events.filter((e) => !replaced.has(e.league));
    const merged = [...keep, ...fresh.flatMap(([, evs]) => evs)].sort((a, b) => a.start.localeCompare(b.start));
    state.data = { ...state.data, events: merged, liveAt: new Date().toISOString() };
    for (const [id, evs] of fresh) state.data.status[id] = { ok: true, count: evs.length, live: true };
  }
  return { ok, failed, total: ids.length };
}

// ------------------------------------------------------------------ Live-Spielstände
// Beim Öffnen und danach jede Minute: nur Ligen mit gerade laufenden oder gleich beginnenden Spielen.
function liveCandidates(now = Date.now()) {
  const favs = new Set(favLeagueIds());
  for (const r of state.reminders.values()) if (r?.league) favs.add(r.league);
  const ids = new Set();
  for (const ev of state.data.events) {
    if (ev.status === 'post') continue;
    const t = Date.parse(ev.start);
    if (t > now + 10 * 60000 || t < now - 4 * 3600000) continue;
    if (!LIVE_SOURCES.has(LEAGUE_BY_ID[ev.league]?.source.type)) continue;
    if (state.settings.scope === 'all' || favs.has(ev.league)) ids.add(ev.league);
  }
  return [...ids];
}

async function liveTick() {
  if (state.liveBusy || document.visibilityState === 'hidden' || !state.data.events.length) return;
  const ids = liveCandidates();
  if (!ids.length) return;
  state.liveBusy = true;
  try {
    const results = await Promise.allSettled(ids.map((id) => fetchLeagueLive(id)));
    const byId = new Map(state.data.events.map((e) => [e.id, e]));
    let changed = false;
    for (const r of results) {
      if (r.status !== 'fulfilled' || !r.value) continue;
      for (const ev of r.value) {
        const old = byId.get(ev.id);
        if (old && old.status === ev.status && old.clock === ev.clock && JSON.stringify(old.score) === JSON.stringify(ev.score)) continue;
        byId.set(ev.id, old ? { ...old, status: ev.status, score: ev.score, clock: ev.clock, start: ev.start } : ev);
        changed = true;
      }
    }
    if (changed) {
      state.data = { ...state.data, events: [...byId.values()].sort((a, b) => a.start.localeCompare(b.start)), liveAt: new Date().toISOString() };
      const typing = document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName);
      if (state.tab === 'plan' && !typing) render();
    }
  } finally {
    state.liveBusy = false;
  }
}

// "in" aus alten Daten nicht ewig als live zeigen
const isLive = (ev, now = Date.now()) => ev.status === 'in' && now - Date.parse(ev.start) < 4 * 3600000;

function scoreLine(ev) {
  if (!ev.score) return '';
  return `<span class="score">${esc(ev.score.h)}:${esc(ev.score.a)}</span>`;
}

function renderLiveNow(items) {
  const live = items.filter(({ ev }) => isLive(ev));
  if (!live.length) return '';
  return `<section class="livenow"><div class="livenow-h"><span class="live">LIVE</span> Jetzt live <span class="small muted">· aktualisiert sich jede Minute · antippen für Liveticker</span></div>
    ${live.map(({ ev, bcs }) => {
      const shown = bcs.filter((b) => state.settings.countries.includes(b.c));
      const league = LEAGUE_BY_ID[ev.league];
      return `<div class="lv" role="button" tabindex="0" data-id="${esc(ev.id)}">
        <div class="lv-league">${SPORT_BY_ID[ev.sport]?.icon || ''} ${esc(league?.name || '')}${ev.clock ? ` · <b>${esc(ev.clock)}</b>` : ''}</div>
        ${ev.home && ev.away && ev.score
          ? `<div class="lv-row"><span class="lv-team">${esc(deTeam(ev.home))}</span><span class="lv-score">${esc(ev.score.h)} : ${esc(ev.score.a)}</span><span class="lv-team r">${esc(deTeam(ev.away))}</span></div>`
          : `<div class="lv-row"><span class="lv-team">${esc(deTitle(ev))}</span><span class="small muted">Stand nicht verfügbar</span></div>`}
        ${shown.length ? `<div class="bcs">${shown.map(bcChip).join('')}</div>` : ''}
      </div>`;
    }).join('')}</section>`;
}

async function refreshAll() {
  if (state.loading) return;
  state.loading = true;
  const btn = $('#refresh');
  btn.classList.add('spinning');
  btn.disabled = true;
  try {
    await loadData();
    const res = await liveRefresh();
    await Promise.all([loadReminders(), loadGroups()]);
    let msg = 'Zeitplan aktualisiert';
    if (res.total) msg += ` · ${res.ok} von ${res.total} Ligen live neu geladen`;
    if (res.failed.length) msg += ` · Fehler bei: ${res.failed.slice(0, 3).join(', ')}${res.failed.length > 3 ? ' …' : ''}`;
    toast(msg, 4500);
    liveTick();
  } finally {
    state.loading = false;
    btn.classList.remove('spinning');
    btn.disabled = false;
    updateStamp();
    render();
  }
}

function updateStamp() {
  const t = state.data.liveAt || state.data.generatedAt;
  if (!t) { $('#updated').textContent = ''; return; }
  const d = new Date(t);
  const today = dayKey(d) === dayKey(new Date());
  $('#updated').textContent = 'Stand ' + (today ? 'heute ' : new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric' }).format(d) + ' ') + timeFmt.format(d);
}

async function loadReminders() {
  try {
    const list = await store.listReminders();
    state.reminders = new Map(list.map((r) => [r.event_id, r]));
  } catch (e) {
    toast('Erinnerungen konnten nicht geladen werden: ' + e.message, 5000);
  }
  scheduleLocalReminders();
}

// ------------------------------------------------------------------ Filter
function isFav(ev) {
  const s = state.settings;
  return s.favSports.includes(ev.sport) || s.favLeagues.includes(ev.league) || (ev.home && (isFavTeam(ev.home) || isFavTeam(ev.away)));
}

function decorate(ev) {
  const bcs = broadcastsFor(ev);
  return { ev, bcs, av: availability(bcs, state.settings.services) };
}

function visibleItems() {
  const s = state.settings;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const q = state.search.trim().toLowerCase();
  const out = [];
  for (const ev of state.data.events) {
    if (Date.parse(ev.start) < startOfToday.getTime() && !isLive(ev)) continue;
    if (s.scope === 'favs' && !isFav(ev)) continue;
    if (state.sportFilter && ev.sport !== state.sportFilter) continue;
    if (q) {
      const hay = `${ev.title} ${ev.subtitle} ${LEAGUE_BY_ID[ev.league]?.name || ''} ${ev.venue}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    const d = decorate(ev);
    if (s.onlyAvailable && !['yes', 'maybe'].includes(d.av)) continue;
    if (s.onlyFree && !d.bcs.some((b) => SERVICE_BY_ID[b.svc]?.free && s.countries.includes(b.c))) continue;
    out.push(d);
  }
  return out;
}

// ------------------------------------------------------------------ Ansichten
function render() {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
  const needsLogin = cloudEnabled && !store.user;
  $('#tabbar').classList.toggle('hidden', needsLogin);
  $('#refresh').classList.toggle('hidden', needsLogin);
  if (state.recovery) return renderRecovery();
  if (needsLogin) return renderAuth();
  ({ plan: renderPlan, favs: renderFavs, tables: renderTables, services: renderServices, account: renderAccount })[state.tab]();
}

function renderAuth() {
  const login = state.authMode === 'login';
  const reset = state.authMode === 'reset';
  $('#view').innerHTML = `
    <div class="auth">
      ${reset ? '' : `<section class="hero">
        <img src="icons/icon-192.png" alt="" width="64" height="64" class="hero-logo">
        <h1 class="hero-title">Wann läuft dein Sport, und wo?</h1>
        <p class="muted">Alle Spiele deiner Lieblingsligen mit Uhrzeit und Sender, passend zu deinen Abos.</p>
        <ul class="hero-list">
          <li>${icon('calendar')}<span><b>Ein Zeitplan für alles</b><br><span class="muted small">Fußball, Wintersport, NFL, NBA, Darts und mehr</span></span></li>
          <li>${icon('tv')}<span><b>Sofort sehen, wo es läuft</b><br><span class="muted small">Grün heißt: Du kannst es mit deinen Abos schauen</span></span></li>
          <li>${icon('bell')}<span><b>Erinnerung aufs Handy</b><br><span class="muted small">Vor dem Anpfiff und bei Toren deiner Teams</span></span></li>
        </ul>
      </section>`}
      <h2>${reset ? 'Passwort vergessen' : login ? 'Anmelden' : 'Kostenloses Konto erstellen'}</h2>
      ${reset ? '' : '<p class="muted small">Deine Favoriten, Abos und Erinnerungen werden in deinem Konto gespeichert, auf allen Geräten.</p>'}
      <form id="authForm" class="card">
        ${!login && !reset ? '<label class="field"><span>Name</span><input class="input" name="name" autocomplete="name" required></label>' : ''}
        <label class="field"><span>E-Mail</span><input class="input" type="email" name="email" autocomplete="email" required></label>
        ${reset ? '' : `<label class="field"><span>Passwort${login ? '' : ' (mind. 6 Zeichen)'}</span><input class="input" type="password" name="password" minlength="6" autocomplete="${login ? 'current-password' : 'new-password'}" required></label>`}
        <button class="btn btn-primary" style="width:100%;margin-top:8px" type="submit">${reset ? 'Link zum Zurücksetzen senden' : login ? 'Anmelden' : 'Konto erstellen'}</button>
        <p id="authMsg" class="small" role="alert"></p>
      </form>
      <p class="small">
        ${login ? '<button class="btn" style="width:100%" data-mode="register">Neu hier? Kostenloses Konto erstellen</button></p><p class="small" style="text-align:center"><a href="#" data-mode="reset">Passwort vergessen?</a>' : '<a href="#" data-mode="login">Schon ein Konto? Anmelden</a>'}
      </p>
    </div>`;
  $('#view').querySelectorAll('[data-mode]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); state.authMode = a.dataset.mode; render(); }));
  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const msg = $('#authMsg');
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    msg.textContent = '';
    try {
      if (reset) {
        await store.resetPassword(f.get('email'));
        msg.textContent = 'Falls es ein Konto gibt, ist jetzt eine E-Mail mit Link unterwegs.';
      } else if (login) {
        await store.signIn(f.get('email'), f.get('password'));
        await afterLogin();
      } else {
        const r = await store.signUp(f.get('email'), f.get('password'), f.get('name'));
        if (r.needsConfirm) msg.textContent = 'Fast geschafft! Bitte klicke auf den Bestätigungslink in deiner E-Mail und melde dich dann hier an.';
        else await afterLogin();
      }
    } catch (err) {
      msg.textContent = err.message;
      msg.style.color = 'var(--bad)';
    } finally {
      btn.disabled = false;
    }
  });
}

function renderRecovery() {
  $('#view').innerHTML = `
    <div class="auth"><h1>Neues Passwort</h1>
      <form id="pwForm" class="card">
        <label class="field"><span>Neues Passwort (mind. 6 Zeichen)</span><input class="input" type="password" name="pw" minlength="6" autocomplete="new-password" required></label>
        <button class="btn btn-primary" type="submit">Speichern</button>
        <p id="pwMsg" class="small"></p>
      </form></div>`;
  $('#pwForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await store.updatePassword(new FormData(e.target).get('pw'));
      state.recovery = false;
      toast('Passwort geändert');
      await afterLogin();
    } catch (err) { $('#pwMsg').textContent = err.message; }
  });
}

function bcChip(b) {
  const owned = state.settings.services.includes(b.svc) || state.settings.services.some((u) => (SERVICE_BY_ID[u]?.includes || []).includes(b.svc));
  const cls = owned ? (b.partial ? 'bc own partial' : 'bc own') : 'bc';
  const label = b.name + (b.partial ? ' (teilw.)' : '');
  return `<span class="${cls}" title="${esc(b.note)}"><span class="flag">${FLAG[b.c] || ''}</span>${esc(label)}${owned ? ' ✓' : ''}</span>`;
}

function renderGapNotice() {
  if (state.settings.scope !== 'favs') return '';
  const ids = favLeagueIds();
  const none = [], failed = [], thin = [];
  for (const id of ids) {
    const l = LEAGUE_BY_ID[id];
    const st = state.data.status?.[id];
    if (l.source.type === 'none') none.push(l);
    else if (st && !st.ok) failed.push(l);
    else if (l.source.type === 'tsdb') thin.push(l);
  }
  if (!none.length && !failed.length && !thin.length) return '';
  const li = (l, extra) => `<li>${esc(l.name)}${extra ? ' – ' + extra : ''}</li>`;
  return `<details class="notice warn slim"><summary>${icon('alert')} Bei ${none.length + failed.length + thin.length} Favoriten sind die Termine lückenhaft</summary>
    <ul class="small">
      ${none.map((l) => li(l, `keine kostenlose Datenquelle, <a href="${esc(l.source.link)}" target="_blank" rel="noopener">offizieller Kalender</a>`)).join('')}
      ${failed.map((l) => li(l, 'Datenquelle hat beim letzten Laden nicht geantwortet')).join('')}
      ${thin.map((l) => li(l, 'nur bis zu 3 Termine pro Tag (Gratis-Datenquelle)')).join('')}
    </ul></details>`;
}

function renderPlan() {
  const s = state.settings;
  const noFavs = !s.favSports.length && !s.favLeagues.length;
  const items = visibleItems();
  const sportsInView = [...new Set(state.data.events.filter((e) => s.scope === 'all' || isFav(e)).map((e) => e.sport))];
  let html = `
    <div class="filters">
      <div class="seg" role="tablist">
        <button data-scope="favs" class="${s.scope === 'favs' ? 'on' : ''}">Favoriten</button>
        <button data-scope="all" class="${s.scope === 'all' ? 'on' : ''}">Alle</button>
      </div>
      <label class="search-wrap">${icon('search')}<input class="input search" id="search" type="search" placeholder="Suchen" aria-label="Suchen" value="${esc(state.search)}"></label>
    </div>
    <div class="chips">
      <button class="chip chip-toggle ${s.onlyAvailable ? 'on' : ''}" id="onlyAv" aria-pressed="${!!s.onlyAvailable}">${s.onlyAvailable ? icon('check') : ''}Meine Sender</button>
      <button class="chip chip-toggle ${s.onlyFree ? 'on' : ''}" id="onlyFree" aria-pressed="${!!s.onlyFree}">${s.onlyFree ? icon('check') : ''}Free-TV</button>
      <span class="chip-sep"></span>
      <button class="chip ${!state.sportFilter ? 'on' : ''}" data-sport="">Alle Sportarten</button>
      ${SPORTS.filter((sp) => sportsInView.includes(sp.id)).map((sp) => `<button class="chip ${state.sportFilter === sp.id ? 'on' : ''}" data-sport="${sp.id}">${sp.icon} ${esc(sp.name)}</button>`).join('')}
    </div>
    <div class="legend">
      <span><span class="dot" style="background:var(--accent)"></span>Bei dir zu sehen</span>
      <span><span class="dot" style="background:var(--warn)"></span>Vielleicht</span>
      <span><span class="dot" style="background:var(--bad)"></span>Nicht in deinen Abos</span>
    </div>`;

  if (s.scope === 'favs' && noFavs) {
    html += `<div class="empty"><p>Du hast noch keine Favoriten.</p><button class="btn btn-primary" data-goto="favs">Favoriten auswählen</button></div>`;
    $('#view').innerHTML = html;
    bindPlan();
    return;
  }
  html += renderLiveNow(items);
  html += renderGapNotice();
  if (!items.length) {
    html += `<div class="empty"><p><b>Keine Termine gefunden</b></p>${s.onlyAvailable ? '<p>Tipp: Filter „Meine Sender“ ausschalten.</p>' : ''}${s.onlyFree ? '<p>Tipp: Filter „Free-TV“ ausschalten.</p>' : ''}${state.search ? '<p>Tipp: Suchbegriff ändern.</p>' : ''}</div>`;
  }
  let lastDay = '';
  const now = Date.now();
  for (const { ev, bcs, av } of items.slice(0, state.limit)) {
    const d = new Date(ev.start);
    const dk = dayKey(d);
    if (dk !== lastDay) { html += `<div class="day">${esc(dayLabel(d))}</div>`; lastDay = dk; }
    const league = LEAGUE_BY_ID[ev.league];
    const sport = SPORT_BY_ID[ev.sport];
    const shown = bcs.filter((b) => s.countries.includes(b.c));
    const past = ev.status === 'post' || Date.parse(ev.start) < now - 4 * 3600000;
    const live = isLive(ev, now);
    const rem = state.reminders.has(ev.id);
    const open = state.expanded.has(ev.id);
    html += `
      <article class="ev av-${av} ${past ? 'past' : ''}${live ? ' is-live' : ''}" data-id="${esc(ev.id)}">
        <div class="ev-time">${ev.timeUnknown ? '<span class="small muted">Zeit<br>offen</span>' : timeFmt.format(d)}${live ? '<br><span class="live">LIVE</span>' : ''}</div>
        <div>
          <div class="ev-league">${sport?.icon || ''} ${esc(league?.name || ev.league)}</div>
          <div class="ev-title">${ev.score && ev.home && ev.away ? `${esc(deTeam(ev.home))} ${scoreLine(ev)} ${esc(deTeam(ev.away))}` : esc(deTitle(ev))}${live && ev.clock ? ` <span class="clock">${esc(ev.clock)}</span>` : ''}</div>
          ${ev.subtitle || ev.venue ? `<div class="ev-sub">${esc([ev.subtitle, ev.venue].filter(Boolean).join(' · '))}</div>` : ''}
          ${(() => { const w = watchersOf(ev); const n = [...(w.me ? ['du'] : []), ...w.others]; return n.length ? `<div class="watchers">${icon('eye')} ${esc(n.join(', '))} ${n.length === 1 && w.me ? 'schaust' : 'schaut'}</div>` : ''; })()}
          <div class="bcs">${shown.length ? shown.map(bcChip).join('') : `<span class="bc-none">${bcs.length ? 'Sender nur in anderen Ländern bekannt' : 'Keine Senderinfo gefunden'}</span>`}</div>
        </div>
        <button class="bell ${rem ? 'on' : ''}" data-bell="${esc(ev.id)}" title="${rem ? 'Erinnerung entfernen' : 'Erinnern'}" aria-label="${rem ? 'Erinnerung entfernen' : 'Erinnern'}" aria-pressed="${rem}" ${past ? 'disabled' : ''}>${icon(rem ? 'bell' : 'bellPlus')}</button>
        ${open ? renderDetails(ev, bcs) : ''}
      </article>`;
  }
  html += `<button class="jump off" id="jumpNow" aria-label="Zum aktuellen Spiel springen" title="Zum aktuellen Spiel"><span class="jump-arrow">${icon('arrowDown')}</span><span class="jump-txt">Jetzt</span></button>`;
  if (items.length > state.limit) html += `<button class="btn more" id="more">Weitere ${Math.min(250, items.length - state.limit)} Termine anzeigen</button>`;
  $('#view').innerHTML = html;
  bindPlan();
}

// Welche eigenen Dienste zeigen dieses Spiel? -> Knöpfe "Ansehen bei …"
function watchOptions(bcs) {
  const mine = state.settings.services;
  const out = new Map();
  for (const b of bcs) {
    if (!b.svc || !state.settings.countries.includes(b.c)) continue;
    let svc = mine.includes(b.svc) ? b.svc : mine.find((u) => (SERVICE_BY_ID[u]?.includes || []).includes(b.svc));
    const s = SERVICE_BY_ID[svc];
    if (!s?.watch || out.has(svc)) continue;
    out.set(svc, { svc, name: s.name.replace(/ \(.*\)$/, ''), url: s.watch, partial: b.partial });
  }
  return [...out.values()].sort((a, b) => a.partial - b.partial);
}

function renderActions(ev, bcs) {
  const w = watchOptions(bcs);
  const past = ev.status === 'post';
  return `<div class="actions">
    ${!past ? w.map((o) => `<a class="btn btn-watch ${o.partial ? 'maybe' : ''}" href="${esc(o.url)}" target="_blank" rel="noopener" ${o.partial ? 'title="Der Sender zeigt nur einen Teil dieser Termine"' : ''}>${icon('play')} Ansehen bei ${esc(o.name)}${o.partial ? '<span class="maybe-tag">vielleicht</span>' : ''}</a>`).join('') : ''}
    ${state.groups.ready && state.groups.groups.length && !past ? `<button class="btn ${watchersOf(ev).me ? 'btn-watching on' : ''}" data-watching="${esc(ev.id)}">${icon(watchersOf(ev).me ? 'check' : 'eye')} Ich schaue das</button>` : ''}
    <button class="btn btn-ticker" data-ticker="${esc(ev.id)}">${icon('list')} ${hasOwnTicker(ev) ? 'Liveticker' : 'Liveticker / Ergebnisse'}</button>
  </div>
  ${!past && !w.length && bcs.length ? '<div class="small muted">Keiner deiner Dienste zeigt dieses Spiel (laut unseren Daten).</div>' : ''}`;
}

function renderDetails(ev, bcs) {
  const r = RIGHTS[ev.league];
  const src = SOURCE_LABEL[LEAGUE_BY_ID[ev.league]?.source.type] || ev.src;
  return `<div class="ev-details">
    ${renderActions(ev, bcs)}
    <div><b>${ev.timeUnknown ? dayFmt.format(new Date(ev.start)) + ', Uhrzeit laut Veranstalter noch offen' : fullFmt.format(new Date(ev.start)) + ' Uhr'}</b>${ev.timeUnknown ? '' : ' (deine Ortszeit)'}</div>
    ${bcs.length ? `<ul>${bcs.map((b) => `<li>${FLAG[b.c] || ''} <b>${esc(b.name)}</b>${b.partial ? ' (nur ein Teil der Spiele)' : ''}: ${esc(b.note)}${b.origin === 'rights' ? ' <span class="tag">laut Rechtevergabe</span>' : ' <span class="tag good">laut Datenquelle</span>'}</li>`).join('')}</ul>` : '<p>Für diesen Wettbewerb habe ich keine verlässliche Senderinfo gefunden.</p>'}
    <div class="small muted">Termin-Quelle: ${esc(src)}${r?.sources?.length ? ' · Rechte-Quellen: ' + r.sources.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">${i + 1}</a>`).join(', ') : ''}</div>
    <div class="small muted">„Laut Rechtevergabe“ heißt: Der Sender hat die Rechte für diesen Sendeplatz. Kurzfristige Änderungen sind möglich.</div>
  </div>`;
}

// ------------------------------------------------------------------ Gruppen: wer schaut was
async function loadGroups() {
  if (!cloudEnabled || !store.user) return;
  try {
    state.groups = await store.listGroups();
    state.watching = state.groups.ready ? await store.listWatching() : [];
  } catch (e) { console.warn(e); }
}

function memberName(uid) {
  for (const g of state.groups.groups) {
    const m = g.members.find((x) => x.user_id === uid);
    if (m) return m.name;
  }
  return null;
}

function watchersOf(ev) {
  const me = store.user?.id;
  const ids = state.watching.filter((w) => w.event_id === ev.id).map((w) => w.user_id);
  return { me: ids.includes(me), others: ids.filter((u) => u !== me).map(memberName).filter(Boolean) };
}

async function toggleWatching(id) {
  const ev = state.data.events.find((e) => e.id === id);
  if (!ev) return;
  const on = !watchersOf(ev).me;
  try {
    await store.setWatching(ev, on);
    if (on) state.watching.push({ user_id: store.user.id, event_id: ev.id, title: ev.title, start_at: ev.start });
    else state.watching = state.watching.filter((w) => !(w.user_id === store.user.id && w.event_id === ev.id));
    toast(on ? 'Deine Gruppe sieht jetzt, dass du das schaust' : 'Ausgetragen');
  } catch (e) { toast(e.message, 5000); }
  render();
}

function renderGroupsCard() {
  if (!cloudEnabled) return '<p class="muted">Gruppen gibt es nur mit Konto.</p>';
  if (!state.groups.ready) return '<p class="muted">Gruppen sind gerade nicht verfügbar. Bitte später noch einmal versuchen.</p>';
  const gs = state.groups.groups;
  return `<p class="small muted">In einer Gruppe seht ihr gegenseitig, wer welches Spiel schaut (im Spiel auf „Ich schaue das“ tippen).</p>
    ${gs.map((g) => `<div class="group"><div class="row"><span class="grow"><b>${esc(g.name)}</b><br><span class="small muted">${g.members.map((m) => esc(m.name)).join(', ')}</span></span>
      <button class="btn" data-share="${esc(g.code)}" data-gname="${esc(g.name)}">Einladen · Code ${esc(g.code)}</button>
      <button class="btn btn-ghost" data-leave="${esc(g.id)}">Austreten</button></div></div>`).join('')}
    <div class="row"><input class="input grow" id="gName" maxlength="60" placeholder="Name der neuen Gruppe (z. B. Familie)"><button class="btn btn-primary" id="gCreate">Gruppe anlegen</button></div>
    <div class="row"><input class="input grow" id="gCode" maxlength="6" placeholder="Code einer Gruppe (6 Zeichen)" autocapitalize="characters"><button class="btn" id="gJoin">Beitreten</button></div>`;
}

function bindGroups(v) {
  const reload = async () => { await loadGroups(); render(); };
  $('#gCreate')?.addEventListener('click', async () => {
    const name = $('#gName').value.trim();
    if (!name) return toast('Bitte einen Namen eingeben');
    try { const g = await store.createGroup(name); toast(`Gruppe angelegt. Code: ${g.code}`, 6000); await reload(); } catch (e) { toast(e.message, 5000); }
  });
  $('#gJoin')?.addEventListener('click', async () => {
    const code = $('#gCode').value.trim();
    if (code.length < 6) return toast('Der Code hat 6 Zeichen');
    try { const g = await store.joinGroup(code); toast(`Willkommen in „${g.name}“`); await reload(); } catch (e) { toast(e.message, 5000); }
  });
  v.querySelectorAll('[data-leave]').forEach((b) => b.addEventListener('click', async () => {
    try { await store.leaveGroup(b.dataset.leave); toast('Gruppe verlassen'); await reload(); } catch (e) { toast(e.message, 5000); }
  }));
  v.querySelectorAll('[data-share]').forEach((b) => b.addEventListener('click', async () => {
    const url = location.origin + location.pathname;
    const text = `Komm in meine Gruppe „${b.dataset.gname}“ im Sport-TV-Plan: ${url} → Konto → Gruppen → Code ${b.dataset.share}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Sport-TV-Plan', text });
      else { await navigator.clipboard.writeText(text); toast('Einladung kopiert'); }
    } catch {}
  }));
}

// ------------------------------------------------------------------ Tabellen & Ergebnisse
const tbl = { league: null, cache: new Map() };
const isFavTeam = (name) => isFavTeamIn(state.settings.favTeams, name);

function toggleFavTeam(name) {
  const list = state.settings.favTeams || [];
  state.settings.favTeams = isFavTeam(name) ? list.filter((t) => !sameTeam(t, name)) : [...list, name];
  saveSettings();
  toast(isFavTeam(name) ? `${deTeam(name)} ist jetzt Lieblingsteam` : `${deTeam(name)} entfernt`);
}

async function renderTables() {
  const ids = favLeagueIds().filter(tableLeague);
  const v = $('#view');
  if (!ids.length) {
    v.innerHTML = `<h1>Tabellen</h1><div class="empty"><p>Wähle zuerst Ligen mit Mannschaften (z. B. Bundesliga, NBA, DEL) als Favoriten.</p><button class="btn btn-primary" data-goto="favs">Favoriten auswählen</button></div>`;
    v.querySelector('[data-goto]').addEventListener('click', () => { state.tab = 'favs'; render(); });
    return;
  }
  if (!ids.includes(tbl.league)) tbl.league = ids[0];
  const id = tbl.league;
  const chips = ids.map((x) => `<button class="chip ${x === id ? 'on' : ''}" data-tl="${x}">${SPORT_BY_ID[LEAGUE_BY_ID[x].sport]?.icon || ''} ${esc(LEAGUE_BY_ID[x].name)}</button>`).join('');
  v.innerHTML = `<h1>Tabellen & Ergebnisse</h1><div class="chips">${chips}</div><div id="tblBody">${skeleton(6)}</div>`;
  v.querySelectorAll('[data-tl]').forEach((b) => b.addEventListener('click', () => { tbl.league = b.dataset.tl; render(); }));
  let c = tbl.cache.get(id);
  if (!c || Date.now() - c.at > 5 * 60000) {
    const [st, rs] = await Promise.allSettled([hasStandings(id) ? loadStandings(id) : Promise.resolve([]), loadResults(id)]);
    c = { at: Date.now(), standings: st.status === 'fulfilled' ? st.value : null, results: rs.status === 'fulfilled' ? rs.value : null };
    tbl.cache.set(id, c);
  }
  if (state.tab !== 'tables' || tbl.league !== id) return;
  const sport = LEAGUE_BY_ID[id].sport;
  const soccerLike = sport === 'fussball' || sport === 'handball' || LEAGUE_BY_ID[id].source.type === 'openliga';
  const star = (team) => `<button class="tstar ${isFavTeam(team) ? 'on' : ''}" data-team="${esc(team)}" aria-label="Lieblingsteam" aria-pressed="${isFavTeam(team)}">${icon('star', isFavTeam(team) ? 'fill' : '')}</button>`;
  const failBox = (what) => `<div class="card failbox"><span>${icon('alert')} ${what} konnte gerade nicht geladen werden.</span><button class="btn" data-retry>Erneut versuchen</button></div>`;
  let html = '';
  html += '<h2>Letzte Ergebnisse</h2>';
  if (!c.results) html += failBox('Die Ergebnisse');
  else if (!c.results.length) html += '<p class="muted">Keine Spiele in den letzten 7 Tagen.</p>';
  else {
    let lastDay = '';
    html += `<div class="card results">${c.results.slice(0, 40).map((r) => {
      const dl = dayFmt.format(new Date(r.start));
      const head = dl !== lastDay ? `<div class="res-day">${esc(dl)}</div>` : '';
      lastDay = dl;
      return `${head}<div class="res ${isFavTeam(r.home) || isFavTeam(r.away) ? 'fav' : ''}"><span class="rh">${esc(deTeam(r.home))}</span><b class="rs">${esc(r.sh)}:${esc(r.sa)}</b><span class="ra">${esc(deTeam(r.away))}</span>${r.note ? `<span class="small muted res-note">${esc(r.note)}</span>` : ''}</div>`;
    }).join('')}</div>`;
  }
  if (hasStandings(id)) {
    html += '<h2>Tabelle</h2>';
    if (!c.standings) html += failBox('Die Tabelle');
    else if (!c.standings.length) html += '<p class="muted">Für diesen Wettbewerb gibt es (noch) keine Tabelle.</p>';
    for (const g of c.standings || []) {
      html += `${g.name && c.standings.length > 1 ? `<h3>${esc(g.name)}</h3>` : ''}<div class="card tblwrap"><table class="table stand"><tr><th>#</th><th class="tl">Team</th><th>Sp</th>${soccerLike ? '<th class="xs-hide">S</th><th class="xs-hide">U</th><th class="xs-hide">N</th><th>Diff</th><th>Pkt</th>' : '<th>S</th><th>N</th><th>%</th><th>GB</th>'}</tr>
        ${g.rows.map((r) => `<tr class="${isFavTeam(r.team) ? 'fav' : ''}" ${r.color ? `style="--zone:${esc(r.color)}"` : ''} title="${esc(r.note || '')}"><td class="rk">${r.rank}</td><td class="tl"><span class="tteam">${star(r.team)}<span>${esc(deTeam(r.team))}</span></span></td><td>${r.gp}</td>${soccerLike ? `<td class="xs-hide">${r.w}</td><td class="xs-hide">${r.d}</td><td class="xs-hide">${r.l}</td><td>${esc(r.diff)}</td><td><b>${r.pts ?? ''}</b></td>` : `<td>${r.w}</td><td>${r.l}</td><td>${esc(r.pct ?? '')}</td><td>${esc(r.gb ?? '')}</td>`}</tr>`).join('')}
      </table></div>`;
    }
    html += '<p class="small muted">Stern antippen, um ein Lieblingsteam zu markieren. Dann bekommst du Tore und Endstand aufs Handy. Daten: ESPN bzw. OpenLigaDB.</p>';
  }
  $('#tblBody').innerHTML = html;
  $('#tblBody').querySelectorAll('[data-retry]').forEach((b) => b.addEventListener('click', () => { tbl.cache.delete(id); render(); }));
  $('#tblBody').querySelectorAll('[data-team]').forEach((b) => b.addEventListener('click', () => { toggleFavTeam(b.dataset.team); render(); }));
}

// ------------------------------------------------------------------ Liveticker-Fenster
const tk = { ev: null, timer: null };
async function openTicker(id) {
  const ev = state.data.events.find((e) => e.id === id);
  if (!ev) return;
  tk.ev = ev;
  let sheet = $('#sheet');
  if (!sheet) {
    sheet = document.createElement('div');
    sheet.id = 'sheet';
    sheet.className = 'sheet-wrap';
    sheet.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Liveticker"><div class="sheet-bar"><b>Liveticker</b><button class="sheet-x" aria-label="Schließen">${icon('x')}</button></div><div class="sheet-body"></div></div>`;
    document.body.appendChild(sheet);
    sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('.sheet-x')) closeTicker(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTicker(); });
  }
  sheet.classList.add('open');
  document.body.classList.add('noscroll');
  sheet.querySelector('.sheet-body').innerHTML = skeleton(4);
  await refreshTicker();
}

async function refreshTicker() {
  const ev = tk.ev;
  const body = $('#sheet .sheet-body');
  if (!ev || !body) return;
  let t = null;
  let err = '';
  if (hasOwnTicker(ev)) {
    try { t = await loadTicker(ev); } catch (e) { err = e.message; }
  }
  if (tk.ev !== ev) return;
  body.innerHTML = renderTicker(ev, t, externalTicker(ev)) + (err ? `<p class="small muted">Ticker gerade nicht erreichbar (${esc(err)}).</p>` : '');
  clearTimeout(tk.timer);
  if (t?.live) tk.timer = setTimeout(refreshTicker, 30000);
}

function closeTicker() {
  tk.ev = null;
  clearTimeout(tk.timer);
  $('#sheet')?.classList.remove('open');
  document.body.classList.remove('noscroll');
}

// Ziel für den Pfeil: erstes laufendes Spiel im Zeitplan, sonst das nächste anstehende
function jumpTarget() {
  return document.querySelector('#view .ev.is-live') || document.querySelector('#view .ev:not(.past)');
}

function updateJump() {
  const b = $('#jumpNow');
  if (!b) return;
  const t = jumpTarget();
  if (!t) { b.classList.add('off'); return; }
  const r = t.getBoundingClientRect();
  const visible = r.top >= 60 && r.top < window.innerHeight * 0.6;
  b.classList.toggle('off', visible);
  b.querySelector('.jump-arrow').innerHTML = icon(r.top < 60 ? 'arrowUp' : 'arrowDown');
  b.querySelector('.jump-txt').textContent = t.classList.contains('is-live') ? 'Live' : 'Jetzt';
}
window.addEventListener('scroll', () => requestAnimationFrame(updateJump), { passive: true });
window.addEventListener('resize', () => requestAnimationFrame(updateJump));

function bindPlan() {
  const v = $('#view');
  v.querySelectorAll('[data-scope]').forEach((b) => b.addEventListener('click', () => { state.settings.scope = b.dataset.scope; state.sportFilter = null; state.limit = 250; saveSettings(); render(); }));
  v.querySelectorAll('[data-sport]').forEach((b) => b.addEventListener('click', () => { state.sportFilter = b.dataset.sport || null; state.limit = 250; render(); }));
  v.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => { state.tab = b.dataset.goto; render(); }));
  $('#onlyAv')?.addEventListener('click', () => { state.settings.onlyAvailable = !state.settings.onlyAvailable; saveSettings(); render(); });
  $('#onlyFree')?.addEventListener('click', () => { state.settings.onlyFree = !state.settings.onlyFree; saveSettings(); render(); });
  const search = $('#search');
  search?.addEventListener('input', (e) => {
    state.search = e.target.value;
    clearTimeout(bindPlan._t);
    bindPlan._t = setTimeout(() => { render(); const el = $('#search'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 250);
  });
  $('#more')?.addEventListener('click', () => { state.limit += 250; render(); });
  $('#jumpNow')?.addEventListener('click', () => {
    const t = jumpTarget();
    if (!t) return;
    const y = t.getBoundingClientRect().top + window.scrollY - 80;
    window.scrollTo({ top: Math.max(0, y), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    t.classList.add('flash');
    setTimeout(() => t.classList.remove('flash'), 1600);
  });
  updateJump();
  v.querySelectorAll('.ev').forEach((el) => el.addEventListener('click', (e) => {
    if (e.target.closest('a') || e.target.closest('.bell') || e.target.closest('.actions')) return;
    const id = el.dataset.id;
    state.expanded.has(id) ? state.expanded.delete(id) : state.expanded.add(id);
    render();
  }));
  v.querySelectorAll('[data-bell]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); toggleReminder(b.dataset.bell); }));
  v.querySelectorAll('[data-watching]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); toggleWatching(b.dataset.watching); }));
  v.querySelectorAll('[data-ticker]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); openTicker(b.dataset.ticker); }));
  v.querySelectorAll('.lv').forEach((el) => el.addEventListener('click', () => openTicker(el.dataset.id)));
}

function renderFavs() {
  const s = state.settings;
  const all = SPORTS.every((sp) => s.favSports.includes(sp.id));
  let html = `<h1>Favoriten</h1>
    <p class="muted">Wähle ganze Sportarten oder einzelne Ligen. Im Zeitplan siehst du dann genau diese Termine.</p>
    <div class="card row all-sports">
      <div class="grow"><b>Alle Sportarten</b><div class="small muted">Alles anzeigen, was die Datenquellen hergeben</div></div>
      <label class="switch"><input type="checkbox" id="allSports" ${all ? 'checked' : ''}><span></span></label>
    </div>`;
  for (const sp of SPORTS) {
    const leagues = LEAGUES.filter((l) => l.sport === sp.id);
    const whole = s.favSports.includes(sp.id);
    const picked = leagues.filter((l) => s.favLeagues.includes(l.id)).length;
    const open = state.openSports.has(sp.id);
    html += `<div class="sport">
      <div class="sport-head" data-open="${sp.id}">
        <span class="sp-icon">${sp.icon}</span>
        <span class="name">${esc(sp.name)}</span>
        <span class="count">${whole ? 'ganze Sportart' : picked ? (picked === 1 ? '1 Liga' : picked + ' Ligen') : ''}</span>
        <label class="switch" title="Ganze Sportart"><input type="checkbox" data-wsport="${sp.id}" ${whole ? 'checked' : ''}><span></span></label>
        <span class="muted chev">${icon(open ? 'chevronUp' : 'chevronDown')}</span>
      </div>
      ${open ? `<div class="sport-body">${leagues.map((l) => {
        const t = l.source.type;
        const tag = t === 'none' ? '<span class="tag bad">keine Datenquelle</span>' : t === 'tsdb' ? '<span class="tag warn">lückenhaft</span>' : '';
        const hasRights = !!RIGHTS[l.id];
        return `<label class="row"><input type="checkbox" data-league="${l.id}" ${whole || s.favLeagues.includes(l.id) ? 'checked' : ''} ${whole ? 'disabled' : ''}>
          <span class="grow">${esc(l.name)}<br><span class="small muted">${hasRights ? 'Senderinfo DE vorhanden' : 'Senderinfo nur aus Datenquelle'}</span></span>${tag}</label>`;
      }).join('')}</div>` : ''}
    </div>`;
  }
  $('#view').innerHTML = html;
  const v = $('#view');
  $('#allSports').addEventListener('change', (e) => {
    s.favSports = e.target.checked ? SPORTS.map((x) => x.id) : [];
    saveSettings(); render();
  });
  v.querySelectorAll('[data-open]').forEach((h) => h.addEventListener('click', (e) => {
    if (e.target.closest('.switch')) return;
    const id = h.dataset.open;
    state.openSports.has(id) ? state.openSports.delete(id) : state.openSports.add(id);
    render();
  }));
  v.querySelectorAll('[data-wsport]').forEach((c) => c.addEventListener('change', (e) => {
    const id = c.dataset.wsport;
    s.favSports = e.target.checked ? [...new Set([...s.favSports, id])] : s.favSports.filter((x) => x !== id);
    saveSettings(); render();
  }));
  v.querySelectorAll('[data-league]').forEach((c) => c.addEventListener('change', (e) => {
    const id = c.dataset.league;
    s.favLeagues = e.target.checked ? [...new Set([...s.favLeagues, id])] : s.favLeagues.filter((x) => x !== id);
    saveSettings(); render();
  }));
}

function renderServices() {
  const s = state.settings;
  let html = `<h1>Meine Sender</h1>
    <p class="muted">Hake an, was du hast. Im Zeitplan werden Spiele grün markiert, die du damit sehen kannst. Free-TV ist schon angehakt.</p>
    <h2>Senderinfos anzeigen für</h2>
    <div class="card">${COUNTRIES.map((c) => `<label class="row"><input type="checkbox" data-country="${c.id}" ${s.countries.includes(c.id) ? 'checked' : ''}><span class="grow">${c.flag} ${esc(c.name)}</span></label>`).join('')}
      <p class="small muted">Für Österreich und die Schweiz habe ich nur für einige Wettbewerbe gesicherte Rechte-Infos (z. B. Formel 1, NHL, Wintersport). Die USA-Angaben kommen pro Spiel direkt aus der ESPN-Datenquelle.</p></div>`;
  for (const c of COUNTRIES) {
    const list = SERVICES.filter((x) => x.countries[0] === c.id || (c.id === 'DE' && x.countries.includes('DE')));
    const seen = new Set();
    const uniq = list.filter((x) => (seen.has(x.id) ? false : seen.add(x.id)));
    if (c.id !== 'DE') {
      const filtered = uniq.filter((x) => !x.countries.includes('DE'));
      if (!filtered.length) continue;
      html += `<h2>${c.flag} ${esc(c.name)}</h2><div class="card">${filtered.map(svcRow).join('')}</div>`;
    } else {
      html += `<h2>${c.flag} Deutschland: Abos & Streaming</h2><div class="card">${uniq.filter((x) => !x.free).map(svcRow).join('')}</div>`;
      html += `<h2>${c.flag} Deutschland: Free-TV</h2><div class="card">${uniq.filter((x) => x.free).map(svcRow).join('')}</div>`;
    }
  }
  $('#view').innerHTML = html;
  const v = $('#view');
  v.querySelectorAll('[data-svc]').forEach((c) => c.addEventListener('change', (e) => {
    const id = c.dataset.svc;
    s.services = e.target.checked ? [...new Set([...s.services, id])] : s.services.filter((x) => x !== id);
    saveSettings();
  }));
  v.querySelectorAll('[data-country]').forEach((c) => c.addEventListener('change', (e) => {
    const id = c.dataset.country;
    s.countries = e.target.checked ? [...new Set([...s.countries, id])] : s.countries.filter((x) => x !== id);
    saveSettings();
  }));
}

function svcRow(x) {
  const inc = (x.includes || []).map((i) => SERVICE_BY_ID[i]?.name).filter(Boolean);
  return `<label class="row"><input type="checkbox" data-svc="${x.id}" ${state.settings.services.includes(x.id) ? 'checked' : ''}>
    <span class="grow">${esc(x.name)}${inc.length ? `<br><span class="small muted">enthält auch die Eurosport-Sender</span>` : ''}</span>
    ${x.free ? '<span class="tag good">frei</span>' : ''}</label>`;
}

function pushSupport() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return isIOS && !isStandalone ? 'ios-install' : 'unsupported';
  }
  if (!cloudEnabled || !CONFIG.vapidPublicKey) return 'not-configured';
  return Notification.permission; // default | granted | denied
}

async function renderAccount() {
  const u = store.user;
  const st = state.data.status || {};
  const ps = pushSupport();
  let pushHtml = '';
  if (ps === 'ios-install') pushHtml = `<p>Auf dem iPhone funktionieren Benachrichtigungen nur, wenn die App auf dem Home-Bildschirm liegt: In Safari unten auf <b>Teilen</b> tippen, dann <b>„Zum Home-Bildschirm“</b>. Danach die App von dort öffnen.</p>`;
  else if (ps === 'unsupported') pushHtml = `<p>Dieser Browser unterstützt leider keine Push-Benachrichtigungen.</p>`;
  else if (ps === 'not-configured') pushHtml = `<p>Benachrichtigungen aufs Handy sind gerade nicht verfügbar. Erinnerungen kommen nur, solange die App geöffnet ist.</p>`;
  else if (ps === 'denied') pushHtml = `<p>Du hast Benachrichtigungen für diese Seite blockiert. Bitte in den Browser-/Handy-Einstellungen wieder erlauben.</p>`;
  else {
    let subscribed = false;
    try { subscribed = !!(await (await navigator.serviceWorker.ready).pushManager.getSubscription()); } catch {}
    pushHtml = subscribed
      ? `<p class="ok-line">${icon('check')} Benachrichtigungen sind auf diesem Gerät aktiv.</p><button class="btn" id="pushTest">Test-Benachrichtigung</button> <button class="btn btn-ghost" id="pushOff">Auf diesem Gerät ausschalten</button>`
      : `<p>Aktiviere Benachrichtigungen, damit du vor Spielen, bei denen du die Glocke angetippt hast, eine Nachricht bekommst.</p><button class="btn btn-primary" id="pushOn">Benachrichtigungen aktivieren</button>`;
  }
  const upcoming = [...state.reminders.values()].filter((r) => Date.parse(r.start_at) > Date.now() - 3600000).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const statusRows = LEAGUES.map((l) => {
    const x = st[l.id];
    const label = !x ? '<span class="tag">noch nicht geladen</span>' : x.none ? '<span class="tag bad">keine Quelle</span>' : x.ok ? `<span class="tag good">${x.count} Termine</span>` : `<span class="tag bad">Fehler</span>`;
    return `<tr><td>${esc(l.name)}</td><td>${esc(SOURCE_LABEL[l.source.type])}</td><td>${label}${x?.error && !x.none ? `<div class="small muted">${esc(x.error)}</div>` : ''}</td></tr>`;
  }).join('');

  $('#view').innerHTML = `<h1>Konto</h1>
    <div class="card">
      ${u?.local ? '<p><b>Nur auf diesem Gerät</b><br><span class="muted small">Konten sind noch nicht eingerichtet. Deine Auswahl wird nur in diesem Browser gespeichert.</span></p>'
        : `<p>Angemeldet als <b>${esc(u?.user_metadata?.display_name || '')}</b><br><span class="muted">${esc(u?.email || '')}</span></p><button class="btn btn-danger" id="logout">Abmelden</button>`}
    </div>
    <h2>Gruppen</h2>
    <div class="card">${renderGroupsCard()}</div>
    <h2>Darstellung</h2>
    <div class="card">
      <div class="field"><span>Farben</span><div class="seg" id="themeSeg">${[['dark', 'Dunkel'], ['light', 'Hell'], ['auto', 'Wie Handy']].map(([k, l]) => `<button data-theme="${k}" class="${(state.settings.theme || 'dark') === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div class="field"><span>Schriftgröße</span><div class="seg" id="fsSeg">${[[1, 'Normal'], [1.15, 'Groß'], [1.3, 'Sehr groß']].map(([k, l]) => `<button data-fs="${k}" class="${(state.settings.fontScale || 1) === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>
    </div>
    <h2>Benachrichtigungen</h2>
    <div class="card">${pushHtml}
      <label class="field" style="max-width:260px"><span>Wie lange vorher erinnern?</span>
        <select class="input" id="lead">${[5, 10, 15, 30, 60, 120].map((m) => `<option value="${m}" ${state.settings.leadMinutes === m ? 'selected' : ''}>${m < 60 ? m + ' Minuten' : m / 60 + ' Stunde' + (m > 60 ? 'n' : '')}</option>`).join('')}</select></label>
      <p class="small muted">Die Nachricht kommt ungefähr zu diesem Zeitpunkt, manchmal ein paar Minuten später.</p>
      <label class="toggle"><input type="checkbox" id="digest" ${state.settings.digest ? 'checked' : ''}> Morgens eine Übersicht: was heute bei deinen Favoriten läuft und wo (ca. 7:30 Uhr)</label>
      <label class="toggle"><input type="checkbox" id="goalPush" ${state.settings.goalPush !== false ? 'checked' : ''}> Tore und Endstand deiner Lieblingsteams</label>
      <div class="small">Lieblingsteams: ${(state.settings.favTeams || []).length ? state.settings.favTeams.map((t) => `<span class="chip on">${esc(deTeam(t))} <button class="chip-x" data-unteam="${esc(t)}" aria-label="entfernen">${icon('x')}</button></span>`).join(' ') : '<span class="muted">noch keine. Im Tab „Tabellen“ beim Team auf den Stern tippen.</span>'}</div>
      <p class="small muted">Tor-Nachrichten kommen mit etwa 10 bis 20 Minuten Verzögerung. Für Fußball, US-Sport, DEL und Darts.</p>
    </div>
    <h2>Meine Erinnerungen (${upcoming.length})</h2>
    <div class="card">${upcoming.length ? upcoming.map((r) => `<div class="row"><span class="grow"><b>${esc(r.title)}</b><br><span class="small muted">${fullFmt.format(new Date(r.start_at))} Uhr${r.info ? ' · ' + esc(r.info) : ''}${r.sent_at ? ' · gesendet' : ''}</span></span><button class="btn btn-ghost" data-unrem="${esc(r.event_id)}">Entfernen</button></div>`).join('') : '<p class="muted">Noch keine. Tippe im Zeitplan bei einem Spiel auf die Glocke.</p>'}</div>
    <h2>Datenquellen & Stand</h2>
    <div class="card">
      <p class="small">Letzter täglicher Abruf: <b>${state.data.generatedAt ? fullFmt.format(new Date(state.data.generatedAt)) + ' Uhr' : 'noch keiner'}</b>${state.data.liveAt ? ` · zuletzt live aktualisiert: ${fullFmt.format(new Date(state.data.liveAt))} Uhr` : ''}</p>
      <p class="small muted">Senderangaben für Deutschland, Österreich und die Schweiz stammen aus der Rechtevergabe (Saison 2026/27), weil es dafür keine kostenlose Schnittstelle pro Spiel gibt. Sie gelten für den Sendeplatz, kurzfristige Änderungen sind möglich. USA-Sender kommen pro Spiel von ESPN.</p>
      <details><summary class="small">Status aller Wettbewerbe anzeigen</summary><table class="table"><tr><th>Wettbewerb</th><th>Quelle</th><th>Status</th></tr>${statusRows}</table></details>
    </div>`;

  const v = $('#view');
  $('#logout')?.addEventListener('click', async () => { await store.signOut(); state.tab = 'plan'; render(); });
  v.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => { state.settings.theme = b.dataset.theme; saveSettings(); render(); }));
  v.querySelectorAll('[data-fs]').forEach((b) => b.addEventListener('click', () => { state.settings.fontScale = Number(b.dataset.fs); saveSettings(); render(); }));
  bindGroups(v);
  $('#digest')?.addEventListener('change', (e) => { state.settings.digest = e.target.checked; saveSettings(); toast(e.target.checked ? 'Morgen-Übersicht an (Benachrichtigungen müssen aktiv sein)' : 'Morgen-Übersicht aus'); });
  $('#goalPush')?.addEventListener('change', (e) => { state.settings.goalPush = e.target.checked; saveSettings(); });
  v.querySelectorAll('[data-unteam]').forEach((b) => b.addEventListener('click', () => { toggleFavTeam(b.dataset.unteam); render(); }));
  $('#lead').addEventListener('change', (e) => { state.settings.leadMinutes = Number(e.target.value); saveSettings(); toast('Gilt für neue Erinnerungen'); });
  $('#pushOn')?.addEventListener('click', async () => { await enablePush(); render(); });
  $('#pushOff')?.addEventListener('click', async () => {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) { await store.removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
    toast('Benachrichtigungen auf diesem Gerät aus'); render();
  });
  $('#pushTest')?.addEventListener('click', async () => {
    const reg = await navigator.serviceWorker.ready;
    reg.showNotification('Sport-TV-Plan', { body: 'So sieht eine Erinnerung aus.', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' });
  });
  v.querySelectorAll('[data-unrem]').forEach((b) => b.addEventListener('click', async () => {
    await store.removeReminder(b.dataset.unrem);
    state.reminders.delete(b.dataset.unrem);
    render();
  }));
}

// ------------------------------------------------------------------ Erinnerungen & Push
function urlB64ToUint8Array(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function enablePush() {
  const ps = pushSupport();
  if (ps === 'ios-install') { toast('Zuerst „Zum Home-Bildschirm“ hinzufügen (siehe Konto).', 5000); return false; }
  if (!['default', 'granted'].includes(ps)) return false;
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('Benachrichtigungen wurden nicht erlaubt.'); return false; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToUint8Array(CONFIG.vapidPublicKey) });
    await store.savePushSubscription(sub);
    toast('Benachrichtigungen sind aktiv');
    return true;
  } catch (e) {
    toast('Aktivieren fehlgeschlagen: ' + e.message, 6000);
    return false;
  }
}

async function toggleReminder(id) {
  const ev = state.data.events.find((e) => e.id === id);
  if (!ev) return;
  try {
    if (state.reminders.has(id)) {
      await store.removeReminder(id);
      state.reminders.delete(id);
      toast('Erinnerung entfernt');
    } else {
      const bcs = broadcastsFor(ev);
      const mine = bcs.filter((b) => state.settings.services.includes(b.svc));
      const info = (mine.length ? mine : bcs.filter((b) => b.c === 'DE')).map((b) => b.name).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3).join(' / ');
      const league = LEAGUE_BY_ID[ev.league]?.name || '';
      const r = ev.timeUnknown
        ? { event_id: id, title: `${league}: ${ev.title}`.slice(0, 200), start_at: ev.start, info: ['Uhrzeit noch offen', info].filter(Boolean).join(' · '), lead_minutes: 0 }
        : { event_id: id, title: `${league}: ${ev.title}`.slice(0, 200), start_at: ev.start, info, lead_minutes: state.settings.leadMinutes };
      await store.addReminder(r);
      state.reminders.set(id, r);
      const ps = pushSupport();
      let subscribed = false;
      if (['default', 'granted'].includes(ps)) {
        try { subscribed = !!(await (await navigator.serviceWorker.ready).pushManager.getSubscription()); } catch {}
        if (!subscribed) subscribed = await enablePush();
      }
      toast(subscribed ? `Erinnerung ${state.settings.leadMinutes} Min. vorher` : 'Gemerkt. Für Nachrichten aufs Handy die Benachrichtigungen im Konto aktivieren.', 4000);
    }
  } catch (e) {
    toast('Fehler: ' + e.message, 5000);
  }
  scheduleLocalReminders();
  render();
}

// Ohne Push (lokaler Modus): Erinnerung, solange die Seite offen ist.
let localTimers = [];
function scheduleLocalReminders() {
  localTimers.forEach(clearTimeout);
  localTimers = [];
  if (cloudEnabled && CONFIG.vapidPublicKey) return;
  for (const r of state.reminders.values()) {
    const due = Date.parse(r.start_at) - (r.lead_minutes || 15) * 60000 - Date.now();
    if (due < 0 || due > 2 ** 31 - 1) continue;
    localTimers.push(setTimeout(async () => {
      try {
        if (Notification.permission === 'granted') (await navigator.serviceWorker.ready).showNotification(r.title, { body: 'Beginnt gleich' + (r.info ? ' · ' + r.info : ''), icon: 'icons/icon-192.png' });
        else toast(`${r.title} beginnt gleich`, 10000);
      } catch { toast(`${r.title} beginnt gleich`, 10000); }
    }, due));
  }
}

// ------------------------------------------------------------------ Start
async function afterLogin() {
  try {
    state.settings = await store.loadSettings();
  } catch (e) {
    toast('Einstellungen konnten nicht geladen werden: ' + e.message, 6000);
  }
  applyDisplay();
  await Promise.all([loadReminders(), loadGroups()]);
  if (!state.settings.favSports.length && !state.settings.favLeagues.length) state.tab = 'favs';
  render();
  liveTick();
}

async function main() {
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => { state.tab = b.dataset.tab; window.scrollTo(0, 0); render(); }));
  $('#refresh').addEventListener('click', refreshAll);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  $('#view').innerHTML = skeleton(5);
  const [user] = await Promise.all([
    store.init((event) => {
      if (event === 'PASSWORD_RECOVERY') { state.recovery = true; render(); }
      if (event === 'SIGNED_OUT') render();
    }),
    loadData(),
  ]);
  if (user) await afterLogin();
  else render();

  // Täglich frische Daten, auch wenn die App lange offen ist
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    const age = Date.now() - Date.parse(state.data.generatedAt || 0);
    if (age > 6 * 3600000) loadData().then(render).then(liveTick);
    else liveTick();
  });
  setInterval(liveTick, 60000);
}

main();
