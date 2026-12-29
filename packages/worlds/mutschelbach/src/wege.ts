import { seedNumber } from './rng';
import { bodenAt, type Boden } from './geo/boden';
import { hochwegDistance, inHochalb } from './gebirge';
import type { Relief } from './geo/hoehe';
import { CELL, STADT_HALB, WELT_SEED } from './spec';
import { MARKT_HALB, STRASSE } from './stadt';

/** So viel flotter gehen und rennen Spielfiguren auf festen Wegen (Wiese = 1). */
export const WEG_TEMPO = 1.25;

const SEED = seedNumber(WELT_SEED);
/** Halbe Breite, bis zu der die Wege der Hochalb als Weg gelten (Meter), wie im Geländebild. */
const HOCHWEG_HALB = 3.5;
const STRASSEN_HALB = (STRASSE + 0.5) * CELL;
const STRASSEN_LANG = (STADT_HALB + 0.5) * CELL;
const MARKT_R = (MARKT_HALB + 0.5) * CELL;

/** Pflaster der Stadt: die beiden Hauptstraßen und der Marktplatz (`baueStrassen`). */
function aufStadtpflaster(x: number, z: number): boolean {
  const [ax, az] = [Math.abs(x), Math.abs(z)];
  if (Math.max(ax, az) <= MARKT_R) return true;
  return Math.min(ax, az) <= STRASSEN_HALB && Math.max(ax, az) <= STRASSEN_LANG;
}

/** Liegt `(x, z)` auf einem festen Weg: Stadtpflaster, Landstraße, Pfad, Ortsplatz oder Bergweg? */
export function aufWeg(relief: Relief, x: number, z: number): boolean {
  if (aufStadtpflaster(x, z)) return true;
  if (inHochalb(SEED, x, z) && hochwegDistance(x, z) < HOCHWEG_HALB) return true;
  return (relief.boden?.(x, z) ?? bodenAt(SEED, x, z, relief.y(x, z), relief.steigung(x, z))) === 'weg';
}

/** Untergrund bei `(x, z)`, mit den festen Wegen. */
export function untergrundArt(relief: Relief, x: number, z: number): Boden {
  if (aufWeg(relief, x, z)) return 'weg';
  return relief.boden?.(x, z) ?? bodenAt(SEED, x, z, relief.y(x, z), relief.steigung(x, z));
}
