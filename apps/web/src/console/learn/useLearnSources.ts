import { type LearnSource } from '@brett-und-blatt/ui';
import { useEffect, useState } from 'react';
import { loadSources } from '../../lib/learnSources';
import { loadCollection } from '../../lib/library';

/** Eigene Sammlung als Quelle (wie in `LearnPicker`, Schlüssel `own`). */
const ownSource = (): LearnSource => ({ key: 'own', group: 'Eigene Sammlung', col: loadCollection(), own: true });

/** Alle Quellen: eigene Sammlung, importierte Anki-Pakete, offizielle Pakete. */
export function useSources(): { sources: LearnSource[] | null; reload: () => void } {
  const [sources, setSources] = useState<LearnSource[] | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setSources([ownSource()]);
    loadSources().then(
      (more) => !cancelled && setSources([ownSource(), ...more]),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [round]);
  return { sources, reload: () => setRound((r) => r + 1) };
}

