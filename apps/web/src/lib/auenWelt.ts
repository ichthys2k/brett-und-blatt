import { MEADOW_CHAPTER, type StoryFacts, type StoryStep } from '@brett-und-blatt/quests';
import type { FroschStation } from '@brett-und-blatt/world-mutschelbach';
import { offenerSchritt, ortZustand, stellenAuskunft, type GeschichtsPlan } from './geschichteWelt';

/* „Die Echaz-Auen“ in der Welt (#2452), reine Logik wie bei der Mühle (`muehleWelt.ts`). */

export const AUEN_STEP_STATION: Readonly<Record<string, FroschStation>> = {
  auftrag: 'igel',
  zaehlung: 'igel',
  ufer: 'tuempel',
  kreislauf: 'tuempel',
  braucht: 'wiese',
  kette: 'wiese',
  plan: 'biber',
  wasser: 'tuempel',
  wiese: 'wiese',
  finale: 'biber',
  besuch: 'igel',
};

export const AUEN_PLAN: GeschichtsPlan<FroschStation> = {
  chapter: MEADOW_CHAPTER,
  station: AUEN_STEP_STATION,
  ziel: { igel: 'zu Igel', tuempel: 'zum Tümpel', wiese: 'zur Wiese', biber: 'zu Biber' },
  ort: 'Frösche',
  knopf: { talk: 'Reden', explore: 'Ansehen', deed: 'Ansehen', task: 'Nachforschen', finale: 'Plan machen', revisit: 'Reden' },
  fertig: 'Herr Igel zählt weiter.',
  still: 'Am Tümpel ist es still.',
};

export const auenSchritt = (state: StoryFacts, station: FroschStation, now: number): StoryStep | null => offenerSchritt(AUEN_PLAN, state, station, now);
export const auenPlaceInfo = (state: StoryFacts, station: FroschStation, now: number): { text: string; knopf?: string } => stellenAuskunft(AUEN_PLAN, state, station, now);
export const auenWorldState = (state: StoryFacts, now: number): { ziele: FroschStation[]; hinweis?: string } => ortZustand(AUEN_PLAN, state, now);
