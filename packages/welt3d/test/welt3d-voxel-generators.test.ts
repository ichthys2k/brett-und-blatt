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
