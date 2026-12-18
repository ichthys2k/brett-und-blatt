import type { OpenRoomListing } from '@brett-und-blatt/online';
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
  return [...rooms].sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt);
}
