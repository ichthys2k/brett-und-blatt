import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  FrontSide,
  LinearMipmapLinearFilter,
  NearestFilter,
  RGBAFormat,
  SRGBColorSpace,
  ShaderMaterial,
  TextureLoader,
  Vector3,
  Vector4,
  type Texture,
} from 'three';
import { bodenKachel } from '../boden/kachel';
import { useGrafik } from '../grafik';
import { GLSL_HIMMEL, eigenerHimmel } from '../stoffe/himmel';
import { GLSL_WELLEN } from '../stoffe/wellen';
import { BLOCK_ATLAS_TILES, computeBlockAtlasLayout } from './atlas';
import { TEXTURPAKETE, useTexturPaket } from './pakete';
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
  /** Zum Nachholen im Hauptfaden, falls die Worker ausfallen. */
  build: () => ChunkMeshData;
  key: string;
  revision: number;
  onComplete: (mesh: ChunkMeshData) => void;
  unlessLightHash?: number;
  unlessFluidHash?: number;
}

/** Ergebnis gleich wie bekannt? Nur, wenn mindestens ein Fingerabdruck angegeben ist und alle angegebenen passen. */
function unchangedMesh(mesh: ChunkMeshData, unless: { unlessLightHash?: number; unlessFluidHash?: number }): boolean {
  if (unless.unlessLightHash === undefined && unless.unlessFluidHash === undefined) return false;
  if (unless.unlessLightHash !== undefined && mesh.lightHash !== unless.unlessLightHash) return false;
  if (unless.unlessFluidHash !== undefined && (mesh.fluidHash ?? 0) !== unless.unlessFluidHash) return false;
  return true;
}

/** Zusatz je Auftrag: Lichtbereich (#1842) und Neubau nur bei geändertem Licht. */
export interface VoxelMeshRequestOptions {
  /** 3 × 3 × 3-Bereich für die Lichtrechnung; fehlt = ohne Licht wie bisher. */
  region?: ChunkLightRegion | null;
  mesh?: ChunkMeshOptions;
  /** Nur melden, wenn das Licht anders ist als dieser Fingerabdruck (Nachbar ohne eigene Blockänderung). */
  unlessLightHash?: number;
  /** Ebenso für das Fließwasser (#1848); mit beiden Angaben wird nur verworfen, wenn beide gleich sind. */
  unlessFluidHash?: number;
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
    const open = [...this.pending.entries()];
    this.pending.clear();
    if (this.disposed) return;
    for (const [, job] of open) {
      try {
        const meshData = job.build();
        if (job.revision >= (this.latestRevision.get(job.key) ?? job.revision) && !unchangedMesh(meshData, job)) job.onComplete(meshData);
      } catch (error) {
        console.error(error);
      }
    }
  }

  private handleWorkerResult(res: MesherWorkerResponse): void {
    const job = this.pending.get(res.jobId);
    this.pending.delete(res.jobId);
    if (!job || this.disposed) return;
    const expected = this.latestRevision.get(job.key) ?? res.revision;
    if (res.revision < expected) return;
    if (unchangedMesh(res.meshData, job)) return;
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
      if (unchangedMesh(meshData, options)) return;
      if (chunk.revision >= latest) onComplete(meshData);
      return;
    }

    const jobId = this.nextJobId++;
    this.pending.set(jobId, {
      build: () => buildLitChunkMeshData(chunk, neighbors, options.region, options.mesh),
      key,
      revision: chunk.revision,
      onComplete,
      ...(options.unlessLightHash !== undefined ? { unlessLightHash: options.unlessLightHash } : {}),
      ...(options.unlessFluidHash !== undefined ? { unlessFluidHash: options.unlessFluidHash } : {}),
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
      // Holt auch den eben angelegten Auftrag im Hauptfaden nach.
      this.disableWorkers();
    }
  }

  dispose(): void {
    this.disposed = true;
    this.disableWorkers();
    this.latestRevision.clear();
  }
}

const CLOCK_BASE = typeof performance !== 'undefined' ? performance.now() : Date.now();
/** Uhr für das Wachsen des Fließwassers (#1848), Sekunden seit dem Laden; Shader und Chunks lesen dieselbe. */
export function voxelWaterClock(): number {
  return ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - CLOCK_BASE) / 1000;
}

