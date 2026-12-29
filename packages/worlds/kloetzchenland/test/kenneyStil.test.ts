import { KENNEY_MANIFEST, hasKenneyModel } from '@brett-und-blatt/kenney3d/light';
import {
  BLOCK_AIR,
  BLOCK_WOOD,
  CHUNK_SIZE,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  HIDE_PLANT,
  STREAMING_VOXEL_WORLD_BOUNDS,
  chunkIndex,
  generateVoxelChunk,
  isHiddenAt,
  maskChunkBlocks,
  registerVoxelTerrain,
  type VoxelGeneratorVersion,
} from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import { GelaendeDekor, KLOTZ_MODELLE, KLOTZ_STIL_SWITCH_KEY, klotzStilEnabled } from '../src/kenneyStil';
import { KLOETZCHEN_VARIANT } from '../src/variante';

/*
 * Klötzchenland im Kenney-Stil (K6 #1851): Der Stil ist nur Optik über dem erzeugten Gelände. Geprüft: Schalter (Standard aus),
 * dass jedes Modell der Tabelle im Manifest steht, dass jeder Baum auf einem echten Voxelstamm steht und genau seine Voxel
 * verdeckt, dass Zierdekor auf freiem Boden sitzt, und dass angefasste Stellen wieder zu Klötzchen werden.
 */

const SEED = 'kloetzchenland';
const B = DEFAULT_VOXEL_WORLD_BOUNDS;
const rechteck = (g: GelaendeDekor, b = B) => g.stueckeIn(b.minCx * CHUNK_SIZE, b.minCz * CHUNK_SIZE, (b.maxCx + 1) * CHUNK_SIZE - 1, (b.maxCz + 1) * CHUNK_SIZE - 1);
const blockAt = (seed: string, gen: VoxelGeneratorVersion, bounds: typeof B, x: number, y: number, z: number): number => {
  const c: [number, number, number] = [Math.floor(x / 16), Math.floor(y / 16), Math.floor(z / 16)];
  return generateVoxelChunk(c, seed, bounds, { gen }).blocks[chunkIndex(x - c[0] * 16, y - c[1] * 16, z - c[2] * 16)]!;
};

describe('Schalter', () => {
  it('ist standardmäßig aus und folgt Adresse und gespeichertem Wert', () => {
    expect(KLOTZ_STIL_SWITCH_KEY).toBe('brett-und-blatt:kenneyklotz');
    expect(klotzStilEnabled({ search: '', hash: '' }, null)).toBe(false);
    expect(klotzStilEnabled({ search: '?kenneyklotz=1', hash: '' }, null)).toBe(true);
    expect(klotzStilEnabled({ search: '', hash: '#/welt/x?kenneyklotz=1' }, null)).toBe(true);
    expect(klotzStilEnabled({ search: '', hash: '' }, '1')).toBe(true);
    expect(klotzStilEnabled({ search: '?kenneyklotz=0', hash: '' }, '1')).toBe(false);
    expect(klotzStilEnabled(undefined, '0')).toBe(false);
  });

  it('gilt nur für Klötzchenland, nicht fürs Dorf', () => {
    expect(KLOETZCHEN_VARIANT.kenneyGelaende).toBe(false);
  });
});

describe('Modelltabelle', () => {
  it('nennt nur Modelle aus übernommenen Kits (CC0)', () => {
    for (const [art, liste] of Object.entries(KLOTZ_MODELLE)) {
      expect(liste.length, art).toBeGreaterThan(0);
      for (const m of liste) {
        expect(hasKenneyModel(m), `${art}: ${m.kit}/${m.model}`).toBe(true);
        expect(KENNEY_MANIFEST.kits[m.kit]!.license).toMatch(/CC0/);
        expect(m.hoehe).toBeGreaterThan(0);
      }
    }
  });
});

describe.each([2, 1] as const)('Gelände-Dekor (Generator %i)', (gen) => {
  const g = new GelaendeDekor(SEED, gen, B);
  const alle = rechteck(g);
  const baeume = alle.filter((s) => s.hide.length > 0);
  const zier = alle.filter((s) => s.hide.length === 0);

  it('setzt Bäume und Zierdekor, und jedes Modell steht im Manifest', () => {
    expect(baeume.length).toBeGreaterThan(5);
    if (gen === 2) expect(zier.length).toBeGreaterThan(5);
    for (const s of alle) for (const p of s.placements) expect(hasKenneyModel(p), `${s.key} ${p.model}`).toBe(true);
  });

  it('jeder Baum steht auf einem erzeugten Voxelstamm und verdeckt nur Holz und Laub', () => {
    for (const s of baeume) {
      const [x, z] = s.key.split(',').map(Number) as [number, number];
      const [b] = s.hide;
      expect(b![6]).toBe(HIDE_PLANT);
      const ground = s.fuss[1] - 1;
      for (let dy = 1; dy <= 3; dy += 1) expect(blockAt(SEED, gen, B, x, ground + dy, z), s.key).toBe(BLOCK_WOOD);
      // Modell sitzt auf dem Boden über dem Stamm.
      expect(s.placements[0]!.pos).toEqual([x + 0.5, ground + 1, z + 0.5]);
    }
  });

  it('Zierdekor sitzt auf freiem Boden eines passenden Blocks und hält Abstand zu Baumstellen', () => {
    for (const s of zier) {
      const [x, g0, z] = s.fuss;
      expect(blockAt(SEED, gen, B, x, g0 + 1, z), s.key).toBe(BLOCK_AIR);
      expect(blockAt(SEED, gen, B, x, g0, z), s.key).not.toBe(BLOCK_AIR);
      const p = s.placements[0]!.pos;
      expect(p[0]).toBeGreaterThanOrEqual(x);
      expect(p[0]).toBeLessThan(x + 1);
      expect(p[2]).toBeGreaterThanOrEqual(z);
      expect(p[2]).toBeLessThan(z + 1);
      expect(p[1]).toBe(g0 + 1);
    }
  });

  it('liefert die Kästen der Bäume je Chunk (und nur der nahen)', () => {
    const s = baeume[0]!;
    const [x, z] = s.key.split(',').map(Number) as [number, number];
    const coord: [number, number, number] = [Math.floor(x / 16), 0, Math.floor(z / 16)];
    const near = g.hideNear(coord);
    expect(near.some((b) => isHiddenAt([b], x, s.fuss[1], z))).toBe(true);
    expect(near.length).toBeLessThan(baeume.length);
  });

  it('der Vernetzer lässt den Voxelbaum weg, die Chunk-Daten bleiben', () => {
    const s = baeume[0]!;
    const [x, z] = s.key.split(',').map(Number) as [number, number];
    const c: [number, number, number] = [Math.floor(x / 16), Math.floor((s.fuss[1] + 1) / 16), Math.floor(z / 16)];
    const chunk = generateVoxelChunk(c, SEED, B, { gen });
    const masked = maskChunkBlocks(chunk.blocks, c, g.hideNear(c));
    const i = chunkIndex(x - c[0] * 16, s.fuss[1] - c[1] * 16, z - c[2] * 16);
    expect(chunk.blocks[i]).toBe(BLOCK_WOOD);
    expect(masked[i]).toBe(BLOCK_AIR);
  });
});

