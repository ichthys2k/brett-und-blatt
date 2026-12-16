import { describe, expect, it } from 'vitest';
import {
  BLOCK_ATLAS_TILES,
  computeBlockAtlasLayout,
  getBlockTileUv,
} from '../packages/welt3d/src/light/index.js';

interface ProcWithBuiltins {
  getBuiltinModule(name: 'node:child_process'): {
    execFileSync(file: string, args: string[], options: { cwd?: string; encoding?: 'utf8' }): string;
  };
  getBuiltinModule(name: 'node:fs'): {
    existsSync(path: string): boolean;
    mkdtempSync(prefix: string): string;
    readFileSync(path: string): Uint8Array;
    readFileSync(path: string, encoding: 'utf8'): string;
    rmSync(path: string, options: { recursive?: boolean; force?: boolean }): void;
    statSync(path: string): { size: number };
  };
  getBuiltinModule(name: 'node:os'): {
    tmpdir(): string;
  };
  getBuiltinModule(name: 'node:path'): {
    dirname(p: string): string;
    join(...parts: string[]): string;
    resolve(...parts: string[]): string;
  };
  getBuiltinModule(name: 'node:url'): {
    fileURLToPath(url: string | URL): string;
    pathToFileURL(p: string): URL;
  };
}

interface AtlasBauenModule {
  DEFAULT_BLOCK_TILES: readonly string[];
  synthesizeBlockTileRgba(tileId: string, size: number): Uint8Array;
  buildBlockAtlas(options: {
    outputWebp: string;
    outputJson: string;
    tilePx?: number;
    paddingPx?: number;
    cols?: number;
    onlyProcedural?: boolean;
  }): Promise<unknown>;
  verifyAtlasFiles(webpPath: string, jsonPath: string): { sizeKb: number };
}

interface ManifestJob {
  name: string;
  voxel: number;
  voxelPalette: number;
}

interface ErzeugenModule {
  loadManifest(path: string): unknown;
  resolveManifestJobs(manifest: unknown, overrides?: { filter?: string; voxel?: string; voxelPalette?: string }): ManifestJob[];
  buildBlenderArgs(opts: {
    rohPath: string;
    lod0Path: string;
    blendPath: string;
    lod1Path: string;
    metaPath: string;
    drehtellerPath: string;
    voxel?: number;
    voxelPalette?: number;
  }): string[];
}

const proc = (globalThis as unknown as { process: ProcWithBuiltins }).process;
const { execFileSync } = proc.getBuiltinModule('node:child_process');
const { existsSync, mkdtempSync, readFileSync, rmSync, statSync } = proc.getBuiltinModule('node:fs');
const { tmpdir } = proc.getBuiltinModule('node:os');
const { dirname, join, resolve } = proc.getBuiltinModule('node:path');
const { fileURLToPath, pathToFileURL } = proc.getBuiltinModule('node:url');

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function asciiSlice(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.slice(start, end));
}

