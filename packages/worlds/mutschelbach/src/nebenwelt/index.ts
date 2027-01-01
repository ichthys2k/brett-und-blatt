/* Die Nebenwelten (#2258): welche Lage zu welcher Szene gehört. Rein. */
import { NEBEN_AB_X } from '../spec';
import { baueHoehlen } from './hoehlen';
import { baueMiniatur } from './miniatur';
import { stuben } from './stuben';
import type { Nebenwelt, TorWeltId } from './typen';

export * from './typen';
export * from './tore';
export * from './stuben';

let cache: Readonly<Record<TorWeltId, Nebenwelt>> | null = null;
export function nebenwelten(): Readonly<Record<TorWeltId, Nebenwelt>> {
  cache ??= { hoehlen: baueHoehlen(), miniatur: baueMiniatur() };
  return cache;
}

/** Die Szene, in der `(x, z)` liegt, oder `null` für die Stadt und ihr Land. */
export function nebenweltAn(x: number, z: number): Nebenwelt | null {
  if (x < NEBEN_AB_X) return null;
  // Die Stuben liegen dicht beieinander, darum ein schmaler Rand.
  const drin = (n: Nebenwelt, rand: number) => Math.abs(x - n.mitte[0]) <= n.halb + rand && Math.abs(z - n.mitte[1]) <= n.halb + rand;
  return Object.values(nebenwelten()).find((n) => drin(n, 10)) ?? stuben().find((n) => drin(n, 2)) ?? null;
}

/** Ankunfts-Kennung nach einem Spiel aus einer Nebenwelt (Vertrag mit `NEBEN_SPIELE` der Web-App). */
export const spielAnkunft = (spielId: string): string => `nebenspiel-${spielId}`;

/** Platz neben dem Ding, das in das Spiel führt, und dessen Mitte; `null` für andere Kennungen. */
export function nebenAnkunft(id: string): { x: number; z: number; ziel: readonly [number, number] } | null {
  const s = Object.values(nebenwelten()).find((n) => n.spiel && spielAnkunft(n.spiel.id) === id)?.spiel;
  return s ? { x: s.ankunft[0], z: s.ankunft[1], ziel: [s.x, s.z] } : null;
}

/** Name des Platzes in der Szene, sonst der Name der Szene. */
export function nebenOrtName(n: Nebenwelt, x: number, z: number): string {
  return n.orte.find((o) => Math.hypot(o.x - x, o.z - z) <= o.r)?.name ?? n.name;
}
