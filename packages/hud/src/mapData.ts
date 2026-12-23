/*
 * Löschen der Kartendaten eines Passes: erkundete Kacheln und Höhlenabschnitte liegen in IndexedDB unter der Kennung des
 * Kartenbuchs. Nach dem Entfernen eines Passes lädt die Seite neu, deshalb wird die Kennung erst vorgemerkt (Gerätedatum)
 * und beim nächsten Start sicher gelöscht. Ohne React, damit die Web-App es beim Start nutzen kann.
 */
import { purgeCaveBook } from './caveStore';
import { TERRAIN_BOOK_KEY } from './light/terrainMap';
import { purgeTerrainBook } from './terrainStore';

export const MAP_PURGE_KEY = 'brett-und-blatt:karte-loeschen';

interface Storage {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

function pending(storage: Storage): string[] {
  try {
    const list = JSON.parse(storage.get(MAP_PURGE_KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && x !== '') : [];
  } catch {
    return [];
  }
}

/** Merkt das Kartenbuch vor, dessen Kennung unter `key` liegt (gewohnter oder beiseite gelegter Schlüssel eines Passes). */
export function queueMapPurge(storage: Storage, key: string = TERRAIN_BOOK_KEY): void {
  try {
    const id = (JSON.parse(storage.get(key) ?? 'null') as { id?: unknown } | null)?.id;
    if (typeof id !== 'string' || id === '') return;
    storage.set(MAP_PURGE_KEY, JSON.stringify([...new Set([...pending(storage), id])]));
  } catch {
    // unlesbar: kein Kartenbuch
  }
}

/** Löscht die vorgemerkten Kartenbücher; was nicht gelingt, bleibt für den nächsten Start stehen. */
export async function runMapPurge(storage: Storage, purge: (id: string) => Promise<boolean> = purgeBook): Promise<void> {
  for (const id of pending(storage)) {
    if (await purge(id)) storage.set(MAP_PURGE_KEY, JSON.stringify(pending(storage).filter((x) => x !== id)));
  }
}

async function purgeBook(id: string): Promise<boolean> {
  const done = await Promise.all([purgeTerrainBook(id), purgeCaveBook(id)]);
  return done.every(Boolean);
}
