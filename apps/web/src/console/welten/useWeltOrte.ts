import { chainDone } from '@brett-und-blatt/quests';
import { useCallback, useMemo, useState } from 'react';
import { askAlert } from '@brett-und-blatt/ui';
import { BACKSTUBE_ID, builtinChain } from '../../lib/escapeQuests';
import { useRunOf } from '../../lib/raetsel';
import { brezelNehmen, loadTruheGeholt, truheZustand, weltOrtAuskunft, type TruheZustand } from '../../lib/weltOrte';

/** Fenster, das die Welt öffnen kann (liegt über der Welt, die Welt bleibt stehen). */
export type OrtFenster = 'raetsel' | 'kasse' | null;

/**
 * Rätsel-Truhe und Brezelstand in Klötzchenland (Refs #1770, #1769): Zustand der Truhe aus dem Rätsel-Stand dieses Geräts, Auskunft zu
 * den Orten und was die Knöpfe tun. Nur aktiv in der Welt `kloetzchenland` (`active`); sonst tut der Hook nichts.
 */
export function useWeltOrte(active: boolean) {
  const chain = useMemo(() => (active ? builtinChain(BACKSTUBE_ID) : null), [active]);
  const run = useRunOf(chain);
  const [geholt, setGeholt] = useState(() => loadTruheGeholt());
  const [fenster, setFenster] = useState<OrtFenster>(null);
  const zustand: TruheZustand = truheZustand(Boolean(chain && run && chainDone(chain, run)), geholt);
  const auskunft = useCallback((placeId: string) => weltOrtAuskunft(placeId, zustand), [zustand]);
  const aktion = useCallback(
    (placeId: string, actionId: string) => {
      if (placeId === 'truhe' && actionId === 'raetsel') setFenster('raetsel');
      else if (placeId === 'brezelstand' && actionId === 'kasse') setFenster('kasse');
      else if (placeId === 'truhe' && actionId === 'nehmen') {
        if (brezelNehmen() === 'genommen') setGeholt(true);
        else void askAlert({ title: 'Brezel mitnehmen', text: 'Mit einem eigenen Pass kommt die Brezel in deinen Beutel. Als Gast bleibt sie in der Truhe liegen.' });
      }
    },
    [],
  );
  return { zustand, auskunft, aktion, fenster, schliessen: () => setFenster(null) };
}
