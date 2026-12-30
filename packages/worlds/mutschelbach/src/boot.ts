/*
 * Boot auf der Echaz (#2426): Am Entensteg liegt ein Boot für eine feste, ruhige Rundfahrt (flussab, am Steg vorbei bis
 * zur Brücke und zurück). Aussteigen geht jederzeit, man steht dann wieder am Steg. Liegt etwas Gebautes im Wasser oder
 * ist der Flussgrund geformt, wird eine kürzere Runde gefahren, sonst gibt es kein Boot. Nichts wird gespeichert. Für die
 * anderen braucht es nichts Neues im Netz: Wer mit dem Sitz-Merkmal (ohne Flug-Merkmal) auf Wasserhöhe entlang der
 * Bootsrunde ist, sitzt im Boot. Rein, ohne three und DOM.
 */
import { standHoehe } from './bruecke';
import { dachHoehe, glaetten } from './greifen';
import { WASSER_Y } from './relief';
import type { Welt } from './welt';

type Punkt = readonly [number, number];

/** Liegeplatz neben dem Entensteg. */
export const BOOT_PLATZ: Punkt = [42.7, 281.8];
/** Kante des Stegs, von der man ein- und an die man wieder aussteigt. */
const STEG_PUNKT: Punkt = [41, 281.8];
const STEG_OBEN = 0.4;
/** Höhe der Figur (Fußpunkt) im Boot. */
export const BOOT_SITZ_Y = WASSER_Y - 0.12;
export const BOOT_TEMPO = 2.4;
/** In der Brille: Augenhöhe über dem Sitz (man sitzt, auch wenn man in Wirklichkeit steht). */
export const BOOT_AUGE = 1.2;
export const BOOT_REICHWEITE = 3;

/** Die Runden in Wunschreihenfolge: ganz, nur flussab, nur zur Brücke. */
const RUNDEN: readonly (readonly Punkt[])[] = [
  [BOOT_PLATZ, [50, 285.6], [66, 287.4], [73, 286.6], [66, 284.8], [46, 286.4], [34, 284.6], [22, 282], [12, 280.8], [14, 283], [18, 283.4], [30, 285.8], [46, 287.6], [52, 285], BOOT_PLATZ],
  [BOOT_PLATZ, [50, 285.6], [66, 287.4], [73, 286.6], [66, 284.8], [50, 283.4], BOOT_PLATZ],
  [BOOT_PLATZ, [46, 286.4], [34, 284.6], [22, 282], [16, 280.6], [18, 283.4], [30, 285.8], [46, 287], BOOT_PLATZ],
];

const linien = RUNDEN.map((r) => glaetten(r, 1));

export interface BootsRunde {
  punkte: readonly Punkt[];
  /** Weg in Metern bis zu jedem Punkt. */
  weg: readonly number[];
  laenge: number;
  /** Hier steigt man ein und aus: auf dem Steg oder, ohne Steg, am Ufer. */
  steg: readonly [number, number, number];
  /** Nur bei Fähren (`faehre.ts`): Dort steigt man aus, wenn man angekommen ist. */
  ziel?: readonly [number, number, number];
}

/** Ist hier genug freies, tiefes Wasser für das Boot? */
export function bootsWasserFrei(welt: Welt, x: number, z: number): boolean {
  return (
    welt.relief.y(x, z) < WASSER_Y - 0.35 &&
    !welt.relief.boden?.(x, z) &&
    !welt.relief.bearbeitet?.(x - 1, z - 1, x + 1, z + 1) &&
    !welt.kollision.blockedAt(x, z, 0.8, WASSER_Y) &&
    dachHoehe(welt, x, z, 0.8) < WASSER_Y + 0.3
  );
}

function ufer(welt: Welt): readonly [number, number, number] | null {
  // Vom Liegeplatz nach Norden bis ans trockene Ufer.
  for (let z = BOOT_PLATZ[1]; z > BOOT_PLATZ[1] - 16; z -= 0.5) {
    const x = BOOT_PLATZ[0];
    const y = standHoehe(welt.relief, x, z);
    if (y > WASSER_Y + 0.25 && !welt.kollision.blockedAt(x, z, 0.5, y)) return [x, y, z];
  }
  return null;
}

/** Die Runde, die gerade befahrbar ist; `steg`: Steht der Entensteg noch? */
export function bootsRunde(welt: Welt, steg: boolean): BootsRunde | null {
  const punkte = linien.find((l) => l.every(([x, z]) => bootsWasserFrei(welt, x, z)));
  if (!punkte) return null;
  const aus = steg ? ([STEG_PUNKT[0], STEG_OBEN, STEG_PUNKT[1]] as const) : ufer(welt);
  if (!aus) return null;
  const weg = [0];
  for (let i = 1; i < punkte.length; i += 1) weg.push(weg[i - 1]! + Math.hypot(punkte[i]![0] - punkte[i - 1]![0], punkte[i]![1] - punkte[i - 1]![1]));
  return { punkte, weg, laenge: weg[weg.length - 1]!, steg: aus };
}

/** Kann man von `(x, z)` aus einsteigen? */
export function amBoot(runde: BootsRunde | null, x: number, z: number): boolean {
  if (!runde) return false;
  return Math.hypot(BOOT_PLATZ[0] - x, BOOT_PLATZ[1] - z) <= BOOT_REICHWEITE || Math.hypot(runde.steg[0] - x, runde.steg[2] - z) <= 2.2;
}

export interface Fahrt {
  runde: BootsRunde;
  s: number;
}

export interface BootsLage {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Bugrichtung (0 = +z). */
  yaw: number;
}

export function bootsLage(f: Fahrt): BootsLage {
  const { punkte, weg, laenge } = f.runde;
  const s = Math.max(0, Math.min(laenge, f.s));
  let i = 1;
  while (i < weg.length - 1 && weg[i]! < s) i += 1;
  const [a, b] = [punkte[i - 1]!, punkte[i]!];
  const len = Math.max(1e-6, weg[i]! - weg[i - 1]!);
  const t = (s - weg[i - 1]!) / len;
  const v = bootsTempo(s, laenge) / len;
  return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, vx: (b[0] - a[0]) * v, vz: (b[1] - a[1]) * v, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}

/** Sanft ablegen und anlegen. */
export function bootsTempo(s: number, ende: number): number {
  return Math.min(BOOT_TEMPO, 0.6 + Math.max(0, s) * 0.3, 0.6 + Math.max(0, ende - s) * 0.3);
}

/** Fährt `dt` Sekunden weiter; `true`, wenn wieder am Liegeplatz. */
export function bootsSchritt(f: Fahrt, dt: number): boolean {
  f.s = Math.min(f.runde.laenge, f.s + bootsTempo(f.s, f.runde.laenge) * dt);
  return f.runde.laenge - f.s < 0.05;
}

/** Sitzt eine fremde Figur in einem Boot? `sitzt`: Sitz-Merkmal ohne Flug-Merkmal. */
export function imBoot(pos: readonly [number, number, number], sitzt: boolean, faehrt?: (x: number, z: number) => boolean): boolean {
  if (!sitzt || Math.abs(pos[1] - BOOT_SITZ_Y) > 0.15) return false;
  return faehrt?.(pos[0], pos[2]) || linien.some((l) => l.some(([x, z]) => Math.hypot(x - pos[0], z - pos[2]) < 1.6));
}
