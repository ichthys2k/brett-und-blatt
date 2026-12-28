/*
 * „Folgen“: wem die eigene Figur gerade hinterherläuft oder -fliegt. Die Schritte je Bild stehen in `stage/frame/folgen.ts`,
 * die Rechnung in `../folgen.ts`. Gilt nur für diesen Besuch.
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { neueSpur, type Spur } from '../folgen';

export interface FolgenLauf {
  /** Wem gefolgt wird (Kennung im Raum). */
  id: string | null;
  spur: Spur;
  /** Seit wann (ms): Der Tipp, der das Folgen gestartet hat, beendet es nicht gleich wieder. */
  seit: number;
  /** Die Figur wird gerade vom Folgen versetzt (sonst beendet jeder Sprung das Folgen). */
  eigenerSprung: boolean;
  gesprungenAm: number;
  springtBis: number;
}

export type FolgenEnde = 'selbst' | 'weg' | 'spiel';

export function useFolgen(melde: (text: string) => void) {
  const ref = useRef<FolgenLauf>({ id: null, spur: neueSpur(), seit: 0, eigenerSprung: false, gesprungenAm: 0, springtBis: 0 });
  const [wem, setWem] = useState<{ id: string; name: string } | null>(null);
  const meldeRef = useRef(melde);
  meldeRef.current = melde;

  const start = useCallback((id: string, name: string) => {
    ref.current = { id, spur: neueSpur(), seit: performance.now(), eigenerSprung: false, gesprungenAm: 0, springtBis: 0 };
    setWem({ id, name });
    meldeRef.current(`Du folgst ${name}. Beweg dich selbst, um aufzuhören.`);
  }, []);

  const ende = useCallback((grund: FolgenEnde = 'selbst') => {
    if (ref.current.id === null) return;
    ref.current.id = null;
    setWem(null);
    meldeRef.current(grund === 'weg' ? 'Folgen beendet: Die Person ist nicht mehr da.' : 'Du folgst nicht mehr.');
  }, []);

  return useMemo(() => ({ ref, wem, start, ende }), [wem, start, ende]);
}

export type FolgenSzene = ReturnType<typeof useFolgen>;
