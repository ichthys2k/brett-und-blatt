import { describe, expect, it } from 'vitest';
import { PUZZLES } from '../src/puzzles';
import { chapterOpen, puzzleOpen } from '../src/unlock';

const ids = (chapter: number, n: number) => PUZZLES.filter((p) => p.chapter === chapter).slice(0, n).map((p) => p.id);
const third = ids(3, 1)[0]!;

describe('Kapitelsperre', () => {
  it('Kapitel 1 und 2 sind frei', () => {
    expect([1, 2].every((c) => chapterOpen(c, new Set()))).toBe(true);
  });

  it('Kapitel 3 öffnet nach vier Aufträgen aus Kapitel 2', () => {
    expect(chapterOpen(3, new Set(ids(2, 3)))).toBe(false);
    expect(chapterOpen(3, new Set(ids(1, 6)))).toBe(false);
    expect(chapterOpen(3, new Set(ids(2, 4)))).toBe(true);
  });

  it('Geschafftes bleibt offen', () => {
    expect(puzzleOpen(third, new Set([third]))).toBe(true);
    expect(puzzleOpen(third, new Set())).toBe(false);
  });
});
