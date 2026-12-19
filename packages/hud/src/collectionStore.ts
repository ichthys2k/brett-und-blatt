import { useCallback, useEffect, useState } from 'react';
import { COLLECTION_KEY, addCollected, collectedOf, parseCollectionBook, type CollectionBook } from './light';

/*
 * Merkliste des Sammelbuchs auf diesem Gerät (G5 #1970): `brett-und-blatt:sammelbuch` im Browser-Speicher, nur Kennungen
 * (z. B. gesehene Tierarten, gebaute Bauwerke), nie auf dem Server und nie mit anderen verglichen. Was eine Welt ohnehin
 * speichert (Funde im Beutelstand), liest das Sammelbuch von dort.
 */

const EVENT = 'bub-collection';

export function loadCollectionBook(): CollectionBook {
  if (typeof window === 'undefined') return {};
  try {
    return parseCollectionBook(window.localStorage.getItem(COLLECTION_KEY));
  } catch {
    return {};
  }
}

/** Merkt Kennungen vor; ändert sich nichts, wird nichts geschrieben und nichts gemeldet. */
export function markCollected(world: string, section: string, ids: readonly string[]): boolean {
  if (typeof window === 'undefined') return false;
  const next = addCollected(loadCollectionBook(), world, section, ids);
  if (!next) return false;
  try {
    window.localStorage.setItem(COLLECTION_KEY, JSON.stringify(next));
  } catch {
    // Speicher voll oder gesperrt: dann gilt die Merkliste nur bis zum Neuladen nicht – nichts geht kaputt.
  }
  window.dispatchEvent(new CustomEvent(EVENT));
  return true;
}

/** Gemerkte Kennungen eines Abschnitts; folgt Änderungen aus der Welt und aus anderen Tabs. */
export function useCollected(world: string, section: string): ReadonlySet<string> {
  const read = useCallback(() => collectedOf(loadCollectionBook(), world, section), [world, section]);
  const [ids, setIds] = useState<ReadonlySet<string>>(read);
  useEffect(() => {
    const update = () =>
      setIds((cur) => {
        const next = read();
        return next.size === cur.size && [...next].every((id) => cur.has(id)) ? cur : next;
      });
    update();
    const onStorage = (event: StorageEvent) => {
      if (event.key === COLLECTION_KEY) update();
    };
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', onStorage);
    };
  }, [read]);
  return ids;
}
