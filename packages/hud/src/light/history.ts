/*
 * Verlauf (Strategie-UI S4/S5): Rückgängig und Wiederholen über Schnappschüsse beliebiger Daten. Rein, höchstens `max`
 * Schritte. Eine neue Änderung löscht die Wiederholen-Liste.
 */
export interface History<T> {
  past: readonly T[];
  future: readonly T[];
}
export const HISTORY_MAX = 100;

export const newHistory = <T>(): History<T> => ({ past: [], future: [] });

/** Merkt `before` (den Stand vor der Änderung). */
export function record<T>(h: History<T>, before: T, max = HISTORY_MAX): History<T> {
  return { past: [...h.past, before].slice(-max), future: [] };
}

/** Geht einen Schritt zurück: liefert den Stand davor und den neuen Verlauf; `current` wandert in die Wiederholen-Liste. */
export function undo<T>(h: History<T>, current: T): { state: T; history: History<T> } | null {
  const state = h.past[h.past.length - 1];
  if (h.past.length === 0 || state === undefined) return null;
  return { state, history: { past: h.past.slice(0, -1), future: [...h.future, current] } };
}

export function redo<T>(h: History<T>, current: T): { state: T; history: History<T> } | null {
  const state = h.future[h.future.length - 1];
  if (h.future.length === 0 || state === undefined) return null;
  return { state, history: { past: [...h.past, current], future: h.future.slice(0, -1) } };
}
