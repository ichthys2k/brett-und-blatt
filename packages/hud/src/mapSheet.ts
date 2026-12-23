import { CAVE_UNKNOWN, caveTilePixels, type CaveCells, type CaveRules } from './light/caveMap';
import { TERRAIN_PARCHMENT, terrainTilePixels, type TerrainRgb, type TerrainTile } from './light/terrainMap';

/*
 * Ein Kartenblatt: woraus Mini- und Vollbildkarte ihre Kacheln nehmen (Oberfläche oder eine Höhenebene). `pixels` gibt
 * dasselbe Feld zurück, solange sich nichts geändert hat – daran erkennt die Zeichnung, was sie neu malen muss.
 */

export interface MapSheet {
  /** Wächst mit jeder Änderung. */
  readonly version: number;
  /** Farbe für nie Gesehenes. */
  readonly background: string;
  /** Stand einer Region aus 16×16 Kacheln; 0 = (noch) leer. */
  regionVersion: (rx: number, rz: number) => number;
  /** RGBA-Bild der Kachel (16×16) oder `null`. */
  pixels: (cx: number, cz: number) => Uint8ClampedArray<ArrayBuffer> | null;
}

interface SurfaceSource {
  readonly version: number;
  regionVersion: (rx: number, rz: number) => number;
  tile: (cx: number, cz: number) => TerrainTile | undefined;
}

export function surfaceSheet(book: SurfaceSource, color: (block: number) => TerrainRgb): MapSheet {
  const cache = new Map<string, { tile: TerrainTile; north: TerrainTile | null; pixels: Uint8ClampedArray<ArrayBuffer> }>();
  return {
    get version() {
      return book.version;
    },
    background: TERRAIN_PARCHMENT,
    regionVersion: (rx, rz) => book.regionVersion(rx, rz),
    pixels: (cx, cz) => {
      const tile = book.tile(cx, cz);
      if (!tile) return null;
      const north = book.tile(cx, cz - 1) ?? null;
      const key = `${cx},${cz}`;
      const have = cache.get(key);
      if (have && have.tile === tile && have.north === north) return have.pixels;
      const pixels = terrainTilePixels(tile, north, color);
      cache.set(key, { tile, north, pixels });
      return pixels;
    },
  };
}

interface CaveSource {
  readonly version: number;
  regionVersion: (rx: number, rz: number) => number;
  columnVersion: (cx: number, cz: number) => number;
  cell: CaveCells;
}

export function caveSheet(book: CaveSource, level: number, rules: CaveRules, color: (block: number) => TerrainRgb): MapSheet {
  const cache = new Map<string, { version: number; pixels: Uint8ClampedArray<ArrayBuffer> | null }>();
  return {
    get version() {
      return book.version;
    },
    background: CAVE_UNKNOWN,
    regionVersion: (rx, rz) => book.regionVersion(rx, rz),
    pixels: (cx, cz) => {
      // Beim ersten Ansehen wird die Region aus dem Speicher nachgeladen.
      book.regionVersion(Math.floor(cx / 16), Math.floor(cz / 16));
      const version = book.columnVersion(cx, cz);
      if (version === 0) return null;
      const key = `${cx},${cz}`;
      const have = cache.get(key);
      if (have?.version === version) return have.pixels;
      const pixels = caveTilePixels(book.cell, cx, cz, level, rules, color);
      cache.set(key, { version, pixels });
      return pixels;
    },
  };
}
