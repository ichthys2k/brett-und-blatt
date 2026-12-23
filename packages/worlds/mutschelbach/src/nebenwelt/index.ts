/* Die Nebenwelten (#2258): welche Lage zu welcher Szene gehört. Rein. */
import { NEBEN_AB_X } from '../spec';
import { baueHoehlen } from './hoehlen';
import { baueMiniatur } from './miniatur';
import type { Nebenwelt, NebenweltId } from './typen';

export * from './typen';
export * from './tore';

let cache: Readonly<Record<NebenweltId, Nebenwelt>> | null = null;
export function nebenwelten(): Readonly<Record<NebenweltId, Nebenwelt>> {
  cache ??= { hoehlen: baueHoehlen(), miniatur: baueMiniatur() };
  return cache;
}

/** Die Szene, in der `(x, z)` liegt, oder `null` für die Stadt und ihr Land. */
export function nebenweltAn(x: number, z: number): Nebenwelt | null {
  if (x < NEBEN_AB_X) return null;
  return Object.values(nebenwelten()).find((n) => Math.abs(x - n.mitte[0]) <= n.halb + 10 && Math.abs(z - n.mitte[1]) <= n.halb + 10) ?? null;
}

/** Name des Platzes in der Szene, sonst der Name der Szene. */
export function nebenOrtName(n: Nebenwelt, x: number, z: number): string {
  return n.orte.find((o) => Math.hypot(o.x - x, o.z - z) <= o.r)?.name ?? n.name;
}
