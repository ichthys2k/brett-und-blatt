import {
  BLOCK_AIR,
  BLOCK_DIRT,
  BLOCK_GRASS,
  BLOCK_STONE,
  BLOCK_WATER,
  CHUNK_SIZE,
  CHUNK_VOLUME,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  VoxelWorldGrid,
  buildChunkMeshData,
  chunkIndex,
  createVoxelCharacterState,
  emptyWorldInput,
  generateVoxelChunk,
  indexToLocal,
  isValidVoxelDelta,
  parseVoxelDeltas,
  raycastVoxel,
  serializeVoxelDeltas,
  stepVoxelCharacter,
  wouldBlockOverlapPlayer,
  buildLitChunkMeshData,
  collectLightRegion,
  enumerateChunkCoords,
  type ChunkData,
} from '@brett-und-blatt/welt3d/light';
import { VoxelMesherPool } from '@brett-und-blatt/welt3d';
import { describe, expect, it } from 'vitest';

function makeEmptyChunk(cx = 0, cy = 0, cz = 0, revision = 1): ChunkData {
  return {
    coord: [cx, cy, cz],
    blocks: new Uint8Array(CHUNK_VOLUME),
    revision,
  };
}

describe('welt3d Voxel-Chunk-Engine (#1620)', () => {
  it('generiert Chunks deterministisch mit Grundgestein bei y=0, Wasser und Bäumen', () => {
    const c1 = generateVoxelChunk([0, 0, 0], 'seed-alpha');
    const c2 = generateVoxelChunk([0, 0, 0], 'seed-alpha');
    const c3 = generateVoxelChunk([0, 0, 0], 'seed-beta');

    expect(c1.blocks).toHaveLength(CHUNK_VOLUME);
    expect(Array.from(c1.blocks)).toEqual(Array.from(c2.blocks));
    expect(Array.from(c1.blocks)).not.toEqual(Array.from(c3.blocks));

    // Grundgestein bei y=0 immer solid (Stein)
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        expect(c1.blocks[chunkIndex(x, 0, z)]).toBe(BLOCK_STONE);
      }
    }

    // Über alle Chunks existiert mindestens Erde/Gras/Wasser oder Laub
    const grid = new VoxelWorldGrid('seed-alpha', DEFAULT_VOXEL_WORLD_BOUNDS);
    expect(grid.chunks.size).toBe(27); // 3 × 3 Chunks waagerecht, drei Ebenen (Welthöhe 48)
    expect(grid.setBlock(8, 0, 8, BLOCK_AIR)).toBeNull(); // y=0 unzerstörbar
    const spawn = grid.findSpawnPoint(8, 8);
    expect(spawn[1]).toBeGreaterThanOrEqual(2);
    expect(grid.getBlock(Math.floor(spawn[0]), Math.floor(spawn[1]), Math.floor(spawn[2]))).toBe(BLOCK_AIR);
  });

  it('verschmilzt eine 16×16-Ebene im Greedy Mesher auf genau 1 Quad pro Seite und culls Innenseiten', () => {
    const chunk = makeEmptyChunk(0, 0, 0);
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        chunk.blocks[chunkIndex(x, 4, z)] = BLOCK_STONE;
      }
    }
    const mesh = buildChunkMeshData(chunk);
    // 6 Seiten (oben, unten, +X, -X, +Z, -Z), je Seite exakt 1 Quad -> 6 Quads / 12 Dreiecke!
    expect(mesh.opaque.quadCount).toBe(6);
    expect(mesh.opaque.triangleCount).toBe(12);
    expect(mesh.water.quadCount).toBe(0);

    // Angrenzender Nachbarblock über x=15 culls +X komplett auf dem betroffenen Feld
    const neighborPx = makeEmptyChunk(1, 0, 0);
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      neighborPx.blocks[chunkIndex(0, 4, z)] = BLOCK_STONE;
    }
    const culledMesh = buildChunkMeshData(chunk, { px: neighborPx.blocks });
    expect(culledMesh.opaque.quadCount).toBe(5);
  });

  it('trennt Wasser sauber vom opaken Mesh und verschmilzt ungleiche Vertex-AO-Kanten nicht schräg', () => {
    const chunk = makeEmptyChunk(0, 0, 0);
    for (let x = 0; x < 6; x += 1) {
      chunk.blocks[chunkIndex(x, 2, 4)] = BLOCK_STONE;
    }
    // Einzelner Stufenblock direkt über x=0 erzeugt geringere AO an der Ecke (0,2,4) vs (1..5,2,4)
    chunk.blocks[chunkIndex(0, 3, 4)] = BLOCK_STONE;
    // Wasser daneben
    chunk.blocks[chunkIndex(3, 2, 6)] = BLOCK_WATER;
    chunk.blocks[chunkIndex(4, 2, 6)] = BLOCK_WATER;

    const mesh = buildChunkMeshData(chunk);
    expect(mesh.opaque.quadCount).toBeGreaterThan(6);
    expect(mesh.water.quadCount).toBe(6); // 2 schwebende Wasserblöcke -> 6 gemergte Außenseiten (Innenflächen gecullt)
    expect(mesh.opaque.colors.some((c) => c < 0.99)).toBe(true);
  });

  it('liefert im VoxelMesherPool im Sync-Fallback Ergebnisse und verwirft veraltete Revisionen', () => {
    const pool = new VoxelMesherPool({ forceSync: true });
    expect(pool.workerCount).toBe(0);
    const chunk = makeEmptyChunk(0, 0, 0, 1);
    chunk.blocks[chunkIndex(2, 2, 2)] = BLOCK_GRASS;

    const received: number[] = [];
    pool.requestMesh(chunk, undefined, (res) => {
      received.push(res.revision);
    });
    chunk.revision = 2;
    pool.requestMesh(chunk, undefined, (res) => {
      received.push(res.revision);
    });
    expect(received).toEqual([1, 2]);
    pool.dispose();
  });

  it('trifft via DDA-Raycast in allen 6 Raumrichtungen + Diagonalen inklusive Place-Normale und maxDistance', () => {
    const world = new VoxelWorldGrid('ray-seed');
    // Freie Zelle bei (8, 22, 8), Zielblock 3 Blöcke entfernt in jeder Achse
    for (let y = 18; y <= 26; y += 1) {
      for (let z = 3; z <= 13; z += 1) {
        for (let x = 3; x <= 13; x += 1) {
          world.setBlock(x, y, z, BLOCK_AIR);
        }
      }
    }

    const targets: readonly [number, number, number, readonly [number, number, number], readonly [number, number, number]][] = [
      [12, 22, 8, [1, 0, 0], [-1, 0, 0]],
      [4, 22, 8, [-1, 0, 0], [1, 0, 0]],
      [8, 26, 8, [0, 1, 0], [0, -1, 0]],
      [8, 18, 8, [0, -1, 0], [0, 1, 0]],
      [8, 22, 12, [0, 0, 1], [0, 0, -1]],
      [8, 22, 4, [0, 0, -1], [0, 0, 1]],
    ];
    for (const [bx, by, bz] of targets) {
      world.setBlock(bx, by, bz, BLOCK_STONE);
    }

    const q = (x: number, y: number, z: number) => world.getBlock(x, y, z);
    for (const [bx, by, bz, dir, expectedNormal] of targets) {
      const hit = raycastVoxel([8.5, 22.5, 8.5], dir, 6, q);
      expect(hit).not.toBeNull();
      expect(hit!.blockPos).toEqual([bx, by, bz]);
      expect(hit!.normal).toEqual(expectedNormal);
      expect(hit!.placePos).toEqual([
        bx + expectedNormal[0],
        by + expectedNormal[1],
        bz + expectedNormal[2],
      ]);
      // Zu kurze Reichweite liefert null
      expect(raycastVoxel([8.5, 22.5, 8.5], dir, 2.0, q)).toBeNull();
    }

    // Diagonaler Treffer
    world.setBlock(10, 22, 10, BLOCK_DIRT);
    const diagHit = raycastVoxel([8.5, 22.5, 8.5], [1, 0, 1], 6, q);
    expect(diagHit?.blockPos).toEqual([10, 22, 10]);
  });

  it('bewegt, kollidiert, springt und schwimmt deterministisch per AABB-Sweep', () => {
    const empty = makeEmptyChunk(0, 0, 0);
    // Boden bei y=10, Wand bei x=12, Wasserbecken bei z=12..14 (y=10)
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        if (z >= 11 && z <= 13 && x >= 4 && x <= 7) {
          empty.blocks[chunkIndex(x, 9, z)] = BLOCK_STONE;
          empty.blocks[chunkIndex(x, 10, z)] = BLOCK_WATER;
        } else {
          empty.blocks[chunkIndex(x, 10, z)] = BLOCK_STONE;
        }
      }
    }
    empty.blocks[chunkIndex(11, 11, 5)] = BLOCK_STONE;
    empty.blocks[chunkIndex(11, 12, 5)] = BLOCK_STONE;

    const getBlock = (wx: number, wy: number, wz: number) => {
      const ix = Math.floor(wx);
      const iy = Math.floor(wy);
      const iz = Math.floor(wz);
      if (ix < 0 || ix >= CHUNK_SIZE || iy < 0 || iy >= CHUNK_SIZE || iz < 0 || iz >= CHUNK_SIZE) {
        return iy < 0 ? BLOCK_STONE : BLOCK_AIR;
      }
      return empty.blocks[chunkIndex(ix, iy, iz)]!;
    };

    let state = createVoxelCharacterState([8.5, 11.5, 5.5]);
    for (let i = 0; i < 40; i += 1) {
      state = stepVoxelCharacter(state, emptyWorldInput(), 0, 1 / 60, getBlock);
    }
    expect(state.grounded).toBe(true);
    expect(state.pos[1]).toBeCloseTo(11, 3);

    // Gegen Wand bei x=11 laufen (+X -> move=[1,0], yaw=0)
    for (let i = 0; i < 60; i += 1) {
      state = stepVoxelCharacter(state, { ...emptyWorldInput(), move: [1, 0] }, 0, 1 / 60, getBlock);
    }
    expect(state.pos[0]).toBeLessThanOrEqual(10.71);

    // Sprung hebt Figur an
    state = stepVoxelCharacter(state, { ...emptyWorldInput(), jumpPressed: true, jumpHeld: true }, 0, 1 / 60, getBlock);
    expect(state.vel[1]).toBeGreaterThan(5);
    expect(wouldBlockOverlapPlayer(10, 11, 5, [10.5, 11, 5.5])).toBe(true);
    expect(wouldBlockOverlapPlayer(13, 11, 5, [10.5, 11, 5.5])).toBe(false);

    // Schwimmen im Wasser
    let swim = createVoxelCharacterState([5.5, 10.2, 12.5]);
    swim = stepVoxelCharacter(swim, { ...emptyWorldInput(), jumpHeld: true }, 0, 1 / 60, getBlock);
    expect(swim.inWater).toBe(true);
    expect(swim.vel[1]).toBeGreaterThan(0);
  });

  it('serialisiert, parst und validiert kompakte Chunk-Deltas inkl. Koordinaten-Helfer', () => {
    const idx = chunkIndex(4, 9, 12);
    expect(indexToLocal(idx)).toEqual([4, 9, 12]);

    const deltas = [
      [0, 0, 0, idx, BLOCK_STONE] as const,
      [-1, 1, 0, chunkIndex(15, 2, 1), BLOCK_GRASS] as const,
    ];
    const encoded = serializeVoxelDeltas(deltas);
    const decoded = parseVoxelDeltas(encoded);
    expect(decoded).toEqual(deltas);

    // Ungültige Einträge (Grundgestein y=0, außerhalb, ungültiger Blocktyp) werden ignoriert
    const tainted = JSON.stringify([
      [0, 0, 0, chunkIndex(1, 0, 1), BLOCK_AIR],
      [99, 0, 0, idx, BLOCK_STONE],
      [0, 0, 0, idx, 99],
      [0, 0, 0, idx, BLOCK_DIRT],
    ]);
    expect(parseVoxelDeltas(tainted)).toEqual([[0, 0, 0, idx, BLOCK_DIRT]]);
  });
});

