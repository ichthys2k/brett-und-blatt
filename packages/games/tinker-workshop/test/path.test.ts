import { describe, expect, it } from 'vitest';
import {
  cellAt, createRunSite, dragPath, extendPath, gameModule, placeAt, planBelt, shortestPath, simulate, type TinkerMove, type TinkerState,
} from '../src';

const start = (puzzle = 'split-and-cross'): TinkerState => gameModule.setup(1, { puzzle }, 'test');
const apply = (state: TinkerState, move: TinkerMove | null): TinkerState => gameModule.applyMove(state, 0, move!).state;
/** Weg entlang von Ecken. */
const via = (...corners: [number, number][]): number[] => {
  let path: readonly number[] = [cellAt(...corners[0]!)];
  for (const [x, y] of corners) path = dragPath(path, x + 0.5, y + 0.5);
  return [...path];
};
const draw = (state: TinkerState, ...corners: [number, number][]): TinkerState => {
  const plan = planBelt(state, via(...corners));
  expect(plan.reason).toBeNull();
  return apply(state, plan.move);
};
const part = (state: TinkerState, x: number, y: number): string | undefined => {
  const site = createRunSite(state);
  return site.buildings.get(site.owner[cellAt(x, y)]!)?.type.key;
};

describe('Weg zur Bahn', () => {
  it('von der Quelle zum Ziel, die Enden in den Gebäuden zählen nicht mit', () => {
    const plan = planBelt(start('first-belt'), via([1, 1], [5, 1], [5, 4], [2, 4], [2, 8], [7, 8]));
    expect(plan.reason).toBeNull();
    expect(plan.move!.cells[0]).toEqual({ at: cellAt(2, 1), dir: 0 });
    expect(plan.move!.cells.at(-1)).toEqual({ at: cellAt(5, 8), dir: 0 });
    expect(simulate(apply(start('first-belt'), plan.move)).solved).toBe(true);
  });

  it('am Hindernis bleibt der gültige Teil stehen, mit Grund', () => {
    const plan = planBelt(start('first-belt'), via([1, 1], [2, 1], [2, 5]));
    expect(plan).toMatchObject({ valid: 3, reason: 'Hier kann nichts gebaut werden.' });
    expect(plan.move!.cells.map((c) => c.at)).toEqual([cellAt(2, 1), cellAt(2, 2)]);
  });

  it('Kreuzen baut eine Brücke, aber nicht über eine Kurve oder der Länge nach', () => {
    const state = draw(start(), [2, 3], [5, 3], [5, 6]);
    const plan = planBelt(state, via([3, 2], [3, 5]));
    expect(plan.move!.cells[1]).toEqual({ at: cellAt(3, 3), dir: 1, bridge: true });
    const curve = planBelt(state, via([5, 2], [5, 4]));
    expect(curve.reason).toMatch(/Brücke/);
    expect(planBelt(state, via([4, 4], [6, 4])).reason).toBeNull();
    const corner = planBelt(state, via([4, 2], [4, 3], [5, 3]));
    expect(corner.valid).toBe(1);
  });

  it('mitten auf einer Bahn anfangen setzt eine Weiche, dort enden eine Zusammenführung, in einem Zug', () => {
    const line = draw(start(), [1, 3], [5, 3]);
    const split = draw(line, [3, 3], [3, 6]);
    expect(part(split, 3, 3)).toBe('splitter');
    const both = draw(split, [3, 5], [1, 5], [1, 7]);
    expect(both.moves).toBe(3);
    const joined = draw(line, [2, 5], [2, 3]);
    expect(part(joined, 2, 3)).toBe('merger');
    const back = apply(joined, { type: 'undo' });
    expect({ belts: back.belts, buildings: back.buildings }).toEqual({ belts: line.belts, buildings: line.buildings });
  });

  it('ohne Teile dafür, am Bahnanfang und am Ziel gibt es einen Grund', () => {
    const plain = draw(start('first-belt'), [2, 1], [5, 1]);
    expect(planBelt(plain, via([3, 1], [3, 2])).reason).toMatch(/Weiche/);
    expect(planBelt(start(), [cellAt(6, 8), cellAt(5, 8)]).reason).toMatch(/Ziel/);
    const fromSource = draw(start(), [1, 1], [1, 5]);
    expect(planBelt(fromSource, via([1, 2], [3, 2])).reason).toMatch(/davor und danach/);
    expect(planBelt(start(), via([3, 1], [6, 1], [6, 1])).reason).toMatch(/Quelle/);
  });

  it('am losen Ende geht die Bahn weiter und biegt ab', () => {
    const state = draw(draw(start(), [3, 3], [4, 3]), [4, 3], [4, 6]);
    expect(createRunSite(state).strands.size).toBe(1);
  });

  it('jeder gemeldete Zug ist erlaubt, auch bei wilden Wegen', () => {
    let seed = 5;
    const random = (n: number): number => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;
    let built = 0;
    for (let round = 0; round < 60; round++) {
      let state = start();
      for (let i = 0; i < 25; i++) {
        let path: readonly number[] = [random(80)];
        for (let k = 0; k < 3; k++) path = dragPath(path, random(80) / 10, random(100) / 10);
        const plan = planBelt(state, path);
        expect(plan.valid).toBeLessThanOrEqual(path.length);
        if (!plan.move) continue;
        expect(gameModule.isLegal!(state, 0, plan.move)).toBe(true);
        // Der gültige Teil ergibt für sich denselben Zug.
        expect(planBelt(state, path.slice(0, plan.valid))).toEqual({ ...plan, reason: null });
        state = apply(state, plan.move);
        built++;
      }
    }
    expect(built).toBeGreaterThan(200);
  });
});

