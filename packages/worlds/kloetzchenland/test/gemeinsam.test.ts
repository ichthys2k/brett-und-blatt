import { BLOCK_AIR, BLOCK_STONE, STREAMING_VOXEL_WORLD_BOUNDS, VoxelWorldGrid, type Vec3 } from '@brett-und-blatt/welt3d/light';
import { worldEventAllowed } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { MOBS, MOB_GRACE, MOB_HIT_FAR_POWER, MOB_LIMIT_DESKTOP, MOB_LIMIT_SMALL, MOB_NIGHT_ALONE, MobWorld, nightQuota, type MobTuple } from '../src/mobs';
import { HIGHFIVE_PAUSE, MUT_HIGHFIVE, MUT_MAX, freshVitals } from '../src/mut';
import { applyKloetzchenEvent, isValidKloetzchenEvent } from '../src/net';
import { NightRun, type NightInput } from '../src/nacht';
import { createStarterKloetzchenDoc } from '../src/storage';
import { FAR_RADIUS, farCenters, streamKeeps, streamWanted } from '../src/streaming';
import { canHit } from '../src/ueberleben';

/* Überlebensmodus, Etappe 3 (#2230): gemeinsam spielen. */
const AT: Vec3 = [40.5, 12, 40.5];
const wire = (p: object) => JSON.stringify({ k: 'e', s: 1, p });
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
function arena(limit = MOB_LIMIT_DESKTOP, loaded = true) {
  const grid = new VoxelWorldGrid('gemeinsam', STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true, gen: 1 });
  if (loaded) for (let x = 0; x <= 80; x += 1) for (let z = 0; z <= 80; z += 1) for (let y = 1; y < 40; y += 1) grid.setBlock(x, y, z, y < 12 ? BLOCK_STONE : BLOCK_AIR);
  return { grid, mobs: new MobWorld(grid, { limit, rand: lcg(7) }) };
}
const net = (l: MobTuple[]): MobTuple[] => JSON.parse(JSON.stringify(l)) as MobTuple[];
const dark = { light: () => 0 };
const night = (over: Partial<NightInput> = {}): NightInput => ({ dt: 0.05, feet: AT, eye: AT, look: [0, 0, -1], pressed: false, held: false, shield: false, item: null, beutel: {}, mobs: [], solid: () => false, nearFire: false, resting: false, ...over });

describe('Zahl der Wesen', () => {
  it('wächst mit der Gruppe, bleibt im Budget und zählt nur, wer in der Nähe ist', () => {
    const far: Vec3 = [400, 12, 400];
    expect(nightQuota([AT], AT, 24)).toBe(MOB_NIGHT_ALONE);
    expect(nightQuota([AT, AT, AT], AT, 24)).toBe(11);
    expect(nightQuota([AT, far], AT, 24)).toBe(MOB_NIGHT_ALONE);
    expect(nightQuota(Array.from({ length: 20 }, () => AT), AT, MOB_LIMIT_SMALL)).toBe(MOB_LIMIT_SMALL);
  });

  it('nachts um vier Personen mehr als um eine, nie über der Grenze des Geräts', () => {
    const count = (n: number, limit: number) => {
      const { mobs } = arena(limit);
      const players = Array.from({ length: n }, (_, i): Vec3 => [AT[0] + i, AT[1], AT[2]]);
      let most = 0;
      for (let i = 0; i < 600; i += 1) {
        mobs.step(0.1, players, true, dark);
        most = Math.max(most, mobs.mobs.size);
      }
      return most;
    };
    const one = count(1, MOB_LIMIT_DESKTOP);
    expect(one).toBeGreaterThan(1);
    expect(count(4, MOB_LIMIT_DESKTOP)).toBeGreaterThan(one);
    expect(count(8, MOB_LIMIT_SMALL)).toBeLessThanOrEqual(MOB_LIMIT_SMALL);
  });
});

describe('Wechsel der Führung', () => {
  it('der Mut der Wesen geht mit; ältere Stände ohne Mut gelten als voll', () => {
    const { mobs: host } = arena();
    const mob = host.add(1, [AT[0], AT[1], AT[2] - 3]);
    host.hit(mob.nr, 2.5, [0, -1], 0);
    // Die Bits der Etappen 1 und 2 bleiben, wo sie waren.
    expect(host.pack()[0]![6] & 63).toBe(8);
    const { mobs: guest } = arena();
    expect(guest.receive(net(host.pack()))).toBe(true);
    guest.step(0.05, [AT], false, dark);
    guest.step(0.05, [AT], true, dark);
    expect(guest.mobs.get(mob.nr)!.courage).toBeCloseTo(MOBS[1]!.courage - 2.5);
    guest.hit(mob.nr, MOBS[1]!.courage - 2.5, [0, -1], 0);
    expect(guest.mobs.get(mob.nr)!.gone).toBeGreaterThan(0);
    guest.receive([[77, 0, 4000, 1200, 4000, 0, 1]]);
    expect(guest.mobs.get(77)!.courage).toBe(MOBS[0]!.courage);
  });

  it('wer die Führung ohne eigenen Stand bekommt, übernimmt ihn und wartet, bis das Gelände da ist', () => {
    const { mobs: old } = arena();
    const mob = old.add(0, AT);
    const { grid, mobs: back } = arena(MOB_LIMIT_DESKTOP, false);
    const away: Vec3[] = [[-200, 12, -200]];
    expect(back.adopt(net(old.pack()))).toBe(true);
    for (let t = 0; t < 2; t += 0.05) back.step(0.05, away, true, dark);
    expect(back.mobs.has(mob.nr)).toBe(true);
    expect(grid.chunks.size).toBe(0);
    for (let t = 0; t < MOB_GRACE + 1; t += 0.05) back.step(0.05, away, true, dark);
    expect(back.mobs.size).toBe(0);
    expect(back.adopt([[1, 0, 'x']])).toBe(false);
  });

  it('die Übergabe kommt nie von der Führung selbst und ändert das Dokument nicht', () => {
    const l: MobTuple[] = [[1, 0, 1, 2, 3, 4, 0]];
    const ev = { type: 'mobstand' as const, l, p: 8000, by: 'a' };
    expect(isValidKloetzchenEvent(ev, 'a', 'b', false)).toBe(true);
    expect(isValidKloetzchenEvent(ev, 'a', 'a', true)).toBe(false);
    expect(isValidKloetzchenEvent({ ...ev, p: 10_000 }, 'a', 'b', true)).toBe(false);
    const doc = createStarterKloetzchenDoc();
    expect(applyKloetzchenEvent(doc, ev, 'b')).toBe(doc);
    expect(worldEventAllowed(wire(ev), 'a', 'b', false, true)).toBe(true);
    expect(worldEventAllowed(wire(ev), 'a', 'b', false, false)).toBe(false);
  });
});

