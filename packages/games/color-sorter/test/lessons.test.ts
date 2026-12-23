import { lessonContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { lessons, lessonSets } from '../src/lessons';

describe('Narrenhof: Einstieg (#2384)', () => {
  for (const check of lessonContractChecks(gameModule, lessonSets)) it(check.name, check.run);

  it('die Hände haben acht verschiedene Karten', () => {
    for (const lesson of lessons.slice(0, 4)) {
      const hand = lesson.position().runs[0]!.hand;
      expect(new Set(hand.map((card) => `${card.color}${card.rank}`)).size).toBe(8);
    }
  });

  it('am Jahrmarkt reichen die Mutscheln', () => {
    const state = lessons.find((l) => l.id === 'jahrmarkt')!.position();
    expect(state.runs[0]!.phase).toBe('shop');
    expect(state.runs[0]!.tokens).toBeGreaterThanOrEqual(5);
  });
});
