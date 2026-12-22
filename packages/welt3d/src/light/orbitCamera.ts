/*
 * Kamera wie bei Roblox (Cornelius 22.12.2026): dritte Person mit stufenlosem Abstand, ganz herangezoomt die Ich-Ansicht.
 * Rein gerechnet, ohne three; die Welt setzt Position und Blickpunkt selbst.
 *
 * `yaw` zeigt von der Figur zur Kamera (Blickrichtung ist das Gegenteil), `elevation` ist die Neigung: positiv schaut nach unten.
 */

export const ORBIT_DEFAULT = 11;
export const ORBIT_MAX = 25;
/** Näher als das gibt es in der dritten Person nicht: darunter beginnt die Ich-Ansicht (Abstand 0). */
export const ORBIT_MIN_THIRD = 2;
export const ORBIT_ZOOM_FACTOR = 1.18;
/** Neigungsgrenzen; sie liegen im Bereich, den der Eingabeverwalter zusammenzählt (`MIN_LOOK_PITCH`/`MAX_LOOK_PITCH`). */
export const ORBIT_ELEVATION_START = 0.35;
export const ORBIT_ELEVATION_MIN = -0.9;
export const ORBIT_ELEVATION_MAX = 1.45;
export const ORBIT_EYE = 1.6;
export const ORBIT_EYE_CROUCHED = 1;
/** Stufen für Controller, Tastatur und Fingerknopf. */
export const ORBIT_LEVELS: readonly number[] = [0, ORBIT_DEFAULT, 22];

/** Ein Zoomschritt: positive Schritte fahren hinaus (Mausrad zum Körper), negative heran. */
export function zoomOrbit(distance: number, steps: number): number {
  if (!Number.isFinite(steps) || steps === 0) return distance;
  if (distance <= 0) return steps > 0 ? Math.min(ORBIT_MAX, ORBIT_MIN_THIRD * ORBIT_ZOOM_FACTOR ** Math.max(0, steps - 1)) : 0;
  const next = distance * ORBIT_ZOOM_FACTOR ** steps;
  if (steps < 0 && next < ORBIT_MIN_THIRD) return 0;
  return Math.max(ORBIT_MIN_THIRD, Math.min(ORBIT_MAX, next));
}

/** Nächste Stufe hinaus, von der weitesten zurück in die Ich-Ansicht. */
export function cycleOrbit(distance: number): number {
  return ORBIT_LEVELS.find((level) => level > distance + 0.5) ?? 0;
}

export function clampElevation(elevation: number): number {
  return Math.max(ORBIT_ELEVATION_MIN, Math.min(ORBIT_ELEVATION_MAX, elevation));
}

export interface OrbitCameraInput {
  /** Fußpunkt der Figur. */
  feet: readonly [number, number, number];
  yaw: number;
  elevation: number;
  /** Gewünschter Abstand; 0 = Ich-Ansicht. */
  distance: number;
  eye?: number;
  /** Steht an (x, z) in der Höhe `y` des Sehstrahls etwas, das die Sicht verstellt? */
  blocked?: (x: number, z: number, y: number) => boolean;
  /** Bodenhöhe, unter die die Kamera nicht taucht. */
  ground?: (x: number, z: number) => number;
}

export interface OrbitCameraResult {
  position: [number, number, number];
  target: [number, number, number];
  /** Kamera sitzt in oder dicht an der Figur: die eigene Figur nicht zeichnen. */
  hideFigure: boolean;
}

export function orbitCamera({ feet, yaw, elevation, distance, eye = ORBIT_EYE, blocked, ground }: OrbitCameraInput): OrbitCameraResult {
  const flat = Math.cos(elevation);
  const back: [number, number, number] = [Math.sin(yaw) * flat, Math.sin(elevation), Math.cos(yaw) * flat];
  const pivot: [number, number, number] = [feet[0], feet[1] + eye, feet[2]];
  let d = Math.max(0, distance);
  if (d > 0 && blocked) {
    // Wände und Häuser schieben die Kamera heran (Strahl in 0,5-m-Schritten).
    for (let h = 0.5; h <= d * flat; h += 0.5) {
      if (blocked(pivot[0] + Math.sin(yaw) * h, pivot[2] + Math.cos(yaw) * h, pivot[1] + (h / flat) * back[1])) {
        d = Math.min(d, Math.max(1.2, (h - 0.8) / flat));
        break;
      }
    }
  }
  const position: [number, number, number] = [pivot[0] + back[0] * d, pivot[1] + back[1] * d, pivot[2] + back[2] * d];
  if (d > 0 && ground) position[1] = Math.max(position[1], ground(position[0], position[2]) + 0.5);
  // Blickrichtung folgt immer der Neigung, auch wenn der Boden die Kamera anhebt: so kann man nach oben schauen.
  return { position, target: [position[0] - back[0], position[1] - back[1], position[2] - back[2]], hideFigure: d < 1.6 };
}
