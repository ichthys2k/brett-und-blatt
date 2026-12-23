import { valueNoise } from './rng';
import { NEBEN_AB_X, WELT_R } from './spec';

/*
 * Das erste ferne Land (#2257, Etappe 9 der Tier-Biome): ein Bergsattel am Südrand der Alb und dahinter der Kessel der
 * Savanne. Alles liegt südlich von `FERN_AB` und damit außerhalb der alten Welt: Dort kann nichts gebaut oder geformt sein
 * (Bauen bis 1400 m, der größte Pinsel reicht 80 m weiter). Innerhalb bleibt jede Höhe, wie sie war (Test `ferne.test.ts`).
 * Reine Formeln in Metern (x nach Osten, z nach Süden), ohne three und DOM.
 */

/** Erst südlich dieser Linie ändert sich das Gelände. */
export const FERN_AB = 1488;

export interface Rechteck {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Begehbare Grenze der alten Welt (Quadrat). */
export const ALT_GRENZE = WELT_R - 20;
/** Begehbares Gebiet südlich der alten Welt: Alb, Pass und Savanne. */
export const FERN_GEBIET: Rechteck = { x0: -740, z0: ALT_GRENZE, x1: 340, z1: 2940 };
/** So weit über das Gebiet hinaus wird Gelände gezeichnet. */
export const FERN_SAUM = 400;

export const inFerne = (x: number, z: number): boolean => z > FERN_GEBIET.z0 && z <= FERN_GEBIET.z1 && x >= FERN_GEBIET.x0 && x <= FERN_GEBIET.x1;

/** Der nächste Punkt der begehbaren Welt (altes Quadrat und fernes Land). */
export function begrenze(x: number, z: number): [number, number] {
  // Die Nebenwelten (#2258) weit im Osten halten mit eigenen Wänden.
  if (x >= NEBEN_AB_X) return [x, z];
  if (inFerne(x, z)) return [x, z];
  const in1 = (r: Rechteck): [number, number] => [Math.max(r.x0, Math.min(r.x1, x)), Math.max(r.z0, Math.min(r.z1, z))];
  const alt = in1({ x0: -ALT_GRENZE, z0: -ALT_GRENZE, x1: ALT_GRENZE, z1: ALT_GRENZE });
  const fern = in1(FERN_GEBIET);
  return Math.hypot(alt[0] - x, alt[1] - z) <= Math.hypot(fern[0] - x, fern[1] - z) ? alt : fern;
}

/** Der Albweg: von der Brücke über die Echaz die Alb hinauf, durch den Sattel und hinunter ans Wasserloch. */
export const ALBWEG: readonly (readonly [number, number])[] = [
  [0, 306],
  [-18, 322],
  [-27, 330],
  [-29, 341],
  [-41, 346],
  [-42, 360],
  [-48, 396],
  [-102, 498],
  [-150, 618],
  [-150, 672],
  [-180, 738],
  [-180, 820],
  [-252, 912],
  [-228, 945],
  [-240, 996],
  [-234, 1020],
  [-234, 1128],
  [-206, 1168],
  [-204, 1300],
  [-200, 1488],
  [-200, 1590],
  [-184, 1680],
  [-214, 1780],
  [-190, 1880],
  [-200, 2000],
  [-150, 2130],
  [-118, 2212],
];

/** Abstand zum Albweg in Metern; weit weg nur `Infinity`. */
export function albwegDistance(x: number, z: number): number {
  if (x < -280 || x > 30 || z < 280 || z > 2240) return Infinity;
  let best = Infinity;
  for (let i = 0; i + 1 < ALBWEG.length; i += 1) {
    const [ax, az] = ALBWEG[i]!;
    const [bx, bz] = ALBWEG[i + 1]!;
    if (z < Math.min(az, bz) - 30 || z > Math.max(az, bz) + 30) continue;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}

/** Gipfel links und rechts des Sattels: Mitte, Radius und Höhe über der Alb. */
const GIPFEL = [
  { x: -304, z: 1592, r: 100, h: 58 },
  { x: -98, z: 1588, r: 97, h: 50 },
  { x: -460, z: 1612, r: 118, h: 44 },
  { x: 64, z: 1610, r: 116, h: 52 },
  { x: -622, z: 1604, r: 112, h: 34 },
  { x: 222, z: 1606, r: 114, h: 36 },
] as const;

/** Wasserloch der Savanne: Mitte und Radius der tiefen Stelle. */
export const WASSERLOCH = { x: -90, z: 2262, r: 24 } as const;
/** Hügel unter dem Affenfelsen. */
export const AFFENFELSEN = { x: -352, z: 2380 } as const;

/** Ebener Kern des Kessels. */
const KERN: Rechteck = { x0: -560, z0: 2040, x1: 160, z1: 2760 };

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Höhe im fernen Land aus der Höhe `h` der alten Formel; bis `FERN_AB` genau `h`. */
export function fernHoehe(seed: number, x: number, z: number, h: number): number {
  if (z <= FERN_AB) return h;
  const dx = Math.max(KERN.x0 - x, 0, x - KERN.x1);
  // Nach Norden zum Pass läuft der Hang flach aus, ringsum ist er steil.
  const dz = z < KERN.z0 ? (KERN.z0 - z) * 0.4 : Math.max(0, z - KERN.z1);
  const d = Math.hypot(dx, dz);
  let y = h;
  if (z < 1740) {
    for (const g of GIPFEL) {
      const a = 1 - smooth(0, g.r, Math.hypot(x - g.x, z - g.z));
      if (a > 0) y += a * g.h * (0.85 + 0.3 * valueNoise(seed + 51, x, z, 34));
    }
  }
  if (d >= 190) return y;
  const kessel = 1 - smooth(60, 190, d);
  let boden = 3.6 + 5 * smooth(0.4, 0.9, valueNoise(seed + 52, x, z, 190)) + (valueNoise(seed + 53, x, z, 46) - 0.5) * 1.4;
  const af = Math.hypot(x - AFFENFELSEN.x, z - AFFENFELSEN.z);
  if (af < 46) boden += 5 * (1 - smooth(12, 46, af));
  const wl = Math.hypot(x - WASSERLOCH.x, z - WASSERLOCH.z);
  if (wl < 90) {
    boden += (0.5 - boden) * (1 - smooth(34, 90, wl));
    boden += (-1.7 - boden) * (1 - smooth(WASSERLOCH.r * 0.45, WASSERLOCH.r + 6, wl));
  }
  return y + (boden - y) * kessel;
}
