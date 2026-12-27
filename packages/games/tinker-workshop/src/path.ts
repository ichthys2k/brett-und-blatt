/** Vom Fingerweg zum Bauzug auf dem Brett. Gerechnet wird in `@brett-und-blatt/fabrik/plan`, gemeinsam mit dem Echazwerk. */
import { BUILDING, BUILDINGS, type BuildingKey } from '@brett-und-blatt/fabrik';
import * as plan from '@brett-und-blatt/fabrik/plan';
import { HEIGHT, puzzleOf, WIDTH } from './puzzles';
import { createRunSite, tryMove, type BuildMove, type TinkerState } from './rules';

export { extendPath, feedOf } from '@brett-und-blatt/fabrik/plan';

type BeltMove = Extract<BuildMove, { type: 'belt' }>;
export interface BeltPlan {
  /** Zug für den gültigen Teil des Wegs, null wenn es nichts zu bauen gibt. */
  move: BeltMove | null;
  /** So viele Felder des Wegs sind gültig. */
  valid: number;
  /** Warum der Rest nicht geht, null wenn der ganze Weg passt. */
  reason: string | null;
}

const moveOf = ({ cells, routers }: plan.BeltParts): BeltMove => ({ type: 'belt', cells, ...(routers.length > 0 ? { routers } : {}) });

/** Der Zug zum Weg. Geht nicht alles, bleibt der gültige Teil samt Grund. */
export function planBelt(state: TinkerState, path: readonly number[]): BeltPlan {
  const { parts } = puzzleOf(state.puzzle);
  const { belt, valid, reason } = plan.planBelt(createRunSite(state), {
    allowed: (part) => parts.includes(part),
    build: (belt) => {
      const after = tryMove(state, 0, moveOf(belt));
      return after && createRunSite(after.state);
    },
  }, path);
  return { move: belt && moveOf(belt), valid, reason };
}

/** Führt den Weg dem Finger nach, siehe `dragPath` im Kern. */
export const dragPath = (path: readonly number[], x: number, y: number): readonly number[] => plan.dragPath(path, x, y, WIDTH, HEIGHT);

export const shortestPath = (state: TinkerState, from: number, to: number): number[] | null => plan.shortestPath(createRunSite(state), from, to);

/** Zug, der ein Teil so setzt, dass es das angetippte Feld bedeckt, oder null. */
export function placeAt(state: TinkerState, part: BuildingKey, cell: number, filter?: number): Extract<BuildMove, { type: 'place' }> | null {
  const { width, height } = BUILDINGS[BUILDING[part]]!;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((cell % WIDTH) < x || Math.floor(cell / WIDTH) < y) continue;
      const move = { type: 'place', part, at: cell - y * WIDTH - x, ...(filter === undefined ? {} : { filter }) } as const;
      if (tryMove(state, 0, move)) return move;
    }
  }
  return null;
}
