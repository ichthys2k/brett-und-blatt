import { describe, expect, it } from 'vitest';
import { danceRate, figureClipMs } from '../src/lib/danceRateCalc';

describe('danceRate', () => {
  it('bleibt ohne Tempo oder Takt bei 1', () => {
    expect(danceRate(2000, undefined, 4)).toBe(1);
    expect(danceRate(2000, 120, undefined)).toBe(1);
  });
  it('rechnet aus Tempo und Takt', () => {
    // 4 Schläge bei 120 bpm = 2000 ms: Clip von 2000 ms läuft normal, von 4000 ms doppelt so schnell.
    expect(danceRate(2000, 120, 4)).toBeCloseTo(1);
    expect(danceRate(4000, 120, 4)).toBe(2);
    expect(danceRate(2000, 60, 4)).toBe(0.5);
  });
  it('kennt die Länge der Tanz-Clips', () => {
    expect(figureClipMs('tanzen_1')).toBeGreaterThan(0);
    expect(figureClipMs('gibt-es-nicht')).toBe(0);
  });
});
