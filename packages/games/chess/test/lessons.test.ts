import { lessonContractChecks } from '@brett-und-blatt/engine/testing';
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { BASICS, lessonSets, MATES } from '../src/lessons';
import { validateFen } from '../src/rules';

describe('Schach: Einstieg und Matt in 1 (#2384)', () => {
  for (const check of lessonContractChecks(gameModule, lessonSets)) it(check.name, check.run);

  it('alle Stellungen sind gültig', () => {
    for (const puzzle of [...BASICS, ...MATES]) expect(() => validateFen(puzzle.fen)).not.toThrow();
  });

  it('es sind mindestens zehn verschiedene Aufgaben', () => {
    expect(new Set(MATES.map((p) => p.fen)).size).toBeGreaterThanOrEqual(10);
  });

  for (const puzzle of MATES) {
    it(`${puzzle.id}: genau die genannten Züge setzen matt`, () => {
      const mating = new Chess(puzzle.fen)
        .moves({ verbose: true })
        .filter((move) => {
          const board = new Chess(puzzle.fen);
          board.move(move);
          return board.isCheckmate();
        })
        .map((move) => `${move.from}${move.to}${move.promotion ?? ''}`);
      expect(mating.sort()).toEqual([...puzzle.moves].sort());
    });
  }
});
