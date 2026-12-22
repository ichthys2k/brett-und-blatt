import { BLOCK_AIR, BLOCK_LANTERN, BLOCK_ORE, BLOCK_STONE, BLOCK_WATER, VoxelWorldGrid, hashVoxelSeed, hoehlenInRegion, voxelBoundsFor, type Vec3 } from '@brett-und-blatt/welt3d/light';
import { beforeAll, describe, expect, it } from 'vitest';
import { LightProbe } from '../src/dunkel';
import { CAVE_DEPTH, caveGloom, depthBelow } from '../src/landschaften';
import { MOBS, MOB_LIMIT_DESKTOP, MobWorld, dicePose, hidePose, type MobNight } from '../src/mobs';
import { NightRun, type NightInput } from '../src/nacht';
import { activeNest, nestIsDark, nestLit } from '../src/nest';
import { startFromSearch, startHeightFromSearch } from '../src/variante';
import { freshVitals } from '../src/mut';

/* Höhlenwesen und Nester tiefer Welten (#2230, Etappe 5). */
const SEED = 'hoehlenwesen';
const HASH = hashVoxelSeed(SEED);
const kindOf = (id: string) => MOBS.findIndex((m) => m.id === id);
const [WUEHLER, KARTE, WUERFEL, GLUT] = ['stollenwuehler', 'flatterkarte', 'rollwuerfel', 'glutling'].map(kindOf) as [number, number, number, number];
function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
let nest: readonly [number, number, number];
let floor: Vec3;
beforeAll(() => {
  for (let i = 1; ; i += 1) {
    const { halle } = hoehlenInRegion(i, 1, HASH);
    if (!halle.nest) continue;
    nest = halle.nest;
    floor = [halle.x + 0.5, halle.floorY + 1, halle.z + 0.5];
    return;
  }
});
function cave(gen: 2 | 3 = 3) {
  const grid = new VoxelWorldGrid(SEED, voxelBoundsFor(gen, true), [], { streaming: true, gen });
  const [cx, cz] = [Math.floor(floor[0] / 16), Math.floor(floor[2] / 16)];
  for (let dx = -3; dx <= 3; dx += 1) for (let dz = -3; dz <= 3; dz += 1) for (let cy = 0; cy <= gen; cy += 1) grid.ensureChunk([cx + dx, cy, cz + dz]);
  return { grid, mobs: new MobWorld(grid, { limit: MOB_LIMIT_DESKTOP, rand: lcg(5) }) };
}
/** Leere Kammer im Fels für einzelne Regeln. */
function room() {
  const w = cave();
  for (let x = -9; x <= 9; x += 1) for (let z = -9; z <= 9; z += 1) for (let y = 0; y < 6; y += 1) w.grid.setBlock(Math.floor(floor[0]) + x, 1 + y, Math.floor(floor[2]) + z, y < 2 ? BLOCK_STONE : BLOCK_AIR);
  const at: Vec3 = [floor[0], 3, floor[2]];
  return { ...w, at };
}
/** Heller Tag: unter der Erde bleibt es trotzdem dunkel. */
const nightOf = (grid: VoxelWorldGrid): MobNight => {
  const probe = new LightProbe(grid);
  return { light: (x, y, z) => probe.at(x, y, z, 1), lamp: (x, y, z) => probe.block(x, y, z) };
};
const lampOf = (grid: VoxelWorldGrid) => {
  const probe = new LightProbe(grid);
  return (x: number, y: number, z: number) => probe.block(x, y, z);
};
const inputAt = (feet: Vec3, over: Partial<NightInput>): NightInput => ({
  dt: 0.05, feet, eye: [feet[0], feet[1] + 1.5, feet[2]], look: [0, 0, -1], pressed: false, held: false, shield: false, item: null, beutel: {}, mobs: [], solid: () => false, nearFire: false, resting: false, ...over,
});

describe('Höhlenwesen: wo sie leben', () => {
  it('unter der Erde kommen auch bei Tag nur Höhlenwesen, friedlich ebenso; oben und in flachen Welten nie', () => {
    const seen = new Set<string>();
    for (const friendly of [false, true]) {
      const { grid, mobs } = cave();
      const night = friendly ? null : nightOf(grid);
      const revs = [...grid.chunks.values()].map((c) => c.revision).join();
      for (let t = 0; t < 120; t += 0.05) {
        mobs.step(0.05, [floor], true, night);
        for (const m of mobs.mobs.values()) seen.add(MOBS[m.kind]!.id);
      }
      expect(mobs.mobs.size).toBeGreaterThan(0);
      expect(mobs.mobs.size).toBeLessThanOrEqual(8);
      expect([...grid.chunks.values()].map((c) => c.revision).join()).toBe(revs);
      for (const m of mobs.list()) expect(m.agent.pos[1]).toBeLessThan(16);
    }
    expect([...seen].every((id) => MOBS[kindOf(id)]!.cave !== undefined)).toBe(true);
    expect(seen.size).toBeGreaterThanOrEqual(3);
    for (const gen of [2, 3] as const) {
      const { mobs } = cave(gen);
      for (let t = 0; t < 30; t += 0.05) mobs.step(0.05, [[floor[0], gen === 3 ? 30 : 14, floor[2]]], true);
      for (const m of mobs.list()) expect(MOBS[m.kind]!.cave).toBeUndefined();
    }
  });

  it('Glutlinge leben nur ganz unten', () => {
    expect(MOBS[GLUT]!.cave).toBe(9);
  });
});