describe('Treffer von Gästen', () => {
  it('die Führung nimmt nur Glaubhaftes: Abstand, Kraft, Form', () => {
    const { mobs } = arena();
    const mob = mobs.add(1, AT);
    const ev = { n: mob.nr, k: 20, x: 0, z: -100, s: 6 };
    expect(mobs.hitFrom(ev, [AT[0] + 60, AT[1], AT[2]])).toBe(false);
    expect(mobs.hitFrom({ ...ev, k: MOB_HIT_FAR_POWER + 1 }, [AT[0] + 20, AT[1], AT[2]])).toBe(false);
    expect(mobs.hitFrom({ ...ev, k: 900 }, AT)).toBe(false);
    expect(mobs.hitFrom({ ...ev, n: mob.nr + 1 }, AT)).toBe(false);
    expect(mob.courage).toBe(MOBS[1]!.courage);
    expect(mobs.hitFrom(ev, [AT[0] + 20, AT[1], AT[2]])).toBe(true);
    expect(mob.courage).toBe(MOBS[1]!.courage - 2);
  });

  it('nie auf Mitspieler: ohne Wesen trifft ein Schlag nichts, und kein Ereignis nennt eine Person als Ziel', () => {
    expect(canHit('ueberleben', 'mitspieler')).toBe(false);
    const n = new NightRun(freshVitals());
    expect(n.step(night({ pressed: true, item: 'schwert-holz', beutel: { 'schwert-holz': 1 }, together: true })).strikes).toEqual([]);
    expect(worldEventAllowed(wire({ type: 'mobtreffer', n: 'mia', k: 1, x: 0, z: 0, s: 0, by: 'a' }), 'a', 'b', true, true)).toBe(false);
  });
});

describe('Zusammen', () => {
  it('ein Highfive macht Mut, höchstens bis voll und nicht ständig', () => {
    const n = new NightRun({ ...freshVitals(), mut: 2 });
    expect(n.cheer()).toBe(true);
    expect(n.vitals.mut).toBe(2 + MUT_HIGHFIVE);
    expect(n.cheer()).toBe(false);
    for (let t = 0; t < HIGHFIVE_PAUSE + 1; t += 0.1) n.step(night({ dt: 0.1 }));
    n.vitals = { ...n.vitals, mut: MUT_MAX - 1 };
    expect(n.cheer()).toBe(true);
    expect(n.vitals.mut).toBe(MUT_MAX);
    expect(new NightRun(freshVitals()).cheer()).toBe(false);
  });

  it('gemeinsame Beute: wer nah dabei ist, bekommt denselben Fund einmal; wer weit weg ist, nicht', () => {
    const { mobs } = arena();
    const mob = mobs.add(0, [AT[0], AT[1], AT[2] - 3]);
    mobs.hit(mob.nr, 99, [0, -1], 0);
    const mate = new NightRun(freshVitals());
    expect(mate.step(night({ mobs: mobs.list(), together: true })).drops).toEqual([{ item: 'broesel', count: 1 }]);
    expect(mate.step(night({ mobs: mobs.list(), together: true })).drops).toEqual([]);
    expect(new NightRun(freshVitals()).step(night({ mobs: mobs.list(), together: true, feet: [AT[0] + 30, AT[1], AT[2]] })).drops).toEqual([]);
  });

  it('Gelände um entfernte Mitspieler: nur, was fehlt, die Nächsten zuerst und höchstens so viele wie erlaubt', () => {
    const p = (cx: number, cz: number): Vec3 => [cx * 16 + 5, 12, cz * 16 + 5];
    expect(farCenters([0, 0], [p(1, 1), p(2, 0)], 5)).toEqual([]);
    expect(farCenters([0, 0], [p(20, 0), p(9, 0), p(9, 0), p(-30, 2)], 2)).toEqual([[9, 0], [20, 0]]);
    // Wer nicht als entfernt zählt, hat alle Chunks seiner Umgebung im geladenen Bereich.
    for (const c of streamWanted(2, -2, FAR_RADIUS)) expect(streamKeeps(c, 0, 0)).toBe(true);
  });
});
