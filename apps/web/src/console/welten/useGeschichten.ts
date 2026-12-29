import { BEWOHNER } from '@brett-und-blatt/world-kloetzchenland/bewohner';
import type { FroschStation, GlockeStation, MarktStation, MuehleStation } from '@brett-und-blatt/world-mutschelbach';
import type { AuftragAnbindung, FroschGeschichte, GlockeGeschichte, MarktGeschichte, MuehleGeschichte } from '@brett-und-blatt/world-mutschelbach/ui';
import { useMemo, useState } from 'react';
import { AUEN_PLAN, auenPlaceInfo, auenWorldState } from '../../lib/auenWelt';
import { offenerSchritt, zuletztGespielt, type GeschichtsPlan } from '../../lib/geschichteWelt';
import { GLOCKE_PLAN, glockePlaceInfo, glockeWorldState } from '../../lib/glockeWelt';
import { MARKT_PLAN, marktPlaceInfo, marktWorldState } from '../../lib/marktWelt';
import { MUEHLE_PLAN, millPlaceInfo, millWorldState } from '../../lib/muehleWelt';
import { errandMissing } from '@brett-und-blatt/quests';
import { ohneOrtMerken } from '../../lib/auftragOrt';
import { FEST_ORTE, FEST_PLAN, festBild, festStand } from '../../lib/festWelt';
import { AUFTRAG_PLAENE, REIT_PLAN, auftragStand } from '../../lib/auftragWelt';
import { loadStory, reportStoryDeed, reportStoryWorldEvent, useStory } from '../../lib/questStory';
import { useQuests } from '../../lib/questStore';

/** Das offene Fenster über der Welt: welcher Ort, welche Stelle, welcher Schritt. */
export interface GeschichtsFenster {
  plan: GeschichtsPlan<string>;
  station: string;
  step: string;
}

/*
 * Verbindet die Geschichtsorte in Mutschelbach (Mühle, Markttag, Glocke, Echaz-Auen) mit den Geschichten (#2452): liefert der Bühne Zustand
 * und Auskunft und öffnet das Fenster. Bei ausgeblendetem Quest-Buch bleiben Zeichen und Anzeige weg; die Orte selbst
 * bleiben spielbar. In der Ortsanzeige steht nur die zuletzt gespielte Geschichte.
 */
export function useGeschichten(enabled: boolean, pferd = false) {
  const state = useStory();
  const hidden = useQuests().hidden === true;
  const [fenster, setFenster] = useState<GeschichtsFenster | null>(null);
  const stories = useMemo<{ muehle?: MuehleGeschichte; markt?: MarktGeschichte; glocke?: GlockeGeschichte; auen?: FroschGeschichte; auftraege?: AuftragAnbindung[] }>(() => {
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
    const glocke = glockeWorldState(state, Date.now());
    const auen = auenWorldState(state, Date.now());
    // Gestaffelt: Wer noch nicht dran ist, steht weder in der Welt noch in der Hinweiszeile.
    const auftraege = AUFTRAG_PLAENE.filter((plan) => errandMissing(plan.chapter, state) === 0).map((plan) => ({ plan, chapter: plan.chapter, id: plan.chapter.id, ...auftragStand(plan, state, Date.now()) }));
    const reiten = pferd ? [{ plan: REIT_PLAN, chapter: REIT_PLAN.chapter, id: REIT_PLAN.chapter.id, ...auftragStand(REIT_PLAN, state, Date.now()) }] : [];
    const fest = FEST_ORTE.map(([stelle, id]) => ({ stelle, id, ...festStand(state, stelle, Date.now()) }));
    // Nur eine Zeile: die Geschichte, an der zuletzt etwas geschah.
    const zuletzt = [
      { id: 'muehle', hinweis: muehleHinweis, chapter: MUEHLE_PLAN.chapter },
      { id: 'markt', hinweis: markt.hinweis, chapter: MARKT_PLAN.chapter },
      { id: 'glocke', hinweis: glocke.hinweis, chapter: GLOCKE_PLAN.chapter },
      { id: 'auen', hinweis: auen.hinweis, chapter: AUEN_PLAN.chapter },
      ...auftraege,
      ...reiten,
      { id: 'fest', hinweis: fest[0]!.hinweis, chapter: FEST_PLAN.chapter },
    ]
      .filter((g) => g.hinweis !== undefined && !hidden)
      .sort((a, b) => zuletztGespielt(b.chapter, state) - zuletztGespielt(a.chapter, state))[0]?.id;
    return {
      auftraege: [
        ...fest.map(({ stelle, id, tat, geber, zeichen, hinweis }) => ({
          id,
          tat,
          geber,
          zeichen: !hidden && zeichen,
          ...(hinweis && zuletzt === id ? { hinweis } : {}),
          ...(stelle === 'gans' ? { fest: festBild(state) } : {}),
          onGeber: () => oeffnen(FEST_PLAN, stelle),
          onTeil: (teil: string) => reportStoryDeed(FEST_PLAN.chapter.id, teil),
          // Je Tat-Schritt, damit nur die verbaute Vorbereitung ohne die Welt geht.
          onOhneOrt: () => {
            const step = offenerSchritt(FEST_PLAN, loadStory(), stelle, Date.now());
            if (step?.deed) ohneOrtMerken(`${FEST_PLAN.chapter.id}:${step.id}`);
          },
        })),
        ...[...auftraege, ...reiten].map(({ plan, id, tat, geber, zeichen, hinweis }) => ({
        id,
        tat,
        geber,
        zeichen: !hidden && zeichen,
        ...(hinweis && zuletzt === id ? { hinweis } : {}),
        onGeber: () => oeffnen(plan, 'geber'),
        onTeil: (teil: string) => reportStoryDeed(id, teil),
          onOhneOrt: () => ohneOrtMerken(id),
        })),
      ],
      muehle: {
        ...welt,
        figuren: { biber: figur('biber'), gans: figur('gans') },
        ziele: hidden ? [] : muehleZiele,
        ...(muehleHinweis && zuletzt === 'muehle' ? { hinweis: muehleHinweis } : {}),
        auskunft: (station: MuehleStation) => millPlaceInfo(loadStory(), station, Date.now()),
        onStation: (station: MuehleStation) => oeffnen(MUEHLE_PLAN, station),
      },
      markt: {
        ziele: hidden ? [] : markt.ziele,
        ...(markt.hinweis && zuletzt === 'markt' ? { hinweis: markt.hinweis } : {}),
        auskunft: (station: MarktStation) => marktPlaceInfo(loadStory(), station, Date.now()),
        onStation: (station: MarktStation) => oeffnen(MARKT_PLAN, station),
      },
      glocke: {
        ziele: hidden ? [] : glocke.ziele,
        schuppen: glocke.schuppen,
        gefunden: glocke.gefunden,
        ...(glocke.hinweis && zuletzt === 'glocke' ? { hinweis: glocke.hinweis } : {}),
        auskunft: (station: GlockeStation) => glockePlaceInfo(loadStory(), station, Date.now()),
        onStation: (station: GlockeStation) => oeffnen(GLOCKE_PLAN, station),
      },
      auen: {
        ziele: hidden ? [] : auen.ziele,
        ...(auen.hinweis && zuletzt === 'auen' ? { hinweis: auen.hinweis } : {}),
        auskunft: (station: FroschStation) => auenPlaceInfo(loadStory(), station, Date.now()),
        onStation: (station: FroschStation) => oeffnen(AUEN_PLAN, station),
      },
    };
  }, [enabled, pferd, state, hidden]);
  return { ...stories, fenster, schliessen: () => setFenster(null) };
}
