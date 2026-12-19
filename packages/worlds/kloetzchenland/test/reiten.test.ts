import { DEFAULT_WORLD_MOVEMENT_LIMITS, WorldMotionTracker } from '@brett-und-blatt/online';
import { WORLD_POSE_FLAG_RIDE, WORLD_POSE_FLAG_SIT, WORLD_POSE_FLAGS_MASK, decodeWorldPose, encodeWorldPose, poseFlagsToAction } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import {
  DISMOUNT_DISTANCE,
  MOUNT_REACH,
  REITPROFILE,
  RIDE_ALREADY,
  RIDE_NOT_TAME,
  RIDE_NOT_YOURS,
  RIDE_TOO_FAR,
  RIDE_TOO_SMALL,
  animalUnderRider,
  canRideKind,
  dismountPosition,
  isRidingFlags,
  rideMotionConfig,
  ridePoseFlags,
  rideSpeedLimits,
  rideText,
  riderPosition,
  stillRiding,
  tryMount,
} from '../src/reiten';
import { ANIMAL_KINDS } from '../src/tiere';
import { ANIMAL_NAMES, EMPTY_TAME_STATE, type TameState } from '../src/zaehmen';

const state = (kind: string, owner = 'mia'): TameState => ({
  fed: {},
  tamed: { t0_0_0: { kind, owner, follow: true, name: 3, at: [1, 10, 1] } },
});

