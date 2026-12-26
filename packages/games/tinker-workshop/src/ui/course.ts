/** Der Kurs, wie ihn Spielseite, Brett und Partieende zeigen. */
import type { CourseView } from '@brett-und-blatt/ui';
import { CHAPTERS, doneIn, emptyRecord, nextStep, skippedOpen, stepText } from '../course';
import { PUZZLES, puzzleOf } from '../puzzles';
import { readCourse, solvedPuzzles, writeCourse } from './tries';

export const courseDone = (): ReadonlySet<string> => doneIn(readCourse(), solvedPuzzles());

/** Adresse, die einen Auftrag ohne Umweg startet. */
export const puzzlePath = (id: string): string => `#/neu/tinker-workshop?puzzle=${id}&autostart=1`;

/** Knopf nach einem gelösten oder übersprungenen Auftrag. */
export function onward(current: string): { label: string; path: string } {
  const next = nextStep(readCourse(), courseDone(), current);
  return next ? { label: 'Weiter', path: puzzlePath(next) } : { label: 'Zum Abschluss', path: '#/neu/tinker-workshop' };
}

export function courseView(): CourseView {
  const record = readCourse();
  const done = courseDone();
  const next = nextStep(record, done);
  const skipped = skippedOpen(record, done);
  const count = PUZZLES.filter((p) => done.has(p.id)).length;
  const restart = count > 0 || skipped.length > 0 || Object.keys(record.fails).length > 0
    ? {
        label: 'Von vorn',
        question: 'Den Kurs wirklich von vorn beginnen? Du startest wieder bei Auftrag 1. Deine gespeicherten Lösungen bleiben erhalten.',
        run: () => writeCourse(emptyRecord(true)),
      }
    : undefined;
  if (!next) return { label: 'Geschafft', sub: `Alle ${PUZZLES.length} Aufträge geschafft. Du bist jetzt Werkmeister!`, next: null, more: [], restart };
  const { chapter, name } = puzzleOf(next);
  const catchUp = skipped.includes(next);
  return {
    label: catchUp ? 'Übersprungenen nachholen' : count + skipped.length > 0 ? 'Weiter' : 'Start',
    sub: `${stepText(next)} · Kapitel ${chapter}: ${CHAPTERS[chapter - 1]} · ${name} · ${count} geschafft`,
    next: { puzzle: next },
    more: !catchUp && skipped.length > 0 ? [{ label: `Übersprungene nachholen (${skipped.length})`, options: { puzzle: skipped[0]! } }] : [],
    restart,
  };
}
