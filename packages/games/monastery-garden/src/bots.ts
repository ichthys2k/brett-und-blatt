import { stateFor, type BotDefinition, type SeatId } from '@brett-und-blatt/engine';
import { crossResult, type HybridId } from '@brett-und-blatt/hof';
import {
  CELLS,
  ORDER_FIRST,
  ORDER_LATER,
  applyMove,
  finalScore,
  growsNow,
  legalMoves,
  neighbors,
  ruleOf,
  willHarvest,
  type Cell,
  type GardenMove,
  type GardenState,
} from './rules';

/**
 * Bots des Klostergartens: Novize (leicht), Gärtner (mittel), Meistergärtner (schwer).
 *
 * - Novize: legt meist etwas, das gerade anwächst, an eine passende Stelle; manchmal einfach irgendwohin.
 * - Gärtner: bewertet jeden Zug nach den Punkten, die er sofort bringt, plus der Ernte, die noch kommt.
 * - Meistergärtner: dazu Platz für spätere Kreuzungen, halbe Aufträge und freie Felder am Brunnen.
 */

const tileOf = (garden: readonly Cell[], cell: number) => {
  const t = garden[cell];
  return t && t !== 'well' ? t : null;
};

/** Ernte, die im Garten noch kommt. */
function pendingHarvest(garden: readonly Cell[]): number {
  let sum = 0;
  for (const c of garden) if (c && c !== 'well' && willHarvest(c)) sum += ruleOf(c.plant).yield;
  return sum;
}

/** Freie Felder, auf die später noch eine Kreuzung passt. */
function crossSpots(state: GardenState, garden: readonly Cell[]): number {
  let spots = 0;
  for (let cell = 0; cell < CELLS; cell++) {
    if (garden[cell] !== null) continue;
    const around = neighbors(cell).map((n) => tileOf(garden, n)).filter((t) => t !== null && t.grown);
    let found = false;
    for (let i = 0; i < around.length && !found; i++) {
      for (let j = i + 1; j < around.length && !found; j++) {
        const h = crossResult(around[i]!.plant, around[j]!.plant);
        if (h && (state.hybrids[h.id as HybridId] ?? 0) > 0) found = true;
      }
    }
    if (found) spots++;
  }
  return spots;
}

/** Offene Aufträge, die der Platz noch holen kann (grobe Schätzung des Werts). */
function openOrders(state: GardenState, seat: SeatId): number {
  return state.orders.filter((o) => !(state.claims[o] ?? []).includes(seat)).reduce((a, o) => a + ((state.claims[o] ?? []).length === 0 ? ORDER_FIRST : ORDER_LATER), 0);
}

function value(state: GardenState, seat: SeatId, deep: boolean): number {
  const garden = state.gardens[seat]!;
  let v = finalScore(state, seat).total + pendingHarvest(garden);
  if (deep && !state.finished) {
    const seasonsLeft = 2 - state.season;
    const canCross = (state.crossed[seat] ? 0 : 1) + seasonsLeft;
    v += Math.min(crossSpots(state, garden), canCross) * 2.5;
    v += openOrders(state, seat) * 0.05;
  }
  return v;
}

function score(state: GardenState, seat: SeatId, move: GardenMove, deep: boolean): number {
  const next = applyMove(state, seat, move).state;
  let v = value(next, seat, deep);
  if (next.turn === seat && !next.finished && move.type === 'cross') {
    // Nach dem Kreuzen wird noch gelegt: den besten Legezug dazurechnen.
    let best = -Infinity;
    for (const m of legalMoves(next, seat)) if (m.type === 'place') best = Math.max(best, value(applyMove(next, seat, m).state, seat, deep));
    v = Math.max(v, best);
  }
  return v;
}

export const gardenBot: BotDefinition<GardenState, GardenMove> = {
  id: 'monastery-garden',
  name: 'Klostergärtner',
  levels: ['easy', 'medium', 'hard'],
  chooseMove(ctx) {
    const state = stateFor(ctx);
    const moves = legalMoves(state, ctx.seat);
    if (moves.length === 1) return moves[0]!;
    if (ctx.level === 'easy') {
      const growing = moves.filter((m) => m.type === 'place' && growsNow(m.plant, state.season));
      if (ctx.rng.chance(0.35)) return ctx.rng.pick(growing.length > 0 ? growing : moves);
    }
    const deep = ctx.level === 'hard';
    let best: GardenMove = moves[0]!;
    let bestScore = -Infinity;
    for (const move of moves) {
      const s = score(state, ctx.seat, move, deep) + ctx.rng.next() * (ctx.level === 'easy' ? 2 : 0.01);
      if (s > bestScore) {
        bestScore = s;
        best = move;
      }
    }
    return best;
  },
};
