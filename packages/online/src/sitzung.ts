import { redeemMac, validRedeemKey } from './redeem';

/*
 * Bezahlte Spielzeit-Sitzung (Startseite → „Seiten“ → Brett & Blatt für 1 ⭐ = 5 Minuten): Home Assistant bucht den Stern
 * ab und hängt an die Adresse `?sitzung=<bis>.<unterschrift>`. Der Spieleserver prüft die Unterschrift und sagt, wie
 * viele Sekunden noch bleiben; die App zeigt den Rest an und sperrt sich bei Ablauf selbst.
 *
 * Form: `<bis>.<Unterschrift>`
 *   - bis: Unix-Zeit in Sekunden (10 bis 11 Ziffern), bis wann die Sitzung gilt
 *   - Unterschrift: die ersten 32 Hex-Zeichen von HMAC-SHA256(Schlüssel `BACKZEIT_KEY`, `SESSION_DOMAIN` + `<bis>`)
 * Kein Kind, kein Pass, kein Name im Link. Ohne den Parameter ist Brett & Blatt wie immer offen: Die Sitzung begrenzt
 * nur, was über die Kachel gestartet wird (Entscheidung Cornelius 25.12.2026).
 */

/** Trennt diese Unterschriften von allen anderen, die derselbe Schlüssel je machen könnte. */
export const SESSION_DOMAIN = 'brett-und-blatt:sitzung:';
/** Weiter in der Zukunft darf `bis` nicht liegen (Sekunden); schützt vor Uhr-Fehlern und falschen Links. */
export const SESSION_MAX_SECONDS = 3600;

export interface SessionLink {
  /** Unix-Zeit (Sekunden), bis wann die Sitzung gilt. */
  until: number;
  mac: string;
}

export type SessionReply = { ok: true; rest: number } | { ok: false; error: 'aus' | 'body' | 'invalid' | 'expired' | 'rate' };

const LINK_PATTERN = /^([1-9][0-9]{9,10})\.([0-9a-f]{32})$/;

/** Liest den Wert von `?sitzung=`; prüft nur die Form, nicht die Unterschrift. */
export function parseSessionLink(input: unknown): SessionLink | null {
  if (typeof input !== 'string' || input.length > 60) return null;
  const match = LINK_PATTERN.exec(input.trim().toLowerCase());
  return match ? { until: Number(match[1]), mac: match[2]! } : null;
}

/** Gegenstück zum Skript in Home Assistant – nur für Tests. */
export async function makeSessionLink(keyHex: string, until: number): Promise<string> {
  if (!Number.isInteger(until) || until < 1e9) throw new Error('Ungültiges Ende');
  return `${until}.${await redeemMac(keyHex, String(until), SESSION_DOMAIN)}`;
}

function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Prüft die Unterschrift und rechnet mit der Uhr des Servers: `rest` in ganzen Sekunden (aufgerundet, mindestens 1).
 * Abgelaufen heißt `expired`; eine falsche Unterschrift oder ein Ende weit in der Zukunft heißt `invalid`.
 */
export async function checkSession(link: SessionLink, keyHex: string | undefined, nowMs: number): Promise<SessionReply> {
  if (!validRedeemKey(keyHex)) return { ok: false, error: 'aus' };
  if (!sameHex(await redeemMac(keyHex, String(link.until), SESSION_DOMAIN), link.mac)) return { ok: false, error: 'invalid' };
  const rest = link.until - nowMs / 1000;
  if (rest > SESSION_MAX_SECONDS) return { ok: false, error: 'invalid' };
  if (rest <= 0) return { ok: false, error: 'expired' };
  return { ok: true, rest: Math.max(1, Math.ceil(rest)) };
}
