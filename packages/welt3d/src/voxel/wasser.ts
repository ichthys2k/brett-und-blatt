import { CHUNK_SIZE, type ChunkCoord } from '../light/types';
import { BLOCK_AIR, BLOCK_WATER, getVoxelBlockDef } from './chunks';
import type { ChunkLightRegion } from './light';
import type { VoxelBlockQuery } from './voxelPhysics';

/*
 * Fließendes Wasser als berechnetes Gleichgewicht (Welten-Ausbau 3.B, #1848). Rein und ohne three/DOM: läuft im
 * Mesher-Worker (`mesher.worker.ts`), im Sync-Rückfall, in der Physik und im Test.
 *
 * Nur Quellen sind echte Blöcke (`BLOCK_WATER`, auch die Seen des Generators). Fließwasser wird wie Licht aus dem Blockstand
 * abgeleitet, nie gespeichert und nie verschickt: jedes Gerät rechnet dasselbe, ohne Netzverkehr und ohne Deltas.
 *
 * Regeln (Minecraft-ähnlich):
 * - Wasser fließt nur in Luft. Jeder andere Block hält es auf – auch Formblöcke (Halbstufe, Treppe, Zaun, Zauntor, Tür und
 *   Falltür, offen oder zu), Glas, Laub, Leiter. So bleibt Wasser nie „in“ einem Block, und eine Tür oder ein Zaun ist ein
 *   sicherer Damm. Fließwasser ersetzt oder zerstört nie einen Block.
 * - Nach unten fließt Wasser unbegrenzt: Luft unter Wasser wird fallendes Wasser (Stufe 8, Kennzeichen „fällt“).
 * - Seitlich breitet sich Wasser nur aus, wenn es aufliegt (unter ihm ist ein Block oder eine Quelle, keine Luft). Eine Quelle
 *   und fallendes Wasser beim Aufkommen geben Stufe 7 weiter, jeder weitere Schritt eine weniger: höchstens 7 Stufen.
 * - Gibt es in höchstens 4 Schritten eine Kante (Luft mit Luft darunter), fließt Wasser nur in die Richtungen mit der
 *   kürzesten Strecke dorthin, sonst in alle vier.
 *
 * Die Stufen sind der kleinste Fixpunkt dieser Regeln. Weil Stufen nur steigen und jede Regel monoton ist, ist er eindeutig
 * und hängt weder von der Reihenfolge der Änderungen noch von der Ladefolge der Chunks ab, nur vom Blockstand. Wird eine
 * Quelle entfernt, verschwindet ihr Fließwasser (kein Wasser trägt sich selbst).
 *
 * Gerechnet wird je Chunk in einem Bereich aus 3 × 3 × 3 Chunks wie beim Licht. Fehlende Chunks halten Wasser auf. Grenze:
 * Wasser, das über mehrere Fallstufen mehr als einen Chunk weit waagerecht herkommt, endet am Bereichsrand; das ist auf
 * jedem Gerät gleich.
 */

/** Stufe einer Quelle und von fallendem Wasser. */
export const FLUID_SOURCE_LEVEL = 8;
/** Seitliche Reichweite in Stufen. */
export const FLUID_MAX_SPREAD = 7;
/** Suchweite für die nächste Kante (Minecraft: 4 bei Wasser). */
export const FLUID_EDGE_SEARCH = 4;
/** Kennzeichen „fällt“ im Feld (Bit 4). */
export const FLUID_FALLING = 16;
export const FLUID_LEVEL_MASK = 15;
/** Kantenlänge des Wasserfelds eines Chunks mit einem Block Rand je Seite (−1..16). */
export const FLUID_FIELD_SIZE = CHUNK_SIZE + 2;
export const FLUID_FIELD_VOLUME = FLUID_FIELD_SIZE * FLUID_FIELD_SIZE * FLUID_FIELD_SIZE;
/** Neuberechnung nur im Umkreis von 8 Blöcken um eine Änderung. */
export const FLUID_UPDATE_RADIUS = 8;
/** Höchstens so viele Zellen je Bild neu rechnen lassen (über Bilder verteilt). */
export const FLUID_CELLS_PER_FRAME = 2000;
/** Strömung schiebt Schwimmende leicht mit, wie ein Förderband (m/s), nie nach unten. */
export const FLUID_CURRENT_SPEED = 1;
/** Oberfläche einer Quelle (leicht abgesenkt wie bisher). */
export const FLUID_SOURCE_SURFACE = 0.88;

