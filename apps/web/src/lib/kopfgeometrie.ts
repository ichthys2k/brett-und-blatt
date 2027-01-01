/* Kopfgeometrie: ein Käfer auf den Kanten eines Quaders, Würfel zählen, Gebäude nach Ansichten finden. */
import type { Rng } from '@brett-und-blatt/engine';
import { MAX_HEIGHT, randomBuilding, sameView, VIEWS, viewOf, type Heights } from './ansichten';

/** Ecken A bis H: x nach rechts, y nach oben, z nach hinten. */
export const CORNERS: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 0, 1],
  [0, 0, 1],
  [0, 1, 0],
  [1, 1, 0],
  [1, 1, 1],
  [0, 1, 1],
];
export const CORNER_NAMES = 'ABCDEFGH';
const WORDS = [
  ['nach links', 'nach rechts'],
  ['nach unten', 'nach oben'],
  ['nach vorne', 'nach hinten'],
] as const;

export interface Walk {
  start: number;
  steps: string[];
  end: number;
}

/** Weg über `length` Kanten, nie sofort wieder zurück. */
export function randomWalk(rng: Rng, length: number): Walk {
  const start = rng.int(CORNERS.length);
  const at = [...CORNERS[start]!] as [number, number, number];
  const steps: string[] = [];
  let last = -1;
  for (let i = 0; i < length; i++) {
    const axis = rng.pick([0, 1, 2].filter((a) => a !== last));
    at[axis] = 1 - at[axis]!;
    steps.push(WORDS[axis]![at[axis]!]!);
    last = axis;
  }
  return { start, steps, end: CORNERS.findIndex((c) => c.every((v, k) => v === at[k])) };
}

export const cubeCount = (h: Heights): number => h.flat().reduce((a, b) => a + b, 0);

/** So viele Würfel fehlen zum kleinsten Quader, der das Gebäude ganz enthält. */
export const missingForCuboid = (h: Heights): number => h.length * h[0]!.length * Math.max(...h.flat()) - cubeCount(h);

const threeViews = (h: Heights) => (['oben', 'vorne', 'rechts'] as const).map((v) => viewOf(h, v));
export const sameViews = (a: Heights, b: Heights): boolean => {
  const other = threeViews(b);
  return threeViews(a).every((v, i) => sameView(v, other[i]!));
};

/** Ein Gebäude und drei andere, die sich in mindestens einer der drei Ansichten unterscheiden. */
export function pickTask(rng: Rng, cols: number, rows: number): { target: Heights; options: Heights[] } {
  const target = randomBuilding(rng, cols, rows);
  const options = [target];
  for (let tries = 0; options.length < 4; tries++) {
    // Möglichst ähnlich: ein Turm eine Stufe höher oder niedriger. Gibt das nicht genug her, ein anderes Gebäude.
    const near = tries < 40 ? target.map((row) => [...row]) : randomBuilding(rng, cols, rows);
    const z = rng.int(rows);
    const x = rng.int(cols);
    near[z]![x] = Math.max(0, Math.min(MAX_HEIGHT, near[z]![x]! + (rng.chance(0.5) ? 1 : -1)));
    if (options.every((o) => !sameViews(o, near)) && cubeCount(near) > 0) options.push(near);
  }
  return { target, options: rng.shuffle(options) };
}

export const VIEW_LABELS = VIEWS.slice(0, 3);
