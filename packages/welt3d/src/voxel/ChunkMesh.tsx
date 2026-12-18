import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  FrontSide,
  NearestFilter,
  RGBAFormat,
  SRGBColorSpace,
  ShaderMaterial,
  TextureLoader,
  Vector4,
  type Texture,
} from 'three';
import { BLOCK_ATLAS_TILES, computeBlockAtlasLayout } from './atlas';
import type { ChunkData } from '../light/types';
import { chunkKey } from './chunks';

const GLASS_TILE = computeBlockAtlasLayout(BLOCK_ATLAS_TILES).tiles.glas!;
import {
  buildLitChunkMeshData,
  type ChunkMeshData,
  type ChunkMeshOptions,
  type ChunkNeighborSlices,
  type GreedySubMeshBuffers,
} from './greedyMesher';
import { VOXEL_BLOCK_LIGHT_TINT, VOXEL_MIN_LIGHT, type ChunkLightRegion } from './light';
import type { MesherWorkerRequest, MesherWorkerResponse } from './mesher.worker';

/*
 * Lazy-Renderer für 16×16×16-Voxel-Chunks (`ChunkMesh`) & Web-Worker-Meshing-Pool (#1611, W8 #1620).
 * Jeder sichtbare Chunk zeichnet alle opaken Blöcke über einen gemeinsamen Block-Atlas in exakt 1 Draw Call.
 */

export interface VoxelMesherPoolOptions {
  workerCount?: number;
  forceSync?: boolean;
}

interface PendingJob {
  key: string;
  revision: number;
  onComplete: (mesh: ChunkMeshData) => void;
  unlessLightHash?: number;
}

/** Zusatz je Auftrag: Lichtbereich (#1842) und Neubau nur bei geändertem Licht. */
export interface VoxelMeshRequestOptions {
  /** 3 × 3 × 3-Bereich für die Lichtrechnung; fehlt = ohne Licht wie bisher. */
  region?: ChunkLightRegion | null;
  mesh?: ChunkMeshOptions;
  /** Nur melden, wenn das Licht anders ist als dieser Fingerabdruck (Nachbar ohne eigene Blockänderung). */
  unlessLightHash?: number;
}

/** Verwaltet einen kleinen Web-Worker-Pool mit Revisionsprüfung und automatischem Sync-Fallback. */
export class VoxelMesherPool {
  private readonly workers: Worker[] = [];
  private readonly pending = new Map<number, PendingJob>();
  private readonly latestRevision = new Map<string, number>();
  private nextJobId = 1;
  private cursor = 0;
  private workersDisabled: boolean;
  private disposed = false;

  constructor(options: VoxelMesherPoolOptions = {}) {
    const canWorker = !options.forceSync && typeof Worker !== 'undefined';
    this.workersDisabled = !canWorker;

    if (canWorker) {
      const requested = Math.max(1, Math.min(4, options.workerCount ?? 2));
      for (let i = 0; i < requested; i += 1) {
        try {
          const worker = new Worker(new URL('./mesher.worker.ts', import.meta.url), {
            type: 'module',
          });
          worker.onmessage = (ev: MessageEvent<MesherWorkerResponse>) => {
            this.handleWorkerResult(ev.data);
          };
          worker.onerror = () => {
            this.disableWorkers();
          };
          this.workers.push(worker);
        } catch {
          this.disableWorkers();
          break;
        }
      }
    }
  }

  get workerCount(): number {
    return this.workersDisabled ? 0 : this.workers.length;
  }

  private disableWorkers(): void {
    this.workersDisabled = true;
    for (const w of this.workers) {
      try {
        w.terminate();
      } catch {
        // Ignorieren beim Abbau
      }
    }
    this.workers.length = 0;
    this.pending.clear();
  }

  private handleWorkerResult(res: MesherWorkerResponse): void {
    const job = this.pending.get(res.jobId);
    this.pending.delete(res.jobId);
    if (!job || this.disposed) return;
    const expected = this.latestRevision.get(job.key) ?? res.revision;
    if (res.revision < expected) return;
    if (job.unlessLightHash !== undefined && res.meshData.lightHash === job.unlessLightHash) return;
    job.onComplete(res.meshData);
  }

