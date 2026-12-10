// Liveticker: eigener Ticker aus freien Daten (ESPN, OpenLigaDB), sonst Link zu einem guten externen Ticker.
import { LEAGUE_BY_ID } from '../shared/catalog.js';
import { icon } from './icons.js';
const EXT_ICON = icon('external');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function getJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// Kann die App für dieses Spiel einen eigenen Ticker zeigen?
export function hasOwnTicker(ev) {
  const t = LEAGUE_BY_ID[ev.league]?.source.type;
  return (t === 'espn' && !!espnId(ev)) || (t === 'openliga' && !!oldbId(ev));
}

const espnId = (ev) => ev.id.match(/^espn:[^:]+:(\d+)$/)?.[1];
const oldbId = (ev) => ev.id.match(/^oldb:[^:]+:(\d+)$/)?.[1];

// Externer Ticker, wenn es keinen eigenen gibt (oder zusätzlich)
export function externalTicker(ev) {
  const l = LEAGUE_BY_ID[ev.league];
  const t = l?.source.type;
  const q = encodeURIComponent(`${ev.title} live ticker`);
  if (t === 'ibu') return { url: 'https://www.biathlonresults.com/', label: 'IBU Live-Ergebnisse' };
  if (t === 'fis') return { url: 'https://live.fis-ski.com/', label: 'FIS Live-Timing' };
  if (t === 'jolpica') return { url: 'https://www.formula1.com/en/timing/f1-live', label: 'F1 Live-Timing' };
  if (t === 'ehf') return { url: l.source.host + '/', label: 'EHF Live-Ticker' };
  if (t === 'ihf') return { url: l.source.base, label: 'IHF Spielcenter' };
  return { url: `https://www.google.com/search?q=${q}`, label: 'Google-Liveticker' };
}

// ------------------------------------------------------------ ESPN
const SOCCER = {
  goal: ['⚽', 'Tor'], 'goal---header': ['⚽', 'Kopfballtor'], 'goal---free-kick': ['⚽', 'Freistoßtor'], 'penalty---scored': ['⚽', 'Elfmetertor'],
  'own-goal': ['⚽', 'Eigentor'], 'penalty---missed': ['❌', 'Elfmeter verschossen'], 'penalty---saved': ['🧤', 'Elfmeter gehalten'],
  'yellow-card': ['🟨', 'Gelbe Karte'], 'red-card': ['🟥', 'Rote Karte'], 'yellow-red-card': ['🟨🟥', 'Gelb-Rot'],
  substitution: ['🔁', 'Wechsel'], kickoff: ['▶️', 'Anpfiff'], halftime: ['⏸️', 'Halbzeit'], 'end-regular-time': ['⏹️', 'Ende der regulären Spielzeit'],
  'full-time': ['🏁', 'Abpfiff'], 'start-2nd-half': ['▶️', 'Beginn 2. Halbzeit'], 'var-decision': ['📺', 'VAR'],
};

function soccerItem(k) {
  const type = k.type?.type || '';
  const [icon, label] = SOCCER[type] || (/goal/.test(type) ? ['⚽', 'Tor'] : ['•', k.type?.text || '']);
  const who = (k.participants || []).map((p) => p.athlete?.displayName).filter(Boolean);
  let txt = label;
  if (type === 'substitution' && who.length >= 2) txt += `: ${who[0]} für ${who[1]}`;
  else if (who.length) txt += `: ${who.join(', ')}`;
  if (k.team?.displayName && !/kickoff|halftime|full-time|end-regular|start-2nd/.test(type)) txt += ` (${k.team.displayName})`;
  return { clock: k.clock?.displayValue || '', icon, text: txt, big: /goal|penalty---scored/.test(type) };
}

function periodLabel(sport, n) {
  if (!n) return '';
  if (sport === 'eishockey') return n > 3 ? 'OT' : `${n}. Drittel`;
  if (sport === 'baseball') return `${n}. Inning`;
  return n > 4 ? 'OT' : `${n}. Viertel`;
}

export function espnTickerItems(ev, s) {
  const items = [];
  if (s.keyEvents?.length) {
    for (const k of s.keyEvents) items.push(soccerItem(k));
  } else if (s.plays?.length) {
    // Basketball/Eishockey/Baseball: Punkte zuerst hervorheben, die letzten 60 Aktionen
    for (const p of s.plays.slice(-60)) {
      items.push({
        clock: [periodLabel(ev.sport, p.period?.number), p.clock?.displayValue].filter(Boolean).join(' '),
        icon: p.scoringPlay ? '🔥' : '•',
        text: p.text || p.type?.text || '',
        score: p.awayScore != null ? `${p.homeScore}:${p.awayScore}` : '',
        big: !!p.scoringPlay,
      });
    }
  } else if (s.scoringPlays?.length || s.drives) {
    for (const p of s.scoringPlays || []) {
      items.push({ clock: [periodLabel(ev.sport, p.period?.number), p.clock?.displayValue].filter(Boolean).join(' '), icon: '🏈',
        text: `${p.type?.text ? p.type.text + ': ' : ''}${p.text || ''}`, score: p.awayScore != null ? `${p.homeScore}:${p.awayScore}` : '', big: true });
    }
    const cur = s.drives?.current;
    if (cur?.description) items.push({ clock: 'jetzt', icon: '▶️', text: `Aktueller Drive ${cur.team?.displayName ? '(' + cur.team.displayName + ')' : ''}: ${cur.description}`, big: false });
  }
  return items.reverse(); // neueste oben
}

