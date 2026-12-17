import { CHUNK_SIZE, type ChunkCoord, type ChunkData } from '../light/types';
import { BLOCK_ATLAS_TILES, computeBlockAtlasLayout } from './atlas';
import {
  BLOCK_AIR,
  BLOCK_GLASS,
  BLOCK_WATER,
  chunkIndex,
  getVoxelBlockDef,
  getVoxelFaceAppearance,
  type VoxelFaceDir,
} from './chunks';

/*
 * Greedy Mesher mit Face-Culling, Vertex-AO und Block-Atlas-UVs (#1611, W8 #1620).
 * Erzeugt je 16×16×16-Chunk getrennte Puffer für opake Blöcke (1 Draw Call) und Wasser (1 Draw Call).
 * Strikt frei von `three` und DOM — läuft sowohl im Web Worker als auch direkt im Test (`./light`).
 */

export interface ChunkNeighborSlices {
  px?: Uint8Array | null;
  nx?: Uint8Array | null;
  py?: Uint8Array | null;
  ny?: Uint8Array | null;
  pz?: Uint8Array | null;
  nz?: Uint8Array | null;
}

export interface GreedySubMeshBuffers {
  positions: Float32Array;
  normals: Float32Array;
  tileUvs: Float32Array;
  tileRects: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  quadCount: number;
  triangleCount: number;
}

export interface ChunkMeshData {
  coord: ChunkCoord;
  revision: number;
  opaque: GreedySubMeshBuffers;
  water: GreedySubMeshBuffers;
}

const ATLAS_LAYOUT = computeBlockAtlasLayout(BLOCK_ATLAS_TILES);

const AO_CURVE = [0.56, 0.72, 0.87, 1] as const;

interface FaceSpec {
  dir: VoxelFaceDir;
  /** Normale (nAxis 0=X,1=Y,2=Z; nSign +1/-1). */
  axis: 0 | 1 | 2;
  sign: 1 | -1;
  uAxis: 0 | 1 | 2;
  vAxis: 0 | 1 | 2;
  /** Richtungshelligkeit pro Seite für klare Plastizität ohne zusätzliche Lichter. */
  shade: number;
}

// CCW-Reihenfolge von außen (du × dv === normal):
// +X (1,0,0): u=+Z (0,0,1), v=+Y (0,1,0) -> +Z × +Y = -X -> daher sign check!
// Prüfregel: (p1 - p0) × (p2 - p0) mit p0=(0,0), p1=(w,0) entlang +u, p2=(w,h) => u × v!
// +X: u=-Z (0,0,-1), v=+Y (0,1,0) => -Z × +Y = +X!
// -X: u=+Z (0,0,1), v=+Y (0,1,0) => +Z × +Y = -X!
// +Y: u=+X (1,0,0), v=-Z (0,0,-1) => +X × -Z = +Y!
// -Y: u=+X (1,0,0), v=+Z (0,0,1) => +X × +Z = -Y!
// +Z: u=+X (1,0,0), v=+Y (0,1,0) => +X × +Y = +Z!
// -Z: u=-X (-1,0,0), v=+Y (0,1,0) => -X × +Y = -Z!
const FACES: readonly (FaceSpec & { uSign: 1 | -1; vSign: 1 | -1 })[] = [
  { dir: 0, axis: 0, sign: 1, uAxis: 2, uSign: -1, vAxis: 1, vSign: 1, shade: 0.88 }, // +X
  { dir: 1, axis: 0, sign: -1, uAxis: 2, uSign: 1, vAxis: 1, vSign: 1, shade: 0.82 }, // -X
  { dir: 2, axis: 1, sign: 1, uAxis: 0, uSign: 1, vAxis: 2, vSign: -1, shade: 1.0 }, // +Y
  { dir: 3, axis: 1, sign: -1, uAxis: 0, uSign: 1, vAxis: 2, vSign: 1, shade: 0.68 }, // -Y
  { dir: 4, axis: 2, sign: 1, uAxis: 0, uSign: 1, vAxis: 1, vSign: 1, shade: 0.94 }, // +Z
  { dir: 5, axis: 2, sign: -1, uAxis: 0, uSign: -1, vAxis: 1, vSign: 1, shade: 0.78 }, // -Z
];

