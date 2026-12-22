import { addRank, emptyRank, maxRank, sanitizeRank, sumRank, type RankStats } from '@brett-und-blatt/online';
import { registerPassBlock } from '@brett-und-blatt/ui/sync';
import { useSyncExternalStore } from 'react';
import { passBook } from './passes';

/*
 * Rangliste der Tafelrunde auf dem Gerät: je Pass, je Gerät ein Zähler für Partien mit Menschen und einer für Partien nur
 * gegen Bots. Die Zähler wachsen nur; beim Abgleich zwischen Geräten gilt je Zahl der größere Wert (wie im Partiebuch).
 * Der Recorder (`passRecorder.ts`) trägt ein, `#/rangliste` zeigt an.
 */

export const RANK_KEY = 'brett-und-blatt:tafelrunde-rang';
/** Eigene Zahlen im verschlüsselten Freundes-Zettel mitschicken? Standard aus. */
export const RANK_FRIENDS_KEY = 'brett-und-blatt:tafelrunde-freunde';
/** In der öffentlichen Liste erscheinen? Standard aus (und nur mit Schalter am Server). */
export const RANK_PUBLIC_KEY = 'brett-und-blatt:tafelrunde-oeffentlich';

export interface DeviceRank {
  humans: RankStats;
  bots: RankStats;
}
export type RankBook = Record<string, DeviceRank>;

export function sanitizeRankBook(value: unknown): RankBook {
  const book: RankBook = {};
  if (!value || typeof value !== 'object') return book;
  for (const [device, entry] of Object.entries(value as Record<string, unknown>).slice(0, 20)) {
    if (!/^[\w-]{2,60}$/.test(device) || device === '__proto__' || device === 'constructor' || device === 'prototype') continue;
    const e = (entry ?? {}) as Partial<DeviceRank>;
    book[device] = { humans: sanitizeRank(e.humans), bots: sanitizeRank(e.bots) };
  }
  return book;
}

export function mergeRankBooks(remote: RankBook, local: RankBook): RankBook {
  const out: RankBook = { ...remote };
  for (const [device, entry] of Object.entries(local)) {
    const other = out[device];
    out[device] = other ? { humans: maxRank(other.humans, entry.humans), bots: maxRank(other.bots, entry.bots) } : entry;
  }
  return out;
}

export function addToRankBook(book: RankBook, device: string, game: { place: number; players: number; humans: number }): RankBook {
  const before = book[device] ?? { humans: emptyRank(), bots: emptyRank() };
  const bucket = game.humans >= 2 ? 'humans' : 'bots';
  return { ...book, [device]: { ...before, [bucket]: addRank(before[bucket], game.place, game.players) } };
}

/** Summe aller Geräte; ohne `bots` nur Partien, in denen mindestens zwei Menschen saßen. */
export function rankTotal(book: RankBook, bots = true): RankStats {
  return Object.values(book).reduce((sum, d) => sumRank(sum, bots ? sumRank(d.humans, d.bots) : d.humans), emptyRank());
}

export function parseRankBook(raw: string | null): RankBook {
  try {
    return sanitizeRankBook(raw ? JSON.parse(raw) : null);
  } catch {
    return {};
  }
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const read = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string): void => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Speicher gesperrt.
  }
  emit();
};

export const loadRankBook = (): RankBook => parseRankBook(read(RANK_KEY));
export function useRankBook(): RankBook {
  useSyncExternalStore(subscribe, () => read(RANK_KEY));
  return loadRankBook();
}

/** Trägt eine Partie in den Pass `passId` ein (null: der aktive). */
export function recordRank(passId: string | null, device: string, game: { place: number; players: number; humans: number }): void {
  passBook.updateStored(passId, RANK_KEY, (raw) => JSON.stringify(addToRankBook(parseRankBook(raw), device, game)));
  emit();
}

export const sharesRankWithFriends = (): boolean => read(RANK_FRIENDS_KEY) === 'an';
export const setSharesRankWithFriends = (on: boolean): void => write(RANK_FRIENDS_KEY, on ? 'an' : 'aus');
export const inPublicRank = (): boolean => read(RANK_PUBLIC_KEY) === 'an';
export const setInPublicRank = (on: boolean): void => write(RANK_PUBLIC_KEY, on ? 'an' : 'aus');
export function useRankSwitch(get: () => boolean): boolean {
  return useSyncExternalStore(subscribe, get);
}

let registered = false;
export function registerRankPassBlock(): void {
  if (registered) return;
  registered = true;
  registerPassBlock<RankBook>({
    name: 'tafelrunde-rang',
    read: loadRankBook,
    write: (book) => write(RANK_KEY, JSON.stringify(book)),
    sanitize: sanitizeRankBook,
    merge: mergeRankBooks,
    same: (a, b) => JSON.stringify(Object.entries(sanitizeRankBook(a)).sort()) === JSON.stringify(Object.entries(sanitizeRankBook(b)).sort()),
  });
}
