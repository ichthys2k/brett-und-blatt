import { describe, expect, it } from 'vitest';
import {
  BLOCK_AIR, BLOCK_KISTE, BLOCK_LANTERN, BLOCK_ORE, BLOCK_STONE, BLOCK_WATER, BLOCK_WOOD, DEFAULT_VOXEL_WORLD_BOUNDS, GEN3_SHIFT, STREAMING_VOXEL_WORLD_BOUNDS, VoxelWorldGrid,
  generateVoxelChunk, getVoxelBlockDef, halleInRegion, hashVoxelSeed, hoehlenInRegion, hoehlenfundAt, isVoxelGeneratorVersion, nestAt, nesterUm, strukturInRegion, terrainHeightFor, voxelBoundsFor,
  voxelGeneratedTrees, type VoxelGeneratorVersion,
} from '../src/light';

/** FNV-1a über alle Blöcke einer festen Auswahl von Chunks (Dorf, Spielplatz, Landschaften, Ränder). */
function worldHash(seed: string, gen: VoxelGeneratorVersion): string {
  let h = 0x811c9dc5;
  const eat = (n: number) => {
    h = Math.imul(h ^ (n & 0xff), 0x01000193) >>> 0;
  };
  const chunk = (cx: number, cz: number, small: boolean) => {
    for (let cy = 0; cy <= 2; cy += 1) {
      const c = generateVoxelChunk([cx, cy, cz], seed, small ? DEFAULT_VOXEL_WORLD_BOUNDS : STREAMING_VOXEL_WORLD_BOUNDS, { gen });
      for (const b of c.blocks) eat(b);
    }
  };
  for (let cz = -1; cz <= 1; cz += 1) for (let cx = -1; cx <= 1; cx += 1) chunk(cx, cz, true);
  for (let cz = -9; cz <= 9; cz += 3) for (let cx = -9; cx <= 9; cx += 3) chunk(cx, cz, false);
  for (const [cx, cz] of [[-32, -32], [32, 32], [20, -31]] as const) chunk(cx, cz, false);
  for (const t of voxelGeneratedTrees(seed, gen, STREAMING_VOXEL_WORLD_BOUNDS, -90, -90, 90, 90)) for (const n of [t.x, t.z, t.ground, t.tanne ? 1 : 0]) eat(n);
  return h.toString(16);
}

describe('Bestehende Welten bleiben bytegleich (#2230, Etappe 5)', () => {
  // Aufgenommen vor Generator-Version 3 (Stand a6dc4259). Diese Werte dürfen sich nie ändern: gespeicherte Welten bauen darauf.
  const BEFORE: Record<string, readonly [string, string]> = {
    kloetzchenland: ['480a00ae', '33580ae6'],
    'kl-7f3a': ['7c5290d3', 'd342cb1'],
    Brezelbach: ['fd40d04', '590b19d3'],
  };
  for (const [seed, [one, two]] of Object.entries(BEFORE)) {
    it(`Seed ${seed}: Version 1 und 2 unverändert`, () => {
      expect(worldHash(seed, 1)).toBe(one);
      expect(worldHash(seed, 2)).toBe(two);
    });
  }
});

