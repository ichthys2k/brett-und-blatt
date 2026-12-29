/*
 * Der Stand des Echazwerks: nur auf diesem Gerät, in einer eigenen IndexedDB. Ein Eintrag je Schlüssel des Speicherformats
 * (`saveFactory`, dazu `zeit` und in der Stufe `stufe`), geschrieben immer als vollständiger Satz in einem Vorgang: Bricht er ab,
 * gilt der vorige Satz. Geschrieben wird nur im Arbeitsfaden; die Platzwahl liest hier mit.
 */
import type { SavedFactory } from '@brett-und-blatt/fabrik';
import { gesicherteZeit } from '@brett-und-blatt/fabrik-gelaende/echazwerk/abwesenheit';
import type { Platz } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';

/** Jeder Platz und die erste Spielstufe haben eine eigene Datenbank und berühren sich nie. Diese Namen nie ändern. */
export const DATENBANK: Record<Exclude<Platz, 'gross'>, string> = {
  echazwerk: 'brett-und-blatt-echazwerk',
  platz2: 'brett-und-blatt-echazwerk-platz2',
  platz3: 'brett-und-blatt-echazwerk-platz3',
  stufe: 'brett-und-blatt-echazwerk-stufe',
};
const STORE = 'stand';

const offen = new Map<string, Promise<IDBDatabase>>();

function datenbank(name: string): Promise<IDBDatabase> {
  let db = offen.get(name);
  if (!db) {
    db = new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => void r.result.createObjectStore(STORE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error ?? new Error('IndexedDB'));
    });
    offen.set(name, db);
  }
  return db;
}

export async function ladeStand(name: string): Promise<SavedFactory | null> {
  const store = (await datenbank(name)).transaction(STORE).objectStore(STORE);
  return new Promise((resolve, reject) => {
    const schluessel = store.getAllKeys();
    const werte = store.getAll();
    werte.onsuccess = () => {
      const eintraege = schluessel.result.map((k, i) => [String(k), werte.result[i] as string] as const);
      resolve(eintraege.length > 0 ? Object.fromEntries(eintraege) : null);
    };
    werte.onerror = () => reject(werte.error ?? new Error('IndexedDB'));
  });
}

export async function schreibeStand(name: string, stand: SavedFactory): Promise<void> {
  const tx = (await datenbank(name)).transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  store.clear();
  for (const [k, v] of Object.entries(stand)) store.put(v, k);
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('IndexedDB'));
  });
}

/** Kurz, was auf einem Platz liegt. `null`: noch nie benutzt. */
export interface PlatzInhalt {
  haeuser: number;
  /** Uhrzeit des Stands, `null` bei Ständen von vor den Plätzen. */
  zeit: number | null;
}

export function inhaltVon(stand: SavedFactory | null): PlatzInhalt | null {
  if (!stand) return null;
  let haeuser = 0;
  for (const [k, v] of Object.entries(stand)) {
    if (/^ort:\d+:bau:/.test(k)) haeuser += (JSON.parse(v) as { buildings: unknown[] }).buildings.length;
  }
  return { haeuser, zeit: gesicherteZeit(stand.zeit, 0) || null };
}