describe('Höhlenwesen: Eigenarten', () => {
  it('Rollwürfel: jeder Treffer nimmt genau einen Punkt, oben steht, wie viele noch fehlen', () => {
    const { mobs, at } = room();
    const m = mobs.add(WUERFEL, at);
    m.courage = 3;
    const pips = () => MOBS[WUERFEL]!.parts.filter((_, i) => i >= 1 && i <= 6 && dicePose(MOBS[WUERFEL]!, i, m.courage, { x: 0, y: 0, z: 0, sx: 1, sy: 1, sz: 1 }).sx > 0).length;
    expect(pips()).toBe(3);
    mobs.hit(m.nr, 9, [0, 1], 0);
    expect(pips()).toBe(2);
    mobs.hit(m.nr, 0, [0, 1], 1);
    expect(m.courage).toBe(2);
    // Über das Netz bleibt die Augenzahl gleich.
    const guest = room().mobs;
    guest.receive(JSON.parse(JSON.stringify(mobs.pack())));
    expect(guest.mobs.get(m.nr)!.courage).toBe(2);
    mobs.hit(m.nr, 1, [0, 1], 0);
    mobs.hit(m.nr, 1, [0, 1], 0);
    expect(m.gone).toBeGreaterThan(0);
  });

  it('Glutling: Schläge schubsen nur, ein Eimer Wasser oder der Teich löscht ihn, und wer dabeisteht, bekommt den Fund', () => {
    for (const how of ['eimer', 'teich'] as const) {
      const { grid, mobs, at } = room();
      const night = nightOf(grid);
      const [x, y, z] = at.map(Math.floor) as [number, number, number];
      const m = mobs.add(GLUT, at);
      const run = new NightRun(freshVitals());
      const feet: Vec3 = [at[0], at[1], at[2] + 1.5];
      const strike = run.step(inputAt(feet, { pressed: true, mobs: mobs.list(), beutel: { 'schwert-erz': 1 } }));
      expect(strike.notice).toBe('glut');
      for (let i = 0; i < 9; i += 1) mobs.hit(m.nr, 9, [0, -1], 0);
      expect(m.gone).toBe(0);
      if (how === 'eimer') grid.setBlock(x + 1, y, z, BLOCK_WATER);
      else {
        grid.setBlock(x, y - 1, z - 2, BLOCK_WATER);
        mobs.hit(m.nr, 1, [0, -1], 3);
      }
      for (let i = 0; i < 8 && m.gone <= 0; i += 1) mobs.step(0.05, [feet], true, night);
      expect(m.gone).toBeGreaterThan(0);
      expect(run.step(inputAt(feet, { mobs: [m] })).drops).toEqual(MOBS[GLUT]!.drops);
    }
  });

  it('Stollenwühler: unterwegs nur ein Erdhügel, taucht daneben auf; friedlich zeigt er zum Erz', () => {
    const { grid, mobs, at } = room();
    const def = MOBS[WUEHLER]!;
    const pose = (i: number, awake: number) => hidePose(def, def.parts[i]!, awake, { x: 0, y: def.parts[i]!.at[1], z: 0, sx: 1, sy: def.parts[i]!.size[1], sz: 1 });
    expect(pose(0, 0).y).toBe(def.parts[0]!.at[1]);
    for (let i = 1; i < def.parts.length; i += 1) expect(pose(i, 0).y + pose(i, 0).sy / 2).toBeLessThan(0.05);
    const m = mobs.add(WUEHLER, [at[0], at[1], at[2] - 6]);
    m.agent.timer = 0;
    const night = nightOf(grid);
    let buried = 1;
    let bumped = false;
    for (let t = 0; t < 12 && !bumped; t += 0.05) {
      mobs.step(0.05, [at], true, night);
      for (const o of mobs.list()) if (o !== m) mobs.mobs.delete(o.nr);
      if (m.moving) buried = Math.min(buried, m.awake);
      if (m.bump > 0) {
        bumped = true;
        expect(m.awake).toBe(1);
      }
    }
    expect(buried).toBe(0);
    expect(bumped).toBe(true);

    const calm = room();
    const w = calm.mobs.add(WUEHLER, calm.at);
    w.agent.timer = 99;
    calm.grid.setBlock(Math.floor(calm.at[0]) + 4, 3, Math.floor(calm.at[2]), BLOCK_ORE);
    for (let t = 0; t < 2.2; t += 0.05) calm.mobs.step(0.05, [[calm.at[0], calm.at[1], calm.at[2] + 8]], true);
    expect(w.agent.yaw).toBeCloseTo(Math.PI / 2, 1);
  });

  it('Flatterkarte: stürzt aus einigen Blöcken Abstand geradeaus los und schubst', () => {
    const { grid, mobs, at } = room();
    const night = nightOf(grid);
    const m = mobs.add(KARTE, [at[0], at[1], at[2] - 5]);
    m.agent.timer = 0;
    const run = new NightRun(freshVitals());
    let hit = false;
    for (let t = 0; t < 12 && !hit; t += 0.05) {
      mobs.step(0.05, [at], true, night);
      hit = run.step(inputAt(at, { mobs: [m] })).bumped !== null;
    }
    expect(hit).toBe(true);
  });
});

