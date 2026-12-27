/*
 * Der Stand des Echazwerks: nur auf diesem Gerät, in einer eigenen IndexedDB. Ein Eintrag je Schlüssel des Speicherformats
 * (`saveFactory`), geschrieben immer als vollständiger Satz in einem Vorgang. Läuft im Arbeitsfaden.
 */
import type { SavedFactory } from '@brett-und-blatt/fabrik';

const DB = 'brett-und-blatt-echazwerk';
const STORE = 'stand';

let offen: Promise<IDBDatabase> | null = null;

function datenbank(): Promise<IDBDatabase> {
  offen ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => void r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('IndexedDB'));
  });
  return offen;
}

export async function ladeStand(): Promise<SavedFactory | null> {
  const store = (await datenbank()).transaction(STORE).objectStore(STORE);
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

export async function schreibeStand(stand: SavedFactory): Promise<void> {
  const tx = (await datenbank()).transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  store.clear();
  for (const [k, v] of Object.entries(stand)) store.put(v, k);
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('IndexedDB'));
  });
}
