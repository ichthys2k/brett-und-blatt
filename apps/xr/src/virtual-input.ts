/**
 * Eingaben der Bildschirm-Sticks am Handy (VR-Taverne T2, #909): Die Sticks liegen als DOM über der
 * Szene (`TouchSticks` in App.tsx), die Szene liest die Werte in jedem Bild (`Locomotion`).
 * Werte −1…1; `move.y` negativ = nach vorn (wie ein Gamepad-Stick).
 */
import { clampStickVector } from '@brett-und-blatt/welt3d/light';

export const virtualInput = { move: { x: 0, y: 0 }, look: { x: 0, y: 0 } };

/** Stick-Ausschlag aus Fingerlage relativ zur Stick-Mitte, auf den Kreis mit Radius `radius` begrenzt. */
export function stickValue(dx: number, dy: number, radius: number): { x: number; y: number } {
  return clampStickVector(dx, dy, radius, 0);
}
