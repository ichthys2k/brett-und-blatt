import { Rng, resolveOptions, type SeatId } from '@brett-und-blatt/engine';
import { FIGURES, MAEXLE_LINES } from '@brett-und-blatt/ui';
import { describe, expect, test } from 'vitest';
import { MAEXLE_FIGURE_STYLES, announceStrength, gameModule, type MaexleMove, type MaexleState } from '../src';

/** Märchenstammtisch beim Mäxle (#1069, F4): Figuren als Bots mit eigenem Stil. */
function samples(count: number): { state: MaexleState; seat: SeatId }[] {
  const out: { state: MaexleState; seat: SeatId }[] = [];
  const rng = Rng.fromSeed('mx-proben');
  for (let game = 0; out.length < count && game < 100; game++) {
    let state = gameModule.setup(4, resolveOptions(gameModule, {}), `mx-${game}`);
    for (let step = 0; step < 80 && out.length < count; step++) {
      if (gameModule.result(state)) break;
      const seat = gameModule.currentPlayers(state)[0] as SeatId;
      out.push({ state, seat });
      const moves = gameModule.legalMoves(state, seat);
      state = gameModule.applyMove(state, seat, moves[rng.int(moves.length)]!).state;
    }
  }
  return out;
}

describe('Märchenstammtisch – Mäxle-Figuren', () => {
  const figures = Object.keys(MAEXLE_FIGURE_STYLES);
  const states = samples(200);

  test('jede Figur ist als Bot wählbar und passt zu Namen und Zeilen', () => {
    for (const figure of figures) {
      const bot = gameModule.bots.find((b) => b.id === `mst-${figure}`);
      expect(bot?.selectable, figure).toBe(true);
      expect(FIGURES[figure]?.name, figure).toBe(bot?.name);
      expect(MAEXLE_LINES[figure], figure).toBeDefined();
    }
    expect(figures.sort()).toEqual(Object.keys(FIGURES).filter((f) => f !== 'ruebezahl').sort());
  });

  test('jede Figur macht nur erlaubte Züge', () => {
    for (const figure of figures) {
      const bot = gameModule.bots.find((b) => b.id === `mst-${figure}`)!;
      for (const [i, { state, seat }] of states.entries()) {
        const view = gameModule.playerView(state, seat);
        const move = bot.chooseMove({ module: gameModule, view, seat, level: 'medium', rng: Rng.fromSeed(`${figure}-${i}`), timeBudgetMs: 50, now: () => 0 }) as MaexleMove;
        expect(gameModule.legalMoves(state, seat).some((m) => JSON.stringify(m) === JSON.stringify(move)), `${figure}: ${JSON.stringify(move)}`).toBe(true);
      }
    }
  });

  test('Rotkäppchen zweifelt öfter an als Herr Schulz', () => {
    const doubts = (figure: string) => {
      const bot = gameModule.bots.find((b) => b.id === `mst-${figure}`)!;
      return states.filter(({ state, seat }, i) => state.phase === 'respond' && (bot.chooseMove({ module: gameModule, view: gameModule.playerView(state, seat), seat, level: 'medium', rng: Rng.fromSeed(`z-${i}`), timeBudgetMs: 50, now: () => 0 }) as MaexleMove).type === 'doubt').length;
    };
    expect(doubts('rotkaeppchen')).toBeGreaterThan(doubts('schulz'));
  });

  test('Stärke nur beim eigenen Ansagen', () => {
    for (const { state, seat } of states) {
      const strength = announceStrength(gameModule.playerView(state, seat), seat);
      if (state.phase === 'announce' && state.rolledBy === seat) expect([0.15, 0.85]).toContain(strength);
      else expect(strength).toBeNull();
    }
  });
});
