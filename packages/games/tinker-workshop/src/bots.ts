import type { BotDefinition } from '@brett-und-blatt/engine';
import { BUILDING, BUILDINGS } from '@brett-und-blatt/fabrik';
import { puzzleOf, WIDTH } from './puzzles';
import { applyMove, MAX_BUILD_MOVES, moveValue, setup, simulate, type BuildMove, type TinkerMove, type TinkerState } from './rules';

const cellsOf = (state: TinkerState): Set<string> =>
  new Set([...state.belts.map(([lane, value]) => `${lane}:${value}`), ...state.buildings.map(([, type, at, recipe, filter]) => `${type}@${at}:${recipe}:${filter}`)]);

const targets = new Map<string, { state: TinkerState; moves: readonly BuildMove[] }[]>();

/** Die fertigen Bauten der Musterlösungen. */
function targetsOf(puzzleId: string): { state: TinkerState; moves: readonly BuildMove[] }[] {
  let list = targets.get(puzzleId);
  if (!list) {
    list = puzzleOf(puzzleId).solutions.map((moves) => ({ moves, state: moves.reduce((s: TinkerState, move) => applyMove(s, 0, move).state, setup(puzzleId)) }));
    targets.set(puzzleId, list);
  }
  return list;
}

/**
 * Baut eine Musterlösung Zug für Zug und räumt vorher weg, was nicht dazugehört. Zugleich der Tipp.
 * Genommen wird die, die dem eigenen Bau am nächsten ist, sonst die einfache.
 */
export function nextSolutionMove(view: TinkerState): TinkerMove {
  if (view.run?.solved) return { type: 'finish' };
  const fallback: TinkerMove = view.run ? { type: 'finish' } : { type: 'run' };
  if (view.moves >= MAX_BUILD_MOVES) return fallback;
  // Ein eigener Bau, der schon reicht, bleibt stehen, auch wenn er von den Musterlösungen abweicht.
  if (!view.run && simulate(view).solved) return fallback;
  const own = cellsOf(view);
  const fit = (state: TinkerState): number => {
    const want = cellsOf(state);
    return [...own].reduce((sum, key) => sum + (want.has(key) ? 1 : -1), 0);
  };
  const goal = targetsOf(view.puzzle).reduce((best, next) => (fit(next.state) > fit(best.state) ? next : best));
  const want = cellsOf(goal.state);
  const { fixed: { length: fixed }, start } = puzzleOf(view.puzzle);
  for (const [, type, at, recipe, filter] of view.buildings.slice(fixed)) {
    if (want.has(`${type}@${at}:${recipe}:${filter}`)) continue;
    const { width, height } = BUILDINGS[type]!;
    return { type: 'remove', cells: Array.from({ length: width * height }, (_, i) => at + Math.floor(i / width) * WIDTH + (i % width)) };
  }
  const wrong = view.belts.find(([lane, value]) => !want.has(`${lane}:${value}`));
  if (wrong) return { type: 'remove', cells: [wrong[0] >> 1] };
  const has = new Set(view.buildings.map(([, type, at]) => `${type}@${at}`));
  for (const move of goal.moves) {
    if (move.type === 'place') {
      if (!has.has(`${BUILDING[move.part]}@${move.at}`)) return move;
    } else if (move.type === 'belt') {
      // Nur was noch fehlt: Felder, an deren Stelle schon die Weiche steht, gehören nicht mehr dazu.
      const cells = move.cells.filter((c) => {
        const key = `${c.at * 2 + (c.bridge ? 1 : 0)}:${moveValue(c)}`;
        return want.has(key) && !own.has(key);
      });
      const routers = (move.routers ?? []).filter((r) => !has.has(`${BUILDING[r.part]}@${r.at}`));
      if (cells.length > 0) return { type: 'belt', cells, ...(routers.length > 0 ? { routers } : {}) };
    }
  }
  // Abgerissene Teile des halbfertigen Bretts, die in keinem Zug der Lösung stecken.
  const rest = (start ?? [])
    .flatMap((move) => (move.type === 'belt' ? move.cells : []))
    .filter((c) => want.has(`${c.at * 2}:${moveValue(c)}`) && !own.has(`${c.at * 2}:${moveValue(c)}`));
  return rest.length > 0 ? { type: 'belt', cells: rest } : fallback;
}

export const solutionBot: BotDefinition<TinkerState, TinkerMove> = {
  id: 'tinker-workshop',
  name: 'Werkmeister',
  levels: ['easy', 'medium', 'hard'],
  chooseMove: ({ view }) => nextSolutionMove(view),
};
