import { CHUNK_SIZE, type ChunkCoord, type ChunkData } from '../light/types';
import { BLOCK_ATLAS_TILES, computeBlockAtlasLayout } from './atlas';
import {
  BLOCK_AIR,
  BLOCK_GLASS,
  BLOCK_STONE,
  BLOCK_WATER,
  chunkIndex,
  getVoxelBlockDef,
  getVoxelFaceAppearance,
  type VoxelFaceDir,
} from './chunks';
import {
  LIGHT_MAX,
  computeChunkLight,
  lightFieldHash,
  lightFieldIndex,
  neighborSlicesFromRegion,
  type ChunkLightField,
  type ChunkLightRegion,
} from './light';
import { maskChunkBlocks, maskLightRegion, type VoxelHideBox } from './hide';
import { isShapedBlock, shapeBoxes, shapeOf } from './shapes';
import {
  FLUID_FALLING,
  FLUID_LEVEL_MASK,
  FLUID_SOURCE_SURFACE,
  fluidFieldHash,
  fluidFieldIndex,
  fluidSurfaceHeight,
  flowLevels,
  type ChunkFluidField,
} from './wasser';

/*
 * Greedy Mesher mit Face-Culling, Vertex-AO und Block-Atlas-UVs (#1611, W8 #1620).
 * Erzeugt je 16×16×16-Chunk getrennte Puffer für opake Blöcke (1 Draw Call) und Wasser (1 Draw Call).
 * Formblöcke (Halbstufe, Treppe, Zaun, Tür …, #1843) laufen nicht durch das Greedy-Verfahren, sondern durch einen zweiten
 * Durchgang (`shapePass`), der ihre Teilquader in denselben opaken Puffer legt – kein zusätzlicher Zeichenaufruf.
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
  /** Licht je Ecke (#1842): Himmel und Block, je 0..1; ohne Lichtfeld überall (1, 0) wie bisher. */
  lights: Float32Array;
  /**
   * Nur im Wasser-Puffer (#1848), je Ecke 4 Werte: Schimmer-Laufrichtung in Kachel-UV je Sekunde (2), Anstieg der Ecke
   * für das sichtbare Wachsen in Blöcken (1, 0 = steht schon) und Verzögerung in Sekunden (1).
   */
  flows?: Float32Array;
  indices: Uint32Array;
  quadCount: number;
  triangleCount: number;
}

export interface ChunkMeshData {
  coord: ChunkCoord;
  revision: number;
  opaque: GreedySubMeshBuffers;
  water: GreedySubMeshBuffers;
  /** Fingerabdruck des Lichtfelds, aus dem gebaut wurde (nur mit Licht). */
  lightHash?: number;
  /** Dauer der Lichtrechnung in Millisekunden (nur mit Licht, zum Messen). */
  lightMs?: number;
  /** Wasserfeld (18³) für Physik und das nächste Wachsen – nur, wenn der Chunk Fließwasser hat (#1848). */
  fluid?: ChunkFluidField;
  /** Fingerabdruck des Wasserfelds (0 = kein Fließwasser; nur mit Wasser). */
  fluidHash?: number;
  /** Dauer der Wasserrechnung in Millisekunden (nur mit Wasser, zum Messen). */
  fluidMs?: number;
}

/** Wie fein Licht in den Verschmelzungsschlüssel eingeht: 16 Stufen (genau) oder 8 (weniger Dreiecke). */
export interface ChunkMeshOptions {
  lightLevels?: 16 | 8;
  /** Licht aus dem Bereich rechnen (Standard: ja, sobald ein Bereich da ist). */
  light?: boolean;
  /** Fließwasser aus dem Bereich rechnen (3.B, #1848, Schalter `?wasser=1`). */
  fluid?: boolean;
  /**
   * Wasserfeld des bisher gezeichneten Stands für das sichtbare Wachsen: Feld = Vergleich, `null` = vorher kein
   * Fließwasser, fehlt = nicht animieren (Chunk neu geladen).
   */
  fluidFrom?: ChunkFluidField | null;
  /**
   * Unsichtbare, feste Blöcke (K4 #1851, `hide.ts`): Kästen, deren Blöcke weder gezeichnet werden noch Flächen der
   * Nachbarn verdecken; im Licht zählen sie als Luft (leuchtende Blöcke leuchten weiter). Die Chunk-Daten bleiben unberührt.
   */
  hide?: readonly VoxelHideBox[];
}

