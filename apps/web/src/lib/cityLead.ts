/* Was die Leitung einer gemeinsamen Stadt tun kann (#2577, Schalter `stadtwelt`): nachsehen, zurücknehmen, sperren. */
import { cityOperatorRequest, cityRequest, type City } from './cityWork';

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

/** Gebiet um einen bekannten Ort, in dem etwas verändert wurde. */
export interface CityArea {
  place: string;
  places: number;
}
/** Nur dort: ein ganzes Gebiet oder einzelne Felder. */
export type CityWhere = { place: string } | { plots: readonly string[] };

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

export type CityProblem = 'offline' | 'range' | 'rate' | 'key' | 'other';
export const CITY_PROBLEMS: Record<CityProblem, string> = {
  offline: 'Der Spieleserver ist gerade nicht zu erreichen. Versuche es gleich noch einmal.',
  range: 'In dieser Zeit ist zu viel passiert. Wähle einen kürzeren Zeitraum.',
  rate: 'Das waren gerade viele Anfragen. Warte kurz und versuche es noch einmal.',
  key: 'Der Betreiber-Schlüssel ist falsch.',
  other: 'Das hat nicht geklappt. Lade die Seite neu und versuche es noch einmal.',
};

/** In der Klasse gilt der Ausweis der Leitung; die öffentliche Stadt leitet nur der Betreiber, `key` ist dann sein Schlüssel. */
async function ask<T>(city: City, key: string, action: string, more: Record<string, unknown>): Promise<T | CityProblem> {
  const answer = await (city === 'offen' ? cityOperatorRequest(key, action, more) : cityRequest(city, key, action, more));
  if (!answer) return 'offline';
  if (answer.ok) return answer.value as T;
  return answer.status === 413 ? 'range' : answer.status === 429 ? 'rate' : answer.status === 401 ? 'key' : 'other';
}

export const cityPeople = (city: City, key: string, from: number, to: number, where?: CityWhere) => ask<{ you: string; people: CityPerson[]; areas: CityArea[] }>(city, key, 'people', { from, to, ...where });

/** `probe`: nur zählen, was zurückginge. */
export const cityRevert = (city: City, key: string, who: string, from: number, to: number, probe: boolean, where?: CityWhere) =>
  ask<{ places: number; kept: number }>(city, key, 'revert', { who, from, to, probe, ...where });

/** `until` 0 hebt die Sperre auf. */
export const cityBan = (city: City, key: string, who: string, until: number) => ask<{ ok: true }>(city, key, 'ban', { who, until });

export interface CityPlot {
  id: number;
  name: string;
  houses: number;
  place: string;
}
export const cityPlots = (city: City, key: string) => ask<{ plots: CityPlot[] }>(city, key, 'plots', {});
/** Entfernt einen Bauplatz samt Bauten, für immer. */
export const cityUnplot = (city: City, key: string, id: number) => ask<{ ok: true }>(city, key, 'unplot', { id });

/** Eine gemeldete Stelle der öffentlichen Stadt; wer gemeldet hat, weiß niemand. */
export interface CityReport {
  plot: string;
  count: number;
  last: number;
  place: string;
}
export const cityReports = (key: string) => ask<{ reports: CityReport[] }>('offen', key, 'reports', {});
export const citySettle = (key: string, plot: string) => ask<{ ok: true }>('offen', key, 'settle', { plot });
/** Ein Feld samt Nachbarn: Wer meldet, steht oft daneben. */
export function around(plot: string): string[] {
  const [x, z] = plot.split(',').map(Number) as [number, number];
  return [-1, 0, 1].flatMap((dz) => [-1, 0, 1].map((dx) => `${x + dx},${z + dz}`));
}

const stellen = (n: number) => (n === 1 ? '1 Stelle' : `${n.toLocaleString('de-DE')} Stellen`);
export const areaLabel = ({ place, places }: CityArea): string => `${place} (${stellen(places)})`;
const when = (ms: number) => new Date(ms).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Öffentlich lässt sich nicht unterscheiden, ob jemand gegangen ist oder nie einen Namen gewählt hat. */
export const personName = ({ who, name }: CityPerson, city?: City): string => (who === LEAD_ID ? 'Zurückgenommen von der Leitung' : (name ?? (city === 'offen' ? `Ohne Namen (${who})` : 'Nicht mehr dabei')));

export function personMeta({ places, last, place, until }: CityPerson, now: number): string {
  const parts = places > 0 ? [stellen(places), ...(place ? [`meist bei ${place}`] : []), `zuletzt ${when(last)} Uhr`] : ['Hat in dieser Zeit nichts verändert'];
  if (until > now) parts.unshift(`Bausperre bis ${when(until)} Uhr`);
  return parts.join(' · ');
}

export const plotMeta = ({ houses, place }: CityPlot): string => `${houses === 0 ? 'Leer' : houses === 1 ? '1 Bauteil' : `${houses.toLocaleString('de-DE')} Bauteile`} · bei ${place}`;
/** Vor dem Entfernen: wie viel auf dem Spiel steht. */
export const unplotText = ({ houses }: CityPlot): string => (houses === 0 ? 'Dort steht noch nichts.' : houses === 1 ? 'Dort steht 1 Bauteil.' : `Dort stehen ${houses.toLocaleString('de-DE')} Bauteile.`);
export const reportMeta = ({ count, last }: CityReport): string => `${count === 1 ? 'Einmal' : `${count}-mal`} gemeldet · zuletzt ${when(last)} Uhr`;

export function revertText({ places, kept }: { places: number; kept: number }): string {
  const back = `${stellen(places)} ${places === 1 ? 'wird' : 'werden'} wieder so, wie sie vorher ${places === 1 ? 'war' : 'waren'}.`;
  const stay = kept > 0 ? ` ${stellen(kept)} ${kept === 1 ? 'bleibt' : 'bleiben'}, weil dort danach jemand anders gearbeitet hat.` : '';
  return `${back}${stay} Was schon im Beutel liegt, bleibt dort. Auch das Zurücknehmen lässt sich hier wieder zurücknehmen.`;
}
