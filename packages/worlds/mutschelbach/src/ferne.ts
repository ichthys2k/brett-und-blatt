import { BAMBUS_GEBIET, bambusHoehe } from './bambus';
import { LAGEN, rectWelt, toLokal, type Lage } from './lage';
import { REGEN_GEBIET, urwaldHoehe } from './regenwald';
import { valueNoise } from './rng';
import { WUESTE_GEBIET, wuestenHoehe } from './wueste';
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
/** Alle begehbaren Rechtecke südlich der alten Welt: dazu Bambusberge (#2385), Regenwald (#2392) und Wüste (#2402). */
const FERN_GEBIETE: readonly Rechteck[] = [FERN_GEBIET, rectWelt(LAGEN.bambus, BAMBUS_GEBIET), rectWelt(LAGEN.regen, REGEN_GEBIET), rectWelt(LAGEN.wueste, WUESTE_GEBIET)];
/** So weit über das Gebiet hinaus wird Gelände gezeichnet. */
export const FERN_SAUM = 400;

const liegtIn = (r: Rechteck, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
export const inFerne = (x: number, z: number): boolean => z > FERN_GEBIET.z0 && FERN_GEBIETE.some((r) => liegtIn(r, x, z));

/** Der nächste Punkt der begehbaren Welt (altes Quadrat und fernes Land). */
export function begrenze(x: number, z: number): [number, number] {
  // Die Nebenwelten (#2258) weit im Osten halten mit eigenen Wänden.
  if (x >= NEBEN_AB_X) return [x, z];
  if (inFerne(x, z)) return [x, z];
  let best: [number, number] = [x, z];
  let weit = Infinity;
  for (const r of [{ x0: -ALT_GRENZE, z0: -ALT_GRENZE, x1: ALT_GRENZE, z1: ALT_GRENZE }, ...FERN_GEBIETE]) {
    const p: [number, number] = [Math.max(r.x0, Math.min(r.x1, x)), Math.max(r.z0, Math.min(r.z1, z))];
    const d = Math.hypot(p[0] - x, p[1] - z);
    if (d < weit) [best, weit] = [p, d];
  }
  return best;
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
  // Jedes Land rechnet in seinen lokalen Koordinaten (`lage.ts`), auch sein Rauschen.
  const land = (l: Lage, hoehe: (seed: number, x: number, z: number, h: number) => number, y: number) => hoehe(seed, ...toLokal(l, x, z), y);
  return land(LAGEN.wueste, wuestenHoehe, land(LAGEN.regen, urwaldHoehe, land(LAGEN.bambus, bambusHoehe, land(LAGEN.savanne, savannenHoehe, h))));
}

/** Albpass und Savannenkessel. */
function savannenHoehe(seed: number, x: number, z: number, h: number): number {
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
