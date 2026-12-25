/*
 * Bauteile der Häuser, Ruinen und Höhlen als reine Daten (ohne three): achsparallele Kästen und Keile mit absoluten Höhen. Regeln
 * (Laufen, Würfe, Sicht) und Darstellung lesen dieselbe Liste.
 */

/** Richtung, in die ein Keil ansteigt: 0 = +x, 1 = +z, 2 = -x, 3 = -z (Vierteldrehungen). */
export type Rise = 0 | 1 | 2 | 3;

/** Baustoff; bestimmt nur die Farbe. */
export type Skin = 'holz' | 'dunkel' | 'rot' | 'putz' | 'stein' | 'fels' | 'eis' | 'heu' | 'dach' | 'boden' | 'glut' | 'weiss' | 'kiste';

export interface Part {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Unterkante und (höchste) Oberkante. */
  y0: number;
  y1: number;
  /** Nur bei Keilen: Richtung des Anstiegs und Oberkante am tiefen Ende. */
  up?: Rise;
  lo?: number;
  skin: Skin;
  /** Schnee auf der Oberseite. */
  snow?: boolean;
  /** Sprungfeder: Wer die Oberseite betritt, fliegt mit diesem Tempo (m/s) nach oben. */
  bounce?: number;
  /** Laufwand: an den Seiten kann man hinauflaufen und sich abstoßen. */
  run?: boolean;
}

/** Zierbalken ohne Wirkung in den Regeln (Fachwerk, Rahmen): von `a` nach `b`, quadratischer Querschnitt `w`. */
export interface Trim {
  a: readonly [number, number, number];
  b: readonly [number, number, number];
  w: number;
  skin: Skin;
}

/** Höhe der Oberkante über dem Punkt (außerhalb des Grundrisses die des nächsten Rands). */
export function topAt(p: Part, x: number, z: number): number {
  if (p.up === undefined) return p.y1;
  const k = p.up === 0 ? (x - p.x0) / (p.x1 - p.x0) : p.up === 2 ? (p.x1 - x) / (p.x1 - p.x0) : p.up === 1 ? (z - p.z0) / (p.z1 - p.z0) : (p.z1 - z) / (p.z1 - p.z0);
  return p.lo! + (p.y1 - p.lo!) * Math.max(0, Math.min(1, k));
}

export const covers = (p: Part, x: number, z: number, margin = 0): boolean => x >= p.x0 - margin && x <= p.x1 + margin && z >= p.z0 - margin && z <= p.z1 + margin;

/** Liegt der Punkt im Bauteil (mit Rand `margin` ringsum)? */
export const inPart = (p: Part, x: number, y: number, z: number, margin = 0): boolean => covers(p, x, z, margin) && y >= p.y0 - margin && y <= topAt(p, x, z) + margin;

/** Erster Schnitt der Strecke mit dem Bauteil als Anteil 0..1, sonst `null`; `grow` macht das Bauteil ringsum dicker. */
export function cutPart(p: Part, ax: number, ay: number, az: number, bx: number, by: number, bz: number, grow = 0): number | null {
  let t0 = 0;
  let t1 = 1;
  const slab = (from: number, dir: number, lo: number, hi: number): boolean => {
    if (Math.abs(dir) < 1e-9) return from >= lo && from <= hi;
    const a = (lo - from) / dir;
    const b = (hi - from) / dir;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
    return t0 <= t1;
  };
  if (!slab(ax, bx - ax, p.x0 - grow, p.x1 + grow) || !slab(az, bz - az, p.z0 - grow, p.z1 + grow) || !slab(ay, by - ay, p.y0 - grow, p.y1 + grow)) return null;
  if (p.up === undefined) return t0;
  // Keil: Höhe über der schrägen Fläche; sie ändert sich entlang der Strecke linear.
  const over = (t: number): number => ay + (by - ay) * t - topAt(p, ax + (bx - ax) * t, az + (bz - az) * t) - grow;
  const [d0, d1] = [over(t0), over(t1)];
  if (d0 <= 0) return t0;
  return d1 <= 0 ? t0 + ((t1 - t0) * d0) / (d0 - d1) : null;
}

/** Dreht einen Punkt um `turn` Vierteldrehungen: +x nach +z. */
export const turned = (x: number, z: number, turn: number): readonly [number, number] => (turn === 1 ? [-z, x] : turn === 2 ? [-x, -z] : turn === 3 ? [z, -x] : [x, z]);
