import { VOXEL_MAX_CY, VOXEL_MIN_CY, type ChunkCoord } from '@brett-und-blatt/welt3d/light';

/*
 * Chunk-Streaming für Klötzchenland (#1639): Planung, welche Chunks um den Spieler
 * sichtbar sein sollen. Reine Funktionen ohne three, React und DOM.
 */

/** Chunks in jede Richtung, die gezeichnet werden (3 = 7 × 7 Chunks um den Spieler). */
export const STREAM_RADIUS = 3;
/** Chunks pro Bild, die erzeugt und gemeshed werden dürfen (hält die Bildrate ruhig). */
export const STREAM_CHUNKS_PER_FRAME = 3;

/** Nebel passend zum Streaming-Radius: der Rand der geladenen Welt bleibt unsichtbar. */
export const STREAM_FOG: readonly [near: number, far: number] = [22, 44];

/**
 * Streaming ist standardmäßig an; abschalten mit `?gross=0` (Adresse oder Hash)
 * oder gespeichert `0` unter `brett-und-blatt:gross`.
 */
export function streamingEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    return i < 0 ? null : new URLSearchParams(s.slice(i)).get('gross');
  };
  const v = (loc ? (pick(loc.search) ?? pick(loc.hash)) : null) ?? stored ?? null;
  return !(v === '0' || v === 'aus');
}

export const STREAMING_SWITCH_KEY = 'brett-und-blatt:gross';

/** Chunk-Koordinate eines Weltpunkts. */
export function chunkOfPoint(wx: number, wz: number): readonly [cx: number, cz: number] {
  return [Math.floor(wx / 16), Math.floor(wz / 16)];
}

/** Gewünschte Chunks um `(cx, cz)`, nächste zuerst. */
export function streamWanted(cx: number, cz: number, radius = STREAM_RADIUS): ChunkCoord[] {
  const out: { c: ChunkCoord; d: number }[] = [];
  for (let dz = -radius; dz <= radius; dz += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      for (let cy = VOXEL_MIN_CY; cy <= VOXEL_MAX_CY; cy += 1) {
        out.push({ c: [cx + dx, cy, cz + dz], d: dx * dx + dz * dz + cy * 0.01 });
      }
    }
  }
  out.sort((a, b) => a.d - b.d);
  return out.map((o) => o.c);
}

/** Bleibt der Chunk geladen? Ein Chunk Rand mehr als gezeichnet, damit Kanten sauber bleiben. */
export function streamKeeps(coord: ChunkCoord, cx: number, cz: number, radius = STREAM_RADIUS): boolean {
  return Math.abs(coord[0] - cx) <= radius + 1 && Math.abs(coord[2] - cz) <= radius + 1;
}
