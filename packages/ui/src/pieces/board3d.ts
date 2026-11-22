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
