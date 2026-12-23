import {
  BLOCK_AIR,
  BLOCK_STONE,
  LazyVoxelNavGrid,
  STREAMING_VOXEL_WORLD_BOUNDS,
  VoxelWorldGrid,
  buildVoxelNavGrid,
  createFlatNavGrid,
  createNavAgent,
  findPath,
  navAgentPose,
  refreshVoxelNavCells,
  setNavMode,
  stepNavAgent,
  type Vec3,
  type VoxelBlockQuery,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

/** Boden bei y = 0 (Stein), darüber Luft; `extra` setzt weitere Blöcke. */
function world(extra: Record<string, number> = {}): VoxelBlockQuery {
  const q = ((x: number, y: number, z: number) => {
    const k = `${x},${y},${z}`;
    if (k in extra) return extra[k]!;
    return y < 0 ? BLOCK_STONE : BLOCK_AIR;
  }) as VoxelBlockQuery;
  return q;
}

const bounds = { min: [0, 0, 0], size: [12, 4, 12] } as const;

describe('Wegfindung: Raster', () => {
  it('ebener Boden ist begehbar, Mauer und Loch nicht', () => {
    const extra: Record<string, number> = {};
    for (let y = 0; y < 3; y += 1) extra[`5,${y},5`] = BLOCK_STONE;
    extra['3,-1,3'] = BLOCK_AIR;
    const grid = buildVoxelNavGrid(world(extra), bounds);
    expect(grid.isWalkable(2, 0, 2)).toBe(true);
    expect(grid.isWalkable(5, 0, 5)).toBe(false);
    expect(grid.isWalkable(3, 0, 3)).toBe(false);
  });

  it('findet einen Weg um eine Mauer herum', () => {
    const extra: Record<string, number> = {};
    for (let z = 0; z < 10; z += 1) for (let y = 0; y < 3; y += 1) extra[`6,${y},${z}`] = BLOCK_STONE;
    const grid = buildVoxelNavGrid(world(extra), bounds);
    const res = findPath(grid, [1.5, 0, 1.5], [10.5, 0, 1.5]);
    expect(res.complete).toBe(true);
    expect(res.points[0]).toEqual([1.5, 0, 1.5]);
    expect(res.points.at(-1)).toEqual([10.5, 0, 1.5]);
    expect(res.points.some((p) => p[2] >= 10)).toBe(true);
    for (const p of res.points) expect(grid.isWalkable(...grid.cellOf(p))).toBe(true);
  });

  it('steigt eine Stufe hoch, aber keine zwei', () => {
    const extra: Record<string, number> = { '4,0,4': BLOCK_STONE, '8,0,4': BLOCK_STONE, '8,1,4': BLOCK_STONE };
    const grid = buildVoxelNavGrid(world(extra), bounds);
    expect(grid.isWalkable(4, 1, 4)).toBe(true);
    expect(grid.isWalkable(8, 2, 4)).toBe(true);
    expect(grid.neighbors(3, 0, 4).some((n) => n[0] === 4 && n[1] === 1)).toBe(true);
    expect(grid.neighbors(7, 0, 4).some((n) => n[0] === 8)).toBe(false);
  });

  it('schneidet keine Ecken', () => {
    const extra: Record<string, number> = {};
    for (let y = 0; y < 3; y += 1) {
      extra[`5,${y},4`] = BLOCK_STONE;
      extra[`4,${y},5`] = BLOCK_STONE;
    }
    const grid = buildVoxelNavGrid(world(extra), bounds);
    expect(grid.neighbors(4, 0, 4).some((n) => n[0] === 5 && n[2] === 5)).toBe(false);
  });

  it('liefert einen Teilweg, wenn das Ziel nicht erreichbar ist', () => {
    const extra: Record<string, number> = {};
    for (let z = 0; z < 12; z += 1) for (let y = 0; y < 3; y += 1) extra[`6,${y},${z}`] = BLOCK_STONE;
    const grid = buildVoxelNavGrid(world(extra), bounds);
    const res = findPath(grid, [1.5, 0, 1.5], [10.5, 0, 1.5]);
    expect(res.complete).toBe(false);
    expect(res.points.at(-1)![0]).toBeLessThan(6);
  });

  it('bewertet Felder nach Blockänderung neu', () => {
    const extra: Record<string, number> = {};
    const q = world(extra);
    const grid = buildVoxelNavGrid(q, bounds);
    expect(grid.isWalkable(5, 0, 5)).toBe(true);
    for (let y = 0; y < 3; y += 1) extra[`5,${y},5`] = BLOCK_STONE;
    refreshVoxelNavCells(grid, q, 5, 1, 5);
    expect(grid.isWalkable(5, 0, 5)).toBe(false);
  });

  it('flaches Raster sperrt Felder', () => {
    const grid = createFlatNavGrid([8, 8], (x, z) => x === 4 && z < 7);
    const res = findPath(grid, [0.5, 0, 0.5], [7.5, 0, 0.5]);
    expect(res.complete).toBe(true);
    expect(res.points.some((p) => p[2] > 7)).toBe(true);
  });
});

describe('Wegfindung: Figur', () => {
  const run = (agent: ReturnType<typeof createNavAgent>, grid: ReturnType<typeof createFlatNavGrid>, seconds: number, extra: Partial<Parameters<typeof stepNavAgent>[1]> = {}) => {
    const rand = lcg(7);
    for (let i = 0; i < seconds * 20; i += 1) stepNavAgent(agent, { grid, dt: 0.05, rand, ...extra });
  };

  it('geht zum Ziel (goto)', () => {
    const grid = createFlatNavGrid([16, 16], (x, z) => x === 8 && z < 14);
    const a = createNavAgent('g1', [1.5, 0, 1.5]);
    setNavMode(a, 'goto', [14.5, 0, 1.5]);
    run(a, grid, 30);
    expect(Math.hypot(a.pos[0] - 14.5, a.pos[2] - 1.5)).toBeLessThan(0.1);
  });

  it('folgt und bleibt im Abstand stehen', () => {
    const grid = createFlatNavGrid([16, 16], () => false);
    const a = createNavAgent('g1', [1.5, 0, 1.5], 'follow');
    run(a, grid, 20, { followTarget: [12.5, 0, 12.5] });
    const d = Math.hypot(a.pos[0] - 12.5, a.pos[2] - 12.5);
    expect(d).toBeLessThanOrEqual(2.3);
    expect(d).toBeGreaterThan(1.5);
  });

  it('wandert, bleibt auf begehbaren Feldern und ist reproduzierbar', () => {
    const blocked = (x: number, z: number) => (x + z) % 5 === 0 && x > 3;
    const grid = createFlatNavGrid([16, 16], blocked);
    const trace = () => {
      const a = createNavAgent('g1', [1.5, 0, 1.5], 'wander');
      const rand = lcg(42);
      const seen: Vec3[] = [];
      for (let i = 0; i < 600; i += 1) {
        stepNavAgent(a, { grid, dt: 0.05, rand });
        seen.push(a.pos);
        const [cx, , cz] = grid.cellOf(a.pos);
        expect(grid.isWalkable(cx, 0, cz)).toBe(true);
      }
      return seen;
    };
    const t1 = trace();
    expect(Math.hypot(t1.at(-1)![0] - 1.5, t1.at(-1)![2] - 1.5)).toBeGreaterThan(1);
    expect(trace()).toEqual(t1);
  });

  it('weicht einer Figur im Weg aus', () => {
    const grid = createFlatNavGrid([16, 16], () => false);
    const a = createNavAgent('g1', [1.5, 0, 8.5]);
    setNavMode(a, 'goto', [14.5, 0, 8.5]);
    let minD = Infinity;
    const blocker: Vec3 = [7.5, 0, 8.5];
    const rand = lcg(1);
    for (let i = 0; i < 400; i += 1) {
      stepNavAgent(a, { grid, dt: 0.05, rand, others: [blocker], config: { avoidRadius: 1.4 } });
      minD = Math.min(minD, Math.hypot(a.pos[0] - blocker[0], a.pos[2] - blocker[2]));
    }
    expect(minD).toBeGreaterThan(0.3);
    expect(Math.hypot(a.pos[0] - 14.5, a.pos[2] - 8.5)).toBeLessThan(0.5);
    expect(navAgentPose(a).id).toBe('g1');
  });
});

describe('Wegfindung: träges Raster in Streaming-Welten (#2230)', () => {
  const grid = () => {
    const g = new VoxelWorldGrid('nav-test', STREAMING_VOXEL_WORLD_BOUNDS, [], { streaming: true });
    for (const cy of [0, 1, 2]) for (const cx of [6, 7]) g.ensureChunk([cx, cy, 6]);
    return g;
  };
  /** Boden der Spalte, wie ihn eine Figur sieht. */
  const floor = (nav: LazyVoxelNavGrid, x: number, z: number) => {
    for (let y = 40; y > 1; y -= 1) if (nav.isWalkable(x, y, z)) return y;
    return null;
  };

  it('findet Wege im Geladenen und erzeugt dabei keine Chunks', () => {
    const g = grid();
    const nav = new LazyVoxelNavGrid(g, { height: 0.9 });
    const before = g.chunks.size;
    const spots: Vec3[] = [];
    for (let x = 97; x < 127; x += 1) {
      const y = floor(nav, x, 104);
      if (y !== null) spots.push([x + 0.5, y, 104.5]);
    }
    expect(spots.length).toBeGreaterThan(5);
    const path = findPath(nav, spots[0]!, spots[4]!, { maxNodes: 400 });
    expect(path.points.length).toBeGreaterThan(1);
    findPath(nav, spots[0]!, [spots[0]![0], spots[0]![1], 300], { maxNodes: 400 });
    expect(g.chunks.size).toBe(before);
    expect(nav.isWalkable(300, 10, 300)).toBe(false);
  });

  it('merkt sich nichts über ungeladenes Gebiet und sieht Bauten nach `forget`', () => {
    const g = grid();
    const nav = new LazyVoxelNavGrid(g, { height: 0.9 });
    expect(floor(nav, 130, 104)).toBeNull();
    for (const cy of [0, 1, 2]) g.ensureChunk([8, cy, 6]);
    const spot = [...Array(14).keys()].map((i) => [129 + i, floor(nav, 129 + i, 104)] as const).find(([, y]) => y !== null)!;
    expect(spot).toBeDefined();
    const chunk = g.getChunk([Math.floor(spot[0] / 16), Math.floor(spot[1]! / 16), 6])!;
    chunk.blocks[((spot[1]! & 15) << 8) | (8 << 4) | (spot[0] & 15)] = BLOCK_STONE;
    expect(nav.isWalkable(spot[0], spot[1]!, 104)).toBe(true);
    nav.forget();
    expect(nav.isWalkable(spot[0], spot[1]!, 104)).toBe(false);
  });
});