describe('Reiten (Welten-Ausbau 3.G)', () => {
  it('nur große vorhandene Tiere sind Reittiere', () => {
    for (const k of Object.keys(REITPROFILE)) expect(ANIMAL_KINDS).toContain(k);
    expect(canRideKind('kuh')).toBe(true);
    expect(canRideKind('hase')).toBe(false);
    expect(canRideKind('toString')).toBe(false);
  });

  it('Aufsteigen nur auf das eigene zahme Tier in Reichweite', () => {
    const near = [1, 10, 1] as const;
    expect(tryMount(state('kuh'), null, 't0_0_0', 'mia', [2, 10, 1], near)).toEqual({ ok: true, riding: { animal: 't0_0_0', kind: 'kuh' } });
    expect(tryMount(state('kuh'), null, 't0_0_0', 'ben', [2, 10, 1], near)).toEqual({ ok: false, reason: RIDE_NOT_YOURS });
    expect(tryMount(EMPTY_TAME_STATE, null, 't0_0_0', 'mia', [2, 10, 1], near)).toEqual({ ok: false, reason: RIDE_NOT_TAME });
    expect(tryMount(undefined, null, 't0_0_0', 'mia', [2, 10, 1], near)).toEqual({ ok: false, reason: RIDE_NOT_TAME });
    expect(tryMount(state('hase'), null, 't0_0_0', 'mia', [2, 10, 1], near)).toEqual({ ok: false, reason: RIDE_TOO_SMALL });
    expect(tryMount(state('kuh'), null, 't0_0_0', 'mia', [1 + MOUNT_REACH + 0.1, 10, 1], near)).toEqual({ ok: false, reason: RIDE_TOO_FAR });
    expect(tryMount(state('kuh'), { animal: 'x', kind: 'kuh' }, 't0_0_0', 'mia', [2, 10, 1], near)).toEqual({ ok: false, reason: RIDE_ALREADY });
  });

  it('Absteigen still, wenn das Tier freigelassen oder umgesetzt wurde', () => {
    const riding = { animal: 't0_0_0', kind: 'kuh' };
    expect(stillRiding(state('kuh'), riding, 'mia')).toBe(true);
    expect(stillRiding(EMPTY_TAME_STATE, riding, 'mia')).toBe(false);
    expect(stillRiding(state('kuh', 'ben'), riding, 'mia')).toBe(false);
    expect(stillRiding(state('kuh'), null, 'mia')).toBe(false);
  });

  it('Sitzhöhe und Abstieg sind deterministisch und stimmen überein', () => {
    const at = [4, 10, 6] as const;
    const up = riderPosition('kuh', at);
    expect(up[1]).toBeCloseTo(10 + REITPROFILE.kuh!.seatHeight);
    expect(animalUnderRider('kuh', up)).toEqual([4, 10, 6]);
    const down = dismountPosition(at, 0);
    expect(Math.hypot(down[0] - at[0], down[2] - at[2])).toBeCloseTo(DISMOUNT_DISTANCE);
    expect(down[1]).toBe(10);
    expect(dismountPosition(at, 1)).toEqual(dismountPosition(at, 1));
  });

  it('Tempo und Sprung je Tier: schneller und höher als zu Fuß, die Ziege springt am höchsten', () => {
    const walk = 5.2;
    const sprint = 7.6;
    for (const [k, p] of Object.entries(REITPROFILE)) {
      expect(p.sprintSpeed, k).toBeGreaterThan(p.walkSpeed);
      expect(p.sprintSpeed, k).toBeGreaterThanOrEqual(sprint - 0.3);
      expect(p.walkSpeed, k).toBeGreaterThan(walk - 0.8);
    }
    expect(Math.max(...Object.values(REITPROFILE).map((p) => p.jumpSpeed))).toBe(REITPROFILE.ziege!.jumpSpeed);
    expect(rideMotionConfig(null)).toBeNull();
    expect(rideMotionConfig({ animal: 'a', kind: 'ziege' })).toEqual({ walkSpeed: 5.8, sprintSpeed: 9, jumpSpeed: 9.8 });
    expect(rideMotionConfig({ animal: 'a', kind: 'hase' })).toBeNull();
  });

  it('bleibt unter den Plausibilitätsgrenzen des Servers (PR 1928), auch ein Ritt mit Reserve', () => {
    const lim = DEFAULT_WORLD_MOVEMENT_LIMITS;
    for (const k of Object.keys(REITPROFILE)) {
      const r = rideSpeedLimits(k)!;
      expect(r.horizontal).toBeLessThan(lim.maxHorizontalSpeed);
      expect(r.up).toBeLessThan(lim.maxUpSpeed);
      // 20 Hz Posen mit Höchsttempo, dann ein Sprung: der Tracker lässt alles durch.
      const tracker = new WorldMotionTracker();
      let t = 1000;
      let x = 0;
      expect(tracker.check([x, 10, 0], 0, t).ok).toBe(true);
      for (let i = 0; i < 100; i += 1) {
        t += 50;
        x += r.horizontal * 0.05;
        expect(tracker.check([x, 10, 0], ridePoseFlags({ animal: 'a', kind: k }), t).ok, `${k} ${i}`).toBe(true);
      }
      t += 50;
      expect(tracker.check([x + r.horizontal * 0.05, 10 + r.up * 0.05, 0], 0, t).ok).toBe(true);
    }
  });

  it('Pose: Reiter sitzt und reitet, überlebt das Posenpaket, die Gegenseite zeigt „sitzen“', () => {
    expect(ridePoseFlags(null)).toBe(0);
    const flags = ridePoseFlags({ animal: 'a', kind: 'kuh' });
    expect(flags & WORLD_POSE_FLAG_SIT).not.toBe(0);
    expect(isRidingFlags(flags)).toBe(true);
    expect(isRidingFlags(WORLD_POSE_FLAG_SIT)).toBe(false);
    expect(WORLD_POSE_FLAGS_MASK & WORLD_POSE_FLAG_RIDE).toBe(WORLD_POSE_FLAG_RIDE);
    const packet = decodeWorldPose(encodeWorldPose({ seat: 1, pos: [1, 2, 3], yaw: 0, vel: [0, 0, 0], clip: 'sitzen', flags, seq: 1 }));
    expect(packet).not.toBeNull();
    expect(isRidingFlags(packet!.flags)).toBe(true);
    expect(poseFlagsToAction(packet!.flags)).toBe('sitzen');
  });

  it('Texte sind freundlich und nennen den Namen aus der Liste', () => {
    expect(rideText('auf', { kind: 'kuh', name: 3 })).toContain(ANIMAL_NAMES[3]!);
    expect(rideText('ab', { kind: 'kuh' })).toContain('Kuh');
  });
});
