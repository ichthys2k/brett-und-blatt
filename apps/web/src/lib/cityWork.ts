/*
 * Der gemeinsame Stand einer Stadt (#2577, Schalter `stadtwelt`) für die Web-App; noch nirgends angeschlossen. Regeln in
 * docs/spiele/stadtwelt.md. Der Boden muss aus der unveränderten Welt kommen (`holeSpielWelt` ohne Editor-Änderungen), weil der
 * Server nur sie kennt.
 */
import type { SiteCommand } from '@brett-und-blatt/fabrik-gelaende/shared/site';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { GroupLive, type GroupLiveOptions, type LiveSite } from './groupLive';
import { GAME_SERVER } from './server';
import type { GroupAnswer } from './workGroups';

/** `offen`: die öffentliche Stadt; sonst der Code der Klasse. */
export type City = 'offen' | { klasse: string };

const pathOf = (city: City): string => `/stadtwelt/${city === 'offen' ? city : `klasse/${encodeURIComponent(city.klasse)}`}`;

/** `key`: in der Klasse der Klassenausweis, öffentlich ein eigener zufälliger Schlüssel des Passes. */
export async function cityRequest(city: City, key: string, action: string, more: Record<string, unknown> = {}): Promise<GroupAnswer | null> {
  if (!GAME_SERVER) return null;
  try {
    const response = await fetch(GAME_SERVER + pathOf(city), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...more, key, action }) });
    return { ok: response.ok, status: response.status, value: (await response.json()) as Record<string, unknown> };
  } catch {
    return null;
  }
}

export interface CityLiveOptions<S extends LiveSite<SiteCommand>> extends Pick<GroupLiveOptions<SiteCommand, S>, 'build' | 'onSite' | 'onState' | 'onOnline' | 'onBanned'> {
  city: City;
  key: string;
  /** `CITY_RULES` aus `@brett-und-blatt/fabrik-gelaende/stadt`. */
  version: string;
  world: WorldVersions;
  /** Nur öffentlich: selbst gewählter Name für die Leitung. */
  name?: string;
}

export function cityLive<S extends LiveSite<SiteCommand>>({ city, ...options }: CityLiveOptions<S>): GroupLive<SiteCommand, S> {
  return new GroupLive<SiteCommand, S>({
    ...options, group: '', path: `${pathOf(city)}/runde`,
    // Den Anfang legt der Server an, und nur er sichert.
    first: () => { throw new Error('Den Anfang einer Stadt legt der Server an'); },
    call: (action) => (action === 'siteLoad' ? cityRequest(city, options.key, 'load') : Promise.resolve(null)),
  });
}
