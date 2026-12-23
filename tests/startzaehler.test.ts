import { describe, expect, it } from 'vitest';
import { START_COUNT, resolveOptions, settleSystemMoves, type Actor, type AnyGameModule } from '../packages/engine/src';
import { optionsForLog } from '../packages/engine/src/module-helpers';
import { gameModule as fruitBell } from '../packages/games/fruit-bell/src';
import { gameModule as ligretto } from '../packages/games/ligretto/src';
import { gameModule as speed } from '../packages/games/speed/src';
import { gameModule as symbolMatch } from '../packages/games/symbol-match/src';

/** Startzähler 3-2-1 der Tempospiele (#2313). */
const games = [speed, ligretto, symbolMatch, fruitBell] as AnyGameModule[];

describe.each(games.map((m) => [m.info.id, m] as const))('%s: Startzähler', (_id, module) => {
  const fresh = () => module.setup(2, resolveOptions(module, {}), 'los');

  it('lässt während des Zählens niemanden ziehen und wartet je Zahl eine Sekunde', () => {
    let state = fresh();
    for (let n = START_COUNT; n > 0; n--) {
      expect((module.playerView(state, 0) as { countdown: number }).countdown).toBe(n);
      expect(module.currentPlayers(state)).toEqual(['system']);
      expect(module.systemDelayMs!(state)).toBe(1_000);
      expect(module.legalMoves(state, 0)).toEqual([]);
      const move = module.legalMoves(state, 'system' as Actor)[0];
      expect(move).toEqual({ type: 'count' });
      state = module.applyMove(state, 'system', move).state;
    }
    // Die Obstglocke fragt die Plätze erst, wenn es etwas zu läuten gibt.
    if (module.info.id === 'fruit-bell') expect(module.legalMoves(state, 'system')).toEqual([{ type: 'flip' }]);
    else expect(module.currentPlayers(state)).toEqual(expect.arrayContaining([0, 1]));
  }, 10_000);

  it('erlaubt vorher auch keinen Zug, der später gilt', () => {
    let state = fresh();
    for (let n = 0; n < START_COUNT; n++) state = module.applyMove(state, 'system', { type: 'count' }).state;
    // Fix gefunden! und Obstglocke: Ein Zug nennt die Lage, er wäre sonst schon vorher gültig.
    const move = module.info.id === 'fruit-bell' ? { type: 'ring', seen: 0 } : module.legalMoves(state, 0)[0];
    expect(() => module.applyMove(fresh(), 0, move)).toThrow();
  });

  it('lässt gespeicherte Partien ohne Startzähler, neue mit', () => {
    const old = module.setup(2, optionsForLog(module, {}, 5), 'los') as { countdown?: number };
    expect(old.countdown).toBeUndefined();
    expect((module.setup(2, optionsForLog(module, {}, 0), 'los') as { countdown?: number }).countdown).toBe(START_COUNT);
    expect(settleSystemMoves(module, old)).toBeDefined();
  });
});
