/*
 * Der Albtrauf beim Schlösschen Lichtenstein: eine Hochfläche mit steiler Felswand zum Dorf, ein begehbarer Aufstieg
 * an ihrer Westflanke und weiter westlich die Rampe der Echazbahn (Zahnstange, `trassen.ts`). Das Dorf und die freien Bauflächen bleiben unten im Tal. Reine Formeln in Metern (x nach Osten,
 * z nach Süden), ohne three und DOM.
 */
import { TRASSE_STREIFEN, ZAHNSTANGE, ZAHNSTANGE_OBEN } from './trassen';

/** Höhe der Hochfläche über dem Tal. */
export const ALBTRAUF_HOEHE = 34;

/** Lage der Felskante (z) bei `x`, leicht gewellt. */
export const felsKante = (x: number): number => 1006 + 4 * Math.sin(x / 13);

/** Der Weg hinauf: vom Ortsweg im Westen des Dorfs an der Westflanke empor und oben zum Schlösschen. */
export const AUFSTIEG: readonly (readonly [number, number])[] = [
  [250, 945],
  [244, 975],
  [236, 1000],
  [212, 1022],
  [206, 1052],
  [228, 1070],
  [262, 1052],
  [276, 1024],
];
/** Halbe Breite der ebenen Rampe und Breite der Böschung daneben (Meter). */
const RAMPE_HALB = 4;
const RAMPE_HANG = 6;

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Weglänge bis zu jedem Stützpunkt. */
const weglaengen = (p: typeof AUFSTIEG): number[] => p.reduce<number[]>((l, [x, z], i) => [...l, i === 0 ? 0 : l[i - 1]! + Math.hypot(x - p[i - 1]![0], z - p[i - 1]![1])], []);
const BIS = weglaengen(AUFSTIEG);
/** Die Steigung beginnt kurz vor der Kante und ist am fünften Stützpunkt oben. */
const STEIGT_AB = BIS[1]! + 10;
const OBEN_AB = BIS[5]!;
const BAHN_BIS = weglaengen(ZAHNSTANGE);
/** Länge der steigenden Strecke der Zahnstange und ihre Steigung (Höhe je Meter). */
export const ZAHNSTANGE_LAENGE = BAHN_BIS[ZAHNSTANGE_OBEN]!;
export const ZAHNSTANGE_STEIGUNG = ALBTRAUF_HOEHE / ZAHNSTANGE_LAENGE;
/** Halbe Breite des ebenen Bahnstreifens und Breite der Böschung daneben (Meter). */
const BAHN_HALB = TRASSE_STREIFEN / 2;
const BAHN_HANG = 12;

/**
 * Abstand zu einem Linienzug und die Weglänge dorthin. Die Weglänge mittelt über alle fast gleich nahen Stücke, damit
 * es innen in den Kehren keine Stufe gibt.
 */
function amZug(punkte: typeof AUFSTIEG, bis: readonly number[], x: number, z: number): { d: number; s: number } {
  const nah: { e: number; s: number }[] = [];
  let d = Infinity;
  for (let i = 0; i + 1 < punkte.length; i += 1) {
    const [ax, az] = punkte[i]!;
    const [bx, bz] = punkte[i + 1]!;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const e = Math.hypot(x - ax - t * dx, z - az - t * dz);
    d = Math.min(d, e);
    nah.push({ e, s: bis[i]! + t * Math.sqrt(dx * dx + dz * dz) });
  }
  let [summe, gewicht] = [0, 0];
  for (const n of nah) {
    const w = Math.max(0, 1 - (n.e - d) / 6) ** 2;
    summe += n.s * w;
    gewicht += w;
  }
  return { d, s: summe / gewicht };
}

/** Abstand zum Aufstieg und die Weglänge dorthin; `null` weit weg. */
const amAufstieg = (x: number, z: number) => (x < 190 || x > 295 || z < 930 || z > 1090 ? null : amZug(AUFSTIEG, BIS, x, z));
/** Ebenso für die Zahnstange. */
const amBahnhang = (x: number, z: number) => (x < 140 || x > 315 || z < 975 || z > 1110 ? null : amZug(ZAHNSTANGE, BAHN_BIS, x, z));

/** Abstand zur Zahnstange in Metern, weit weg `Infinity`. */
export const zahnstangeAbstand = (x: number, z: number): number => amBahnhang(x, z)?.d ?? Infinity;

/** Abstand zum Aufstieg in Metern, weit weg `Infinity`. */
export const aufstiegAbstand = (x: number, z: number): number => amAufstieg(x, z)?.d ?? Infinity;

/** Liegt `(x, z)` auf der Hochfläche samt Felswand? */
export const aufAlbtrauf = (x: number, z: number): boolean => x > 238 && x < 374 && z > felsKante(x) - 6 && z < 1090;

/** Hebt den Boden `h` zur Hochfläche und legt die Zahnstange und den Aufstieg hinein. */
export function mitAlbtrauf(x: number, z: number, h: number): number {
  if (x < 140 || x > 380 || z < 930 || z > 1160) return h;
  const kante = felsKante(x);
  const w = smooth(kante - 5, kante + 1, z) * smooth(238, 262, x) * (1 - smooth(352, 374, x));
  // Oben eben; weiter südlich geht die Fläche in die höheren Hänge dahinter über.
  const oben = h <= ALBTRAUF_HOEHE ? ALBTRAUF_HOEHE : ALBTRAUF_HOEHE + (h - ALBTRAUF_HOEHE) * smooth(1075, 1155, z);
  let y = h + (oben - h) * w;
  const b = amBahnhang(x, z);
  // Vor dem Beginn der Zahnstange bleibt der ebene Streifen (und die Baufläche daneben), wie er ist.
  if (b && b.d < BAHN_HALB + BAHN_HANG && b.s > 0) {
    const hoehe = ALBTRAUF_HOEHE * Math.min(1, b.s / ZAHNSTANGE_LAENGE);
    // Die Baufläche nordöstlich des Beginns (bis x 228, z 988) bleibt ganz eben.
    const frei = Math.max(smooth(988, 998, z), smooth(228, 236, x));
    y += (hoehe - y) * (1 - smooth(BAHN_HALB, BAHN_HALB + BAHN_HANG, b.d)) * frei;
  }
  const a = amAufstieg(x, z);
  if (a && a.d < RAMPE_HALB + RAMPE_HANG) {
    const rampe = ALBTRAUF_HOEHE * Math.max(0, Math.min(1, (a.s - STEIGT_AB) / (OBEN_AB - STEIGT_AB)));
    // Unten im Tal bleibt der Boden, wie er ist.
    const ziel = a.s <= STEIGT_AB ? h : rampe;
    y += (ziel - y) * (1 - smooth(RAMPE_HALB, RAMPE_HALB + RAMPE_HANG, a.d));
  }
  return y;
}
