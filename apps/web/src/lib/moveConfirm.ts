import { useSyncExternalStore } from 'react';

/**
 * „Zug bestätigen“ (#2313): Je Gerät einstellbar, standardmäßig aus. Ist es an, wird ein auf dem Brett gewählter Zug erst
 * nach „Setzen“ abgeschickt – bei Spielen, die ihre Zugarten in `GameInfo.confirmMoves` nennen.
 */
const STORAGE_KEY = 'brett-und-blatt:zug-bestaetigen';
const listeners = new Set<() => void>();

export function loadConfirmMoves(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveConfirmMoves(on: boolean): void {
  try {
    if (on) localStorage.setItem(STORAGE_KEY, '1');
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ohne Speicher bleibt es aus.
  }
  for (const listener of listeners) listener();
}

export function useConfirmMoves(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      window.addEventListener('storage', onChange);
      return () => {
        listeners.delete(onChange);
        window.removeEventListener('storage', onChange);
      };
    },
    loadConfirmMoves,
    () => false,
  );
}

/** Braucht dieser Zug die Bestätigung? Remis, Aufgeben, Passen u. Ä. stehen nicht in der Liste und gehen sofort. */
export function needsConfirm(kinds: readonly string[] | undefined, move: unknown): boolean {
  if (!kinds || typeof move !== 'object' || move === null) return false;
  const m = move as { type?: unknown; t?: unknown; move?: unknown };
  // Fassungen „Mit Fragen“ verpacken den Brettzug.
  if (m.type === 'play' && typeof m.move === 'object') return needsConfirm(kinds, m.move);
  const kind = typeof m.type === 'string' ? m.type : m.t;
  return typeof kind === 'string' && kinds.includes(kind);
}

export interface PendingMove {
  move: unknown;
  seat: number;
  /** Die Lage, in der gewählt wurde (Sicht als Text). */
  position: string;
}

/**
 * Gilt der gewählte Zug noch? Er verfällt, sobald sich die Lage ändert (eigener oder fremder Zug, Zeitablauf, neuer Stand
 * vom Server), ein anderer Platz dran ist oder gerade niemand ziehen darf (Pause, Ende, Übergabe).
 */
export function pendingHolds(pending: PendingMove, now: { seat: number | undefined; position: string; blocked: boolean }): boolean {
  return !now.blocked && pending.seat === now.seat && pending.position === now.position;
}
