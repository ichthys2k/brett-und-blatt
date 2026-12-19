import { useCallback, useEffect, useState } from 'react';
import { BEST_TIMES_KEY, parseBestBook, recordBest, type BestBook, type BestEntry, type BestUpdate } from './light';

/*
 * Eigene Bestzeiten auf diesem Gerät (G3 #1968): `brett-und-blatt:bestzeiten` im Browser-Speicher, nie auf dem Server und nie
 * in einer Liste mit anderen. Gipfelhüpfer und Lieferlauf behalten ihre Läufe samt Geist (`physik3d/run`); dieser Speicher
 * gilt für Welten ohne Geist (Rumpelpfad, Sammelfieber).
 */

const EVENT = 'bub-best-times';

export function loadBestBook(): BestBook {
  if (typeof window === 'undefined') return {};
  try {
    return parseBestBook(window.localStorage.getItem(BEST_TIMES_KEY));
  } catch {
    return {};
  }
}

/** Trägt einen Lauf ein und speichert ihn; die Rückgabe sagt, ob es eine neue Bestzeit war. */
export function saveBestTime(key: string, ms: number, stars: number): BestUpdate {
  const update = recordBest(loadBestBook(), key, ms, stars);
  if (typeof window === 'undefined') return update;
  try {
    window.localStorage.setItem(BEST_TIMES_KEY, JSON.stringify(update.book));
  } catch {
    // Speicher voll oder gesperrt: die Bestzeit gilt dann nur bis zum Neuladen.
  }
  window.dispatchEvent(new CustomEvent(EVENT));
  return update;
}

/** Bestzeit einer Strecke und Setzer (`record`); folgt Änderungen aus anderen Tabs. */
export function useBestTime(key: string): { best: BestEntry | null; record: (ms: number, stars?: number) => BestUpdate } {
  const [best, setBest] = useState<BestEntry | null>(() => loadBestBook()[key] ?? null);
  useEffect(() => {
    const update = () => setBest(loadBestBook()[key] ?? null);
    update();
    const onStorage = (event: StorageEvent) => {
      if (event.key === BEST_TIMES_KEY) update();
    };
    window.addEventListener(EVENT, update);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener('storage', onStorage);
    };
  }, [key]);
  const record = useCallback(
    (ms: number, stars = 0) => {
      const result = saveBestTime(key, ms, stars);
      setBest(result.best);
      return result;
    },
    [key],
  );
  return { best, record };
}
