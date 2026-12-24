/*
 * Der Klimakranz um die Stadt: Gebirgsgrate zwischen Heimat und den Ländern und zwischen den Ländern, die Pässe darin, die
 * Wege von der Stadt und die verrauschte Küste. Innerhalb von `HEIM_R` ändert sich nichts. Alles in Weltkoordinaten, rein,
 * ohne three und DOM; über `grund.ts` landet dieses Modul auch im Spieleserver.
 */
import { echazDistance } from './geografie';
import { valueNoise } from './rng';

/** Radius der Heimat: Darin bleiben Höhe und Inhalt, wie sie waren. */
export const HEIM_R = 960;

/** Wege von der Stadt (Ende der Landstraßen) zu den Eingängen der Länder; nach Süden führt der Albweg (`ferne.ts`). */
export const LAND_WEGE: Readonly<Record<'nord' | 'west' | 'ost', readonly (readonly [number, number])[]>> = {
  // Zum Regenwald.
  nord: [[0, -280], [-12, -430], [6, -600], [34, -760], [26, -880], [40, -970]],
  // Zu den Bambusbergen.
  west: [[0, -280], [-70, -340], [-160, -355], [-420, -350], [-600, -300], [-790, -250], [-960, -240]],
  // Zur Wüste.
  ost: [[280, 0], [450, -60], [620, -150], [800, -220], [900, -245], [1010, -250]],
};

/** Abstand zu diesen Wegen in Metern; weit weg nur `Infinity`. */
export function landwegDistance(x: number, z: number): number {
  let best = Infinity;
  if (x < -1000 || x > 1050 || z < -1010 || z > 40) return best;
  for (const weg of Object.values(LAND_WEGE)) {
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

/** Radius der Küste in Richtung `(x, z)`; im Süden liegt sie jenseits der begehbaren Welt. */
function kueste(seed: number, x: number, z: number, r: number): number {
  // Rauschen auf einem Kreis, damit die Küste nur von der Richtung abhängt.
  const [u, v] = [(x / r) * 2000, (z / r) * 2000];
  return 2330 + 420 * (valueNoise(seed + 111, u, v, 520) - 0.5) + 160 * (valueNoise(seed + 112, u, v, 170) - 0.5) + 1500 * smooth(500, 1200, z);
}

/** Küste: Jenseits davon fällt der Boden ins Meer. */
export function mitKueste(seed: number, x: number, z: number, h: number): number {
  const r = Math.hypot(x, z);
  if (r < 1800) return h;
  const k = kueste(seed, x, z, r);
  return h + (-7 - h) * smooth(k - 130, k + 50, r);
}

/** Die vier Richtungen der Grate zwischen den Ländern (NW, NO, SO, SW). */
const DIAGONALEN = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x! * Math.SQRT1_2, z! * Math.SQRT1_2] as const);

/**
 * Höhe des Grats über dem Gelände bei `(x, z)`: ein Ring um die Heimat (im Süden übernimmt das der Albtrauf) und je ein Kamm
 * in den Diagonalen. `pass` ist der Abstand zum nächsten Weg: Dort bleibt eine Lücke.
 */
export function gratHoehe(seed: number, x: number, z: number, pass: number): number {
  const r = Math.hypot(x, z);
  if (r <= HEIM_R || pass <= 16) return 0;
  let p = 0;
  if (z < 850 && r < 1220) {
    const ring = 1085 + 90 * (valueNoise(seed + 113, x, z, 260) - 0.5);
    p = (1 - smooth(8, 90, Math.abs(r - ring))) * (1 - smooth(600, 850, z));
  }
  if (r > 1040) {
    const zacken = (valueNoise(seed + 114, x, z, 150) - 0.5) * 150;
    for (const [dx, dz] of DIAGONALEN) {
      const laengs = x * dx + z * dz;
      if (laengs <= 1040) continue;
      p = Math.max(p, (1 - smooth(8, 90, Math.abs(x * dz - z * dx + zacken))) * smooth(1040, 1150, laengs));
    }
  }
  if (p <= 0) return 0;
  const hoch = 58 + 30 * valueNoise(seed + 115, x, z, 70);
  const k = kueste(seed, x, z, r);
  return p * hoch * smooth(HEIM_R, HEIM_R + 50, r) * smooth(16, 75, pass) * smooth(12, 80, echazDistance(x, z)) * (1 - smooth(k - 200, k, r));
}

/** Bodenfarbe und Stärke der vier Himmelsrichtungen (Norden, Osten, Süden, Westen): die Töne der Länder dort. */
const TOENE = [
  { farbe: [66, 116, 62], staerke: 0.85 },
  { farbe: [234, 196, 124], staerke: 0.95 },
  { farbe: [217, 180, 98], staerke: 0.88 },
  { farbe: [118, 158, 92], staerke: 0.7 },
] as const;

/**
 * Tönung des Bodens zwischen Heimat und Küste: Jeder Keil zwischen den Diagonalen nimmt die Farbe seines Landes an, mit
 * verrauschten Grenzen. `null` in und um die Heimat.
 */
export function kranzTon(seed: number, x: number, z: number): { farbe: readonly [number, number, number]; staerke: number } | null {
  const r = Math.hypot(x, z);
  // Nach Süden beginnt die Savanne erst oben auf der Alb.
  const staerke = smooth(1040, 1350, r) * (z > Math.abs(x) ? smooth(1100, 1400, z) : 1);
  if (staerke <= 0) return null;
  const wx = x + (valueNoise(seed + 116, x, z, 230) - 0.5) * 260;
  const wz = z + (valueNoise(seed + 117, x, z, 230) - 0.5) * 260;
  const i = Math.abs(wx) > Math.abs(wz) ? (wx > 0 ? 1 : 3) : wz > 0 ? 2 : 0;
  return { farbe: TOENE[i]!.farbe, staerke: staerke * TOENE[i]!.staerke };
}
