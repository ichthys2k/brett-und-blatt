/** „Rest beanspruchen“ (#2394) in allen Stichspielen: Wer beansprucht, bekommt jeden restlichen Stich, egal was die anderen abwerfen. */
import { Rng, type Options } from '../packages/engine/src';
import { describe, expect, it } from 'vitest';
import { gameModule as binokel } from '../packages/games/binokel/src';
import { gameModule as doppelkopf } from '../packages/games/doppelkopf/src';
import { gameModule as schafkopf } from '../packages/games/schafkopf/src';
import { gameModule as skat } from '../packages/games/skat/src';

/* eslint-disable @typescript-eslint/no-explicit-any */
const CASES: [string, any, number, Options][] = [
  ['skat', skat, 3, {}],
  ['schafkopf', schafkopf, 4, { ifAllPass: 'ramsch' }],
  ['doppelkopf', doppelkopf, 4, {}],
  ['binokel', binokel, 3, {}],
];

const tail = (state: any, from: number) => state.completedTricks.slice(from) as { winner: number }[];

describe.each(CASES)('Rest beanspruchen: %s', (_name, module, seats, options) => {
  it('gibt wirklich alle Reststiche und dieselbe Wertung wie das Ausspielen von Hand', { timeout: 60_000 }, () => {
    let seen = 0;
    for (let game = 0; game < 600 && seen < 40; game++) {
      const rng = Rng.fromSeed(`rest-${game}`);
      let state = module.setup(seats, options, `rest-${game}`);
      for (let turn = 0; turn < 300 && module.result(state) === null && state.gameNumber < 3; turn++) {
        const seat = module.currentPlayers(state)[0] as number;
        const moves = module.legalMoves(state, seat) as { type: string }[];
        const claim = moves.find((m) => m.type === 'claimRest');
        if (claim) {
          seen++;
          const from = state.completedTricks.length;
          const auto = module.applyMove(state, seat, claim).state;
          expect(auto.phase).not.toBe('play');
          expect(tail(auto, from).every((t) => t.winner === seat)).toBe(true);
          // Von Hand: die anderen werfen zufällig ab, der Platz beansprucht in kleinen Schritten.
          let manual = state;
          while (manual.phase === 'play') {
            const actor = module.currentPlayers(manual)[0] as number;
            const legal = module.legalMoves(manual, actor) as { type: string; card?: string }[];
            const plays = legal.filter((m) => m.type === 'play');
            const trump = [...plays].sort((a, b) => auto.completedTricks.flatMap((t: any) => t.cards).findIndex((c: any) => c.card === a.card) - auto.completedTricks.flatMap((t: any) => t.cards).findIndex((c: any) => c.card === b.card));
            manual = module.applyMove(manual, actor, actor === seat ? trump[0]! : rng.pick(plays)).state;
          }
          expect(tail(manual, from).every((t) => t.winner === seat)).toBe(true);
          expect(manual.scores).toEqual(auto.scores);
          state = auto;
          continue;
        }
        // Beim Reizen oft mitgehen, damit nicht fast jedes Spiel eingepasst wird; Abgehen überspringen.
        const playable = moves.filter((m) => m.type !== 'fold');
        state = module.applyMove(state, seat, rng.pick(playable.length > 0 ? playable : moves)).state;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});
