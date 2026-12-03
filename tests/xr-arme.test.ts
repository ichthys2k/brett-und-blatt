/** Arme zum Gestikulieren in der Brille: Schulter und Ellbogen. */
import { describe, expect, it } from 'vitest';
import { MIN_SEGMENT, elbowFor, shoulderFromHead, type V3 } from '../apps/xr/src/arm-rig';

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('Arme', () => {
  it('Schultern liegen unter dem Kopf, links und rechts, und drehen mit dem Rumpf', () => {
    const left = shoulderFromHead([0, 1.6, 0], 0, -1);
    const right = shoulderFromHead([0, 1.6, 0], 0, 1);
    expect(left[0]).toBeLessThan(0);
    expect(right[0]).toBeGreaterThan(0);
    expect(left[1]).toBeLessThan(1.6);
    // Umgedreht (Blick nach +z) liegt die rechte Schulter bei −x.
    expect(shoulderFromHead([0, 1.6, 0], Math.PI, 1)[0]).toBeLessThan(0);
  });

  it('angewinkelt knickt der Ellbogen nach unten, ausgestreckt reicht der Arm bis zur Hand', () => {
    const s: V3 = [0.17, 1.36, 0];
    const near: V3 = [0.2, 1.36, -0.3];
    const elbow = elbowFor(s, near, 0, 1);
    expect(elbow[1]).toBeLessThan(1.36);
    expect(dist(s, elbow)).toBeCloseTo(MIN_SEGMENT);
    expect(dist(elbow, near)).toBeCloseTo(MIN_SEGMENT);
    const far: V3 = [0.17, 2.4, 0];
    const stretched = elbowFor(s, far, 0, 1);
    expect(dist(s, stretched) + dist(stretched, far)).toBeLessThan(dist(s, far) * 1.1);
    for (const hand of [s, [0.17, 0.5, 0] as V3, far]) expect(elbowFor(s, hand, 0, 1).every(Number.isFinite)).toBe(true);
  });
});
