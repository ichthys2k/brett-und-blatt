import type { OpenRoomListing, TableSeat } from '@brett-und-blatt/online';
// Reine Dateien ohne Abhängigkeiten: die Web-App führt die Welten nicht als Paket, sondern findet sie über eine Glob-Suche.
import { TISCH_SPIELE, type TischSpiel } from '../../../../packages/worlds/dorf/src/tische';

/*
 * Tische als Räume (D2 #1896), reine Logik ohne Oberfläche. Ein Dorftisch gehört zu einem Spiel; die offenen
 * Runden kommen aus dem Verzeichnis (`/rooms/open`, `watchOpenRooms`). Wer sich setzt, tritt der vollsten
 * offenen Runde dieses Spiels bei oder legt eine neue an. Laufende Partien sind nur zum Zuschauen.
 */

/** Ein Raum, der zu einem Tisch gehören kann: gewöhnliche öffentliche Partie, kein Turnier, keine 3D-Runde. */
export function isTableRoom(room: OpenRoomListing): boolean {
  return !room.tournament && !room.hub;
}

/** Die Runde, der man sich setzt: erste mit freiem Platz, die noch nicht läuft; die vollste zuerst (dann die älteste). */
export function pickOpenRoom(rooms: readonly OpenRoomListing[], gameId: string): OpenRoomListing | null {
  const open = rooms.filter((r) => isTableRoom(r) && r.gameId === gameId && !r.running && r.filledSeats < r.totalSeats);
  open.sort((a, b) => b.filledSeats - a.filledSeats || a.createdAt - b.createdAt);
  return open[0] ?? null;
}

/** Laufende Runde des Spiels zum Zuschauen (die mit den meisten Mitspielenden). */
export function pickRunningRoom(rooms: readonly OpenRoomListing[], gameId: string): OpenRoomListing | null {
  const running = rooms.filter((r) => isTableRoom(r) && r.gameId === gameId && r.running);
  running.sort((a, b) => b.filledSeats - a.filledSeats || a.createdAt - b.createdAt);
  return running[0] ?? null;
}

/** Alle Runden genau dieses Tisches (Stadt und Ort) laut Verzeichnis. */
export function roomsAtTable(rooms: readonly OpenRoomListing[], at: TableSeat): OpenRoomListing[] {
  return rooms.filter((r) => isTableRoom(r) && r.table?.stadt === at.stadt && r.table.ort === at.ort);
}

/** Die Runde dieses Tisches: eine offene vor einer laufenden, die vollste zuerst (dann die älteste). */
export function pickTableRoom(rooms: readonly OpenRoomListing[], at: TableSeat): OpenRoomListing | null {
  const here = roomsAtTable(rooms, at).filter((r) => r.running || r.filledSeats < r.totalSeats);
  here.sort((a, b) => Number(a.running === true) - Number(b.running === true) || b.filledSeats - a.filledSeats || a.createdAt - b.createdAt);
  return here[0] ?? null;
}

export interface TableStatus {
  /** Kurzzeile für die Anzeige am Tisch, z. B. „1 von 2 Plätzen belegt, wartet auf Mitspielende“. */
  text: string;
  /** Was „Platz nehmen“ tut: eine offene Runde betreten, eine neue anlegen oder nur zuschauen. */
  action: 'join' | 'new' | 'watch';
  code: string | null;
}

/**
 * Zustand eines Tischs aus dem Verzeichnis. Ohne Verzeichnis (offline) bleibt nur „neue Runde“. Mit `at` zählt nur die
 * Runde genau dieses Tisches (Mutschelbach), ohne jede Runde des Spiels (Dorf).
 */
export function tableStatus(all: readonly OpenRoomListing[] | null, gameId: string, min = 2, max = min, at?: TableSeat): TableStatus {
  const rooms = all && at ? roomsAtTable(all, at) : all;
  const open = rooms ? pickOpenRoom(rooms, gameId) : null;
  if (open) {
    const free = open.totalSeats - open.filledSeats;
    return { text: `${open.filledSeats} von ${open.totalSeats} Plätzen belegt, ${free === 1 ? 'ein Platz' : `${free} Plätze`} frei`, action: 'join', code: open.code };
  }
  const running = rooms ? pickRunningRoom(rooms, gameId) : null;
  if (running) return { text: `Partie läuft (${running.filledSeats} Spielende), nur Zuschauen`, action: 'watch', code: running.code };
  return { text: min === max ? `Frei, ${max} Plätze` : `Frei, ${min} bis ${max} Plätze`, action: 'new', code: null };
}

export interface BoardEntry {
  code: string;
  gameId: string;
  gameName: string;
  host: string;
  filled: number;
  total: number;
  running: boolean;
}

const BY_ID = new Map<string, TischSpiel>(TISCH_SPIELE.map((s) => [s.id, s]));

/**
 * Schwarzes Brett (D2): offene Tische als Liste, wartende Runden vor laufenden, dann die vollste zuerst.
 * Nur Spiele, die es als Dorftisch gibt (ohne Freitext), und nur Runden ohne eigene 3D-Welt.
 */
export function boardEntries(rooms: readonly OpenRoomListing[], max = 12): BoardEntry[] {
  const out = rooms
    .filter((r) => isTableRoom(r) && BY_ID.has(r.gameId) && (r.running || r.filledSeats < r.totalSeats))
    .map((r) => ({ code: r.code, gameId: r.gameId, gameName: BY_ID.get(r.gameId)!.name, host: r.hostName, filled: r.filledSeats, total: r.totalSeats, running: r.running === true, created: r.createdAt }));
  out.sort((a, b) => Number(a.running) - Number(b.running) || b.filled - a.filled || a.created - b.created);
  return out.slice(0, max).map(({ created: _created, ...entry }) => entry);
}
