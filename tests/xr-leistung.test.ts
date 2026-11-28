/** VR-Taverne T0 (#907): Richtwerte und Rechnung der Leistungsmessung. */
import { describe, expect, it } from 'vitest';
import { FrameMeter, PERF_BUDGET, budgetWarnings, perfLines, perView } from '../apps/xr/src/perf';

describe('Leistungsmessung (T0)', () => {
  it('Richtwerte für die Quest 3', () => {
    expect(PERF_BUDGET.fps).toBe(72);
    expect(PERF_BUDGET.frameMs).toBeCloseTo(13.89, 2);
    expect(PERF_BUDGET.triangles).toBe(150_000);
    expect(PERF_BUDGET.calls).toBe(100);
    expect(PERF_BUDGET.lights).toBe(4);
  });

  it('zählt 72 Bilder je Sekunde und das längste Bild', () => {
    const m = new FrameMeter();
    let t = 0;
    for (let i = 0; i < 200; i += 1) {
      t += i === 150 ? 40 : 1000 / 72;
      m.tick(t);
    }
    expect(m.fps).toBeGreaterThan(65);
    expect(m.fps).toBeLessThan(73);
    expect(m.worstMs).toBeCloseTo(40, 5);
  });

  it('vergisst alte Bilder außerhalb des Fensters', () => {
    const m = new FrameMeter(1000);
    for (let t = 0; t <= 1000; t += 10) m.tick(t);
    for (let t = 1000; t <= 3000; t += 50) m.tick(t);
    expect(m.fps).toBeCloseTo(20, 0);
  });

  it('meldet nur, was über den Richtwerten liegt', () => {
    const ok = { fps: 71, worstMs: 15, triangles: 90_000, calls: 80, lights: 4 };
    expect(budgetWarnings(ok)).toEqual([]);
    expect(budgetWarnings({ ...ok, fps: 50, triangles: 200_000, calls: 150, lights: 6 })).toHaveLength(4);
    expect(budgetWarnings({ ...ok, fps: 0 })).toEqual([]);
  });

  it('Schild: drei Zeilen, Hinweis bei Überschreitung', () => {
    expect(perfLines({ fps: 72, worstMs: 14, triangles: 12_345, calls: 40, lights: 3 })[2]).toBe('✓ im Rahmen');
    expect(perfLines({ fps: 72, worstMs: 14, triangles: 12_345, calls: 400, lights: 3 })[2]).toMatch(/^⚠ 400 Zeichenaufrufe/);
  });

  it('in der Brille gelten Dreiecke und Aufrufe je Auge', () => {
    expect(perView({ triangles: 50_000, calls: 112 }, 2)).toEqual({ triangles: 25_000, calls: 56 });
    expect(perView({ triangles: 50_000, calls: 112 }, 1)).toEqual({ triangles: 50_000, calls: 112 });
    expect(perView({ triangles: 10, calls: 3 }, 0)).toEqual({ triangles: 10, calls: 3 });
    expect(perfLines({ fps: 72, worstMs: 14, triangles: 1000, calls: 56, views: 2, lights: 4 })[1]).toContain('56 Aufrufe je Auge');
  });
});
