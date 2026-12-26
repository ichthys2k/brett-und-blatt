/*
 * Meine laufenden Partien (#687): Online-Räume, in denen man selbst sitzt, als kleine Liste auf dem Gerät. Rein,
 * damit Aufnehmen, Vergessen und Altern ohne Browser testbar sind; den Speicher liefert `lib/myRooms.ts`.
 */

export interface MyRoom {
  code: string;
  gameId: string | null;
  /** Spielname oder bei Turnier-Partien die Bezeichnung des Spiels. */
  name: string;
  emoji: string;
  /** In der Lobby oder läuft schon. */
  phase: 'lobby' | 'playing';
  /** Fernpartie (#242): bleibt länger in der Liste. */
  correspondence?: boolean;
  /** Zuletzt im Raum gesehen (ms seit 1970). */
  seenAt: number;
}

export const MY_ROOMS_MAX = 12;
const DAY = 24 * 60 * 60 * 1000;
/** Gewöhnliche Räume bleiben einen Tag, Fernpartien drei Tage (so lange hält sie der Server). */
export const MY_ROOM_KEEP_MS = DAY;
export const MY_ROOM_KEEP_CORRESPONDENCE_MS = 3 * DAY;

/** Nur gültige, noch frische Einträge, jüngste zuerst, höchstens `MY_ROOMS_MAX`. */
export function cleanMyRooms(input: unknown, now: number): MyRoom[] {
  if (!Array.isArray(input)) return [];
  const rooms = input.filter(
    (entry): entry is MyRoom =>
      Boolean(entry) &&
      typeof entry === 'object' &&
      typeof (entry as MyRoom).code === 'string' &&
      (entry as MyRoom).code.length > 0 &&
      typeof (entry as MyRoom).name === 'string' &&
      typeof (entry as MyRoom).seenAt === 'number' &&
      ((entry as MyRoom).phase === 'lobby' || (entry as MyRoom).phase === 'playing'),
  );
  const fresh = rooms.filter((room) => now - room.seenAt <= (room.correspondence ? MY_ROOM_KEEP_CORRESPONDENCE_MS : MY_ROOM_KEEP_MS));
  const unique = new Map<string, MyRoom>();
  for (const room of [...fresh].sort((a, b) => b.seenAt - a.seenAt)) if (!unique.has(room.code)) unique.set(room.code, room);
  return [...unique.values()].slice(0, MY_ROOMS_MAX);
}

/** Raum aufnehmen bzw. auffrischen (jüngster Stand vorn). */
export function rememberMyRoom(list: readonly MyRoom[], room: MyRoom, now: number): MyRoom[] {
  return cleanMyRooms([room, ...list.filter((entry) => entry.code !== room.code)], now);
}

/** Raum vergessen (verlassen, entfernt, nicht mehr da). */
export function forgetMyRoom(list: readonly MyRoom[], code: string): MyRoom[] {
  return list.filter((entry) => entry.code !== code);
}
