/*
 * Freunde und Anwesenheit (#1120): Der Server sieht nichts außer undurchsichtigen Fächern.
 *
 * Zwei Freunde teilen ein Geheimnis (ausgetauscht über den Freundescode, siehe `pairing.ts`). Daraus leitet jedes Gerät
 * zwei Fächer ab – eins je Seite – und einen Schlüssel. In sein Fach schreibt jede Seite einen verschlüsselten Zettel
 * (Name, Bild und, nur wenn eingeschaltet, wo sie gerade ist). Der Server speichert je Fach nur Kennung, Datensalat und
 * Zeitpunkt; wer mit wem befreundet ist und wer wo ist, weiß er nicht. Reine Logik ohne Anbieterbindung; Speicher im
 * Durable Object `FriendBoard` des Servers.
 */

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
