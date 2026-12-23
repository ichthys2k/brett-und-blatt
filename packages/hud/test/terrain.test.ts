import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TERRAIN_PREFS,
  TERRAIN_BOOK_KEY,
  TERRAIN_SHADE_DOWN,
  TERRAIN_SHADE_UP,
  parseTerrainPrefs,
  readTerrainBook,
  stampTerrainBook,
  terrainClampToEdge,
  terrainFrame,
  terrainHeightMark,
  terrainProject,
  terrainSurfaceAt,
  terrainTilePixels,
  terrainUnproject,
  type TerrainTile,
} from '../src/light';
import { TerrainTileBook } from '../src/terrainStore';

const tile = (height = 10, depth = 0): TerrainTile => ({ blocks: new Uint8Array(256).fill(1), heights: new Uint8Array(256).fill(height), depth: new Uint8Array(256).fill(depth) });
const red = () => [100, 0, 0] as const;

describe('Kachelbild der Geländekarte', () => {
  it('schattiert nach dem Nordnachbarn, auch über die Kachelgrenze', () => {
    const t = tile(10);
    t.heights[16] = 12; // z = 1 höher als z = 0
    const px = terrainTilePixels(t, tile(14), red);
    expect(px[0]).toBe(Math.round(100 * TERRAIN_SHADE_DOWN)); // unter dem höheren Nachbarn im Norden
    expect(px[16 * 4]).toBe(Math.round(100 * TERRAIN_SHADE_UP));
    expect(px[32 * 4]).toBe(Math.round(100 * TERRAIN_SHADE_DOWN));
    expect(terrainTilePixels(tile(10), null, red)[0]).toBe(100);
  });

  it('macht tieferes Wasser dunkler und lässt Unbekanntes durchsichtig', () => {
    expect(terrainTilePixels(tile(8, 1), null, red)[0]).toBe(100);
    expect(terrainTilePixels(tile(8, 6), null, red)[0]!).toBeLessThan(terrainTilePixels(tile(8, 3), null, red)[0]!);
    const empty = tile();
    empty.blocks[0] = 0;
    expect(terrainTilePixels(empty, null, red)[3]).toBe(0);
  });
});

describe('Ansicht der Geländekarte', () => {
  const view = { x: 10, y: 8, z: 20, yaw: Math.PI / 2 };

  it('hat Norden oben oder dreht mit dem Blick, und die Umkehrung passt', () => {
    const north = terrainProject(terrainFrame(view, 100, 50, false), 10, 15);
    expect(north.x).toBeCloseTo(50);
    expect(north.y).toBeCloseTo(40);
    // Blick nach Westen: Westen liegt bei gedrehter Karte oben.
    const f = terrainFrame(view, 100, 50, true);
    const west = terrainProject(f, 5, 20);
    expect(west.x).toBeCloseTo(50);
    expect(west.y).toBeCloseTo(40);
    expect(terrainUnproject(f, west.x, west.y).x).toBeCloseTo(5);
    expect(terrainUnproject(f, west.x, west.y).z).toBeCloseTo(20);
  });

  it('holt Zeichen an den Rand und zeigt große Höhenunterschiede', () => {
    expect(terrainClampToEdge(500, 50, 100, true, 5)).toEqual({ x: 95, y: 50, outside: true });
    expect(terrainClampToEdge(500, 500, 100, false, 5)).toEqual({ x: 95, y: 95, outside: true });
    expect(terrainClampToEdge(40, 40, 100, true, 5).outside).toBe(false);
    expect([terrainHeightMark(5), terrainHeightMark(-5), terrainHeightMark(2)]).toEqual(['▲', '▼', null]);
  });

  it('liest die Höhe auch bei negativen Koordinaten', () => {
    const t = tile(9);
    expect(terrainSurfaceAt((cx, cz) => (cx === -1 && cz === -1 ? t : undefined), -0.5, -0.5)).toBe(10);
    expect(terrainSurfaceAt(() => undefined, 0, 0)).toBeNull();
  });

  it('liest gespeicherte Einstellungen nachsichtig', () => {
    expect(parseTerrainPrefs('kaputt')).toEqual(DEFAULT_TERRAIN_PREFS);
    expect(parseTerrainPrefs('{"zoom":9,"rotate":true,"round":false}')).toEqual({ zoom: 2, rotate: true, round: false });
  });
});

describe('Kartenbuch', () => {
  it('behält seine Kennung und merkt je Speicher eine Marke', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    let n = 0;
    const random = () => `id${(n += 1)}`;
    expect(readTerrainBook(storage, random).id).toBe('id1');
    stampTerrainBook(storage, 'welt', 'platz-2', random);
    expect(readTerrainBook(storage, random)).toEqual({ id: 'id1', stamps: { welt: 'platz-2' } });
    expect(data.has(TERRAIN_BOOK_KEY)).toBe(true);
  });

  it('zählt nur echte Änderungen (ohne IndexedDB im Arbeitsspeicher)', async () => {
    const book = new TerrainTileBook('test');
    await book.ready;
    expect(book.put(0, 0, tile(5))).toBe(true);
    const version = book.version;
    expect(book.put(0, 0, tile(5))).toBe(false);
    expect(book.version).toBe(version);
    expect(book.put(0, 0, tile(6))).toBe(true);
    await book.clear();
    expect(book.tile(0, 0)).toBeUndefined();
  });
});
