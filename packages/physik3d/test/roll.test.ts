import { describe, expect, it } from 'vitest';
import { ROLL_HZ, rollAt, rollRun, rollWorld, turnCos, turnSin, type RollVec, type RollWorldSpec } from '../src/rollLight';

/** Ebenes Viereck aus zwei Dreiecken. */
const viereck = (a: RollVec, b: RollVec, c: RollVec, d: RollVec): number[] => [...a, ...b, ...c, ...a, ...c, ...d];
const spec = (points: number[], material: number[], extra: Partial<Pick<RollWorldSpec, 'movers' | 'cup'>> = {}): RollWorldSpec => ({
  radius: 0.1,
  outY: -5,
  mesh: { points, material },
  materials: [{ bounce: 0.2, drag: 0.5, dragSpeed: 0.2 }, { bounce: 0.7, drag: 0, dragSpeed: 0 }],
  ...extra,
});
const boden = viereck([-10, 0, -10], [-10, 0, 10], [10, 0, 10], [10, 0, -10]);
const wand = viereck([2, 0, -10], [2, 1, -10], [2, 1, 10], [2, 0, 10]);

describe('rollender Ball', () => {
  it('rollt auf der Ebene aus und bleibt liegen', () => {
    const lauf = rollRun(rollWorld(spec(boden, [0, 0])), [0, 0.1, 0], [1.5, 0, 0]);
    expect(lauf.end).toBe('rest');
    expect(lauf.stop[0]).toBeGreaterThan(0.8);
    expect(lauf.stop[1]).toBeCloseTo(0.1, 2);
    expect(Math.abs(lauf.stop[2])).toBeLessThan(1e-6);
  });

  it('prallt an der Bande zurück und meldet den Stoß', () => {
    const lauf = rollRun(rollWorld(spec([...boden, ...wand], [0, 0, 1, 1])), [0, 0.1, 0], [4, 0, 0]);
    const stoss = lauf.hits.find((h) => h.material === 1)!;
    expect(stoss.speed).toBeGreaterThan(2);
    expect(lauf.stop[0]).toBeLessThan(1.9);
  });

  it('rechnet zweimal Zahl für Zahl dasselbe und tunnelt auch schnell nicht durch die Wand', () => {
    const w = () => rollWorld(spec([...boden, ...wand], [0, 0, 1, 1]));
    const [a, b] = [rollRun(w(), [0, 0.1, 0], [30, 0, 3]), rollRun(w(), [0, 0.1, 0], [30, 0, 3])];
    expect([...a.path]).toEqual([...b.path]);
    expect(Math.max(...[...a.path].filter((_, i) => i % 3 === 0))).toBeLessThan(2);
  });

  it('spielt den Weg an jeder Zeit ab', () => {
    const lauf = rollRun(rollWorld(spec(boden, [0, 0])), [0, 0.1, 0], [1.5, 0, 0]);
    expect(rollAt(lauf, 0)[0]).toBeCloseTo(0, 5);
    expect(rollAt(lauf, lauf.ticks / ROLL_HZ + 5)[0]).toBeCloseTo(lauf.stop[0], 5);
  });

  it('dreht ohne Math.sin, genau genug für Windmühlen', () => {
    for (let i = 0; i <= 64; i += 1) {
      expect(turnSin(i / 64)).toBeCloseTo(Math.sin((i / 32) * Math.PI), 3);
      expect(turnCos(i / 64)).toBeCloseTo(Math.cos((i / 32) * Math.PI), 3);
    }
  });
});
