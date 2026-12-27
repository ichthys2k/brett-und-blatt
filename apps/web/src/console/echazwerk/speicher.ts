/*
 * Der Stand des Echazwerks: nur auf diesem Gerät, in einer eigenen IndexedDB. Ein Eintrag je Schlüssel des Speicherformats
 * (`saveFactory`, in der Stufe dazu `stufe`), geschrieben immer als vollständiger Satz in einem Vorgang. Läuft im Arbeitsfaden.
 */
import type { SavedFactory } from '@brett-und-blatt/fabrik';

/** Die Vorführfabrik und die erste Spielstufe haben getrennte Datenbanken und berühren sich nie. */
export const DB_PROBE = 'brett-und-blatt-echazwerk';
export const DB_STUFE = 'brett-und-blatt-echazwerk-stufe';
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
