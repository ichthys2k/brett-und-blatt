import { nordDesNeckars } from './tuebingen';
import { BAMBUS_GEBIET, bambusHoehe, bambusWegDistance } from './bambus';
import { suedGrenze } from './bodensee';
import { westGrenze } from './schlucht';
import { nordGrenze } from './tafelberge';
import { ostGrenze } from './sandsturm';
import { donauDistance, flussDistance } from './heimat';
import { HEIM_R, gratHoehe, landwegDistance } from './kranz';
import { NEUE_LANDSCHAFT } from './landschaft';
import { suedAbstand } from './suedkante';
import { LAGEN, rectWelt, toLokal, toWelt, type Lage } from './lage';
import { REGEN_GEBIET, urwaldHoehe, urwaldWegDistance } from './regenwald';
import { valueNoise } from '../rng';
import { WUESTE_GEBIET, wuestenHoehe, wuestenWegDistance } from './wueste';
import { NEBEN_AB_X, WELT_ALT, WELT_R } from '../spec';

/*
 * Die fernen Länder rund um die Stadt (Umbau „Klimakranz“): Savanne hinter Albpass und Albhochland im Süden, Bambusberge im Westen,
 * Regenwald im Norden, Wüste im Osten (`lage.ts`), dazwischen Grate mit Pässen (`kranz.ts`). Innerhalb von `HEIM_R` bleibt
 * jede Höhe, wie sie war (Test `ferne.test.ts`). Reine Formeln in Metern (x nach Osten, z nach Süden), ohne three und DOM.
 */

/** Ab hier (lokale Koordinaten der Savanne) formt `savannenHoehe` Albpass und Savanne. */
const FERN_AB_LOKAL = 1488;
/** Dieselbe Linie in der Welt. */
export const FERN_AB = FERN_AB_LOKAL + LAGEN.savanne.dz;

