import { useSyncExternalStore } from 'react';
import { resolveBoardStyle, subscribeBoardStyle } from './boardStyle';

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

/** Figurensätze des 3D-Bretts (Kennung wie in `@brett-und-blatt/schach3d`); die Bezeichnungen liefert die App. */
export const BOARD_3D_FIGURES = ['monster', 'fabel'] as const;
export type Board3DFigures = (typeof BOARD_3D_FIGURES)[number];

const figuresKey = (gameId: string) => `brett-und-blatt:brett-3d-figuren:${gameId}`;

/** Figurensatz ohne gespeicherte Wahl: die Fabeltiere (seit 6.12.2026, Wunsch Cornelius). */
export const BOARD_3D_DEFAULT_FIGURES: Board3DFigures = 'fabel';
const figuresCache = new Map<string, Board3DFigures>();

function readFigures(gameId: string): Board3DFigures {
  if (!figuresCache.has(gameId)) {
    let value: Board3DFigures = BOARD_3D_DEFAULT_FIGURES;
    try {
      const stored = typeof window !== 'undefined' ? window.localStorage.getItem(figuresKey(gameId)) : null;
      if (stored && (BOARD_3D_FIGURES as readonly string[]).includes(stored)) value = stored as Board3DFigures;
    } catch {
      // Ohne Speicher gilt die Voreinstellung.
    }
    figuresCache.set(gameId, value);
  }
  return figuresCache.get(gameId)!;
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

/** Figurensatz des 3D-Bretts je Spiel und Gerät (#1425). */
export function setBoard3DFigures(gameId: string, figures: Board3DFigures): void {
  figuresCache.set(gameId, figures);
  try {
    if (figures === BOARD_3D_DEFAULT_FIGURES) window.localStorage.removeItem(figuresKey(gameId));
    else window.localStorage.setItem(figuresKey(gameId), figures);
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

export function useBoard3DFigures(gameId: string): Board3DFigures {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => readFigures(gameId),
    () => BOARD_3D_DEFAULT_FIGURES,
  );
}

/** Physik im 3D-Modus (#1455): Standard an, ausschaltbar je Gerät; bei „Bewegung reduzieren“ immer aus. */
export const PHYSICS_3D_KEY = 'brett-und-blatt:physik-3d';
let physics3dCache: boolean | undefined;

function readPhysics3D(): boolean {
  if (physics3dCache === undefined) {
    let on = true;
    try {
      const stored = typeof window !== 'undefined' ? window.localStorage.getItem(PHYSICS_3D_KEY) : null;
      if (stored === '0') on = false;
    } catch {
      // Ohne Speicher gilt der Standard (an).
    }
    physics3dCache = on;
  }
  return physics3dCache;
}

export function getPhysics3D(): boolean {
  return readPhysics3D();
}

export function setPhysics3D(on: boolean): void {
  physics3dCache = on;
  try {
    if (on) window.localStorage.removeItem(PHYSICS_3D_KEY);
    else window.localStorage.setItem(PHYSICS_3D_KEY, '0');
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

export function usePhysics3D(): boolean {
  return useSyncExternalStore(subscribe, readPhysics3D, () => true);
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

export function usePhysics3DActive(): boolean {
  const wanted = usePhysics3D();
  const reduced = usePrefersReducedMotion();
  return wanted && !reduced;
}

subscribeBoardStyle(() => {
  for (const listener of listeners) listener();
});
