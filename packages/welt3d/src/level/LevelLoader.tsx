/*
 * Lädt meshopt-komprimierte Blender-GLBs und wertet feste Objektnamen (`col_box_`, `col_mesh_`,
 * `surface_`, `spawn_`, `goal_`, `trigger_`, `plat_`, `deco_`, `light_`) automatisch aus (#1611, W2 #1614).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Box3,
  Light,
  Mesh,
  Quaternion,
  Vector3,
  type Group,
  type Object3D,
} from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  LEVEL_LIGHT_BUDGET,
  checkLevelBudget,
  parseLadderNormal,
  parseLevelCharacterProfile,
  parseLevelNodeName,
  parseWindUserData,
  resolveSurface,
  resolveWall,
  type LevelBudgetLimits,
  type ParsedLevelMeta,
} from '../light/levelConventions';

export interface ExtractLevelOptions {
  hideColliders?: boolean;
  hideMarkers?: boolean;
  budgets?: LevelBudgetLimits;
}

export interface ExtractedLevel {
  scene: Object3D;
  meta: ParsedLevelMeta;
  platformObjects: Map<string, Object3D>;
}

const templateCache = new Map<string, Group>();
const pendingLoads = new Map<string, Promise<Group>>();
let sharedLoader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader();
    sharedLoader.setMeshoptDecoder(MeshoptDecoder);
  }
  return sharedLoader;
}

/** Lädt ein meshopt-komprimiertes GLB mit Cache und gibt das Template zurück. */
export function loadLevelGlb(url: string): Promise<Group> {
  const cached = templateCache.get(url);
  if (cached) return Promise.resolve(cached);
  let promise = pendingLoads.get(url);
  if (!promise) {
    promise = new Promise<Group>((resolve, reject) => {
      getLoader().load(
        url,
        (gltf) => {
          templateCache.set(url, gltf.scene);
          pendingLoads.delete(url);
          resolve(gltf.scene);
        },
        undefined,
        (err) => {
          pendingLoads.delete(url);
          reject(err);
        },
      );
    });
    pendingLoads.set(url, promise);
  }
  return promise;
}

function yawOfQuaternion(q: Quaternion): number {
  return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
}

function localBoxSize(obj: Object3D, worldScale: Vector3, minExtent: number): [number, number, number] {
  if (obj instanceof Mesh && obj.geometry) {
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    const bb = obj.geometry.boundingBox;
    if (bb) {
      const sx = Math.max(minExtent, (bb.max.x - bb.min.x) * Math.abs(worldScale.x));
      const sy = Math.max(minExtent, (bb.max.y - bb.min.y) * Math.abs(worldScale.y));
      const sz = Math.max(minExtent, (bb.max.z - bb.min.z) * Math.abs(worldScale.z));
      return [sx, sy, sz];
    }
  }
  return [
    Math.max(minExtent, Math.abs(worldScale.x)),
    Math.max(minExtent, Math.abs(worldScale.y)),
    Math.max(minExtent, Math.abs(worldScale.z)),
  ];
}

function worldCenterOf(obj: Object3D, worldPos: Vector3, worldQuat: Quaternion, worldScale: Vector3): [number, number, number] {
  if (obj instanceof Mesh && obj.geometry) {
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    const bb = obj.geometry.boundingBox;
    if (bb) {
      const c = new Vector3();
      bb.getCenter(c);
      c.multiply(worldScale).applyQuaternion(worldQuat).add(worldPos);
      return [c.x, c.y, c.z];
    }
  }
  return [worldPos.x, worldPos.y, worldPos.z];
}

function extractTriMeshWorld(mesh: Mesh): { vertices: Float32Array; indices: Uint32Array } | null {
  const geom = mesh.geometry;
  const posAttr = geom?.getAttribute('position');
  if (!posAttr || posAttr.count < 3) return null;

  const vertices = new Float32Array(posAttr.count * 3);
  const v = new Vector3();
  for (let i = 0; i < posAttr.count; i += 1) {
    v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
    vertices[i * 3] = v.x;
    vertices[i * 3 + 1] = v.y;
    vertices[i * 3 + 2] = v.z;
  }

  let indices: Uint32Array;
  if (geom.index) {
    indices = new Uint32Array(geom.index.array.length);
    for (let i = 0; i < geom.index.array.length; i += 1) {
      indices[i] = geom.index.array[i]!;
    }
  } else {
    indices = new Uint32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i += 1) indices[i] = i;
  }
  return indices.length >= 3 ? { vertices, indices } : null;
}

/**
 * Durchläuft eine geladene Three.js-Szene und extrahiert Collider, Spawns, Trigger, Plattformen,
 * Deko und Lichter gemäß der Blender-Namenskonvention.
 */
