import { CHUNK_SIZE, type ChunkCoord, type ChunkData } from '../light/types';
import { BLOCK_STONE, VOXEL_BLOCK_DEFS } from './chunks';

/*
 * Licht je Voxel (Welten-Ausbau 3.A, #1842): Himmelslicht und Blocklicht, je 0..15.
 * Rein und ohne three/DOM: läuft im Mesher-Worker (`mesher.worker.ts`), im Sync-Rückfall und im Test.
 *
 * Licht wird nie gespeichert und nie verschickt: Jedes Gerät leitet es aus den Blöcken ab, deshalb sehen alle dasselbe.
 * Gerechnet wird je Chunk in einem Bereich aus 3 × 3 × 3 Chunks (Mitte plus alle Nachbarn). Licht reicht höchstens 15
 * Schritte; eine Quelle außerhalb dieses Bereichs liegt mindestens 17 Schritte vom Rand der Mitte entfernt und kann sie
 * nicht erreichen, und ein Weg, der den Bereich verlässt und zurückkommt, ist länger als 15. Das Ergebnis ist also genau
 * das Licht der ganzen Welt – zwei Nachbarchunks zeigen an ihrer Grenze dieselben Werte (keine Naht), und die Reihenfolge
 * der Änderungen spielt keine Rolle (der Wert ist das Maximum über alle Wege, ein eindeutiger Fixpunkt).
 *
 * Regeln:
 * - Himmelslicht: Von oben fällt 15 senkrecht nach unten, solange die Zellen klar sind (Luft, Glas). Danach breitet es sich
 *   wie Blocklicht aus (−1 je Schritt, seitlich und nach unten).
 * - Blocklicht: Jede Quelle (`emits`) startet mit ihrem Wert, jeder Schritt kostet 1 plus die Dämpfung `lightPass` der Zelle,
 *   in die das Licht tritt.
 * - Undurchsichtige Blöcke ohne `lightPass` halten Licht auf (Wert 0); eine Lichtquelle behält trotzdem ihren eigenen Wert.
 */

export const LIGHT_MAX = 15;
/** Kantenlänge des Lichtfelds eines Chunks mit einem Block Rand je Seite (−1..16). */
export const LIGHT_FIELD_SIZE = CHUNK_SIZE + 2;
export const LIGHT_FIELD_VOLUME = LIGHT_FIELD_SIZE * LIGHT_FIELD_SIZE * LIGHT_FIELD_SIZE;

/**
 * Lichtfeld eines Chunks samt einem Block Rand: `LIGHT_FIELD_VOLUME` Bytes, je Zelle oberes Halbbyte Himmelslicht,
 * unteres Blocklicht. Abgeleitet, nicht gespeichert, nicht im Netz.
 */
export type ChunkLightField = Uint8Array;

/**
 * Blöcke des 3 × 3 × 3-Bereichs um einen Chunk. `chunks[(dx+1) + (dy+1)*3 + (dz+1)*9]` ist der Nachbar bei (dx, dy, dz)
 * oder `null`; fehlende Chunks zählen unter dem Weltboden als Fels (`solidMissing`), sonst als Luft (offener Himmel).
 */
export interface ChunkLightRegion {
  coord: ChunkCoord;
  chunks: readonly (Uint8Array | null)[];
  solidMissing: readonly boolean[];
  /** Je Spalte (x + z*48) über dem Bereich offen (1) oder bedeckt (0); fehlt = überall offen. */
  skyOpen?: Uint8Array | null;
}

const R = CHUNK_SIZE * 3; // 48
const R2 = R * R;
const REGION_VOLUME = R * R * R;

/** Kosten, um eine Zelle mit diesem Block zu betreten: 0 = undurchlässig, sonst 1 + Dämpfung. */
const PASS_COST = new Uint8Array(256);
/** Eigenes Licht des Blocks (0..15). */
const EMIT = new Uint8Array(256);
for (let id = 0; id < 256; id += 1) {
  const def = VOXEL_BLOCK_DEFS[id];
  if (!def) {
    PASS_COST[id] = id === 0 ? 1 : 0;
    continue;
  }
  const transparent = !def.opaque || def.lightPass !== undefined;
  PASS_COST[id] = transparent ? 1 + Math.max(0, Math.min(14, Math.round(def.lightPass ?? 0))) : 0;
  EMIT[id] = Math.max(0, Math.min(LIGHT_MAX, Math.round(def.emits ?? 0)));
}

/** Kosten, um in einen Block zu treten (0 = hält Licht auf). */
export function lightPassCost(blockId: number): number {
  return PASS_COST[blockId & 255]!;
}

/** Eigenes Licht eines Blocks (0..15). */
export function lightEmission(blockId: number): number {
  return EMIT[blockId & 255]!;
}

const regionIndex = (x: number, y: number, z: number): number => (y * R + z) * R + x;

