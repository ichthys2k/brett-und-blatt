import { MARKET_CHAPTER, type StoryFacts, type StoryStep } from '@brett-und-blatt/quests';
import type { MarktStation } from '@brett-und-blatt/world-mutschelbach';
import { offenerSchritt, ortZustand, stellenAuskunft, type GeschichtsPlan } from './geschichteWelt';

/* „Markttag in Mutschelbach“ in der Welt (#2452), reine Logik wie bei der Mühle (`muehleWelt.ts`). */

export const MARKT_STEP_STATION: Readonly<Record<string, MarktStation>> = {
  auftrag: 'gans',
  tafel: 'tafel',
  emmi: 'emmi',
  waegen: 'gans',
  plan: 'gans',
  kasse: 'emmi',
  koerbe: 'gans',
  bon: 'igel',
  fest: 'gans',
  besuch: 'gans',
};

export const MARKT_PLAN: GeschichtsPlan<MarktStation> = {
  chapter: MARKET_CHAPTER,
  station: MARKT_STEP_STATION,
  ziel: { gans: 'zu Gans', tafel: 'zur Tafel', emmi: 'zu Emmi', igel: 'zu Igel' },
  ort: 'Markt',
  knopf: { talk: 'Reden', explore: 'Ansehen', task: 'Aufgabe ansehen', deed: 'Ansehen', finale: 'Angebote rechnen', revisit: 'Reden' },
  fertig: 'Ein schöner Markttag war das.',
  still: 'Heute ist Markttag.',
};

export const marktSchritt = (state: StoryFacts, station: MarktStation, now: number): StoryStep | null => offenerSchritt(MARKT_PLAN, state, station, now);
export const marktWorldState = (state: StoryFacts, now: number): { ziele: MarktStation[]; hinweis?: string } => ortZustand(MARKT_PLAN, state, now);
export const marktPlaceInfo = (state: StoryFacts, station: MarktStation, now: number): { text: string; knopf?: string } => stellenAuskunft(MARKT_PLAN, state, station, now);
