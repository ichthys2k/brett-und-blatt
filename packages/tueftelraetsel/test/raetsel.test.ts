import { describe, expect, it } from 'vitest';
import { act, checkRiddle, RIDDLES, runRiddle, startRiddle, undo } from '../src';

describe('Tüftelrätsel', () => {
  it('Kennungen und Titel sind eindeutig', () => {
    expect(new Set(RIDDLES.map((r) => r.id)).size).toBe(RIDDLES.length);
    expect(new Set(RIDDLES.map((r) => r.title)).size).toBe(RIDDLES.length);
  });

  for (const riddle of RIDDLES) {
    it(`Kapitel ${riddle.chapter}: ${riddle.title}`, () => {
      expect(checkRiddle(riddle)).toEqual([]);
    });
  }
});
