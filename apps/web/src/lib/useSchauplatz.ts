/*
 * Spiel-Schauplätze (#2577): Am Spieltisch zeigt jedes Spiel in 3D den Ort, an dem es in Mutschelbach steht, auf jedem Weg
 * ins Spiel. Wer 2D oder eine eigene Kulisse gewählt hat, behält das.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import { beiSchauplatz, schauplatzFuer, setzeSchauplatz, type SchauplatzWahl } from '@brett-und-blatt/tisch3d/schauplatzwahl';

export const useSchauplatz = (gameId: string): SchauplatzWahl | null => useSyncExternalStore(beiSchauplatz, () => schauplatzFuer(gameId));

/**
 * Lädt den Ort der Partie, sobald sie in 3D erscheinen kann (`noetig`). `false`, solange der erste Ladevorgang läuft:
 * Bis dahin zeichnet der Tisch nicht, sonst spränge die Umgebung um.
 */
export function useSpielort(gameId: string, noetig: boolean): boolean {
  const [wartet] = useState(noetig);
  const [geladen, setGeladen] = useState<string | null>(null);
  useEffect(() => () => setzeSchauplatz(null), [gameId]);
  useEffect(() => {
    if (!noetig) return;
    let weg = false;
    import('./spielortKulisse')
      .then((m) => !weg && m.waehleSpielort(gameId))
      // Ohne Netz beim ersten Mal gilt die übliche Umgebung.
      .catch(() => {})
      .finally(() => !weg && setGeladen(gameId));
    return () => {
      weg = true;
    };
  }, [gameId, noetig]);
  return !wartet || geladen === gameId;
}
