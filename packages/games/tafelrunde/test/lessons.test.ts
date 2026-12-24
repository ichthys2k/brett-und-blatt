import { playLesson } from '@brett-und-blatt/engine';
import { lessonContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { countBonds, FIGURES, interestOf } from '../src/data';
import { gameModule } from '../src';
import { lessons, lessonSets } from '../src/lessons';
import { fieldUnits } from '../src/rules';

const solve = (id: string) => {
  const lesson = lessons.find((entry) => entry.id === id)!;
  return playLesson(gameModule, lesson, lesson.position(), lesson.solution!)!.state.players[0]!;
};

describe('Tafelrunden-Einstieg', () => {
  for (const check of lessonContractChecks(gameModule, lessonSets)) it(check.name, check.run);

  it('nennt Preise und Wirkungen, wie die Regeln sie rechnen', () => {
    expect(solve('kaufen').gold).toBe(4);
    for (const figure of lessons[0]!.position().players[0]!.shop) expect(FIGURES[figure!].cost).toBe(1);
    expect(solve('sterne').units).toMatchObject([{ figure: 'chess-baker', stars: 2 }]);
    const bonded = countBonds(fieldUnits(solve('buendnis').units).map((u) => u.figure));
    expect(bonded.find((bond) => bond.bond === 'baker')).toMatchObject({ step: 1 });
    expect(interestOf(20)).toBe(2);
  });
});
