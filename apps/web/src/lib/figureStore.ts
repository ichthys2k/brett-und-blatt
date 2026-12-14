import { DEFAULT_FIGURE, parsePlayerFigure, serializePlayerFigure, withPassPet, type FigureSpec } from '@brett-und-blatt/engine';
import { useSyncExternalStore } from 'react';
import { passSyncSoon, syncPassEntry } from './playerPass';
import { storage } from './storage';

/*
 * Die Spielfigur dieses Passes (#1579): Kind und Tierbegleiter als kurzer Text unter `brett-und-blatt:spielfigur`.
 * Der Schlüssel wandert beim Passwechsel mit (`SCOPED_KEYS`) und reist im verschlüsselten Pass-Abgleich mit
 * (Einstellungsblock `spielfigur`). Bedeutung, Prüfung und Freischalten stehen rein in der Engine (`player-figure.ts`).
 *
 * Der Tierbegleiter ist immer das Passtier (#1587, 14.12.2026): Beim Lesen setzt `withPassPet` die Art nach dem
 * Passbild des Profils; gespeichert bleibt nur, was man selbst wählt (Fell, Muster, Zubehör).
 */

/** Die Figur mit dem Passtier als Begleiter. */
const withOwnPet = (spec: FigureSpec): FigureSpec => withPassPet(spec, storage.loadProfile()?.avatar);

export const FIGURE_KEY = 'brett-und-blatt:spielfigur';

const listeners = new Set<() => void>();
let version = 0;

function readText(): string | null {
  try {
    return localStorage.getItem(FIGURE_KEY);
  } catch {
    return null;
  }
}

/** Hat dieser Pass schon eine Figur gebaut? */
export const hasFigure = (): boolean => parsePlayerFigure(readText()) !== null;

/** Die gespeicherte Figur, sonst die Vorgabe. */
export function currentFigure(): FigureSpec {
  return withOwnPet(parsePlayerFigure(readText()) ?? DEFAULT_FIGURE);
}

export function saveFigure(spec: FigureSpec): void {
  try {
    localStorage.setItem(FIGURE_KEY, serializePlayerFigure(spec));
  } catch {
    // Ohne Speicher bleibt die Figur nur bis zum Neuladen.
  }
  version++;
  for (const listener of listeners) listener();
  syncPassEntry();
  passSyncSoon();
}

/** Die Figur, wie sie an einen Raum geht (#1587): nur wenn gebaut und „im Raum zeigen“ an ist. */
export function figureForRoom(): string | undefined {
  const spec = parsePlayerFigure(readText());
  return spec && spec.inRoom ? serializePlayerFigure(withOwnPet(spec)) : undefined;
}

/** Die Figur für die Anzeige; zeichnet neu, sobald sie sich ändert. */
export function useFigure(): FigureSpec {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => version,
  );
  return currentFigure();
}
