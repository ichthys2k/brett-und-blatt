/*
 * Geländekarte der Welten, reine Logik ohne React und DOM: Kachelbild aus Blockart, Höhe und Wassertiefe, Projektion
 * (Norden = −z, wahlweise mit dem Blick gedreht), Zoomstufen, Einstellungen je Gerät und die Kennung des Kartenbuchs.
 */

/** Kachel einer 16×16-Spalte, Index `z * 16 + x` (gleiche Form wie `MapColumnTile` in `welt3d`). */
export interface TerrainTile {
  blocks: Uint8Array;
  heights: Uint8Array;
  depth: Uint8Array;
}

export const TERRAIN_TILE = 16;
/** Höhe der Zeile unter der Minikarte (zwei Textzeilen). */
export const TERRAIN_CAPTION_HEIGHT = 30;
/** Farbe für noch nie Gesehenes. */
export const TERRAIN_PARCHMENT = '#e5d6b3';
export type TerrainRgb = readonly [number, number, number];

export function terrainRgb(hex: string): TerrainRgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Heller, wenn höher als der Nordnachbar, dunkler, wenn tiefer. */
export const TERRAIN_SHADE_UP = 1.17;
export const TERRAIN_SHADE_DOWN = 0.8;
/** Je Block Wassertiefe dunkler, höchstens bis zur achten Stufe. */
export const TERRAIN_WATER_STEP = 0.07;

export function terrainShade(height: number, northHeight: number | null): number {
  if (northHeight === null || northHeight === height) return 1;
  return height > northHeight ? TERRAIN_SHADE_UP : TERRAIN_SHADE_DOWN;
}

/**
 * RGBA-Bildpunkte einer Kachel (ein Punkt je Block). `north` ist die Kachel darüber (z − 16) für die oberste Zeile.
 * Wasser (`depth > 0`) wird mit der Tiefe dunkler statt nach Höhe schattiert; Blockart 0 bleibt durchsichtig.
 */
export function terrainTilePixels(
  tile: TerrainTile,
  north: TerrainTile | null,
  color: (block: number) => TerrainRgb,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(new ArrayBuffer(TERRAIN_TILE * TERRAIN_TILE * 4));
  for (let z = 0; z < TERRAIN_TILE; z += 1) {
    for (let x = 0; x < TERRAIN_TILE; x += 1) {
      const i = z * TERRAIN_TILE + x;
      const id = tile.blocks[i]!;
      if (id === 0) continue;
      const depth = tile.depth[i]!;
      let f = 1;
      if (depth > 0) f = 1 - TERRAIN_WATER_STEP * Math.min(depth - 1, 8);
      else {
        const j = i - TERRAIN_TILE;
        f = terrainShade(tile.heights[i]!, z > 0 ? (tile.blocks[j] ? tile.heights[j]! : null) : north && north.blocks[15 * TERRAIN_TILE + x] ? north.heights[15 * TERRAIN_TILE + x]! : null);
      }
      const [r, g, b] = color(id);
      out.set([r * f, g * f, b * f, 255], i * 4);
    }
  }
  return out;
}

export function sameTerrainTile(a: TerrainTile, b: TerrainTile): boolean {
  for (let i = 0; i < a.blocks.length; i += 1) {
    if (a.blocks[i] !== b.blocks[i] || a.heights[i] !== b.heights[i] || a.depth[i] !== b.depth[i]) return false;
  }
  return true;
}

/* Ansicht und Einstellungen */

export const TERRAIN_ZOOM_NAMES = ['nah', 'mittel', 'weit'] as const;
/** Blöcke über die Breite der Minikarte bzw. der großen Karte je Zoomstufe. */
export const TERRAIN_ZOOM_BLOCKS: readonly number[] = [40, 72, 128];
export const TERRAIN_ZOOM_BLOCKS_BIG: readonly number[] = [96, 176, 288];

export interface TerrainPrefs {
  zoom: number;
  /** Karte dreht mit dem Blick (Standard: Norden oben). */
  rotate: boolean;
  round: boolean;
}

export const TERRAIN_PREFS_KEY = 'brett-und-blatt:karte-ansicht';
export const DEFAULT_TERRAIN_PREFS: TerrainPrefs = { zoom: 1, rotate: false, round: true };

export const clampTerrainZoom = (zoom: number): number => Math.max(0, Math.min(TERRAIN_ZOOM_NAMES.length - 1, Math.round(zoom)));

export function parseTerrainPrefs(raw: string | null): TerrainPrefs {
  if (!raw) return DEFAULT_TERRAIN_PREFS;
  try {
    const v = JSON.parse(raw) as Partial<TerrainPrefs>;
    return {
      zoom: typeof v.zoom === 'number' && Number.isFinite(v.zoom) ? clampTerrainZoom(v.zoom) : DEFAULT_TERRAIN_PREFS.zoom,
      rotate: v.rotate === true,
      round: v.round !== false,
    };
  } catch {
    return DEFAULT_TERRAIN_PREFS;
  }
}

