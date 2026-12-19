import { describe, expect, it } from 'vitest';
import { buildVoxelBlueprint } from '../src/index.js';
import {
  assertValidVoxelBlueprint,
  BLOCK_ATLAS_TILES,
  computeBlockAtlasLayout,
  computeVoxelBounds,
  createVoxelRng,
  getBlockTileUv,
  hashVoxelSeed,
  uvRectForQuad,
  voxelCloud,
  voxelFence,
  voxelFlower,
  voxelHouse,
  voxelPlatform,
  voxelRock,
  voxelTree,
  type VoxelBlueprint,
} from '../src/light/index.js';
import {
  BIOME_START_RADIUS,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  STREAMING_VOXEL_WORLD_BOUNDS,
  VOXEL_BIOMES,
  biomeAt,
  biomeMixAt,
  enumerateChunkCoords,
  generateVoxelChunk,
  terrainColumnHeight,
  terrainColumnHeightGen2,
  type VoxelBiome,
} from '../src/light/index.js';

interface ProcWithBuiltins {
  getBuiltinModule(name: 'node:fs'): {
    readFileSync(path: string, encoding: 'utf8'): string;
  };
  getBuiltinModule(name: 'node:url'): {
    fileURLToPath(url: string | URL): string;
  };
}

const proc = (globalThis as unknown as { process: ProcWithBuiltins }).process;
const { readFileSync } = proc.getBuiltinModule('node:fs');
const { fileURLToPath } = proc.getBuiltinModule('node:url');

const generatorsSourcePath = fileURLToPath(new URL('../src/voxel/generators.ts', import.meta.url));
const atlasSourcePath = fileURLToPath(new URL('../src/voxel/atlas.ts', import.meta.url));

function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

function minYOf(blueprint: VoxelBlueprint): number {
  let minY = Number.POSITIVE_INFINITY;
  for (const box of blueprint.boxes) {
    minY = Math.min(minY, box.at[1] - box.size[1] / 2);
  }
  return minY;
}

