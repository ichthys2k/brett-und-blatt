import { CHUNK_SIZE, chunkKey, lightEmission, lightPassCost, worldToChunkCoord, type ChunkData, type VoxelWorldGrid } from '@brett-und-blatt/welt3d/light';

/*
 * Wie hell ist es an einer Zelle (0–15)? Für die Klötzchen-Wesen im Überlebensmodus (#2230, Etappe 2): sie meiden Licht.
 * Das genaue Lichtfeld (`voxel/light.ts`) entsteht nur im Mesher-Worker und nur mit Schalter; hier rechnet das führende Gerät
 * einzelne Zellen nach denselben Regeln (Quelle, −1 je Schritt, Dämpfung `lightPass`), auf Abruf und kurz gemerkt. Das
 * Himmelslicht ist seitlich angenähert: offene Spalte in der Nähe, je Schritt eins dunkler. Erzeugt nie Chunks.
 */

type Emitter = readonly [x: number, y: number, z: number, level: number];
type Reader = Pick<VoxelWorldGrid, 'getChunk' | 'bounds'>;

/** So lange (Sekunden) gelten gemerkte Werte; danach zählen neue Fackeln und Mauern. */
const TTL = 2;
/** So viele Lichtquellen bleiben höchstens gemerkt. */
const MAX_FLOODS = 48;
/** So weit schaut das Himmelslicht seitlich. */
const SKY_REACH = 6;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

export class LightProbe {
  private emitters = new Map<string, { chunk: ChunkData; revision: number; list: Emitter[] }>();
  private floods = new Map<string, { r: number; level: Uint8Array }>();
  private skies = new Map<string, number>();
  private age = 0;

  /** Oberkante der Welt (tiefe Welten sind höher). */
  private readonly top: number;

  constructor(private readonly grid: Reader) {
    this.top = (grid.bounds.maxCy + 1) * CHUNK_SIZE;
  }

  tick(dt: number): void {
    this.age += dt;
    if (this.age < TTL) return;
    this.age = 0;
    this.floods.clear();
    this.skies.clear();
    if (this.emitters.size > 400) this.emitters.clear();
  }

  /** Helligkeit für Wesen: Lampen zählen immer, der Himmel nur so hell wie die Tageszeit (`daylight` 0–1). */
  at(x: number, y: number, z: number, daylight: number): number {
    return Math.max(this.block(x, y, z), this.sky(x, y, z) * daylight);
  }

  private id(x: number, y: number, z: number): number {
    const { coord, idx } = worldToChunkCoord(x, y, z);
    return this.grid.getChunk(coord)?.blocks[idx] ?? 0;
  }

  private emittersOf(cx: number, cy: number, cz: number): readonly Emitter[] {
    const chunk = this.grid.getChunk([cx, cy, cz]);
    if (!chunk) return [];
    const key = chunkKey([cx, cy, cz]);
    const have = this.emitters.get(key);
    if (have && have.chunk === chunk && have.revision === chunk.revision) return have.list;
    const list: Emitter[] = [];
    for (let i = 0; i < chunk.blocks.length; i += 1) {
      const level = lightEmission(chunk.blocks[i]!);
      if (level > 0) list.push([cx * CHUNK_SIZE + (i & 15), cy * CHUNK_SIZE + ((i >> 8) & 15), cz * CHUNK_SIZE + ((i >> 4) & 15), level]);
    }
    this.emitters.set(key, { chunk, revision: chunk.revision, list });
    return list;
  }

  /** Blocklicht an der Zelle: hellster Weg von einer Quelle in Reichweite. */
  block(x: number, y: number, z: number): number {
    const { coord } = worldToChunkCoord(x, y, z);
    let best = 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dz = -1; dz <= 1; dz += 1) for (let dx = -1; dx <= 1; dx += 1) {
      for (const e of this.emittersOf(coord[0] + dx, coord[1] + dy, coord[2] + dz)) {
        if (e[3] - Math.abs(e[0] - x) - Math.abs(e[1] - y) - Math.abs(e[2] - z) <= best) continue;
        const f = this.flood(e);
        const n = f.r * 2 + 1;
        best = Math.max(best, f.level[((y - e[1] + f.r) * n + (z - e[2] + f.r)) * n + (x - e[0] + f.r)] ?? 0);
      }
    }
    return best;
  }

  private flood(e: Emitter): { r: number; level: Uint8Array } {
    const key = e.join();
    const have = this.floods.get(key);
    if (have) return have;
    const r = e[3];
    const n = r * 2 + 1;
    const level = new Uint8Array(n * n * n);
    // Nach Helligkeit geordnet: jede Zelle wird mit ihrem hellsten Weg zuerst besucht.
    const rings: number[][] = Array.from({ length: r + 1 }, () => []);
    const mid = (r * n + r) * n + r;
    level[mid] = r;
    rings[r]!.push(mid);
    for (let v = r; v > 1; v -= 1) {
      for (const i of rings[v]!) {
        if (level[i] !== v) continue;
        const lx = i % n;
        const lz = Math.floor(i / n) % n;
        const ly = Math.floor(i / (n * n));
        for (const [ax, ay, az] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
          const px = lx + ax;
          const py = ly + ay;
          const pz = lz + az;
          if (px < 0 || py < 0 || pz < 0 || px >= n || py >= n || pz >= n) continue;
          const cost = lightPassCost(this.id(e[0] + px - r, e[1] + py - r, e[2] + pz - r));
          const j = (py * n + pz) * n + px;
          if (cost === 0 || v - cost <= level[j]!) continue;
          level[j] = v - cost;
          rings[v - cost]!.push(j);
        }
      }
    }
    if (this.floods.size >= MAX_FLOODS) this.floods.clear();
    const out = { r, level };
    this.floods.set(key, out);
    return out;
  }

  private open(x: number, y: number, z: number): boolean {
    for (let up = y; up < this.top; up += 1) if (lightPassCost(this.id(x, up, z)) !== 1) return false;
    return true;
  }

  /** Himmelslicht 0–15 (Tag). */
  sky(x: number, y: number, z: number): number {
    const key = `${x},${y},${z}`;
    const have = this.skies.get(key);
    if (have !== undefined) return have;
    let best = this.open(x, y, z) ? 15 : 0;
    if (best === 0) {
      for (const [dx, dz] of DIRS) {
        for (let s = 1; s <= SKY_REACH; s += 1) {
          if (lightPassCost(this.id(x + dx * s, y, z + dz * s)) === 0) break;
          if (this.open(x + dx * s, y, z + dz * s)) {
            best = Math.max(best, 15 - s * (dx !== 0 && dz !== 0 ? 2 : 1));
            break;
          }
        }
      }
    }
    this.skies.set(key, best);
    return best;
  }
}
