/*
 * Eine gemeinsame Stadt mit Boden und Fabrik (#2577, Schalter `stadtwelt`) für den Spieleserver (`apps/server/src/stadtwelt.ts`);
 * das Gegenstück auf den Geräten ist `cityDevice.ts`. Der Server sieht nur `stadt.typen.d.ts`: Sonst müsste seine
 * Typprüfung die Browser-Typen der halben Welt kennen.
 */
import { STADT_NEU } from '@brett-und-blatt/world-mutschelbach/stadt-neu';
import { loadWorksite, plotOf, saveWorksite, type Journal, type SavedWorksite, type Worksite } from '@brett-und-blatt/werkort';
import type { CityWorld, LivePoint } from '@brett-und-blatt/werkort/live';
import { DIG_VERSIONS, cityPlace, freshCity, placeName, wholeCity } from '@brett-und-blatt/world-mutschelbach/stadt-boden';
import { FactoryCity } from './cityWorld';
import { plotsOf, withoutPlot } from './save';
import { withFactory } from './shared/site';

export { placeName };

export interface CityPlot {
  /** Kennung des Werkorts. */
  id: number;
  name: string;
  houses: number;
  place: string;
}

/**
 * Steigt, wenn sich am gemeinsamen Rechnen etwas ändert; ein Gerät mit einer anderen Fassung muss neu laden. Der Server
 * rechnet mit der neuen Stadt (Schauplätze): Ein Gerät mit `stadt=alt` rechnet anders und bekommt keine Leitung.
 */
export const CITY_RULES = `${DIG_VERSIONS.ground}.${DIG_VERSIONS.strata}.31${STADT_NEU ? '' : '-alt'}`;

const readCity = (entries: SavedWorksite): Worksite => {
  const read = loadWorksite(entries, DIG_VERSIONS);
  if (!read.ok) throw new Error(`Der Stand der Stadt lässt sich nicht lesen: ${read.reason}`);
  return read.worksite;
};

/** Die selbst angelegten Bauplätze mit bekanntem Ort. */
export const cityPlots = (entries: SavedWorksite): CityPlot[] =>
  plotsOf(readCity(entries)).map(({ id, name, houses, x, z }) => ({ id, name, houses, place: placeName(plotOf(x * 100, z * 100)) }));

/** Ein Gebiet: alle veränderten Felder, denen derselbe bekannte Ort am nächsten liegt. */
export interface CityArea {
  place: string;
  places: number;
}

/** Fasst veränderte Felder zu Gebieten zusammen, das mit den meisten Stellen zuerst. */
export function cityAreas(plots: readonly { plot: string; places: number }[]): CityArea[] {
  const areas = new Map<string, number>();
  for (const { plot, places } of plots) {
    const place = placeName(plot);
    areas.set(place, (areas.get(place) ?? 0) + places);
  }
  return [...areas].map(([place, count]) => ({ place, places: count })).sort((a, b) => b.places - a.places || (a.place < b.place ? -1 : 1));
}

/** Der Stand ohne diesen Bauplatz, für `CityRoom.edit`; `null`, wenn es ihn nicht gibt. */
export function cityWithoutPlot(entries: SavedWorksite, id: number, revision: number): SavedWorksite | null {
  const next = withoutPlot(readCity(entries), id, cityPlace(), DIG_VERSIONS);
  return next && saveWorksite({ ...next, revision });
}

/** Gehört dieser Schlüssel des Protokolls zu dem Bauplatz? Auf derselben Kachel bekäme ein neuer dieselbe Kennung. */
export const ofPlot = (id: number) => (key: string): boolean => {
  const [kind, a, , b] = key.split(':');
  return ((kind === 'haus' || kind === 'stelle' || kind === 'bahn' || kind === 'linie' || kind === 'gleis' || kind === 'projekt') && Number(a) === id) || ((kind === 'linie' || kind === 'gleis') && Number(b) === id);
};

/** `delivery`: Träger bringen das Baumaterial (Schalter `stadt-anlieferung`). Das steht danach im Stand; bestehende Städte bleiben, wie sie sind. */
export const firstCity = (id: string, delivery = false): Worksite => withFactory(freshCity(id), cityPlace(), DIG_VERSIONS, Date.now(), delivery);

/** `own`: öffentliche Stadt, jede Person ändert nur Eigenes. `orders: false`: keine Geländeaufträge (private Welten mit Freunden). `plans`: Gleise werden erst geplant, dann gebaut (Schalter `stadt-gleisplan`). */
export function buildCity(entries: SavedWorksite, base: LivePoint, journal: Journal, own: boolean, orders = true, plans = false): CityWorld<unknown> {
  return new FactoryCity(wholeCity(readCity(entries)), cityPlace(), DIG_VERSIONS, base, journal, own, orders, plans) as CityWorld<unknown>;
}
