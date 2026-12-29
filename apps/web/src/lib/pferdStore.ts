import { gleicheAkten, mergeAkten, neueAkte, sanitizeAkte, type PferdAkte, type PferdSpeicher } from '@brett-und-blatt/world-mutschelbach/pferd-akte';
import { useMemo, useSyncExternalStore } from 'react';
import { passBook } from './passes';
import { passSyncSoon } from './playerPass';

/*
 * Das eigene Pferd in Mutschelbach: je Pass unter `brett-und-blatt:pferd` (in `SCOPED_KEYS`, reist als Pass-Block
 * `pferd`). Geschrieben wird immer vereinigt, nie überschrieben. Ein Gast speichert nichts; sein Stand lebt bis zum
 * Neuladen im Arbeitsspeicher.
 */

export const PFERD_KEY = 'brett-und-blatt:pferd';

const listeners = new Set<() => void>();
const guests = new Map<string, PferdAkte>();
const EMPTY = neueAkte();
let cache: { key: string; akte: PferdAkte } | null = null;

function parse(raw: string | null): PferdAkte {
  try {
    return sanitizeAkte(raw ? JSON.parse(raw) : null);
  } catch {
    return neueAkte();
  }
}

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(PFERD_KEY);
  } catch {
    return null;
  }
}

export function loadPferd(): PferdAkte {
  if (passBook.activeIsGuest()) return guests.get(passBook.activeId()!) ?? EMPTY;
  const key = readRaw() ?? '';
  if (cache?.key !== key) cache = { key, akte: parse(key) };
  return cache.akte;
}

function notify(): void {
  cache = null;
  for (const listener of listeners) listener();
}

/** `sync: false` für den Pass-Block. */
export function savePferd(akte: PferdAkte, sync = true): void {
  if (passBook.activeIsGuest()) {
    guests.set(passBook.activeId()!, mergeAkten(loadPferd(), akte));
    notify();
    return;
  }
  const before = parse(readRaw());
  const next = mergeAkten(before, akte);
  if (gleicheAkten(before, next)) return;
  try {
    window.localStorage.setItem(PFERD_KEY, JSON.stringify(next));
  } catch {
    // Speicher gesperrt: Der neue Stand gilt dann nicht; Gespeichertes geht nicht verloren.
  }
  notify();
  if (sync) passSyncSoon();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === PFERD_KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function usePferdSpeicher(): PferdSpeicher {
  const akte = useSyncExternalStore(subscribe, loadPferd, () => EMPTY);
  return useMemo(() => ({ akte, speichern: savePferd }), [akte]);
}