/**
 * Wasserfeld eines Chunks samt einem Block Rand: `FLUID_FIELD_VOLUME` Bytes, je Zelle Bits 0–3 Stufe (0 trocken, 1–7
 * Fließwasser, 8 Quelle oder fallend), Bit 4 „fällt“. Abgeleitet, nicht gespeichert, nicht im Netz.
 */
export type ChunkFluidField = Uint8Array;

export interface FlowResult {
  /** Stufen der Mitte samt Rand (18³). */
  field: ChunkFluidField;
  /** Kürzeste Strecke von einer Quelle in Zellen (18³, höchstens 255) – nur für das sichtbare Wachsen. */
  dist: Uint8Array;
  /** Anzahl Zellen mit Fließwasser (ohne Quellen) im Feld; 0 = nur Quellen oder trocken. */
  flowing: number;
}

const R = CHUNK_SIZE * 3; // 48
const R2 = R * R;
const REGION_VOLUME = R * R * R;
/** Zellwerte im Bereich: Luft (Wasser kann hinein), Quelle, sonst Block (hält auf). */
const CELL_BLOCK = 0;
const CELL_AIR = 1;
const CELL_SOURCE = 2;

const regionIndex = (x: number, y: number, z: number): number => (y * R + z) * R + x;
/** Seitliche Schritte: +X, −X, +Z, −Z (Bit 0..3 in der Richtungsmaske). */
const SIDE_DX = [1, -1, 0, 0] as const;
const SIDE_DZ = [0, 0, 1, -1] as const;

let scratch: {
  cell: Uint8Array;
  level: Uint8Array;
  falling: Uint8Array;
  mask: Uint8Array;
  dist: Uint8Array;
  inQueue: Uint8Array;
  queue: Int32Array;
  seen: Int32Array;
  bfs: Int32Array;
} | null = null;

function getScratch() {
  if (!scratch) {
    scratch = {
      cell: new Uint8Array(REGION_VOLUME),
      level: new Uint8Array(REGION_VOLUME),
      falling: new Uint8Array(REGION_VOLUME),
      mask: new Uint8Array(REGION_VOLUME),
      dist: new Uint8Array(REGION_VOLUME),
      inQueue: new Uint8Array(REGION_VOLUME),
      queue: new Int32Array(REGION_VOLUME),
      seen: new Int32Array(REGION_VOLUME),
      bfs: new Int32Array(256),
    };
  }
  return scratch;
}

let seenStamp = 0;

/**
 * Richtungen (Maske aus 4 Bits), in die eine aufliegende Wasserzelle seitlich fließt: zur nächsten Kante in höchstens
 * `FLUID_EDGE_SEARCH` Schritten, sonst in alle Richtungen mit Luft.
 */
