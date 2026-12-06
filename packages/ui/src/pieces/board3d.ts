import { useSyncExternalStore } from 'react';

/**
 * 3D-Brett als Darstellungs-Option (#710): je Spiel und Gerät gespeichert, wechselt sofort, auch mitten in der
 * Partie. Bisher nur Schach; das Spiel liest die Wahl mit `useBoard3D`, Optionen und „Partie einstellen“
 * zeigen für die Spiele in `BOARD_3D_GAMES` einen Schalter.
 */
export const BOARD_3D_GAMES: readonly string[] = ['chess'];

/** Spiele, die ohne gespeicherte Wahl gleich in 3D starten (Schach seit 6.12.2026, Wunsch Cornelius). */
export const BOARD_3D_DEFAULT_ON: readonly string[] = ['chess'];

const defaultOn = (gameId: string) => BOARD_3D_DEFAULT_ON.includes(gameId);

const key = (gameId: string) => `brett-und-blatt:brett-3d:${gameId}`;
const listeners = new Set<() => void>();
const cache = new Map<string, boolean>();

function read(gameId: string): boolean {
  if (!cache.has(gameId)) {
    let on = defaultOn(gameId);
    try {
      const stored = typeof window !== 'undefined' ? window.localStorage.getItem(key(gameId)) : null;
      if (stored === '1') on = true;
      else if (stored === '0') on = false;
    } catch {
      // Ohne Speicher gilt die Voreinstellung des Spiels.
    }
    cache.set(gameId, on);
  }
  return cache.get(gameId)!;
}

export function setBoard3D(gameId: string, on: boolean): void {
  cache.set(gameId, on);
  try {
    // Die Wahl bleibt ausdrücklich gespeichert, damit „aus“ auch bei Spielen gilt, die in 3D starten.
    if (on === defaultOn(gameId)) window.localStorage.removeItem(key(gameId));
    else window.localStorage.setItem(key(gameId), on ? '1' : '0');
  } catch {
    // Ohne Speicher gilt die Wahl nur bis zum Neuladen.
  }
  for (const listener of listeners) listener();
}

export function useBoard3D(gameId: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => read(gameId),
    () => defaultOn(gameId),
  );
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
