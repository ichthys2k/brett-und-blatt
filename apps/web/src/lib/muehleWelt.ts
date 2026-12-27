import { MILL_CHAPTER, chapterDone, type StoryFacts, type StoryStep } from '@brett-und-blatt/quests';
import type { MuehleStation } from '@brett-und-blatt/world-mutschelbach';
import { offenerSchritt, ortZustand, stellenAuskunft, type GeschichtsPlan } from './geschichteWelt';

/*
 * „Die Mühle an der Echaz“ in der Welt (#2452, Etappe 2), reine Logik: Sie verbindet die Schritte der Geschichte mit den fünf
 * Stellen an der Mühle in Mutschelbach. Die Welt kennt kein Quest-Paket, die Geschichte keine Koordinaten.
 */

/** An welcher Stelle ein Schritt gespielt wird. */
export const STEP_STATION: Readonly<Record<string, MuehleStation>> = {
  auftrag: 'biber',
  rad: 'rad',
  pegel: 'pegel',
  schieber: 'schieber',
  messen: 'biber',
  plan: 'biber',
  bretter: 'rad',
  zahnrad: 'rad',
  fest: 'schieber',
  besuch: 'gans',
};

export const MUEHLE_PLAN: GeschichtsPlan<MuehleStation> = {
  chapter: MILL_CHAPTER,
  station: STEP_STATION,
  ziel: { biber: 'zu Biber', rad: 'zum Rad', pegel: 'zum Pegel', schieber: 'zum Schieber', gans: 'zu Gans' },
  ort: 'Mühle',
  knopf: { talk: 'Reden', explore: 'Ansehen', deed: 'Ansehen', task: 'Aufgabe ansehen', finale: 'Schieber stellen', revisit: 'Reden' },
  fertig: 'Das Rad dreht sich wieder.',
  still: 'Das Mühlrad steht still.',
};

export interface MillWorldState {
  /** Das Rad dreht sich (Finale geschafft). */
  offen: boolean;
  gans: boolean;
  ziele: MuehleStation[];
  hinweis?: string;
}

/** Der offene Schritt an einer Stelle. */
export const stepAt = (state: StoryFacts, station: MuehleStation, now: number): StoryStep | null => offenerSchritt(MUEHLE_PLAN, state, station, now);

export function millWorldState(state: StoryFacts, now: number): MillWorldState {
  const offen = chapterDone(MILL_CHAPTER, state);
  return { offen, gans: offen, ...ortZustand(MUEHLE_PLAN, state, now) };
}

export const millPlaceInfo = (state: StoryFacts, station: MuehleStation, now: number): { text: string; knopf?: string } => stellenAuskunft(MUEHLE_PLAN, state, station, now);