function sideMask(i: number, cell: Uint8Array, seen: Int32Array, bfs: Int32Array): number {
  const x0 = i % R;
  const z0 = ((i - x0) / R) % R;
  let best = Number.POSITIVE_INFINITY;
  let bestMask = 0;
  let openMask = 0;
  for (let d = 0; d < 4; d += 1) {
    const x = x0 + SIDE_DX[d]!;
    const z = z0 + SIDE_DZ[d]!;
    if (x < 0 || x >= R || z < 0 || z >= R) continue;
    const m = i + SIDE_DX[d]! + SIDE_DZ[d]! * R;
    if (cell[m] !== CELL_AIR) continue;
    openMask |= 1 << d;
    // Breitensuche von der Nachbarzelle aus (ohne die Startzelle) bis zur nächsten Kante.
    seenStamp += 1;
    if (seenStamp > 0x7ffffff0) {
      seen.fill(0);
      seenStamp = 1;
    }
    seen[i] = seenStamp;
    seen[m] = seenStamp;
    let head = 0;
    let tail = 0;
    bfs[tail++] = m;
    bfs[tail++] = 1;
    let found = Number.POSITIVE_INFINITY;
    while (head < tail) {
      const c = bfs[head++]!;
      const depth = bfs[head++]!;
      if (depth > best) break; // diese Richtung kann die beste nicht mehr erreichen
      const cy = Math.floor(c / R2);
      if (cy > 0 && cell[c - R2] === CELL_AIR) {
        found = depth;
        break;
      }
      if (depth >= FLUID_EDGE_SEARCH) continue;
      const cx = c % R;
      const cz = ((c - cx) / R) % R;
      for (let e = 0; e < 4; e += 1) {
        const nx = cx + SIDE_DX[e]!;
        const nz = cz + SIDE_DZ[e]!;
        if (nx < 0 || nx >= R || nz < 0 || nz >= R) continue;
        const n = c + SIDE_DX[e]! + SIDE_DZ[e]! * R;
        if (seen[n] === seenStamp || cell[n] !== CELL_AIR) continue;
        seen[n] = seenStamp;
        if (tail + 2 > bfs.length) continue;
        bfs[tail++] = n;
        bfs[tail++] = depth + 1;
      }
    }
    if (found < best) {
      best = found;
      bestMask = 1 << d;
    } else if (found === best && found !== Number.POSITIVE_INFINITY) {
      bestMask |= 1 << d;
    }
  }
  return best === Number.POSITIVE_INFINITY ? openMask : bestMask;
}

/**
 * Rechnet die Wasserstufen eines Chunks (mit einem Block Rand) aus seinem 3 × 3 × 3-Bereich – dieselbe Bereichsform wie
 * beim Licht (`collectLightRegion`). Ergebnis hängt nur vom Blockstand ab.
 */
