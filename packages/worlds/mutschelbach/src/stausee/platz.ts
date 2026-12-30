/*
 * Was am Stausee steht: die 32 Turmplätze auf dem Beckengrund, die Infotafel auf der Krone, Einlaufturm mit Brücke und
 * der Sendemast. Rein, ohne three und DOM.
 */
import { AUSSEN, DAMM_HOEHE, GRUND_Y, INNEN, KRONE_Y, SEE, imStausee, seeLage, seePunkt } from './form';

export { imStausee };

export const SEE_PLAETZE = 32;
/** Höhe eines Stockwerks in Metern; 24 Stockwerke reichen genau bis zur Krone. */
export const STOCK_H = DAMM_HOEHE / 24;
/** Höher als die Krone steigt das Wasser nie. */
export const SEE_HOECHSTE = 24;

/**
 * Wasserspiegel (Welt-y) bei `(x, z)`, sonst `null`. `wasser` ist der angezeigte Stand in Stockwerken, so wie ihn die
 * Zeichnung führt. Wer oben auf seinem Turm steht (`reitet`), schwimmt nicht.
 */
export function seeSpiegel(lage: { aktiv: boolean; reitet: boolean; wasserIst: number }, x: number, z: number): number | null {
  if (!lage.aktiv || lage.reitet) return null;
  const h = Math.min(SEE_HOECHSTE, lage.wasserIst) * STOCK_H;
  if (h <= 0.02 || Math.abs(x - SEE.x) > 100 || Math.abs(z - SEE.z) > 100 || seeLage(x, z).d >= INNEN) return null;
  return GRUND_Y + Math.max(h, 0.2);
}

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
