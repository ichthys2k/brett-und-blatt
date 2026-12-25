import {
  BLOCK_AIR,
  BLOCK_STONE,
  CHUNK_SIZE,
  DEFAULT_VOXEL_WORLD_BOUNDS,
  STREAMING_VOXEL_WORLD_BOUNDS,
  VOXEL_GEN_MAX_Y,
  VOXEL_MAX_CY,
  VOXEL_MAX_Y,
  VoxelWorldGrid,
  chunkIndex,
  enumerateChunkCoords,
  generateVoxelChunk,
  isValidVoxelDelta,
  parseVoxelDeltas,
  type VoxelDeltaTuple,
} from '@brett-und-blatt/welt3d/light';
import { WORLD_BLOCK_ID_LIMIT, WORLD_DELTA_MAX_CY, worldEventAllowed } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import { KLOETZCHEN_BLOCK_FORMAT, blockFormatOf, isValidKloetzchenEvent } from '../src/net';
import { appendDeltaToDoc, createStarterKloetzchenDoc, parseKloetzchenDoc, serializeKloetzchenDoc } from '../src/storage';
import { streamWanted } from '../src/streaming';

/* Welthöhe 48 (Welten-Ausbau 3.W2, Teil 4): Bauraum bis Höhe 47; Gelände und gespeicherte Welten bleiben unverändert. */
describe('Welthöhe 48 (3.W2)', () => {
  it('die Welt ist drei Chunk-Ebenen hoch, der Generator entscheidet weiter wie bei 32', () => {
    expect(VOXEL_MAX_CY).toBe(2);
    expect(VOXEL_MAX_Y).toBe(48);
    expect(VOXEL_GEN_MAX_Y).toBe(32);
    expect(DEFAULT_VOXEL_WORLD_BOUNDS.maxCy).toBe(2);
    expect(STREAMING_VOXEL_WORLD_BOUNDS.maxCy).toBe(2);
    expect(enumerateChunkCoords(DEFAULT_VOXEL_WORLD_BOUNDS)).toHaveLength(27);
    expect(streamWanted(0, 0).filter((c) => c[0] === 0 && c[2] === 0).map((c) => c[1]).sort()).toEqual([0, 1, 2]);
  });

  it('die neue Ebene ist erzeugt leer (Luft), beide Generator-Versionen, kleine und große Welt', () => {
    for (const gen of [1, 2] as const) {
      for (const c of [[0, 2, 0], [1, 2, -1], [-1, 2, 1], [7, 2, -9], [-20, 2, 13]] as const) {
        const chunk = generateVoxelChunk([c[0], c[1], c[2]], 'kloetzchenland-1', STREAMING_VOXEL_WORLD_BOUNDS, { gen });
        expect(chunk.blocks.every((b) => b === BLOCK_AIR)).toBe(true);
      }
    }
  });

  it('alte Welten laden unverändert: das Gelände der unteren zwei Ebenen ist vorher wie nachher gleich', () => {
    const grid = new VoxelWorldGrid('kloetzchenland-1', DEFAULT_VOXEL_WORLD_BOUNDS);
    const old = new VoxelWorldGrid('kloetzchenland-1', { ...DEFAULT_VOXEL_WORLD_BOUNDS, maxCy: 1 });
    for (const c of enumerateChunkCoords({ ...DEFAULT_VOXEL_WORLD_BOUNDS, maxCy: 1 })) {
      expect(Array.from(grid.getChunk(c)!.blocks)).toEqual(Array.from(old.getChunk(c)!.blocks));
    }
    expect(grid.findSpawnPoint()).toEqual(old.findSpawnPoint());
  });

  it('gespeicherte Änderungen aus der alten Welt (Ebenen 0 und 1) laden, die neue Ebene dazu', () => {
    const oldDeltas: VoxelDeltaTuple[] = [[0, 0, 0, chunkIndex(3, 5, 3), BLOCK_STONE], [-1, 1, 1, chunkIndex(15, 15, 0), BLOCK_STONE, 0]];
    const doc = oldDeltas.reduce((d, delta) => appendDeltaToDoc(d, delta), createStarterKloetzchenDoc());
    const back = parseKloetzchenDoc(serializeKloetzchenDoc(doc));
    expect(back.deltas).toEqual(doc.deltas);
    const hoch: VoxelDeltaTuple = [0, 2, 0, chunkIndex(4, 15, 4), BLOCK_STONE];
    expect(isValidVoxelDelta(hoch, DEFAULT_VOXEL_WORLD_BOUNDS)).toBe(true);
    // Ein Gerät mit alter Höhe verwirft die Ebene 2, ein neues behält sie (parseVoxelDeltas prüft gegen die Welt).
    expect(parseVoxelDeltas(JSON.stringify([...oldDeltas, hoch]), DEFAULT_VOXEL_WORLD_BOUNDS)).toHaveLength(3);
    expect(parseVoxelDeltas(JSON.stringify([...oldDeltas, hoch]), { ...DEFAULT_VOXEL_WORLD_BOUNDS, maxCy: 1 })).toHaveLength(2);
    const grid = new VoxelWorldGrid('kloetzchenland-1', DEFAULT_VOXEL_WORLD_BOUNDS, [...oldDeltas, hoch]);
    expect(grid.getBlock(4, 2 * CHUNK_SIZE + 15, 4)).toBe(BLOCK_STONE);
  });

  it('bauen bis Höhe 47, darüber ist Schluss', () => {
    const grid = new VoxelWorldGrid('hoehe', DEFAULT_VOXEL_WORLD_BOUNDS);
    expect(grid.setBlock(5, 47, 5, BLOCK_STONE)).not.toBeNull();
    expect(grid.getBlock(5, 47, 5)).toBe(BLOCK_STONE);
    expect(grid.setBlock(5, 48, 5, BLOCK_STONE)).toBeNull();
    expect(grid.isInsideWorld(5, 47, 5)).toBe(true);
    expect(grid.isInsideWorld(5, 48, 5)).toBe(false);
  });

  it('der Server lässt die Ebene 2 und die neuen Kennungen längst durch', () => {
    expect(WORLD_DELTA_MAX_CY).toBeGreaterThanOrEqual(VOXEL_MAX_CY);
    expect(WORLD_BLOCK_ID_LIMIT).toBeGreaterThan(60);
    const wire = (p: unknown) => JSON.stringify({ k: 'e', s: 1, p });
    for (const delta of [[0, 2, 0, 100, 3], [0, 2, 0, 100, 56], [0, 2, 0, 100, 57, 9]]) {
      expect(worldEventAllowed(wire({ type: 'delta', delta, by: 'm1' }), 'm1', null, true)).toBe(true);
    }
    // Weiter abgesichert: keine Ebene über der Grenze, keine Kennung über dem Limit, kein Zustand über 255
    expect(worldEventAllowed(wire({ type: 'delta', delta: [0, WORLD_DELTA_MAX_CY + 1, 0, 100, 3], by: 'm1' }), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(wire({ type: 'delta', delta: [0, 2, 0, 100, WORLD_BLOCK_ID_LIMIT], by: 'm1' }), 'm1', null, true)).toBe(false);
    expect(worldEventAllowed(wire({ type: 'delta', delta: [0, 2, 0, 100, 57, 256], by: 'm1' }), 'm1', null, true)).toBe(false);
  });

  it('Welten bis Version 2 bleiben beim Blockformat 4, ein Gerät mit älterem Stand sieht „Bitte neu laden“ statt stiller Abweichung', () => {
    expect(blockFormatOf({})).toBe(4);
    expect(blockFormatOf({ gen: 2 })).toBe(4);
    expect(KLOETZCHEN_BLOCK_FORMAT).toBe(6);
    // Öfen (Blöcke 58/59, #1802): nur Ereignisse, die sie setzen, tragen die neue Fassung.
    expect(blockFormatOf({}, [[0, 2, 0, 5, 58]])).toBe(6);
    expect(blockFormatOf({}, [[0, 2, 0, 5, 3]])).toBe(4);
    const ev = { type: 'delta' as const, delta: [0, 2, 0, 5, 3] as VoxelDeltaTuple, by: 'host', v: 4 };
    expect(isValidKloetzchenEvent(ev, 'host', 'host', true)).toBe(true);
  });
});