/** Standort und Blick; `yaw` wie in den Welten: Blickrichtung `(-sin yaw, -cos yaw)` in `(x, z)`. */
export interface TerrainView {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface TerrainFrame {
  x: number;
  z: number;
  /** Bildschirmpunkte je Block. */
  scale: number;
  /** Drehung der Karte in Radiant (0 = Norden oben). */
  turn: number;
  size: number;
}

export const terrainFrame = (view: TerrainView, size: number, blocks: number, rotate: boolean): TerrainFrame => ({
  x: view.x,
  z: view.z,
  scale: size / blocks,
  turn: rotate ? view.yaw : 0,
  size,
});

export function terrainProject(f: TerrainFrame, x: number, z: number): { x: number; y: number } {
  const dx = (x - f.x) * f.scale;
  const dz = (z - f.z) * f.scale;
  const cos = Math.cos(f.turn);
  const sin = Math.sin(f.turn);
  return { x: f.size / 2 + dx * cos - dz * sin, y: f.size / 2 + dx * sin + dz * cos };
}

export function terrainUnproject(f: TerrainFrame, px: number, py: number): { x: number; z: number } {
  const a = px - f.size / 2;
  const b = py - f.size / 2;
  const cos = Math.cos(f.turn);
  const sin = Math.sin(f.turn);
  return { x: f.x + (a * cos + b * sin) / f.scale, z: f.z + (-a * sin + b * cos) / f.scale };
}

/** Zeichen außerhalb der Karte an den Rand holen (rund: auf den Kreis, eckig: auf das Quadrat). */
export function terrainClampToEdge(x: number, y: number, size: number, round: boolean, margin: number): { x: number; y: number; outside: boolean } {
  const c = size / 2;
  const dx = x - c;
  const dy = y - c;
  const limit = c - margin;
  const d = round ? Math.hypot(dx, dy) : Math.max(Math.abs(dx), Math.abs(dy));
  if (d <= limit) return { x, y, outside: false };
  const k = limit / d;
  return { x: c + dx * k, y: c + dy * k, outside: true };
}

/** Ab so vielen Blöcken Höhenunterschied zeigt ein Zeichen ▲ bzw. ▼. */
export const TERRAIN_HEIGHT_GAP = 4;
export const terrainHeightMark = (dy: number): '▲' | '▼' | null => (dy >= TERRAIN_HEIGHT_GAP ? '▲' : dy <= -TERRAIN_HEIGHT_GAP ? '▼' : null);

/** Höhe der obersten Schicht an einer Stelle, falls die Kachel bekannt ist (Höhe der Füße darüber). */
export function terrainSurfaceAt(tile: (cx: number, cz: number) => TerrainTile | undefined, x: number, z: number): number | null {
  const wx = Math.floor(x);
  const wz = Math.floor(z);
  const cx = Math.floor(wx / TERRAIN_TILE);
  const cz = Math.floor(wz / TERRAIN_TILE);
  const t = tile(cx, cz);
  const i = (wz - cz * TERRAIN_TILE) * TERRAIN_TILE + (wx - cx * TERRAIN_TILE);
  return t && t.blocks[i] ? t.heights[i]! + 1 : null;
}

/*
 * Kartenbuch: zufällige Kennung je Spielerpass (Pass-Schlüssel `brett-und-blatt:karte`, wandert beim Pass-Wechsel mit)
 * und je Speicherplatz eine Marke, damit geladene Welten sich nicht mischen. Die Kacheln selbst liegen in IndexedDB.
 */
export const TERRAIN_BOOK_KEY = 'brett-und-blatt:karte';

export interface TerrainBookInfo {
  id: string;
  stamps: Record<string, string>;
}

type BookStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function readTerrainBook(storage: BookStorage, random: () => string): TerrainBookInfo {
  try {
    const v = JSON.parse(storage.getItem(TERRAIN_BOOK_KEY) ?? 'null') as Partial<TerrainBookInfo> | null;
    if (v && typeof v.id === 'string' && v.id) return { id: v.id, stamps: { ...(v.stamps ?? {}) } };
  } catch {
    // unlesbar: neu anlegen
  }
  const book: TerrainBookInfo = { id: random(), stamps: {} };
  try {
    storage.setItem(TERRAIN_BOOK_KEY, JSON.stringify(book));
  } catch {
    // Speicher gesperrt: die Karte gilt nur bis zum Neuladen.
  }
  return book;
}

export function stampTerrainBook(storage: BookStorage, worldStorageKey: string, stamp: string, random: () => string): void {
  const book = readTerrainBook(storage, random);
  book.stamps[worldStorageKey] = stamp;
  storage.setItem(TERRAIN_BOOK_KEY, JSON.stringify(book));
}
