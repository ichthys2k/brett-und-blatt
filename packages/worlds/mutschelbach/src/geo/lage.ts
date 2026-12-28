/*
 * Lage der fernen Länder (Umbau „Klimakranz“): Jedes Land rechnet in seinen eigenen, lokalen Koordinaten (so, wie es
 * entstanden ist) und steht in der Welt um Vierteldrehungen gedreht und verschoben. Höhen, Wege, Orte, Pflanzen und Tiere
 * gehen über `toWelt` und `toLokal`. Rein, ohne three und DOM.
 */
import { NEUE_LANDSCHAFT } from './landschaft';

/** Verschiebung in Metern und Vierteldrehungen (Drehsinn wie `rotY` der Teile: eine Drehung macht aus Westen Süden). */
export interface Lage {
  dx: number;
  dz: number;
  q: 0 | 1 | 2 | 3;
}

/** Die vier fernen Länder und der Albpass am Weg zur Savanne. */
export type LandId = 'savanne' | 'albpass' | 'bambus' | 'regen' | 'wueste';

export const HIER: Lage = { dx: 0, dz: 0, q: 0 };

export const LAGEN: Readonly<Record<LandId, Lage>> = {
  // Die Savanne rückt im Süden an die Stadt heran, gleich hinter den Albpass; die Bambusberge liegen im Westen, die Wüste im Osten.
  // In der neuen Landschaft reicht die Alb weiter nach Süden: Der Pass liegt an ihrem Südrand, die Savanne darunter.
  savanne: { dx: 0, dz: NEUE_LANDSCHAFT ? -170 : -400, q: 0 },
  albpass: { dx: 0, dz: NEUE_LANDSCHAFT ? 30 : -400, q: 0 },
  bambus: { dx: -420, dz: -2660, q: 0 },
  // Eine Vierteldrehung: Der Westeingang zeigt nach Süden zur Stadt.
  regen: { dx: -2380, dz: -820, q: 1 },
  wueste: { dx: -20, dz: -2660, q: 0 },
};

export function drehe(q: Lage['q'], x: number, z: number): [number, number] {
  return q === 0 ? [x, z] : q === 1 ? [z, -x] : q === 2 ? [-x, -z] : [-z, x];
}

export function toWelt(l: Lage, x: number, z: number): [number, number] {
  const [a, b] = drehe(l.q, x, z);
  return [a + l.dx, b + l.dz];
}

export function toLokal(l: Lage, x: number, z: number): [number, number] {
  return drehe(((4 - l.q) % 4) as Lage['q'], x - l.dx, z - l.dz);
}

interface Kasten {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

function kasten(a: readonly [number, number], b: readonly [number, number]): Kasten {
  return { x0: Math.min(a[0], b[0]), z0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), z1: Math.max(a[1], b[1]) };
}

export const rectWelt = (l: Lage, r: Kasten): Kasten => kasten(toWelt(l, r.x0, r.z0), toWelt(l, r.x1, r.z1));
export const rectLokal = (l: Lage, r: Kasten): Kasten => kasten(toLokal(l, r.x0, r.z0), toLokal(l, r.x1, r.z1));

/** Drehung in Grad (`rotY` eines Teils, `drehung` eines Schilds) in der Welt. */
export const dreheGrad = (l: Lage, grad: number): number => (grad + 90 * l.q) % 360;
