import { lessonContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { lessons, lessonSets } from '../src/lessons';
import { scoreOf } from '../src/rules';

describe('Go: Einstieg (#2384)', () => {
  for (const check of lessonContractChecks(gameModule, lessonSets)) it(check.name, check.run);

  const after = (id: string) => {
    const lesson = lessons.find((entry) => entry.id === id)!;
    const state = lesson.position();
    return gameModule.applyMove(state, 0, lesson.solution!).state;
  };

  it('schlägt genau einen Stein', () => expect(after('schlagen').captures).toEqual([1, 0]));

  it('die Gruppe mit zwei Augen lässt sich nicht mehr schlagen', () => {
    const state = after('augen');
    // Weiß ist am Zug: In keines der beiden Augen darf Weiß setzen.
    const points = gameModule.legalMoves(state, 1).map((m) => (m.type === 'place' ? m.point : -1));
    expect(points).not.toContain(8 * 9 + 2);
    expect(points).not.toContain(8 * 9 + 4);
  });

  it('die genannte Zählung stimmt', () => {
    const lesson = lessons.find((entry) => entry.id === 'zaehlen')!;
    expect(scoreOf(lesson.position())).toMatchObject({ black: 45, white: 43.5 });
  });
});
