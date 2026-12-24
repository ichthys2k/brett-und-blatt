/*
 * Feste Geografie von Mutschelland: Achalm, Echaz und Albtrauf als reine Formeln in Metern (x nach Osten, z nach Süden).
 * Daraus formt `relief.ts` das begehbare Gelände.
 */

/** Mittelpunkt des Achalm-Kegels (Südosten der Stadt) und Radius der Kachelringe. */
export const ACHALM = { x: 470, z: 640, ringe: 3 } as const;
/** Höhe der Achalm-Kuppe über dem Tal in Metern. */
export const ACHALM_TOP = 62;

/** Linie der Echaz südlich der Stadt (von Osten nach Westen). */
export const ECHAZ: readonly (readonly [number, number])[] = [
  [2700, 520],
  [1500, 470],
  [900, 420],
  [500, 330],
  [200, 300],
  [-100, 270],
  [-500, 340],
  [-900, 260],
  [-1500, 330],
  [-2700, 390],
];

/** Mittellinie des Albtraufs: Bergkette im Süden, die die Welt abschließt. */
export function traufZ(x: number): number {
  return 1020 + 90 * Math.sin(x / 260) + 40 * Math.sin(x / 90);
}

function distToSegment(px: number, pz: number, a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}

/** Abstand zur Echaz in Metern. */
export function echazDistance(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < ECHAZ.length; i += 1) best = Math.min(best, distToSegment(x, z, ECHAZ[i]!, ECHAZ[i + 1]!));
  return best;
}

/**
 * Weg von der Brücke über die Echaz (x = 0) zur Burg Achalm: Fußweg in Schlangenlinien, der den Kegel von Norden
 * her in Kehren hinaufführt. Linie in Metern (x nach Osten, z nach Süden).
 */
export const BURGWEG: readonly (readonly [number, number])[] = [
  [0, 160],
  [0, 300],
  [60, 360],
  [180, 410],
  [300, 470],
  [380, 520],
  [450, 540],
  [380, 580],
  [450, 600],
  [500, 625],
  [472, 628],
];

/** Abstand zum Burgweg in Metern. */
export function burgwegDistance(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < BURGWEG.length; i += 1) best = Math.min(best, distToSegment(x, z, BURGWEG[i]!, BURGWEG[i + 1]!));
  return best;
}

/** Länge der Landstraßen vor den Toren in Metern, von der Stadtmitte aus gemessen. */
export const LANDSTRASSE = 280;
/** Halbe Breite der Landstraßen in Metern (drei Zellen von 2,4 m). */
export const LANDSTRASSE_HALB = 3.6;
/** Halbe Seite der Stadt in Metern (Mauer); die Landstraßen beginnen an den Toren. */
const TOR_R = 57.6;

/** Liegt `(x, z)` auf einer Landstraße vor Nordtor, Tübinger Tor (Süden) oder Gartentor (Osten)? */
export function aufLandstrasse(x: number, z: number): boolean {
  if (Math.abs(x) <= LANDSTRASSE_HALB && Math.abs(z) > TOR_R && Math.abs(z) <= LANDSTRASSE) return true;
  return Math.abs(z) <= LANDSTRASSE_HALB && x > TOR_R && x <= LANDSTRASSE;
}

/** Abstand zur Mittellinie der Landstraße in Metern, `Infinity` abseits ihrer Länge. */
export function landstrasseAbstand(x: number, z: number): number {
  const nordSued = Math.abs(z) > TOR_R && Math.abs(z) <= LANDSTRASSE ? Math.abs(x) : Infinity;
  const ost = x > TOR_R && x <= LANDSTRASSE ? Math.abs(z) : Infinity;
  return Math.min(nordSued, ost);
}
