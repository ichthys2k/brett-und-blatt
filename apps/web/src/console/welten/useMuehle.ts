import { BEWOHNER } from '@brett-und-blatt/world-kloetzchenland/bewohner';
import type { MuehleStation } from '@brett-und-blatt/world-mutschelbach';
import type { MuehleGeschichte } from '@brett-und-blatt/world-mutschelbach/ui';
import { useMemo, useState } from 'react';
import { millPlaceInfo, millWorldState, stepAt } from '../../lib/muehleWelt';
import { loadStory, reportStoryWorldEvent, useStory } from '../../lib/questStory';
import { useQuests } from '../../lib/questStore';

/*
 * Verbindet die Mühle in Mutschelbach mit der Geschichte (#2452): liefert der Bühne Zustand und Auskunft und öffnet das
 * Fenster. Bei ausgeblendetem Quest-Buch bleiben Zeichen und Anzeige weg; die Mühle selbst bleibt spielbar.
 */
export function useMuehle(enabled: boolean) {
  const state = useStory();
  const hidden = useQuests().hidden === true;
  const [fenster, setFenster] = useState<{ station: MuehleStation; step: string } | null>(null);
  const story = useMemo<MuehleGeschichte | undefined>(() => {
    if (!enabled) return undefined;
    const figur = (id: string) => BEWOHNER.find((b) => b.id === id)!.figure;
    const { ziele, hinweis, ...welt } = millWorldState(state, Date.now());
    return {
      ...welt,
      figuren: { biber: figur('biber'), gans: figur('gans') },
      ziele: hidden ? [] : ziele,
      ...(hinweis && !hidden ? { hinweis } : {}),
      auskunft: (station) => millPlaceInfo(loadStory(), station, Date.now()),
      onStation: (station) => {
        const step = stepAt(loadStory(), station, Date.now());
        if (!step) return;
        // Ansehen und Ansprechen zählen als Ereignis in der Welt; das Fenster zeigt dann, was dabei gesagt wird.
        if (step.world) reportStoryWorldEvent(step.world);
        setFenster({ station, step: step.id });
      },
    };
  }, [enabled, state, hidden]);
  return { story, fenster, schliessen: () => setFenster(null) };
}
