import { BEWOHNER } from '@brett-und-blatt/world-kloetzchenland/bewohner';
import type { MarktStation, MuehleStation } from '@brett-und-blatt/world-mutschelbach';
import type { MarktGeschichte, MuehleGeschichte } from '@brett-und-blatt/world-mutschelbach/ui';
import { useMemo, useState } from 'react';
import { offenerSchritt, zuletztGespielt, type GeschichtsPlan } from '../../lib/geschichteWelt';
import { MARKT_PLAN, marktPlaceInfo, marktWorldState } from '../../lib/marktWelt';
import { MUEHLE_PLAN, millPlaceInfo, millWorldState } from '../../lib/muehleWelt';
import { loadStory, reportStoryWorldEvent, useStory } from '../../lib/questStory';
import { useQuests } from '../../lib/questStore';

/** Das offene Fenster über der Welt: welcher Ort, welche Stelle, welcher Schritt. */
export interface GeschichtsFenster {
  plan: GeschichtsPlan<string>;
  station: string;
  step: string;
}

/*
 * Verbindet die Geschichtsorte in Mutschelbach (Mühle, Markttag) mit den Geschichten (#2452): liefert der Bühne Zustand
 * und Auskunft und öffnet das Fenster. Bei ausgeblendetem Quest-Buch bleiben Zeichen und Anzeige weg; die Orte selbst
 * bleiben spielbar. In der Ortsanzeige steht nur die zuletzt gespielte Geschichte.
 */
export function useGeschichten(enabled: boolean) {
  const state = useStory();
  const hidden = useQuests().hidden === true;
  const [fenster, setFenster] = useState<GeschichtsFenster | null>(null);
  const stories = useMemo<{ muehle?: MuehleGeschichte; markt?: MarktGeschichte }>(() => {
    if (!enabled) return {};
    const figur = (id: string) => BEWOHNER.find((b) => b.id === id)!.figure;
    const oeffnen = <S extends string>(plan: GeschichtsPlan<S>, station: S) => {
      const step = offenerSchritt(plan, loadStory(), station, Date.now());
      if (!step) return;
      // Ansehen und Ansprechen zählen als Ereignis in der Welt; das Fenster zeigt dann, was dabei gesagt wird.
      if (step.world) reportStoryWorldEvent(step.world);
      setFenster({ plan, station, step: step.id });
    };
    const { ziele: muehleZiele, hinweis: muehleHinweis, ...welt } = millWorldState(state, Date.now());
    const markt = marktWorldState(state, Date.now());
    // Nur eine Zeile: die Geschichte, an der zuletzt etwas geschah.
    const marktZuletzt = markt.hinweis !== undefined && (muehleHinweis === undefined || zuletztGespielt(MARKT_PLAN.chapter, state) > zuletztGespielt(MUEHLE_PLAN.chapter, state));
    return {
      muehle: {
        ...welt,
        figuren: { biber: figur('biber'), gans: figur('gans') },
        ziele: hidden ? [] : muehleZiele,
        ...(muehleHinweis && !hidden && !marktZuletzt ? { hinweis: muehleHinweis } : {}),
        auskunft: (station: MuehleStation) => millPlaceInfo(loadStory(), station, Date.now()),
        onStation: (station: MuehleStation) => oeffnen(MUEHLE_PLAN, station),
      },
      markt: {
        ziele: hidden ? [] : markt.ziele,
        ...(markt.hinweis && !hidden && marktZuletzt ? { hinweis: markt.hinweis } : {}),
        auskunft: (station: MarktStation) => marktPlaceInfo(loadStory(), station, Date.now()),
        onStation: (station: MarktStation) => oeffnen(MARKT_PLAN, station),
      },
    };
  }, [enabled, state, hidden]);
  return { ...stories, fenster, schliessen: () => setFenster(null) };
}