// Wiederverwendete Puffer (je Worker bzw. Hauptthread einmal), damit die Rechnung keinen Müll erzeugt.
let scratch: {
  blocks: Uint8Array;
  cost: Uint8Array;
  sky: Uint8Array;
  blk: Uint8Array;
  inQueue: Uint8Array;
  queue: Int32Array;
} | null = null;

function getScratch() {
  if (!scratch) {
    scratch = {
      blocks: new Uint8Array(REGION_VOLUME),
      cost: new Uint8Array(REGION_VOLUME),
      sky: new Uint8Array(REGION_VOLUME),
      blk: new Uint8Array(REGION_VOLUME),
      inQueue: new Uint8Array(REGION_VOLUME),
      queue: new Int32Array(REGION_VOLUME),
    };
  }
  return scratch;
}

/**
 * Breitensuche mit Nachbessern: Eine Zelle kommt erneut in die Schlange, wenn sie heller wird. Weil Licht nur abnimmt
 * (Kosten ≥ 1, außer dem senkrechten Himmelslicht), endet das schnell und liefert unabhängig von der Reihenfolge das
 * Maximum über alle Wege.
 */
function propagate(level: Uint8Array, cost: Uint8Array, inQueue: Uint8Array, queue: Int32Array, head: number, tail: number, skyRule: boolean): void {
  const n = REGION_VOLUME;
  let count = tail - head;
  let h = head % n;
  let t = tail % n;
  while (count > 0) {
    const i = queue[h]!;
    h = h + 1 === n ? 0 : h + 1;
    count -= 1;
    inQueue[i] = 0;
    const v = level[i]!;
    if (v <= 1) continue;
    const x = i % R;
    const z = ((i - x) / R) % R;
    const y = (i - x - z * R) / R2;
    for (let d = 0; d < 6; d += 1) {
      let j: number;
      if (d === 0) {
        if (x === R - 1) continue;
        j = i + 1;
      } else if (d === 1) {
        if (x === 0) continue;
        j = i - 1;
      } else if (d === 2) {
        if (z === R - 1) continue;
        j = i + R;
      } else if (d === 3) {
        if (z === 0) continue;
        j = i - R;
      } else if (d === 4) {
        if (y === R - 1) continue;
        j = i + R2;
      } else {
        if (y === 0) continue;
        j = i - R2;
      }
      const c = cost[j]!;
      if (c === 0) continue;
      // Himmelslicht fällt durch klare Zellen ohne Verlust senkrecht nach unten.
      const nv = skyRule && d === 5 && v === LIGHT_MAX && c === 1 ? LIGHT_MAX : v - c;
      if (nv > level[j]!) {
        level[j] = nv;
        if (inQueue[j] === 0) {
          inQueue[j] = 1;
          queue[t] = j;
          t = t + 1 === n ? 0 : t + 1;
          count += 1;
        }
      }
    }
  }
}

