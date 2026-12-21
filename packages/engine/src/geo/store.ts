/*
 * Nachladen der Kartendaten: Im Start-Bundle liegt nur die Übersicht (`catalog.ts`, Namen der Ausschnitte und Kennungen). Pfade und Zonen
 * kommen als eigene Dateien, sobald eine Karte gezeigt wird. Prüfen und Ableiten von Fragen geht ohne sie; nur Zeichnen und Antippen brauchen sie.
 */
import { MAP_BOARDS, MAP_VIEWS } from './catalog';
import type { GeoBoards, GeoData } from './types';

const DATA: Readonly<Record<string, () => Promise<{ data: GeoData }>>> = {
  deutschland: () => import('./data/deutschland'),
  europa: () => import('./data/europa'),
  britischeinseln: () => import('./data/britischeinseln'),
  usa: () => import('./data/usa'),
  welt: () => import('./data/welt'),
  afrika: () => import('./data/afrika'),
  asien: () => import('./data/asien'),
  nordamerika: () => import('./data/nordamerika'),
  suedamerika: () => import('./data/suedamerika'),
};
const BOARDS: Readonly<Record<string, () => Promise<{ boards: GeoBoards }>>> = {
  deutschland: () => import('./data/deutschland-tafeln'),
  europa: () => import('./data/europa-tafeln'),
  britischeinseln: () => import('./data/britischeinseln-tafeln'),
  usa: () => import('./data/usa-tafeln'),
  welt: () => import('./data/welt-tafeln'),
  afrika: () => import('./data/afrika-tafeln'),
  asien: () => import('./data/asien-tafeln'),
  nordamerika: () => import('./data/nordamerika-tafeln'),
  suedamerika: () => import('./data/suedamerika-tafeln'),
};

const data = new Map<string, GeoData>();
const boards = new Map<string, GeoBoards>();
const running = new Map<string, Promise<void>>();

const own = <T>(record: Readonly<Record<string, T>>, key: string): T | undefined => (Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined);

export const mapView = (name: string) => own(MAP_VIEWS, name);
export const mapBoardInfo = (name: string) => own(MAP_BOARDS, name);

/** Daten der Grundkarte, falls schon geladen. */
export const geoData = (base: string): GeoData | undefined => data.get(base);
export const geoBoards = (base: string): GeoBoards | undefined => boards.get(base);

/** Lädt eine Grundkarte (mit `zones` auch ihre Tafeln); mehrfache Aufrufe teilen sich eine Anfrage, nach einem Fehler ist ein neuer Versuch möglich. */
export function loadGeo(base: string, zones = false): Promise<void> {
  const jobs: Promise<void>[] = [];
  const once = (key: string, run: () => Promise<void>) => {
    let job = running.get(key);
    if (!job) {
      job = run().finally(() => running.delete(key));
      running.set(key, job);
    }
    jobs.push(job);
  };
  if (!data.has(base)) once(base, async () => void data.set(base, (await DATA[base]!()).data));
  if (zones && !boards.has(base)) once(`${base}-tafeln`, async () => void boards.set(base, (await BOARDS[base]!()).boards));
  return Promise.all(jobs).then(() => undefined);
}

/** Alle Karten laden (Bauen der Anki-Pakete, Tests). */
export const loadAllMaps = (): Promise<void> => Promise.all(Object.keys(DATA).map((base) => loadGeo(base, true))).then(() => undefined);
