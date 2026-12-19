import { describe, expect, it } from 'vitest';
import type { GameModule } from '../src';
import { checkSecrets, playRandomGame } from '../src/testing';
import { nim, type NimMove, type NimState } from './nim';

type RngNim = NimState & { rng: number[] };

describe('Vertragsprüfungen', () => {
  it('genulltes rng allein zählt nicht als Verbergen (PKG-2)', () => {
    const leaky: GameModule<RngNim, NimMove> = {
      ...(nim as unknown as GameModule<RngNim, NimMove>),
      info: { ...nim.info, hiddenInformation: true },
      setup: (seats, options, seed) => ({ ...(nim.setup(seats, options, seed) as NimState), rng: [1, 2, 3, 4] }),
      applyMove: (s, actor, move) => ({ ...nim.applyMove(s, actor, move), state: { ...nim.applyMove(s, actor, move).state, rng: s.rng } }),
      playerView: (s) => ({ ...s, rng: [0, 0, 0, 0] }),
    };
    expect(() => checkSecrets(leaky, 2, { heap: '10' }, 'x')).toThrow(/verbirgt etwas/);
  });

  it('ein aufgelisteter Zug, den isLegal ablehnt, fällt auf (PKG-3)', () => {
    const strict: GameModule<NimState, NimMove> = { ...nim, isLegal: (s, actor, move) => actor === s.turn && move.take === 1 };
    expect(() => playRandomGame(strict, 2, { heap: '10' }, 'y')).toThrow(/isLegal lehnt ihn ab/);
  });
});
