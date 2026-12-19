import {
  BLOCK_AIR,
  BLOCK_GLASS,
  BLOCK_HALBSTUFE_PLANKEN,
  BLOCK_STONE,
  BLOCK_TUER_HOLZ,
  BLOCK_WATER,
  BLOCK_ZAUN_HOLZ,
  CHUNK_SIZE,
  CHUNK_VOLUME,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  FLUID_CELLS_PER_FRAME,
  FLUID_SOURCE_LEVEL,
  FluidUpdateQueue,
  VoxelWorldGrid,
  buildLitChunkMeshData,
  chunkIndex,
  collectLightRegion,
  enumerateChunkCoords,
  fluidAt,
  fluidCandidateChunks,
  fluidCurrentAt,
  fluidFallingAt,
  fluidFieldHash,
  fluidLevelAt,
  flowLevels,
  pointInFluid,
  type ChunkCoord,
  type ChunkData,
  type VoxelBlockQuery,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';

/** Kleine Testwelt aus Chunks im Speicher (3 × 2 × 3 Chunks), Steinboden bis `floorY`. */
class TestWorld {
  readonly chunks = new Map<string, ChunkData>();
  constructor(floorY = 4) {
    for (let cx = -1; cx <= 1; cx += 1)
      for (let cy = 0; cy <= 1; cy += 1)
        for (let cz = -1; cz <= 1; cz += 1) this.chunks.set(`${cx},${cy},${cz}`, { coord: [cx, cy, cz], blocks: new Uint8Array(CHUNK_VOLUME), revision: 1 });
    for (let x = -16; x < 32; x += 1) for (let z = -16; z < 32; z += 1) for (let y = 0; y <= floorY; y += 1) this.set(x, y, z, BLOCK_STONE);
  }
  set(wx: number, wy: number, wz: number, id: number): void {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cy = Math.floor(wy / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const c = this.chunks.get(`${cx},${cy},${cz}`)!;
    c.blocks[chunkIndex(wx - cx * CHUNK_SIZE, wy - cy * CHUNK_SIZE, wz - cz * CHUNK_SIZE)] = id;
  }
  get(wx: number, wy: number, wz: number): number {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cy = Math.floor(wy / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const c = this.chunks.get(`${cx},${cy},${cz}`);
    return c ? c.blocks[chunkIndex(wx - cx * CHUNK_SIZE, wy - cy * CHUNK_SIZE, wz - cz * CHUNK_SIZE)]! : BLOCK_AIR;
  }
  region(coord: ChunkCoord) {
    return collectLightRegion(coord, (c) => this.chunks.get(c.join(',')), 0, 1);
  }
  flow(coord: ChunkCoord) {
    return flowLevels(this.region(coord));
  }
  /** Rohwert (Stufe | fällt) an einer Weltzelle aus dem Feld ihres Chunks. */
  raw(wx: number, wy: number, wz: number): number {
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cy = Math.floor(wy / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const f = this.flow([cx, cy, cz]).field;
    const lx = wx - cx * CHUNK_SIZE;
    const ly = wy - cy * CHUNK_SIZE;
    const lz = wz - cz * CHUNK_SIZE;
    return fluidLevelAt(f, lx, ly, lz) | (fluidFallingAt(f, lx, ly, lz) ? 16 : 0);
  }
  level(wx: number, wy: number, wz: number): number {
    return this.raw(wx, wy, wz) & 15;
  }
  /** Alle Felder (Fingerabdrücke) der Welt. */
  hashes(): string[] {
    return [...this.chunks.values()].map((c) => `${c.coord.join(',')}:${fluidFieldHash(this.flow(c.coord).field)}`);
  }
}

describe('Fließendes Wasser als berechnetes Gleichgewicht (Welten-Ausbau 3.B, #1848)', () => {
  it('eine Quelle auf einer Ebene breitet sich 7 Stufen weit aus (Manhattan-Abstand)', () => {
    const w = new TestWorld();
    w.set(8, 5, 8, BLOCK_WATER);
    expect(w.level(8, 5, 8)).toBe(FLUID_SOURCE_LEVEL);
    for (let k = 1; k <= 7; k += 1) {
      expect(w.level(8 + k, 5, 8)).toBe(8 - k);
      expect(w.level(8, 5, 8 - k)).toBe(8 - k);
    }
    expect(w.level(16, 5, 8)).toBe(0);
    expect(w.level(10, 5, 10)).toBe(4);
    expect(w.level(8, 6, 8)).toBe(0);
    expect(w.flow([0, 0, 0]).flowing).toBeGreaterThan(100);
  });

  it('an einer Kante fließt Wasser bevorzugt dorthin und fällt als Wasserfall, unten breitet es sich wieder aus', () => {
    const w = new TestWorld();
    // Grube ab x = 12: Boden dort nur bis y = 1.
    for (let x = 12; x < 32; x += 1) for (let z = -16; z < 32; z += 1) for (let y = 2; y <= 4; y += 1) w.set(x, y, z, BLOCK_AIR);
    w.set(8, 5, 8, BLOCK_WATER);
    expect(w.level(9, 5, 8)).toBe(7);
    expect(w.level(11, 5, 8)).toBe(5);
    // Nur zur Kante hin: in die Gegenrichtung fließt nichts.
    expect(w.level(7, 5, 8)).toBe(0);
    expect(w.level(8, 5, 9)).toBe(0);
    expect(w.level(12, 5, 8)).toBe(4);
    for (let y = 4; y >= 2; y -= 1) {
      expect(w.level(12, y, 8)).toBe(FLUID_SOURCE_LEVEL);
      expect(w.raw(12, y, 8) & 16).toBe(16);
    }
    expect(w.level(13, 2, 8)).toBe(7);
    expect(w.level(19, 2, 8)).toBe(1);
  });

  it('Formblöcke halten Wasser auf: Zaun, Tür (offen wie zu), Halbstufe, Glas', () => {
    for (const block of [BLOCK_ZAUN_HOLZ, BLOCK_TUER_HOLZ, BLOCK_HALBSTUFE_PLANKEN, BLOCK_GLASS]) {
      const w = new TestWorld();
      // Rinne entlang +X zwischen zwei Wänden, bei x = 11 der Formblock.
      for (let x = 7; x <= 20; x += 1) {
        w.set(x, 5, 7, BLOCK_STONE);
        w.set(x, 5, 9, BLOCK_STONE);
      }
      w.set(7, 5, 8, BLOCK_STONE);
      w.set(8, 5, 8, BLOCK_WATER);
      w.set(11, 5, 8, block);
      expect(w.level(10, 5, 8)).toBe(6);
      expect(w.level(11, 5, 8)).toBe(0);
      expect(w.level(12, 5, 8)).toBe(0);
    }
  });

  it('das Ergebnis hängt nicht von der Reihenfolge der Änderungen und nicht von der Ladefolge ab', () => {
    const changes: [number, number, number, number][] = [
      [3, 5, 3, BLOCK_WATER],
      [14, 5, 2, BLOCK_WATER],
      [15, 4, 4, BLOCK_AIR],
      [15, 3, 4, BLOCK_AIR],
      [16, 4, 4, BLOCK_AIR],
      [10, 5, 10, BLOCK_STONE],
      [-3, 5, 12, BLOCK_WATER],
      [-4, 4, 12, BLOCK_AIR],
    ];
    const a = new TestWorld();
    for (const [x, y, z, id] of changes) a.set(x, y, z, id);
    const b = new TestWorld();
    // Andere Reihenfolge, dazwischen schon rechnen (Zwischenspeicher der Rechnung wird wiederverwendet).
    for (const [x, y, z, id] of [...changes].reverse()) {
      b.set(x, y, z, id);
      b.flow([1, 0, 0]);
    }
    expect(b.hashes()).toEqual(a.hashes());
    // Ladefolge: Felder in umgekehrter Reihenfolge rechnen ergibt dieselben Werte.
    const coords = [...a.chunks.values()].map((c) => c.coord);
    const forward = coords.map((c) => fluidFieldHash(a.flow(c).field));
    const backward = [...coords].reverse().map((c) => fluidFieldHash(a.flow(c).field)).reverse();
    expect(backward).toEqual(forward);
    // An der Chunkgrenze sehen beide Seiten dieselben Stufen.
    const left = a.flow([0, 0, 0]).field;
    const right = a.flow([1, 0, 0]).field;
    for (let y = 0; y < 16; y += 1)
      for (let z = 0; z < 16; z += 1) {
        expect(fluidLevelAt(left, 16, y, z)).toBe(fluidLevelAt(right, 0, y, z));
        expect(fluidLevelAt(right, -1, y, z)).toBe(fluidLevelAt(left, 15, y, z));
      }
  });

  it('Entfernen der Quelle lässt das Fließwasser verschwinden', () => {
    const w = new TestWorld();
    w.set(8, 5, 8, BLOCK_WATER);
    w.set(9, 4, 8, BLOCK_AIR); // kleines Loch: Wasserfall
    expect(w.flow([0, 0, 0]).flowing).toBeGreaterThan(0);
    w.set(8, 5, 8, BLOCK_AIR);
    for (const c of w.chunks.values()) expect(w.flow(c.coord).flowing).toBe(0);
    expect(fluidFieldHash(null)).toBe(0);
  });

  it('Seen des Generators bleiben stehendes Wasser; abgebaute Ufer lassen es nachlaufen', () => {
    const grid = new VoxelWorldGrid('kloetzchenland', DEFAULT_VOXEL_WORLD_BOUNDS);
    const region = (c: ChunkCoord) => collectLightRegion(c, (k) => grid.getChunk(k), grid.bounds.minCy, grid.bounds.maxCy);
    // Ein Ufer suchen: Quelle mit Luft oberhalb eines festen Nachbarn auf gleicher Höhe.
    let found: [number, number, number] | null = null;
    outer: for (const c of enumerateChunkCoords(DEFAULT_VOXEL_WORLD_BOUNDS)) {
      for (let ly = 1; ly < 16; ly += 1)
        for (let lz = 1; lz < 15; lz += 1)
          for (let lx = 1; lx < 15; lx += 1) {
            const x = c[0] * 16 + lx;
            const y = c[1] * 16 + ly;
            const z = c[2] * 16 + lz;
            if (grid.getBlock(x, y, z) !== BLOCK_WATER || grid.getBlock(x + 1, y, z) === BLOCK_WATER || grid.getBlock(x + 1, y, z) === BLOCK_AIR) continue;
            if (grid.getBlock(x + 1, y + 1, z) !== BLOCK_AIR || grid.getBlock(x + 1, y - 1, z) === BLOCK_AIR) continue;
            found = [x, y, z];
            break outer;
          }
    }
    expect(found).not.toBeNull();
    const [x, y, z] = found!;
    const coord: ChunkCoord = [Math.floor((x + 1) / 16), Math.floor(y / 16), Math.floor(z / 16)];
    const before = flowLevels(region(coord));
    grid.setBlock(x + 1, y, z, BLOCK_AIR);
    const after = flowLevels(region(coord));
    expect(fluidLevelAt(after.field, x + 1 - coord[0] * 16, y - coord[1] * 16, z - coord[2] * 16)).toBeGreaterThan(0);
    expect(after.flowing).toBeGreaterThan(before.flowing);
  });

  it('Neuberechnung nur im Umkreis von 8 Blöcken, höchstens 2000 Zellen je Bild, über Bilder verteilt', () => {
    const bounds = DEFAULT_VOXEL_WORLD_BOUNDS;
    const cands = fluidCandidateChunks(16, 10, 16, bounds);
    // x 8..24, z 8..24: 2 × 2 Chunks waagerecht; y von 0 bis 11: nur cy 0.
    expect(cands.map((c) => c.coord.join(',')).sort()).toEqual(['0,0,0', '0,0,1', '1,0,0', '1,0,1']);
    expect(cands.reduce((n, c) => n + c.cells, 0)).toBe(17 * 12 * 17);
    expect(fluidCandidateChunks(4, 20, 4, bounds).every((c) => c.coord[1] >= 0 && c.coord[1] <= 1)).toBe(true);

    const q = new FluidUpdateQueue();
    for (let i = 0; i < 12; i += 1) q.noteChange(4 + i * 3, 10, 4 + (i % 3) * 7, bounds);
    q.noteChange(16, 10, 16, bounds, new Set(['0,0,0']));
    expect(q.size).toBeGreaterThan(3);
    let frames = 0;
    while (q.size > 0) {
      const before = q.size;
      const coords = q.take();
      expect(coords.length).toBeGreaterThan(0);
      expect(q.size).toBe(before - coords.length);
      frames += 1;
      expect(frames).toBeLessThan(50);
    }
    expect(frames).toBeGreaterThan(1);
    // Kosten je Bild: höchstens das Budget, außer ein einzelner Chunk ist größer.
    const q2 = new FluidUpdateQueue();
    q2.add([0, 0, 0], 1500);
    q2.add([1, 0, 0], 400);
    q2.add([2, 0, 0], 300);
    expect(q2.take()).toHaveLength(2);
    expect(q2.take()).toHaveLength(1);
    expect(FLUID_CELLS_PER_FRAME).toBe(2000);
  });

  it('Mesher: Fließwasser im Wasser-Puffer mit abgesenkter Oberfläche (Stufe/8), Laufrichtung und Wachsen nur nach Änderung', () => {
    const w = new TestWorld();
    w.set(8, 5, 8, BLOCK_WATER);
    const chunk = w.chunks.get('0,0,0')!;
    const region = w.region([0, 0, 0]);
    const still = buildLitChunkMeshData(chunk, undefined, region, { light: false });
    const flowing = buildLitChunkMeshData(chunk, undefined, region, { light: false, fluid: true });
    expect(still.fluidHash).toBeUndefined();
    expect(flowing.fluidHash).not.toBe(0);
    expect(flowing.fluid).toBeDefined();
    expect(flowing.opaque.quadCount).toBe(still.opaque.quadCount);
    expect(flowing.water.quadCount).toBeGreaterThan(still.water.quadCount + 100);
    const water = flowing.water;
    expect(water.flows!.length).toBe((water.positions.length / 3) * 4);
    // Oberflächen: höchste Fließfläche knapp unter einer Quelle, keine über 1 Block über dem Boden (y = 5).
    let maxTop = 0;
    let minTop = 9;
    let scrolling = 0;
    for (let i = 0; i < water.normals.length / 3; i += 1) {
      if (water.normals[i * 3 + 1] !== 1) continue;
      const y = water.positions[i * 3 + 1]! - 5;
      maxTop = Math.max(maxTop, y);
      minTop = Math.min(minTop, y);
      if (water.flows![i * 4] !== 0 || water.flows![i * 4 + 1] !== 0) scrolling += 1;
    }
    expect(maxTop).toBeLessThanOrEqual(0.881);
    expect(minTop).toBeLessThan(0.2);
    expect(minTop).toBeGreaterThanOrEqual(0);
    expect(scrolling).toBeGreaterThan(0);
    // Ohne Vergleichsstand (Chunk neu geladen) wächst nichts; nach einer Änderung (vorher trocken) wächst es.
    const rises = (m: typeof flowing) => {
      let n = 0;
      for (let i = 2; i < m.water.flows!.length; i += 4) if (m.water.flows![i] !== 0) n += 1;
      return n;
    };
    expect(rises(flowing)).toBe(0);
    const grown = buildLitChunkMeshData(chunk, undefined, region, { light: false, fluid: true, fluidFrom: null });
    expect(rises(grown)).toBeGreaterThan(0);
    let maxDelay = 0;
    for (let i = 3; i < grown.water.flows!.length; i += 4) maxDelay = Math.max(maxDelay, grown.water.flows![i]!);
    expect(maxDelay).toBeGreaterThan(0.3);
    expect(maxDelay).toBeLessThanOrEqual(1.5);
    const same = buildLitChunkMeshData(chunk, undefined, region, { light: false, fluid: true, fluidFrom: flowing.fluid! });
    expect(rises(same)).toBe(0);
  });

  it('Physik: fluidAt, unter der Oberfläche schwimmen, Strömung waagerecht zur niedrigeren Stufe', () => {
    const w = new TestWorld();
    w.set(8, 5, 8, BLOCK_WATER);
    const field = w.flow([0, 0, 0]).field;
    const q = ((x: number, y: number, z: number) => w.get(x, y, z)) as VoxelBlockQuery;
    q.fluid = (x, y, z) => (x >= 0 && x < 16 && y >= 0 && y < 16 && z >= 0 && z < 16 ? field[((y + 1) * 18 + (z + 1)) * 18 + (x + 1)]! : 0);
    expect(fluidAt(q, 8, 5, 8)).toBe(8);
    expect(fluidAt(q, 10, 5, 8)).toBe(6);
    expect(fluidAt(q, 10, 6, 8)).toBe(0);
    // Stufe 6 = Oberfläche 0,75.
    expect(pointInFluid(q, 10.5, 5.5, 8.5)).toBe(true);
    expect(pointInFluid(q, 10.5, 5.8, 8.5)).toBe(false);
    const [fx, fz] = fluidCurrentAt(q, 10.5, 5.2, 8.5);
    expect(fx).toBeCloseTo(1, 5);
    expect(fz).toBeCloseTo(0, 5);
    expect(fluidCurrentAt(q, 8.5, 5.2, 8.5)).toEqual([0, 0]);
    // Ohne Wasserfeld (Schalter aus) bleibt alles wie bisher.
    const plain = ((x: number, y: number, z: number) => w.get(x, y, z)) as VoxelBlockQuery;
    expect(fluidAt(plain, 10, 5, 8)).toBe(0);
    expect(pointInFluid(plain, 8.5, 5.5, 8.5)).toBe(true);
  });

  it('das Raster liefert Wasserfelder über blockQuery().fluid und vergisst sie beim Entladen', () => {
    const grid = new VoxelWorldGrid('kloetzchenland', DEFAULT_VOXEL_WORLD_BOUNDS);
    const field = new Uint8Array(18 * 18 * 18);
    field[((5 + 1) * 18 + (3 + 1)) * 18 + (2 + 1)] = 5;
    grid.setFluidField([0, 0, 0], field);
    expect(grid.blockQuery().fluid(2, 5, 3)).toBe(5);
    expect(grid.blockQuery().fluid(2, 5, 4)).toBe(0);
    grid.evict((c) => !(c[0] === 0 && c[1] === 0 && c[2] === 0));
    expect(grid.getFluidField([0, 0, 0])).toBeUndefined();
  });

  it('rechnet das Wasser eines Chunks schnell genug (Zeitgrenze auf dem Entwicklungsrechner)', () => {
    const grid = new VoxelWorldGrid('kloetzchenland', DEFAULT_VOXEL_WORLD_BOUNDS);
    const coords = enumerateChunkCoords(DEFAULT_VOXEL_WORLD_BOUNDS);
    const regions = coords.map((c) => collectLightRegion(c, (k) => grid.getChunk(k), grid.bounds.minCy, grid.bounds.maxCy));
    for (const r of regions) flowLevels(r); // aufwärmen
    const t0 = performance.now();
    const rounds = 3;
    for (let i = 0; i < rounds; i += 1) for (const r of regions) flowLevels(r);
    const ms = (performance.now() - t0) / (rounds * regions.length);
    // eslint-disable-next-line no-console
    console.info(`Wasserrechnung je Chunk: ${ms.toFixed(2)} ms`);
    expect(ms).toBeLessThan(20);
  });
});
