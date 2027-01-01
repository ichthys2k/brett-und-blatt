/*
 * Der gemeinsame Stand einer Stadt (#2577, Schalter `stadtwelt`) für die Web-App, gespielt in
 * `console/stadtwelt/CityWorld.tsx`. Regeln in docs/spiele/stadtwelt.md. Der Boden kommt aus der unveränderten Welt (`holeUrWelt`),
 * weil der Server nur sie kennt.
 */
import type { SiteCommand } from '@brett-und-blatt/fabrik-gelaende/shared/site';
import type { WorldVersions } from '@brett-und-blatt/gelaende';
import { GroupLive, type GroupAnswer, type GroupLiveOptions, type LiveSite } from './groupLive';
import { GAME_SERVER } from './server';

/** `offen`: die öffentliche Stadt; sonst der Code der Klasse oder die Kennung einer privaten Welt mit Freunden (`friendWorlds.ts`). */
export type City = 'offen' | { klasse: string } | { freunde: string };

const pathOf = (city: City): string => `/stadtwelt/${city === 'offen' ? city : 'klasse' in city ? `klasse/${encodeURIComponent(city.klasse)}` : `freunde/${city.freunde}`}`;

/** `null`: keine Verbindung. */
export const friendWorldCreate = (key: string, name: string): Promise<GroupAnswer | null> => post('/stadtwelt/freunde', { key, name });

/** `key`: in der Klasse der Klassenausweis, sonst ein eigener zufälliger Schlüssel des Passes. */
export const cityRequest = (city: City, key: string, action: string, more: Record<string, unknown> = {}): Promise<GroupAnswer | null> => post(pathOf(city), { ...more, key, action });

/** Die Aufgaben der Leitung in der öffentlichen Stadt, mit dem Betreiber-Schlüssel (`OPERATOR_KEY`). */
export const cityOperatorRequest = (key: string, action: string, more: Record<string, unknown>): Promise<GroupAnswer | null> =>
  post('/betreiber/stadtwelt', { ...more, action }, { Authorization: `Bearer ${key.trim()}` });

async function post(path: string, body: Record<string, unknown>, headers: Record<string, string> = {}): Promise<GroupAnswer | null> {
  if (!GAME_SERVER) return null;
  try {
    const response = await fetch(GAME_SERVER + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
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
    call: (action, { dev }) => (action === 'siteLoad' ? cityRequest(city, options.key, 'load', { dev }) : Promise.resolve(null)),
  });
}
