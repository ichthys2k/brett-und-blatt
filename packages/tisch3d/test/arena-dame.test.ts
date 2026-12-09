import { describe, expect, it } from 'vitest';
import { flickerIntensity } from '../src/arenas';
import { getFigureModel } from '../src/figures/catalog';

describe('3D-Dame-Arena „Brezelbach bei Abendlicht“ (#1482)', () => {
  it('moduliert Laternen-Flackern sanft um die Grundhelligkeit', () => {
    const samples = Array.from({ length: 40 }, (_, i) => flickerIntensity(0.85, i * 0.25, 1.2));
    expect(Math.min(...samples)).toBeGreaterThan(0.7);
    expect(Math.max(...samples)).toBeLessThan(1.0);
    expect(new Set(samples.map((n) => n.toFixed(3))).size).toBeGreaterThan(10);
  });

  it('stellt alle vier 3D-Arena-Requisiten ungefärbt im Figurenkatalog bereit', () => {
    for (const key of ['arena.laterne', 'arena.fass', 'arena.rabe', 'arena.pfeiler']) {
      const spec = getFigureModel(key);
      expect(spec, key).not.toBeNull();
      expect(spec!.tintable).toBe(false);
      expect(spec!.sizeKb).toBeLessThanOrEqual(150);
    }
  });
});
