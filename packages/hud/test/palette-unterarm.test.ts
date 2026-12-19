import { describe, expect, it } from 'vitest';
import { FOREARM_HOVER, forearmPanelFrame } from '../src/light';

type V = readonly [number, number, number];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.hypot(...a);

describe('Palette am Unterarm', () => {
  const head: V = [0, 1.7, 0];

  it('Achsen stehen senkrecht aufeinander und haben Länge 1', () => {
    const f = forearmPanelFrame({ elbow: [0.3, 1.15, -0.1], wrist: [0.15, 1.3, -0.4] }, head);
    for (const a of [f.x, f.y, f.z]) expect(len(a)).toBeCloseTo(1, 6);
    expect(dot(f.x, f.y)).toBeCloseTo(0, 6);
    expect(dot(f.x, f.z)).toBeCloseTo(0, 6);
    expect(dot(f.y, f.z)).toBeCloseTo(0, 6);
  });

  it('liest sich aus Sicht des Kopfes von links nach rechts, egal welche Hand', () => {
    const left = forearmPanelFrame({ elbow: [-0.1, 1.2, -0.1], wrist: [0.1, 1.2, -0.4] }, head);
    const right = forearmPanelFrame({ elbow: [0.1, 1.2, -0.1], wrist: [-0.1, 1.2, -0.4] }, head);
    // Blick nach -z: rechts ist +x.
    expect(left.x[0]).toBeGreaterThan(0);
    expect(right.x[0]).toBeGreaterThan(0);
  });

  it('schwebt über dem Arm zum Kopf hin und folgt dem Arm', () => {
    const a = forearmPanelFrame({ elbow: [0.3, 1.2, -0.1], wrist: [0.1, 1.25, -0.4] }, head);
    const toHead: V = [head[0] - a.position[0], head[1] - a.position[1], head[2] - a.position[2]];
    expect(dot(a.z, toHead)).toBeGreaterThan(0);
    const shifted = forearmPanelFrame({ elbow: [0.3, 1.0, -0.1], wrist: [0.1, 1.05, -0.4] }, head);
    expect(a.position[1] - shifted.position[1]).toBeGreaterThan(0.15);
    expect(FOREARM_HOVER).toBeLessThan(0.1);
  });

  it('bleibt bei entartetem Arm endlich', () => {
    const f = forearmPanelFrame({ elbow: [0, 1.2, 0], wrist: [0, 1.2, 0] }, head);
    for (const v of [...f.position, ...f.x, ...f.y, ...f.z]) expect(Number.isFinite(v)).toBe(true);
  });
});