export function extractLevelFromScene(root: Object3D, options: ExtractLevelOptions = {}): ExtractedLevel {
  const hideColliders = options.hideColliders ?? true;
  const hideMarkers = options.hideMarkers ?? true;
  const lightBudget = options.budgets?.lights ?? LEVEL_LIGHT_BUDGET;

  root.updateMatrixWorld(true);

  const meta: ParsedLevelMeta = {
    characterProfile: parseLevelCharacterProfile(root.userData),
    boxColliders: [],
    meshColliders: [],
    spawns: [],
    triggers: [],
    platforms: [],
    decoIds: [],
    lights: [],
    activeLightCount: 0,
    droppedLightCount: 0,
    triangles: 0,
    drawCalls: 0,
    warnings: [],
  };

  const platformObjects = new Map<string, Object3D>();
  const usedIds = new Set<string>();
  const uniqueId = (base: string): string => {
    const clean = base || 'node';
    if (!usedIds.has(clean)) {
      usedIds.add(clean);
      return clean;
    }
    let idx = 2;
    while (usedIds.has(`${clean}_${idx}`)) idx += 1;
    const candidate = `${clean}_${idx}`;
    usedIds.add(candidate);
    return candidate;
  };

  const worldPos = new Vector3();
  const worldQuat = new Quaternion();
  const worldScale = new Vector3();
  const countedLightParents = new Set<Object3D>();
  // Sicherung für unbenutzte Box3-Variable vermeiden -> direkte Bounds über `localBoxSize`.
  void Box3;

  root.traverse((obj) => {
    if (obj === root) return;

    const parsed = parseLevelNodeName(obj.name || '');
    obj.getWorldPosition(worldPos);
    obj.getWorldQuaternion(worldQuat);
    obj.getWorldScale(worldScale);
    const yaw = yawOfQuaternion(worldQuat);

    switch (parsed.role) {
      case 'col_box':
      case 'wall':
      case 'surface': {
        // `surface_*` ohne `collider: 'mesh'` ist ein Quader-Collider mit Oberfläche (#1760).
        const asMesh = (parsed.role === 'surface' || parsed.role === 'wall') && obj.userData?.collider === 'mesh' && obj instanceof Mesh;
        const surface = resolveSurface(obj.name || '', obj.userData);
        const wall = resolveWall(obj.name || '', obj.userData);
        if (parsed.role === 'surface' && !surface) {
          meta.warnings.push(`Oberfläche „${obj.name}“ unbekannt oder ohne Werte (surface_ice, _slide, _conveyor_<vx>_<vz>, _bounce)`);
        }
        if (asMesh) {
          const tri = extractTriMeshWorld(obj as Mesh);
          if (tri) {
            meta.meshColliders.push({
              id: uniqueId(obj.name || `surface_${parsed.tag}`),
              tag: parsed.tag,
              vertices: tri.vertices,
              indices: tri.indices,
              ...(surface ? { surface } : {}),
              ...(wall ? { wall } : {}),
            });
          }
        } else {
          const size = localBoxSize(obj, worldScale, 0.05);
          const center = worldCenterOf(obj, worldPos, worldQuat, worldScale);
          meta.boxColliders.push({
            id: uniqueId(obj.name || `col_box_${parsed.tag}`),
            tag: parsed.tag,
            position: center,
            half: [size[0] / 2, size[1] / 2, size[2] / 2],
            yaw,
            ...(surface ? { surface } : {}),
            ...(wall ? { wall } : {}),
          });
        }
        if (hideColliders) obj.visible = false;
        return;
      }

      case 'col_mesh': {
        if (obj instanceof Mesh) {
          const tri = extractTriMeshWorld(obj);
          const surface = resolveSurface('', obj.userData);
          const wall = resolveWall('', obj.userData);
          if (tri) {
            meta.meshColliders.push({
              id: uniqueId(obj.name || `col_mesh_${parsed.tag}`),
              tag: parsed.tag,
              vertices: tri.vertices,
              indices: tri.indices,
              ...(surface ? { surface } : {}),
              ...(wall ? { wall } : {}),
            });
          }
        }
        if (hideColliders) obj.visible = false;
        return;
      }

      case 'spawn': {
        meta.spawns.push({
          id: uniqueId(obj.name || `spawn_${parsed.tag}`),
          tag: parsed.tag,
          position: [worldPos.x, worldPos.y, worldPos.z],
          yaw,
        });
        if (hideMarkers) obj.visible = false;
        return;
      }

      case 'goal':
      case 'trigger': {
        const size = localBoxSize(obj, worldScale, 0.7);
        const center = worldCenterOf(obj, worldPos, worldQuat, worldScale);
        const kind = parsed.role === 'goal' ? 'goal' : parsed.triggerKind;
        const wind = kind === 'wind' ? parseWindUserData(obj.userData) : null;
        const ladderNormal = kind === 'ladder' ? parseLadderNormal(obj.userData, yaw) : null;
        if (kind === 'wind' && !wind) {
          meta.warnings.push(`Windzone „${obj.name}“ ohne userData „wind“ ([ax, ay, az])`);
        }
        meta.triggers.push({
          id: uniqueId(obj.name || `${parsed.role}_${parsed.tag}`),
          kind,
          tag: parsed.tag,
          position: center,
          half: [size[0] / 2, size[1] / 2, size[2] / 2],
          yaw,
          ...(wind ? { wind } : {}),
          ...(ladderNormal ? { normal: ladderNormal } : {}),
        });
        if (hideMarkers) obj.visible = false;
        return;
      }

      case 'platform': {
        const id = uniqueId(obj.name || `plat_${parsed.tag}`);
        const size = localBoxSize(obj, worldScale, 0.2);
        const center = worldCenterOf(obj, worldPos, worldQuat, worldScale);
        meta.platforms.push({
          id,
          pathKind: parsed.pathKind,
          tag: parsed.tag,
          position: center,
          size,
        });
        platformObjects.set(id, obj);
        break;
      }

      case 'deco': {
        meta.decoIds.push(uniqueId(obj.name || `deco_${parsed.tag}`));
        break;
      }

      case 'light': {
        const active = meta.activeLightCount < lightBudget;
        if (active) {
          meta.activeLightCount += 1;
        } else {
          meta.droppedLightCount += 1;
          obj.visible = false;
          if (obj instanceof Light) obj.intensity = 0;
        }
        countedLightParents.add(obj);
        meta.lights.push({
          id: uniqueId(obj.name || `light_${parsed.tag}`),
          tag: parsed.tag,
          position: [worldPos.x, worldPos.y, worldPos.z],
          active,
        });
        break;
      }

      case 'visual': {
        if (obj instanceof Light && (!obj.parent || !countedLightParents.has(obj.parent))) {
          const active = meta.activeLightCount < lightBudget;
          if (active) {
            meta.activeLightCount += 1;
          } else {
            meta.droppedLightCount += 1;
            obj.visible = false;
            obj.intensity = 0;
          }
          meta.lights.push({
            id: uniqueId(obj.name || `light_${meta.lights.length + 1}`),
            tag: parsed.tag,
            position: [worldPos.x, worldPos.y, worldPos.z],
            active,
          });
        }
        break;
      }
    }

    if (obj instanceof Mesh && obj.visible && obj.geometry) {
      const matCount = Array.isArray(obj.material) ? obj.material.length : 1;
      meta.drawCalls += matCount;
      const idx = obj.geometry.index;
      const pos = obj.geometry.getAttribute('position');
      if (idx) meta.triangles += Math.round(idx.count / 3);
      else if (pos) meta.triangles += Math.round(pos.count / 3);
    }
  });

  meta.warnings.push(...checkLevelBudget(meta, options.budgets));
  return { scene: root, meta, platformObjects };
}