export function flowLevels(region: ChunkLightRegion): FlowResult {
  const s = getScratch();
  const { cell, level, falling, mask, dist, inQueue, queue, seen, bfs } = s;

  // Zellen des Bereichs einsammeln: fehlende Chunks halten Wasser auf.
  for (let dz = 0; dz < 3; dz += 1) {
    for (let dy = 0; dy < 3; dy += 1) {
      for (let dx = 0; dx < 3; dx += 1) {
        const src = region.chunks[dx + dy * 3 + dz * 9] ?? null;
        for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
          const ry = dy * CHUNK_SIZE + ly;
          for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
            const base = regionIndex(dx * CHUNK_SIZE, ry, dz * CHUNK_SIZE + lz);
            if (!src) {
              cell.fill(CELL_BLOCK, base, base + CHUNK_SIZE);
              continue;
            }
            const off = (ly << 8) | (lz << 4);
            for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
              const id = src[off + lx]!;
              cell[base + lx] = id === BLOCK_AIR ? CELL_AIR : id === BLOCK_WATER ? CELL_SOURCE : CELL_BLOCK;
            }
          }
        }
      }
    }
  }
  level.fill(0);
  falling.fill(0);
  mask.fill(255);
  inQueue.fill(0);

  // Kleinster Fixpunkt: von den Quellen aus, Stufen steigen nur (Breitensuche mit Nachbessern, Ringpuffer).
  const n = REGION_VOLUME;
  let tail = 0;
  for (let i = 0; i < n; i += 1) {
    if (cell[i] !== CELL_SOURCE) continue;
    level[i] = FLUID_SOURCE_LEVEL;
    inQueue[i] = 1;
    queue[tail++] = i;
  }
  let head = 0;
  let count = tail;
  tail %= n;
  while (count > 0) {
    const i = queue[head]!;
    head = head + 1 === n ? 0 : head + 1;
    count -= 1;
    inQueue[i] = 0;
    const v = level[i]!;
    const y = Math.floor(i / R2);
    // Nach unten: unbegrenzt.
    if (y > 0) {
      const b = i - R2;
      if (cell[b] === CELL_AIR) {
        if (falling[b] === 0) {
          falling[b] = 1;
          level[b] = FLUID_SOURCE_LEVEL;
          if (inQueue[b] === 0) {
            inQueue[b] = 1;
            queue[tail] = b;
            tail = tail + 1 === n ? 0 : tail + 1;
            count += 1;
          }
        }
        continue; // liegt nicht auf: kein seitliches Fließen
      }
    }
    if (v <= 1) continue;
    let m = mask[i]!;
    if (m === 255) {
      m = sideMask(i, cell, seen, bfs);
      mask[i] = m;
    }
    const nv = v - 1;
    for (let d = 0; d < 4; d += 1) {
      if ((m & (1 << d)) === 0) continue;
      const j = i + SIDE_DX[d]! + SIDE_DZ[d]! * R;
      if (cell[j] !== CELL_AIR || level[j]! >= nv) continue;
      level[j] = nv;
      if (inQueue[j] === 0) {
        inQueue[j] = 1;
        queue[tail] = j;
        tail = tail + 1 === n ? 0 : tail + 1;
        count += 1;
      }
    }
  }

  // Strecke von den Quellen (nur Darstellung): Breitensuche entlang der Fließwege.
  dist.fill(255);
  head = 0;
  tail = 0;
  for (let i = 0; i < n; i += 1) {
    if (cell[i] !== CELL_SOURCE) continue;
    dist[i] = 0;
    queue[tail++] = i;
  }
  while (head < tail) {
    const i = queue[head++]!;
    const di = dist[i]!;
    if (di >= 254) continue;
    const y = Math.floor(i / R2);
    if (y > 0 && cell[i - R2] === CELL_AIR) {
      const b = i - R2;
      if (dist[b] === 255 && level[b]! > 0) {
        dist[b] = di + 1;
        queue[tail++] = b;
      }
      continue;
    }
    const m = mask[i]!;
    if (m === 255 || level[i]! <= 1) continue;
    for (let d = 0; d < 4; d += 1) {
      if ((m & (1 << d)) === 0) continue;
      const j = i + SIDE_DX[d]! + SIDE_DZ[d]! * R;
      if (cell[j] !== CELL_AIR || dist[j] !== 255 || level[j] === 0) continue;
      dist[j] = di + 1;
      queue[tail++] = j;
    }
  }

  // Mitte samt einem Block Rand herausschneiden.
  const field = new Uint8Array(FLUID_FIELD_VOLUME);
  const distOut = new Uint8Array(FLUID_FIELD_VOLUME);
  let flowing = 0;
  let o = 0;
  for (let y = -1; y <= CHUNK_SIZE; y += 1) {
    for (let z = -1; z <= CHUNK_SIZE; z += 1) {
      for (let x = -1; x <= CHUNK_SIZE; x += 1) {
        const i = regionIndex(CHUNK_SIZE + x, CHUNK_SIZE + y, CHUNK_SIZE + z);
        const v = level[i]!;
        field[o] = v | (falling[i] ? FLUID_FALLING : 0);
        distOut[o] = dist[i]!;
        if (v > 0 && cell[i] === CELL_AIR) flowing += 1;
        o += 1;
      }
    }
  }
  return { field, dist: distOut, flowing };
}

/** Index einer Zelle (−1..16 je Achse, lokal zum Chunk) im Wasserfeld. */
export function fluidFieldIndex(lx: number, ly: number, lz: number): number {
  return ((ly + 1) * FLUID_FIELD_SIZE + (lz + 1)) * FLUID_FIELD_SIZE + (lx + 1);
}

/** Stufe (0..8) an einer lokalen Zelle (−1..16). */
export function fluidLevelAt(field: ChunkFluidField, lx: number, ly: number, lz: number): number {
  return field[fluidFieldIndex(lx, ly, lz)]! & FLUID_LEVEL_MASK;
}

/** Fällt das Wasser an dieser lokalen Zelle? */
export function fluidFallingAt(field: ChunkFluidField, lx: number, ly: number, lz: number): boolean {
  return (field[fluidFieldIndex(lx, ly, lz)]! & FLUID_FALLING) !== 0;
}

/** Höhe der Oberfläche einer Fließwasserzelle in Blöcken: Stufe/8, fallendes Wasser füllt die Zelle. */
export function fluidSurfaceHeight(raw: number): number {
  const lvl = raw & FLUID_LEVEL_MASK;
  if (lvl === 0) return 0;
  if ((raw & FLUID_FALLING) !== 0) return 1;
  return lvl >= FLUID_SOURCE_LEVEL ? FLUID_SOURCE_SURFACE : lvl / 8;
}

