import { parseWheel, serializeWheel, setWheelSlot } from '@brett-und-blatt/engine';
import { useSyncExternalStore } from 'react';
import { passSyncSoon, syncPassEntry } from './playerPass';

/*
 * Das Reaktionsrad dieses Passes (#1585): acht Reaktionen als JSON-Liste unter `brett-und-blatt:reaktionsrad`. Wie die
 * Spielfigur wandert der Schlüssel beim Passwechsel mit (`SCOPED_KEYS`) und reist im Pass-Abgleich (Block
 * `reaktionsrad`). Bedeutung und Prüfung stehen rein in der Engine (`player-figure-wheel.ts`).
 */

export const WHEEL_KEY = 'brett-und-blatt:reaktionsrad';

const listeners = new Set<() => void>();
let version = 0;
let cache: { text: string | null; wheel: string[] } | null = null;

function readText(): string | null {
  try {
    return localStorage.getItem(WHEEL_KEY);
  } catch {
    return null;
  }
}

/** Das gespeicherte Rad, sonst die Standardbelegung (gleiches Feld, solange der Text gleich bleibt). */
export function currentWheel(): string[] {
  const text = readText();
  if (!cache || cache.text !== text) cache = { text, wheel: parseWheel(text) };
  return cache.wheel;
}

export function saveWheel(wheel: readonly string[]): void {
  try {
    localStorage.setItem(WHEEL_KEY, serializeWheel(wheel));
  } catch {
    // Ohne Speicher bleibt das Rad nur bis zum Neuladen.
  }
  version++;
  for (const listener of listeners) listener();
  syncPassEntry();
  passSyncSoon();
}

/** Legt eine Reaktion auf einen Platz und speichert. */
export const assignWheelSlot = (slot: number, id: string): void => saveWheel(setWheelSlot(currentWheel(), slot, id));

/** Das Rad für die Anzeige; zeichnet neu, sobald es sich ändert. */
export function useWheel(): string[] {
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => version,
    () => version,
  );
  return currentWheel();
}
