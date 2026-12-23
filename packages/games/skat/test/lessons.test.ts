import { playLesson } from '@brett-und-blatt/engine';
import { lessonContractChecks } from '@brett-und-blatt/engine/testing';
import { describe, expect, it } from 'vitest';
import { countSpitzen, createSkatDeck, gameModule } from '../src';
import { lessons, lessonSets } from '../src/lessons';

const lesson = (id: string) => lessons.find((entry) => entry.id === id)!;
const solve = (id: string) => playLesson(gameModule, lesson(id), lesson(id).position(), lesson(id).solution!)!.state;

describe('Skat-Einstieg', () => {
  for (const check of lessonContractChecks(gameModule, lessonSets)) it(check.name, check.run);

  it('verteilt in jeder Stellung jede Karte genau einmal', () => {
    for (const entry of lessons) {
      const state = entry.position();
      const cards = [...Object.values(state.hands).flat(), ...state.currentTrick.map((p) => p.card)];
      // Beim Drücken liegen die Skatkarten noch in der Hand.
      if (state.phase !== 'discard') cards.push(...state.skat);
      expect([...cards].sort()).toEqual([...createSkatDeck()].sort());
    }
  });

  it('nennt den richtigen Reizwert', () => {
    expect(countSpitzen(lesson('reizen').position().hands[0]!, 'C')).toEqual({ mit: true, count: 2 });
  });

  it('endet so, wie die Rückmeldung es sagt', () => {
    expect(solve('druecken').discardedCards).toHaveLength(2);
    const trumped = solve('trumpfen');
    expect(trumped.currentTrick).toHaveLength(2);
    const smeared = solve('schmieren');
    expect(smeared.completedTricks[0]).toMatchObject({ winner: 2, points: 26 });
  });
});
