import type { BotDefinition } from '@brett-und-blatt/engine';
import { BUILDING, BUILDINGS, defaultRecipe } from '@brett-und-blatt/fabrik';
import { puzzleOf, WIDTH } from './puzzles';
import { MAX_BUILD_MOVES, moveValue, simulate, type BeltRow, type TinkerMove, type TinkerState } from './rules';

/** Baut die Musterlösung Zug für Zug und räumt vorher weg, was nicht dazugehört. Zugleich der Tipp. */
export function nextSolutionMove(view: TinkerState): TinkerMove {
  if (view.run?.solved) return { type: 'finish' };
  const fallback: TinkerMove = view.run ? { type: 'finish' } : { type: 'run' };
  if (view.moves >= MAX_BUILD_MOVES) return fallback;
  // Ein eigener Bau, der schon reicht, bleibt stehen, auch wenn er von der Musterlösung abweicht.
  if (!view.run && simulate(view).solved) return fallback;
  const { fixed, solution } = puzzleOf(view.puzzle);
  const lanes = new Map<number, number>();
  const buildings = new Map<string, number>();
  for (const move of solution) {
    if (move.type === 'belt') for (const c of move.cells) lanes.set(c.at * 2 + (c.bridge ? 1 : 0), moveValue(c));
    if (move.type === 'place') {
      const type = BUILDING[move.part];
      buildings.set(`${type},${move.at},${move.recipe ?? defaultRecipe(type)},${move.filter ?? -1}`, type);
    }
  }
  for (const [, type, at, recipe, filter] of view.buildings.slice(fixed.length)) {
    if (buildings.has(`${type},${at},${recipe},${filter}`)) continue;
    const { width, height } = BUILDINGS[type]!;
    return { type: 'remove', cells: Array.from({ length: width * height }, (_, i) => at + Math.floor(i / width) * WIDTH + (i % width)) };
  }
  const wrong = view.belts.find(([lane, value]: BeltRow) => lanes.get(lane) !== value);
  if (wrong) return { type: 'remove', cells: [wrong[0] >> 1] };
  const built = new Map(view.belts);
  const missing = solution.find((move) =>
    move.type === 'belt'
      ? move.cells.some((c) => built.get(c.at * 2 + (c.bridge ? 1 : 0)) !== moveValue(c))
      : move.type === 'place' && !view.buildings.some(([, type, at]) => type === BUILDING[move.part] && at === move.at));
  return missing ?? fallback;
}

export const solutionBot: BotDefinition<TinkerState, TinkerMove> = {
  id: 'tinker-workshop',
  name: 'Werkmeister',
  levels: ['easy', 'medium', 'hard'],
  chooseMove: ({ view }) => nextSolutionMove(view),
};
