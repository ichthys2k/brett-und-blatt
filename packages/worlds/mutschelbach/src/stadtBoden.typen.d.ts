/** Was der Spieleserver von `stadtBoden.ts` sieht; `test/stadtBoden.test.ts` hält beides zusammen. */
import type { Journal, SavedWorksite, Worksite } from '@brett-und-blatt/werkort';
import type { CityWorld, LivePoint } from '@brett-und-blatt/werkort/live';

export const CITY_RULES: string;
/** Der Anfang einer Stadt mit den Lagern am Start; `id` ist frei wählbar. */
export function firstCity(id: string): Worksite;
export function buildCity(entries: SavedWorksite, base: LivePoint, journal: Journal): CityWorld<unknown>;
/** Der bekannte Ort in der Nähe eines Felds aus dem Protokoll. */
export function placeName(plot: string): string;
