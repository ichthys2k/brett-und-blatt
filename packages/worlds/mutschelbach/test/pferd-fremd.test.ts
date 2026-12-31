import { describe, expect, it } from 'vitest';
import { poseFlagsToAction } from '@brett-und-blatt/welt3d/light';
import { fremdesPferd, istPferdPose, PFERD_FLAGS } from '../src/pferd/fremd';
import { isValidMutschelEvent } from '../src/sozial';

describe('Pferde der anderen', () => {
  it('erkennt den Ritt an der Pose und verwechselt ihn nicht mit Greif oder Jubel', () => {
    expect(istPferdPose(PFERD_FLAGS)).toBe(true);
    expect(istPferdPose(PFERD_FLAGS | 1 | 2 | 32)).toBe(true);
    for (const flags of [0, 8, 64, 64 | 128, 128 | 2 | 64]) expect(istPferdPose(flags)).toBe(false);
    expect(poseFlagsToAction(PFERD_FLAGS)).toBe('sitzen');
  });

  it('nimmt nur Fell und Sattel aus den Listen vom richtigen Absender', () => {
    expect(isValidMutschelEvent({ type: 'pferd', by: 'a', f: 4, s: 3 }, 'a')).toBe(true);
    expect(isValidMutschelEvent({ type: 'pferd', by: 'a', f: 4, s: 3 }, 'b')).toBe(false);
    for (const [f, s] of [[5, 0], [0, 4], [-1, 0], [1.5, 0], ['1', 0]]) expect(isValidMutschelEvent({ type: 'pferd', by: 'a', f, s }, 'a')).toBe(false);
  });

  it('läuft mit und neigt sich am Hang', () => {
    const pose = { pos: [0, 0, 0] as const, vel: [0, 0, 7] as const, yaw: 0, grounded: true };
    const p = fremdesPferd(undefined, pose, (_x, z) => z * 0.3, 0.1);
    expect(p.v).toBe(7);
    expect(p.takt).toBeGreaterThan(0);
    expect(p.neigung).toBeGreaterThan(0);
    expect(fremdesPferd(p, pose, () => 0, 0.1)).toBe(p);
  });
});
