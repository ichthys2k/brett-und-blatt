import { describe, expect, it } from 'vitest';
import { beatClipRate, beatMs, beatPhase, nextBeatMs } from '../src';

describe('Tänze im Takt', () => {
  it('beatClipRate: ein Durchlauf dauert genau takt Schläge, geklemmt und NaN-sicher', () => {
    expect(beatMs(120)).toBe(500);
    expect(beatClipRate(2000, 120, 4)).toBe(1);
    expect(beatClipRate(2000, 240, 4)).toBe(2);
    expect(beatClipRate(1000, 60, 4)).toBe(0.5);
    expect(beatClipRate(2000, 600, 4)).toBe(2);
    expect(beatClipRate(2000, 30, 4)).toBe(0.5);
    for (const bad of [NaN, 0, -5, Infinity]) {
      expect(beatClipRate(bad, 120, 4)).toBe(1);
      expect(beatClipRate(2000, bad, 4)).toBe(1);
      expect(beatClipRate(2000, 120, bad)).toBe(1);
    }
  });

  it('beatPhase: 0 bis 1 im Schlag', () => {
    expect(beatPhase(1000, 1000, 120)).toBe(0);
    expect(beatPhase(1250, 1000, 120)).toBeCloseTo(0.5);
    expect(beatPhase(1500, 1000, 120)).toBeCloseTo(0);
    expect(beatPhase(500, 1000, 120)).toBe(0);
    expect(beatPhase(NaN, 0, 120)).toBe(0);
    expect(beatPhase(100, 0, 0)).toBe(0);
    for (let t = 0; t < 3000; t += 37) {
      const p = beatPhase(t, 0, 97);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThan(1);
    }
  });

  it('nextBeatMs: nächster Schlag auf dem Raster', () => {
    expect(nextBeatMs(1000, 1000, 120)).toBe(1000);
    expect(nextBeatMs(1001, 1000, 120)).toBe(1500);
    expect(nextBeatMs(1500, 1000, 120)).toBe(1500);
    expect(nextBeatMs(200, 1000, 120)).toBe(1000);
    expect(nextBeatMs(700, 1000, 0)).toBe(700);
  });
});
