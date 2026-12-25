import { type SessionReply } from '@brett-und-blatt/online';

/*
 * Bezahlte Spielzeit-Sitzung (`?sitzung=<bis>.<Unterschrift>`, von der Startseite nach dem Kauf von 1 ⭐ gesetzt).
 * Der Server prüft die Unterschrift und nennt die Restzeit nach seiner Uhr (`POST /sitzung`); die App zählt dann
 * mit der eigenen, gleichmäßigen Uhr (`performance.now`) herunter und sperrt sich bei Ablauf. Ohne Parameter bleibt
 * alles wie bisher. Neuladen mit demselben Link zeigt nur die Restzeit bzw. „Zeit ist um“, nie neue Zeit.
 */

export type SessionAnswer = { kind: 'ok'; rest: number } | { kind: 'expired' | 'invalid' | 'offline' };

/** Wert von `?sitzung=` aus `location.search`, sonst `null` (dann ist Brett & Blatt offen wie immer). */
export function sessionParam(search: string): string | null {
  const value = new URLSearchParams(search).get('sitzung');
  return value === null ? null : value;
}

/** Fragt den Spieleserver (`POST /sitzung`). Wirft nie. Ohne Server oder bei Netzfehlern: `offline`. */
export async function askSession(server: string | null, value: string, fetchImpl: typeof fetch): Promise<SessionAnswer> {
  if (!server) return { kind: 'offline' };
  let response: Response;
  try {
    response = await fetchImpl(`${server.replace(/\/$/, '')}/sitzung`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sitzung: value }) });
  } catch {
    return { kind: 'offline' };
  }
  let reply: SessionReply | null = null;
  try {
    reply = (await response.json()) as SessionReply;
  } catch {
    reply = null;
  }
  if (reply?.ok === true && Number.isFinite(reply.rest) && reply.rest > 0) return { kind: 'ok', rest: reply.rest };
  if (reply && reply.ok === false) {
    if (reply.error === 'expired') return { kind: 'expired' };
    if (reply.error === 'invalid' || reply.error === 'body') return { kind: 'invalid' };
  }
  return { kind: 'offline' };
}

/** 192 → „3:12“. */
export function formatRest(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
