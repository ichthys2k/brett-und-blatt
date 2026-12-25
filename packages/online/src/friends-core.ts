/*
 * Freunde und Anwesenheit (#1120), reine Logik ohne Browser: Freundesliste (wandert im Pass-Block „freunde“
 * zwischen Geräten), Zettel (was ein Freund über sich verrät) und wie die Anwesenheit angezeigt wird.
 * Verschlüsselung in `friends-crypto.ts`; Netz und Speicher je App (Web: `apps/web/src/lib/friends.ts`, VR: `apps/xr/src/vr-friends.ts`), Server in `packages/online/src/friends.ts`.
 */
import { isRoomInvite, parseRoomCode } from './codes';
import { sanitizeRank, type RankStats } from './rank';

/** Ein Freund auf diesem Pass. `side`: a = hat den Code gezeigt, b = hat ihn eingegeben (bestimmt die Fächer). */
export interface Friend {
  id: string;
  /** Gemeinsames Geheimnis, 32 Bytes base64url. */
  secret: string;
  side: 'a' | 'b';
  name: string;
  avatar: string;
  since: number;
  /** Letzte Änderung (für den Abgleich zwischen Geräten). */
  changed: number;
  /** Gelöscht (Löschvermerk, damit kein Gerät den Freund zurückbringt). */
  deleted?: true;
}

export const FRIEND_MAX = 50;
/** Kennung eines Vorgangs „Freundescode“ auf dem Kopplungsweg (statt eines Gerätenamens). */
export const FRIEND_DEVICE = 'Freundschaft';

const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const ID_PATTERN = /^[a-z0-9]{8,32}$/;

const cleanText = (value: unknown, max: number, fallback: string): string => {
  if (typeof value !== 'string') return fallback;
  const text = value.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);
  return text || fallback;
};

export function sanitizeFriend(value: unknown): Friend | null {
  const v = value as Partial<Friend> | null;
  if (!v || typeof v !== 'object' || typeof v.id !== 'string' || !ID_PATTERN.test(v.id)) return null;
  if (typeof v.secret !== 'string' || !SECRET_PATTERN.test(v.secret) || (v.side !== 'a' && v.side !== 'b')) return null;
  const since = typeof v.since === 'number' && Number.isFinite(v.since) ? v.since : 0;
  const changed = typeof v.changed === 'number' && Number.isFinite(v.changed) ? v.changed : since;
  return { id: v.id, secret: v.secret, side: v.side, name: cleanText(v.name, 24, 'Freund'), avatar: cleanText(v.avatar, 8, '🙂'), since, changed, ...(v.deleted ? { deleted: true as const } : {}) };
}

export function sanitizeFriends(value: unknown): Friend[] {
  if (!Array.isArray(value)) return [];
  const byId = new Map<string, Friend>();
  for (const item of value) {
    const friend = sanitizeFriend(item);
    if (friend && (!byId.has(friend.id) || byId.get(friend.id)!.changed < friend.changed)) byId.set(friend.id, friend);
  }
  return [...byId.values()].sort((a, b) => a.since - b.since || a.id.localeCompare(b.id)).slice(0, FRIEND_MAX * 2);
}

/** Zwei Stände zusammenführen: je Freund gilt die jüngere Änderung (auch ein Löschvermerk). */
export function mergeFriends(remote: Friend[], local: Friend[]): Friend[] {
  return sanitizeFriends([...remote, ...local]);
}

export function sameFriends(a: Friend[], b: Friend[]): boolean {
  return JSON.stringify(sanitizeFriends(a)) === JSON.stringify(sanitizeFriends(b));
}

export const activeFriends = (list: Friend[]): Friend[] => list.filter((f) => !f.deleted);

// ---------------------------------------------------------------------------
// Zettel

export type PresenceWhere = 'online' | 'raum' | 'partie' | 'taverne';

/** Wo jemand gerade ist. Raumcodes nur bei Räumen; `open`: öffentlich (direkt nachkommen), sonst anklopfen. */
export interface Presence {
  where: PresenceWhere;
  game?: string;
  code?: string;
  open?: boolean;
  /** Läuft die Partie schon (man käme als Zuschauer)? */
  running?: boolean;
}

export interface Note {
  v: 1;
  name: string;
  avatar: string;
  /** Zeitpunkt des Schreibens (Gerät). */
  at: number;
  presence?: Presence;
  /** Einladung an einen Tisch, nur im Zettel an genau diesen Freund. Feste Angaben, kein Freitext. */
  invite?: Invite;
  /** Zahlen der Tafelrunden-Rangliste, nur wenn eingeschaltet (Standard aus). Vom Gerät des Freundes behauptet. */
  rank?: RankStats;
}

