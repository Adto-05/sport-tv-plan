// Tabellen und letzte Ergebnisse (ESPN und OpenLigaDB, beide kostenlos und direkt im Browser abrufbar)
import { LEAGUE_BY_ID } from '../shared/catalog.js';

const DAY = 86400000;
const TEAM_SPORTS = new Set(['fussball', 'basketball', 'eishockey', 'football', 'baseball', 'handball']);
const NO_TABLE = new Set(['dfbpokal', 'gersupercup', 'dfbpokalf', 'dfbteam', 'dfbteamf', 'wfriendly', 'clubwm', 'pdcwm']);

async function getJson(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

export function tableLeague(id) {
  const l = LEAGUE_BY_ID[id];
  if (!l || !TEAM_SPORTS.has(l.sport)) return false;
  return l.source.type === 'espn' || l.source.type === 'openliga';
}

export const hasStandings = (id) => tableLeague(id) && !NO_TABLE.has(id);

function seasonOf(l, now = Date.now()) {
  if (l.source.season) return l.source.season;
  const d = new Date(now);
  return d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
}

// --------------------------------------------------- Tabellen
export function parseEspnStandings(j, sport) {
  const groups = j.children?.length ? j.children : [j];
  return groups.map((g) => {
    const entries = g.standings?.entries || [];
    const rows = entries.map((e, i) => {
      const st = Object.fromEntries((e.stats || []).map((s) => [s.name, s]));
      const v = (k) => st[k]?.value;
      const d = (k) => st[k]?.displayValue;
      const w = v('wins') ?? 0;
      const l = v('losses') ?? 0;
      const t = v('ties') ?? 0;
      return {
        rank: v('rank') || v('playoffSeed') || i + 1,
        team: e.team?.displayName || e.team?.name || '',
        gp: v('gamesPlayed') ?? w + l + t,
        w, d: t, l,
        diff: d('pointDifferential') ?? '',
        pts: sport === 'fussball' ? v('points') : null,
        pct: sport !== 'fussball' ? d('winPercent') : null,
        gb: d('gamesBehind') ?? null,
        note: e.note?.description || '',
        color: e.note?.color || '',
      };
    }).sort((a, b) => a.rank - b.rank);
    return { name: g.name || '', rows };
  }).filter((g) => g.rows.length);
}

export function parseOpenLigaTable(j) {
  return [{
    name: '',
    rows: (j || []).map((t, i) => ({ rank: i + 1, team: t.teamName, gp: t.matches, w: t.won, d: t.draw, l: t.lost, diff: (t.goalDiff > 0 ? '+' : '') + t.goalDiff, goals: `${t.goals}:${t.opponentGoals}`, pts: t.points })),
  }].filter((g) => g.rows.length);
}

export async function loadStandings(id) {
  const l = LEAGUE_BY_ID[id];
  if (l.source.type === 'espn') return parseEspnStandings(await getJson(`https://site.api.espn.com/apis/v2/sports/${l.source.path}/standings`), l.sport);
  return parseOpenLigaTable(await getJson(`https://api.openligadb.de/getbltable/${l.source.key}/${seasonOf(l)}`));
}

// --------------------------------------------------- Ergebnisse der letzten Tage
const ymd = (t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');

export async function loadResults(id, days = 7, now = Date.now()) {
  const l = LEAGUE_BY_ID[id];
  const out = [];
  if (l.source.type === 'espn') {
    // ESPN kann nur ganze Monate (JJJJMM); bei Monatswechsel beide holen
    const months = [...new Set([ymd(now - days * DAY).slice(0, 6), ymd(now).slice(0, 6)])];
    const evs = [];
    for (const m of months) evs.push(...((await getJson(`https://site.api.espn.com/apis/site/v2/sports/${l.source.path}/scoreboard?dates=${m}&limit=1000`)).events || []));
    for (const e of evs) {
      const t = Date.parse(e.date);
      if (e.status?.type?.state !== 'post' || t < now - days * DAY || t > now) continue;
      const c = e.competitions?.[0];
      const h = c?.competitors?.find((x) => x.homeAway === 'home');
      const a = c?.competitors?.find((x) => x.homeAway === 'away');
      if (!h || !a) continue;
      out.push({ start: e.date, home: h.team?.displayName, away: a.team?.displayName, sh: h.score, sa: a.score, note: /OT|SO|AET|Pen/i.test(e.status?.type?.shortDetail || '') ? e.status.type.shortDetail : '' });
    }
  } else {
    const j = await getJson(`https://api.openligadb.de/getmatchdata/${l.source.key}/${seasonOf(l)}`);
    for (const m of j || []) {
      const t = Date.parse(m.matchDateTimeUTC);
      if (!m.matchIsFinished || t < now - days * DAY || t > now) continue;
      const end = (m.matchResults || []).find((r) => r.resultTypeID === 2) || (m.matchResults || []).at(-1);
      if (!end) continue;
      out.push({ start: m.matchDateTimeUTC, home: m.team1?.teamName, away: m.team2?.teamName, sh: end.pointsTeam1, sa: end.pointsTeam2, note: '' });
    }
  }
  return out.sort((a, b) => b.start.localeCompare(a.start));
}