const ATLAS_LAYOUT = computeBlockAtlasLayout(BLOCK_ATLAS_TILES);

const AO_CURVE = [0.56, 0.72, 0.87, 1] as const;
/** Ecken einer Fläche in (u, v): gleiche Reihenfolge wie beim AO. */
const LIGHT_CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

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
  constructor(readonly withFlow = false) {}
  flw: number[] = [];
  pos: number[] = [];
  nrm: number[] = [];
  tuv: number[] = [];
  trect: number[] = [];
  col: number[] = [];
  lit: number[] = [];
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
    light: readonly [number, number, number, number, number, number, number, number],
    uvOverride?: readonly (readonly [number, number])[],
    flow?: readonly number[],
  ): void {
    const base = this.pos.length / 3;
    const pts = [p0, p1, p2, p3] as const;
    const uvs: readonly (readonly [number, number])[] = uvOverride ?? [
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
      this.lit.push(light[i * 2]!, light[i * 2 + 1]!);
      if (this.withFlow) {
        if (flow) this.flw.push(flow[i * 4]!, flow[i * 4 + 1]!, flow[i * 4 + 2]!, flow[i * 4 + 3]!);
        else this.flw.push(0, 0, 0, 0);
      }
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
      lights: new Float32Array(this.lit),
      ...(this.withFlow ? { flows: new Float32Array(this.flw) } : {}),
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
  light: ChunkLightField | null,
  lightLevels: number,
  fluid: ChunkFluidField | null = null,
): void {
  const maskKey = new Array<string | null>(CHUNK_SIZE * CHUNK_SIZE).fill(null);
  const maskAo = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * 4);
  // Je Ecke ein Code aus AO und Lichtstufen; gleiche Codes = gleiches Aussehen, nur dann wird verschmolzen.
  const maskCode = new Uint16Array(CHUNK_SIZE * CHUNK_SIZE * 4);
  const maskLight = new Float32Array(CHUNK_SIZE * CHUNK_SIZE * 8);
  const lightStep = LIGHT_MAX / (lightLevels - 1);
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
        if (isShapedBlock(blockId)) continue;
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
          // Quelle neben Fließwasser (#1848): die Fläche läge mitten im Wasser.
          if (fluid && blockId === BLOCK_WATER && (fluid[fluidFieldIndex(nCoord[0]!, nCoord[1]!, nCoord[2]!)]! & FLUID_LEVEL_MASK) > 0) continue;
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

        // Licht je Ecke: Mittel der (bis zu) vier nicht undurchsichtigen Zellen vor der Fläche, wie beim AO.
        const aos = [ao0, ao1, ao2, ao3];
        for (let k = 0; k < 4; k += 1) {
          let skyQ = lightLevels - 1;
          let blkQ = 0;
          if (light) {
            const [du, dv] = LIGHT_CORNERS[k]!;
            const pA = [nCoord[0]!, nCoord[1]!, nCoord[2]!];
            pA[face.uAxis] += du * face.uSign;
            const pB = [nCoord[0]!, nCoord[1]!, nCoord[2]!];
            pB[face.vAxis] += dv * face.vSign;
            const pC = [pA[0]!, pA[1]!, pA[2]!];
            pC[face.vAxis] += dv * face.vSign;
            const cell = light[lightFieldIndex(nCoord[0]!, nCoord[1]!, nCoord[2]!)]!;
            let skySum = cell >> 4;
            let blkSum = cell & 15;
            let n = 1;
            const oA = isOpaqueAt(blocks, neighbors, pA[0]!, pA[1]!, pA[2]!);
            const oB = isOpaqueAt(blocks, neighbors, pB[0]!, pB[1]!, pB[2]!);
            if (!oA) {
              const v = light[lightFieldIndex(pA[0]!, pA[1]!, pA[2]!)]!;
              skySum += v >> 4;
              blkSum += v & 15;
              n += 1;
            }
            if (!oB) {
              const v = light[lightFieldIndex(pB[0]!, pB[1]!, pB[2]!)]!;
              skySum += v >> 4;
              blkSum += v & 15;
              n += 1;
            }
            if (!(oA && oB) && !isOpaqueAt(blocks, neighbors, pC[0]!, pC[1]!, pC[2]!)) {
              const v = light[lightFieldIndex(pC[0]!, pC[1]!, pC[2]!)]!;
              skySum += v >> 4;
              blkSum += v & 15;
              n += 1;
            }
            skyQ = Math.round(skySum / n / lightStep);
            blkQ = Math.round(blkSum / n / lightStep);
          }
          maskCode[cellIdx * 4 + k] = aos[k]! | (skyQ << 2) | (blkQ << 6);
          maskLight[cellIdx * 8 + k * 2] = (skyQ * lightStep) / LIGHT_MAX;
          maskLight[cellIdx * 8 + k * 2 + 1] = (blkQ * lightStep) / LIGHT_MAX;
        }
        const c0 = maskCode[cellIdx * 4]!;
        const c1 = maskCode[cellIdx * 4 + 1]!;
        const c2 = maskCode[cellIdx * 4 + 2]!;
        const c3 = maskCode[cellIdx * 4 + 3]!;

        const key = `${app.tile}:${app.tint[0]},${app.tint[1]},${app.tint[2]}:${c0}.${c1}.${c2}.${c3}`;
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
        const ao0 = maskCode[aoBase]!;
        const ao1 = maskCode[aoBase + 1]!;
        const ao2 = maskCode[aoBase + 2]!;
        const ao3 = maskCode[aoBase + 3]!;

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
          Array.from(maskLight.subarray(aoBase * 2, aoBase * 2 + 8)) as unknown as readonly [number, number, number, number, number, number, number, number],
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

/**
 * Zweiter Durchgang (#1843): je Formblock seine Teilquader als kleine Quader. Seiten an der Blockgrenze entfallen gegen
 * undurchsichtige Nachbarn, `hide`-Seiten (Lattenenden) immer. Licht kommt aus der eigenen Zelle (Formblöcke lassen Licht
 * durch), kein AO.
 */
function shapePass(
  acc: MeshAcc,
  chunk: ChunkData,
  neighbors: ChunkNeighborSlices | undefined,
  worldOffset: readonly [number, number, number],
  light: ChunkLightField | null,
  lightLevels: number,
): void {
  const blocks = chunk.blocks;
  const lightStep = LIGHT_MAX / (lightLevels - 1);
  for (let ly = 0; ly < CHUNK_SIZE; ly += 1) {
    for (let lz = 0; lz < CHUNK_SIZE; lz += 1) {
      for (let lx = 0; lx < CHUNK_SIZE; lx += 1) {
        const idx = chunkIndex(lx, ly, lz);
        const blockId = blocks[idx]!;
        if (!isShapedBlock(blockId)) continue;
        const meta = chunk.meta?.[idx] ?? 0;
        const boxes = shapeBoxes(shapeOf(blockId), meta, (dx, dy, dz) => sampleBlock(blocks, neighbors, lx + dx, ly + dy, lz + dz));
        let sky = 1;
        let blk = 0;
        if (light) {
          const cell = light[lightFieldIndex(lx, ly, lz)]!;
          sky = (Math.round((cell >> 4) / lightStep) * lightStep) / LIGHT_MAX;
          blk = (Math.round((cell & 15) / lightStep) * lightStep) / LIGHT_MAX;
        }
        const lit = [sky, blk, sky, blk, sky, blk, sky, blk] as const;
        const ox = worldOffset[0] + lx;
        const oy = worldOffset[1] + ly;
        const oz = worldOffset[2] + lz;
        for (const b of boxes) {
          for (const face of FACES) {
            if ((b.hide ?? 0) & (1 << face.dir)) continue;
            const plane = face.sign > 0 ? b.max[face.axis]! : b.min[face.axis]!;
            if (plane === (face.sign > 0 ? 1 : 0)) {
              const n = [lx, ly, lz];
              n[face.axis] += face.sign;
              if (isOpaqueAt(blocks, neighbors, n[0]!, n[1]!, n[2]!)) continue;
            }
            const u0 = face.uSign > 0 ? b.min[face.uAxis]! : 1 - b.max[face.uAxis]!;
            const u1 = face.uSign > 0 ? b.max[face.uAxis]! : 1 - b.min[face.uAxis]!;
            const v0 = face.vSign > 0 ? b.min[face.vAxis]! : 1 - b.max[face.vAxis]!;
            const v1 = face.vSign > 0 ? b.max[face.vAxis]! : 1 - b.min[face.vAxis]!;
            if (u1 - u0 <= 0 || v1 - v0 <= 0) continue;
            const corner = (u: number, v: number): [number, number, number] => {
              const p: [number, number, number] = [0, 0, 0];
              p[face.axis] = plane;
              p[face.uAxis] = face.uSign > 0 ? u : 1 - u;
              p[face.vAxis] = face.vSign > 0 ? v : 1 - v;
              return [p[0] + ox, p[1] + oy, p[2] + oz];
            };
            const app = getVoxelFaceAppearance(blockId, face.dir);
            const rect = ATLAS_LAYOUT.tiles[app.tile];
            const normal: [number, number, number] = [0, 0, 0];
            normal[face.axis] = face.sign;
            acc.pushQuad(
              corner(u0, v0),
              corner(u1, v0),
              corner(u1, v1),
              corner(u0, v1),
              normal,
              u1 - u0,
              v1 - v0,
              rect.u0,
              rect.v0,
              rect.u1 - rect.u0,
              rect.v1 - rect.v0,
              app.tint,
              face.shade,
              [3, 3, 3, 3],
              lit,
              [
                [u0, v0],
                [u1, v0],
                [u1, v1],
                [u0, v1],
              ],
            );
          }
        }
      }
    }
  }
}

/** Block an einer lokalen Zelle (−1..16) aus dem 3 × 3 × 3-Bereich; fehlende Chunks unter dem Weltboden sind Stein, sonst Luft. */
function regionBlockAt(region: ChunkLightRegion, x: number, y: number, z: number): number {
  const dx = x < 0 ? -1 : x >= CHUNK_SIZE ? 1 : 0;
  const dy = y < 0 ? -1 : y >= CHUNK_SIZE ? 1 : 0;
  const dz = z < 0 ? -1 : z >= CHUNK_SIZE ? 1 : 0;
  const slot = dx + 1 + (dy + 1) * 3 + (dz + 1) * 9;
  const src = region.chunks[slot];
  if (!src) return region.solidMissing[slot] ? BLOCK_STONE : BLOCK_AIR;
  return src[chunkIndex(x - dx * CHUNK_SIZE, y - dy * CHUNK_SIZE, z - dz * CHUNK_SIZE)]!;
}

/** Wachsen (#1848): Verzögerung je Zelle in Sekunden und Dauer des Aufsteigens im Shader. */
const GROW_STEP_S = 0.1;
const GROW_MAX_DELAY_S = 1.5;
const FLOW_TOP_SPEED = 0.8;
const FLOW_FALL_SPEED = 1.2;

/**
 * Fließwasser (#1848): je Zelle mit Stufe kleine Flächen im Wasser-Puffer. Die Oberfläche liegt bei Stufe/8; Ecken nehmen
 * das Mittel der anliegenden Zellen, deshalb passen Nachbarn ohne Spalt aneinander und Hänge entstehen von selbst.
 * Fallendes Wasser füllt die Zelle. Nicht zusammenfassbar (jede Ecke kann anders hoch sein).
 */
function fluidPass(
  acc: MeshAcc,
  region: ChunkLightRegion,
  worldOffset: readonly [number, number, number],
  light: ChunkLightField | null,
  lightLevels: number,
  fluid: ChunkFluidField,
  dist: Uint8Array,
  from: ChunkFluidField | null | undefined,
): void {
  const lightStep = LIGHT_MAX / (lightLevels - 1);
  const blockAt = (x: number, y: number, z: number) => regionBlockAt(region, x, y, z);
  const rawOf = (field: ChunkFluidField | null, x: number, y: number, z: number): number => {
    if (field) return field[fluidFieldIndex(x, y, z)]!;
    return blockAt(x, y, z) === BLOCK_WATER ? 8 : 0;
  };
  const cur = (x: number, y: number, z: number) => fluid[fluidFieldIndex(x, y, z)]!;
  const animate = from !== undefined;
  const prevField = from ?? null;

  /** Eckhöhe an der Zellecke (cx, cz) in Zeile y: Mittel der vier anliegenden Zellen. */
  const cornerHeight = (get: (x: number, y: number, z: number) => number, cx: number, y: number, cz: number): number => {
    let sum = 0;
    let n = 0;
    let source = false;
    for (let k = 0; k < 4; k += 1) {
      const x = cx - 1 + (k & 1);
      const z = cz - 1 + (k >> 1);
      const raw = get(x, y, z);
      if ((raw & FLUID_LEVEL_MASK) > 0) {
        if (y < CHUNK_SIZE && (get(x, y + 1, z) & FLUID_LEVEL_MASK) > 0) return 1;
        const id = blockAt(x, y, z);
        if (id === BLOCK_WATER) {
          source = true;
          sum += FLUID_SOURCE_SURFACE;
        } else sum += fluidSurfaceHeight(raw);
        n += 1;
      } else if (blockAt(x, y, z) === BLOCK_AIR) {
        n += 1;
      }
    }
    const h = n > 0 ? sum / n : 0;
    return source ? Math.max(h, FLUID_SOURCE_SURFACE) : h;
  };

  // Erster Durchgang: kleinste Strecke unter den neu gewachsenen Zellen (damit das Wachsen bei 0 beginnt).
  let minDist = 255;
  if (animate) {
    for (let y = 0; y < CHUNK_SIZE; y += 1)
      for (let z = 0; z < CHUNK_SIZE; z += 1)
        for (let x = 0; x < CHUNK_SIZE; x += 1) {
          const raw = cur(x, y, z);
          if ((raw & FLUID_LEVEL_MASK) === 0 || blockAt(x, y, z) !== BLOCK_AIR) continue;
          if (rawOf(prevField, x, y, z) !== raw) minDist = Math.min(minDist, dist[fluidFieldIndex(x, y, z)]!);
        }
  }

  const prevGet = (x: number, y: number, z: number) => rawOf(prevField, x, y, z);
  const app = getVoxelFaceAppearance(BLOCK_WATER, 2);
  const rect = ATLAS_LAYOUT.tiles[app.tile];

  for (let y = 0; y < CHUNK_SIZE; y += 1) {
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        const raw = cur(x, y, z);
        const lvl = raw & FLUID_LEVEL_MASK;
        if (lvl === 0 || blockAt(x, y, z) !== BLOCK_AIR) continue;
        const falling = (raw & FLUID_FALLING) !== 0;
        const wetAbove = (cur(x, y + 1, z) & FLUID_LEVEL_MASK) > 0;

        // Laufrichtung des Schimmers auf der Oberfläche: zur niedrigeren Stufe bzw. zur Kante.
        let fx = 0;
        let fz = 0;
        if (!falling) {
          for (let d = 0; d < 4; d += 1) {
            const dx = d === 0 ? 1 : d === 1 ? -1 : 0;
            const dz = d === 2 ? 1 : d === 3 ? -1 : 0;
            const id = blockAt(x + dx, y, z + dz);
            let other: number;
            if (id === BLOCK_WATER) other = 8;
            else if (id !== BLOCK_AIR) continue;
            else {
              const nr = cur(x + dx, y, z + dz);
              other = nr & FLUID_LEVEL_MASK;
              if ((nr & FLUID_FALLING) !== 0 || (other === 0 && blockAt(x + dx, y - 1, z + dz) === BLOCK_AIR)) other = -1;
            }
            fx += dx * (lvl - other);
            fz += dz * (lvl - other);
          }
          const len = Math.hypot(fx, fz);
          if (len > 1e-6) {
            fx /= len;
            fz /= len;
          } else {
            fx = 0;
            fz = 0;
          }
        }

        let delay = 0;
        if (animate && prevGet(x, y, z) !== raw) delay = Math.min(GROW_MAX_DELAY_S, Math.max(0, (dist[fluidFieldIndex(x, y, z)]! - minDist) * GROW_STEP_S));

        let sky = 1;
        let blk = 0;
        if (light) {
          const cell = light[lightFieldIndex(x, y, z)]!;
          sky = (Math.round((cell >> 4) / lightStep) * lightStep) / LIGHT_MAX;
          blk = (Math.round((cell & 15) / lightStep) * lightStep) / LIGHT_MAX;
        }
        const lit = [sky, blk, sky, blk, sky, blk, sky, blk] as const;
        const ox = worldOffset[0] + x;
        const oy = worldOffset[1] + y;
        const oz = worldOffset[2] + z;

        for (const face of FACES) {
          const n = [x, y, z];
          n[face.axis] += face.sign;
          const nid = blockAt(n[0]!, n[1]!, n[2]!);
          if (getVoxelBlockDef(nid).opaque) continue;
          if ((cur(n[0]!, n[1]!, n[2]!) & FLUID_LEVEL_MASK) > 0) continue;
          if (face.dir === 2 && wetAbove) continue;
          const pts: [number, number, number][] = [];
          const uvs: [number, number][] = [];
          const flow: number[] = [];
          const scroll: readonly [number, number] =
            face.dir === 2 ? [-fx * FLOW_TOP_SPEED, fz * FLOW_TOP_SPEED] : falling && face.axis !== 1 ? [0, FLOW_FALL_SPEED] : [0, 0];
          for (const [cu, cv] of [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ] as const) {
            const p = [0, 0, 0];
            p[face.axis] = face.sign > 0 ? 1 : 0;
            p[face.uAxis] = face.uSign > 0 ? cu : 1 - cu;
            p[face.vAxis] = face.vSign > 0 ? cv : 1 - cv;
            let py = p[1]!;
            let rise = 0;
            if (py === 1) {
              py = cornerHeight(cur, x + p[0]!, y, z + p[2]!);
              if (animate) rise = py - cornerHeight(prevGet, x + p[0]!, y, z + p[2]!);
            }
            pts.push([ox + p[0]!, oy + py, oz + p[2]!]);
            uvs.push(face.axis === 1 ? [cu, cv] : [cu, face.vAxis === 1 ? py : cv]);
            flow.push(scroll[0], scroll[1], rise, delay);
          }
          const normal: [number, number, number] = [0, 0, 0];
          normal[face.axis] = face.sign;
          acc.pushQuad(
            pts[0]!,
            pts[1]!,
            pts[2]!,
            pts[3]!,
            normal,
            1,
            1,
            rect.u0,
            rect.v0,
            rect.u1 - rect.u0,
            rect.v1 - rect.v0,
            app.tint,
            face.shade,
            [3, 3, 3, 3],
            lit,
            uvs,
            flow,
          );
        }
      }
    }
  }
}

