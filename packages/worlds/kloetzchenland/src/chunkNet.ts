import { isValidVoxelDelta, voxelBoundsFor, type ChunkCoord, type VoxelDeltaTuple } from '@brett-und-blatt/welt3d/light';
import { WORLD_CHUNK_REQUEST_MAX, worldChunkDeltas, worldChunkKey, worldChunkPieceCells, type WorldChunkNotice } from '@brett-und-blatt/online';

/*
 * Chunks beim Raum anfragen (WA-I1, #1844): Im Welt-Raum hält der Server alle Änderungen je Chunk. Ein Gerät fragt
 * die Chunks an, die es gerade lädt (`chunk?`), und bekommt die geänderten zurück (`chunk`), die nächsten zuerst.
 * Der Server schickt Antworten und Hinweise (`welt-voll`) mit der eigenen Kennung als Absender, an der Raumleitung
 * und am Transport vorbei. Rein, ohne React und DOM.
 */

/** Weiteste Grenzen (64 Blöcke hoch); was über der eigenen Welt liegt, nimmt das Raster nicht an. */
const DEEP_BOUNDS = voxelBoundsFor(3, true);

/** Höchstens so oft geht eine Anfrage hinaus (die übrigen Chunks warten auf die nächste). */
export const CHUNK_REQUEST_INTERVAL_MS = 200;

/** Merkt sich, welche Chunks schon angefragt sind, und bündelt neue zu Anfragen mit höchstens 32 Chunks. */
export class ChunkFetcher {
  private asked = new Set<string>();
  private queue: ChunkCoord[] = [];
  /** Zellen, die das Gerät selbst geändert hat, während die Antwort für ihren Chunk noch aussteht. */
  private touched = new Map<string, Set<number>>();

  /** Chunks vormerken (schon angefragte entfallen). */
  want(coords: Iterable<ChunkCoord>): void {
    for (const c of coords) {
      const key = worldChunkKey(c[0], c[1], c[2]);
      if (this.asked.has(key)) continue;
      this.asked.add(key);
      this.queue.push([c[0], c[1], c[2]]);
      this.touched.set(key, new Set());
    }
  }

  /** Nächste Anfrage als Text fürs Netz (`null`: nichts offen). */
  takeRequest(by: string): string | null {
    if (this.queue.length === 0) return null;
    const c = this.queue.splice(0, WORLD_CHUNK_REQUEST_MAX);
    return JSON.stringify({ k: 'e', s: 0, p: { type: 'chunk?', c, by } });
  }

  /** Eigene Änderungen merken, damit eine verspätete Antwort sie nicht überschreibt. */
  noteLocal(deltas: readonly VoxelDeltaTuple[]): void {
    for (const d of deltas) this.touched.get(worldChunkKey(d[0], d[1], d[2]))?.add(d[3]);
  }

  /** Alles vergessen (Neustart der Welt, neuer Schnappschuss): danach wird neu angefragt. */
  reset(): void {
    this.asked.clear();
    this.queue = [];
    this.touched.clear();
  }

  /** Änderungen aus einer Antwort, ohne Zellen, die das Gerät inzwischen selbst geändert hat. */
  accept(deltas: readonly VoxelDeltaTuple[]): VoxelDeltaTuple[] {
    return deltas.filter((d) => !this.touched.get(worldChunkKey(d[0], d[1], d[2]))?.has(d[3]));
  }

  get pending(): number {
    return this.queue.length;
  }
}

export type ServerChunkMessage = { kind: 'chunks'; deltas: VoxelDeltaTuple[] } | { kind: 'notice'; notice: WorldChunkNotice };

/** Liest eine Antwort des Servers (`chunk` oder `welt-voll`); `null` für alles andere oder Ungültiges. */
export function parseServerChunkMessage(payload: string): ServerChunkMessage | null {
  if (!payload.includes('"chunk"') && !payload.includes('"welt-voll"')) return null;
  let p: { type?: unknown; list?: unknown; stufe?: unknown } | undefined;
  try {
    const wire = JSON.parse(payload) as { k?: unknown; p?: typeof p };
    p = wire.k === 'e' ? wire.p : undefined;
  } catch {
    return null;
  }
  if (!p || typeof p !== 'object') return null;
  if (p.type === 'welt-voll') return p.stufe === 'voll' || p.stufe === 'fast-voll' ? { kind: 'notice', notice: p.stufe } : null;
  if (p.type !== 'chunk' || !Array.isArray(p.list)) return null;
  const deltas: VoxelDeltaTuple[] = [];
  for (const piece of p.list) {
    const read = worldChunkPieceCells(piece);
    if (!read) return null;
    for (const d of worldChunkDeltas(read.coord, read.cells)) {
      if (isValidVoxelDelta(d, DEEP_BOUNDS)) deltas.push(d as VoxelDeltaTuple);
    }
  }
  return { kind: 'chunks', deltas };
}