/** Fingerabdruck eines Wasserfelds (FNV-1a); 0 für „kein Fließwasser“. */
export function fluidFieldHash(field: ChunkFluidField | null | undefined): number {
  if (!field) return 0;
  let h = 0x811c9dc5;
  for (let i = 0; i < field.length; i += 1) {
    h ^= field[i]!;
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) || 1;
}

/**
 * Wasserstufe an einer Weltzelle für Physik und Spielregeln: 8 in einer Quelle (`liquid`), sonst die abgeleitete Stufe aus
 * `getBlock.fluid` (fehlt sie, gibt es kein Fließwasser).
 */
export function fluidAt(getBlock: VoxelBlockQuery, wx: number, wy: number, wz: number): number {
  const id = getBlock(wx, wy, wz);
  if (getVoxelBlockDef(id).liquid) return FLUID_SOURCE_LEVEL;
  if (id !== BLOCK_AIR || !getBlock.fluid) return 0;
  return getBlock.fluid(wx, wy, wz) & FLUID_LEVEL_MASK;
}

/**
 * Liegt ein Punkt unter Wasser? In einer Quelle immer (wie bisher), in Fließwasser nur unter seiner Oberfläche – knöcheltiefes
 * Wasser lässt einen weiter laufen.
 */
export function pointInFluid(getBlock: VoxelBlockQuery, x: number, y: number, z: number): boolean {
  const bx = Math.floor(x);
  const by = Math.floor(y);
  const bz = Math.floor(z);
  const id = getBlock(bx, by, bz);
  if (getVoxelBlockDef(id).liquid) return true;
  if (id !== BLOCK_AIR || !getBlock.fluid) return false;
  const raw = getBlock.fluid(bx, by, bz);
  if ((raw & FLUID_LEVEL_MASK) === 0) return false;
  return y - by < fluidSurfaceHeight(raw);
}

/**
 * Strömung an einer Stelle (m/s, nur waagerecht): in Fließwasser zur niedrigeren Stufe bzw. zur Kante hin, Länge
 * `FLUID_CURRENT_SPEED`. In Quellen und fallendem Wasser 0 – Wasser drückt nie nach unten.
 */
export function fluidCurrentAt(getBlock: VoxelBlockQuery, x: number, y: number, z: number): [number, number] {
  if (!getBlock.fluid) return [0, 0];
  const bx = Math.floor(x);
  const by = Math.floor(y);
  const bz = Math.floor(z);
  if (getBlock(bx, by, bz) !== BLOCK_AIR) return [0, 0];
  const raw = getBlock.fluid(bx, by, bz);
  const own = raw & FLUID_LEVEL_MASK;
  if (own === 0 || (raw & FLUID_FALLING) !== 0) return [0, 0];
  let fx = 0;
  let fz = 0;
  for (let d = 0; d < 4; d += 1) {
    const nx = bx + SIDE_DX[d]!;
    const nz = bz + SIDE_DZ[d]!;
    const id = getBlock(nx, by, nz);
    let other: number;
    if (getVoxelBlockDef(id).liquid) other = FLUID_SOURCE_LEVEL;
    else if (id !== BLOCK_AIR) continue;
    else {
      const nr = getBlock.fluid(nx, by, nz);
      other = nr & FLUID_LEVEL_MASK;
      // Kante (Luft mit Luft darunter) zieht das Wasser an.
      if (other === 0 && getBlock(nx, by - 1, nz) === BLOCK_AIR) other = -1;
      if ((nr & FLUID_FALLING) !== 0) other = -1;
    }
    const diff = own - other;
    fx += SIDE_DX[d]! * diff;
    fz += SIDE_DZ[d]! * diff;
  }
  const len = Math.hypot(fx, fz);
  if (len < 1e-6) return [0, 0];
  return [(fx / len) * FLUID_CURRENT_SPEED, (fz / len) * FLUID_CURRENT_SPEED];
}

/** Grenzen einer Welt in Chunks (wie `VoxelWorldBounds`). */
interface FluidBounds {
  minCx: number;
  maxCx: number;
  minCy: number;
  maxCy: number;
  minCz: number;
  maxCz: number;
}