describe('Generator-Version 3: tiefe Welt (#2230, Etappe 5)', () => {
  const seed = 'kloetzchenland';
  const hash = hashVoxelSeed(seed);
  const world = () => new VoxelWorldGrid(seed, voxelBoundsFor(3, true), [], { streaming: true, gen: 3 });

  it('ist 64 Blöcke hoch, ältere Versionen behalten ihre Grenzen', () => {
    expect(voxelBoundsFor(3, true).maxCy).toBe(3);
    expect(voxelBoundsFor(2, true)).toBe(STREAMING_VOXEL_WORLD_BOUNDS);
    expect(voxelBoundsFor(1, false)).toBe(DEFAULT_VOXEL_WORLD_BOUNDS);
    expect(isVoxelGeneratorVersion(3)).toBe(true);
  });

  it('das Startgebiet steht unverändert, nur eine Lage höher', () => {
    for (const [cx, cz] of [[0, 0], [1, 0], [-1, -1]] as const) {
      for (let cy = 1; cy <= 2; cy += 1) {
        const deep = generateVoxelChunk([cx, cy + 1, cz], seed, voxelBoundsFor(3, true), { gen: 3 });
        const old = generateVoxelChunk([cx, cy, cz], seed, STREAMING_VOXEL_WORLD_BOUNDS, { gen: 2 });
        expect(deep.coord).toEqual([cx, cy + 1, cz]);
        expect(Buffer.from(deep.blocks).equals(Buffer.from(old.blocks))).toBe(true);
      }
    }
    const [x, y, z] = world().findSpawnPoint(8, 8);
    const before = new VoxelWorldGrid(seed, STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true, gen: 2 }).findSpawnPoint(8, 8);
    expect([x, y - GEN3_SHIFT, z]).toEqual(before);
  });

  it('Höhen, Bäume und Fundorte rechnen die Verschiebung ein', () => {
    expect(terrainHeightFor(3, 70, -40, hash)).toBe(terrainHeightFor(2, 70, -40, hash) + GEN3_SHIFT);
    const a = voxelGeneratedTrees(seed, 2, STREAMING_VOXEL_WORLD_BOUNDS, -80, -80, 80, 80);
    expect(voxelGeneratedTrees(seed, 3, STREAMING_VOXEL_WORLD_BOUNDS, -80, -80, 80, 80)).toEqual(a.map((t) => ({ ...t, ground: t.ground + GEN3_SHIFT })));
    let checked = 0;
    const grid = world();
    for (let rz = -4; rz <= 4; rz += 1) for (let rx = -4; rx <= 4; rx += 1) {
      const k = strukturInRegion(rx, rz, hash)?.kiste;
      if (!k) continue;
      checked += 1;
      expect(grid.getBlock(k[0], k[1] + GEN3_SHIFT, k[2])).toBe(BLOCK_KISTE);
      expect(hoehlenfundAt(k[0], k[1] + GEN3_SHIFT, k[2], hash, GEN3_SHIFT)).not.toBeNull();
      expect(hoehlenfundAt(k[0], k[1], k[2], hash, GEN3_SHIFT)).toBeNull();
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('entsteht immer gleich, gleich in welcher Reihenfolge', () => {
    const at = [[2, 0, 2], [2, 1, 2], [-3, 0, 5], [4, 2, -4]] as const;
    const sum = (list: readonly (readonly [number, number, number])[]) => new Map(list.map((c) => [c.join(), Buffer.from(generateVoxelChunk(c, seed, voxelBoundsFor(3, true), { gen: 3 }).blocks).toString('base64')]));
    const a = sum(at);
    generateVoxelChunk([9, 0, 9], 'anders', voxelBoundsFor(3, true), { gen: 3 });
    expect(sum([...at].reverse())).toEqual(new Map([...a].reverse()));
  });

  it('jeder Plan bleibt in seiner Region und denen im Osten und Süden (nur dort sucht der Generator)', () => {
    for (let rz = -6; rz <= 6; rz += 1) for (let rx = -6; rx <= 6; rx += 1) {
      const plan = hoehlenInRegion(rx, rz, hash);
      for (const key of [...plan.hohl.keys(), ...plan.moebel.keys()]) {
        const [cx, , cz] = key.split(',').map(Number) as [number, number, number];
        const [dx, dz] = [Math.floor(cx / 4) - rx, Math.floor(cz / 4) - rz];
        expect([[0, 0], [1, 0], [0, 1]].some(([a, b]) => a === dx && b === dz), `${rx},${rz} in ${key}`).toBe(true);
      }
    }
  });

  it('je tiefer, desto mehr Erz; y = 0 bleibt fester Grund', () => {
    const count = (y0: number, y1: number, cy: number) => {
      let ore = 0;
      let rock = 0;
      for (let cz = -4; cz < 4; cz += 1) for (let cx = -4; cx < 4; cx += 1) {
        const { blocks } = generateVoxelChunk([cx, cy, cz], seed, voxelBoundsFor(3, true), { gen: 3 });
        for (let i = y0 << 8; i < y1 << 8; i += 1) {
          if (blocks[i] === BLOCK_ORE) ore += 1;
          else if (blocks[i] === BLOCK_STONE) rock += 1;
        }
        if (cy === 0) expect(blocks.subarray(0, 256).every((b) => b === BLOCK_STONE)).toBe(true);
      }
      return ore / (ore + rock);
    };
    const [deep, mid, high] = [count(1, 6, 0), count(10, 16, 0), count(1, 6, 1)];
    expect(deep).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(high);
    expect(deep).toBeLessThan(0.12);
  });

  /** Zu Fuß erreichbare Felder ab `from`: ein Block hinauf, drei hinunter, zwei Blöcke Kopffreiheit. */
  const reach = (grid: VoxelWorldGrid, from: readonly [number, number, number], hash3: number): Set<string> => {
    const free = (x: number, y: number, z: number) => !getVoxelBlockDef(grid.getBlock(x, y, z)).solid;
    const seen = new Set([from.join()]);
    const queue: (readonly [number, number, number])[] = [from];
    for (let i = 0; i < queue.length; i += 1) {
      const [x, y, z] = queue[i]!;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        for (const dy of [0, 1, -1, -2, -3]) {
          const [nx, ny, nz] = [x + dx, y + dy, z + dz];
          // Über der Erde nicht weiterlaufen: der Weg muss durch die Rampe führen.
          if (Math.hypot(nx - from[0], nz - from[2]) > 4 && ny > terrainHeightFor(3, nx, nz, hash3)) continue;
          if (Math.hypot(nx - from[0], nz - from[2]) > 100) continue;
          if (!free(nx, ny, nz) || !free(nx, ny + 1, nz) || free(nx, ny - 1, nz) || (dy > 0 && !free(x, y + 2, z)) || (dy < 0 && !free(nx, y + 1, nz))) continue;
          const key = `${nx},${ny},${nz}`;
          if (!seen.has(key)) {
            seen.add(key);
            queue.push([nx, ny, nz]);
          }
          break;
        }
      }
    }
    return seen;
  };

  it('von jedem Eingang führt ein begehbarer Weg zum Nest und in die Nachbarhallen', () => {
    for (const s of [seed, 'kl-7f3a']) {
      const h = hashVoxelSeed(s);
      const grid = new VoxelWorldGrid(s, voxelBoundsFor(3, true), [], { streaming: true, gen: 3 });
      let entrances = 0;
      for (let rz = -2; rz <= 1; rz += 1) for (let rx = -2; rx <= 1; rx += 1) {
        const plan = hoehlenInRegion(rx, rz, h);
        if (!plan.eingang) continue;
        entrances += 1;
        const [x, y, z] = plan.eingang;
        expect(Math.hypot(x, z)).toBeGreaterThan(48);
        const seen = reach(grid, [x, y + 1, z], h);
        const beside = (n: readonly [number, number, number]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => seen.has(`${n[0] + dx!},${n[1]},${n[2] + dz!}`));
        if (plan.halle.nest) expect(beside(plan.halle.nest), `Nest ${rx},${rz} in ${s}`).toBe(true);
        for (const n of [halleInRegion(rx + 1, rz, h), halleInRegion(rx, rz + 1, h)]) {
          expect([...seen].some((k) => {
            const [a, b, c] = k.split(',').map(Number) as [number, number, number];
            return Math.hypot(a - n.x, c - n.z) < 5 && Math.abs(b - n.floorY) < 3;
          }), `Nachbarhalle von ${rx},${rz} in ${s}`).toBe(true);
        }
      }
      expect(entrances).toBeGreaterThan(5);
    }
  }, 60_000);

  it('Seen laufen nicht aus: unter Wasser liegt nie Luft', () => {
    for (let cz = -8; cz < 8; cz += 1) for (let cx = -8; cx < 8; cx += 1) {
      const low = generateVoxelChunk([cx, 1, cz], seed, voxelBoundsFor(3, true), { gen: 3 }).blocks;
      const old = generateVoxelChunk([cx, 0, cz], seed, STREAMING_VOXEL_WORLD_BOUNDS, { gen: 2 }).blocks;
      for (let i = 256; i < low.length; i += 1) {
        if (low[i] !== BLOCK_WATER) continue;
        for (const n of [i - 256, ...((i & 15) > 0 ? [i - 1] : []), ...((i & 15) < 15 ? [i + 1] : [])]) expect(low[n] === BLOCK_AIR && old[n] !== BLOCK_AIR).toBe(false);
      }
    }
  });

  it('Eingänge tragen ein Tor mit Laternen, Stollen haben Stützen, Nester eine Kiste', () => {
    const grid = world();
    let gates = 0;
    let props = 0;
    for (let rz = -2; rz <= 1; rz += 1) for (let rx = -2; rx <= 1; rx += 1) {
      const plan = hoehlenInRegion(rx, rz, hash);
      if (plan.halle.nest) {
        expect(grid.getBlock(...(plan.halle.nest as [number, number, number]))).toBe(BLOCK_KISTE);
        expect(nestAt(...(plan.halle.nest as [number, number, number]), hash)?.region).toEqual([rx, rz]);
        expect(nesterUm(plan.halle.x, plan.halle.z, 10, hash)).toEqual([plan.halle.nest]);
      }
      if (plan.eingang) {
        const [x, y, z] = plan.eingang;
        const lamps = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dz]) => grid.getBlock(x + dx!, y + 6, z + dz!) === BLOCK_LANTERN);
        gates += lamps.length === 2 ? 1 : 0;
      }
      if (plan.wege.includes('stollen')) for (const list of plan.moebel.values()) for (let i = 1; i < list.length; i += 2) if (list[i] === BLOCK_WOOD) props += 1;
    }
    expect(gates).toBeGreaterThan(8);
    expect(props).toBeGreaterThan(50);
  });
});
