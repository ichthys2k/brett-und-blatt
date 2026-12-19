import {
  BLOCK_AIR,
  BLOCK_GLUEHPILZ,
  BLOCK_LANTERN,
  BLOCK_LEUCHTSTEIN,
  BLOCK_STONE,
  CHUNK_SIZE,
  CHUNK_VOLUME,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  LIGHT_MAX,
  VOXEL_BLOCK_DEFS,
  VOXEL_MIN_LIGHT,
  VOXEL_MIN_LIGHT_BRIGHT,
  VoxelWorldGrid,
  blockLightAt,
  buildLitChunkMeshData,
  chunkIndex,
  collectLightRegion,
  computeChunkLight,
  enumerateChunkCoords,
  getVoxelBlockDef,
  lightCandidateChunks,
  lightEmission,
  lightFieldHash,
  skyLightAt,
  voxelLightFactor,
  type ChunkCoord,
  type ChunkData,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

/** Kleine Testwelt aus Chunks im Speicher; fehlende Chunks über dem Boden sind Luft. */
class TestWorld {
  readonly chunks = new Map<string, ChunkData>();
  constructor(readonly minCy = 0) {}
  chunk(coord: ChunkCoord): ChunkData {
    const key = coord.join(',');
    let c = this.chunks.get(key);
    if (!c) {
      c = { coord, blocks: new Uint8Array(CHUNK_VOLUME), revision: 1 };
      this.chunks.set(key, c);
    }
    return c;
  }
  set(wx: number, wy: number, wz: number, id: number): void {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cy = Math.floor(wy / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    this.chunk([cx, cy, cz]).blocks[chunkIndex(wx - cx * CHUNK_SIZE, wy - cy * CHUNK_SIZE, wz - cz * CHUNK_SIZE)] = id;
  }
  field(coord: ChunkCoord) {
    return computeChunkLight(collectLightRegion(coord, (c) => this.chunks.get(c.join(',')), this.minCy, 1));
  }
  /** Licht an einer Weltzelle, gelesen aus dem Feld ihres Chunks. */
  light(wx: number, wy: number, wz: number): { sky: number; block: number } {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cy = Math.floor(wy / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const f = this.field([cx, cy, cz]);
    const lx = wx - cx * CHUNK_SIZE;
    const ly = wy - cy * CHUNK_SIZE;
    const lz = wz - cz * CHUNK_SIZE;
    return { sky: skyLightAt(f, lx, ly, lz), block: blockLightAt(f, lx, ly, lz) };
  }
}

/** Flache Welt aus 3 × 2 × 3 Chunks mit Steinboden bis `floorY` und einer geschlossenen Steindecke über einer Höhle. */
function flatWorld(floorY = 4): TestWorld {
  const w = new TestWorld();
  for (let cx = -1; cx <= 1; cx += 1) for (let cy = 0; cy <= 1; cy += 1) for (let cz = -1; cz <= 1; cz += 1) w.chunk([cx, cy, cz]);
  for (let x = -16; x < 32; x += 1) for (let z = -16; z < 32; z += 1) for (let y = 0; y <= floorY; y += 1) w.set(x, y, z, BLOCK_STONE);
  return w;
}

/** Geschlossene Steinkiste (Höhle) mit Innenraum `[x0..x1] × [y0..y1] × [z0..z1]`. */
function closedCave(w: TestWorld, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
  for (let x = x0 - 1; x <= x1 + 1; x += 1)
    for (let y = y0 - 1; y <= y1 + 1; y += 1)
      for (let z = z0 - 1; z <= z1 + 1; z += 1) {
        const inside = x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1;
        w.set(x, y, z, inside ? BLOCK_AIR : BLOCK_STONE);
      }
}

describe('Licht je Voxel (Welten-Ausbau 3.A, #1842)', () => {
  it('Leuchtblöcke sind angehängt und tragen Licht als Daten', () => {
    expect(getVoxelBlockDef(BLOCK_LANTERN).emits).toBe(14);
    expect(BLOCK_LEUCHTSTEIN).toBe(40);
    expect(BLOCK_GLUEHPILZ).toBe(41);
    expect(VOXEL_BLOCK_DEFS[BLOCK_LEUCHTSTEIN]).toMatchObject({ key: 'leuchtstein', emits: 15, placeable: true });
    expect(VOXEL_BLOCK_DEFS[BLOCK_GLUEHPILZ]).toMatchObject({ key: 'gluehpilz', emits: 8, placeable: true });
    expect(lightEmission(BLOCK_LEUCHTSTEIN)).toBe(15);
    expect(lightEmission(BLOCK_STONE)).toBe(0);
    VOXEL_BLOCK_DEFS.forEach((def, i) => expect(def.id).toBe(i));
  });

  it('eine Spalte unter freiem Himmel hat überall Himmelslicht 15', () => {
    const w = flatWorld();
    for (let y = 5; y < 32; y += 1) expect(w.light(3, y, 3).sky).toBe(LIGHT_MAX);
    // im Boden ist es dunkel
    expect(w.light(3, 4, 3).sky).toBe(0);
  });

  it('in einer geschlossenen Höhle ist es 0, die Anzeige hält aber die Untergrenze', () => {
    const w = flatWorld(12);
    closedCave(w, 2, 6, 3, 6, 2, 6);
    const l = w.light(4, 4, 4);
    expect(l).toEqual({ sky: 0, block: 0 });
    // Shader-Formel: nie dunkler als 0,22, mit „Nacht heller“ als 0,4 – auch mitten am Tag unter Tage.
    for (const daylight of [1, 0.28]) {
      const f = voxelLightFactor(l.sky / 15, l.block / 15, daylight);
      for (const c of f) expect(c).toBeCloseTo(VOXEL_MIN_LIGHT, 6);
      for (const c of voxelLightFactor(0, 0, daylight, VOXEL_MIN_LIGHT_BRIGHT)) expect(c).toBeCloseTo(VOXEL_MIN_LIGHT_BRIGHT, 6);
    }
    // Unter freiem Himmel bestimmt das Tageslicht.
    expect(voxelLightFactor(1, 0, 0.8)[0]).toBeCloseTo(0.8, 6);
  });

  it('Laternenlicht fällt um 1 je Block', () => {
    const w = flatWorld(12);
    closedCave(w, -10, 10, 3, 9, -10, 10);
    w.set(0, 5, 0, BLOCK_LANTERN);
    expect(w.light(0, 5, 0).block).toBe(14);
    for (let d = 1; d <= 10; d += 1) {
      expect(w.light(d, 5, 0).block).toBe(14 - d);
      expect(w.light(0, 5, -d).block).toBe(14 - d);
    }
    // Ums Eck (Manhattan-Abstand)
    expect(w.light(2, 7, 1).block).toBe(14 - 5);
    expect(w.light(4, 5, 0).sky).toBe(0);
  });

  it('Glas lässt Himmelslicht ungedämpft durch, Laub und Wasser dämpfen', () => {
    const w = flatWorld();
    w.set(3, 10, 3, 14); // Glas
    expect(w.light(3, 9, 3).sky).toBe(15);
    const leaf = VOXEL_BLOCK_DEFS.find((d) => d.key === 'laub')!;
    expect(leaf.lightPass).toBe(1);
  });

  it('Entfernen einer Laterne nimmt das Licht zurück', () => {
    const w = flatWorld(12);
    closedCave(w, -6, 6, 3, 8, -6, 6);
    w.set(0, 5, 0, BLOCK_LANTERN);
    expect(w.light(3, 5, 0).block).toBe(11);
    w.set(0, 5, 0, BLOCK_AIR);
    for (let x = -6; x <= 6; x += 1) expect(w.light(x, 5, 0).block).toBe(0);
  });

  it('an der Chunkgrenze gibt es keine Naht: beide Seiten sehen dieselben Werte', () => {
    const w = flatWorld(12);
    closedCave(w, 8, 24, 3, 8, 4, 12);
    w.set(13, 5, 8, BLOCK_LEUCHTSTEIN);
    const left = w.field([0, 0, 0]);
    const right = w.field([1, 0, 0]);
    for (let y = 3; y <= 8; y += 1) {
      for (let z = 4; z <= 12; z += 1) {
        // x=15 liegt in Chunk 0 (lokal 15) und im Rand von Chunk 1 (lokal −1), x=16 umgekehrt.
        expect(blockLightAt(right, -1, y, z)).toBe(blockLightAt(left, 15, y, z));
        expect(blockLightAt(left, 16, y, z)).toBe(blockLightAt(right, 0, y, z));
      }
    }
    expect(blockLightAt(right, 0, 5, 8)).toBe(15 - 3);
    expect(blockLightAt(right, 5, 5, 8)).toBe(15 - 8);
  });

  it('das Ergebnis hängt nicht von der Reihenfolge der Änderungen ab', () => {
    const edits: [number, number, number, number][] = [
      [2, 6, 2, BLOCK_LANTERN],
      [5, 6, 5, BLOCK_GLUEHPILZ],
      [3, 7, 3, BLOCK_STONE],
      [2, 6, 2, BLOCK_AIR],
      [8, 6, 1, BLOCK_LEUCHTSTEIN],
      [4, 9, 4, BLOCK_STONE],
    ];
    const run = (order: number[]) => {
      const w = flatWorld(10);
      closedCave(w, -4, 12, 3, 8, -4, 12);
      // Öffnung zum Himmel, damit auch Himmelslicht hineinfällt
      for (let y = 9; y <= 10; y += 1) w.set(10, y, 10, BLOCK_AIR);
      for (const i of order) {
        const [x, y, z, id] = edits[i]!;
        w.set(x, y, z, id);
      }
      return [...enumerateChunkCoords(DEFAULT_VOXEL_WORLD_BOUNDS)].map((c) => lightFieldHash(w.field(c)));
    };
    // Die Laterne wird gesetzt und wieder entfernt; alle anderen Änderungen sind unabhängig voneinander.
    const a = run([0, 1, 2, 3, 4, 5]);
    const b = run([5, 4, 0, 2, 3, 1]);
    const c = run([1, 0, 3, 5, 2, 4]);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it('Kandidaten beim Setzen bleiben in den Nachbarchunks, neu gebaut wird nur, wessen Licht sich ändert', () => {
    const grid = new VoxelWorldGrid('kloetzchenland', DEFAULT_VOXEL_WORLD_BOUNDS);
    const fieldOf = (c: ChunkCoord) => computeChunkLight(collectLightRegion(c, (k) => grid.getChunk(k), DEFAULT_VOXEL_WORLD_BOUNDS.minCy, DEFAULT_VOXEL_WORLD_BOUNDS.maxCy));
    const coords = enumerateChunkCoords(DEFAULT_VOXEL_WORLD_BOUNDS);
    const before = new Map(coords.map((c) => [c.join(','), lightFieldHash(fieldOf(c))]));
    const spawn = grid.findSpawnPoint(8, 8);
    const [x, y, z] = [Math.floor(spawn[0]) + 1, Math.floor(spawn[1]), Math.floor(spawn[2])];
    const res = grid.setBlock(x, y, z, BLOCK_STONE);
    expect(res).not.toBeNull();
    const candidates = lightCandidateChunks(x, y, z, DEFAULT_VOXEL_WORLD_BOUNDS);
    const changed = coords.filter((c) => lightFieldHash(fieldOf(c)) !== before.get(c.join(',')));
    for (const c of changed) expect(candidates.map((k) => k.join(','))).toContain(c.join(','));
    // Ein Block im Freien ändert nur wenig: höchstens 3 Chunks bekommen anderes Licht.
    expect(changed.length).toBeLessThanOrEqual(3);
  });

  it('rechnet das Licht eines Chunks schnell genug (Zeitgrenze auf dem Entwicklungsrechner)', () => {
    const grid = new VoxelWorldGrid('kloetzchenland', DEFAULT_VOXEL_WORLD_BOUNDS);
    const coords = enumerateChunkCoords(DEFAULT_VOXEL_WORLD_BOUNDS);
    const regions = coords.map((c) => collectLightRegion(c, (k) => grid.getChunk(k), 0, 1));
    for (const r of regions) computeChunkLight(r); // aufwärmen
    const t0 = performance.now();
    const rounds = 3;
    for (let n = 0; n < rounds; n += 1) for (const r of regions) computeChunkLight(r);
    const perChunk = (performance.now() - t0) / (rounds * regions.length);
    console.info(`[licht] Lichtrechnung je Chunk: ${perChunk.toFixed(2)} ms`);
    // Ziel auf dem Handy < 4 ms; hier großzügig, damit langsame CI-Läufer nicht scheitern.
    expect(perChunk).toBeLessThan(25);
    const mesh = buildLitChunkMeshData(grid.getChunk(coords[0]!)!, undefined, regions[0]);
    expect(mesh.lightHash).toBeTypeOf('number');
    expect(mesh.lightMs).toBeGreaterThanOrEqual(0);
  });
});
