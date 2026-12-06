import { useSyncExternalStore } from 'react';

/**
 * 3D-Brett als Darstellungs-Option (#710): je Spiel und Gerät gespeichert, wechselt sofort, auch mitten in der
 * Partie. Bisher nur Schach; das Spiel liest die Wahl mit `useBoard3D`, Optionen und „Partie einstellen“
 * zeigen für die Spiele in `BOARD_3D_GAMES` einen Schalter.
 */
export const BOARD_3D_GAMES: readonly string[] = ['chess'];

const key = (gameId: string) => `brett-und-blatt:brett-3d:${gameId}`;
const listeners = new Set<() => void>();
const cache = new Map<string, boolean>();

function read(gameId: string): boolean {
  if (!cache.has(gameId)) {
    let on = false;
    try {
      on = typeof window !== 'undefined' && window.localStorage.getItem(key(gameId)) === '1';
    } catch {
      // Ohne Speicher bleibt es beim flachen Brett.
    }
    cache.set(gameId, on);
  }
  return cache.get(gameId)!;
}

export function setBoard3D(gameId: string, on: boolean): void {
  cache.set(gameId, on);
  try {
    if (on) window.localStorage.setItem(key(gameId), '1');
    else window.localStorage.removeItem(key(gameId));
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
    () => false,
  );
}

/** Figurensätze des 3D-Bretts (Kennung wie in `@brett-und-blatt/schach3d`); die Bezeichnungen liefert die App. */
export const BOARD_3D_FIGURES = ['monster', 'fabel'] as const;
export type Board3DFigures = (typeof BOARD_3D_FIGURES)[number];

const figuresKey = (gameId: string) => `brett-und-blatt:brett-3d-figuren:${gameId}`;
const figuresCache = new Map<string, Board3DFigures>();

function readFigures(gameId: string): Board3DFigures {
  if (!figuresCache.has(gameId)) {
    let value: Board3DFigures = 'monster';
    try {
      const stored = typeof window !== 'undefined' ? window.localStorage.getItem(figuresKey(gameId)) : null;
      if (stored && (BOARD_3D_FIGURES as readonly string[]).includes(stored)) value = stored as Board3DFigures;
    } catch {
      // Ohne Speicher bleiben es die Monster.
    }
    figuresCache.set(gameId, value);
  }
  return figuresCache.get(gameId)!;
}

/** Figurensatz des 3D-Bretts je Spiel und Gerät (#1425). */
export function setBoard3DFigures(gameId: string, figures: Board3DFigures): void {
  figuresCache.set(gameId, figures);
  try {
    if (figures === 'monster') window.localStorage.removeItem(figuresKey(gameId));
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
    () => 'monster',
  );
}