  requestMesh(
    chunk: ChunkData,
    neighbors: ChunkNeighborSlices | undefined,
    onComplete: (mesh: ChunkMeshData) => void,
    options: VoxelMeshRequestOptions = {},
  ): void {
    if (this.disposed) return;
    const key = chunkKey(chunk.coord);
    const prevLatest = this.latestRevision.get(key) ?? 0;
    if (chunk.revision > prevLatest) {
      this.latestRevision.set(key, chunk.revision);
    }

    if (this.workersDisabled || this.workers.length === 0) {
      const meshData = buildLitChunkMeshData(chunk, neighbors, options.region, options.mesh);
      const latest = this.latestRevision.get(key) ?? chunk.revision;
      if (options.unlessLightHash !== undefined && meshData.lightHash === options.unlessLightHash) return;
      if (chunk.revision >= latest) onComplete(meshData);
      return;
    }

    const jobId = this.nextJobId++;
    this.pending.set(jobId, {
      key,
      revision: chunk.revision,
      onComplete,
      ...(options.unlessLightHash !== undefined ? { unlessLightHash: options.unlessLightHash } : {}),
    });

    const worker = this.workers[this.cursor % this.workers.length]!;
    this.cursor += 1;

    const req: MesherWorkerRequest = {
      jobId,
      key,
      revision: chunk.revision,
      chunk: {
        coord: chunk.coord,
        blocks: new Uint8Array(chunk.blocks),
        ...(chunk.meta ? { meta: new Uint8Array(chunk.meta) } : {}),
        revision: chunk.revision,
      },
      neighbors: neighbors
        ? {
            px: neighbors.px ? new Uint8Array(neighbors.px) : null,
            nx: neighbors.nx ? new Uint8Array(neighbors.nx) : null,
            py: neighbors.py ? new Uint8Array(neighbors.py) : null,
            ny: neighbors.ny ? new Uint8Array(neighbors.ny) : null,
            pz: neighbors.pz ? new Uint8Array(neighbors.pz) : null,
            nz: neighbors.nz ? new Uint8Array(neighbors.nz) : null,
          }
        : undefined,
      // Der Bereich wird beim Senden kopiert (structured clone); der Worker liest daraus auch die Nachbarn.
      region: options.region ?? null,
      ...(options.mesh ? { options: options.mesh } : {}),
    };

    try {
      worker.postMessage(req);
    } catch {
      this.disableWorkers();
      onComplete(buildLitChunkMeshData(chunk, neighbors, options.region, options.mesh));
    }
  }

  dispose(): void {
    this.disposed = true;
    this.disableWorkers();
    this.latestRevision.clear();
  }
}