/** Rechnet das Lichtfeld eines Chunks (mit einem Block Rand) aus seinem 3 × 3 × 3-Bereich. */
export function computeChunkLight(region: ChunkLightRegion): ChunkLightField {
  const s = getScratch();
  const { blocks, cost, sky, blk, inQueue, queue } = s;

  // Blöcke des Bereichs einsammeln.
  for (let dz = 0; dz < 3; dz += 1) {
    for (let dy = 0; dy < 3; dy += 1) {
      for (let dx = 0; dx < 3; dx += 1) {
        const slot = dx + dy * 3 + dz * 9;
        const src = region.chunks[slot] ?? null;
        const fill = src ? 0 : region.solidMissing[slot] ? BLOCK_STONE : 0;
        for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
          const ry = dy * CHUNK_SIZE + ly;
          for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
            const rz = dz * CHUNK_SIZE + lz;
            const base = regionIndex(dx * CHUNK_SIZE, ry, rz);
            if (src) {
              const off = (ly << 8) | (lz << 4);
              for (let lx = 0; lx < CHUNK_SIZE; lx += 1) blocks[base + lx] = src[off + lx]!;
            } else {
              blocks.fill(fill, base, base + CHUNK_SIZE);
            }
          }
        }
      }
    }
  }
  for (let i = 0; i < REGION_VOLUME; i += 1) cost[i] = PASS_COST[blocks[i]!]!;
  sky.fill(0);
  blk.fill(0);
  inQueue.fill(0);

  // Himmelslicht: Spalten von oben.
  const skyOpen = region.skyOpen ?? null;
  for (let z = 0; z < R; z += 1) {
    for (let x = 0; x < R; x += 1) {
      if (skyOpen && skyOpen[x + z * R] === 0) continue;
      for (let y = R - 1; y >= 0; y -= 1) {
        const i = regionIndex(x, y, z);
        if (cost[i] !== 1) {
          // Dämpfender Block (Laub, Wasser): dort beginnt die Ausbreitung mit Verlust.
          const c = cost[i]!;
          if (c > 1 && LIGHT_MAX - c > sky[i]!) sky[i] = LIGHT_MAX - c;
          break;
        }
        sky[i] = LIGHT_MAX;
      }
    }
  }
  // Startzellen: helle Zellen, neben denen es dunkler werden kann.
  let tail = 0;
  for (let i = 0; i < REGION_VOLUME; i += 1) {
    const v = sky[i]!;
    if (v === 0) continue;
    const x = i % R;
    const z = ((i - x) / R) % R;
    const y = (i - x - z * R) / R2;
    let edge = v < LIGHT_MAX;
    if (!edge) {
      edge =
        (x < R - 1 && cost[i + 1]! > 0 && sky[i + 1]! < LIGHT_MAX - 1) ||
        (x > 0 && cost[i - 1]! > 0 && sky[i - 1]! < LIGHT_MAX - 1) ||
        (z < R - 1 && cost[i + R]! > 0 && sky[i + R]! < LIGHT_MAX - 1) ||
        (z > 0 && cost[i - R]! > 0 && sky[i - R]! < LIGHT_MAX - 1) ||
        (y > 0 && cost[i - R2]! > 0 && sky[i - R2]! < LIGHT_MAX);
    }
    if (edge) {
      inQueue[i] = 1;
      queue[tail] = i;
      tail += 1;
    }
  }
  propagate(sky, cost, inQueue, queue, 0, tail, true);

  // Blocklicht: von jeder Quelle.
  inQueue.fill(0);
  tail = 0;
  for (let i = 0; i < REGION_VOLUME; i += 1) {
    const e = EMIT[blocks[i]!]!;
    if (e === 0) continue;
    blk[i] = e;
    inQueue[i] = 1;
    queue[tail] = i;
    tail += 1;
  }
  if (tail > 0) propagate(blk, cost, inQueue, queue, 0, tail, false);

  // Mitte samt einem Block Rand herausschneiden.
  const field = new Uint8Array(LIGHT_FIELD_VOLUME);
  let o = 0;
  for (let y = -1; y <= CHUNK_SIZE; y += 1) {
    for (let z = -1; z <= CHUNK_SIZE; z += 1) {
      for (let x = -1; x <= CHUNK_SIZE; x += 1) {
        const i = regionIndex(CHUNK_SIZE + x, CHUNK_SIZE + y, CHUNK_SIZE + z);
        field[o] = (sky[i]! << 4) | blk[i]!;
        o += 1;
      }
    }
  }
  return field;
}

/** Index einer Zelle (−1..16 je Achse, lokal zum Chunk) im Lichtfeld. */
export function lightFieldIndex(lx: number, ly: number, lz: number): number {
  return ((ly + 1) * LIGHT_FIELD_SIZE + (lz + 1)) * LIGHT_FIELD_SIZE + (lx + 1);
}

/** Himmelslicht (0..15) an einer lokalen Zelle (−1..16). */
export function skyLightAt(field: ChunkLightField, lx: number, ly: number, lz: number): number {
  return field[lightFieldIndex(lx, ly, lz)]! >> 4;
}

/** Blocklicht (0..15) an einer lokalen Zelle (−1..16). */
export function blockLightAt(field: ChunkLightField, lx: number, ly: number, lz: number): number {
  return field[lightFieldIndex(lx, ly, lz)]! & 15;
}

/** Kurzer Fingerabdruck eines Lichtfelds (FNV-1a), um unveränderte Nachbarn nicht neu zu bauen. */
export function lightFieldHash(field: ChunkLightField): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < field.length; i += 1) {
    h ^= field[i]!;
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Sammelt den 3 × 3 × 3-Bereich um `coord`. `getChunk` liefert geladene Chunks; fehlende unter `minCy` zählen als Fels.
 * Liegen über dem Bereich noch Chunks (`maxCy` größer als `coord[1] + 1`), wird je Spalte geprüft, ob der Himmel frei ist.
 */
export function collectLightRegion(
  coord: ChunkCoord,
  getChunk: (coord: ChunkCoord) => ChunkData | undefined,
  minCy: number,
  maxCy: number = coord[1] + 1,
): ChunkLightRegion {
  const chunks: (Uint8Array | null)[] = [];
  const solidMissing: boolean[] = [];
  for (let dz = -1; dz <= 1; dz += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const c: ChunkCoord = [coord[0] + dx, coord[1] + dy, coord[2] + dz];
        const slot = dx + 1 + (dy + 1) * 3 + (dz + 1) * 9;
        chunks[slot] = getChunk(c)?.blocks ?? null;
        solidMissing[slot] = c[1] < minCy;
      }
    }
  }
  let skyOpen: Uint8Array | null = null;
  if (maxCy > coord[1] + 1) {
    skyOpen = new Uint8Array(R2).fill(1);
    for (let cy = coord[1] + 2; cy <= maxCy; cy += 1) {
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const above = getChunk([coord[0] + dx, cy, coord[2] + dz])?.blocks;
          if (!above) continue;
          for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
            for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
              const col = (dx + 1) * CHUNK_SIZE + lx + ((dz + 1) * CHUNK_SIZE + lz) * R;
              if (skyOpen[col] === 0) continue;
              for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
                if (PASS_COST[above[(ly << 8) | (lz << 4) | lx]!] !== 1) {
                  skyOpen[col] = 0;
                  break;
                }
              }
            }
          }
        }
      }
    }
  }
  return { coord, chunks, solidMissing, skyOpen };
}

