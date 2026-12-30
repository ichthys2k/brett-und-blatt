/* Was die Leitung einer gemeinsamen Stadt tun kann (#2577, Schalter `stadtwelt`): nachsehen, zurücknehmen, sperren. */
import { cityRequest, type City } from './cityWork';

export interface CityPerson {
  who: string;
  /** `null`: nicht mehr dabei. */
  name: string | null;
  places: number;
  last: number;
  /** Ort, bei dem die Person am meisten geändert hat. */
  place: string | null;
  /** Ende der Bausperre, 0 ohne. */
  until: number;
}

export const SPANS = {
  hour: { label: '1 Stunde', text: 'in der letzten Stunde', ms: 3_600_000 },
  day: { label: '24 Stunden', text: 'in den letzten 24 Stunden', ms: 86_400_000 },
  week: { label: '7 Tage', text: 'in den letzten 7 Tagen', ms: 7 * 86_400_000 },
  month: { label: '30 Tage', text: 'in den letzten 30 Tagen', ms: 30 * 86_400_000 },
} as const;
export type Span = keyof typeof SPANS;
export const BAN_MS = 86_400_000;
/** So heißt im Protokoll die Leitung, wenn sie etwas zurückgenommen hat. */
export const LEAD_ID = 'leitung';

export type CityProblem = 'offline' | 'range' | 'rate' | 'other';
export const CITY_PROBLEMS: Record<CityProblem, string> = {
  offline: 'Der Spieleserver ist gerade nicht zu erreichen. Versuche es gleich noch einmal.',
  range: 'In dieser Zeit ist zu viel passiert. Wähle einen kürzeren Zeitraum.',
  rate: 'Das waren gerade viele Anfragen. Warte kurz und versuche es noch einmal.',
  other: 'Das hat nicht geklappt. Lade die Seite neu und versuche es noch einmal.',
};

async function ask<T>(city: City, key: string, action: string, more: Record<string, unknown>): Promise<T | CityProblem> {
  const answer = await cityRequest(city, key, action, more);
  if (!answer) return 'offline';
  if (answer.ok) return answer.value as T;
  return answer.status === 413 ? 'range' : answer.status === 429 ? 'rate' : 'other';
}

export const cityPeople = (city: City, key: string, from: number, to: number) => ask<{ you: string; people: CityPerson[] }>(city, key, 'people', { from, to });

/** `probe`: nur zählen, was zurückginge. */
export const cityRevert = (city: City, key: string, who: string, from: number, to: number, probe: boolean) =>
  ask<{ places: number; kept: number }>(city, key, 'revert', { who, from, to, probe });

/** `until` 0 hebt die Sperre auf. */
export const cityBan = (city: City, key: string, who: string, until: number) => ask<{ ok: true }>(city, key, 'ban', { who, until });

const stellen = (n: number) => (n === 1 ? '1 Stelle' : `${n.toLocaleString('de-DE')} Stellen`);
const when = (ms: number) => new Date(ms).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

export const personName = ({ who, name }: CityPerson): string => (who === LEAD_ID ? 'Zurückgenommen von der Leitung' : (name ?? 'Nicht mehr dabei'));

export function personMeta({ places, last, place, until }: CityPerson, now: number): string {
  const parts = places > 0 ? [stellen(places), ...(place ? [`meist bei ${place}`] : []), `zuletzt ${when(last)} Uhr`] : ['Hat in dieser Zeit nichts verändert'];
  if (until > now) parts.unshift(`Bausperre bis ${when(until)} Uhr`);
  return parts.join(' · ');
}

export function revertText({ places, kept }: { places: number; kept: number }): string {
  const back = `${stellen(places)} ${places === 1 ? 'wird' : 'werden'} wieder so, wie sie vorher ${places === 1 ? 'war' : 'waren'}.`;
  const stay = kept > 0 ? ` ${stellen(kept)} ${kept === 1 ? 'bleibt' : 'bleiben'}, weil dort danach jemand anders gearbeitet hat.` : '';
  return `${back}${stay} Was schon im Beutel liegt, bleibt dort. Auch das Zurücknehmen lässt sich hier wieder zurücknehmen.`;
}
