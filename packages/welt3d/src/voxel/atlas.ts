/*
 * Block-Textur-Atlas-Metadaten & UV-Helfer für Voxel-Chunks (#1611, W5 #1617).
 * Frei von three.js, React, Rapier, DOM und Dateisystem.
 */

export const BLOCK_ATLAS_TILES = [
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
  // Eigene Kacheln (Welten-Ausbau, #1851); 'werkbank-oben' folgt, sobald neu gerendert.
  'werkbank-seite',
  'leuchtstein',
  'kiste-oben',
  'kiste-seite',
] as const;

export type BlockAtlasTileId = (typeof BLOCK_ATLAS_TILES)[number];

export interface BlockAtlasTileUv {
  id: string;
  col: number;
  row: number;
  /** Pixelrechteck der Kachel im Atlas (ohne Padding-Abzug). */
  pixelRect: readonly [x: number, y: number, w: number, h: number];
  /** Nutzbarer Innenbereich in Pixeln (nach Abzug von `paddingPx`). */
  innerRect: readonly [x: number, y: number, w: number, h: number];
  /** Normierte WebGL-UV-Koordinaten (`v = 0` unten, `v = 1` oben) innerhalb des Padding-Rands. */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** Herkunft beim Bau (`textur`, `quelle` oder `prozedural`). */
  source?: string;
}

export interface BlockAtlasManifest {
  version: 1;
  image: string;
  atlasWidth: number;
  atlasHeight: number;
  tilePx: number;
  paddingPx: number;
  cols: number;
  rows: number;
  tiles: Record<string, BlockAtlasTileUv>;
}

export interface BlockAtlasLayoutOptions {
  image?: string;
  tilePx?: number;
  paddingPx?: number;
  cols?: number;
}

function nextPow2(value: number): number {
  let p = 1;
  while (p < value) p *= 2;
  return p;
}

const r6 = (n: number): number => Math.round(n * 1_000_000) / 1_000_000;

/**
 * Berechnet ein Power-of-Two-Atlas-Layout mit Innenrand (`paddingPx`),
 * damit Mipmapping keine Nachbarkacheln ineinander bluten lässt.
 */
export function computeBlockAtlasLayout(
  tileIds: readonly string[] = BLOCK_ATLAS_TILES,
  options: BlockAtlasLayoutOptions = {},
): BlockAtlasManifest {
  if (tileIds.length === 0) {
    throw new Error('Block-Atlas benötigt mindestens eine Kachel.');
  }
  const tilePx = Math.max(16, Math.trunc(options.tilePx ?? 128));
  const paddingPx = Math.max(0, Math.min(Math.floor(tilePx / 4), Math.trunc(options.paddingPx ?? 4)));
  const cols = Math.max(1, Math.trunc(options.cols ?? 4));
  const rows = Math.ceil(tileIds.length / cols);

  const atlasWidth = nextPow2(cols * tilePx);
  const atlasHeight = nextPow2(rows * tilePx);

  const tiles: Record<string, BlockAtlasTileUv> = {};
  for (let i = 0; i < tileIds.length; i += 1) {
    const id = tileIds[i]!;
    if (tiles[id]) throw new Error(`Doppelte Kachel-ID im Block-Atlas: "${id}".`);
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * tilePx;
    const y = row * tilePx;
    const ix = x + paddingPx;
    const iy = y + paddingPx;
    const iw = tilePx - paddingPx * 2;
    const ih = tilePx - paddingPx * 2;

    tiles[id] = {
      id,
      col,
      row,
      pixelRect: [x, y, tilePx, tilePx],
      innerRect: [ix, iy, iw, ih],
      u0: r6(ix / atlasWidth),
      u1: r6((ix + iw) / atlasWidth),
      v0: r6(1 - (iy + ih) / atlasHeight),
      v1: r6(1 - iy / atlasHeight),
    };
  }

  return {
    version: 1,
    image: options.image ?? 'block-atlas.webp',
    atlasWidth,
    atlasHeight,
    tilePx,
    paddingPx,
    cols,
    rows,
    tiles,
  };
}

/** Holt den UV-Eintrag einer Blockart; fällt notfalls auf die erste Kachel zurück. */
export function getBlockTileUv(
  manifest: BlockAtlasManifest,
  tileId: string,
): BlockAtlasTileUv {
  const found = manifest.tiles[tileId];
  if (found) return found;
  const fallback = Object.values(manifest.tiles)[0];
  if (!fallback) throw new Error('Leeres BlockAtlasManifest.');
  return fallback;
}

/** Liefert 4 UV-Paare `(u,v)` für eine Quad-Fläche `(0,0) -> (1,0) -> (1,1) -> (0,1)`. */
export function uvRectForQuad(
  tile: Pick<BlockAtlasTileUv, 'u0' | 'v0' | 'u1' | 'v1'>,
): readonly [number, number, number, number, number, number, number, number] {
  return [tile.u0, tile.v0, tile.u1, tile.v0, tile.u1, tile.v1, tile.u0, tile.v1];
}
