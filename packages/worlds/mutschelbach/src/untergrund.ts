import { brueckenHoehe } from './bruecke';
import { WUESTE_WELT, haengeWelt, urwaldDeckWelt } from './lande';
import type { Relief } from './relief';
import { WASSER_Y } from './relief';
import { seedNumber } from './rng';
import { STADT_R, WELT_SEED } from './spec';
import { bodenAt } from './umland';

/*
 * Untergrund unter den Füßen für die Schrittklänge (Katalogklänge `schritt-…`): Pflaster in der Stadt, Stein auf Wegen und Fels,
 * Sand am Ufer, sonst Gras. Im Wasser keine Schritte. Rein, ohne Audio.
 */

export type SchrittKlangName = 'schritt-gras' | 'schritt-stein' | 'schritt-sand';

const SEED = seedNumber(WELT_SEED);

export function schrittKlangAt(relief: Relief, x: number, z: number): SchrittKlangName | null {
  const h = relief.y(x, z);
  if ((!relief.ohneBruecke && brueckenHoehe(x, z) !== null) || haengeWelt(x, z) !== null || urwaldDeckWelt(x, z) !== null) return 'schritt-stein';
  if (h < WASSER_Y - 0.05) return null;
  if (Math.abs(x) <= STADT_R && Math.abs(z) <= STADT_R) return 'schritt-stein';
  const boden = bodenAt(SEED, x, z, h, relief.steigung(x, z));
  if (boden === 'wiese' && x > WUESTE_WELT.x0 && x < WUESTE_WELT.x1 && z > WUESTE_WELT.z0 && z < WUESTE_WELT.z1) return 'schritt-sand';
  return boden === 'sand' ? 'schritt-sand' : boden === 'fels' || boden === 'weg' ? 'schritt-stein' : 'schritt-gras';
}
