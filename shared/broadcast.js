// Verbindet Rechte-Tabelle (DE/AT/CH) und Senderangaben der Datenquelle (z. B. ESPN für die USA).
import { rightsFor } from './rights.js';
import { SERVICE_BY_ID, matchService, hasService } from './services.js';

export function broadcastsFor(ev) {
  const out = rightsFor(ev).map((r) => ({ ...r, name: SERVICE_BY_ID[r.svc]?.name || r.svc }));
  for (const t of ev.tv || []) {
    out.push({ c: t.c, svc: matchService(t.n, t.c), name: t.n, note: 'laut Datenquelle für dieses Spiel', partial: false, origin: 'source' });
  }
  return out;
}

// yes = sicher mit eigenen Abos, maybe = nur "teilweise"-Treffer, no = Sender bekannt, aber kein Abo, unknown = keine Senderinfo
export function availability(broadcasts, userServices) {
  if (!broadcasts.length) return 'unknown';
  const owned = broadcasts.filter((b) => hasService(userServices, b.svc));
  if (owned.some((b) => !b.partial)) return 'yes';
  if (owned.length) return 'maybe';
  return 'no';
}