describe('welt3d Voxel-Generatoren & Block-Atlas-Vertrag', () => {
  it('hält generators.ts und atlas.ts rein ohne Three/React/Rapier/DOM/Math.random', () => {
    for (const filePath of [generatorsSourcePath, atlasSourcePath]) {
      const clean = stripComments(readFileSync(filePath, 'utf8'));
      expect(clean).not.toMatch(/from\s+['"](?:three|react|@react-three|@dimforge)/);
      expect(clean).not.toMatch(/\b(?:window|document)\b/);
      expect(clean).not.toMatch(/\bMath\.random\b/);
    }
  });

  it('liefert deterministisches Seed-Hashing und Zufallszahlen in [0, 1)', () => {
    expect(hashVoxelSeed('eiche-42')).toBe(hashVoxelSeed('eiche-42'));
    expect(hashVoxelSeed('eiche-42')).not.toBe(hashVoxelSeed('eiche-43'));

    const rngA = createVoxelRng('welt-seed');
    const rngB = createVoxelRng('welt-seed');
    for (let i = 0; i < 16; i += 1) {
      const a = rngA.next();
      const b = rngB.next();
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThan(1);
      expect(a).toBe(b);
    }
  });

  it('erzeugt alle 7 Generatoren deterministisch, seed-abhängig und valide', () => {
    const cases: Array<{
      name: string;
      groundAnchored: boolean;
      variesBoxes?: boolean;
      make: (seed: number | string) => VoxelBlueprint;
    }> = [
      { name: 'voxelTree laube', groundAnchored: true, make: (seed) => voxelTree({ style: 'laube', seed }) },
      { name: 'voxelTree tanne', groundAnchored: true, make: (seed) => voxelTree({ style: 'tanne', seed }) },
      { name: 'voxelTree obst', groundAnchored: true, make: (seed) => voxelTree({ style: 'obst', seed }) },
      { name: 'voxelFlower', groundAnchored: true, make: (seed) => voxelFlower({ seed, cluster: 5 }) },
      { name: 'voxelRock rund', groundAnchored: true, make: (seed) => voxelRock({ style: 'rund', mossy: true, seed }) },
      { name: 'voxelRock klippe', groundAnchored: true, make: (seed) => voxelRock({ style: 'klippe', mossy: false, seed }) },
      { name: 'voxelRock stapel', groundAnchored: true, make: (seed) => voxelRock({ style: 'stapel', mossy: true, seed }) },
      { name: 'voxelFence holz', groundAnchored: true, make: (seed) => voxelFence({ style: 'holz', segments: 3, seed }) },
      { name: 'voxelFence stein', groundAnchored: true, variesBoxes: false, make: (seed) => voxelFence({ style: 'stein', segments: 2, seed }) },
      { name: 'voxelCloud', groundAnchored: false, make: (seed) => voxelCloud({ seed, width: 3.6, fluffiness: 1.4 }) },
      { name: 'voxelHouse 1 Geschoss', groundAnchored: true, make: (seed) => voxelHouse({ floors: 1, warmWindows: true, chimney: true, seed }) },
      { name: 'voxelHouse 2 Geschosse', groundAnchored: true, make: (seed) => voxelHouse({ floors: 2, warmWindows: false, chimney: false, seed }) },
      { name: 'voxelPlatform wiese bottom', groundAnchored: true, variesBoxes: false, make: (seed) => voxelPlatform({ theme: 'wiese', origin: 'bottom', seed }) },
      { name: 'voxelPlatform stein bottom', groundAnchored: true, variesBoxes: false, make: (seed) => voxelPlatform({ theme: 'stein', origin: 'bottom', seed }) },
      { name: 'voxelPlatform holz bottom', groundAnchored: true, variesBoxes: false, make: (seed) => voxelPlatform({ theme: 'holz', origin: 'bottom', seed }) },
      { name: 'voxelPlatform schnee bottom', groundAnchored: true, variesBoxes: false, make: (seed) => voxelPlatform({ theme: 'schnee', origin: 'bottom', seed }) },
    ];

    for (const entry of cases) {
      const a1 = entry.make('alpha-seed-1');
      const a2 = entry.make('alpha-seed-1');
      const b = entry.make('omega-seed-999');

      expect(a1, `${entry.name} deterministisch`).toEqual(a2);
      expect(a1.boxes.length, `${entry.name} hat Boxen`).toBeGreaterThan(0);
      expect(a1.id, `${entry.name} Seed-ID`).not.toBe(b.id);
      if (entry.variesBoxes !== false) {
        expect(JSON.stringify(a1.boxes), `${entry.name} variiert mit Seed`).not.toBe(JSON.stringify(b.boxes));
      }

      expect(() => assertValidVoxelBlueprint(a1), `${entry.name} valide (alpha)`).not.toThrow();
      expect(() => assertValidVoxelBlueprint(b), `${entry.name} valide (omega)`).not.toThrow();

      const bounds = computeVoxelBounds(a1.boxes);
      expect(bounds[0]).toBeGreaterThan(0);
      expect(bounds[1]).toBeGreaterThan(0);
      expect(bounds[2]).toBeGreaterThan(0);
      for (const box of a1.boxes) {
        expect(box.color).toMatch(/^#[0-9a-fA-F]{6}$/);
      }

      if (entry.groundAnchored) {
        expect(minYOf(a1), `${entry.name} steht auf y >= 0`).toBeGreaterThanOrEqual(-1e-6);
      }
    }

    const centered = voxelPlatform({ theme: 'stein', origin: 'center', height: 0.8, seed: 7 });
    expect(() => assertValidVoxelBlueprint(centered)).not.toThrow();
    expect(minYOf(centered)).toBeLessThan(0);
  });

  it('lehnt ungültige Blueprints über assertValidVoxelBlueprint ab', () => {
    expect(() => assertValidVoxelBlueprint({ id: 'leer', bounds: [1, 1, 1], boxes: [] })).toThrow();
    expect(() =>
      assertValidVoxelBlueprint({
        id: 'schlechte-farbe',
        bounds: [1, 1, 1],
        boxes: [{ at: [0, 0.5, 0], size: [1, 1, 1], color: 'rot' }],
      }),
    ).toThrow();
    expect(() =>
      assertValidVoxelBlueprint({
        id: 'flackern',
        bounds: [2.5, 1, 2.5],
        boxes: [
          { at: [0, 0.5, 0], size: [2, 1, 2], color: '#558b2f' },
          { at: [0.5, 0.5, 0.5], size: [2, 1, 2], color: '#689f38' },
        ],
      }),
    ).toThrow();
  });

  it('baut jeden Generator mit buildVoxelBlueprint (merged & instanced) mit 1-3 Draw Calls', () => {
    const blueprints = [
      voxelTree({ style: 'obst', seed: 11 }),
      voxelFlower({ seed: 12 }),
      voxelRock({ style: 'stapel', mossy: true, seed: 13 }),
      voxelFence({ style: 'holz', segments: 2, seed: 14 }),
      voxelCloud({ seed: 15 }),
      voxelHouse({ floors: 2, warmWindows: true, chimney: true, seed: 16 }),
      voxelPlatform({ theme: 'wiese', seed: 17 }),
    ];

    for (const bp of blueprints) {
      for (const mode of ['merged', 'instanced'] as const) {
        const built = buildVoxelBlueprint(bp, { mode });
        try {
          expect(built.boxCount).toBe(bp.boxes.length);
          expect(built.drawCalls).toBeGreaterThanOrEqual(1);
          expect(built.drawCalls).toBeLessThanOrEqual(3);
          expect(built.triangleCount).toBeGreaterThan(0);
        } finally {
          built.dispose();
        }
      }
    }
  });

  it('berechnet das Block-Atlas-Layout als Zweierpotenz mit überschneidungsfreien UVs', () => {
    expect(BLOCK_ATLAS_TILES).toEqual([
      'gras',
      'erde',
      'pflaster',
      'fachwerk',
      'dachziegel',
      'holz',
      'wasser',
      'stein',
      'sand',
      'schnee',
      'planken',
      'backstein',
      'glas',
      'erz',
      'tisch',
      'laterne',
      'wegweiser',
      'wolle-weiss',
      'wolle-rot',
      'wolle-blau',
      'wolle-gelb',
      'wolle-gruen',
      'wolle-schwarz',
      'wolle-orange',
      'wolle-lila',
      'stroh',
      'dunkelholz',
      'marmor',
      'lehm',
      'moos',
      'eis',
      'pilz',
      'band-ost',
      'band-west',
      'band-sued',
      'band-nord',
      'leiter',
      'werkbank-seite',
      'leuchtstein',
      'kiste-oben',
      'kiste-seite',
      'werkbank-oben',
    ]);

    const layout = computeBlockAtlasLayout(BLOCK_ATLAS_TILES);
    expect(layout.atlasWidth).toBe(512);
    expect(layout.atlasHeight).toBe(2048);
    expect(layout.atlasWidth & (layout.atlasWidth - 1)).toBe(0);
    expect(layout.atlasHeight & (layout.atlasHeight - 1)).toBe(0);
    expect(Object.keys(layout.tiles)).toHaveLength(BLOCK_ATLAS_TILES.length);

    const rects = BLOCK_ATLAS_TILES.map((id) => getBlockTileUv(layout, id));
    for (const rect of rects) {
      expect(rect.u0).toBeGreaterThanOrEqual(0);
      expect(rect.u1).toBeLessThanOrEqual(1);
      expect(rect.v0).toBeGreaterThanOrEqual(0);
      expect(rect.v1).toBeLessThanOrEqual(1);
      expect(rect.u0).toBeLessThan(rect.u1);
      expect(rect.v0).toBeLessThan(rect.v1);

      const quad = uvRectForQuad(rect);
      expect(quad).toHaveLength(8);
      for (const value of quad) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }

    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i]!;
        const b = rects[j]!;
        const disjoint = a.u1 <= b.u0 || b.u1 <= a.u0 || a.v1 <= b.v0 || b.v1 <= a.v0;
        expect(disjoint, `Kacheln ${a.id} und ${b.id} dürfen sich nicht überlappen`).toBe(true);
      }
    }

    expect(getBlockTileUv(layout, 'unbekannt')).toEqual(getBlockTileUv(layout, BLOCK_ATLAS_TILES[0]));
    expect(() => getBlockTileUv({ ...layout, tiles: {} }, 'gras')).toThrow();
  });
});

