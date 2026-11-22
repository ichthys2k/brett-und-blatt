import { useSyncExternalStore } from 'react';
import { cleanMyRooms, forgetMyRoom, rememberMyRoom, type MyRoom } from './myRoomsCore';

export type { MyRoom } from './myRoomsCore';

/* Speicher der eigenen Räume (#687) im Browser; Logik in `myRoomsCore.ts`. */

const KEY = 'brett-und-blatt:meine-raeume';
const listeners = new Set<() => void>();
let cache: { raw: string | null; rooms: MyRoom[] } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function load(): MyRoom[] {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.rooms;
  let parsed: unknown = [];
  try {
    parsed = raw ? JSON.parse(raw) : [];
  } catch {
    parsed = [];
  }
  const rooms = cleanMyRooms(parsed, Date.now());
  cache = { raw, rooms };
  return rooms;
}

function save(rooms: MyRoom[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(rooms));
  } catch {
    // Ohne Speicher gibt es eben keine Liste.
  }
  cache = null;
  for (const listener of listeners) listener();
}

/** Raum merken bzw. auffrischen; schreibt nur, wenn sich etwas Sichtbares geändert hat. */
export function rememberRoom(room: Omit<MyRoom, 'seenAt'>): void {
  const now = Date.now();
  const list = load();
  const old = list.find((entry) => entry.code === room.code);
  const same = old && old.name === room.name && old.phase === room.phase && old.gameId === room.gameId && now - old.seenAt < 60_000;
  if (same) return;
  save(rememberMyRoom(list, { ...room, seenAt: now }, now));
}

export function forgetRoom(code: string): void {
  const list = load();
  if (!list.some((entry) => entry.code === code)) return;
  save(forgetMyRoom(list, code));
}

/** Liste für die Startseite; aktualisiert sich bei Änderungen (auch aus anderen Tabs). */
export function useMyRooms(): MyRoom[] {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      const onStorage = (event: StorageEvent) => {
        if (event.key === KEY) onChange();
      };
      window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(onChange);
        window.removeEventListener('storage', onStorage);
      };
    },
    load,
    () => [],
  );
}
