/*
 * Der Südrand der neuen Landschaft: der Bodensee in seiner echten Form (verkleinert), gleich an seinem Südufer die Alpen,
 * ohne Vorland. Das Nordufer ist flach (Platz für die Oase). Die Alpen sind nur Kulisse: `suedGrenze` hält davor. Östlich
 * und westlich des Sees laufen die Alpen bis an die Ecken weiter. Weltkoordinaten in Metern, rein, ohne three und DOM.
 */
import { valueNoise } from '../rng';
import { WELT_SUED } from '../spec';
import { NEUE_LANDSCHAFT } from './landschaft';

/** Länge und Breite in Weltmeter: stark verkleinert, die Proportionen wie in der freigegebenen Skizze. */
const ort = ([laenge, breite]: readonly [number, number]): readonly [number, number] => [-100 + (laenge - 9.3) * 2560, 2700 + (47.825 - breite) * 3000];

/** Uferlinie im Uhrzeigersinn, angefangen am Überlinger Zipfel. */
export const SEE_UFER: readonly (readonly [number, number])[] = (
  [
    [9.03, 47.825], [9.1, 47.8], [9.17, 47.75], [9.23, 47.71], [9.3, 47.69], [9.39, 47.665], [9.48, 47.66], [9.56, 47.61], [9.63, 47.58], [9.7, 47.55],
    [9.76, 47.51], [9.7, 47.48], [9.63, 47.49], [9.56, 47.48], [9.49, 47.475], [9.43, 47.52], [9.37, 47.57], [9.28, 47.62], [9.2, 47.65], [9.13, 47.665],
    [9.05, 47.655], [8.98, 47.665], [8.9, 47.655], [8.86, 47.66], [8.91, 47.69], [8.97, 47.735], [9.01, 47.73], [9.02, 47.7], [9.1, 47.685], [9.16, 47.67],
    [9.17, 47.69], [9.12, 47.73], [9.06, 47.775], [9.01, 47.81],
  ] as const
).map(ort);

/** Die Inseln Reichenau und Mainau: Mitte und Radius. */
export const INSELN: readonly (readonly [x: number, z: number, r: number])[] = [
  [...ort([9.062, 47.698]), 55],
  [...ort([9.197, 47.707]), 32],
];

const XS = SEE_UFER.map(([x]) => x);
const ZS = SEE_UFER.map(([, z]) => z);
export const SEE_KASTEN = { x0: Math.min(...XS), z0: Math.min(...ZS), x1: Math.max(...XS), z1: Math.max(...ZS) } as const;

/** Die beiden Berge mit Namen: Säntis mit Zacken im Hinterland, Pfänder als runder Rücken am Ostende des Sees. */
export const GIPFEL = [
  { name: 'Säntis', x: -450, z: 3760, r: 420, h: 200 },
  { name: 'Pfänder', x: 1240, z: 3700, r: 380, h: 80 },
] as const;

/** Alpenfuß neben dem See (z). */
const FUSS_NEBEN = 3370;
/** So weit nördlich des Sees ist das Ufer noch flach. */
const STRAND = 260;
/** Nördlich davon ändert dieses Modul nichts. */
export const SUED_AB = SEE_KASTEN.z0 - STRAND;

