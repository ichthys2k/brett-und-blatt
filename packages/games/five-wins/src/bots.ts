/**
 * Der Standard-Bot: bewertet jede mögliche Fünferreihe (ein Fenster von fünf Feldern ohne fremdes Plättchen).
 * leicht: oft Zufall; mittel: bester Zug und Abwehr einer drohenden Fünf; schwer: rechnet die Antwort mit.
 */
import { stateFor, type BotDefinition, type SeatId } from '@brett-und-blatt/engine';
import { DIRECTIONS, key, lineThrough, movesFor, tilesAfter, WIN_LENGTH, type FiveWinsMove, type FiveWinsState, type Tile } from './rules';

const WEIGHT = [0, 1, 8, 50, 400, 100_000];

function score(tiles: readonly Tile[], seat: SeatId): number {
  const at = new Map(tiles.map((t) => [key(t.x, t.y), t.seat]));
  const seen = new Set<string>();
  let sum = 0;
  for (const t of tiles) {
    if (t.seat !== seat) continue;
    DIRECTIONS.forEach(([dx, dy], d) => {
      for (let shift = 0; shift < WIN_LENGTH; shift++) {
        const x = t.x - shift * dx;
        const y = t.y - shift * dy;
        const id = `${x},${y},${d}`;
        if (seen.has(id)) continue;
        seen.add(id);
        let own = 0;
        for (let i = 0; i < WIN_LENGTH; i++) {
          const owner = at.get(key(x + i * dx, y + i * dy));
          if (owner === seat) own++;
          else if (owner !== undefined) return;
        }
        sum += WEIGHT[own]!;
      }
    });
  }
  return sum;
}

/** Bewertung aus Sicht von `seat`: eigene Chancen minus die stärksten fremden. */
export function evaluate(state: FiveWinsState, seat: SeatId): number {
  const others = state.supply.map((_, s) => (s === seat ? -Infinity : score(state.tiles, s)));
  return score(state.tiles, seat) - 0.9 * Math.max(...others);
}

const wins = (state: FiveWinsState, seat: SeatId, move: FiveWinsMove): boolean => lineThrough(tilesAfter(state, seat, move), seat, move.x, move.y) !== null;

function after(state: FiveWinsState, seat: SeatId, move: FiveWinsMove): FiveWinsState {
  return { ...state, tiles: tilesAfter(state, seat, move), supply: state.supply.map((n, s) => (s === seat && move.type === 'place' ? n - 1 : n)) };
}

export const fiveWinsBot: BotDefinition<FiveWinsState, FiveWinsMove> = {
  id: 'five-wins',
  name: 'Fünferpanda',
  levels: ['easy', 'medium', 'hard'],
  chooseMove(ctx) {
    const state = stateFor(ctx);
    const seat = ctx.seat;
    const moves = movesFor(state, seat);
    const win = moves.find((m) => wins(state, seat, m));
    if (win && (ctx.level !== 'easy' || ctx.rng.chance(0.8))) return win;
    if (ctx.level === 'easy' && ctx.rng.chance(0.4)) return ctx.rng.pick(moves);

    // Gleich gute Züge entscheidet der Zufall.
    const ranked = ctx.rng
      .shuffle(moves)
      .map((move) => {
        const next = after(state, seat, move);
        return { move, next, value: evaluate(next, seat) };
      })
      .sort((a, b) => b.value - a.value);
    if (ctx.level === 'easy') return ranked[0]!.move;

    const follower = (seat + 1) % state.supply.length;
    const started = ctx.now();
    let best = ranked[0]!;
    let bestValue = -Infinity;
    for (const candidate of ranked.slice(0, ctx.level === 'hard' ? 40 : 15)) {
      const replies = movesFor(candidate.next, follower);
      let value = candidate.value;
      if (replies.some((reply) => wins(candidate.next, follower, reply))) value -= 1_000_000;
      else if (ctx.level === 'hard' && replies.length > 0) value = Math.min(...replies.map((reply) => evaluate(after(candidate.next, follower, reply), seat)));
      if (value > bestValue) {
        best = candidate;
        bestValue = value;
      }
      if (ctx.now() - started > ctx.timeBudgetMs) break;
    }
    return best.move;
  },
};
