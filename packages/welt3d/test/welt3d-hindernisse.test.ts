import { describe, expect, it } from 'vitest';
import { pistonDirection, pistonHit, pistonZ, sweeperAngle, sweeperHit, tileState, type Piston, type Sweeper } from '../src/light';

const SW: Sweeper = { id: 's', x: 0, z: 0, bottom: 0, height: 0.7, length: 4, thickness: 0.5, periodMs: 4000, offsetMs: 0, dir: 1, color: '#fff' };
const PI: Piston = { id: 'p', x: 10, y: 0.8, z0: 0, half: [1, 0.8, 1], amplitude: 4, periodMs: 4000, offsetMs: 0, color: '#fff' };

describe('Hindernisse als Funktion der Serverzeit (#2047)', () => {
  it('rechnen dieselbe Lage zur selben Zeit, auch in der Wiederholung', () => {
    for (const t of [0, 1234, 98_765, 5_000_000]) {
      expect(sweeperAngle(SW, t)).toBe(sweeperAngle(SW, t));
      expect(pistonZ(PI, t)).toBe(pistonZ(PI, t));
    }
    expect(sweeperAngle(SW, 4000)).toBeCloseTo(sweeperAngle(SW, 0), 9);
    expect(sweeperAngle({ ...SW, dir: -1 }, 1000)).toBeCloseTo(-sweeperAngle(SW, 1000), 9);
  });

  it('Drehbalken trifft auf Balkenhöhe, nicht darüber und nicht außerhalb', () => {
    // Zeit 0: Winkel 0, Balken liegt entlang +x.
    expect(sweeperHit(SW, 0, [1.5, 0, 0])).not.toBeNull();
    expect(sweeperHit(SW, 0, [1.5, 0.8, 0])).toBeNull();
    expect(sweeperHit(SW, 0, [1.5, 0, 3])).toBeNull();
    const hit = sweeperHit(SW, 0, [1.5, 0, 0])!;
    expect(Math.hypot(hit.dir[0], hit.dir[1])).toBeCloseTo(1, 6);
    expect(hit.strength).toBeGreaterThan(0);
    expect(hit.by).toBe('s');
  });

  it('Klopfer trifft nur dort, wo er gerade ist, und stößt in Fahrtrichtung', () => {
    // Zeit 0: z = 0, bewegt sich in +z.
    expect(pistonZ(PI, 0)).toBeCloseTo(0, 9);
    expect(pistonDirection(PI, 0)).toBe(1);
    expect(pistonHit(PI, 0, [10, 0, 0])?.dir).toEqual([0, 1]);
    expect(pistonHit(PI, 0, [10, 0, 3])).toBeNull();
    expect(pistonHit(PI, 0, [14, 0, 0])).toBeNull();
  });

  it('Platten wechseln im Takt zwischen fest, Warnung und weg', () => {
    const tile = { periodMs: 4000, offsetMs: 0, duty: 0.6 };
    expect(tileState(tile, 0)).toBe('solid');
    expect(tileState(tile, 1800)).toBe('warn');
    expect(tileState(tile, 2600)).toBe('gone');
  });
});