/** Hat der Wasser-Puffer wachsende Ecken? Dann setzt der Chunk beim Zeichnen seine Startzeit. */
function hasGrowth(sub: GreedySubMeshBuffers): boolean {
  const f = sub.flows;
  if (!f) return false;
  for (let i = 2; i < f.length; i += 4) if (f[i] !== 0) return true;
  return false;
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

/**
 * Wasser-Puffer (#1848): wie oben, dazu `aFlow` (Schimmer-Laufrichtung, Anstieg, Verzögerung). Neu gewachsene Ecken
 * steigen nach ihrer Verzögerung in `GROW_DURATION` Sekunden auf ihre Höhe – nur Darstellung, die Physik kennt schon das Ende.
 */
const VOXEL_WATER_VERTEX_SHADER = /* glsl */ `
attribute vec2 aTileUv;
attribute vec4 aTileRect;
attribute vec3 aColor;
attribute vec2 aLight;
attribute vec4 aFlow;
uniform float uNow;
uniform float uGrowStart;

varying vec2 vTileUv;
varying vec4 vTileRect;
varying vec3 vColor;
varying vec2 vLight;
varying vec2 vFlow;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vTileUv = aTileUv;
  vTileRect = aTileRect;
  vColor = aColor;
  vLight = aLight;
  vFlow = aFlow.xy;
  vWorldNormal = normal;
  vec3 p = position;
  float grown = smoothstep(aFlow.w, aFlow.w + 0.5, uNow - uGrowStart);
  p.y -= aFlow.z * (1.0 - grown);
  vec4 worldPosition = modelMatrix * vec4(p, 1.0);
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
uniform vec3 uSeasonTint;
uniform float uSeasonSnow;
uniform float uWet;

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

// Kachel aus dem Atlas mit Mipmaps: Gradienten aus den ungekachelten UVs (keine Nähte durch fract) und gedeckelt,
// damit höchstens die zweite Verkleinerungsstufe gelesen wird (4 px Rand je Kachel).
vec4 kachel(vec2 uv) {
  vec2 px = vec2(textureSize(uMap, 0));
  vec2 gx = dFdx(vTileUv) * vTileRect.zw;
  vec2 gy = dFdy(vTileUv) * vTileRect.zw;
  float a = length(gx * px);
  float b = length(gy * px);
  float s = min(1.0, min(16.0 / max(max(a, b), 0.001), 4.0 / max(min(a, b), 0.001)));
  return textureGrad(uMap, uv, gx * s, gy * s);
}

void main() {
  vec2 tileFrac = clamp(fract(vTileUv), 0.006, 0.994);
  float u = vTileRect.x + tileFrac.x * vTileRect.z;
  // aTileRect trägt schon die UVs mit v=0 unten (Mesher: rect.v0); flipY=true macht das passend
  float v = vTileRect.y + tileFrac.y * vTileRect.w;
  vec4 texel = kachel(vec2(u, v));
  // Jahreszeiten: nur grüne Texel (Gras, Laub) werden getönt, im Winter oben zu Schneeweiß; Standard 1,1,1 und 0 ändert nichts.
  float gruen = smoothstep(0.02, 0.12, texel.g - max(texel.r, texel.b));
  texel.rgb = mix(texel.rgb, texel.rgb * uSeasonTint, gruen);
  float oben = smoothstep(0.5, 0.9, normalize(vWorldNormal).y);
  texel.rgb = mix(texel.rgb, vec3(0.92, 0.95, 1.0), gruen * oben * uSeasonSnow);

  vec3 sunDir = normalize(vec3(0.45, 0.82, 0.35));
  vec3 n = normalize(vWorldNormal);
  float sonne = max(dot(n, sunDir), 0.0);
  // Klar getrennte Flächen: oben hell und warm, abgewandte Seiten dunkler und kühl.
  float seite = n.y > 0.5 ? 1.08 : (abs(n.x) > 0.5 ? 0.76 : 0.9);
  vec3 ton = mix(vec3(0.95, 0.98, 1.06), vec3(1.06, 1.02, 0.95), smoothstep(0.0, 0.7, sonne));
  vec3 lit = texel.rgb * vColor * seite * ton * voxelLight(vLight);
  // Regen: nasser, dunklerer Boden mit Pfützen, nur unter freiem Himmel.
  if (uWet > 0.0 && n.y > 0.5) {
    float nass = uWet * smoothstep(0.8, 1.0, vLight.x);
    float pf = sin(vWorldPos.x * 0.9) * sin(vWorldPos.z * 1.1) + sin(vWorldPos.x * 2.3 + vWorldPos.z * 1.7) * 0.5;
    lit *= 1.0 - 0.24 * nass;
    lit = mix(lit, uFogColor * 0.85, smoothstep(0.35, 0.65, pf) * 0.5 * nass);
  }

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
uniform float uFein;
uniform sampler2D uKachel;
uniform float uWellenZeit;

varying vec2 vTileUv;
varying vec4 vTileRect;
varying vec3 vColor;
varying vec2 vLight;
varying vec2 vFlow;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
${GLSL_HIMMEL}${GLSL_WELLEN}
// Licht je Voxel (#1842): Himmel folgt dem Tag, Blocklicht leuchtet warm; nie dunkler als uMinLight (Kinderregel).
vec3 voxelLight(vec2 l) {
  return max(max(vec3(l.x * uDaylight), l.y * uBlockTint), vec3(uMinLight));
}

// Kachel aus dem Atlas mit Mipmaps: Gradienten aus den ungekachelten UVs (keine Nähte durch fract) und gedeckelt,
// damit höchstens die zweite Verkleinerungsstufe gelesen wird (4 px Rand je Kachel).
vec4 kachel(vec2 uv) {
  vec2 px = vec2(textureSize(uMap, 0));
  vec2 gx = dFdx(vTileUv) * vTileRect.zw;
  vec2 gy = dFdy(vTileUv) * vTileRect.zw;
  float a = length(gx * px);
  float b = length(gy * px);
  float s = min(1.0, min(16.0 / max(max(a, b), 0.001), 4.0 / max(min(a, b), 0.001)));
  return textureGrad(uMap, uv, gx * s, gy * s);
}

void main() {
  // Glas liegt im selben Durchgang, schimmert aber nicht wie Wasser.
  float still = step(abs(vTileRect.x - uGlassRect.x) + abs(vTileRect.y - uGlassRect.y), 0.0001);
  vec2 shimmer = (1.0 - still) * vec2(
    sin(vWorldPos.x * 1.3 + uTime * 1.8) * 0.03,
    cos(vWorldPos.z * 1.3 + uTime * 1.5) * 0.03
  );
  // Fließwasser (#1848) läuft in seine Richtung, fallendes Wasser nach unten.
  vec2 tileFrac = clamp(fract(vTileUv + shimmer + vFlow * uTime), 0.008, 0.992);
  float u = vTileRect.x + tileFrac.x * vTileRect.z;
  float v = vTileRect.y + tileFrac.y * vTileRect.w;
  vec4 texel = kachel(vec2(u, v));

  vec3 lit = texel.rgb * vColor * 1.04 * voxelLight(vLight);
  float alpha = mix(0.78, texel.a, still);
  // Auf den Wasseroberseiten spiegelt sich der Himmel, in Bildpunkten der Kachel (16 je Block), damit es klotzig bleibt.
  if (uFein > 0.5 && still < 0.5 && vWorldNormal.y > 0.5) {
    vec3 blick = normalize(cameraPosition - vWorldPos);
    if (blick.y > 0.0) {
      vec2 ort = (floor(vWorldPos.xz * 16.0) + 0.5) / 16.0;
      float fern = 1.0 - smoothstep(20.0, 60.0, length(cameraPosition - vWorldPos));
      vec4 welle = stWellen(uKachel, ort, uWellenZeit, 1.0 * (0.3 + 0.7 * fern));
      vec3 r = reflect(-blick, welle.xyz);
      r.y = abs(r.y);
      // Nur unter freiem Himmel; Tag und Nacht kommen aus der Nebelfarbe, die auch der Himmel hat.
      float frei = smoothstep(0.3, 0.9, vLight.x);
      // Gedämpft, damit die Kachel darunter zu sehen bleibt.
      float spiegel = stSpiegelung(dot(blick, welle.xyz)) * 0.75 * frei;
      lit = mix(lit * (1.0 + welle.w * 0.35 * fern), stHimmel(r), spiegel);
      float strich = step(0.075, welle.w) * step(welle.w, 0.1) * fern;
      lit += (stHimmel(r) * 0.3 + 0.05 * uHimmelLicht) * strich * frei;
      lit += stGlanz(r, 130.0) * 0.5 * frei * smoothstep(0.35, 0.9, uDaylight);
      alpha = max(alpha, spiegel);
    }
  }
  float dist = length(cameraPosition - vWorldPos);
  float fog = clamp((dist - uFogNear) / max(1.0, uFogFar - uFogNear), 0.0, 1.0);
  gl_FragColor = vec4(mix(lit, uFogColor, fog), alpha);
  #include <colorspace_fragment>
}
`;

export interface VoxelChunkMaterials {
  opaque: ShaderMaterial;
  water: ShaderMaterial;
  dispose: () => void;
}

/** Lädt den Atlas des gewählten Texturpakets mit `NearestFilter` und liefert gemeinsame Shader-Materialien für alle Chunks. */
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
        uSeasonTint: { value: new Vector3(1, 1, 1) },
        uSeasonSnow: { value: 0 },
        uWet: { value: 0 },
      },
      vertexShader: VOXEL_VERTEX_SHADER,
      fragmentShader: VOXEL_OPAQUE_FRAGMENT_SHADER,
      side: FrontSide,
    });

    const himmel = { ...eigenerHimmel(fogColor), uHimmelHorizont: { value: fogColor } };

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
        uNow: { value: voxelWaterClock() },
        uGrowStart: { value: -1000 },
        uFein: { value: 0 },
        uKachel: { value: bodenKachel() },
        uWellenZeit: { value: 0 },
        // Eigener Himmel: Der Horizont ist dieselbe Farbe wie der Nebel, die die Welt mit der Tageszeit nachführt.
        ...himmel,
      },
      vertexShader: VOXEL_WATER_VERTEX_SHADER,
      fragmentShader: VOXEL_WATER_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });

    return { fallback, opaque, water };
  }, [fogColorHex, fogRange[0], fogRange[1]]);

  const url = TEXTURPAKETE[useTexturPaket()];

  useEffect(() => {
    let alive = true;
    const loader = new TextureLoader();
    let loadedTex: Texture | null = null;

    loader.load(
      url,
      (tex) => {
        if (!alive) {
          tex.dispose();
          return;
        }
        tex.magFilter = NearestFilter;
        tex.minFilter = LinearMipmapLinearFilter;
        tex.anisotropy = 4;
        tex.generateMipmaps = true;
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
  }, [bundle, url]);

  useEffect(() => {
    return () => {
      bundle.opaque.dispose();
      bundle.water.dispose();
      bundle.fallback.dispose();
    };
  }, [bundle]);

  // Himmelsspiegelung nicht auf „Sparsam“ und nicht in der Brille.
  const { sparsam } = useGrafik();
  const ruhig = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  useFrame(({ gl }, dt) => {
    const wasser = bundle.water.uniforms;
    wasser.uFein!.value = sparsam || gl.xr.isPresenting ? 0 : 1;
    wasser.uHimmelLicht!.value = Math.min(1, wasser.uDaylight!.value as number);
    if (!ruhig) wasser.uWellenZeit!.value = ((wasser.uWellenZeit!.value as number) + Math.min(0.05, dt)) % 1000;
    bundle.water.uniforms.uTime!.value =
      ((bundle.water.uniforms.uTime!.value as number) + Math.min(0.05, dt)) % 1000;
    bundle.water.uniforms.uNow!.value = voxelWaterClock();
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
  if (sub.flows && sub.flows.length > 0) geo.setAttribute('aFlow', new BufferAttribute(sub.flows, 4));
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
export const ChunkMesh = memo(function ChunkMesh({ meshData, materials }: ChunkMeshProps) {
  const opaqueGeoRef = useRef<BufferGeometry | null>(null);
  const waterGeoRef = useRef<BufferGeometry | null>(null);

  const geometries = useMemo(() => {
    opaqueGeoRef.current?.dispose();
    waterGeoRef.current?.dispose();
    const opaqueGeo = createBufferGeometry(meshData.opaque);
    const waterGeo = createBufferGeometry(meshData.water);
    opaqueGeoRef.current = opaqueGeo;
    waterGeoRef.current = waterGeo;
    return { opaqueGeo, waterGeo, growStart: hasGrowth(meshData.water) ? voxelWaterClock() : null };
  }, [meshData]);

  // Wachsendes Fließwasser (#1848): Startzeit je Chunk; das Material teilen alle Chunks, deshalb kurz vor dem Zeichnen.
  const onWaterBeforeRender = useMemo(() => {
    const start = geometries.growStart;
    if (start === null) return undefined;
    return (_r: unknown, _s: unknown, _c: unknown, _g: unknown, material: unknown) => {
      const m = material as ShaderMaterial;
      const u = m.uniforms?.uGrowStart;
      if (!u || u.value === start) return;
      u.value = start;
      m.uniformsNeedUpdate = true;
    };
  }, [geometries]);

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
          {...(onWaterBeforeRender ? { onBeforeRender: onWaterBeforeRender } : {})}
        />
      )}
    </group>
  );
});
