import { lessonContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { gameModule, simulate } from '../src';
import { lessons, lessonSets } from '../src/lessons';
import { missingInputs } from '../src/bottleneck';
import { createRunSite } from '../src/rules';

describe('Tüftelwerkstatt: Einstieg (#2606)', () => {
  for (const check of lessonContractChecks(gameModule, lessonSets)) it(check.name, check.run);

  it('nach jeder Bau-Lektion gelingt der Lauf, vorher nicht', () => {
    for (const lesson of lessons.filter((l) => l.id !== 'laufen')) {
      const before = lesson.position();
      expect(simulate(before).solved, lesson.id).toBe(false);
      expect(simulate(gameModule.applyMove(before, 0, lesson.solution!).state).solved, lesson.id).toBe(true);
    }
    expect(simulate(lessons.find((l) => l.id === 'laufen')!.position()).solved).toBe(true);
  });

  it('einer Werkstatt ohne Zufuhr wird gezeigt, was fehlt', () => {
    const state = gameModule.applyMove(gameModule.setup(1, { puzzle: 'dough' }, 'x'), 0, { type: 'place', part: 'kneading-room', at: 27 }).state;
    const own = missingInputs(createRunSite(state)).find((m) => m.at === 27);
    expect(own?.wares).toHaveLength(2);
  });
});
