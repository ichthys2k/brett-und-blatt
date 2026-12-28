/*
 * Gelände der Bambusberge (#2385): Terrassen, Nebelschlucht, Wege und Einschnitt, in den lokalen Koordinaten des Lands
 * (`lage.ts`). Die Hängebrücken darüber baut `../bambus.ts`. Reine Formeln in Metern, ohne three und DOM.
 */
import { valueNoise } from '../rng';
import type { Rechteck } from './ferne';
import { umriss } from './umriss';

/** Begehbares Gebiet; es stößt im Osten an `FERN_GEBIET`. */
export const BAMBUS_GEBIET: Rechteck = { x0: -1500, z0: 1900, x1: -740, z1: 2860 };

/** So breit steigt der Bergrand ringsum zur alten Hochfläche an. */
const BERGRAND = 80;

/** Nebelschlucht: Mitte in x, halbe Breite von Grund und Oberkante, Tiefe; an den Enden läuft sie als Rampe aus. */
export const SCHLUCHT = { x: -1080, grund: 7, kante: 19, tiefe: 18, z0: 2000, z1: 2760, rampe: 100 } as const;

/** So weit schlängeln sich die Schluchten höchstens aus ihrer Mittellinie. */
export const BOGEN = 22;

/**
 * Versatz einer Schlucht nach Osten bei `z`: Sie schlängelt sich, nur an ihren Brücken (`bruecken`, deren z) läuft sie
 * gerade, damit sie weiter passen.
 */
export function bogen(nr: number, z: number, bruecken: readonly number[], weit: number = BOGEN): number {
  const nah = Math.min(...bruecken.map((b) => Math.abs(z - b)));
  if (nah <= 40) return 0;
  return (0.65 * Math.sin(z / 58 + nr * 2.1) + 0.7 * (valueNoise(2385 + nr, z, 0, 75) - 0.5)) * weit * smooth(40, 100, nah);
}

/** Mitte der Nebelschlucht bei `z`. */
export const schluchtX = (z: number): number => SCHLUCHT.x + bogen(0, z, HAENGEBRUECKEN);

/** Höhe der Terrasse, durch die die Schlucht schneidet (und damit beider Brückenköpfe). */
export const BRUECKEN_EBENE = 46;

/** Aussichtshügel im Westen. */
export const AUSSICHT = { x: -1350, z: 2450 } as const;

/** Die Wege: der erste führt aus dem Kessel durch die Westschlucht über die nördliche Brücke zur Aussicht. */
export const BAMBUSWEGE: readonly (readonly (readonly [number, number])[])[] = [
  [
    [-540, 2420],
    [-600, 2424],
    [-690, 2414],
    [-770, 2420],
    [-850, 2408],
    [-900, 2384],
    [-950, 2340],
    [-995, 2280],
    [-1030, 2240],
    [-1130, 2240],
    [-1190, 2290],
    [-1250, 2380],
    [-1300, 2440],
    [-1346, 2450],
  ],
  // Über die südliche Brücke zurück.
  [
    [-900, 2384],
    [-940, 2450],
    [-1020, 2520],
    [-1140, 2520],
    [-1220, 2500],
    [-1300, 2440],
  ],
];

/** Abstand zu den Wegen in Metern; weit weg nur `Infinity`. */
export function bambusWegDistance(x: number, z: number): number {
  if (x > -500 || x < -1380 || z < 2200 || z > 2560) return Infinity;
  let best = Infinity;
  for (const weg of BAMBUSWEGE) {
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

/** Teehaus, Rastplatz und Sprungfelsen (`biome/bambusberge.ts`): Dort bleiben die Stufenkanten, wo sie waren. */
const ORTE_EBEN = [[-990, 2324], [-862, 2434], [-1262, 2580]] as const;

/** Terrassen von Osten (40 m) nach Westen (58 m), dazu der Aussichtshügel und in der Mitte die Schlucht. */
function terrassen(seed: number, x: number, z: number): number {
  const vonSchlucht = Math.abs(x - schluchtX(z));
  // Die Stufenkanten schwingen weit aus, nur an Wegen und Orten bleiben sie nah an ihrer Linie.
  let ruhe = smooth(6, 30, bambusWegDistance(x, z));
  for (const o of ORTE_EBEN) ruhe *= smooth(25, 60, Math.hypot(x - o[0], z - o[1]));
  const w = x + (valueNoise(seed + 71, x, z, 90) - 0.5) * 28 + (valueNoise(seed + 73, x, z, 170) - 0.5) * 110 * ruhe;
  let y = 40 + 6 * smooth(908, 924, -w) + 6 * smooth(1200, 1216, -w) + 6 * smooth(1292, 1308, -w);
  y += (valueNoise(seed + 72, x, z, 30) - 0.5) * 0.7 * smooth(40, 70, vonSchlucht);
  const a = Math.hypot(x - AUSSICHT.x, z - AUSSICHT.z);
  if (a < 62) y += 9 * (1 - smooth(16, 62, a));
  if (vonSchlucht < SCHLUCHT.kante) {
    const lang = smooth(SCHLUCHT.z0, SCHLUCHT.z0 + SCHLUCHT.rampe, z) * (1 - smooth(SCHLUCHT.z1 - SCHLUCHT.rampe, SCHLUCHT.z1, z));
    const quer = Math.min(1, (SCHLUCHT.kante - vonSchlucht) / (SCHLUCHT.kante - SCHLUCHT.grund));
    y -= SCHLUCHT.tiefe * lang * quer;
  }
  return y;
}

/** Höhe mit den Bambusbergen aus der Höhe `h` davor. */
export function bambusHoehe(seed: number, x: number, z: number, h: number): number {
  const g = BAMBUS_GEBIET;
  let y = h;
  const innen = umriss(seed, g, x, z);
  if (innen > 0) y += (terrassen(seed, x, z) - y) * smooth(0, BERGRAND, innen);
  // Westschlucht: Aus dem Kessel führt ein Einschnitt durch den Bergrand; er trägt nur ab, nie auf.
  if (x < -520 && x > -850 && z > 2340 && z < 2500) {
    const boden = 10 + 30 * Math.min(1, Math.max(0, (-600 - x) / 220));
    y = Math.min(y, boden + 1.5 * Math.max(0, bambusWegDistance(x, z) - 6));
  }
  return y;
}

/** Mitten der beiden Brücken in z. */
export const HAENGEBRUECKEN = [2240, 2520] as const;
