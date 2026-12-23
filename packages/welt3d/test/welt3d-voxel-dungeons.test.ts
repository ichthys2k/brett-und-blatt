import { describe, expect, it } from 'vitest';
import {
  BLOCK_AIR, BLOCK_KISTE, BLOCK_SCHILD, BLOCK_WATER, BLOCK_WOLLE_ROT, DUNGEON_THEMEN, VoxelWorldGrid, dungeonInRegion, dungeonZelle, dungeonsUm, generateVoxelChunk, getVoxelBlockDef, hashVoxelSeed,
  hoehlenInRegion, terrainHeightFor, voxelBoundsFor, type DungeonPlan,
} from '../src/light';

const SEEDS = ['kloetzchenland', 'kl-7f3a', 'welt-9'];
const world = (seed: string) => new VoxelWorldGrid(seed, voxelBoundsFor(3, true), [], { streaming: true, gen: 3 });
const plansOf = (seed: string, n = 3): DungeonPlan[] => {
  const h = hashVoxelSeed(seed);
  const out: DungeonPlan[] = [];
  for (let rz = -n; rz < n; rz += 1) for (let rx = -n; rx < n; rx += 1) {
    const p = dungeonInRegion(rx, rz, h);
    if (p) out.push(p);
  }
  return out;
};

/** Zu Fuß erreichbare Felder ab dem Eingang, nur im Bauwerk: ein Block hinauf, zwei hinunter. */
function walk(grid: VoxelWorldGrid, plan: DungeonPlan, hash: number, back = false): Set<string> {
  const free = (x: number, y: number, z: number) => !getVoxelBlockDef(grid.getBlock(x, y, z)).solid;
  const from = back ? ([plan.truhe[0], plan.y, plan.truhe[2] + (plan.arena.min[1] + 4 < plan.truhe[2] ? -1 : 1)] as const) : ([plan.eingang[0], plan.eingang[1] + 1, plan.eingang[2]] as const);
  const seen = new Set([from.join()]);
  const queue: (readonly [number, number, number])[] = [from];
  for (let i = 0; i < queue.length; i += 1) {
    const [x, y, z] = queue[i]!;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (const dy of [0, 1, -1, -2]) {
      const [nx, ny, nz] = [x + dx, y + dy, z + dz];
      if (!dungeonZelle(nx, ny, nz, hash)) continue;
      if (!free(nx, ny, nz) || !free(nx, ny + 1, nz) || free(nx, ny - 1, nz) || (dy > 0 && !free(x, y + 2, z)) || (dy < 0 && !free(nx, y + 1, nz))) continue;
      const key = `${nx},${ny},${nz}`;
      if (!seen.has(key)) {
        seen.add(key);
        queue.push([nx, ny, nz]);
      }
      break;
    }
  }
  return seen;
}

describe('Dungeons der tiefen Welt (#2230, Etappe 6)', () => {
  it('alle drei gibt es in jeder Welt, keiner beginnt am Start', () => {
    for (const s of SEEDS) {
      const near = dungeonsUm(8, 8, 320, hashVoxelSeed(s));
      expect(new Set(near.map((p) => p.thema)).size, s).toBe(DUNGEON_THEMEN.length);
      expect(near[0]!.eingang[1]).toBeGreaterThan(20);
      for (const p of near) expect(Math.hypot(p.eingang[0], p.eingang[2])).toBeGreaterThan(48);
    }
  });

  it('vom Eingang kommt man in jeden Raum bis zur Truhe und wieder hinaus', () => {
    for (const s of SEEDS) {
      const hash = hashVoxelSeed(s);
      const grid = world(s);
      const plans = plansOf(s);
      expect(plans.length).toBeGreaterThan(6);
      for (const p of plans) {
        const name = `${s} ${p.region.join()}`;
        const seen = walk(grid, p, hash);
        for (const r of [...p.raeume, p.rast, p.arena]) expect(seen.has(`${Math.floor((r.min[0] + r.max[0]) / 2)},${p.y},${Math.floor((r.min[1] + r.max[1]) / 2)}`), name).toBe(true);
        expect([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => seen.has(`${p.truhe[0] + dx!},${p.y},${p.truhe[2] + dz!}`)), name).toBe(true);
        expect(walk(grid, p, hash, true).has(`${p.eingang[0]},${p.eingang[1] + 1},${p.eingang[2]}`), `${name} zurück`).toBe(true);
        expect(Math.abs(terrainHeightFor(3, p.eingang[0], p.eingang[2], hash) - p.eingang[1])).toBeLessThanOrEqual(1);
      }
    }
  }, 60_000);

  it('Kiste, Siegel, Schild und Becken stehen, die Räume sind ringsum dicht', () => {
    for (const s of SEEDS) {
      const hash = hashVoxelSeed(s);
      const grid = world(s);
      for (const p of plansOf(s)) {
        expect(grid.getBlock(...(p.truhe as [number, number, number]))).toBe(BLOCK_KISTE);
        expect(grid.getBlock(...(p.siegel as [number, number, number]))).toBe(BLOCK_WOLLE_ROT);
        expect(grid.getBlock(...(p.schild as [number, number, number]))).toBe(BLOCK_SCHILD);
        expect(p.becken).toHaveLength(p.thema === 'backstube' ? 4 : 0);
        for (const [x, z] of p.becken) expect(grid.getBlock(Math.floor(x), p.y - 1, Math.floor(z))).toBe(BLOCK_WATER);
        // Jede Luftzelle unter der Erde grenzt nur an Zellen des Plans.
        for (const [key, cells] of p.cells) {
          const [cx, cy, cz] = key.split(',').map(Number) as [number, number, number];
          for (let i = 0; i < cells.length; i += 1) {
            const [x, y, z] = [cx * 16 + (i & 15), cy * 16 + (i >> 8), cz * 16 + ((i >> 4) & 15)];
            if (cells[i] !== BLOCK_AIR || y > p.y + 8) continue;
            for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) expect(dungeonZelle(x + dx, y + dy, z + dz, hash)?.plan, `${s} ${x},${y},${z}`).toBe(p);
          }
        }
      }
    }
  }, 60_000);

  it('steht in jedem Chunk gleich, gleich in welcher Reihenfolge, und lässt die Eingänge der Höhlen frei', () => {
    const [seed] = SEEDS;
    const hash = hashVoxelSeed(seed!);
    for (const p of plansOf(seed!, 2)) {
      for (const [key, cells] of p.cells) {
        const { blocks } = generateVoxelChunk(key.split(',').map(Number) as [number, number, number], seed, voxelBoundsFor(3, true), { gen: 3 });
        for (let i = 0; i < cells.length; i += 1) if (cells[i] !== 255) expect(blocks[i]).toBe(cells[i]);
      }
    }
    for (let rz = -4; rz < 4; rz += 1) for (let rx = -4; rx < 4; rx += 1) {
      const e = hoehlenInRegion(rx, rz, hash).eingang;
      if (e) for (let dy = 0; dy < 5; dy += 1) expect(dungeonZelle(e[0], e[1] + dy, e[2], hash)).toBeNull();
    }
  });
});