describe('Angefasste Stellen werden wieder Klötzchen', () => {
  it('ein Blockwechsel am Stamm lässt den Baum fallen, Kasten und Modell verschwinden, reset holt ihn zurück', () => {
    const g = new GelaendeDekor(SEED, 2, B);
    const baum = rechteck(g).find((s) => s.hide.length > 0)!;
    const [x, z] = baum.key.split(',').map(Number) as [number, number];
    const y = baum.fuss[1] + 1;
    const coord: [number, number, number] = [Math.floor(x / 16), Math.floor(y / 16), Math.floor(z / 16)];
    expect(g.hideNear(coord).length).toBeGreaterThan(0);
    const dirty = g.noteChanges([[x, y, z]]);
    expect(dirty.length).toBeGreaterThan(0);
    expect(dirty.some((c) => c[0] === coord[0] && c[1] === coord[1] && c[2] === coord[2])).toBe(true);
    expect(g.isFallen(baum.key)).toBe(true);
    expect(rechteck(g).some((s) => s.key === baum.key)).toBe(false);
    expect(g.hideNear(coord).some((b) => isHiddenAt([b], x, y, z))).toBe(false);
    // Eine zweite Änderung am selben Platz meldet nichts mehr.
    expect(g.noteChanges([[x, y, z]])).toEqual([]);
    g.reset([]);
    expect(rechteck(g).some((s) => s.key === baum.key)).toBe(true);
  });

  it('gespeicherte Änderungen (Speicherformat) gelten schon beim Anlegen', () => {
    const g0 = new GelaendeDekor(SEED, 2, B);
    const baum = rechteck(g0).find((s) => s.hide.length > 0)!;
    const [x, z] = baum.key.split(',').map(Number) as [number, number];
    const y = baum.fuss[1] + 2;
    const delta = [Math.floor(x / 16), Math.floor(y / 16), Math.floor(z / 16), chunkIndex(x & 15, y & 15, z & 15), BLOCK_AIR] as const;
    const g = new GelaendeDekor(SEED, 2, B, [delta]);
    expect(g.isFallen(baum.key)).toBe(true);
    expect(rechteck(g).some((s) => s.key === baum.key)).toBe(false);
  });

  it('Bauen neben einem Baum lässt ihn stehen, Bauen auf dem Boden unter Zierdekor lässt es fallen', () => {
    const g = new GelaendeDekor(SEED, 2, B);
    const alle = rechteck(g);
    const baum = alle.find((s) => s.hide.length > 0)!;
    const [x, z] = baum.key.split(',').map(Number) as [number, number];
    expect(g.noteChanges([[x + 3, baum.fuss[1] + 1, z]])).toEqual([]);
    expect(g.isFallen(baum.key)).toBe(false);
    const blume = alle.find((s) => s.hide.length === 0)!;
    expect(g.noteChanges([[blume.fuss[0], blume.fuss[1] + 1, blume.fuss[2]]])).toEqual([]);
    expect(g.isFallen(blume.key)).toBe(true);
  });
});

describe('Dorf und Größe', () => {
  it('feste Karten (Dorf) haben kein Gelände-Dekor', () => {
    registerVoxelTerrain({ prefix: 'festekarte', blockAt: () => BLOCK_AIR, generate: (coord) => generateVoxelChunk(coord, SEED, B), spawn: [8, 8] });
    const g = new GelaendeDekor('festekarte-1', 2, B);
    expect(g.available).toBe(false);
    expect(rechteck(g)).toEqual([]);
    expect(g.hideNear([0, 0, 0])).toEqual([]);
  });

  it('die Platzierungen bleiben im Rahmen: Startwelt und große Sicht', () => {
    const start = new GelaendeDekor(SEED, 2, B).placementsIn(B.minCx, B.minCz, B.maxCx, B.maxCz);
    expect(start.length).toBeLessThan(400);
    // Streaming bei größter Sichtweite (Radius 6 um den Start): grob eine Platzierung je 50 Blöcke.
    const gross = new GelaendeDekor(SEED, 2, STREAMING_VOXEL_WORLD_BOUNDS).placementsIn(-6, -6, 6, 6);
    expect(gross.length).toBeLessThan(2500);
    expect(gross.length).toBeGreaterThan(100);
  });
});