describe('Landschaften: Biome der Generator-Version 2 (3.F, #1847)', () => {
  const seeds = ['kloetzchenland-1', 'wiese', 'x9'];

  it('Biome sind je Seed und Ort fest und hängen vom Seed ab', () => {
    const sh = hashVoxelSeed('kloetzchenland-1');
    const a: VoxelBiome[] = [];
    const b: VoxelBiome[] = [];
    for (let x = -480; x < 480; x += 37) for (let z = -480; z < 480; z += 41) {
      a.push(biomeAt(x, z, sh));
      b.push(biomeAt(x, z, hashVoxelSeed('anders')));
    }
    const again: VoxelBiome[] = [];
    for (let x = -480; x < 480; x += 37) for (let z = -480; z < 480; z += 41) again.push(biomeAt(x, z, sh));
    expect(again).toEqual(a);
    expect(b).not.toEqual(a);
  });

  it('in jeder Welt gibt es alle fünf Biome, die Anteile ergeben zusammen 1', () => {
    for (const seed of seeds) {
      const sh = hashVoxelSeed(seed);
      const seen = new Map<VoxelBiome, number>();
      for (let x = -512; x < 512; x += 8) for (let z = -512; z < 512; z += 8) {
        const mix = biomeMixAt(x, z, sh);
        const sum = VOXEL_BIOMES.reduce((acc, k) => acc + mix[k], 0);
        expect(sum).toBeCloseTo(1, 9);
        const top = biomeAt(x, z, sh);
        seen.set(top, (seen.get(top) ?? 0) + 1);
      }
      for (const biome of VOXEL_BIOMES) expect(seen.get(biome) ?? 0, `${seed}: ${biome}`).toBeGreaterThan(800);
    }
  });

  it('Startbereich bleibt unverändert: dieselben Chunks mit Version 1 und 2', () => {
    for (const seed of seeds) {
      const sh = hashVoxelSeed(seed);
      for (let x = -48; x <= 48; x += 3) for (let z = -48; z <= 48; z += 3) {
        if (Math.hypot(x, z) > BIOME_START_RADIUS) continue;
        expect(biomeMixAt(x, z, sh).wiese).toBe(1);
        expect(terrainColumnHeightGen2(x, z, sh)).toBe(terrainColumnHeight(x, z, sh));
      }
      for (const c of enumerateChunkCoords(DEFAULT_VOXEL_WORLD_BOUNDS)) {
        const one = generateVoxelChunk(c, seed, STREAMING_VOXEL_WORLD_BOUNDS).blocks;
        const two = generateVoxelChunk(c, seed, STREAMING_VOXEL_WORLD_BOUNDS, { gen: 2 }).blocks;
        expect(Array.from(two)).toEqual(Array.from(one));
        // Auch die kleine Welt (ohne Streaming) ist gleich
        expect(Array.from(generateVoxelChunk(c, seed, DEFAULT_VOXEL_WORLD_BOUNDS, { gen: 2 }).blocks)).toEqual(Array.from(generateVoxelChunk(c, seed).blocks));
      }
    }
  });

  it('keine harten Kanten: Nachbarspalten springen höchstens 3 Blöcke, Biome mischen sich in breiten Zonen', () => {
    for (const seed of seeds) {
      const sh = hashVoxelSeed(seed);
      let maxStep = 0;
      let mixed = 0;
      let total = 0;
      for (let x = -500; x < 500; x += 5) for (let z = -500; z < 500; z += 5) {
        const h = terrainColumnHeightGen2(x, z, sh);
        maxStep = Math.max(maxStep, Math.abs(h - terrainColumnHeightGen2(x + 1, z, sh)), Math.abs(h - terrainColumnHeightGen2(x, z + 1, sh)));
        const mix = biomeMixAt(x, z, sh);
        const strong = VOXEL_BIOMES.filter((k) => mix[k] > 0.15).length;
        total += 1;
        if (strong >= 2) mixed += 1;
      }
      expect(maxStep, seed).toBeLessThanOrEqual(3);
      // Ein spürbarer Teil der Welt liegt in Mischzonen (weicher Übergang statt Linie)
      expect(mixed / total, seed).toBeGreaterThan(0.08);
    }
  });

  it('Biome prägen den Boden: Sand in der Wüste, Schnee im Schneeland, Moos im Sumpf, Kakteen nur in der Wüste', async () => {
    const { BLOCK_SAND, BLOCK_SNOW, BLOCK_MOOS, BLOCK_KAKTUS, chunkIndex } = await import('../src/light/index.js');
    const sh = hashVoxelSeed('kloetzchenland-1');
    const found: Record<string, Set<number>> = {};
    let cactiOutsideDesert = 0;
    let cacti = 0;
    for (let cx = -30; cx <= 30; cx += 6) for (let cz = -30; cz <= 30; cz += 6) {
      for (const cy of [0, 1]) {
        const blocks = generateVoxelChunk([cx, cy, cz], 'kloetzchenland-1', STREAMING_VOXEL_WORLD_BOUNDS, { gen: 2 }).blocks;
        for (let lz = 0; lz < 16; lz += 1) for (let lx = 0; lx < 16; lx += 1) {
          const wx = cx * 16 + lx;
          const wz = cz * 16 + lz;
          const h = terrainColumnHeightGen2(wx, wz, sh);
          const ly = h - cy * 16;
          if (ly < 0 || ly >= 16) continue;
          const biome = biomeAt(wx, wz, sh);
          (found[biome] ??= new Set()).add(blocks[chunkIndex(lx, ly, lz)]!);
          if (ly + 1 < 16 && blocks[chunkIndex(lx, ly + 1, lz)] === BLOCK_KAKTUS) {
            cacti += 1;
            if (biomeMixAt(wx, wz, sh).wueste < 0.01) cactiOutsideDesert += 1;
          }
        }
      }
    }
    expect(found.wueste?.has(BLOCK_SAND)).toBe(true);
    expect(found.schnee?.has(BLOCK_SNOW)).toBe(true);
    expect(found.sumpf?.has(BLOCK_MOOS)).toBe(true);
    expect(cacti).toBeGreaterThan(0);
    expect(cactiOutsideDesert).toBe(0);
  });
});