describe('Ziehen und Tippen', () => {
  it('Zurückziehen nimmt Felder weg, kleine Zacken zählen nicht', () => {
    const path = via([2, 3], [5, 3]);
    expect(dragPath(path, 3.5, 3.5)).toEqual(via([2, 3], [3, 3]));
    expect(dragPath(path, 5.5, 4.2)).toEqual(path);
    expect(dragPath(path, 5.5, 4.4)).toEqual([...path, cellAt(5, 4)]);
    expect(extendPath(path, cellAt(2, 3))).toEqual([cellAt(2, 3)]);
    expect(dragPath(path, 99, 3.5).at(-1)).toBe(cellAt(7, 3));
  });

  it('der vorgeschlagene Weg ist kurz und umgeht Hindernisse', () => {
    const state = start('first-belt');
    const path = shortestPath(state, cellAt(0, 0), cellAt(7, 9))!;
    const plan = planBelt(state, path);
    expect(plan.reason).toBeNull();
    expect(plan.move!.cells).toHaveLength(17);
    expect(planBelt(state, shortestPath(state, cellAt(0, 0), cellAt(0, 3))!).reason).toBe('Hier kann nichts gebaut werden.');
    expect(shortestPath(state, cellAt(0, 0), cellAt(1, 1))).toBeNull();
  });

  it('der vorgeschlagene Weg kreuzt mit einer Brücke', () => {
    const state = draw(start(), [0, 3], [7, 3]);
    const plan = planBelt(state, shortestPath(state, cellAt(3, 2), cellAt(3, 6))!);
    expect(plan.reason).toBeNull();
    expect(plan.move!.cells.filter((c) => c.bridge)).toHaveLength(1);
  });

  it('ein Teil findet am Rand und neben Gebäuden seinen Platz und ersetzt als Weiche ein Bahnfeld', () => {
    expect(placeAt(start(), 'sawmill', cellAt(7, 7))?.at).toBe(cellAt(6, 6));
    expect(placeAt(start(), 'sawmill', cellAt(0, 0))).toBeNull();
    const line = draw(start(), [1, 3], [5, 3]);
    const state = apply(line, placeAt(line, 'splitter', cellAt(3, 3)));
    expect(part(state, 3, 3)).toBe('splitter');
    expect(apply(state, { type: 'undo' }).belts).toEqual(line.belts);
  });
});
