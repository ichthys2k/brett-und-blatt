import { describe, expect, it } from 'vitest';
import { createLifeShared } from '../src/leben';
import { riderPosition, stillRiding, tryMount } from '../src/reiten';
import { TamedHerd, type TameState } from '../src/zaehmen';

const ground = () => 10;
const state = (follow: boolean): TameState => ({ fed: {}, tamed: { t0_0_0: { kind: 'kuh', owner: 'mia', follow, name: 3, at: [1, 10, 1] } } });

describe('Reiten: Tier folgt dem Reiter (Herde)', () => {
  it('Leben startet zu Fuß', () => {
    expect(createLifeShared().riding).toBeNull();
    expect(createLifeShared().herd.ridden).toBeNull();
  });

  it('ein geritttenes Tier macht keinen eigenen Schritt und wird unter den Reiter gesetzt', () => {
    const herd = new TamedHerd();
    const st = state(true);
    herd.sync(st, ground);
    herd.ridden = 't0_0_0';
    herd.step(1, ground, st, { ownerPos: () => ({ x: 20, z: 20 }) });
    expect(herd.get('t0_0_0')).toMatchObject({ x: 1, z: 1 });
    herd.place('t0_0_0', 5, 10, 6, 1.5);
    expect(herd.get('t0_0_0')).toMatchObject({ x: 5, y: 10, z: 6, yaw: 1.5, vx: 0, vz: 0 });
    herd.ridden = null;
    herd.step(1, ground, st, { ownerPos: () => ({ x: 20, z: 20 }) });
    const a = herd.get('t0_0_0')!;
    expect(Math.hypot(a.x - 5, a.z - 6)).toBeGreaterThan(0);
  });

  it('place ignoriert unbekannte Tiere', () => {
    const herd = new TamedHerd();
    herd.place('nix', 1, 2, 3, 0);
    expect(herd.get('nix')).toBeUndefined();
  });

  it('Ritt: aufsteigen, Sitzhöhe, freigelassen = nicht mehr zu Recht', () => {
    const st = state(true);
    const r = tryMount(st, null, 't0_0_0', 'mia', [2, 10, 1], [1, 10, 1]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(riderPosition('kuh', [1, 10, 1])[1]).toBeGreaterThan(10);
    expect(stillRiding(st, r.riding, 'mia')).toBe(true);
    expect(stillRiding({ fed: {}, tamed: {} }, r.riding, 'mia')).toBe(false);
    expect(stillRiding(st, r.riding, 'ben')).toBe(false);
  });
});
