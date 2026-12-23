import { sameValue, seatActors, Rng, type GameModule, type PremoveSpec, type SeatId } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { gameModule as binokel } from '../../../packages/games/binokel/src';
import { gameModule as chess } from '../../../packages/games/chess/src';
import { gameModule as dominoes } from '../../../packages/games/dominoes/src';
import { gameModule as doppelkopf } from '../../../packages/games/doppelkopf/src';
import { gameModule as ludo } from '../../../packages/games/ludo/src';
import { gameModule as president } from '../../../packages/games/president/src';
import { gameModule as schafkopf } from '../../../packages/games/schafkopf/src';
import { gameModule as skat } from '../../../packages/games/skat/src';

const games = [chess, president, skat, doppelkopf, schafkopf, binokel, ludo, dominoes] as unknown as GameModule<unknown, { type: string }, unknown>[];

/*
 * Vormerken (#2358): Was ein Spiel zum Vormerken nennt, muss zu seinen Zügen passen – jeder Zug der vorgemerkten Art,
 * der am Zug erlaubt ist, muss sich vorher (hier: aus der Sicht in derselben Lage) wählen lassen.
 */
describe.each(games.map((game) => [game.info.id, game] as const))('Vormerken in %s', (_id, game) => {
  const kind = game.info.id === 'chess' || game.info.id === 'ludo' ? 'move' : 'play';

  it('nennt jeden erlaubten Zug dieser Art, eindeutig beschriftet', () => {
    const seats = game.info.players.min;
    const options = Object.fromEntries(game.options.map((o) => [o.id, o.default]));
    const rng = Rng.fromSeed('vormerken', game.info.id);
    let state = game.setup(seats, options as never, 'vormerken');
    let checked = 0;
    for (let i = 0; i < 600 && !game.result(state); i++) {
      const actor = game.currentPlayers(state)[0]!;
      const moves = game.legalMoves(state, actor);
      const [seat] = seatActors([actor]);
      if (seat !== undefined) {
        const spec = game.premoves!(game.playerView(state, seat as SeatId), seat as SeatId) as PremoveSpec<{ type: string }> | null;
        for (const move of moves.filter((m) => m.type === kind)) {
          expect(spec?.choices.some((c) => sameValue(c.move, move)), JSON.stringify(move)).toBe(true);
          checked++;
        }
        if (spec) expect(new Set(spec.choices.map((c) => JSON.stringify(c.move))).size).toBe(spec.choices.length);
      }
      state = game.applyMove(state, actor, moves[rng.int(moves.length)]!).state;
    }
    expect(checked).toBeGreaterThan(0);
  });
});