/** Erstellt Greedy-Mesh-Puffer für einen 16×16×16-Chunk in Weltkoordinaten. */
export function buildChunkMeshData(
  chunk: ChunkData,
  neighbors?: ChunkNeighborSlices,
  light: ChunkLightField | null = null,
  options: ChunkMeshOptions = {},
  water: { region: ChunkLightRegion; field: ChunkFluidField; dist: Uint8Array } | null = null,
): ChunkMeshData {
  const lightLevels = options.lightLevels ?? 16;
  const opaqueAcc = new MeshAcc();
  const waterAcc = new MeshAcc(true);
  const worldOffset: [number, number, number] = [
    chunk.coord[0] * CHUNK_SIZE,
    chunk.coord[1] * CHUNK_SIZE,
    chunk.coord[2] * CHUNK_SIZE,
  ];

  for (const face of FACES) {
    greedyLayer(opaqueAcc, chunk.blocks, neighbors, face, false, worldOffset, light, lightLevels);
    greedyLayer(waterAcc, chunk.blocks, neighbors, face, true, worldOffset, light, lightLevels, water?.field ?? null);
  }
  shapePass(opaqueAcc, chunk, neighbors, worldOffset, light, lightLevels);
  if (water) fluidPass(waterAcc, water.region, worldOffset, light, lightLevels, water.field, water.dist, options.fluidFrom);

  return {
    coord: chunk.coord,
    revision: chunk.revision,
    opaque: opaqueAcc.freeze(),
    water: waterAcc.freeze(),
  };
}

