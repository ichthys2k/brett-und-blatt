import { useEffect, useState } from 'react';

const SEEN_KEY = 'brett-und-blatt:neuigkeiten-gesehen';

/** Merkt den Stand als gelesen (nur auf diesem Gerät). */
export function markNewsSeen(stamp: string): void {
  try {
    localStorage.setItem(SEEN_KEY, stamp);
  } catch {
    /* ohne Speicher bleibt der Punkt stehen */
  }
}

/** Ob es seit dem letzten Öffnen von „Was ist neu?“ Neues gibt. */
export function useNewsUnseen(): boolean {
  const [unseen, setUnseen] = useState(false);
  useEffect(() => {
    let alive = true;
    void import('./newsData').then(({ NEWS_STAMP }) => {
      if (!alive) return;
      try {
        setUnseen(localStorage.getItem(SEEN_KEY) !== NEWS_STAMP);
      } catch {
        /* ohne Speicher kein Punkt */
      }
    });
    return () => {
      alive = false;
    };
  }, []);
  return unseen;
}
