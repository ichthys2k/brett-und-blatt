import { describe, expect, it } from 'vitest';

import { SNOWBALL, aimFromPull, launchThrow, simulateThrow, stepThrow, throwableContractChecks, type Vec3 } from '../src/light';

const ORIGIN: Vec3 = [0, 1.4, 0];
/** Ein stehendes und ein hin- und herfahrendes Ziel. */
const targetsAt = (steps: number) => [
  { id: 'schneemann', spheres: [{ x: 0, y: 0.8, z: -7, r: 0.6 }] },
  { id: 'schlitten', spheres: [{ x: Math.sin(steps / 60) * 2, y: 0.5, z: -10, r: 0.5 }] },
];

describe('Wurf-Baustein', () => {
  for (const check of throwableContractChecks(SNOWBALL, targetsAt, ORIGIN)) it(check.name, check.run);

  it('wirft nach vorn und fällt auf den Boden', () => {
    const r = simulateThrow(ORIGIN, { yaw: 0, pitch: 0.5, power: 0.6 }, SNOWBALL, () => [])!;
    expect(r.ball.phase).toBe('landed');
    expect(r.ball.z).toBeLessThan(-3);
    expect(r.ball.y).toBeCloseTo(SNOWBALL.radius, 5);
  });

  it('geht ohne eigene Untergrenze nie unter die Waagerechte, mit `minPitch` genau bis dorthin', () => {
    for (const pitch of [-0.01, -0.7, -5, NaN, -Infinity]) {
      expect(launchThrow(ORIGIN, { yaw: 0, pitch, power: 1 }, SNOWBALL)).toEqual(launchThrow(ORIGIN, { yaw: 0, pitch: 0, power: 1 }, SNOWBALL));
      expect(launchThrow(ORIGIN, { yaw: 0, pitch, power: 1 })!.vy).toBe(0);
    }
    const open = { ...SNOWBALL, minPitch: -1 };
    expect(launchThrow(ORIGIN, { yaw: 0, pitch: -0.7, power: 1 }, open)!.vy).toBeCloseTo(Math.sin(-0.7) * SNOWBALL.maxSpeed);
    expect(launchThrow(ORIGIN, { yaw: 0, pitch: -5, power: 1 }, open)!.vy).toBeCloseTo(Math.sin(-1) * SNOWBALL.maxSpeed);
    // Ein unbrauchbarer Wert wirft waagerecht, nicht vor die Füße.
    expect(launchThrow(ORIGIN, { yaw: 0, pitch: NaN, power: 1 }, open)!.vy).toBe(0);
  });

  it('lenkt mit positivem Gierwinkel nach rechts', () => {
    const r = simulateThrow(ORIGIN, { yaw: 0.4, pitch: 0.5, power: 0.6 }, SNOWBALL, () => [])!;
    expect(r.ball.x).toBeGreaterThan(1);
  });

  it('meldet einen Treffer ohne Schaden: nur Kennung, Ball endet', () => {
    const b = launchThrow([0, 1.4, 0], { yaw: 0, pitch: 0, power: 1 }, SNOWBALL)!;
    const target = [{ id: 'ziel', spheres: [{ x: 0, y: 1.4, z: -3, r: 0.5 }] }];
    let n = 0;
    while (b.phase === 'flying' && n++ < 2000) stepThrow(b, SNOWBALL, () => target);
    expect(b.phase).toBe('hit');
    expect(b.hitId).toBe('ziel');
  });

  it('liest die Schleuder-Geste', () => {
    expect(aimFromPull(0, 10, 100)).toBeNull();
    const straight = aimFromPull(0, 100, 100)!;
    expect(straight.yaw).toBeCloseTo(0);
    expect(straight.power).toBe(1);
    expect(aimFromPull(-40, 80, 100)!.yaw).toBeGreaterThan(0);
    expect(aimFromPull(40, 80, 100)!.yaw).toBeLessThan(0);
    expect(aimFromPull(Number.NaN, 80, 100)).toBeNull();
  });
});
