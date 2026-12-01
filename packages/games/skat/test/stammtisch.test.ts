import { Rng, resolveOptions, type SeatId } from '@brett-und-blatt/engine';
import { FIGURES, SKAT_LINES } from '@brett-und-blatt/ui';
import { describe, expect, test } from 'vitest';
import { SKAT_FIGURE_STYLES, biddingStrength, gameModule } from '../src';

/** Märchenstammtisch beim Skat (#1069, F4b): Figuren als Bots mit eigenem Reizstil. */
function samples(count: number) {
  const out: { state: ReturnType<typeof gameModule.setup>; seat: SeatId }[] = [];
  const rng = Rng.fromSeed('skat-proben');
  for (let game = 0; out.length < count && game < 60; game++) {
    let state = gameModule.setup(3, resolveOptions(gameModule, {}), `skat-${game}`);
    for (let step = 0; step < 40 && out.length < count; step++) {
      if (gameModule.result(state)) break;
      const seat = gameModule.currentPlayers(state)[0] as SeatId;
      out.push({ state, seat });
      const moves = gameModule.legalMoves(state, seat);
      state = gameModule.applyMove(state, seat, moves[rng.int(moves.length)]!).state;
    }
  }
  return out;
}

describe('Märchenstammtisch – Skat-Figuren', () => {
  const figures = Object.keys(SKAT_FIGURE_STYLES);
  const states = samples(120);

  test('jede Figur ist als Bot wählbar und passt zu Namen und Zeilen', () => {
    for (const figure of figures) {
      const bot = gameModule.bots.find((b) => b.id === `mst-${figure}`);
      expect(bot?.selectable, figure).toBe(true);
      expect(FIGURES[figure]?.name, figure).toBe(bot?.name);
      expect(SKAT_LINES[figure], figure).toBeDefined();
    }
    expect([...figures].sort()).toEqual(Object.keys(FIGURES).filter((f) => f !== 'ruebezahl').sort());
  });

  test('jede Figur macht nur erlaubte Züge', () => {
    for (const figure of figures) {
      const bot = gameModule.bots.find((b) => b.id === `mst-${figure}`)!;
      for (const [i, { state, seat }] of states.entries()) {
        const view = gameModule.playerView(state, seat);
        const move = bot.chooseMove({ module: gameModule, view, seat, level: 'medium', rng: Rng.fromSeed(`${figure}-${i}`), timeBudgetMs: 50, now: () => 0 });
        expect(gameModule.legalMoves(state, seat).some((m) => JSON.stringify(m) === JSON.stringify(move)), `${figure}: ${JSON.stringify(move)}`).toBe(true);
      }
    }
  });

  test('Stärke nur beim eigenen Reizen', () => {
    for (const { state, seat } of states) {
      const strength = biddingStrength(gameModule.playerView(state, seat), seat);
      if (state.phase === 'bidding' && state.biddingSpeaker === seat) expect(strength).toBeGreaterThanOrEqual(0);
      else expect(strength).toBeNull();
    }
  });

  test('ein entschiedenes Spiel meldet dealEnd', () => {
    const rng = Rng.fromSeed('ende');
    let state = gameModule.setup(3, resolveOptions(gameModule, {}), 'ende');
    const types = new Set<string>();
    for (let step = 0; step < 200 && !types.has('dealEnd'); step++) {
      const seat = gameModule.currentPlayers(state)[0] as SeatId;
      const moves = gameModule.legalMoves(state, seat);
      const result = gameModule.applyMove(state, seat, moves[rng.int(moves.length)]!);
      for (const e of result.events) types.add(e.type);
      state = result.state;
    }
    expect(types.has('dealEnd')).toBe(true);
  });
});
