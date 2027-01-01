import { useSyncExternalStore } from 'react';
import { chosenBoardStyle, resolveBoardStyle, subscribeBoardStyle } from './boardStyle';

/**
 * 3D-Brett als Darstellungs-Option (#710): je Spiel und Gerät gespeichert, wechselt sofort, auch mitten in der
 * Partie. Bisher nur Schach; das Spiel liest die Wahl mit `useBoard3D`, Optionen und „Partie einstellen“
 * zeigen für die Spiele in `BOARD_3D_GAMES` einen Schalter.
 */
export const BOARD_3D_GAMES: readonly string[] = ['chess'];

/** Spiele, die ohne gespeicherte Wahl gleich in 3D starten (Schach seit 6.12.2026, Dame seit 9.12.2026; Wunsch Cornelius). */
export const BOARD_3D_DEFAULT_ON: readonly string[] = ['chess', 'checkers'];

// Die Brettstile liegen auf dem flachen Brett: Solange einer gilt, starten auch diese Spiele flach.
const defaultOn = (gameId: string) => BOARD_3D_DEFAULT_ON.includes(gameId) && resolveBoardStyle() === 'classic';

const key = (gameId: string) => `brett-und-blatt:brett-3d:${gameId}`;
const listeners = new Set<() => void>();
/** Eigene Wahl je Spiel; `null`: keine, es gilt die Voreinstellung. */
const cache = new Map<string, boolean | null>();

function read(gameId: string): boolean {
  if (!cache.has(gameId)) {
    let stored: string | null = null;
    try {
      stored = typeof window !== 'undefined' ? window.localStorage.getItem(key(gameId)) : null;
    } catch {
      // Ohne Speicher gilt die Voreinstellung des Spiels.
    }
    cache.set(gameId, stored === '1' ? true : stored === '0' ? false : null);
  }
  return cache.get(gameId) ?? defaultOn(gameId);
}

/** Die ausdrücklich gespeicherte Wahl, `null` ohne eine. */
export function useBoard3DChoice(gameId: string): boolean | null {
  const get = () => (read(gameId), cache.get(gameId) ?? null);
  return useSyncExternalStore(subscribe, get, () => null);
}

/** `'0'`: nicht von selbst in 3D starten (setzen die Browser-Proben, die das flache Brett prüfen). */
const placeOff = () => {
  try {
    return window.localStorage.getItem('brett-und-blatt:ort-3d') === '0';
  } catch {
    return false;
  }
};

/**
 * Soll das Spiel wegen seines Orts in Mutschelbach (#2577) in 3D starten? Ja ohne gespeicherte Wahl für 2D. Wer beim
 * Schach oder der Dame selbst einen Brettstil gewählt hat, sieht ihn weiter auf dem flachen Brett.
 */
export function useBoard3DAtPlace(gameId: string): boolean {
  const choice = useBoard3DChoice(gameId);
  const style = useSyncExternalStore(subscribeBoardStyle, chosenBoardStyle, () => null);
  const unavailable = useBoard3DUnavailable(gameId);
  return !unavailable && (choice ?? (!placeOff() && (!BOARD_3D_DEFAULT_ON.includes(gameId) || (style ?? 'classic') === 'classic')));
}

export function setBoard3D(gameId: string, on: boolean): void {
  cache.set(gameId, on);
  try {
    // Die Wahl bleibt immer ausdrücklich gespeichert: Die Voreinstellung hängt vom Brettstil ab.
    window.localStorage.setItem(key(gameId), on ? '1' : '0');
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

/**
 * 3D ging auf diesem Gerät nicht (z. B. „Error creating WebGL context“ auf dem iPhone): Für den Rest der Sitzung
 * zeigt das Spiel wieder das flache Brett, statt eine Fehlermeldung stehen zu lassen. Nur im Sitzungsspeicher,
 * damit ein späterer Start es wieder versucht; der Schalter „3D“ probiert es auf Wunsch sofort noch einmal.
 */
const failedKey = (gameId: string) => `brett-und-blatt:brett-3d-ausgefallen:${gameId}`;
const failed = new Set<string>();
const failedLoaded = new Set<string>();

function readFailed(gameId: string): boolean {
  if (!failedLoaded.has(gameId)) {
    failedLoaded.add(gameId);
    try {
      if (typeof window !== 'undefined' && window.sessionStorage.getItem(failedKey(gameId)) === '1') failed.add(gameId);
    } catch {
      // Ohne Sitzungsspeicher gilt es nur bis zum Neuladen.
    }
  }
  return failed.has(gameId);
}

export function setBoard3DUnavailable(gameId: string, unavailable: boolean): void {
  readFailed(gameId);
  if (unavailable) failed.add(gameId);
  else failed.delete(gameId);
  try {
    if (unavailable) window.sessionStorage.setItem(failedKey(gameId), '1');
    else window.sessionStorage.removeItem(failedKey(gameId));
  } catch {
    // siehe oben
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Ist 3D in dieser Sitzung wegen eines Fehlers abgeschaltet? */
export function useBoard3DUnavailable(gameId: string): boolean {
  return useSyncExternalStore(subscribe, () => readFailed(gameId), () => false);
}

export function useBoard3D(gameId: string): boolean {
  const unavailable = useBoard3DUnavailable(gameId);
  const on = useSyncExternalStore(subscribe, () => read(gameId), () => defaultOn(gameId));
  return on && !unavailable;
}

/**
 * Figurensatz für Spiele im 3D-Tisch-Baukasten (P4, #1458): `'models'` zeigt echte 3D-Figuren aus dem
 * Katalog (z. B. Holz-Kegel bei Nicht ärgern!), `'classic'` zeigt die schlichten Grundkörper.
 * Je Spiel und Gerät gespeichert.
 */
export type Table3DFigureSet = 'models' | 'classic';
const table3DFiguresKey = (gameId: string) => `brett-und-blatt:tisch-3d-figuren:${gameId}`;
const table3DFiguresCache = new Map<string, Table3DFigureSet>();

function readTable3DFigureSet(gameId: string): Table3DFigureSet {
  if (!table3DFiguresCache.has(gameId)) {
    let value: Table3DFigureSet = 'models';
    try {
      const stored = typeof window !== 'undefined' ? window.localStorage.getItem(table3DFiguresKey(gameId)) : null;
      if (stored === 'classic' || stored === 'models') value = stored;
    } catch {
      // Ohne Speicher gilt die Voreinstellung.
    }
    table3DFiguresCache.set(gameId, value);
  }
  return table3DFiguresCache.get(gameId)!;
}

export function setTable3DFigureSet(gameId: string, setId: Table3DFigureSet): void {
  table3DFiguresCache.set(gameId, setId);
  try {
    if (setId === 'models') window.localStorage.removeItem(table3DFiguresKey(gameId));
    else window.localStorage.setItem(table3DFiguresKey(gameId), setId);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

export function useTable3DFigureSet(gameId: string): Table3DFigureSet {
  return useSyncExternalStore(
    subscribe,
    () => readTable3DFigureSet(gameId),
    () => 'models',
  );
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    (listener) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
      const query = window.matchMedia('(prefers-reduced-motion: reduce)');
      query.addEventListener?.('change', listener);
      return () => query.removeEventListener?.('change', listener);
    },
    prefersReducedMotion,
    () => false,
  );
}

/** Physik im 3D-Modus (#1455): immer an, außer bei „Bewegung reduzieren“ am Gerät (ein Schalter weniger, Dezember 2026). */
export function usePhysics3DActive(): boolean {
  return !usePrefersReducedMotion();
}

subscribeBoardStyle(() => {
  for (const listener of listeners) listener();
});
