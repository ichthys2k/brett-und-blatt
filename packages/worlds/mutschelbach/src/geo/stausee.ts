/*
 * Stausee Glems (Oberbecken des Pumpspeicherwerks) nordöstlich der Achalm: Maße, Umriss und die Form des
 * Geländes. Der Umriss stammt aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL, Weg 24469374), waagrecht im Maßstab
 * 1:3, die Höhe von Damm und Wasser ungefähr wie in Wirklichkeit. Der Damm steht als flacher Hügel im Tal
 * (Krone auf 20 m), damit Achalm und Oststraße frei bleiben. Rein, ohne three und DOM; über `relief.ts` rechnet auch der Spieleserver damit.
 * In der neuen Landschaft liegt das Oberbecken wie in Wirklichkeit oben auf der Alb, am alten Platz das Unterbecken.
 */
import { linienAbstand } from '../linie';
import { NEUE_LANDSCHAFT } from './landschaft';

/** Unterbecken im Tal (neue Landschaft); vorher stand hier das Oberbecken. */
export const UNTERBECKEN = { x: 615, z: -212, r: 34 } as const;
export const SEE: { readonly x: number; readonly z: number } = NEUE_LANDSCHAFT ? { x: 870, z: 20 } : UNTERBECKEN;
/** Höhe der Dammkrone und des Beckengrunds in Metern. */
export const KRONE_Y = NEUE_LANDSCHAFT ? 82 : 20;
export const DAMM_HOEHE = 19.2;
export const GRUND_Y = KRONE_Y - DAMM_HOEHE;

/** Wasserfläche in Wirklichkeit: Meter um die Beckenmitte (x nach Osten, z nach Süden). */
const UMRISS: readonly (readonly [number, number])[] = [
  [-33, -115], [0, -118], [31, -118], [60, -113], [90, -106], [117, -95], [145, -76], [166, -51], [179, -15], [179, 22], [172, 49], [153, 78],
  [138, 93], [120, 105], [84, 121], [59, 127], [37, 130], [12, 131], [-30, 123], [-48, 116], [-67, 107], [-91, 89], [-106, 72], [-119, 52],
  [-131, 28], [-139, 4], [-142, -12], [-142, -30], [-140, -45], [-134, -60], [-126, -74], [-108, -89], [-81, -102], [-62, -107],
];
export const ECKEN: readonly (readonly [number, number])[] = UMRISS.map(([x, z]) => [(x - 18) / 3, (z - 6) / 3] as const);

/** Radiale Abstände zum Umriss (Meter): Fuß der Wand, Kronen-Innenkante, Außenkante der Krone. */
export const FUSS = -13;
export const INNEN = 1.5;
export const AUSSEN = 8;
/** Auffahrt an der Innenwand (Süden bis Westen), Winkel in Grad ab Osten im Uhrzeigersinn; so kommt man hinaus. */
export const RAMPE = { von: 55, bis: 150, breite: 5 } as const;
const BOESCHUNG = 0.7;
const EINSCHNITT = 0.8;

/** Abstand des Umrisses von der Mitte in Richtung `w` (Bogenmaß, 0 = Ost, π/2 = Süd). */
export function umrissR(w: number): number {
  const dx = Math.cos(w);
  const dz = Math.sin(w);
  let best = 0;
  for (let i = 0; i < ECKEN.length; i += 1) {
    const [ax, az] = ECKEN[i]!;
    const [bx, bz] = ECKEN[(i + 1) % ECKEN.length]!;
    const [ex, ez] = [bx - ax, bz - az];
    const n = dx * ez - dz * ex;
    if (Math.abs(n) < 1e-9) continue;
    const t = (ax * ez - az * ex) / n;
    const s = (ax * dz - az * dx) / n;
    if (t > best && s >= -1e-6 && s <= 1 + 1e-6) best = t;
  }
  return best;
}

