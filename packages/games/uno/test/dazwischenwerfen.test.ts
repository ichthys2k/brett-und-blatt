import { inlineBotRunner, LocalSession, replay, resolveOptions, Rng, type Actor, type GameModule } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule } from '../src';
import { setup } from '../src/rules';
import type { UnoCard, UnoColor, UnoMove, UnoState } from '../src/types';

const card = (id: string, color: UnoColor, type: UnoCard['front']['type']): UnoCard => ({ id, front: { color, type } });

/** Drei Plätze, Platz 0 am Zug; Platz 2 hält eine exakt gleiche Karte wie die offene. */
function table(jumpIn: 'on' | 'off' = 'on'): UnoState {
  const s = setup(3, Rng.fromSeed('dazwischen'), { jumpIn });
  s.hands = [
    [card('a', 'red', '1'), card('b', 'red', '2')],
    [card('c', 'blue', '3'), card('d', 'blue', '4')],
    [card('e', 'red', '5'), card('f', 'green', '6'), card('g', 'green', '7')],
  ];
  s.discard = [card('top', 'red', '5')];
  s.activeColor = 'red';
  s.turn = 0;
  s.pendingDraw = 0;
  return s;
}

const jump: UnoMove = { type: 'jumpIn', cardId: 'e' };

function session(third: 'human' | 'bot', state = table()) {
  const module = { ...gameModule, setup: () => state } as typeof gameModule;
  return new LocalSession(
    module,
    {
      gameId: 'uno',
      seats: [{ kind: 'human', name: 'A' }, { kind: 'human', name: 'B' }, third === 'bot' ? { kind: 'bot', name: 'C' } : { kind: 'human', name: 'C' }],
      options: {},
      seed: 'dazwischen',
      time: { kind: 'perMove', moveMs: 60_000 },
    },
    { botRunner: inlineBotRunner([module as unknown as GameModule<unknown, unknown>]) },
  );
}

describe('Eins! Dazwischenlegen', () => {
  it('führt nur den Platz am Zug öffentlich, bietet den Zug aber dem berechtigten Platz an', () => {
    const s = table();
    expect(gameModule.currentPlayers(s)).toEqual([0]);
    expect(gameModule.offTurnMoves!(s, 2)).toEqual([jump]);
    expect(gameModule.offTurnMoves!(s, 1)).toEqual([]);
    expect(gameModule.offTurnMoves!(s, 0)).toEqual([]);
    expect(gameModule.offTurnMoves!(table('off'), 2)).toEqual([]);
  });

  it('lässt ihn in der Spielleitung ohne laufende Uhr dazwischenlegen', () => {
    const local = session('human');
    expect(local.currentSeats()).toEqual([0]);
    expect(local.humanSeatsToAct()).toEqual([0]);
    expect(local.clock(2).running).toBe(false);
    expect(local.legalMoves(2)).toEqual([jump]);
    expect(local.legalMoves(1)).toEqual([]);
    expect(local.submit(1, { type: 'draw' })).toBe(false);
    expect(local.submit(2, { type: 'draw' })).toBe(false);
    expect(local.submit(2, jump)).toBe(true);
    expect(local.currentSeats()).toEqual([0]);
    local.dispose();
  });

  it('lässt auch den Computer dazwischenlegen, ohne ihn als überlegend zu zeigen', async () => {
    const local = session('bot');
    expect(local.isThinking(2)).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(local.log).toContainEqual(expect.objectContaining({ actor: 2, move: expect.objectContaining({ type: 'jumpIn' }) }));
    local.dispose();
  });

  it('spielt Zuglisten mit Dazwischenlegen unverändert nach', () => {
    for (let g = 0; g < 200; g++) {
      const options = resolveOptions(gameModule, { jumpIn: 'on' });
      let state = gameModule.setup(4, options, `nach-${g}`);
      const rng = Rng.fromSeed('zuege', `nach-${g}`);
      const log: { actor: Actor; move: UnoMove }[] = [];
      for (let i = 0; i < 80 && !gameModule.result(state); i++) {
        const jumper = [0, 1, 2, 3].find((seat) => gameModule.offTurnMoves!(state, seat).length > 0);
        const actor = jumper ?? (gameModule.currentPlayers(state)[0] as number);
        const move = rng.pick(jumper === undefined ? gameModule.legalMoves(state, actor) : gameModule.offTurnMoves!(state, actor));
        log.push({ actor, move });
        state = gameModule.applyMove(state, actor, move).state;
      }
      if (!log.some((e) => e.move.type === 'jumpIn')) continue;
      expect(replay(gameModule, 4, options, `nach-${g}`, log)).toEqual(state);
      return;
    }
    throw new Error('In keiner Partie wurde dazwischengelegt.');
  });
});
