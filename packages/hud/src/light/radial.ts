/*
 * Geometrie des Radialmenüs (`RadialMenu`, H2 #1805): vier bis acht Einträge im Kreis um einen Schließen-Knopf in der
 * Mitte, der erste oben, dann im Uhrzeigersinn (wie `GestureWheel` der Taverne, Halbmesser mindestens 72 px). Der Halbmesser
 * wächst, bis sich keine zwei Einträge und kein Eintrag mit der Mitte berühren; Ziele bleiben mindestens 44 px hoch.
 */

export const RADIAL_MIN_ITEMS = 4;
export const RADIAL_MAX_ITEMS = 8;
export const RADIAL_MIN_RADIUS = 72;

export interface RadialLayout {
  radius: number;
  /** Größe eines Eintrags in px. */
  item: { width: number; height: number };
  /** Größe des Schließen-Knopfs in der Mitte. */
  center: number;
  /** Mittelpunkte der Einträge relativ zur Mitte (x nach rechts, y nach unten). */
  points: { x: number; y: number }[];
  /** Kantenlänge des ganzen Rads. */
  size: number;
}

function clash(a: { x: number; y: number }, b: { x: number; y: number }, w: number, h: number, gap: number): boolean {
  return Math.abs(a.x - b.x) < w + gap && Math.abs(a.y - b.y) < h + gap;
}

/** Lage der Einträge; `itemWidth` schrumpft auf schmalen Bildschirmen (mindestens 64 px). */
export function radialLayout(count: number, itemWidth = 88, itemHeight = 48, center = 56, gap = 6): RadialLayout {
  const n = Math.max(1, Math.min(RADIAL_MAX_ITEMS, Math.round(count)));
  const w = Math.max(64, itemWidth);
  const h = Math.max(44, itemHeight);
  for (let r = RADIAL_MIN_RADIUS; ; r += 2) {
    const points = Array.from({ length: n }, (_, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return { x: Math.round(Math.cos(angle) * r), y: Math.round(Math.sin(angle) * r) };
    });
    const middle = { x: 0, y: 0 };
    const free = points.every((p, i) => !clash(p, middle, (w + center) / 2, (h + center) / 2, gap) && points.every((q, j) => j <= i || !clash(p, q, w, h, gap)));
    if (free || r > 400) return { radius: r, item: { width: w, height: h }, center, points, size: 2 * r + Math.max(w, h) };
  }
}