/** Die sechs Blockscheiben der direkten Nachbarn aus einem Lichtbereich (für Face-Culling und AO im Mesher). */
export function neighborSlicesFromRegion(region: ChunkLightRegion): {
  px: Uint8Array | null;
  nx: Uint8Array | null;
  py: Uint8Array | null;
  ny: Uint8Array | null;
  pz: Uint8Array | null;
  nz: Uint8Array | null;
} {
  const at = (dx: number, dy: number, dz: number) => region.chunks[dx + 1 + (dy + 1) * 3 + (dz + 1) * 9] ?? null;
  return { px: at(1, 0, 0), nx: at(-1, 0, 0), py: at(0, 1, 0), ny: at(0, -1, 0), pz: at(0, 0, 1), nz: at(0, 0, -1) };
}

/**
 * Chunks, deren Licht sich ändern kann, wenn bei `(wx, wy, wz)` ein Block wechselt: Licht reicht höchstens 14 Schritte
 * weiter, Himmelslicht kann zusätzlich die ganze Spalte darunter treffen. Das ist die Kandidatenliste; neu gebaut wird
 * davon nur, was wirklich anderes Licht hat (Vergleich über `lightFieldHash`).
 */
export function lightCandidateChunks(
  wx: number,
  wy: number,
  wz: number,
  bounds: { minCx: number; maxCx: number; minCy: number; maxCy: number; minCz: number; maxCz: number },
): ChunkCoord[] {
  const reach = LIGHT_MAX - 1;
  const ccx = Math.floor(wx / CHUNK_SIZE);
  const ccy = Math.floor(wy / CHUNK_SIZE);
  const ccz = Math.floor(wz / CHUNK_SIZE);
  const out: ChunkCoord[] = [];
  const axisDist = (p: number, c: number) => {
    const lo = c * CHUNK_SIZE;
    const hi = lo + CHUNK_SIZE - 1;
    return p < lo ? lo - p : p > hi ? p - hi : 0;
  };
  for (let cy = bounds.minCy; cy <= Math.min(bounds.maxCy, ccy + 1); cy += 1) {
    for (let cz = Math.max(bounds.minCz, ccz - 1); cz <= Math.min(bounds.maxCz, ccz + 1); cz += 1) {
      for (let cx = Math.max(bounds.minCx, ccx - 1); cx <= Math.min(bounds.maxCx, ccx + 1); cx += 1) {
        // Darunter liegende Chunks erreicht das senkrechte Himmelslicht ohne Verlust.
        const dv = cy < ccy ? 0 : axisDist(wy, cy);
        const d = axisDist(wx, cx) + axisDist(wz, cz) + dv;
        if (d <= reach) out.push([cx, cy, cz]);
      }
    }
  }
  return out;
}

/** Untergrenze der Helligkeit: niemand steht im Schwarzen (Kinderregel), auch nachts und unter Tage. */
export const VOXEL_MIN_LIGHT = 0.22;
/** Untergrenze mit „Nacht heller“ aus den Welt-Einstellungen. */
export const VOXEL_MIN_LIGHT_BRIGHT = 0.4;
/** Warmer Ton des Blocklichts (Laternen, Leuchtstein), Farbe 0..1. */
export const VOXEL_BLOCK_LIGHT_TINT: readonly [number, number, number] = [1, 0.86, 0.6];

/**
 * Helligkeit einer Stelle wie im Shader (`ChunkMesh.tsx`): `max(himmel · tageslicht, block · ton, untergrenze)` je Farbkanal.
 * `sky` und `block` sind 0..1 (Lichtstufe / 15).
 */
export function voxelLightFactor(
  sky: number,
  block: number,
  daylight: number,
  minLight: number = VOXEL_MIN_LIGHT,
  tint: readonly [number, number, number] = VOXEL_BLOCK_LIGHT_TINT,
): [number, number, number] {
  const s = sky * daylight;
  return [Math.max(s, block * tint[0], minLight), Math.max(s, block * tint[1], minLight), Math.max(s, block * tint[2], minLight)];
}

