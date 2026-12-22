import { type LearnSource } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { loadSources } from '../../lib/learnSources';
import { loadCollection } from '../../lib/library';

/** Eigene Sammlung als Quelle (wie in `LearnPicker`, Schlüssel `own`). */
const ownSource = (): LearnSource => ({ key: 'own', group: 'Eigene Sammlung', col: loadCollection(), own: true });

/** Alle Quellen: eigene Sammlung, importierte Anki-Pakete, offizielle Pakete. `loading`, solange erst die eigene Sammlung da ist. */
export function useSources(): { sources: LearnSource[] | null; loading: boolean; reload: () => void } {
  const [sources, setSources] = useState<LearnSource[] | null>(null);
  const [round, setRound] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    setSources([ownSource()]);
    setLoading(true);
    loadSources()
      .then(
        (more) => !cancelled && setSources([ownSource(), ...more]),
        () => undefined,
      )
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [round]);
  return { sources, loading, reload: () => setRound((r) => r + 1) };
}

