import { BELL_CHAPTER, chapterDone, stepStatus, type StoryFacts, type StoryStep } from '@brett-und-blatt/quests';
import type { GlockeStation } from '@brett-und-blatt/world-mutschelbach';
import { offenerSchritt, ortZustand, stellenAuskunft, type GeschichtsPlan } from './geschichteWelt';

/* „Wer hat die Glocke versteckt?“ in der Welt (#2452), reine Logik wie bei der Mühle (`muehleWelt.ts`). */

export const GLOCKE_STEP_STATION: Readonly<Record<string, GlockeStation>> = {
  auftrag: 'eule',
  turm: 'turm',
  zeit: 'eule',
  gans: 'gans',
  igel: 'igel',
  emmi: 'emmi',
  mimi: 'turm',
  plan: 'eule',
  raeder: 'biber',
  zettel: 'emmi',
  folge: 'eule',
  finale: 'biber',
  besuch: 'eule',
};

export const GLOCKE_PLAN: GeschichtsPlan<GlockeStation> = {
  chapter: BELL_CHAPTER,
  station: GLOCKE_STEP_STATION,
  ziel: { eule: 'zur Eule', turm: 'zum Turm', gans: 'zu Gans', igel: 'zu Igel', emmi: 'zu Emmi', biber: 'zu Biber' },
  ort: 'Glocke',
  knopf: { talk: 'Reden', explore: 'Ansehen', deed: 'Ansehen', task: 'Spur prüfen', finale: 'Fall aufklären', revisit: 'Reden' },
  fertig: 'Die Glocke läutet wieder.',
  still: 'Morgen ist das Fest.',
};

export const glockeSchritt = (state: StoryFacts, station: GlockeStation, now: number): StoryStep | null => offenerSchritt(GLOCKE_PLAN, state, station, now);
export const glockePlaceInfo = (state: StoryFacts, station: GlockeStation, now: number): { text: string; knopf?: string } => stellenAuskunft(GLOCKE_PLAN, state, station, now);

export function glockeWorldState(state: StoryFacts, now: number): { ziele: GlockeStation[]; hinweis?: string; schuppen: boolean; gefunden: boolean } {
  const gefunden = chapterDone(BELL_CHAPTER, state);
  const schuppen = gefunden || BELL_CHAPTER.steps.some((s) => (s.id === 'raeder' || s.id === 'finale') && ['open', 'done'].includes(stepStatus(BELL_CHAPTER, state, s, now)));
  return { ...ortZustand(GLOCKE_PLAN, state, now), schuppen, gefunden };
}