function smooth(a: number, b: number, v: number): number {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Abstand zum Ufer in Metern, im See negativ; weit weg nur `Infinity`. */
export function seeAbstand(x: number, z: number): number {
  const k = SEE_KASTEN;
  if (!NEUE_LANDSCHAFT || x < k.x0 - STRAND || x > k.x1 + STRAND || z < k.z0 - STRAND || z > k.z1 + STRAND) return Infinity;
  let best = Infinity;
  let innen = false;
  for (let i = 0, j = SEE_UFER.length - 1; i < SEE_UFER.length; j = i, i += 1) {
    const [ax, az] = SEE_UFER[j]!;
    const [bx, bz] = SEE_UFER[i]!;
    if (az > z !== bz > z && x < ax + ((bx - ax) * (z - az)) / (bz - az)) innen = !innen;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return innen ? -best : best;
}

/** Südlichstes Ufer (z) auf der Höhe `x`. */
function suedUfer(x: number): number {
  const xx = Math.min(SEE_KASTEN.x1 - 1, Math.max(SEE_KASTEN.x0 + 1, x));
  let z = SEE_KASTEN.z0;
  for (let i = 0, j = SEE_UFER.length - 1; i < SEE_UFER.length; j = i, i += 1) {
    const [ax, az] = SEE_UFER[j]!;
    const [bx, bz] = SEE_UFER[i]!;
    if (ax > xx !== bx > xx) z = Math.max(z, az + ((bz - az) * (xx - ax)) / (bx - ax));
  }
  return z;
}

/** Hier beginnen die Alpen (z): am See gleich am Ufer, daneben auf gerader Linie. */
export function alpenFuss(x: number): number {
  const amSee = smooth(-180, 220, Math.min(x - SEE_KASTEN.x0, SEE_KASTEN.x1 - x));
  return FUSS_NEBEN + (suedUfer(x) + 14 - FUSS_NEBEN) * amSee;
}

/** Liegt `(x, z)` schon in den Alpen? */
export const inDenAlpen = (x: number, z: number): boolean => NEUE_LANDSCHAFT && z > SEE_KASTEN.z0 && z > alpenFuss(x);

/**
 * Die Seemitte von Westen nach Osten (z je x): So weit nach Süden kommt man. An den Enden läuft die Linie am Weltrand aus,
 * dort gilt wieder der Alpenfuß. Am schmalen Ostzipfel läge die Mitte jenseits von `WELT_SUED`, dort endet es am Weltrand.
 */
const SEEMITTE: readonly (readonly [x: number, z: number])[] = [
  [-1400, WELT_SUED - 20],
  [-1000, 3150],
  [-700, 3100],
  [-400, 3085],
  [-200, 3185],
  [0, 3275],
  [200, 3385],
  [400, WELT_SUED - 20],
];

/** z der Seemitte bei `x`; westlich und östlich davon der Weltrand. */
function seeMitte(x: number): number {
  const i = SEEMITTE.findIndex(([px]) => px >= x);
  if (i <= 0) return WELT_SUED - 20;
  const [[ax, az], [bx, bz]] = [SEEMITTE[i - 1]!, SEEMITTE[i]!];
  return az + ((bz - az) * (x - ax)) / (bx - ax);
}

/** Südliche Grenze der begehbaren Welt bei `x`: mitten im See, daneben am Fuß der Alpen. */
export const suedGrenze = (x: number): number => (NEUE_LANDSCHAFT ? Math.min(WELT_SUED - 20, alpenFuss(x) + 40, seeMitte(x)) : WELT_SUED - 20);

/** So breit ist die Oase am Nordufer (Meter). */
const OASE_BREIT = 250;

/** Liegt `(x, z)` in der Oase, dem grünen Streifen über das ganze Nordufer? */
export function inOase(x: number, z: number): boolean {
  if (!NEUE_LANDSCHAFT || z <= SUED_AB || z >= alpenFuss(x)) return false;
  const d = seeAbstand(x, z);
  if (d < 5 || d > OASE_BREIT + 60 * (valueNoise(9103, x, z, 90) - 0.5)) return false;
  // Nur auf der Nordseite: Ein Stück weiter südlich liegt der See.
  return seeAbstand(x, z + d + 60) < 0;
}

/** Höhe mit See, Strand und Alpenfuß aus der Höhe `h` davor. */
export function mitBodensee(x: number, z: number, h: number): number {
  if (!NEUE_LANDSCHAFT || z <= SUED_AB) return h;
  let y = h;
  const d = seeAbstand(x, z);
  if (d < STRAND) {
    // Vom Land flach ans Wasser, dann schnell tief genug zum Schwimmen.
    if (d > 0) y = 0.5 + (y - 0.5) * smooth(60, STRAND, d);
    y = d > 14 ? y : d > 0 ? -0.5 + (y + 0.5) * (d / 14) : -0.5 - 4 * smooth(0, 70, -d);
    for (const [ix, iz, r] of INSELN) {
      const i = 1 - smooth(r * 0.55, r, Math.hypot(x - ix, z - iz));
      if (i > 0) y += (1.4 - y) * i;
    }
  }
  const hinten = z - alpenFuss(x);
  if (hinten > 0) {
    // Erst die Felswand aus dem Wasser, dahinter die Vorberge; die Gipfel zeichnet die ferne Kulisse.
    const wand = smooth(0, 90, hinten) * (16 + 30 * valueNoise(9101, x, z, 190));
    const berg = smooth(120, 460, hinten) * (20 + 70 * valueNoise(9102, x, z, 320));
    y = Math.max(y, -0.5) + wand + berg;
    for (const g of GIPFEL) {
      const a = 1 - Math.hypot(x - g.x, (z - g.z) * 1.5) / g.r;
      if (a > 0) y += g.h * a * a * smooth(0, 90, hinten);
    }
  }
  return y;
}