function sampleBlock(blocks: Uint8Array, neighbors: ChunkNeighborSlices | undefined, x: number, y: number, z: number): number {
  if (x >= 0 && x < CHUNK_SIZE && y >= 0 && y < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE) {
    return blocks[chunkIndex(x, y, z)]!;
  }
  if (!neighbors) return BLOCK_AIR;
  if (x < 0) return neighbors.nx && y >= 0 && y < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE ? neighbors.nx[chunkIndex(CHUNK_SIZE - 1, y, z)]! : BLOCK_AIR;
  if (x >= CHUNK_SIZE) return neighbors.px && y >= 0 && y < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE ? neighbors.px[chunkIndex(0, y, z)]! : BLOCK_AIR;
  if (y < 0) return neighbors.ny && x >= 0 && x < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE ? neighbors.ny[chunkIndex(x, CHUNK_SIZE - 1, z)]! : BLOCK_AIR;
  if (y >= CHUNK_SIZE) return neighbors.py && x >= 0 && x < CHUNK_SIZE && z >= 0 && z < CHUNK_SIZE ? neighbors.py[chunkIndex(x, 0, z)]! : BLOCK_AIR;
  if (z < 0) return neighbors.nz && x >= 0 && x < CHUNK_SIZE && y >= 0 && y < CHUNK_SIZE ? neighbors.nz[chunkIndex(x, y, CHUNK_SIZE - 1)]! : BLOCK_AIR;
  if (z >= CHUNK_SIZE) return neighbors.pz && x >= 0 && x < CHUNK_SIZE && y >= 0 && y < CHUNK_SIZE ? neighbors.pz[chunkIndex(x, y, 0)]! : BLOCK_AIR;
  return BLOCK_AIR;
}

function isOpaqueAt(blocks: Uint8Array, neighbors: ChunkNeighborSlices | undefined, x: number, y: number, z: number): number {
  return getVoxelBlockDef(sampleBlock(blocks, neighbors, x, y, z)).opaque ? 1 : 0;
}

class MeshAcc {
  pos: number[] = [];
  nrm: number[] = [];
  tuv: number[] = [];
  trect: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  quadCount = 0;

  pushQuad(
    p0: readonly [number, number, number],
    p1: readonly [number, number, number],
    p2: readonly [number, number, number],
    p3: readonly [number, number, number],
    normal: readonly [number, number, number],
    w: number,
    h: number,
    u0: number,
    v0: number,
    uSize: number,
    vSize: number,
    tint: readonly [number, number, number],
    shade: number,
    ao: readonly [number, number, number, number],
  ): void {
    const base = this.pos.length / 3;
    const pts = [p0, p1, p2, p3] as const;
    const uvs: readonly [number, number][] = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ];

    for (let i = 0; i < 4; i += 1) {
      const p = pts[i]!;
      const uv = uvs[i]!;
      const k = AO_CURVE[ao[i]!]! * shade;
      this.pos.push(p[0], p[1], p[2]);
      this.nrm.push(normal[0], normal[1], normal[2]);
      this.tuv.push(uv[0], uv[1]);
      this.trect.push(u0, v0, uSize, vSize);
      this.col.push(tint[0] * k, tint[1] * k, tint[2] * k);
    }

    // Diagonale anhand der AO-Helligkeit kippen, damit keine Schattenartefakte entstehen
    if (ao[0] + ao[2] >= ao[1] + ao[3]) {
      this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    } else {
      this.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
    }
    this.quadCount += 1;
  }

  freeze(): GreedySubMeshBuffers {
    return {
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      tileUvs: new Float32Array(this.tuv),
      tileRects: new Float32Array(this.trect),
      colors: new Float32Array(this.col),
      indices: new Uint32Array(this.idx),
      quadCount: this.quadCount,
      triangleCount: this.idx.length / 3,
    };
  }
}