describe('Delta-Tupel mit Zustand (WA-N)', () => {
  const idx = chunkIndex(4, 9, 12);

  it('akzeptiert 5er-Tupel (alte Stände) und 6er-Tupel mit meta 0..255', () => {
    expect(isValidVoxelDelta([0, 0, 0, idx, BLOCK_STONE])).toBe(true);
    expect(isValidVoxelDelta([0, 0, 0, idx, BLOCK_STONE, 0])).toBe(true);
    expect(isValidVoxelDelta([0, 0, 0, idx, BLOCK_STONE, 255])).toBe(true);
  });

  it('weist ungültiges meta und falsche Längen ab', () => {
    expect(isValidVoxelDelta([0, 0, 0, idx, BLOCK_STONE, 256])).toBe(false);
    expect(isValidVoxelDelta([0, 0, 0, idx, BLOCK_STONE, -1])).toBe(false);
    expect(isValidVoxelDelta([0, 0, 0, idx, BLOCK_STONE, 1.5])).toBe(false);
    expect(isValidVoxelDelta([0, 0, 0, idx, BLOCK_STONE, '1'])).toBe(false);
    expect(isValidVoxelDelta([0, 0, 0, idx, BLOCK_STONE, 1, 2])).toBe(false);
    expect(isValidVoxelDelta([0, 0, 0, idx])).toBe(false);
  });

  it('parseVoxelDeltas behält meta ungleich 0 und lässt 5er-Stände unverändert', () => {
    const raw = JSON.stringify([
      [0, 0, 0, idx, BLOCK_STONE],
      [0, 0, 0, idx + 1, BLOCK_DIRT, 7],
      [0, 0, 0, idx + 2, BLOCK_DIRT, 0],
      [0, 0, 0, idx + 3, BLOCK_DIRT, 300],
    ]);
    expect(parseVoxelDeltas(raw)).toEqual([
      [0, 0, 0, idx, BLOCK_STONE],
      [0, 0, 0, idx + 1, BLOCK_DIRT, 7],
      [0, 0, 0, idx + 2, BLOCK_DIRT],
    ]);
  });

  it('das Gitter nimmt 6er-Deltas an und setzt den Block', () => {
    const grid = new VoxelWorldGrid('seed');
    const dirty = grid.applyDelta([0, 1, 0, idx, BLOCK_STONE, 3]);
    expect(dirty.length).toBeGreaterThan(0);
    const [lx, ly, lz] = indexToLocal(idx);
    expect(grid.getBlock(lx, CHUNK_SIZE + ly, lz)).toBe(BLOCK_STONE);
  });
});

