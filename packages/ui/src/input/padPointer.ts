/*
 * Der Controller-Zeiger (#607, Steam Deck): reine Helfer und das Merkmal, an dem alle Controller-Abfragen erkennen, dass
 * Sticks und Tasten gerade dem Zeiger gehören. Die Anbindung steht in `SoftCursor.tsx`.
 */

/** Merkmal an `<html>`, solange der Zeiger an ist. `welt3d` liest es unmittelbar, ohne dieses Paket zu kennen. */
export const PAD_POINTER_ATTR = 'data-pad-zeiger';

export function padPointerActive(): boolean {
  return typeof document !== 'undefined' && document.documentElement.hasAttribute(PAD_POINTER_ATTR);
}

/** Fenster-Ereignis: Der Zeiger hat ein Textfeld angeklickt, die Bildschirmtastatur soll dafür aufgehen. */
export const OPEN_KEYBOARD_EVENT = 'bub:bildschirmtastatur';

/** Geschwindigkeit des Zeigers in Pixeln je Sekunde: leichter Ausschlag fein, voller Ausschlag schnell. */
export function padPointerSpeed(x: number, y: number): { dx: number; dy: number } {
  const amount = Math.min(1, Math.hypot(x, y));
  if (amount === 0) return { dx: 0, dy: 0 };
  const speed = (250 + 900 * amount * amount) * amount;
  const len = Math.hypot(x, y);
  return { dx: (x / len) * speed, dy: (y / len) * speed };
}

/** Wert eines Schiebereglers an der Stelle `ratio` (0 links, 1 rechts), auf das Raster ab `min` eingerastet. */
export function rangeValueAt(input: { min: number; max: number; step: number }, ratio: number): number {
  const min = Number.isFinite(input.min) ? input.min : 0;
  const max = Number.isFinite(input.max) ? input.max : 100;
  const step = Number.isFinite(input.step) && input.step > 0 ? input.step : 1;
  const raw = min + Math.round((Math.max(0, Math.min(1, ratio)) * (max - min)) / step) * step;
  return Math.min(max, Math.round(raw * 1e6) / 1e6);
}
