import { resolveOptions, Rng, type SeatId } from '@brett-und-blatt/engine';
import { FIGURES, FIGURE_LINES } from '@brett-und-blatt/ui';
import { describe, expect, test } from 'vitest';
import { gameModule, isLegal, STAMMTISCH_STYLES, type PokerMove, type PokerState } from '../src';

/**
 * Figuren des Märchenstammtischs (#1069, F1): Jede Figur ist ein eigener Bot mit Spielstil. Er macht nur erlaubte
 * Züge, und die Stile unterscheiden sich messbar (der Bluffer setzt öfter als der Vorsichtige).
 */
function sampleStates(count: number): { state: PokerState; seat: SeatId }[] {
  const out: { state: PokerState; seat: SeatId }[] = [];
  const rng = Rng.fromSeed('stammtisch-proben');
  for (let game = 0; out.length < count && game < 200; game++) {
    let state = gameModule.setup(4, resolveOptions(gameModule, {}), `spiel-${game}`);
    for (let step = 0; step < 60 && out.length < count; step++) {
      if (gameModule.result(state)) break;
      const seat = gameModule.currentPlayers(state)[0];
      if (typeof seat !== 'number') break;
      out.push({ state, seat });
      const moves = gameModule.legalMoves(state, seat);
      const move = moves[rng.int(moves.length)]!;
      state = gameModule.applyMove(state, seat, move).state;
    }
  }
  return out;
}

describe('Märchenstammtisch – Figuren-Bots', () => {
  const figures = Object.keys(STAMMTISCH_STYLES);
  const bots = figures.map((figure) => gameModule.bots.find((b) => b.id === `mst-${figure}`)!);
  const samples = sampleStates(150);

  test('jede Figur ist als Bot wählbar', () => {
    expect(bots.every((bot) => bot && bot.selectable)).toBe(true);
    expect(figures).toEqual(['muenchhausen', 'rotkaeppchen', 'wolf', 'rumpelstilzchen', 'schulz', 'seehas', 'eulenspiegel', 'frauholle', 'kater', 'mephisto', 'faust']);
  });

  test('Namen und Zeilen der Oberfläche passen zu den Bots', () => {
    for (const bot of bots) {
      const figure = bot.id.slice(4);
      expect(FIGURES[figure]?.name, bot.id).toBe(bot.name);
      expect(FIGURE_LINES[figure], bot.id).toBeDefined();
    }
  });

  test('jede Figur macht nur erlaubte Züge', () => {
    for (const bot of bots) {
      for (const [i, { state, seat }] of samples.entries()) {
        const view = gameModule.playerView(state, seat);
        const move = bot.chooseMove({ module: gameModule, view, seat, level: i % 2 ? 'easy' : 'medium', rng: Rng.fromSeed(`${bot.id}-${i}`), timeBudgetMs: 50, now: () => 0 }) as PokerMove;
        expect(isLegal(view, seat, move)).toBe(true);
      }
    }
  });

  test('Münchhausen setzt öfter als Herr Schulz', () => {
    const aggressive = (id: string) =>
      samples.filter(({ state, seat }, i) => {
        const bot = gameModule.bots.find((b) => b.id === id)!;
        const move = bot.chooseMove({ module: gameModule, view: gameModule.playerView(state, seat), seat, level: 'medium', rng: Rng.fromSeed(`vergleich-${i}`), timeBudgetMs: 50, now: () => 0 }) as PokerMove;
        return move.type === 'bet' || move.type === 'raise' || move.type === 'allIn';
      }).length;
    expect(aggressive('mst-muenchhausen')).toBeGreaterThan(aggressive('mst-schulz'));
  });
});

describe('Märchenstammtisch – Handstärke für Marotten (F3)', () => {
  test('liegt zwischen 0 und 1 und unterscheidet starke von schwachen Starthänden', async () => {
    const { handStrength } = await import('../src/bots');
    const state = gameModule.setup(3, resolveOptions(gameModule, {}), 'staerke');
    const seat = gameModule.currentPlayers(state)[0] as SeatId;
    const view = gameModule.playerView(state, seat);
    const value = handStrength(view, seat, Rng.fromSeed('x'));
    expect(value).not.toBeNull();
    expect(value!).toBeGreaterThanOrEqual(0);
    expect(value!).toBeLessThanOrEqual(1);
    const me = view.seats[seat]!;
    const aces = { ...view, seats: view.seats.map((s) => (s.seat === seat ? { ...me, holeCards: ['S1.1', 'H1.1'] as typeof me.holeCards } : s)) };
    const trash = { ...view, seats: view.seats.map((s) => (s.seat === seat ? { ...me, holeCards: ['S2.1', 'H7.1'] as typeof me.holeCards } : s)) };
    expect(handStrength(aces, seat, Rng.fromSeed('x'))!).toBeGreaterThan(0.9);
    expect(handStrength(trash, seat, Rng.fromSeed('x'))!).toBeLessThan(0.2);
  });
});