describe('Licht im Mesher (#1842)', () => {
  it('liefert ohne Lichtfeld aLight = (1, 0) je Ecke und verschmilzt wie bisher', () => {
    const chunk = makeEmptyChunk(0, 0, 0);
    for (let z = 0; z < CHUNK_SIZE; z += 1) for (let x = 0; x < CHUNK_SIZE; x += 1) chunk.blocks[chunkIndex(x, 4, z)] = BLOCK_STONE;
    const mesh = buildChunkMeshData(chunk);
    expect(mesh.opaque.lights.length).toBe((mesh.opaque.positions.length / 3) * 2);
    for (let i = 0; i < mesh.opaque.lights.length; i += 2) {
      expect(mesh.opaque.lights[i]).toBe(1);
      expect(mesh.opaque.lights[i + 1]).toBe(0);
    }
    expect(mesh.opaque.quadCount).toBe(6);
  });

  it('liefert mit Licht aLight im Bereich 0..1 und wächst auf der Startwelt um höchstens 50 % Dreiecke', () => {
    const grid = new VoxelWorldGrid('kloetzchenland', DEFAULT_VOXEL_WORLD_BOUNDS);
    let plain = 0;
    let lit = 0;
    let darker = 0;
    for (const coord of enumerateChunkCoords(DEFAULT_VOXEL_WORLD_BOUNDS)) {
      const chunk = grid.getChunk(coord)!;
      const region = collectLightRegion(coord, (c) => grid.getChunk(c), DEFAULT_VOXEL_WORLD_BOUNDS.minCy, DEFAULT_VOXEL_WORLD_BOUNDS.maxCy);
      const neighbors = {
        px: grid.getChunk([coord[0] + 1, coord[1], coord[2]])?.blocks ?? null,
        nx: grid.getChunk([coord[0] - 1, coord[1], coord[2]])?.blocks ?? null,
        py: grid.getChunk([coord[0], coord[1] + 1, coord[2]])?.blocks ?? null,
        ny: grid.getChunk([coord[0], coord[1] - 1, coord[2]])?.blocks ?? null,
        pz: grid.getChunk([coord[0], coord[1], coord[2] + 1])?.blocks ?? null,
        nz: grid.getChunk([coord[0], coord[1], coord[2] - 1])?.blocks ?? null,
      };
      const a = buildChunkMeshData(chunk, neighbors);
      const b = buildLitChunkMeshData(chunk, neighbors, region);
      plain += a.opaque.triangleCount + a.water.triangleCount;
      lit += b.opaque.triangleCount + b.water.triangleCount;
      for (const sub of [b.opaque, b.water]) {
        expect(sub.lights.length).toBe((sub.positions.length / 3) * 2);
        for (const v of sub.lights) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
        for (let i = 0; i < sub.lights.length; i += 2) if (sub.lights[i]! < 1) darker += 1;
      }
    }
    const growth = lit / plain - 1;
    console.info(`[licht] Dreiecke Startwelt: ohne Licht ${plain}, mit Licht ${lit} (+${(growth * 100).toFixed(1)} %)`);
    expect(darker).toBeGreaterThan(0); // Schatten unter Bäumen, Dächern und in Höhlen
    expect(growth).toBeLessThanOrEqual(0.5);
  });
});