export interface Invite {
  /** Raumcode des Tisches. */
  code: string;
  /** Spiel-id; den Namen schlägt das empfangende Gerät selbst nach. */
  game?: string;
  /** Einladungsschlüssel des privaten Raums: damit kommt der Freund ohne Anklopfen herein. */
  key?: string;
  /** Zeitpunkt der Einladung (Gerät). */
  at: number;
}

/** So lange gilt eine Einladung. */
export const INVITE_TTL_MS = 15 * 60 * 1000;

/** Die Einladung auf dem Zettel, solange sie gilt (auch bei leicht falsch gehenden Uhren nicht ewig). */
export const inviteOf = (note: Note | null | undefined, now: number): Invite | null => (note?.invite && Math.abs(now - note.invite.at) < INVITE_TTL_MS ? note.invite : null);

/** Ohne neuen Zettel gilt die Anwesenheit nach dieser Zeit als vorbei (der Zettel wird jede Minute erneuert). */
export const PRESENCE_FRESH_MS = 3 * 60 * 1000;
/** So oft erneuert ein Gerät seinen Zettel, solange die Anwesenheit eingeschaltet ist. */
export const PRESENCE_EVERY_MS = 60 * 1000;

const WHERE: readonly PresenceWhere[] = ['online', 'raum', 'partie', 'taverne'];

export function sanitizeNote(value: unknown): Note | null {
  const v = value as Partial<Note> | null;
  if (!v || typeof v !== 'object' || v.v !== 1 || typeof v.at !== 'number' || !Number.isFinite(v.at)) return null;
  const note: Note = { v: 1, name: cleanText(v.name, 24, 'Freund'), avatar: cleanText(v.avatar, 8, '🙂'), at: v.at };
  const p = v.presence as Partial<Presence> | undefined;
  if (p && typeof p === 'object' && WHERE.includes(p.where as PresenceWhere)) {
    const code = typeof p.code === 'string' ? parseRoomCode(p.code) : null;
    note.presence = {
      where: p.where as PresenceWhere,
      ...(typeof p.game === 'string' ? { game: cleanText(p.game, 40, '') } : {}),
      ...(code && (p.where === 'raum' || p.where === 'taverne') ? { code } : {}),
      ...(p.open === true ? { open: true } : {}),
      ...(p.running === true ? { running: true } : {}),
    };
  }
  const i = v.invite as Partial<Invite> | undefined;
  if (i && typeof i === 'object' && typeof i.code === 'string' && typeof i.at === 'number' && Number.isFinite(i.at)) {
    const code = parseRoomCode(i.code);
    const game = typeof i.game === 'string' && /^[a-z0-9-]{1,40}$/.test(i.game) ? i.game : undefined;
    if (code) note.invite = { code, at: i.at, ...(game ? { game } : {}), ...(isRoomInvite(i.key) ? { key: i.key } : {}) };
  }
  if (v.rank && typeof v.rank === 'object') {
    const rank = sanitizeRank(v.rank);
    if (rank.games > 0) note.rank = rank;
  }
  return note;
}

/** Ist die Anwesenheit auf diesem Zettel noch frisch? */
export const presenceOf = (note: Note | null | undefined, now: number): Presence | null => (note?.presence && now - note.at < PRESENCE_FRESH_MS ? note.presence : null);

/** Kurzer Text zur Anwesenheit eines Freundes. */
export function presenceText(note: Note | null | undefined, now: number): string {
  const p = presenceOf(note, now);
  if (!p) return 'nicht sichtbar';
  if (p.where === 'taverne') return 'in der Taverne';
  if (p.where === 'raum') return p.running ? `spielt ${p.game ?? 'gerade'} (Tisch)` : p.game ? `wartet am Tisch auf ${p.game}` : 'an einem Tisch';
  if (p.where === 'partie') return p.game ? `spielt ${p.game}` : 'spielt gerade';
  return 'online';
}

/** Kann man nachkommen – direkt (öffentlicher Raum, Taverne) oder nur mit Anfrage an die Raumleitung? */
export function followMode(note: Note | null | undefined, now: number): 'direct' | 'knock' | null {
  const p = presenceOf(note, now);
  if (!p?.code) return null;
  return p.open || p.where === 'taverne' ? 'direct' : 'knock';
}