function espnHeader(s) {
  const c = s.header?.competitions?.[0];
  if (!c) return null;
  const h = c.competitors?.find((x) => x.homeAway === 'home');
  const a = c.competitors?.find((x) => x.homeAway === 'away');
  const st = c.status?.type || {};
  return { home: h?.team?.displayName, away: a?.team?.displayName, sh: h?.score, sa: a?.score, state: st.state, detail: st.shortDetail || st.detail || '' };
}

// ------------------------------------------------------------ OpenLigaDB
export function oldbTickerItems(m) {
  const items = [];
  const goals = [...(m.goals || [])].sort((x, y) => (x.matchMinute ?? 0) - (y.matchMinute ?? 0));
  for (const g of goals) {
    const extra = [g.isPenalty ? 'Elfmeter' : '', g.isOwnGoal ? 'Eigentor' : '', g.isOvertime ? 'Verlängerung' : ''].filter(Boolean).join(', ');
    items.push({ clock: g.matchMinute != null ? `${g.matchMinute}'` : '', icon: '⚽', text: `Tor: ${g.goalGetterName || 'unbekannt'}${extra ? ' (' + extra + ')' : ''}`, score: `${g.scoreTeam1}:${g.scoreTeam2}`, big: true });
  }
  if (!goals.length) {
    for (const r of [...(m.matchResults || [])].sort((x, y) => (x.resultOrderID || 0) - (y.resultOrderID || 0))) {
      items.push({ clock: '', icon: '📋', text: r.resultName || 'Zwischenstand', score: `${r.pointsTeam1}:${r.pointsTeam2}`, big: false });
    }
  }
  return items.reverse();
}

// ------------------------------------------------------------ Laden
export async function loadTicker(ev) {
  const l = LEAGUE_BY_ID[ev.league];
  if (l?.source.type === 'espn') {
    const s = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${l.source.path}/summary?event=${espnId(ev)}`);
    const h = espnHeader(s);
    return {
      head: h && { home: h.home || ev.home, away: h.away || ev.away, score: h.state !== 'pre' && h.sh != null ? `${h.sh} : ${h.sa}` : '', detail: h.state === 'pre' ? 'noch nicht begonnen' : h.state === 'post' ? 'beendet' : h.detail },
      live: h?.state === 'in',
      items: espnTickerItems(ev, s),
      note: 'Daten: ESPN (Spielernamen und Spielzüge teils auf Englisch)',
    };
  }
  if (l?.source.type === 'openliga') {
    const m = await getJson(`https://api.openligadb.de/getmatchdata/${oldbId(ev)}`);
    const last = [...(m.goals || [])].sort((x, y) => (x.scoreTeam1 + x.scoreTeam2) - (y.scoreTeam1 + y.scoreTeam2)).at(-1);
    const end = (m.matchResults || []).find((r) => r.resultTypeID === 2);
    const started = Date.parse(m.matchDateTimeUTC) <= Date.now();
    const score = last ? `${last.scoreTeam1} : ${last.scoreTeam2}` : end ? `${end.pointsTeam1} : ${end.pointsTeam2}` : started ? '0 : 0' : '';
    return {
      head: { home: m.team1?.teamName || ev.home, away: m.team2?.teamName || ev.away, score, detail: m.matchIsFinished ? 'beendet' : started ? 'läuft' : 'noch nicht begonnen' },
      live: started && !m.matchIsFinished,
      items: oldbTickerItems(m),
      note: 'Daten: OpenLigaDB (von Fans gepflegt, Torschützen manchmal mit Verzögerung)',
    };
  }
  return null;
}

export function renderTicker(ev, t, ext) {
  const head = t?.head;
  return `
    <div class="tk-head">
      ${head ? `<div class="tk-row"><span class="tk-team">${esc(head.home)}</span><span class="tk-score">${esc(head.score || '–')}</span><span class="tk-team r">${esc(head.away)}</span></div>
      <div class="tk-detail">${t.live ? '<span class="live">LIVE</span> ' : ''}${esc(head.detail)}</div>` : `<div class="tk-title">${esc(ev.title)}</div>`}
    </div>
    ${t?.items?.length ? `<ol class="tk-list">${t.items.map((i) => `<li class="${i.big ? 'big' : ''}"><span class="tk-clock">${esc(i.clock)}</span><span class="tk-icon">${i.icon}</span><span class="tk-text">${esc(i.text)}</span>${i.score ? `<span class="tk-sc">${esc(i.score)}</span>` : ''}</li>`).join('')}</ol>`
      : `<p class="muted">${t ? 'Noch keine Ereignisse.' : 'Für dieses Spiel gibt es keinen freien Live-Datenstrom. Nutze den Ticker unten.'}</p>`}
    ${t?.note ? `<p class="small muted">${esc(t.note)}${t.live ? ' · aktualisiert sich alle 30 Sekunden' : ''}</p>` : ''}
    <a class="btn" href="${esc(ext.url)}" target="_blank" rel="noopener">${EXT_ICON} ${t ? 'Weiterer Ticker' : 'Liveticker'}: ${esc(ext.label)}</a>`;
}