describe('Welten W5 Asset- & Voxel-Pipeline', () => {
  it('prüft den erzeugten Block-Atlas (WebP + JSON) gegen das Layout aus @brett-und-blatt/welt3d/light', async () => {
    const atlasMod = (await import(pathToFileURL(resolve(ROOT, 'scripts/3d/atlas-bauen.mjs')).href)) as AtlasBauenModule;
    const webpPath = resolve(ROOT, 'packages/welt3d/src/voxel/block-atlas.webp');
    const jsonPath = resolve(ROOT, 'packages/welt3d/src/voxel/block-atlas.json');

    expect(existsSync(webpPath)).toBe(true);
    expect(existsSync(jsonPath)).toBe(true);

    const bytes = readFileSync(webpPath);
    expect(asciiSlice(bytes, 0, 4)).toBe('RIFF');
    expect(asciiSlice(bytes, 8, 12)).toBe('WEBP');
    expect(statSync(webpPath).size).toBeLessThanOrEqual(150 * 1024);

    const verified = atlasMod.verifyAtlasFiles(webpPath, jsonPath);
    expect(verified.sizeKb).toBeLessThanOrEqual(150);

    const json = JSON.parse(readFileSync(jsonPath, 'utf8')) as {
      atlasWidth: number;
      atlasHeight: number;
      tiles: Record<string, { u0: number; v0: number; u1: number; v1: number }>;
    };
    const layout = computeBlockAtlasLayout(BLOCK_ATLAS_TILES);
    expect(json.atlasWidth).toBe(layout.atlasWidth);
    expect(json.atlasHeight).toBe(layout.atlasHeight);

    const uvEntries = BLOCK_ATLAS_TILES.map((id: string) => {
      const tile = json.tiles[id];
      expect(tile, `Kachel ${id} im JSON`).toBeDefined();
      const expected = getBlockTileUv(layout, id);
      expect(tile!.u0).toBeCloseTo(expected.u0, 5);
      expect(tile!.u1).toBeCloseTo(expected.u1, 5);
      expect(tile!.v0).toBeCloseTo(expected.v0, 5);
      expect(tile!.v1).toBeCloseTo(expected.v1, 5);
      return { id, ...tile! };
    });

    for (let i = 0; i < uvEntries.length; i += 1) {
      for (let j = i + 1; j < uvEntries.length; j += 1) {
        const a = uvEntries[i]!;
        const b = uvEntries[j]!;
        const disjoint = a.u1 <= b.u0 || b.u1 <= a.u0 || a.v1 <= b.v0 || b.v1 <= a.v0;
        expect(disjoint, `Atlas-Kacheln ${a.id} und ${b.id} überlappen nicht`).toBe(true);
      }
    }
  });

  it('erzeugt mit atlas-bauen.mjs einen gültigen Block-Atlas im Temp-Ordner', async () => {
    const atlasMod = (await import(pathToFileURL(resolve(ROOT, 'scripts/3d/atlas-bauen.mjs')).href)) as AtlasBauenModule;
    for (const tileId of atlasMod.DEFAULT_BLOCK_TILES) {
      const rgba = atlasMod.synthesizeBlockTileRgba(tileId, 32);
      expect(rgba).toBeInstanceOf(Uint8Array);
      expect(rgba.length).toBe(32 * 32 * 4);
      expect(rgba[3]).toBe(255);
    }

    const tempDir = mkdtempSync(join(tmpdir(), 'bub-w5-atlas-'));
    try {
      const outputWebp = join(tempDir, 'atlas.webp');
      const outputJson = join(tempDir, 'atlas.json');
      await atlasMod.buildBlockAtlas({
        outputWebp,
        outputJson,
        tilePx: 64,
        paddingPx: 2,
        cols: 4,
        onlyProcedural: true,
      });
      const verified = atlasMod.verifyAtlasFiles(outputWebp, outputJson);
      expect(verified.sizeKb).toBeGreaterThan(0);
      expect(verified.sizeKb).toBeLessThanOrEqual(150);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('löst Batch-Manifeste, Filter und --voxel-Blender-Argumente in scripts/3d/erzeugen.mjs auf', async () => {
    const erzeugMod = (await import(pathToFileURL(resolve(ROOT, 'scripts/3d/erzeugen.mjs')).href)) as ErzeugenModule;
    const manifestPath = resolve(ROOT, 'scripts/3d/manifest-welten-beispiel.json');
    const manifest = erzeugMod.loadManifest(manifestPath);
    const allJobs = erzeugMod.resolveManifestJobs(manifest);
    expect(allJobs).toHaveLength(3);
    expect(allJobs.map((j: ManifestJob) => j.name)).toEqual(['dorfbrunnen', 'schatztruhe', 'eichenfass']);

    const filtered = erzeugMod.resolveManifestJobs(manifest, { filter: 'schatztruhe' });
    expect(filtered).toHaveLength(1);
    expect(filtered[0]!.voxel).toBe(0.035);

    const argsWithVoxel = erzeugMod.buildBlenderArgs({
      rohPath: '/tmp/roh.glb',
      lod0Path: '/tmp/lod0.glb',
      blendPath: '/tmp/out.blend',
      lod1Path: '/tmp/lod1.glb',
      metaPath: '/tmp/meta.json',
      drehtellerPath: '/tmp/turn.png',
      voxel: 0.04,
      voxelPalette: 16,
    });
    expect(argsWithVoxel).toContain('--voxel');
    expect(argsWithVoxel).toContain('0.04');
    expect(argsWithVoxel).toContain('--voxel-palette');
    expect(argsWithVoxel).toContain('16');

    const argsWithoutVoxel = erzeugMod.buildBlenderArgs({
      rohPath: '/tmp/roh.glb',
      lod0Path: '/tmp/lod0.glb',
      blendPath: '/tmp/out.blend',
      lod1Path: '/tmp/lod1.glb',
      metaPath: '/tmp/meta.json',
      drehtellerPath: '/tmp/turn.png',
      voxel: 0,
    });
    expect(argsWithoutVoxel).not.toContain('--voxel');

    const dryRunOut = execFileSync(
      'node',
      [
        'scripts/3d/erzeugen.mjs',
        '--manifest',
        'scripts/3d/manifest-welten-beispiel.json',
        '--filter',
        'schatztruhe',
        '--dry-run',
      ],
      { cwd: ROOT, encoding: 'utf8' },
    );
    expect(dryRunOut).toContain('schatztruhe');
    expect(dryRunOut).toContain('0.035');
  });

  it('prüft die reinen Python-Voxel-Helfer in scripts/3d/aufbereiten.py', () => {
    execFileSync('python3', ['-m', 'py_compile', 'scripts/3d/aufbereiten.py'], { cwd: ROOT });

    const pyCode = [
      'import importlib.util, json',
      'spec = importlib.util.spec_from_file_location("aufbereiten", "scripts/3d/aufbereiten.py")',
      'mod = importlib.util.module_from_spec(spec)',
      'spec.loader.exec_module(mod)',
      'ns = mod.parse_args(["--eingabe", "a.glb", "--ausgabe", "b.glb", "--voxel", "0.04", "--voxel-palette", "16"])',
      'depth, scale = mod.compute_voxel_octree_depth(2.0, 0.05)',
      'colors = [(240, 20, 20), (235, 25, 25), (30, 180, 40), (35, 175, 45), (40, 70, 220), (220, 210, 40)] * 4',
      'pal, idx = mod.quantize_rgb_palette(colors, max_colors=4)',
      'print(json.dumps({"voxel": ns.voxel, "palette": ns.voxel_palette, "depth": depth, "scale": scale, "pal_len": len(pal), "idx_len": len(idx), "min_idx": min(idx), "max_idx": max(idx)}))',
    ].join('\n');

    const stdout = execFileSync('python3', ['-c', pyCode], { cwd: ROOT, encoding: 'utf8' }).trim();
    const res = JSON.parse(stdout) as {
      voxel: number;
      palette: number;
      depth: number;
      scale: number;
      pal_len: number;
      idx_len: number;
      min_idx: number;
      max_idx: number;
    };

    expect(res.voxel).toBeCloseTo(0.04, 6);
    expect(res.palette).toBe(16);
    expect(res.depth).toBeGreaterThanOrEqual(3);
    expect(res.depth).toBeLessThanOrEqual(8);
    expect(res.scale).toBeGreaterThan(0);
    expect(res.scale).toBeLessThanOrEqual(1);
    expect(res.pal_len).toBeGreaterThan(0);
    expect(res.pal_len).toBeLessThanOrEqual(4);
    expect(res.idx_len).toBe(24);
    expect(res.min_idx).toBeGreaterThanOrEqual(0);
    expect(res.max_idx).toBeLessThan(res.pal_len);
  });

  it('dokumentiert alle W5-Regeln, LevelLoader-Präfixe und Lizenzgrenzen in docs/grafik/level-entwerfen.md', () => {
    const docPath = resolve(ROOT, 'docs/grafik/level-entwerfen.md');
    expect(existsSync(docPath)).toBe(true);
    const md = readFileSync(docPath, 'utf8');

    for (const token of [
      'col_box_',
      'col_mesh_',
      'spawn_',
      'goal_',
      'trigger_',
      'plat_',
      'deco_',
      'light_',
      'UVMap_Licht',
      'Cycles',
      'RGBM',
      '--voxel',
      '--manifest',
      'atlas-bauen.mjs',
      'CC0',
      'CC BY-SA 4.0',
      'XR Blocks',
    ]) {
      expect(md, `Level-Guide enthält "${token}"`).toContain(token);
    }
  });
});
