import { attachPositions, canonicalNet, cellsToRects, cuboidNet, foldNet, oppositeFace, Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { collect, CUBE_NET_LIST, EMPTY_PROGRESS, missingCubeTask, missingCuboidTask, NO_CUBE_NETS, repairTask } from '../src/lib/faltAufgaben';

const DIMS: [number, number, number][] = [
  [1, 2, 3],
  [2, 2, 3],
  [4, 1, 2],
  [3, 3, 3],
];

describe('Netze falten', () => {
  it('erkennt genau die elf Würfelnetze', () => {
    for (const net of CUBE_NET_LIST) expect(foldNet(cellsToRects(net)).closed).toBe(true);
    for (const net of NO_CUBE_NETS) expect(foldNet(cellsToRects(net)).closed).toBe(false);
    expect(new Set(CUBE_NET_LIST.map(canonicalNet)).size).toBe(11);
  });

  it('findet unter allen Sechslingen genau 11 Netze und unter den Fünflingen 8 offene Schachteln', () => {
    const grow = (size: number) => {
      let shapes = new Map<string, [number, number][]>([['0,0', [[0, 0]]]]);
      for (let n = 1; n < size; n++) {
        const next = new Map<string, [number, number][]>();
        for (const shape of shapes.values())
          for (const [x, y] of shape)
            for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as [number, number][]) {
              if (shape.some((c) => c[0] === a && c[1] === b)) continue;
              const bigger: [number, number][] = [...shape, [a, b]];
              next.set(canonicalNet(bigger), bigger);
            }
        shapes = next;
      }
      return [...shapes.values()];
    };
    expect(grow(6).filter((s) => foldNet(cellsToRects(s)).closed)).toHaveLength(11);
    expect(grow(5).filter((s) => foldNet(cellsToRects(s)).openBox)).toHaveLength(8);
  });

  it('kennt die gegenüberliegende Fläche', () => {
    const cross = foldNet(cellsToRects([[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3]]));
    expect(oppositeFace(cross, 0)).toBe(4);
    expect(oppositeFace(cross, 1)).toBe(3);
  });

  it('streckt jedes Würfelnetz zu einem Quadernetz', () => {
    for (const net of CUBE_NET_LIST) for (const dims of DIMS) expect(foldNet(cuboidNet(net, dims)).closed).toBe(true);
  });
});

describe('Aufgaben der Faltwerkstatt', () => {
  const rngs = Array.from({ length: 60 }, (_, i) => `falt-${i}`);

  it('sind alle lösbar', () => {
    for (const seed of rngs) {
      for (const level of ['leicht', 'schwer'] as const) {
        const cuboid = missingCuboidTask(Rng.fromSeed(seed), level);
        expect(attachPositions(cuboid.faces, cuboid.dims).some((spot) => foldNet([...cuboid.faces, spot]).closed)).toBe(true);
        const repair = repairTask(Rng.fromSeed(seed), level);
        expect(foldNet(repair).closed).toBe(false);
        const fixable = repair.some((face, i) => {
          const rest = repair.filter((_, j) => j !== i);
          return attachPositions(rest, [face.w, face.h]).some((spot) => foldNet([...rest, spot]).closed);
        });
        expect(fixable).toBe(true);
      }
      const one = missingCubeTask(Rng.fromSeed(seed), 1);
      expect(attachPositions(one, [1, 1]).some((spot) => foldNet([...one, spot]).closed)).toBe(true);
      const two = missingCubeTask(Rng.fromSeed(seed), 2);
      expect(attachPositions(two, [1, 1]).some((a) => attachPositions([...two, a], [1, 1]).some((b) => foldNet([...two, a, b]).closed))).toBe(true);
    }
  });

  it('sammelt gedrehte Netze nur einmal', () => {
    const first = collect(EMPTY_PROGRESS, cellsToRects(CUBE_NET_LIST[0]!));
    expect(first.fresh).toBe(true);
    expect(collect(first.progress, cellsToRects(CUBE_NET_LIST[0]!.map(([x, y]) => [y, x] as [number, number]))).fresh).toBe(false);
  });
});
