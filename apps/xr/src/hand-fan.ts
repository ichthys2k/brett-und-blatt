/**
 * Kartenfächer an der Haltehand (#384): Wahl „an der Hand / am Tisch“ und die Lage der
 * Haltehand im Tischsystem. Die Szene schreibt die Lage jeden Bildaufbau (`HandAnchor`), der
 * Kartentisch liest sie und hängt den Fächer daran, solange die Hand über der Tischplatte ist.
 * Reine Rechnung in `fanAttached` und `fanYaw` (aus `@brett-und-blatt/hud/light`), damit sie sich testen lässt.
 */
export type FanMode = 'hand' | 'table';

const STORE = 'brett-und-blatt-xr-faecher';
let mode: FanMode = readMode();
const listeners = new Set<() => void>();

function readMode(): FanMode {
  try {
    return localStorage.getItem(STORE) === 'table' ? 'table' : 'hand';
  } catch {
    return 'hand';
  }
}

export function fanMode(): FanMode {
  return mode;
}

export function setFanMode(next: FanMode): void {
  mode = next;
  try {
    localStorage.setItem(STORE, next);
  } catch {
    // ohne Speicher nur bis zum Neuladen
  }
  for (const fn of listeners) fn();
}

export function onFanModeChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Lage der Haltehand (linker Controller) im Tischsystem; `active` nur mit sichtbarem Controller. */
export const handAnchor: { active: boolean; x: number; y: number; z: number; headX: number; headZ: number } = { active: false, x: 0, y: 0, z: 0, headX: 0, headZ: 0 };

/**
 * Reine Rechnung (wann der Fächer an der Hand hängt, Drehung zum Kopf) liegt seit HUD H3 (#1806, Entscheidung 6) in
 * `@brett-und-blatt/hud/light`; die Leiste der Welten nutzt dieselbe.
 */
export { fanAttached, fanYaw } from '@brett-und-blatt/hud/light';
