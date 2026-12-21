import { prepareFigure } from '@brett-und-blatt/engine';
import { useEffect, useState } from 'react';

/**
 * Lädt nach, was ein erzeugtes Bild zum Zeichnen braucht (Karten, #2006). `version` ändert sich, sobald die Daten da sind (als Abhängigkeit für
 * `useMemo` um `figureSvg`); `failed` meldet einen gescheiterten Abruf, etwa ohne Netz. Für alle anderen Bilder passiert nichts.
 */
export function useFigureData(code: string): { version: number; failed: boolean } {
  const [state, setState] = useState({ version: 0, failed: false });
  useEffect(() => {
    const job = prepareFigure(code);
    if (!job) return;
    let alive = true;
    job.then(
      () => alive && setState((s) => ({ version: s.version + 1, failed: false })),
      () => alive && setState((s) => ({ ...s, failed: true })),
    );
    return () => {
      alive = false;
    };
  }, [code]);
  return state;
}