/**
 * Chunks, deren Wasser sich ändern kann, wenn bei `(wx, wy, wz)` ein Block wechselt: waagerecht im Umkreis von
 * `FLUID_UPDATE_RADIUS`, senkrecht von einer Zeile darüber bis zum Weltboden (Wasser fällt unbegrenzt). Je Chunk die
 * Anzahl Zellen im Umkreis (Kosten für das Budget je Bild).
 */
export function fluidCandidateChunks(wx: number, wy: number, wz: number, bounds: FluidBounds): { coord: ChunkCoord; cells: number }[] {
  const r = FLUID_UPDATE_RADIUS;
  const x0 = wx - r;
  const x1 = wx + r;
  const z0 = wz - r;
  const z1 = wz + r;
  const y0 = bounds.minCy * CHUNK_SIZE;
  const y1 = Math.min((bounds.maxCy + 1) * CHUNK_SIZE - 1, wy + 1);
  const out: { coord: ChunkCoord; cells: number }[] = [];
  const clampSpan = (lo: number, hi: number, c: number) => Math.max(0, Math.min(hi, c * CHUNK_SIZE + CHUNK_SIZE - 1) - Math.max(lo, c * CHUNK_SIZE) + 1);
  for (let cy = Math.max(bounds.minCy, Math.floor(y0 / CHUNK_SIZE)); cy <= Math.min(bounds.maxCy, Math.floor(y1 / CHUNK_SIZE)); cy += 1) {
    for (let cz = Math.max(bounds.minCz, Math.floor(z0 / CHUNK_SIZE)); cz <= Math.min(bounds.maxCz, Math.floor(z1 / CHUNK_SIZE)); cz += 1) {
      for (let cx = Math.max(bounds.minCx, Math.floor(x0 / CHUNK_SIZE)); cx <= Math.min(bounds.maxCx, Math.floor(x1 / CHUNK_SIZE)); cx += 1) {
        const cells = clampSpan(x0, x1, cx) * clampSpan(y0, y1, cy) * clampSpan(z0, z1, cz);
        if (cells > 0) out.push({ coord: [cx, cy, cz], cells });
      }
    }
  }
  return out;
}

/**
 * Warteschlange der Wasser-Neuberechnungen, über Bilder verteilt (#1848): je Bild höchstens `FLUID_CELLS_PER_FRAME` Zellen,
 * mindestens aber ein Chunk, damit es immer vorangeht. Ein Chunk steht höchstens einmal in der Schlange (die Kosten
 * addieren sich bis zur Größe eines Chunks).
 */
export class FluidUpdateQueue {
  private readonly items = new Map<string, { coord: ChunkCoord; cells: number }>();

  constructor(private readonly budget = FLUID_CELLS_PER_FRAME) {}

  get size(): number {
    return this.items.size;
  }

  /** Einen Chunk vormerken; `cells` = Zellen, die neu zu rechnen sind (höchstens ein Chunk). */
  add(coord: ChunkCoord, cells: number = CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE): void {
    const key = `${coord[0]},${coord[1]},${coord[2]}`;
    const prev = this.items.get(key);
    const max = CHUNK_SIZE * CHUNK_SIZE * CHUNK_SIZE;
    if (prev) prev.cells = Math.min(max, prev.cells + cells);
    else this.items.set(key, { coord, cells: Math.max(1, Math.min(max, cells)) });
  }

  /** Nach einer Blockänderung: alle Chunks im Umkreis vormerken, außer denen in `skip` (schon neu gebaut). */
  noteChange(wx: number, wy: number, wz: number, bounds: FluidBounds, skip?: ReadonlySet<string>): void {
    for (const c of fluidCandidateChunks(wx, wy, wz, bounds)) {
      if (skip?.has(`${c.coord[0]},${c.coord[1]},${c.coord[2]}`)) continue;
      this.add(c.coord, c.cells);
    }
  }

  /** Chunks für dieses Bild: bis das Budget erreicht ist, mindestens einer. */
  take(): ChunkCoord[] {
    const out: ChunkCoord[] = [];
    let used = 0;
    for (const [key, item] of this.items) {
      if (out.length > 0 && used + item.cells > this.budget) break;
      out.push(item.coord);
      used += item.cells;
      this.items.delete(key);
    }
    return out;
  }

  clear(): void {
    this.items.clear();
  }
}
