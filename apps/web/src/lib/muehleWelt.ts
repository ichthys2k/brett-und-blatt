import {
  MILL_CHAPTER,
  chapterDone,
  chapterProgress,
  chapterStarted,
  openSteps,
  stepStatus,
  type StoryFacts,
  type StoryStep,
} from '@brett-und-blatt/quests';
import type { MuehleStation } from '@brett-und-blatt/world-mutschelbach';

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

/** Kurzes Ziel für die Ortsanzeige: Unter dem Ortsnamen ist nur Platz für eine schmale Zeile. */
const GOAL: Readonly<Record<MuehleStation, string>> = { biber: 'zu Biber', rad: 'zum Rad', pegel: 'zum Pegel', schieber: 'zum Schieber', gans: 'zu Gans' };

const BUTTON: Readonly<Record<StoryStep['kind'], string>> = { talk: 'Reden', explore: 'Ansehen', task: 'Aufgabe ansehen', finale: 'Schieber stellen', revisit: 'Reden' };

export interface MillWorldState {
  /** Das Rad dreht sich (Finale geschafft). */
  offen: boolean;
  gans: boolean;
  ziele: MuehleStation[];
  hinweis?: string;
}

/** Der offene Schritt an einer Stelle. */
export function stepAt(state: StoryFacts, station: MuehleStation, now: number): StoryStep | null {
  return openSteps(MILL_CHAPTER, state, now).find((s) => STEP_STATION[s.id] === station) ?? null;
}

export function millWorldState(state: StoryFacts, now: number): MillWorldState {
  const offen = chapterDone(MILL_CHAPTER, state);
  const open = openSteps(MILL_CHAPTER, state, now);
  const ziele = [...new Set(open.map((s) => STEP_STATION[s.id]!))];
  const next = open[0];
  const { done, total } = chapterProgress(MILL_CHAPTER, state);
  const hinweis = chapterStarted(MILL_CHAPTER, state) && next ? `Mühle: ${GOAL[STEP_STATION[next.id]!]} (${done} von ${total})` : undefined;
  return { offen, gans: offen, ziele, ...(hinweis ? { hinweis } : {}) };
}

export function millPlaceInfo(state: StoryFacts, station: MuehleStation, now: number): { text: string; knopf?: string } {
  const step = stepAt(state, station, now);
  if (step) return { text: step.title, knopf: BUTTON[step.kind] };
  if (chapterDone(MILL_CHAPTER, state)) {
    const waiting = MILL_CHAPTER.steps.find((s) => stepStatus(MILL_CHAPTER, state, s, now) === 'waiting');
    if (station === 'gans' && waiting?.waiting) return { text: waiting.waiting };
    return { text: 'Das Rad dreht sich wieder.' };
  }
  const next = openSteps(MILL_CHAPTER, state, now)[0];
  if (next) return { text: `Hier ist gerade nichts zu tun. Als Nächstes: ${next.title}.` };
  return { text: 'Das Mühlrad steht still.' };
}
