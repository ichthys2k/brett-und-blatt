import type { Rechteck } from './ferne';
import { valueNoise } from './rng';

/*
 * Das vierte ferne Land (#2402): die Wüste östlich des Regenwalds. Vom Aussichtsbaum führt ein Weg durch die Sandschlucht zu Fuß
 * hinunter in ein Dünenbecken mit zwei Oasen, der Karawanserei, Felsbögen und dem Tafelfels zum Hinaufsteigen. Geändert wird nur
 * das Gelände östlich von x = 1180 und im Einschnitt am Ostrand des Regenwalds (`test/wueste.test.ts` hält den Rest fest).
 * Reine Formeln in Metern (x nach Osten, z nach Süden), ohne three und DOM.
 */

/** Begehbares Gebiet; es stößt im Westen an `REGEN_GEBIET`. */
export const WUESTE_GEBIET: Rechteck = { x0: 1180, z0: 1900, x1: 2100, z1: 2860 };

/** So breit steigt der Felsrand ringsum zur alten Hochfläche an. */
const RAND = 100;

/** Höhe des ebenen Wüstenbodens. */
export const SANDBODEN = 4;

export const KARAWANSEREI = { x: 1482, z: 2500 } as const;

/** Zwei Oasen: Mitte und Radius der tiefen Stelle. */
export const OASEN = [
  { x: 1630, z: 2590, r: 22 },
  { x: 1400, z: 2130, r: 12 },
] as const;

/** Tafelfels mit ebener Kuppe; von Westen führt eine Rampe hinauf. */
export const TAFELFELS = { x: 1860, z: 2180, kuppe: 16, fuss: 23, hoehe: 16, rampeVon: 1770, rampeBis: 1846, breit: 5 } as const;

/** Felsbögen: Mitte; `laengs` sagt, in welche Richtung sich der Bogen spannt. */
export const FELSBOEGEN = [
  { x: 1580, z: 2360, laengs: 'z' },
  { x: 1900, z: 2450, laengs: 'x' },
] as const;

/** Die Wege: Der erste führt vom Aussichtsbaum durch die Sandschlucht zur Karawanserei und zur großen Oase. */
export const WUESTENWEGE: readonly (readonly (readonly [number, number])[])[] = [
  [
    [966, 2270],
    [972, 2310],
    [990, 2370],
    [1030, 2410],
    [1080, 2420],
    [1180, 2420],
    [1300, 2420],
    [1390, 2440],
    [1440, 2490],
    [1464, 2500],
    [1500, 2500],
    [1540, 2530],
    [1596, 2566],
  ],
  // Durch das Felsentor zum Tafelfels.
  [
    [1440, 2490],
    [1450, 2420],
    [1500, 2360],
    [1620, 2360],
    [1700, 2250],
    [1736, 2180],
    [1770, 2180],
    [1856, 2180],
  ],
  // Zur kleinen Oase.
  [
    [1500, 2360],
    [1460, 2240],
    [1414, 2154],
  ],
  // Zum Sichelbogen.
  [
    [1700, 2250],
    [1850, 2350],
    [1900, 2420],
    [1900, 2480],
  ],
];

/** Abstand zu den Wegen in Metern; weit weg nur `Infinity`. */
export function wuestenWegDistance(x: number, z: number): number {
  if (x < 930 || x > 1990 || z < 2060 || z > 2660) return Infinity;
  let best = Infinity;
  for (const weg of WUESTENWEGE) {
    for (let i = 0; i + 1 < weg.length; i += 1) {
      const [ax, az] = weg[i]!;
      const [bx, bz] = weg[i + 1]!;
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
    }
  }
  return best;
}

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Um Wege und Orte liegt der Sand flach (0), sonst wellt er sich zu Dünen (1). */
function duenig(x: number, z: number): number {
  let u = smooth(5, 26, wuestenWegDistance(x, z));
  u *= smooth(34, 62, Math.hypot(x - KARAWANSEREI.x, z - KARAWANSEREI.z));
  for (const o of OASEN) u *= smooth(o.r + 20, o.r + 60, Math.hypot(x - o.x, z - o.z));
  for (const b of FELSBOEGEN) u *= smooth(18, 36, Math.hypot(x - b.x, z - b.z));
  return u * smooth(30, 60, Math.hypot(x - TAFELFELS.x, z - TAFELFELS.z));
}

/** Lage auf der Dünenwelle: 0 im Tal, 1 auf dem Kamm. */
function duenenWelle(seed: number, x: number, z: number): number {
  return 0.5 + 0.5 * Math.sin((x * 0.9 + z * 0.45 + 46 * valueNoise(seed + 91, x, z, 120)) / 14);
}

/** Wie sehr `(x, z)` ein Dünenkamm ist (0..1); um Wege und Orte, wo der Sand flach liegt, 0. Für den Bewuchs auf den Kämmen. */
export function duenenKamm(seed: number, x: number, z: number): number {
  return duenig(x, z) * duenenWelle(seed, x, z) ** 2;
}

/** Sandboden mit Dünenkämmen, Oasenmulden und dem Tafelfels. */
function becken(seed: number, x: number, z: number): number {
  const u = duenig(x, z);
  const welle = duenenWelle(seed, x, z);
  let y = SANDBODEN + u * welle * welle * (4 + 6 * valueNoise(seed + 92, x, z, 160));
  for (const o of OASEN) {
    const d = Math.hypot(x - o.x, z - o.z);
    if (d >= o.r + 40) continue;
    y += (0.6 - y) * (1 - smooth(o.r + 6, o.r + 40, d));
    y += (-1.8 - y) * (1 - smooth(o.r * 0.5, o.r + 6, d));
  }
  const t = TAFELFELS;
  y += (SANDBODEN + t.hoehe - y) * (1 - smooth(t.kuppe, t.fuss, Math.hypot(x - t.x, z - t.z)));
  if (x > t.rampeVon && x <= t.x) {
    const rampe = SANDBODEN + t.hoehe * Math.min(1, (x - t.rampeVon) / (t.rampeBis - t.rampeVon));
    y = Math.max(y, rampe - 2 * Math.max(0, Math.abs(z - t.z) - t.breit));
  }
  return y;
}

/** Höhe mit der Wüste aus der Höhe `h` davor. */
export function wuestenHoehe(seed: number, x: number, z: number, h: number): number {
  if (x <= 1080) return h;
  const g = WUESTE_GEBIET;
  let y = h;
  const innen = Math.min(x - g.x0, g.x1 - x, z - g.z0, g.z1 - z);
  if (innen > 0) y += (becken(seed, x, z) - y) * smooth(0, RAND, innen);
  // Sandschlucht: Aus dem Regenwald führt ein Einschnitt durch den Felsrand; er trägt nur ab, nie auf.
  if (x < 1420 && z > 2340 && z < 2500) {
    const boden = 26.6 - (26.6 - SANDBODEN) * Math.min(1, Math.max(0, (x - 1090) / 220));
    y = Math.min(y, boden + 1.5 * Math.max(0, Math.abs(z - 2420) - 7));
  }
  return y;
}
