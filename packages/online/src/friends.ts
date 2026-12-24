/*
 * Freunde und Anwesenheit (#1120): Der Server sieht nichts außer undurchsichtigen Fächern.
 *
 * Zwei Freunde teilen ein Geheimnis (ausgetauscht über den Freundescode, siehe `pairing.ts`). Daraus leitet jedes Gerät
 * zwei Fächer ab – eins je Seite – und einen Schlüssel. In sein Fach schreibt jede Seite einen verschlüsselten Zettel
 * (Name, Bild und, nur wenn eingeschaltet, wo sie gerade ist). Der Server speichert je Fach nur Kennung, Datensalat und
 * Zeitpunkt; wer mit wem befreundet ist und wer wo ist, weiß er nicht. Reine Logik ohne Anbieterbindung; Speicher im
 * Durable Object `FriendBoard` des Servers.
 */

import type { PushSubscriptionData } from './push';

/** Kennung eines Fachs: 32 zufällig wirkende Bytes, base64url (43 Zeichen). */
export const FRIEND_SLOT_PATTERN = /^[A-Za-z0-9_-]{43}$/;
/** Verschlüsselter Zettel: base64url-Teile mit Punkten (Kopf.Datensalat), höchstens so viele Zeichen. */
export const FRIEND_DATA_MAX = 4096;
const FRIEND_DATA_PATTERN = /^[A-Za-z0-9_.-]+$/;
/** So viele Fächer liest ein Abruf höchstens (Freundesliste). */
export const FRIEND_READ_MAX = 64;
/** Unberührte Fächer verschwinden nach dieser Zeit. */
export const FRIEND_KEEP_MS = 120 * 24 * 60 * 60 * 1000;
/** Die Fächer verteilen sich auf so viele Speicher (nach dem ersten Zeichen). */
export const FRIEND_SHARDS = 16;

export interface FriendEntry {
  data: string;
  /** Zeitpunkt des Schreibens (Server). */
  at: number;
}

export const isFriendSlot = (value: unknown): value is string => typeof value === 'string' && FRIEND_SLOT_PATTERN.test(value);
export const isFriendData = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= FRIEND_DATA_MAX && FRIEND_DATA_PATTERN.test(value);

/** In welchem Speicher ein Fach liegt. */
export function friendShard(slot: string): number {
  return slot.charCodeAt(0) % FRIEND_SHARDS;
}

/** Abruf: eine Liste verschiedener, gültiger Fächer (höchstens `FRIEND_READ_MAX`); sonst null. */
export function parseFriendRead(body: unknown): string[] | null {
  const slots = (body as { slots?: unknown } | null)?.slots;
  if (!Array.isArray(slots) || slots.length === 0 || slots.length > FRIEND_READ_MAX) return null;
  if (!slots.every(isFriendSlot)) return null;
  return [...new Set(slots)];
}

/** Schreiben: nur ein gültiger Zettel. */
export function parseFriendWrite(body: unknown): string | null {
  const data = (body as { data?: unknown } | null)?.data;
  return isFriendData(data) ? data : null;
}

/** Ist ein Fach so lange unberührt, dass es weg darf? */
export const isFriendEntryStale = (entry: FriendEntry, now: number): boolean => now >= entry.at + FRIEND_KEEP_MS;

/** Fächer nach Speicher gruppieren, damit ein Abruf je Speicher nur einmal fragt. */
export function groupByShard(slots: readonly string[]): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const slot of slots) {
    const shard = friendShard(slot);
    out.set(shard, [...(out.get(shard) ?? []), slot]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Klingel (#2383): Mitteilung bei einer Einladung, auch bei geschlossener App (Schalter `freunde-mitteilung`).
// Je Freundschaft und Seite eine eigene Kennung (aus dem Geheimnis abgeleitet, nicht die des Zettels). Darunter liegen
// nur Push-Abos, deren Meldezeit und die Zeit der letzten Mitteilung – keine Namen, kein Tisch, kein Spiel.

/** So lange bleibt ein Abo ohne erneute Meldung liegen (die App meldet es beim Öffnen neu). */
export const RING_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
/** Höchstens eine Mitteilung je Kennung in diesem Zeitraum. */
export const RING_LIMIT_MS = 5 * 60 * 1000;
/** So viele Geräte eines Passes je Freundschaft; das älteste fällt heraus. */
export const RING_SUBS_MAX = 3;
/** So lange hält der Push-Dienst die Mitteilung vor: so lange, wie die Einladung gilt (`INVITE_TTL_MS`). */
export const RING_TTL_S = 15 * 60;

export interface RingEntry {
  subs: { sub: PushSubscriptionData; at: number }[];
  /** Letzte Mitteilung. */
  rungAt?: number;
}

/** Verworfen, was zu alt ist; `null`, wenn kein Abo übrig ist. */
export function pruneRing(entry: RingEntry, now: number): RingEntry | null {
  const subs = entry.subs.filter((s) => now - s.at < RING_KEEP_MS);
  return subs.length > 0 ? { ...entry, subs } : null;
}

export function addRingSub(entry: RingEntry | null, sub: PushSubscriptionData, now: number): RingEntry {
  const others = (entry ? (pruneRing(entry, now)?.subs ?? []) : []).filter((s) => s.sub.endpoint !== sub.endpoint);
  return { ...(entry?.rungAt !== undefined ? { rungAt: entry.rungAt } : {}), subs: [...others, { sub, at: now }].slice(-RING_SUBS_MAX) };
}

/** Ohne `endpoint` alle Abos (Freund entfernt); `null`: der Eintrag kann weg. */
export function removeRingSub(entry: RingEntry, endpoint: string | null): RingEntry | null {
  const subs = endpoint === null ? [] : entry.subs.filter((s) => s.sub.endpoint !== endpoint);
  return subs.length > 0 ? { ...entry, subs } : null;
}

/** Darf jetzt geklingelt werden? Dann der Eintrag mit neuer Zeit, sonst `null`. */
export function claimRing(entry: RingEntry, now: number): RingEntry | null {
  const kept = pruneRing(entry, now);
  if (!kept || (kept.rungAt !== undefined && now - kept.rungAt < RING_LIMIT_MS)) return null;
  return { ...kept, rungAt: now };
}
