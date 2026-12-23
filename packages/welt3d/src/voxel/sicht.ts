import { CHUNK_SIZE, CHUNK_VOLUME, type ChunkCoord, type ChunkData } from '../light/types';
import { chunkKey, type VoxelWorldBounds } from './chunks';
import { lightPassCost } from './light';

/*
 * Welche Chunks kann man von hier überhaupt sehen? (#2230, Etappe 5) In der tiefen Welt liegt unter jeder Wiese eine Lage mit
 * Höhlen; ohne diese Prüfung kostete sie immer Zeichenaufrufe. Je Chunk wird einmal gerechnet, welche seiner sechs Seiten durch
 * durchsichtige Zellen verbunden sind; von der Kamera aus geht es dann von Chunk zu Chunk, nie in die Gegenrichtung.
 * Die Prüfung zeigt eher zu viel als zu wenig. Rein, ohne three und DOM.
 */

/** Seiten 0–5: +X, −X, +Y, −Y, +Z, −Z (wie `VoxelFaceDir`); `f ^ 1` ist die Gegenseite. */
const STEP = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const;
const ALL = 0x3f;
const OPEN: readonly number[] = [ALL, ALL, ALL, ALL, ALL, ALL];

const seen = new Uint8Array(CHUNK_VOLUME);
const stack = new Uint16Array(CHUNK_VOLUME);

/** Je Seite eine Maske der Seiten, die von ihr aus durch durchsichtige Zellen erreichbar sind. */
export function chunkFaceLinks(blocks: Uint8Array): readonly number[] {
  const links = [0, 0, 0, 0, 0, 0];
  seen.fill(0);
  const last = CHUNK_SIZE - 1;
  for (let start = 0; start < CHUNK_VOLUME; start += 1) {
    const [sx, sz, sy] = [start & 15, (start >> 4) & 15, start >> 8];
    // Nur Hohlräume am Rand zählen.
    if (sx !== 0 && sx !== last && sy !== 0 && sy !== last && sz !== 0 && sz !== last) continue;
    if (seen[start] === 1 || lightPassCost(blocks[start]!) === 0) continue;
    let mask = 0;
    let n = 1;
    stack[0] = start;
    seen[start] = 1;
    while (n > 0) {
      n -= 1;
      const i = stack[n]!;
      const [x, z, y] = [i & 15, (i >> 4) & 15, i >> 8];
      const visit = (j: number) => {
        if (seen[j] === 1 || lightPassCost(blocks[j]!) === 0) return;
        seen[j] = 1;
        stack[n] = j;
        n += 1;
      };
      if (x === last) mask |= 1;
      else visit(i + 1);
      if (x === 0) mask |= 2;
      else visit(i - 1);
      if (y === last) mask |= 4;
      else visit(i + 256);
      if (y === 0) mask |= 8;
      else visit(i - 256);
      if (z === last) mask |= 16;
      else visit(i + 16);
      if (z === 0) mask |= 32;
      else visit(i - 16);
    }
    for (let f = 0; f < 6; f += 1) if ((mask & (1 << f)) !== 0) links[f]! |= mask;
    if (mask === ALL) break;
  }
  return links;
}

export class ChunkSight {
  private readonly links = new WeakMap<ChunkData, { revision: number; links: readonly number[] }>();

  constructor(
    private readonly getChunk: (coord: ChunkCoord) => ChunkData | undefined,
    private readonly bounds: Pick<VoxelWorldBounds, 'minCy' | 'maxCy'>,
  ) {}

  private linksOf(coord: ChunkCoord): readonly number[] {
    const chunk = this.getChunk(coord);
    if (!chunk) return OPEN;
    const have = this.links.get(chunk);
    if (have && have.revision === chunk.revision) return have.links;
    const links = chunkFaceLinks(chunk.blocks);
    this.links.set(chunk, { revision: chunk.revision, links });
    return links;
  }

  /** Schlüssel aller Chunks bis `radius` um die Kamera, die durch Hohlräume zu sehen sein könnten. */
  visibleFrom(pos: readonly [number, number, number], radius: number): Set<string> {
    const { minCy, maxCy } = this.bounds;
    const [cx, cz] = [Math.floor(pos[0] / CHUNK_SIZE), Math.floor(pos[2] / CHUNK_SIZE)];
    const cy = Math.min(maxCy, Math.max(minCy, Math.floor(pos[1] / CHUNK_SIZE)));
    const out = new Set<string>([chunkKey([cx, cy, cz])]);
    // Je Chunk und Eintrittsseite höchstens einmal je Satz gegangener Richtungen.
    const done = new Set<string>();
    const queue: { c: ChunkCoord; from: number; went: number }[] = [{ c: [cx, cy, cz], from: -1, went: 0 }];
    for (let i = 0; i < queue.length; i += 1) {
      const { c, from, went } = queue[i]!;
      // Am Standort selbst sind alle Seiten offen (die Kamera steht vielleicht dicht an der Wand).
      const open = from < 0 ? ALL : this.linksOf(c)[from]!;
      for (let f = 0; f < 6; f += 1) {
        if ((open & (1 << f)) === 0 || (went & (1 << (f ^ 1))) !== 0) continue;
        const n: ChunkCoord = [c[0] + STEP[f]![0], c[1] + STEP[f]![1], c[2] + STEP[f]![2]];
        if (n[1] < minCy || n[1] > maxCy || Math.abs(n[0] - cx) > radius || Math.abs(n[2] - cz) > radius) continue;
        const next = went | (1 << f);
        const key = chunkKey(n);
        const id = `${key}:${f}:${next}`;
        if (done.has(id)) continue;
        done.add(id);
        out.add(key);
        queue.push({ c: n, from: f ^ 1, went: next });
      }
    }
    return out;
  }
}