it('unter der Erde zählt nur in tiefen Welten; das Dunkel gleitet mit der Tiefe', () => {
  expect(depthBelow(2, [floor[0], 1, floor[2]], HASH)).toBe(0);
  expect(depthBelow(3, floor, HASH)).toBeGreaterThan(CAVE_DEPTH);
  expect([caveGloom(0), caveGloom(3), caveGloom(30)]).toEqual([0, 0, 1]);
});

it('Startpunkt aus der Adresse: mit und ohne Höhe', () => {
  expect([startFromSearch('?start=9,-4'), startHeightFromSearch('?start=9,-4')]).toEqual([[9, -4], null]);
  expect([startFromSearch('#/w?ueberleben=1&start=9,-4,6&x=1'), startHeightFromSearch('#/w?ueberleben=1&start=9,-4,6&x=1')]).toEqual([[9, -4], 6]);
});

describe('Nester', () => {
  it('sind überall zuerst dunkel; Laternen rundum machen sie still und geben die Kiste frei', () => {
    let n = 0;
    for (let rx = -7; rx < 7; rx += 1) {
      const at = hoehlenInRegion(rx, 2, HASH).halle.nest;
      if (!at) continue;
      n += 1;
      const grid = new VoxelWorldGrid(SEED, voxelBoundsFor(3, true), [], { streaming: true, gen: 3 });
      const [cx, cz] = [Math.floor(at[0] / 16), Math.floor(at[2] / 16)];
      for (let dx = -1; dx <= 1; dx += 1) for (let dz = -1; dz <= 1; dz += 1) for (let cy = 0; cy <= 1; cy += 1) grid.ensureChunk([cx + dx, cy, cz + dz]);
      expect(nestIsDark(grid, at)).toBe(true);
      expect(activeNest(grid, [at[0], at[1], at[2] + 6], HASH, lampOf(grid))).toEqual(at);
      // Eine Laterne reicht nicht, je eine auf jeder Seite schon.
      grid.setBlock(at[0] + 2, at[1], at[2], BLOCK_LANTERN);
      expect(nestLit(at, lampOf(grid))).toBe(false);
      for (const [dx, dz] of [[-2, 0], [0, 2], [0, -2]] as const) grid.setBlock(at[0] + dx, at[1], at[2] + dz, BLOCK_LANTERN);
      expect(nestLit(at, lampOf(grid))).toBe(true);
      expect(nestIsDark(grid, at)).toBe(false);
      expect(activeNest(grid, [at[0], at[1], at[2] + 6], HASH, lampOf(grid))).toBeNull();
    }
    expect(n).toBeGreaterThan(1);
    expect(nestIsDark(cave(2).grid, nest)).toBe(false);
  });

  it('ein dunkles Nest schickt mehr Wesen als ein helles', () => {
    const count = (lit: boolean) => {
      const { grid, mobs } = cave();
      if (lit) for (const [dx, dz] of [[2, 0], [-2, 0], [0, 2], [0, -2]] as const) grid.setBlock(nest[0] + dx, nest[1], nest[2] + dz, BLOCK_LANTERN);
      const night = nightOf(grid);
      // Weit genug vom Nest, damit dort etwas entstehen darf; auf niemanden wird gerade zugelaufen.
      let most = 0;
      for (let t = 0; t < 90; t += 0.05) {
        mobs.step(0.05, [[nest[0] + 11, nest[1] + 5, nest[2] + 0.5]], true, night);
        most = Math.max(most, mobs.mobs.size);
      }
      return most;
    };
    expect(count(false)).toBeGreaterThan(count(true));
  });
});
