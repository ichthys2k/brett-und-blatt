import { CHUNK_SIZE, type ChunkCoord } from '../light/types';
import { BLOCK_AIR, BLOCK_LEAF, BLOCK_WOOD, chunkIndex, getVoxelBlockDef } from './chunks';
import type { ChunkLightRegion } from './light';

/*
 * Unsichtbare, aber feste Blöcke (K4 #1851, Dekorschicht): Eine Welt kann Kästen angeben, deren Blöcke der Mesher
 * nicht zeichnet, weil dort ein Modell (etwa ein Kenney-Haus) steht. Die Blöcke bleiben im Chunk und damit für
 * Kollision, Zielstrahl, Netz und Speicher unverändert; nur beim Meshen gelten sie als Luft. Für die Lichtrechnung
 * gelten sie ebenfalls als Luft, außer leuchtende Blöcke (eine verdeckte Laterne leuchtet weiter auf den Boden).
 * Strikt frei von `three` und DOM (läuft im Mesher-Worker).
 */

/**
 * Kasten in Blöcken `[x0, y0, z0, x1, y1, z1]`, beide Ecken eingeschlossen. Ein siebter Eintrag `HIDE_PLANT` verdeckt nur
 * Holz und Laub (Gelände-Bäume, K6 #1851: Hügel oder vom Spieler gesetzte Blöcke im Kasten bleiben sichtbar).
 */
export type VoxelHideBox = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, only?: number];

/** Siebter Eintrag eines Kastens: nur Holz und Laub verdecken. */
export const HIDE_PLANT = 1;

function hides(box: VoxelHideBox, id: number): boolean {
  return box[6] !== HIDE_PLANT || id === BLOCK_WOOD || id === BLOCK_LEAF;
}

function touches(box: VoxelHideBox, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  return box[0] <= x1 && box[3] >= x0 && box[1] <= y1 && box[4] >= y0 && box[2] <= z1 && box[5] >= z0;
}

/** Kästen, die den Chunk `coord` berühren; mit `margin` (in Chunks) auch die Nachbarn, etwa den 3 × 3 × 3-Lichtbereich. */
export function hideBoxesNear(boxes: readonly VoxelHideBox[], coord: ChunkCoord, margin = 1): VoxelHideBox[] {
  const x0 = (coord[0] - margin) * CHUNK_SIZE;
  const y0 = (coord[1] - margin) * CHUNK_SIZE;
  const z0 = (coord[2] - margin) * CHUNK_SIZE;
  const span = (2 * margin + 1) * CHUNK_SIZE - 1;
  return boxes.filter((b) => touches(b, x0, y0, z0, x0 + span, y0 + span, z0 + span));
}

/** Ob die Weltstelle in einem der Kästen liegt (für Tests und Prüfungen). */
export function isHiddenAt(boxes: readonly VoxelHideBox[], x: number, y: number, z: number): boolean {
  return boxes.some((b) => x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5]);
}

/**
 * Kopie der Blöcke eines Chunks, in der alles in den Kästen Luft ist (`keepEmitting`: leuchtende Blöcke bleiben).
 * Ohne Treffer kommt das Original zurück (keine Kopie).
 */
export function maskChunkBlocks(
  blocks: Uint8Array,
  coord: ChunkCoord,
  boxes: readonly VoxelHideBox[],
  keepEmitting = false,
): Uint8Array {
  const bx = coord[0] * CHUNK_SIZE;
  const by = coord[1] * CHUNK_SIZE;
  const bz = coord[2] * CHUNK_SIZE;
  const last = CHUNK_SIZE - 1;
  let out: Uint8Array | null = null;
  for (const b of boxes) {
    if (!touches(b, bx, by, bz, bx + last, by + last, bz + last)) continue;
    const lx0 = Math.max(0, b[0] - bx);
    const ly0 = Math.max(0, b[1] - by);
    const lz0 = Math.max(0, b[2] - bz);
    const lx1 = Math.min(last, b[3] - bx);
    const ly1 = Math.min(last, b[4] - by);
    const lz1 = Math.min(last, b[5] - bz);
    for (let y = ly0; y <= ly1; y += 1) {
      for (let z = lz0; z <= lz1; z += 1) {
        for (let x = lx0; x <= lx1; x += 1) {
          const i = chunkIndex(x, y, z);
          const id = (out ?? blocks)[i]!;
          if (id === BLOCK_AIR || !hides(b, id)) continue;
          if (keepEmitting && (getVoxelBlockDef(id).emits ?? 0) > 0) continue;
          out ??= blocks.slice();
          out[i] = BLOCK_AIR;
        }
      }
    }
  }
  return out ?? blocks;
}

/** Lichtbereich mit verdeckten Blöcken als Luft (leuchtende bleiben, `keepEmitting`). */
export function maskLightRegion(region: ChunkLightRegion, boxes: readonly VoxelHideBox[], keepEmitting: boolean): ChunkLightRegion {
  if (boxes.length === 0) return region;
  const [cx, cy, cz] = region.coord;
  const chunks = region.chunks.map((blocks, i) => {
    if (!blocks) return blocks;
    const dx = (i % 3) - 1;
    const dy = (Math.floor(i / 3) % 3) - 1;
    const dz = Math.floor(i / 9) - 1;
    return maskChunkBlocks(blocks, [cx + dx, cy + dy, cz + dz], boxes, keepEmitting);
  });
  return { ...region, chunks };
}
