import { listingTime, type MutschelbachInstance, type OpenRoomListing, type SeekNoteView } from '@brett-und-blatt/online';
import { paths } from '../lib/router';

/* Reine Hilfen für die offenen Runden (#679), ohne Browser-Abhängigkeiten testbar. */

/** Ziel einer offenen Runde: Turnier-Ausschreibungen führen zum Turnier, sonst in den Raum. */
export function openRoomHref(room: OpenRoomListing): string {
  if (room.hub) return room.hub === 'rumpelpfad' ? paths.obstacleRaceRoom(room.code) : paths.worldRoom(room.hub, room.code);
  return room.tournament ? paths.tournament(room.code) : paths.room(room.code);
}

/** Reihenfolge im Regal: erst Runden, die Mitspieler suchen, dann laufende Partien, zuletzt Turniere; sonst die jüngste zuerst. */
export function sortOpenRooms(rooms: readonly OpenRoomListing[]): OpenRoomListing[] {
  const rank = (room: OpenRoomListing) => (room.tournament ? 2 : room.running ? 1 : 0);
  return [...rooms].sort((a, b) => rank(a) - rank(b) || listingTime(b) - listingTime(a));
}

/** Eine Zeile der gemeinsamen Liste auf „Jetzt“: ein offener Tisch oder ein Gesuch. */
export type NowEntry = { kind: 'table'; room: OpenRoomListing } | { kind: 'seek'; note: SeekNoteView };

/**
 * Tische und Gesuche als eine Liste: erst Tische, die noch jemanden suchen, dann die Gesuche, zuletzt laufende Tische.
 * Hängt zu einem Tisch ein Gesuch, steht er nur einmal da (als Gesuch, mit Stimmung und Plätzen).
 */
export function nowEntries(rooms: readonly OpenRoomListing[], notes: readonly SeekNoteView[]): NowEntry[] {
  const noted = new Set(notes.map((note) => note.room).filter(Boolean));
  const tables = sortOpenRooms(rooms.filter((room) => !noted.has(room.code))).map((room): NowEntry & { kind: 'table' } => ({ kind: 'table', room }));
  return [
    ...tables.filter((entry) => !entry.room.running),
    ...notes.map((note): NowEntry => ({ kind: 'seek', note })),
    ...tables.filter((entry) => entry.room.running),
  ];
}

/** Wie viele Leute gerade in der öffentlichen Stadt sind (alle Instanzen zusammen); 0, wenn der Server nicht antwortet. */
export function cityPeople(status: { instances: readonly MutschelbachInstance[] } | null): number {
  return status?.instances.reduce((sum, instance) => sum + instance.count, 0) ?? 0;
}