const now = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * Baut einen Chunk mit Licht (#1842) und Fließwasser (#1848): rechnet aus dem 3 × 3 × 3-Bereich das Lichtfeld
 * (`options.light`, Standard an) und die Wasserstufen (`options.fluid`) und meshet damit. Ohne Bereich wie bisher (volles
 * Himmelslicht, stehendes Wasser). So arbeiten Worker und Sync-Rückfall gleich.
 */
export function buildLitChunkMeshData(
  chunk: ChunkData,
  neighbors: ChunkNeighborSlices | undefined,
  region: ChunkLightRegion | null | undefined,
  options: ChunkMeshOptions = {},
): ChunkMeshData {
  const hide = options.hide && options.hide.length > 0 ? options.hide : null;
  if (!region) {
    if (!hide) return buildChunkMeshData(chunk, neighbors, null, options);
    const [cx, cy, cz] = chunk.coord;
    const n = (blocks: Uint8Array | null | undefined, dx: number, dy: number, dz: number) =>
      blocks ? maskChunkBlocks(blocks, [cx + dx, cy + dy, cz + dz], hide) : blocks;
    const maskedNeighbors: ChunkNeighborSlices | undefined = neighbors && {
      px: n(neighbors.px, 1, 0, 0),
      nx: n(neighbors.nx, -1, 0, 0),
      py: n(neighbors.py, 0, 1, 0),
      ny: n(neighbors.ny, 0, -1, 0),
      pz: n(neighbors.pz, 0, 0, 1),
      nz: n(neighbors.nz, 0, 0, -1),
    };
    return buildChunkMeshData({ ...chunk, blocks: maskChunkBlocks(chunk.blocks, chunk.coord, hide) }, maskedNeighbors, null, options);
  }
  let field: ChunkLightField | null = null;
  let lightMs = 0;
  if (options.light !== false) {
    const t0 = now();
    field = computeChunkLight(hide ? maskLightRegion(region, hide, true) : region);
    lightMs = now() - t0;
  }
  let water: { region: ChunkLightRegion; field: ChunkFluidField; dist: Uint8Array } | null = null;
  let fluidMs = 0;
  if (options.fluid) {
    const t0 = now();
    const flow = flowLevels(region);
    fluidMs = now() - t0;
    if (flow.flowing > 0) water = { region, field: flow.field, dist: flow.dist };
  }
  const meshRegion = hide ? maskLightRegion(region, hide, false) : region;
  const meshChunk = hide ? { ...chunk, blocks: maskChunkBlocks(chunk.blocks, chunk.coord, hide) } : chunk;
  const mesh = buildChunkMeshData(meshChunk, neighborSlicesFromRegion(meshRegion), field, options, water);
  if (field) {
    mesh.lightHash = lightFieldHash(field);
    mesh.lightMs = lightMs;
  }
  if (options.fluid) {
    mesh.fluidHash = fluidFieldHash(water?.field);
    mesh.fluidMs = fluidMs;
    if (water) mesh.fluid = water.field;
  }
  return mesh;
}