export interface LevelLoaderProps {
  url: string;
  hideColliders?: boolean;
  hideMarkers?: boolean;
  budgets?: LevelBudgetLimits;
  onLoaded?: (level: ExtractedLevel) => void;
  onError?: (error: unknown) => void;
  fallback?: ReactNode;
}

/** Lädt ein Blender-GLB und stellt die ausgelesenen Collider, Spawns, Trigger & Plattformen bereit. */
export function LevelLoader({
  url,
  hideColliders = true,
  hideMarkers = true,
  budgets,
  onLoaded,
  onError,
  fallback = null,
}: LevelLoaderProps) {
  const [scene, setScene] = useState<Group | null>(null);
  const [failed, setFailed] = useState(false);
  const onLoadedRef = useRef(onLoaded);
  const onErrorRef = useRef(onError);
  onLoadedRef.current = onLoaded;
  onErrorRef.current = onError;
  const budgetsKey = JSON.stringify(budgets ?? null);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setScene(null);
    loadLevelGlb(url)
      .then((template) => {
        if (!active) return;
        const instance = template.clone(true);
        const extracted = extractLevelFromScene(instance, {
          hideColliders,
          hideMarkers,
          ...(budgets ? { budgets } : {}),
        });
        setScene(instance);
        onLoadedRef.current?.(extracted);
      })
      .catch((err) => {
        if (!active) return;
        setFailed(true);
        onErrorRef.current?.(err);
      });
    return () => {
      active = false;
    };
    // `budgetsKey` fasst optionale Grenzwerte stabil zusammen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, hideColliders, hideMarkers, budgetsKey]);

  if (failed || !scene) return <>{fallback}</>;
  return <primitive object={scene} />;
}
