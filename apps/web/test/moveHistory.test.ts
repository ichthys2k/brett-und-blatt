import { type AnyGameModule, type ReplayData, resolveOptions } from '@brett-und-blatt/engine';
import { gameModule as chess } from '../../../packages/games/chess/src';
import { gameModule as skat } from '../../../packages/games/skat/src';
import { describe, expect, it } from 'vitest';
import { hasHistory, moveHistory } from '../src/lib/moveHistory';

/** Spielt `steps` erlaubte Züge (immer den ersten passenden) und gibt die Zugliste zurück. */
function play(module: AnyGameModule, seats: number, steps: number, pick: (moves: any[]) => any = (moves) => moves[0]): ReplayData {
  const options = resolveOptions(module, {});
  let state = module.setup(seats, options, 'verlauf') as unknown;
  const log: ReplayData['log'] = [];
  for (let i = 0; i < steps && !module.result(state); i++) {
    const actor = module.currentPlayers(state)[0]!;
    const move = pick(module.legalMoves(state, actor) as any[]);
    log.push({ actor, move });
    state = module.applyMove(state, actor, move).state;
  }
  return { seed: 'verlauf', options, seats, log };
}

describe('Zugverlauf (#2338)', () => {
  it('beschreibt offene Spiele vollständig', () => {
    const data = play(chess, 2, 4);
    const entries = moveHistory(chess, chess.info, data, 'spectator');
    expect(entries.map((e) => e.seat)).toEqual([0, 1, 0, 1]);
    expect(entries.every((e) => e.text)).toBe(true);
  });

  it('verrät beim Skat das Drücken nur dem Alleinspieler', () => {
    // Reizen, Skat aufnehmen, drücken: erst so weit, bis gedrückt wurde.
    let bids = 0;
    const data = play(skat, 3, 8, (moves) => {
      const bid = bids === 0 ? moves.find((m) => m.type === 'bid') : undefined;
      if (bid) bids++;
      return bid ?? moves.find((m) => m.type === 'takeSkat' || m.type === 'discard' || m.type === 'pass') ?? moves[0];
    });
    const discard = data.log.findIndex((e) => (e.move as { type: string }).type === 'discard');
    expect(discard).toBeGreaterThan(-1);
    const declarer = data.log[discard]!.actor as number;
    const textFor = (viewer: number | 'spectator') => moveHistory(skat, skat.info, data, viewer).find((e) => e.step === discard + 1)!.text;
    expect(textFor(declarer)).toContain('drücken');
    expect(textFor((declarer + 1) % 3)).toBeNull();
    expect(textFor('spectator')).toBeNull();
    expect(hasHistory(skat, skat.info)).toBe(true);
  });
});
