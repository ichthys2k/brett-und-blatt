/** Was der Spieleserver von `stadt.ts` sieht; `test/stadt.test.ts` hält beides zusammen. */
import type { Journal, SavedWorksite, Worksite } from '@brett-und-blatt/werkort';
import type { CityWorld, LivePoint } from '@brett-und-blatt/werkort/live';

export const CITY_RULES: string;
/** Der Anfang einer Stadt mit den Lagern am Start und einer leeren Fabrik; `id` ist frei wählbar. `delivery`: mit Baustellen und Trägern. */
export function firstCity(id: string, delivery?: boolean): Worksite;
/** `own`: öffentliche Stadt, jede Person ändert nur Eigenes. `plans`: Gleise erst planen, dann bauen. */
export function buildCity(entries: SavedWorksite, base: LivePoint, journal: Journal, own: boolean, orders?: boolean, plans?: boolean): CityWorld<unknown>;
export interface CityPlot {
  id: number;
  name: string;
  houses: number;
  place: string;
}
export function cityPlots(entries: SavedWorksite): CityPlot[];
export function cityWithoutPlot(entries: SavedWorksite, id: number, revision: number): SavedWorksite | null;
export function ofPlot(id: number): (key: string) => boolean;
export interface CityArea {
  place: string;
  places: number;
}
export function cityAreas(plots: readonly { plot: string; places: number }[]): CityArea[];
/** Der bekannte Ort in der Nähe eines Felds aus dem Protokoll. */
export function placeName(plot: string): string;
