import { playLesson } from '@brett-und-blatt/engine';
import { lessonContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { lessons, lessonSets } from '../src/lessons';

const solve = (id: string) => {
  const lesson = lessons.find((entry) => entry.id === id)!;
  const state = playLesson(gameModule, lesson, lesson.position(), lesson.solution!)!.state;
  if (!('phase' in state) || state.phase.kind !== 'encounter') throw new Error('Keine Begegnung');
  return state.phase.encounter;
};

describe('Drachenei-Einstieg', () => {
  for (const check of lessonContractChecks(gameModule, lessonSets)) it(check.name, check.run);

  it('wirkt so, wie die Rückmeldung es sagt', () => {
    expect(solve('grummel').foes[0]!.grummel).toBe(14);
    expect(solve('grummel').players[0]!.energy).toBe(2);
    expect(solve('gelassenheit').players[0]!.calm).toBe(5);
    expect(solve('ziel').foes.map((foe) => foe.grummel)).toEqual([20, 0]);
    const next = solve('fertig');
    expect(next.round).toBe(2);
    expect(next.players[0]!.honey).toBe(1);
  });
});
