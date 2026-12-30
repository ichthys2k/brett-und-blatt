import { describe, expect, it } from 'vitest';
import { BUMMEL_RADIUS, bummelSchritt, bummelStart } from '../src/bummel';

describe('Bummeln der Questgeber', () => {
  const zufall = () => {
    let n = 0;
    return () => ((n += 0.37) % 1);
  };
  it('bleibt im Umkreis und kommt heim, wenn man näher kommt', () => {
    const b = bummelStart(10, 10);
    const z = zufall();
    let weitest = 0;
    for (let i = 0; i < 2000; i++) {
      bummelSchritt(b, [10, 10], 20, 0.05, () => true, z);
      weitest = Math.max(weitest, Math.hypot(b.x - 10, b.z - 10));
    }
    expect(weitest).toBeGreaterThan(0.9);
    expect(weitest).toBeLessThanOrEqual(BUMMEL_RADIUS + 0.01);
    for (let i = 0; i < 100; i++) bummelSchritt(b, [10, 10], 5, 0.05, () => true, z);
    expect(Math.hypot(b.x - 10, b.z - 10)).toBeLessThan(0.1);
  });
  it('geht nirgendwohin, wo es nicht frei ist', () => {
    const b = bummelStart(0, 0);
    const z = zufall();
    for (let i = 0; i < 500; i++) bummelSchritt(b, [0, 0], 20, 0.05, () => false, z);
    expect([b.x, b.z]).toEqual([0, 0]);
  });
});
