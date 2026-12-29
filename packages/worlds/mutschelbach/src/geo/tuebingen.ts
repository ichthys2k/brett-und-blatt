/*
 * Die Tübinger Landschaft im Nordwesten, verkleinert und an den Lauf des Neckars gedreht (stromab geht es hier nach
 * Südosten, in echt nach Nordosten): Neckartal, daneben der schmale Rücken aus Wurmlinger Berg, Spitzberg und Schlossberg,
 * der Sattel der Altstadt, der Österberg, dahinter das Ammertal und der Schönbuch mit dem Goldersbach. Dazu das Land am
 * Nordufer des Neckars, das bis ans Wasser zum Regenwald gehört. Reine Formeln in Metern, ohne three und DOM.
 */
import { linienAbstand } from '../linie';
import { valueNoise } from '../rng';
import { NEUE_LANDSCHAFT } from './landschaft';
import { AMMER, GOLDERSBACH, NECKAR } from './heimat';
import { ammerRegenGrenze, ammerauenHoehe } from './ammerauen';

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

type Linie = readonly (readonly [number, number])[];

/** Wert einer Linie, die in `x` steigt, an der Stelle `x`; vor und hinter ihr läuft sie gerade weiter. */
function zAuf(linie: Linie, x: number): number {
  let i = 1;
  while (i < linie.length - 1 && linie[i]![0] < x) i += 1;
  const [[ax, az], [bx, bz]] = [linie[i - 1]!, linie[i]!];
  return az + ((x - ax) * (bz - az)) / (bx - ax);
}

/** West- und Ostrand des Regenwalds, von Norden nach Süden (x bei z), nach der Skizze von Cornelius. */
const REGEN_WEST: Linie = [[-2100, -1010], [-1963, -1034], [-1828, -1028], [-1671, -984], [-1505, -824], [-1399, -677], [-1280, -605], [-1139, -551], [-935, -479], [-640, -310]];
const REGEN_OST: Linie = [[-2100, 1230], [-2069, 1206], [-1843, 1040], [-1593, 883], [-1374, 789], [-1160, 680], [-1029, 660], [-935, 680], [-841, 617]];

/** Wie weit nördlich des Neckars `(x, z)` liegt, senkrecht zur Himmelsrichtung gemessen (negativ: südlich). */
export const nordDesNeckars = (x: number, z: number): number => zAuf(NECKAR, x) - z;

/** Talachse der Ammer; sie reicht über die Quelle hinaus bis ans Meer. */
const AMMERTAL: Linie = [[-1900, -1850], [-1700, -1680], ...AMMER.slice(0, AMMER.findIndex(([x]) => x === -790) + 1)];
/** Dieselbe Achse bis zur Mündung in den Neckar. */
const AMMER_BIS_NECKAR: Linie = [[-1900, -1850], [-1700, -1680], ...AMMER];

/** Liegt `(x, z)` jenseits der Ammer, wo der Schönbuch beginnt? */
const jenseitsDerAmmer = (x: number, z: number): boolean => (x > -790 ? z < -560 : z < zAuf(AMMERTAL, x));

/**
 * Wie tief `(x, z)` im Regenwald liegt (Meter, negativ draußen): das Land im Norden, der Streifen bis zum Neckar und der
 * ganze Schönbuch bis an den Rand des Ammertals. Die Ränder schwingen.
 */
export function regenwaldTiefe(x: number, z: number): number {
  if (!NEUE_LANDSCHAFT || z > -480 || x < -2300 || x > 1400) return -1;
  const welle = 70 * (valueNoise(8831, x, z, 130) - 0.5) + 30 * (valueNoise(8832, x, z, 45) - 0.5);
  const schoenbuch = jenseitsDerAmmer(x, z) ? linienAbstand(x, z, AMMER_BIS_NECKAR) - 62 + welle * 0.4 : -1;
  const tief = Math.min(Math.max(x - zAuf(REGEN_WEST, z) + welle, schoenbuch), zAuf(REGEN_OST, z) - x + welle, nordDesNeckars(x, z));
  // Der Wald bleibt auf dem alten Land; die neuen Ammerauen sind Wiese.
  return tief > 0 ? Math.min(tief, ammerRegenGrenze(x, z)) : tief;
}