function createFallbackWhiteTexture(): DataTexture {
  const tex = new DataTexture(new Uint8Array([220, 232, 220, 255]), 1, 1, RGBAFormat);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const VOXEL_VERTEX_SHADER = /* glsl */ `
attribute vec2 aTileUv;
attribute vec4 aTileRect;
attribute vec3 aColor;
attribute vec2 aLight;

varying vec2 vTileUv;
varying vec4 vTileRect;
varying vec3 vColor;
varying vec2 vLight;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vTileUv = aTileUv;
  vTileRect = aTileRect;
  vColor = aColor;
  vLight = aLight;
  vWorldNormal = normal;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPosition.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

const VOXEL_OPAQUE_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uDaylight;
uniform vec3 uBlockTint;
uniform float uMinLight;

varying vec2 vTileUv;
varying vec4 vTileRect;
varying vec3 vColor;
varying vec2 vLight;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

// Licht je Voxel (#1842): Himmel folgt dem Tag, Blocklicht leuchtet warm; nie dunkler als uMinLight (Kinderregel).
vec3 voxelLight(vec2 l) {
  return max(max(vec3(l.x * uDaylight), l.y * uBlockTint), vec3(uMinLight));
}

void main() {
  vec2 tileFrac = clamp(fract(vTileUv), 0.006, 0.994);
  float u = vTileRect.x + tileFrac.x * vTileRect.z;
  // aTileRect trägt schon die UVs mit v=0 unten (Mesher: rect.v0); flipY=true macht das passend
  float v = vTileRect.y + tileFrac.y * vTileRect.w;
  vec4 texel = texture2D(uMap, vec2(u, v));

  vec3 sunDir = normalize(vec3(0.45, 0.82, 0.35));
  float sunBoost = 0.86 + 0.16 * max(dot(normalize(vWorldNormal), sunDir), 0.0);
  vec3 lit = texel.rgb * vColor * sunBoost * voxelLight(vLight);

  float dist = length(cameraPosition - vWorldPos);
  float fog = clamp((dist - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 1.0);
  vec3 outColor = mix(lit, uFogColor, fog);
  gl_FragColor = vec4(outColor, 1.0);
  #include <colorspace_fragment>
}
`;

const VOXEL_WATER_FRAGMENT_SHADER = /* glsl */ `
uniform sampler2D uMap;
uniform float uTime;
uniform vec4 uGlassRect;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;
uniform float uDaylight;
uniform vec3 uBlockTint;
uniform float uMinLight;

varying vec2 vTileUv;
varying vec4 vTileRect;
varying vec3 vColor;
varying vec2 vLight;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

// Licht je Voxel (#1842): Himmel folgt dem Tag, Blocklicht leuchtet warm; nie dunkler als uMinLight (Kinderregel).
vec3 voxelLight(vec2 l) {
  return max(max(vec3(l.x * uDaylight), l.y * uBlockTint), vec3(uMinLight));
}

void main() {
  // Glas liegt im selben Durchgang, schimmert aber nicht wie Wasser.
  float still = step(abs(vTileRect.x - uGlassRect.x) + abs(vTileRect.y - uGlassRect.y), 0.0001);
  vec2 shimmer = (1.0 - still) * vec2(
    sin(vWorldPos.x * 1.3 + uTime * 1.8) * 0.03,
    cos(vWorldPos.z * 1.3 + uTime * 1.5) * 0.03
  );
  vec2 tileFrac = clamp(fract(vTileUv + shimmer), 0.008, 0.992);
  float u = vTileRect.x + tileFrac.x * vTileRect.z;
  float v = vTileRect.y + tileFrac.y * vTileRect.w;
  vec4 texel = texture2D(uMap, vec2(u, v));

  vec3 lit = texel.rgb * vColor * 1.04 * voxelLight(vLight);
  float dist = length(cameraPosition - vWorldPos);
  float fog = clamp((dist - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 1.0);
  gl_FragColor = vec4(mix(lit, uFogColor, fog), mix(0.78, texel.a, still));
  #include <colorspace_fragment>
}
`;

export interface VoxelChunkMaterials {
  opaque: ShaderMaterial;
  water: ShaderMaterial;
  dispose: () => void;
}

/** Lädt `block-atlas.webp` mit `NearestFilter` und liefert gemeinsame Shader-Materialien für alle Chunks. */
export function useBlockAtlasTexture(
  fogColorHex = '#cde9fb',
  fogRange: readonly [near: number, far: number] = [36, 96],
): VoxelChunkMaterials {
  const bundle = useMemo(() => {
    const fallback = createFallbackWhiteTexture();
    const fogColor = new Color(fogColorHex);

    const opaque = new ShaderMaterial({
      uniforms: {
        uMap: { value: fallback as Texture },
        uFogColor: { value: fogColor },
        uFogNear: { value: fogRange[0] },
        uFogFar: { value: fogRange[1] },
        uDaylight: { value: 1 },
        uBlockTint: { value: new Color(...VOXEL_BLOCK_LIGHT_TINT) },
        uMinLight: { value: VOXEL_MIN_LIGHT },
      },
      vertexShader: VOXEL_VERTEX_SHADER,
      fragmentShader: VOXEL_OPAQUE_FRAGMENT_SHADER,
      side: FrontSide,
    });

    const water = new ShaderMaterial({
      uniforms: {
        uMap: { value: fallback as Texture },
        uTime: { value: 0 },
        uGlassRect: { value: new Vector4(GLASS_TILE.u0, GLASS_TILE.v0, 0, 0) },
        uFogColor: { value: fogColor },
        uFogNear: { value: fogRange[0] },
        uFogFar: { value: fogRange[1] },
        uDaylight: { value: 1 },
        uBlockTint: { value: new Color(...VOXEL_BLOCK_LIGHT_TINT) },
        uMinLight: { value: VOXEL_MIN_LIGHT },
      },
      vertexShader: VOXEL_VERTEX_SHADER,
      fragmentShader: VOXEL_WATER_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });

    return { fallback, opaque, water };
  }, [fogColorHex, fogRange[0], fogRange[1]]);

  useEffect(() => {
    let alive = true;
    const loader = new TextureLoader();
    const url = new URL('./block-atlas.webp', import.meta.url).href;
    let loadedTex: Texture | null = null;

    loader.load(
      url,
      (tex) => {
        if (!alive) {
          tex.dispose();
          return;
        }
        tex.magFilter = NearestFilter;
        tex.minFilter = NearestFilter;
        tex.generateMipmaps = false;
        tex.colorSpace = SRGBColorSpace;
        tex.flipY = true;
        tex.needsUpdate = true;
        loadedTex = tex;
        bundle.opaque.uniforms.uMap!.value = tex;
        bundle.water.uniforms.uMap!.value = tex;
      },
      undefined,
      () => {
        // Fallback-Textur bleibt aktiv
      },
    );

    return () => {
      alive = false;
      loadedTex?.dispose();
    };
  }, [bundle]);

  useEffect(() => {
    return () => {
      bundle.opaque.dispose();
      bundle.water.dispose();
      bundle.fallback.dispose();
    };
  }, [bundle]);

  useFrame((_, dt) => {
    bundle.water.uniforms.uTime!.value =
      ((bundle.water.uniforms.uTime!.value as number) + Math.min(0.05, dt)) % 1000;
  });

  return useMemo(
    () => ({
      opaque: bundle.opaque,
      water: bundle.water,
      dispose: () => {
        bundle.opaque.dispose();
        bundle.water.dispose();
        bundle.fallback.dispose();
      },
    }),
    [bundle],
  );
}

function createBufferGeometry(sub: GreedySubMeshBuffers): BufferGeometry | null {
  if (sub.quadCount <= 0 || sub.indices.length === 0) return null;
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(sub.positions, 3));
  geo.setAttribute('normal', new BufferAttribute(sub.normals, 3));
  geo.setAttribute('aTileUv', new BufferAttribute(sub.tileUvs, 2));
  geo.setAttribute('aTileRect', new BufferAttribute(sub.tileRects, 4));
  geo.setAttribute('aColor', new BufferAttribute(sub.colors, 3));
  geo.setAttribute('aLight', new BufferAttribute(sub.lights, 2));
  geo.setIndex(new BufferAttribute(sub.indices, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export interface ChunkMeshProps {
  meshData: ChunkMeshData;
  materials: VoxelChunkMaterials;
}

/** Rendert einen Voxel-Chunk in maximal 1 opaken + 1 Wasser-Draw-Call. */
export function ChunkMesh({ meshData, materials }: ChunkMeshProps) {
  const opaqueGeoRef = useRef<BufferGeometry | null>(null);
  const waterGeoRef = useRef<BufferGeometry | null>(null);

  const geometries = useMemo(() => {
    opaqueGeoRef.current?.dispose();
    waterGeoRef.current?.dispose();
    const opaqueGeo = createBufferGeometry(meshData.opaque);
    const waterGeo = createBufferGeometry(meshData.water);
    opaqueGeoRef.current = opaqueGeo;
    waterGeoRef.current = waterGeo;
    return { opaqueGeo, waterGeo };
  }, [meshData]);

  useEffect(() => {
    return () => {
      opaqueGeoRef.current?.dispose();
      waterGeoRef.current?.dispose();
      opaqueGeoRef.current = null;
      waterGeoRef.current = null;
    };
  }, []);

  const nameBase = `voxel-chunk-${chunkKey(meshData.coord)}`;

  return (
    <group name={nameBase}>
      {geometries.opaqueGeo && (
        <mesh
          name={`${nameBase}-opaque`}
          geometry={geometries.opaqueGeo}
          material={materials.opaque}
        />
      )}
      {geometries.waterGeo && (
        <mesh
          name={`${nameBase}-water`}
          geometry={geometries.waterGeo}
          material={materials.water}
          renderOrder={2}
        />
      )}
    </group>
  );
}
