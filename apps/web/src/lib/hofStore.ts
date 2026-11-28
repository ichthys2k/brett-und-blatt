import { createHof, sanitizeHof, type HofState } from '@brett-und-blatt/hof';
import { useSyncExternalStore } from 'react';

/*
 * Speicher für den Hof (#988): der Hofstand des aktiven Passes im Browser. Die Logik liegt in `packages/hof`; hier nur Lesen,
 * Schreiben und Benachrichtigen (auch über andere Tabs), wie bei `brezelbachStore.ts`.
 */

export const HOF_KEY = 'brett-und-blatt:hof';

type Listener = () => void;
const listeners = new Set<Listener>();
let cache: { raw: string | null; state: HofState } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(HOF_KEY);
  } catch {
    return null;
  }
}

/** Liest den Stand; kaputte oder fehlende Daten ergeben einen leeren Hof. */
export function loadHof(): HofState {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.state;
  let state = createHof();
  try {
    state = sanitizeHof(raw ? JSON.parse(raw) : null);
  } catch {
    // kaputter Stand: neu anfangen
  }
  cache = { raw, state };
  return state;
}

export function saveHof(state: HofState): void {
  const raw = JSON.stringify(state);
  try {
    window.localStorage.setItem(HOF_KEY, raw);
  } catch {
    // Speicher gesperrt: gilt bis zum Neuladen
  }
  cache = { raw: readRaw() ?? raw, state };
  notifyHof();
}

/** Liest, ändert und schreibt in einem Zug; gibt den neuen Stand zurück. */
export function updateHof(change: (state: HofState) => HofState): HofState {
  const before = loadHof();
  const next = change(before);
  if (next !== before) saveHof(next);
  return next;
}

export function notifyHof(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // still
    }
  }
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === HOF_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Der aktuelle Hofstand, neu bei jeder Änderung. */
export function useHof(): HofState {
  return useSyncExternalStore(subscribe, loadHof, createHof);
}
