import { describe, expect, it } from 'vitest';
import { stepDiscDrop } from '../src/polish';

describe('Vier-in-einer-Reihe Fallphysik (P6, #1460)', () => {
  it('fällt mit Schwerkraft auf die Zielhöhe, prallt ab und kommt zur Ruhe', () => {
    let s = { y: 0.35, vy: 0, bounces: 0, settled: false };
    let hits = 0;
    for (let i = 0; i < 120; i++) {
      const res = stepDiscDrop(s, 0.05, 1 / 60);
      s = res.next;
      if (res.hit) hits += 1;
      if (s.settled) break;
    }
    expect(s.settled).toBe(true);
    expect(s.y).toBeCloseTo(0.05, 4);
    expect(s.bounces).toBeGreaterThanOrEqual(2);
    expect(hits).toBe(1);
  });
});
