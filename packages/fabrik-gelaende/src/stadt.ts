/*
 * Eine gemeinsame Stadt mit Boden und Fabrik (#2577, Schalter `stadtwelt`) für den Spieleserver (`apps/server/src/stadtwelt.ts`);
 * das Gegenstück auf den Geräten ist `cityDevice.ts`. Der Server sieht nur `stadt.typen.d.ts`: Sonst müsste seine
 * Typprüfung die Browser-Typen der halben Welt kennen.
 */
import { loadWorksite, type Journal, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import type { CityWorld, LivePoint } from '@brett-und-blatt/werkort/live';
import { DIG_VERSIONS, cityPlace, freshCity, placeName, wholeCity } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { FactoryCity } from './cityWorld';
import { withFactory } from './shared/site';

export { placeName };

/** Steigt, wenn sich am gemeinsamen Rechnen etwas ändert; ein Gerät mit einer anderen Fassung muss neu laden. */
export const CITY_RULES = `${DIG_VERSIONS.ground}.${DIG_VERSIONS.strata}.2`;

export const firstCity = (id: string): Worksite => withFactory(freshCity(id), cityPlace(), DIG_VERSIONS, Date.now());

/** `own`: öffentliche Stadt, jede Person ändert nur Eigenes. */
export function buildCity(entries: SavedWorksite, base: LivePoint, journal: Journal, own: boolean): CityWorld<unknown> {
  const read = loadWorksite(entries, DIG_VERSIONS);
  if (!read.ok) throw new Error(`Der Stand der Stadt lässt sich nicht lesen: ${read.reason}`);
  return new FactoryCity(wholeCity(read.worksite), cityPlace(), DIG_VERSIONS, base, journal, own) as CityWorld<unknown>;
}