/** Punkt im Abstand `d` vom Umriss in Richtung `w`, in Weltkoordinaten. */
export function seePunkt(w: number, d: number): [number, number] {
  const r = umrissR(w) + d;
  return [SEE.x + Math.cos(w) * r, SEE.z + Math.sin(w) * r];
}

/** Radialer Abstand zum Umriss (negativ innen) und Richtung in Grad (0..360). */
export function seeLage(x: number, z: number): { d: number; grad: number } {
  const w = Math.atan2(z - SEE.z, x - SEE.x);
  return { d: Math.hypot(x - SEE.x, z - SEE.z) - umrissR(w), grad: ((w * 180) / Math.PI + 360) % 360 };
}

/** Höhe der Auffahrt in Richtung `grad`, `null` außerhalb. */
export function rampenY(grad: number): number | null {
  if (grad < RAMPE.von || grad > RAMPE.bis) return null;
  return GRUND_Y + (DAMM_HOEHE * (grad - RAMPE.von)) / (RAMPE.bis - RAMPE.von);
}

/** Mulde des Unterbeckens: Sie reicht unter den Wasserspiegel und füllt sich so von selbst. */
function unterbeckenHoehe(x: number, z: number, h: number): number {
  const d = Math.hypot(x - UNTERBECKEN.x, z - UNTERBECKEN.z) - UNTERBECKEN.r;
  if (d >= 30) return h;
  return Math.min(h, Math.max(-2.4, -0.3 + d * 0.35)) * (1 - ebenAb(d)) + h * ebenAb(d);
}

/** 0 am Becken, 1 ab 30 m davor. */
const ebenAb = (d: number): number => Math.min(1, Math.max(0, (d - 4) / 26));

/** Höhe mit dem Stausee aus der Höhe `h` davor; weit weg genau `h`. */
export function stauseeHoehe(x: number, z: number, h: number): number {
  if (Math.abs(x - SEE.x) > 190 || Math.abs(z - SEE.z) > 180) return NEUE_LANDSCHAFT ? unterbeckenHoehe(x, z, h) : h;
  const { d, grad } = seeLage(x, z);
  if (d >= AUSSEN) return Math.min(KRONE_Y + (d - AUSSEN) * EINSCHNITT, Math.max(KRONE_Y - (d - AUSSEN) * BOESCHUNG, h));
  if (d >= INNEN) return KRONE_Y;
  const rampe = rampenY(grad);
  // Mit Auffahrt: eben auf der Fahrbahn, dahinter die Wand bis zur Krone.
  const fuss = rampe === null ? FUSS : FUSS + RAMPE.breite;
  const unten = rampe ?? GRUND_Y;
  if (d <= fuss) return d <= FUSS ? GRUND_Y : unten;
  return unten + ((KRONE_Y - unten) * (d - fuss)) / (INNEN - fuss);
}

/** Liegt `(x, z)` im Becken oder auf dem Damm (samt `rand` Metern davor)? Dort wächst nichts. */
export const imStausee = (x: number, z: number, rand = 30): boolean => Math.abs(x - SEE.x) < 200 && Math.abs(z - SEE.z) < 190 && seeLage(x, z).d < AUSSEN + rand;

/** Wanderweg zur Infotafel an der Nordseite (Meter), vom Fuß der Achalm bzw. von Glems die Steige hinauf; nur Farbe, das Gelände bleibt. */
export const SEEWEG: readonly (readonly [number, number])[] = NEUE_LANDSCHAFT
  ? [[742, -170], [760, -105], [775, -37], [800, -28], [838, -44], [872, -38]]
  : [[484, -20], [524, -90], [545, -180], [555, -262], [590, -272], [617, -262]];

export function seewegAbstand(x: number, z: number): number {
  if (NEUE_LANDSCHAFT ? x < 700 || x > 910 || z < -210 || z > 10 : x < 450 || x > 650 || z < -310 || z > 0) return Infinity;
  return linienAbstand(x, z, SEEWEG);
}
