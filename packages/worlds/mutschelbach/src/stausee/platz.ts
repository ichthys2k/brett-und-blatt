/*
 * Was am Stausee steht: die 32 Turmplätze auf dem Beckengrund, die Infotafel auf der Krone, Einlaufturm mit Brücke und
 * der Sendemast. Rein, ohne three und DOM.
 */
import type { WorldStaticColliderSpec } from '@brett-und-blatt/physik3d';
import { AUSSEN, DAMM_HOEHE, GRUND_Y, INNEN, KRONE_Y, SEE, imStausee, seePunkt } from './form';

export { imStausee };

export const SEE_PLAETZE = 32;
/** Höhe eines Stockwerks in Metern; 24 Stockwerke reichen genau bis zur Krone. */
export const STOCK_H = DAMM_HOEHE / 24;

const reif = (n: number, rx: number, rz: number, ab: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const w = ab + (i / n) * Math.PI * 2;
    return [SEE.x + Math.cos(w) * rx, SEE.z + Math.sin(w) * rz];
  });

/** Platz 0 (die eigene Figur) steht im inneren Ring im Süden mit Blick nach Norden, so hat die Kamera hinter ihr Luft. */
export const SEE_SOCKEL: readonly (readonly [number, number])[] = [...reif(10, 13, 9, Math.PI / 2), ...reif(22, 29, 20, Math.PI / 2 + 0.14)];

const kronenPunkt = (grad: number, d = (INNEN + AUSSEN) / 2) => seePunkt((grad * Math.PI) / 180, d);
const [tafelX, tafelZ] = kronenPunkt(275, 6.5);
/** Die Infotafel an der Nordseite; wer davor steht, kann eine Runde beginnen. */
export const SEE_TAFEL = { x: tafelX, z: tafelZ } as const;
const [startX, startZ] = kronenPunkt(268);
/** Ankunft per Schnellreise: auf der Krone neben der Tafel, Blick nach Süden ins Becken. */
export const SEE_START = { x: startX, z: startZ, yaw: Math.PI } as const;
/** Wohin kommt, wen das Wasser erreicht hat bzw. wer gerettet ist. */
export const SEE_RAUS = SEE_START;
const [gx, gz] = kronenPunkt(203);
export const SEE_GERETTET = { x: gx, z: gz, yaw: -1.2 } as const;

export const EINLAUF = { x: SEE.x - 34, z: SEE.z - 13, r: 3, oben: KRONE_Y + 9 } as const;
/** Von der Krone zum Einlaufturm. */
export const BRUECKE = { von: kronenPunkt(200, INNEN + 0.5), bis: [EINLAUF.x - EINLAUF.r * 0.8, EINLAUF.z - EINLAUF.r * 0.55] as const, breite: 2.4 };
export const MAST = { x: seePunkt((272 * Math.PI) / 180, 30)[0], z: seePunkt((272 * Math.PI) / 180, 30)[1], h: 55 } as const;

export const anSeeTafel = (x: number, z: number): boolean => Math.hypot(x - SEE_TAFEL.x, z - SEE_TAFEL.z) < 7;

export function seeColliders(y: (x: number, z: number) => number): WorldStaticColliderSpec[] {
  const out: WorldStaticColliderSpec[] = [
    { kind: 'cuboid', id: 'see-tafel', position: [SEE_TAFEL.x, y(SEE_TAFEL.x, SEE_TAFEL.z) + 1.2, SEE_TAFEL.z], half: [1.3, 1.2, 0.15] },
    { kind: 'cuboid', id: 'see-turm', position: [EINLAUF.x, (GRUND_Y + EINLAUF.oben) / 2, EINLAUF.z], half: [EINLAUF.r * 0.8, (EINLAUF.oben - GRUND_Y) / 2, EINLAUF.r * 0.8] },
  ];
  // Der Steg als Reihe kleiner Platten (die Brücke läuft schräg).
  const [ax, az] = BRUECKE.von;
  const [bx, bz] = BRUECKE.bis;
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.8);
  for (let i = 0; i <= n; i += 1) {
    out.push({ kind: 'cuboid', id: `see-steg-${i}`, position: [ax + ((bx - ax) * i) / n, KRONE_Y - 0.2, az + ((bz - az) * i) / n], half: [BRUECKE.breite / 2, 0.2, BRUECKE.breite / 2] });
  }
  return out;
}
