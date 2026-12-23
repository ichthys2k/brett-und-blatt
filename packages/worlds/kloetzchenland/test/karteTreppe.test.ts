import { CAVE_SURFACE, stepCaveView, type CaveView } from '@brett-und-blatt/hud/light';
import { BLOCK_AIR, BLOCK_STONE, VoxelWorldGrid, mapCellGetter, mapRoofed, voxelBoundsFor } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

/* Höhenautomatik der Karten auf echten Blöcken: eine Wendeltreppe in den Fels hinab und wieder hinauf. */

const TOP = 40;
const STEPS = 20;
/** Acht Felder um die Mitte, je Schritt eine Stufe tiefer. */
const RING: readonly (readonly [number, number])[] = [[0, -3], [2, -2], [3, 0], [2, 2], [0, 3], [-2, 2], [-3, 0], [-2, -2]];

describe('Höhenautomatik auf der Wendeltreppe', () => {
  it('schaltet beim Hinabsteigen auf die eigene Ebene und beim Hinaufsteigen zurück', () => {
    const grid = new VoxelWorldGrid('treppe', voxelBoundsFor(1, true), [], { streaming: true });
    for (let x = 0; x < 16; x += 1) for (let z = 0; z < 16; z += 1) for (let y = 1; y < 64; y += 1) grid.setBlock(x, y, z, y <= TOP ? BLOCK_STONE : BLOCK_AIR);
    const path = Array.from({ length: STEPS + 1 }, (_, i) => {
      const [dx, dz] = RING[i % RING.length]!;
      return [8 + dx, TOP + 1 - i, 8 + dz] as const;
    });
    // Jede Stufe mit drei Blöcken Kopffreiheit aushauen; die nächste Windung liegt darüber.
    for (const [x, y, z] of path) for (let dy = 0; dy < 3; dy += 1) grid.setBlock(x, y + dy, z, BLOCK_AIR);
    const get = mapCellGetter((c) => grid.getChunk(c));

    let view: CaveView = CAVE_SURFACE;
    const walk = (points: typeof path) => {
      for (const [x, y, z] of points) {
        // Mehrere Takte je Stufe, wie beim Gehen.
        for (let t = 0; t < 4; t += 1) view = stepCaveView(view, { depth: TOP + 1 - y, roofed: mapRoofed(get, [x + 0.5, y, z + 0.5]), y });
      }
    };
    expect(view.level).toBeNull();
    walk(path);
    expect(view.level).toBe(TOP + 1 - STEPS);
    walk([...path].reverse());
    expect(view.level).toBeNull();
  });
});
