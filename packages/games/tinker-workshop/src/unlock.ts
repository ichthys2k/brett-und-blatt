/**
 * Kapitelsperre: Kapitel 1 und 2 sind frei, jedes weitere öffnet nach vier Aufträgen des vorigen,
 * damit niemand an einem Rätsel hängen bleibt. Was geschafft ist, bleibt immer offen.
 */
import { PUZZLES, puzzleOf } from './puzzles';

export const FREE_CHAPTERS = 2;
export const NEEDED = 4;

export const solvedIn = (chapter: number, solved: ReadonlySet<string>): number =>
  PUZZLES.filter((p) => p.chapter === chapter && solved.has(p.id)).length;

export const chapterOpen = (chapter: number, solved: ReadonlySet<string>): boolean =>
  chapter <= FREE_CHAPTERS || solvedIn(chapter - 1, solved) >= NEEDED;

export const puzzleOpen = (id: string, solved: ReadonlySet<string>): boolean => solved.has(id) || chapterOpen(puzzleOf(id).chapter, solved);

export const lockText = (chapter: number, solved: ReadonlySet<string>): string =>
  `Kapitel ${chapter} öffnet nach ${NEEDED} Aufträgen aus Kapitel ${chapter - 1} (bisher ${solvedIn(chapter - 1, solved)}).`;
