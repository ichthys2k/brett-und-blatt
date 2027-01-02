/**
 * Bildausschnitt nach dem, was wirklich auf dem Tisch liegt (#965): sucht den kleinsten Kameraabstand, bei dem alle
 * Punkte zwischen den Rändern liegen, und schiebt das Blickziel so, dass das Geschehen mittig sitzt. Ohne three.js.
 */
import type { Vec3 } from './layout';

export interface FitInsets {
  /** Anteile der Höhe bzw. Breite, die verdeckt sind (Knöpfe oben, Hand und Eingaben unten). */
  top: number;
  bottom: number;
  side: number;
}

export interface FitView {
  /** Neigung aus der Senkrechten (Bogenmaß); die Kamera steht auf der +z-Seite. */
  polar: number;
  /** Senkrechter Öffnungswinkel in Grad. */
  fov: number;
  /** Breite durch Höhe. */
  aspect: number;
  /** Höhe, auf die die Kamera schaut. */
  lookY: number;
  insets: FitInsets;
}

export interface Fit {
  radius: number;
  lookZ: number;
}

/**
 * `null` ohne Punkte. Die Blickrichtung steht fest, gesucht ist der Ort der Kamera: so nah wie möglich (`depth`, Lage
 * entlang der Blickrichtung) und senkrecht in der Mitte des freien Felds (`offset`, Lage quer dazu). Aus beidem folgen
 * Abstand und Blickziel.
 */
export function fitView(points: readonly Vec3[], view: FitView): Fit | null {
  if (points.length === 0) return null;
  const t = Math.tan((view.fov * Math.PI) / 360);
  const sin = Math.sin(view.polar);
  const cos = Math.cos(view.polar);
  const top = t * Math.max(0.2, 1 - 2 * view.insets.top);
  const bottom = t * Math.max(0.2, 1 - 2 * view.insets.bottom);
  const side = t * view.aspect * Math.max(0.2, 1 - 2 * view.insets.side);
  // Je Punkt: wie weit er zur Kamera hin liegt und wie weit quer nach oben.
  const seen = points.map(([x, y, z]) => ({ x: Math.abs(x), toward: y * cos + z * sin, up: y * sin - z * cos }));
  const range = (depth: number) => {
    let lo = -Infinity;
    let hi = Infinity;
    for (const p of seen) {
      lo = Math.max(lo, p.up - top * (depth - p.toward));
      hi = Math.min(hi, p.up + bottom * (depth - p.toward));
    }
    return { lo, hi };
  };
  let near = Math.max(...seen.map((p) => p.x / side + p.toward));
  let far = near + 10;
  for (let i = 0; i < 50; i++) {
    const mid = (near + far) / 2;
    const { lo, hi } = range(mid);
    if (lo <= hi) far = mid;
    else near = mid;
  }
  const { lo, hi } = range(far);
  const offset = (lo + hi) / 2;
  const lookZ = (view.lookY * sin - offset) / cos;
  return { radius: far - view.lookY * cos - lookZ * sin, lookZ };
}
