/*
 * Rohstoffe, die man dem Boden ansieht (#2577): Über einem Lager (`vorkommen.ts`) schimmert seine Farbe fleckig durch die
 * Grasnarbe, das Gras wird lichter, und lose Brocken liegen herum, je Rohstoff in eigener Form (Farbe allein sehen nicht
 * alle). Ebenso am Schieferberg, wo das Gestein gleich unter dem Gras liegt. Die Gegenden ohne Ende (Hochalb, Wüste) zeigen ihr Gestein schon selbst. Rein, ohne three und DOM.
 */
import { mineInside } from '@brett-und-blatt/abbauberg';
import type { MaterialId } from '@brett-und-blatt/gelaende';
import { SHARED_MINES } from './abbauberge';
import { NEUE_LANDSCHAFT } from './geo/landschaft';
import { seedNumber, valueNoise, hash2 } from './rng';
import { WELT_SEED } from './spec';
import { VORKOMMEN, bodenschatzAn, vorkommenRadius } from './vorkommen';

export type BrockenForm = 'schollen' | 'kiesel' | 'quader' | 'platten' | 'bohnen' | 'zacken' | 'kristalle';

/** Farbe (sRGB) und Brockenform je Stoff, der als Lager vorkommt. */
export const ZEICHEN: Readonly<Record<MaterialId, { farbe: readonly [number, number, number]; form: BrockenForm }>> = {
  2: { farbe: [0xc4, 0x78, 0x34], form: 'schollen' },
  3: { farbe: [0xe6, 0xcc, 0x6e], form: 'kiesel' },
  4: { farbe: [0xd9, 0xd5, 0xc4], form: 'quader' },
  5: { farbe: [0x55, 0x55, 0x66], form: 'platten' },
  6: { farbe: [0xa4, 0x45, 0x2c], form: 'bohnen' },
  8: { farbe: [0x2f, 0x9a, 0x80], form: 'zacken' },
  9: { farbe: [0xee, 0xdd, 0xe4], form: 'kristalle' },
};

/** Deckkraft der Tönung, wo das Lager am deutlichsten durchscheint. */
const DECKKRAFT = 0.65;
/** Grobe Schranke um jedes Lager (der Rand wellt sich um 16 %): Fast überall ist damit nichts weiter zu rechnen. */
let schranken: { v: { x: number; z: number }; r: number }[] | undefined;
/** Berge, deren Gestein bis unter die Grasnarbe reicht. */
const OFFENE_BERGE = NEUE_LANDSCHAFT ? SHARED_MINES.filter((m) => m.weathered) : [];
/** So deutlich schimmert ihr Gestein durch: in Flecken, nicht flächig. */
const BERG_ANTEIL = 0.2;
const SEED = seedNumber(WELT_SEED);

function bergSchranke(outline: (typeof SHARED_MINES)[number]['outline']): { v: { x: number; z: number }; r: number } {
  const [xs, zs] = [outline.map(([x]) => x), outline.map(([, z]) => z)];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  return { v: { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, r: Math.max(x1 - x0, z1 - z0) / 2 };
}

/** Was unter `(x, z)` durchscheint und wie viel davon (0 bis 1). */
function gesteinAn(x: number, z: number): { stoff: MaterialId; anteil: number } | null {
  const s = bodenschatzAn(x, z);
  if (s?.vorkommen) return s;
  for (const berg of OFFENE_BERGE) {
    const innen = mineInside(berg.outline, x, z);
    if (innen > 0) return { stoff: berg.rock, anteil: BERG_ANTEIL - 0.5 * Math.max(0, 1 - innen / 20) };
  }
  return null;
}

// Erst beim ersten Gebrauch gebaut: `vorkommen.ts` und das Geländenetz brauchen einander.
const inSchranke = (x: number, z: number, rand = 0): boolean =>
  (schranken ??= [...VORKOMMEN.map((v) => ({ v, r: vorkommenRadius(v) * 1.17 })), ...OFFENE_BERGE.map(({ outline }) => bergSchranke(outline))]).some(({ v, r }) => Math.abs(x - v.x) < r + rand && Math.abs(z - v.z) < r + rand);

/** Wie deutlich ein Lager bei `(x, z)` durchscheint (0 bis 1): zur Mitte dichter, am Rand in Flecken zerfallend. */
export function schimmerAn(x: number, z: number): { stoff: MaterialId; staerke: number } | null {
  if (!inSchranke(x, z)) return null;
  const s = gesteinAn(x, z);
  if (!s) return null;
  const fleck = valueNoise(SEED + 911, x, z, 4.5) * 0.65 + valueNoise(SEED + 912, x, z, 1.7) * 0.35;
  const staerke = Math.min(1, Math.max(0, s.anteil * 1.5 + 0.15 + (fleck - 0.5) * 1.8));
  return staerke > 0 ? { stoff: s.stoff, staerke } : null;
}

/** Mischt die Farbe des Lagers in eine Bodenfarbe in sRGB (0 bis 255). */
export function toene(rgb: readonly [number, number, number], x: number, z: number): [number, number, number] {
  const s = schimmerAn(x, z);
  if (!s) return [rgb[0], rgb[1], rgb[2]];
  const a = s.staerke * DECKKRAFT;
  const f = ZEICHEN[s.stoff]!.farbe;
  return [rgb[0] + (f[0] - rgb[0]) * a, rgb[1] + (f[1] - rgb[1]) * a, rgb[2] + (f[2] - rgb[2]) * a];
}

/** Dasselbe für die linearen Farben des Geländenetzes. */
export function toeneLinear(rgb: [number, number, number], x: number, z: number): [number, number, number] {
  const s = schimmerAn(x, z);
  if (!s) return rgb;
  const a = s.staerke * DECKKRAFT;
  const f = ZEICHEN[s.stoff]!.farbe;
  return [0, 1, 2].map((k) => rgb[k]! + ((f[k]! / 255) ** 2.2 - rgb[k]!) * a) as [number, number, number];
}

/** Abstand der Brocken (Meter) und wie deutlich das Lager mindestens durchscheinen muss. */
const RASTER = 3;
const AB = 0.45;

export interface Brocken {
  x: number;
  z: number;
  stoff: MaterialId;
  drehung: number;
  groesse: number;
}

/**
 * Die Brocken im Umkreis `weite` um `(x, z)`, fest je Ort. Zum Rand des Umkreises werden sie kleiner, damit sie beim Laufen
 * nicht aufspringen.
 */
export function brockenUm(x: number, z: number, weite: number): Brocken[] {
  const aus: Brocken[] = [];
  if (!inSchranke(x, z, weite)) return aus;
  for (let i = Math.floor((x - weite) / RASTER); i <= Math.ceil((x + weite) / RASTER); i += 1) {
    for (let j = Math.floor((z - weite) / RASTER); j <= Math.ceil((z + weite) / RASTER); j += 1) {
      const px = (i + hash2(SEED + 913, i, j)) * RASTER;
      const pz = (j + hash2(SEED + 914, i, j)) * RASTER;
      const fern = Math.hypot(px - x, pz - z) / weite;
      if (fern >= 1) continue;
      const s = schimmerAn(px, pz);
      if (!s || s.staerke < AB || hash2(SEED + 915, i, j) > s.staerke * 0.8) continue;
      aus.push({ x: px, z: pz, stoff: s.stoff, drehung: hash2(SEED + 916, i, j) * Math.PI * 2, groesse: (0.8 + hash2(SEED + 917, i, j) * 0.8) * Math.min(1, (1 - fern) * 4) });
    }
  }
  return aus;
}