function greedyLayer(
  acc: MeshAcc,
  blocks: Uint8Array,
  neighbors: ChunkNeighborSlices | undefined,
  face: (typeof FACES)[number],
  waterPass: boolean,
  worldOffset: readonly [number, number, number],
): void {
  const maskKey = new Array<string | null>(CHUNK_SIZE * CHUNK_SIZE).fill(null);
  const maskAo = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * 4);
  const maskMeta = new Map<string, {
    u0: number;
    v0: number;
    uSize: number;
    vSize: number;
    tint: readonly [number, number, number];
  }>();

  const coord = [0, 0, 0];
  const nCoord = [0, 0, 0];

  const worldPosOfUv = (slice: number, ui: number, vi: number): [number, number, number] => {
    const plane = slice + (face.sign > 0 ? 1 : 0);
    const out: [number, number, number] = [0, 0, 0];
    out[face.axis] = plane;
    out[face.uAxis] = face.uSign > 0 ? ui : CHUNK_SIZE - ui;
    out[face.vAxis] = face.vSign > 0 ? vi : CHUNK_SIZE - vi;
    return [out[0] + worldOffset[0], out[1] + worldOffset[1], out[2] + worldOffset[2]];
  };

  for (let slice = 0; slice < CHUNK_SIZE; slice += 1) {
    maskKey.fill(null);

    for (let v = 0; v < CHUNK_SIZE; v += 1) {
      const lv = face.vSign > 0 ? v : CHUNK_SIZE - 1 - v;
      for (let u = 0; u < CHUNK_SIZE; u += 1) {
        const lu = face.uSign > 0 ? u : CHUNK_SIZE - 1 - u;

        coord[face.axis] = slice;
        coord[face.uAxis] = lu;
        coord[face.vAxis] = lv;

        const blockId = blocks[chunkIndex(coord[0]!, coord[1]!, coord[2]!)]!;
        if (blockId === BLOCK_AIR) continue;
        // Durchscheinende Blöcke (Wasser, Glas) liegen im eigenen Durchgang.
        const isTranslucent = blockId === BLOCK_WATER || blockId === BLOCK_GLASS;
        if (waterPass ? !isTranslucent : isTranslucent) continue;

        nCoord[0] = coord[0]!;
        nCoord[1] = coord[1]!;
        nCoord[2] = coord[2]!;
        nCoord[face.axis] += face.sign;

        const neighborId = sampleBlock(blocks, neighbors, nCoord[0]!, nCoord[1]!, nCoord[2]!);
        const neighborDef = getVoxelBlockDef(neighborId);
        if (waterPass) {
          if (neighborDef.opaque || neighborId === blockId) continue;
        } else {
          if (neighborDef.opaque) continue;
        }

        const app = getVoxelFaceAppearance(blockId, face.dir);
        const rect = ATLAS_LAYOUT.tiles[app.tile];
        const cellIdx = v * CHUNK_SIZE + u;

        // 4-Ecken-AO in der Nachbarschicht vor der Blockfläche
        let ao0 = 3;
        let ao1 = 3;
        let ao2 = 3;
        let ao3 = 3;
        if (!waterPass) {
          const sampleCornerAo = (du: number, dv: number): number => {
            const pA = [nCoord[0]!, nCoord[1]!, nCoord[2]!];
            pA[face.uAxis] += du * face.uSign;
            const pB = [nCoord[0]!, nCoord[1]!, nCoord[2]!];
            pB[face.vAxis] += dv * face.vSign;
            const pC = [nCoord[0]!, nCoord[1]!, nCoord[2]!];
            pC[face.uAxis] += du * face.uSign;
            pC[face.vAxis] += dv * face.vSign;
            const s1 = isOpaqueAt(blocks, neighbors, pA[0]!, pA[1]!, pA[2]!);
            const s2 = isOpaqueAt(blocks, neighbors, pB[0]!, pB[1]!, pB[2]!);
            const cn = isOpaqueAt(blocks, neighbors, pC[0]!, pC[1]!, pC[2]!);
            return s1 && s2 ? 0 : 3 - (s1 + s2 + cn);
          };
          ao0 = sampleCornerAo(-1, -1); // (u, v)
          ao1 = sampleCornerAo(1, -1); // (u+1, v)
          ao2 = sampleCornerAo(1, 1); // (u+1, v+1)
          ao3 = sampleCornerAo(-1, 1); // (u, v+1)
        }

        maskAo[cellIdx * 4] = ao0;
        maskAo[cellIdx * 4 + 1] = ao1;
        maskAo[cellIdx * 4 + 2] = ao2;
        maskAo[cellIdx * 4 + 3] = ao3;

        const key = `${app.tile}:${app.tint[0]},${app.tint[1]},${app.tint[2]}:${ao0}${ao1}${ao2}${ao3}`;
        maskKey[cellIdx] = key;
        if (!maskMeta.has(key)) {
          maskMeta.set(key, {
            u0: rect.u0,
            v0: rect.v0,
            uSize: rect.u1 - rect.u0,
            vSize: rect.v1 - rect.v0,
            tint: app.tint,
          });
        }
      }
    }

    // 2D-Greedy-Merging auf der Schicht
    const normal: [number, number, number] = [0, 0, 0];
    normal[face.axis] = face.sign;

    for (let v = 0; v < CHUNK_SIZE; v += 1) {
      for (let u = 0; u < CHUNK_SIZE; ) {
        const key = maskKey[v * CHUNK_SIZE + u];
        if (!key) {
          u += 1;
          continue;
        }

        let w = 1;
        const aoBase = (v * CHUNK_SIZE + u) * 4;
        const ao0 = maskAo[aoBase]!;
        const ao1 = maskAo[aoBase + 1]!;
        const ao2 = maskAo[aoBase + 2]!;
        const ao3 = maskAo[aoBase + 3]!;

        if (ao0 === ao1 && ao3 === ao2) {
          while (u + w < CHUNK_SIZE && maskKey[v * CHUNK_SIZE + u + w] === key) {
            w += 1;
          }
        }

        let h = 1;
        if (ao0 === ao3 && ao1 === ao2) {
          outer: while (v + h < CHUNK_SIZE) {
            for (let du = 0; du < w; du += 1) {
              if (maskKey[(v + h) * CHUNK_SIZE + u + du] !== key) break outer;
            }
            h += 1;
          }
        }

        const meta = maskMeta.get(key)!;
        const p0 = worldPosOfUv(slice, u, v);
        const p1 = worldPosOfUv(slice, u + w, v);
        const p2 = worldPosOfUv(slice, u + w, v + h);
        const p3 = worldPosOfUv(slice, u, v + h);

        // Leicht abgesenkte Wasseroberfläche für optischen Kontrast zum Ufer
        if (waterPass && face.dir === 2 && meta.u0 === ATLAS_LAYOUT.tiles.wasser!.u0 && meta.v0 === ATLAS_LAYOUT.tiles.wasser!.v0) {
          p0[1] -= 0.12;
          p1[1] -= 0.12;
          p2[1] -= 0.12;
          p3[1] -= 0.12;
        }

        acc.pushQuad(
          p0,
          p1,
          p2,
          p3,
          normal,
          w,
          h,
          meta.u0,
          meta.v0,
          meta.uSize,
          meta.vSize,
          meta.tint,
          face.shade,
          [
            maskAo[aoBase]!,
            maskAo[aoBase + 1]!,
            maskAo[aoBase + 2]!,
            maskAo[aoBase + 3]!,
          ],
        );

        for (let dv = 0; dv < h; dv += 1) {
          for (let du = 0; du < w; du += 1) {
            maskKey[(v + dv) * CHUNK_SIZE + u + du] = null;
          }
        }
        u += w;
      }
    }
  }
}

/** Erstellt Greedy-Mesh-Puffer für einen 16×16×16-Chunk in Weltkoordinaten. */
export function buildChunkMeshData(
  chunk: ChunkData,
  neighbors?: ChunkNeighborSlices,
): ChunkMeshData {
  const opaqueAcc = new MeshAcc();
  const waterAcc = new MeshAcc();
  const worldOffset: [number, number, number] = [
    chunk.coord[0] * CHUNK_SIZE,
    chunk.coord[1] * CHUNK_SIZE,
    chunk.coord[2] * CHUNK_SIZE,
  ];

  for (const face of FACES) {
    greedyLayer(opaqueAcc, chunk.blocks, neighbors, face, false, worldOffset);
    greedyLayer(waterAcc, chunk.blocks, neighbors, face, true, worldOffset);
  }

  return {
    coord: chunk.coord,
    revision: chunk.revision,
    opaque: opaqueAcc.freeze(),
    water: waterAcc.freeze(),
  };
}
