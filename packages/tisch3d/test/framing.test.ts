import { describe, expect, it } from 'vitest';
import { fitView, type FitView } from '../src/framing';
import type { Vec3 } from '../src/layout';

const view: FitView = { polar: 0.9, fov: 40, aspect: 2, lookY: 0.02, insets: { top: 0.1, bottom: 0.25, side: 0.05 } };
const board: Vec3[] = [
  [-0.2, 0, -0.2],
  [0.2, 0, -0.2],
  [-0.2, 0, 0.2],
  [0.2, 0, 0.2],
];

/** Lage im Bild (−1 … 1) zur Gegenprobe. */
function ndc([x, y, z]: Vec3, radius: number, lookZ: number, v: FitView): [number, number] {
  const t = Math.tan((v.fov * Math.PI) / 360);
  const py = y - v.lookY;
  const pz = z - lookZ;
  const depth = radius - (py * Math.cos(v.polar) + pz * Math.sin(v.polar));
  return [x / (depth * t * v.aspect), (py * Math.sin(v.polar) - pz * Math.cos(v.polar)) / (depth * t)];
}

describe('Bildausschnitt nach Inhalt', () => {
  it('hält alle Punkte im freien Feld und füllt es aus', () => {
    const fit = fitView(board, view)!;
    const at = board.map((p) => ndc(p, fit.radius, fit.lookZ, view));
    for (const [x, y] of at) {
      expect(Math.abs(x)).toBeLessThanOrEqual(0.9 + 1e-6);
      expect(y).toBeLessThanOrEqual(0.8 + 1e-6);
      expect(y).toBeGreaterThanOrEqual(-0.5 - 1e-6);
    }
    expect(Math.max(...at.map(([, y]) => y))).toBeGreaterThan(0.75);
    expect(Math.min(...at.map(([, y]) => y))).toBeLessThan(-0.45);
  });

  it('rückt für mehr Inhalt weiter weg', () => {
    const wide = board.map(([x, y, z]) => [x * 2, y, z * 2] as Vec3);
    expect(fitView(wide, view)!.radius).toBeGreaterThan(fitView(board, view)!.radius);
  });

  it('gibt ohne Punkte nichts vor', () => expect(fitView([], view)).toBeNull());
});
