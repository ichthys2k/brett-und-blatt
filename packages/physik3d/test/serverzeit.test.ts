import { describe, expect, it } from 'vitest';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';
import { FIXED_STEP, sampleMovingPlatform, type WorldPlatformSpec } from '../src/characterLight';
import { movementLimitsFor, phaseAt, platformPositionAt, rotatingBarAngle } from '../src/timeLight';
import { DEFAULT_CHARACTER_CONFIG } from '../src/characterLight';

/* Hindernisse als Funktion der gemeinsamen Zeit (#1764, M5). */
const PLATFORM: WorldPlatformSpec = { id: 'p', size: [3, 0.4, 3], start: [0, 1, 0], end: [8, 1, 0], speed: 2, phase: 0.1 };

describe('Serverzeit-Hindernisse (physik3d)', () => {
  it('Phase und Drehbalken sind periodisch und ohne Eigenzustand', () => {
    expect(phaseAt(12_345, 3000, 500)).toBeCloseTo(phaseAt(12_345 + 3000 * 7, 3000, 500), 6);
    expect(rotatingBarAngle(750, 3000)).toBeCloseTo(Math.PI / 2, 9);
  });

  it('platformPositionAt entspricht sampleMovingPlatform in Sekunden', () => {
    expect(platformPositionAt(PLATFORM, 3500)).toEqual(sampleMovingPlatform(PLATFORM, 3.5));
  });

  it('die Simulation fährt Plattformen nach der übergebenen Zeit, unabhängig von der Eigenzeit', async () => {
    const a = await WorldPhysicsSimulation.create({ spawn: [20, 5, 20], platforms: [PLATFORM] });
    const b = await WorldPhysicsSimulation.create({ spawn: [20, 5, 20], platforms: [PLATFORM] });
    const idle = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, sprintHeld: false };
    // A läuft seit 10 s, B erst seit 1 s – beide bekommen dieselbe gemeinsame Zeit.
    for (let i = 0; i < 600; i += 1) a.step(idle, FIXED_STEP);
    for (let i = 0; i < 60; i += 1) b.step(idle, FIXED_STEP);
    const shared = 1_700_000_000.37;
    const ra = a.step(idle, FIXED_STEP, [], shared);
    const rb = b.step(idle, FIXED_STEP, [], shared);
    const expected = sampleMovingPlatform(PLATFORM, shared);
    expect(ra.platformPositions.get('p')).toEqual(expected);
    expect(rb.platformPositions.get('p')).toEqual(expected);
    a.dispose();
    b.dispose();
  });

  it('auf einer Plattform läuft die Figur so schnell wie auf festem Boden, ob sie steht oder fährt', async () => {
    const breit: WorldPlatformSpec = { id: 'breit', size: [20, 0.4, 8], start: [0, -0.2, 0], end: [20, -0.2, 0], speed: 2.6, pauseSec: 2 };
    for (const startSec of [0, 2.5]) {
      const sim = await WorldPhysicsSimulation.create({ spawn: [sampleMovingPlatform(breit, startSec)[0], 0.1, 0], platforms: [breit] });
      const idle = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, sprintHeld: false };
      const relAt = (i: number, moveX: number) => {
        const r = sim.step({ ...idle, moveX }, FIXED_STEP, [], startSec + i * FIXED_STEP);
        return r.state.pos[0] - r.platformPositions.get('breit')![0];
      };
      let rel = 0;
      for (let i = 0; i < 30; i += 1) rel = relAt(i, 0);
      const before = rel;
      for (let i = 30; i < 60; i += 1) rel = relAt(i, 1);
      // 0,5 s Gehen mit 4,2 m/s, abzüglich Anlauf.
      expect(rel - before, `ab ${startSec} s`).toBeGreaterThan(1.3);
      sim.dispose();
    }
  });

  it('Tempo-Grenzen: Hecht, Sprungfeder und Fall bestimmen die Höchstwerte', () => {
    const lim = movementLimitsFor(DEFAULT_CHARACTER_CONFIG, { bounceSpeed: 14, conveyorSpeed: 2 });
    expect(lim.maxHorizontalSpeed).toBe(12); // Hecht 10 + Band 2
    expect(lim.maxUpSpeed).toBeCloseTo(14 * DEFAULT_CHARACTER_CONFIG.bounceHeldFactor, 6);
    expect(lim.maxDownSpeed).toBe(DEFAULT_CHARACTER_CONFIG.maxFallSpeed);
  });
});
