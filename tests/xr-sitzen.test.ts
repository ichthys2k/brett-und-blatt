/** VR-Taverne T3 (#910): Sitzplätze, Blickrichtung, Augenhöhe, Platzwahl am Spieltisch. */
import { describe, expect, it } from 'vitest';
import { EYE_ABOVE_SEAT, fixedSeats, gameSeatAction, gameSeats, nearestSeat, seatedView, yawTowards } from '../apps/xr/src/seating';
import { SEAT_VIEW } from '../apps/xr/src/locomotion';
import { FIRE_POSITION, GAME_TABLE, ROOM, SIDE_TABLES, insideRoom } from '../apps/xr/src/world';

/** Blickrichtung (x, z) zu einer Kamera-Drehung. */
const dir = (yaw: number) => [-Math.sin(yaw), -Math.cos(yaw)] as const;
const angleTo = (yaw: number, from: readonly number[], to: readonly number[]) => {
  const [dx, dz] = dir(yaw);
  const tx = to[0]! - from[0]!;
  const tz = to[2]! - from[2]!;
  return Math.acos((dx * tx + dz * tz) / Math.hypot(tx, tz));
};

describe('Sitzen (T3)', () => {
  const seats = fixedSeats();

  it('alle Stühle, Hocker, Sessel und Bankplätze, eindeutig und im Raum', () => {
    const chairs = SIDE_TABLES.reduce((n, t) => n + t.chairs.length, 0);
    expect(seats.filter((s) => s.kind === 'stuhl' || s.kind === 'hocker')).toHaveLength(chairs);
    expect(seats.filter((s) => s.kind === 'sessel')).toHaveLength(2);
    expect(seats.filter((s) => s.kind === 'bank')).toHaveLength(4);
    expect(new Set(seats.map((s) => s.id)).size).toBe(seats.length);
    for (const s of seats) expect(insideRoom(s.at, 0.15), s.id).toBe(true);
  });

  it('am Tisch schaut man zur Tischmitte, im Sessel zum Feuer', () => {
    for (const s of seats.filter((x) => x.kind === 'stuhl' || x.kind === 'hocker')) {
      const t = SIDE_TABLES.find((x) => Math.hypot(x.center[0] - s.at[0], x.center[2] - s.at[2]) < 1)!;
      expect(angleTo(s.yaw, s.at, t.center), s.id).toBeLessThan(0.01);
    }
    for (const s of seats.filter((x) => x.kind === 'sessel')) expect(angleTo(s.yaw, s.at, FIRE_POSITION), s.id).toBeLessThan(0.01);
  });

  it('auf der Bank schaut man in den Raum, nicht an die Wand', () => {
    for (const s of seats.filter((x) => x.kind === 'bank')) {
      const [dx, dz] = dir(s.yaw);
      const ahead = [s.at[0] + dx * 1, 0, s.at[2] + dz * 1];
      expect(Math.abs(ahead[0]!) < Math.abs(s.at[0]) || Math.abs(ahead[2]!) < Math.abs(s.at[2]), s.id).toBe(true);
      expect(insideRoom(ahead as [number, number, number])).toBe(true);
    }
  });

  it('Augenhöhe im Sitzen, am eigenen Platz wie bisher', () => {
    const stuhl = seats.find((s) => s.kind === 'stuhl')!;
    const v = seatedView(stuhl);
    expect(v.eye).toBeCloseTo(stuhl.height + EYE_ABOVE_SEAT, 9);
    expect(v.eye).toBeGreaterThan(1.1);
    expect(v.eye).toBeLessThan(1.4);
    expect(seatedView(stuhl, true)).toEqual({ x: SEAT_VIEW.x, z: SEAT_VIEW.z, eye: SEAT_VIEW.eye, yaw: SEAT_VIEW.yaw, pitch: SEAT_VIEW.pitch });
  });

  it('Plätze am Spieltisch schauen zur Tischmitte und tragen ihren Index', () => {
    const g = gameSeats([
      { index: 1, angle: Math.PI / 2 },
      { index: 2, angle: Math.PI },
    ]);
    expect(g.map((s) => s.gameSeat)).toEqual([1, 2]);
    for (const s of g) expect(angleTo(s.yaw, s.at, GAME_TABLE.center)).toBeLessThan(0.01);
    expect(yawTowards([0, 0, 1], [0, 0, 0])).toBeCloseTo(0, 9);
  });

  it('nächster Platz nur in Reichweite', () => {
    const s = seats[0]!;
    expect(nearestSeat(seats, s.at[0] + 0.1, s.at[2])?.id).toBe(s.id);
    expect(nearestSeat(seats, 0, ROOM.halfZ - 0.3)).toBeNull();
  });

  it('Klick auf einen Platz am Spieltisch', () => {
    expect(gameSeatAction(2, 2, false, true)).toBe('home');
    expect(gameSeatAction(1, 0, true, true)).toBe('locked');
    expect(gameSeatAction(1, 0, false, false)).toBe('taken');
    expect(gameSeatAction(1, -1, true, false)).toBe('take');
    expect(gameSeatAction(1, 0, true, false)).toBe('switch');
  });
});
