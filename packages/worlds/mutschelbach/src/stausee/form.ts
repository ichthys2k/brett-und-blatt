/*
 * Stausee Glems (Oberbecken des Pumpspeicherwerks) auf der Alb südöstlich der Achalm: Maße, Umriss und die Form des
 * Geländes. Der Umriss stammt aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL, Weg 24469374), waagrecht im Maßstab
 * 1:3, die Höhe von Damm und Wasser ungefähr wie in Wirklichkeit. Er liegt außerhalb der Baureichweite (`WELT_ALT`),
 * berührt also nichts Gebautes. Rein, ohne three und DOM; über `relief.ts` rechnet auch der Spieleserver damit.
 */

export const SEE = { x: 760, z: 1340 } as const;
/** Höhe der Dammkrone und des Beckengrunds in Metern. */
export const KRONE_Y = 72;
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

/** Höhe mit dem Stausee aus der Höhe `h` davor; weit weg genau `h`. */
export function stauseeHoehe(x: number, z: number, h: number): number {
  if (Math.abs(x - SEE.x) > 190 || Math.abs(z - SEE.z) > 180) return h;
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

/** Wanderweg von der Achalm hinauf zur Infotafel an der Nordseite (Meter); nur Farbe, das Gelände bleibt. */
export const SEEWEG: readonly (readonly [number, number])[] = [[476, 660], [500, 730], [560, 850], [620, 960], [690, 1080], [720, 1190], [756, 1262], [766, 1290]];

export function seewegAbstand(x: number, z: number): number {
  if (x < 440 || x > 800 || z < 630 || z > 1320) return Infinity;
  let best = Infinity;
  for (let i = 0; i + 1 < SEEWEG.length; i += 1) {
    const [ax, az] = SEEWEG[i]!;
    const [bx, bz] = SEEWEG[i + 1]!;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}
