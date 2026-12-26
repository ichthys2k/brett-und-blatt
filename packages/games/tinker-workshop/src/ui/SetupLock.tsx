/** Sagt in der Einrichtung, welche Kapitel noch zu sind. */
import type { Options } from '@brett-und-blatt/engine';
import { PUZZLES, puzzleOf } from '../puzzles';
import { chapterOpen, lockText, puzzleOpen } from '../unlock';
import { solvedPuzzles } from './tries';

export function SetupLock({ options }: { options: Options }) {
  const solved = solvedPuzzles();
  const closed = [...new Set(PUZZLES.map((p) => p.chapter))].find((chapter) => !chapterOpen(chapter, solved));
  if (closed === undefined) return null;
  const chosen = puzzleOf(String(options.puzzle));
  return (
    <p className="tuw-lock" role="status">
      {puzzleOpen(chosen.id, solved) ? '' : 'Dieser Auftrag ist noch zu. '}
      {lockText(closed, solved)}
    </p>
  );
}