/** Die Rücken zwischen Neckar und Ammer: Kamm mit Höhe, halber Breite oben und Fuß (Abstand vom Kamm). */
interface Kamm {
  x: number;
  z: number;
  h: number;
  oben: number;
  fuss: number;
}
const RUECKEN: readonly (readonly Kamm[])[] = [
  // Wurmlinger Berg mit der Kuppe der Kapelle, ein Sattel, der lange Spitzberg und an seinem Ende der Schlossberg.
  [
    { x: -1575, z: -1392, h: 38, oben: 9, fuss: 88 },
    { x: -1512, z: -1350, h: 17, oben: 5, fuss: 80 },
    { x: -1450, z: -1306, h: 35, oben: 12, fuss: 96 },
    { x: -1330, z: -1205, h: 34, oben: 14, fuss: 96 },
    { x: -1225, z: -1100, h: 27, oben: 12, fuss: 88 },
    { x: -1128, z: -1004, h: 23, oben: 20, fuss: 70 },
    // Der Sattel der Altstadt zwischen Schlossberg und Österberg.
    { x: -1040, z: -915, h: 6, oben: 24, fuss: 80 },
    { x: -955, z: -838, h: 28, oben: 12, fuss: 84 },
    { x: -888, z: -748, h: 30, oben: 14, fuss: 84 },
  ],
];
const SCHOENBUCH_H = 38;

/** Höhe der Rücken über dem Talboden. */
function rueckenHoehe(x: number, z: number): number {
  let best = 0;
  for (const kamm of RUECKEN) {
    for (let i = 0; i + 1 < kamm.length; i += 1) {
      const [a, b] = [kamm[i]!, kamm[i + 1]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(x - a.x - t * dx, z - a.z - t * dz);
      const s = t * t * (3 - 2 * t);
      const mix = (u: number, v: number): number => u + (v - u) * s;
      best = Math.max(best, mix(a.h, b.h) * (1 - smooth(mix(a.oben, b.oben), mix(a.fuss, b.fuss), d)));
    }
  }
  return best;
}

/** Wie sehr `(x, z)` zur Tübinger Landschaft gehört (0 bis 1): vom Neckar bis an den Regenwald, südlich nur die Talaue. */
export function tuebingenAnteil(x: number, z: number): number {
  if (!NEUE_LANDSCHAFT || x > -420 || x < -2300 || z > -480 || z < -2200) return 0;
  const r = Math.hypot(x, z);
  if (r <= 970) return 0;
  const nord = nordDesNeckars(x, z);
  const ufer = nord > 0 ? 1 : 1 - smooth(45, 130, linienAbstand(x, z, NECKAR));
  return ufer * smooth(970, 1060, r) * smooth(0, 220, zAuf(REGEN_WEST, z) - x);
}

/** Höhe mit der Tübinger Landschaft aus der Höhe `h` davor (noch ohne Flüsse und Küste). */
export function tuebingenHoehe(seed: number, x: number, z: number, h: number): number {
  const w = tuebingenAnteil(x, z);
  if (w <= 0) return h;
  const ammer = linienAbstand(x, z, AMMERTAL);
  let y = 1.7 + (valueNoise(seed + 131, x, z, 90) - 0.5) * 1.2 + rueckenHoehe(x, z) * (0.93 + 0.14 * valueNoise(seed + 132, x, z, 55));
  // Jenseits der Ammer steigt der Schönbuch an, von Klingen gekerbt; der Goldersbach schneidet sein Tal hinein.
  if (jenseitsDerAmmer(x, z)) {
    const kante = 38 + 60 * valueNoise(seed + 133, x, z, 75);
    const neckar = linienAbstand(x, z, NECKAR);
    const hoch = smooth(kante, kante + 100, ammer) * smooth(26, 125, linienAbstand(x, z, GOLDERSBACH)) * smooth(60, 200, neckar);
    y += hoch * (SCHOENBUCH_H + 8 * (valueNoise(seed + 134, x, z, 180) - 0.5) + 3 * (valueNoise(seed + 135, x, z, 50) - 0.5));
  }
  return ammerauenHoehe(seed, x, z, h + (y - h) * w);
}

/** Liegt `(x, z)` im Tübinger Land nördlich des Neckars? Dort endet, was zu den Bambusbergen gehört. */
export const inTuebingen = (x: number, z: number): boolean => NEUE_LANDSCHAFT && x < -420 && x > -2300 && z < -480 && z > -2200 && Math.hypot(x, z) > 975 && nordDesNeckars(x, z) > 0 && regenwaldTiefe(x, z) <= 0;

export type TuebingenGegend = 'spitzberg' | 'tal';

/** Was in der Tübinger Landschaft wächst; `null` außerhalb. */
export function tuebingenGegend(x: number, z: number): TuebingenGegend | null {
  if (!inTuebingen(x, z)) return null;
  return rueckenHoehe(x, z) > 5 ? 'spitzberg' : 'tal';
}