export interface Rechteck {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Frühere Grenze der Welt: Hier beginnt das Gebiet von Albpass und Savanne. */
export const ALT_GRENZE = WELT_ALT - 20;
/** Begehbare Grenze der Welt (Quadrat). */
export const WELT_GRENZE = WELT_R - 20;
/** Alb, Pass und Savanne. */
export const FERN_GEBIET: Rechteck = { ...rectWelt(LAGEN.savanne, { x0: -740, z0: ALT_GRENZE, x1: 340, z1: 2940 }), z0: ALT_GRENZE - 400 };
const FERN_GEBIETE: readonly Rechteck[] = [FERN_GEBIET, rectWelt(LAGEN.bambus, BAMBUS_GEBIET), rectWelt(LAGEN.regen, REGEN_GEBIET), rectWelt(LAGEN.wueste, WUESTE_GEBIET)];
/** So weit über das Gebiet hinaus wird Gelände gezeichnet. */
export const FERN_SAUM = 400;

const liegtIn = (r: Rechteck, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
/** Liegt `(x, z)` in einem der Länder (grob nach Rechteck)? */
export const inFerne = (x: number, z: number): boolean => FERN_GEBIETE.some((r) => liegtIn(r, x, z));

/** Der nächste Punkt der begehbaren Welt. */
export function begrenze(x: number, z: number): [number, number] {
  // Die Nebenwelten (#2258) weit im Osten halten mit eigenen Wänden.
  if (x >= NEBEN_AB_X) return [x, z];
  const cz = Math.max(-WELT_GRENZE, z);
  const cx = Math.max(-WELT_GRENZE, westGrenze(cz), Math.min(WELT_GRENZE, ostGrenze(cz), x));
  return [cx, Math.max(nordGrenze(cx), Math.min(suedGrenze(cx), cz))];
}

/** Stück des Albwegs in den Koordinaten der Savanne: durch den Sattel und hinunter ans Wasserloch. */
const ALBWEG_LAND: readonly (readonly [number, number])[] = [
  [-200, 1550],
  [-200, 1590],
  [-184, 1680],
  [-214, 1780],
  [-190, 1880],
  [-200, 2000],
  [-150, 2130],
  [-118, 2212],
];

/** Der Albweg: von der Brücke über die Echaz die Alb hinauf, durch den Sattel und hinunter ans Wasserloch. */
export const ALBWEG: readonly (readonly [number, number])[] = [
  [0, 306],
  [-18, 322],
  [-27, 330],
  [-29, 341],
  [-41, 346],
  [-42, 360],
  // Westlich um den Georgenberg herum.
  [-100, 360],
  [-168, 395],
  [-190, 455],
  [-182, 540],
  [-150, 618],
  [-150, 672],
  [-180, 738],
  [-180, 820],
  [-252, 912],
  [-228, 945],
  [-240, 996],
  [-234, 1020],
  [-234, 1076],
  [-208, 1112],
  ...(NEUE_LANDSCHAFT
    ? // Die sanfte Abdachung der Alb hinunter und über die Donaubrücke.
      ([[-190, 1300], [-206, 1440], [-188, 1580], [-200, 1690], [-200, 1800], ...ALBWEG_LAND.slice(5).map(([x, z]) => toWelt(LAGEN.savanne, x, z))] as const)
    : ALBWEG_LAND.map(([x, z]) => toWelt(LAGEN.savanne, x, z))),
];

const ALBWEG_ENDE = NEUE_LANDSCHAFT ? 2070 : 1840;

/** Abstand zum Albweg in Metern; weit weg nur `Infinity`. */
export function albwegDistance(x: number, z: number): number {
  if (x < -290 || x > 30 || z < 280 || z > ALBWEG_ENDE) return Infinity;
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

/** Wie weit `(x, z)` im Rechteck liegt (negativ draußen). */
const tief = (r: Rechteck, x: number, z: number): number => Math.min(x - r.x0, r.x1 - x, z - r.z0, r.z1 - z);

/** Die Bambusberge enden am Neckar; dahinter liegt Tübingen. */
const bambusAb = (x: number, z: number): boolean => !NEUE_LANDSCHAFT || z > -480 || x > -740 || nordDesNeckars(x, z) <= 0;

/** Höhe mit den Ländern und Graten aus der Höhe `h` davor; in der Heimat genau `h`. */
export function fernHoehe(seed: number, x: number, z: number, h: number): number {
  const r = Math.hypot(x, z);
  if (r <= HEIM_R) return h;
  // Jedes Land rechnet in seinen lokalen Koordinaten (`lage.ts`), auch sein Rauschen.
  const land = (l: Lage, hoehe: (seed: number, x: number, z: number, h: number) => number, y: number) => hoehe(seed, ...toLokal(l, x, z), y);
  const hoehen = land(LAGEN.savanne, (s, lx, lz, y0) => (lz > FERN_AB_LOKAL ? savannenHoehe(s, lx, lz, y0) : y0), albAbstieg(seed, x, z, h));
  let y = land(LAGEN.wueste, wuestenHoehe, land(LAGEN.regen, urwaldHoehe, bambusAb(x, z) ? land(LAGEN.bambus, bambusHoehe, hoehen) : hoehen));
  y = teiche(seed, x, z, y);
  // Echaz und Donau laufen weiter, und zur Heimat hin läuft alles weich aus.
  if (y !== h) y = h + (y - h) * smooth(HEIM_R, HEIM_R + 80, r) * (z < 700 ? smooth(14, 70, flussDistance(x, z)) : smooth(35, 170, donauDistance(x, z)));
  // Grate: außerhalb der Länder, mit Lücken an den Wegen.
  const innen = Math.max(...FERN_GEBIETE.map((g) => tief(g, x, z)));
  if (innen < 40) {
    const pass = Math.min(landwegDistance(x, z), bambusWegDistance(...toLokal(LAGEN.bambus, x, z)), urwaldWegDistance(...toLokal(LAGEN.regen, x, z)), wuestenWegDistance(...toLokal(LAGEN.wueste, x, z)), albwegDistance(x, z));
    y += gratHoehe(seed, x, z, pass) * (1 - smooth(-40, 40, innen));
  }
  return y;
}

/** Die Teiche der Seenhügel im Südwesten: Mitte und Radius. Schwimmen kann man dort wie in der Echaz. */
export const TEICHE: readonly (readonly [x: number, z: number, r: number])[] = [
  [-1190, 900, 75],
  [-1500, 1060, 90],
  [-930, 1700, 70],
];

function teiche(seed: number, x: number, z: number, h: number): number {
  for (const [tx, tz, r] of TEICHE) {
    if (Math.abs(x - tx) > r * 2 || Math.abs(z - tz) > r * 2) continue;
    const d = Math.hypot(x - tx, z - tz) * (0.7 + 0.6 * valueNoise(seed + 58, x, z, 45));
    const t = 1 - smooth(r * 0.45, r * 1.25, d);
    if (t > 0) h += (-2 - h) * t;
  }
  return h;
}

/** Wie weit `(x, z)` unter der Alb liegt: 0 auf ihr, 1 jenseits der Donau (neue Landschaft). */
const unterDerAlb = (x: number, z: number): number => smooth(20, 110, -suedAbstand(x, z));

/**
 * Albhochland: Hinter dem Grat des Albtraufs senkt sich die Alb zu sanften Hügeln, auf denen die Savanne liegt. Trägt nur ab
 * (Küste und Täler bleiben); die Heimat beginnt weit davor.
 */
function albAbstieg(seed: number, x: number, z: number, h: number): number {
  let w = smooth(1190, 1660, z + (valueNoise(seed + 55, x, z, 300) - 0.5) * 180);
  // Neue Landschaft: Die Alb senkt sich selbst zur Donau; im Westen geht das in den Fuß der Hochalb über.
  if (NEUE_LANDSCHAFT) w += (unterDerAlb(x, z) - w) * smooth(-1100, -930, x);
  if (w <= 0) return h;
  const tal = 6 + 14 * smooth(0.35, 0.85, valueNoise(seed + 56, x, z, 240)) + (valueNoise(seed + 57, x, z, 80) - 0.5) * 3;
  return h > tal ? h + (tal - h) * w : h;
}

/** Albpass und Savanne (lokale Koordinaten). */
function savannenHoehe(seed: number, x: number, z: number, h: number): number {
  const dx = Math.max(KERN.x0 - x, 0, x - KERN.x1);
  // Nach Norden zum Pass läuft der Hang flach aus, ringsum ist er steil.
  const dz = z < KERN.z0 ? (KERN.z0 - z) * 0.4 : Math.max(0, z - KERN.z1);
  let d = Math.hypot(dx, dz);
  let y = h;
  if (!NEUE_LANDSCHAFT && z < 1740) {
    for (const g of GIPFEL) {
      const a = 1 - smooth(0, g.r, Math.hypot(x - g.x, z - g.z));
      if (a > 0) y += a * g.h * (0.85 + 0.3 * valueNoise(seed + 51, x, z, 34));
    }
  }
  if (d >= 190 + 130) return y;
  // Der Rand des Kessels beult sich verrauscht aus; der Boden (bis 30 m vor dem Kern) bleibt.
  if (d > 30) d -= smooth(30, 70, d) * smooth(1700, 1900, z) * smooth(20, 60, albwegDistance(x, z)) * 130 * smooth(0.3, 0.8, valueNoise(seed + 54, x, z, 170));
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
  // In der neuen Landschaft beginnt der Kessel erst an der Donau.
  return y + (boden - y) * kessel * (NEUE_LANDSCHAFT ? unterDerAlb(x + LAGEN.savanne.dx, z + LAGEN.savanne.dz) : 1);
}
