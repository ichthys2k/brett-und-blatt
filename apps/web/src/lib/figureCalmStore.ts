import { setFigureCalm } from '@brett-und-blatt/ui';
import { useSyncExternalStore } from 'react';
import { passSyncSoon, syncPassEntry } from './playerPass';

/*
 * „Weniger Bewegung“ der Spielfigur (#1585): ein Schalter dieses Passes unter `brett-und-blatt:figur-ruhig` („1“ = an),
 * zusätzlich zu `prefers-reduced-motion`. Er wandert wie das Reaktionsrad beim Passwechsel mit (`SCOPED_KEYS`) und
 * reist im Pass-Abgleich (Block `figur-ruhig`). Die UI-Figuren lesen ihn über `setFigureCalm`.
 */

export const FIGURE_CALM_KEY = 'brett-und-blatt:figur-ruhig';

const listeners = new Set<() => void>();
let version = 0;

export function figureCalm(): boolean {
  try {
    return localStorage.getItem(FIGURE_CALM_KEY) === '1';
  } catch {
    return false;
  }
}

/** Gibt den gespeicherten Wert an die Figuren weiter (beim Start und nach einem Pass-Abgleich aufrufen). */
export const applyFigureCalm = (): void => setFigureCalm(figureCalm());

export function saveFigureCalm(on: boolean): void {
  try {
    if (on) localStorage.setItem(FIGURE_CALM_KEY, '1');
    else localStorage.removeItem(FIGURE_CALM_KEY);
  } catch {
    // Ohne Speicher gilt der Schalter nur bis zum Neuladen.
  }
  setFigureCalm(on);
  version++;
  for (const listener of listeners) listener();
  syncPassEntry();
  passSyncSoon();
}

export function useFigureCalm(): boolean {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => version,
  );
  return figureCalm();
}

applyFigureCalm();
