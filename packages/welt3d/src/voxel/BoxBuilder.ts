/*
 * Kompakter Voxel-/Box-Baukasten (#1611, W2 #1614):
 * baut `VoxelBlueprint` / `VoxelBox[]` als zusammengeführtes Toon-Mesh (`merged`) oder
 * `InstancedMesh` (`instanced`) mit 3-stufigem Licht und holzbraunem Umriss (`#3f2a18`)
 * in nur 1–3 Draw Calls.
 */
import {
  BackSide,
  Box3,
  BoxGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshToonMaterial,
  NearestFilter,
  RedFormat,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { VoxelBlueprint, VoxelBox } from '../light/types';

export const VOXEL_OUTLINE_COLOR = '#3f2a18';
export const DEFAULT_VOXEL_OUTLINE_THICKNESS = 0.025;

export type VoxelBuildMode = 'merged' | 'instanced';

export interface BoxBuilderOptions {
  mode?: VoxelBuildMode;
  /** Standardmäßig an; einzelne Boxen können zusätzlich über `box.outline === false` verzichten. */
  outline?: boolean;
  outlineThickness?: number;
  outlineColor?: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Verfeinert das Material der zusammengeführten Kästen, z. B. `mitBodenKachel` aus `welt3d/boden`. */
  finish?: (material: MeshToonMaterial) => MeshToonMaterial;
}

export interface BuiltVoxelObject {
  id: string;
  group: Group;
  bounds: Box3;
  boxCount: number;
  drawCalls: number;
  triangleCount: number;
  dispose: () => void;
}

function createToonGradient(): DataTexture {
  const tex = new DataTexture(new Uint8Array([110, 190, 255]), 3, 1, RedFormat);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function buildBoxGeometry(box: VoxelBox, expand: number, withVertexColor: boolean, scratchColor: Color): BufferGeometry {
  const w = Math.max(1e-4, box.size[0] + expand * 2);
  const h = Math.max(1e-4, box.size[1] + expand * 2);
  const d = Math.max(1e-4, box.size[2] + expand * 2);
  const geo = new BoxGeometry(w, h, d);
  geo.translate(box.at[0], box.at[1], box.at[2]);

  if (withVertexColor) {
    scratchColor.set(box.color);
    const pos = geo.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      colors[i * 3] = scratchColor.r;
      colors[i * 3 + 1] = scratchColor.g;
      colors[i * 3 + 2] = scratchColor.b;
    }
    geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  }
  return geo;
}

function countTriangles(geo: BufferGeometry): number {
  const idx = geo.index;
  const pos = geo.getAttribute('position');
  if (idx) return Math.round(idx.count / 3);
  return pos ? Math.round(pos.count / 3) : 0;
}

function buildMerged(id: string, boxes: readonly VoxelBox[], opts: Required<BoxBuilderOptions>): BuiltVoxelObject {
  const group = new Group();
  group.name = id;

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const gradient = createToonGradient();
  const scratchColor = new Color();
  let triangleCount = 0;
  let drawCalls = 0;

  const normalBoxes = boxes.filter((b) => !b.glow);
  const glowBoxes = boxes.filter((b) => Boolean(b.glow));
  const outlineBoxes = opts.outline ? boxes.filter((b) => b.outline !== false && !b.glow) : [];

  if (normalBoxes.length > 0) {
    const parts = normalBoxes.map((b) => buildBoxGeometry(b, 0, true, scratchColor));
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (merged) {
      const mat = opts.finish(new MeshToonMaterial({ vertexColors: true, gradientMap: gradient }));
      const mesh = new Mesh(merged, mat);
      mesh.name = `${id}.koerper`;
      mesh.castShadow = opts.castShadow;
      mesh.receiveShadow = opts.receiveShadow;
      group.add(mesh);
      geometries.push(merged);
      materials.push(mat);
      triangleCount += countTriangles(merged);
      drawCalls += 1;
    }
  }

  if (glowBoxes.length > 0) {
    const parts = glowBoxes.map((b) => buildBoxGeometry(b, 0, true, scratchColor));
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (merged) {
      const mat = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
      const mesh = new Mesh(merged, mat);
      mesh.name = `${id}.leuchten`;
      group.add(mesh);
      geometries.push(merged);
      materials.push(mat);
      triangleCount += countTriangles(merged);
      drawCalls += 1;
    }
  }

  if (outlineBoxes.length > 0) {
    const parts = outlineBoxes.map((b) => buildBoxGeometry(b, opts.outlineThickness, false, scratchColor));
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (merged) {
      const mat = new MeshBasicMaterial({ color: opts.outlineColor, side: BackSide });
      const mesh = new Mesh(merged, mat);
      mesh.name = `${id}.umriss`;
      group.add(mesh);
      geometries.push(merged);
      materials.push(mat);
      triangleCount += countTriangles(merged);
      drawCalls += 1;
    }
  }

  group.updateMatrixWorld(true);
  const bounds = new Box3();
  if (group.children.length > 0) bounds.setFromObject(group);

  return {
    id,
    group,
    bounds,
    boxCount: boxes.length,
    drawCalls,
    triangleCount,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      gradient.dispose();
      group.clear();
    },
  };
}

function buildInstanced(id: string, boxes: readonly VoxelBox[], opts: Required<BoxBuilderOptions>): BuiltVoxelObject {
  const group = new Group();
  group.name = id;

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const gradient = createToonGradient();
  const unitBox = new BoxGeometry(1, 1, 1);
  geometries.push(unitBox);
  const unitTris = countTriangles(unitBox);

  const scratchColor = new Color();
  const mat4 = new Matrix4();
  const pos = new Vector3();
  const scale = new Vector3();

  let triangleCount = 0;
  let drawCalls = 0;

  const normalBoxes = boxes.filter((b) => !b.glow);
  const glowBoxes = boxes.filter((b) => Boolean(b.glow));
  const outlineBoxes = opts.outline ? boxes.filter((b) => b.outline !== false && !b.glow) : [];

  const fillInstances = (list: readonly VoxelBox[], material: Material, name: string, expand: number, withColor: boolean) => {
    if (list.length === 0) return;
    const im = new InstancedMesh(unitBox, material, list.length);
    im.name = name;
    for (let i = 0; i < list.length; i += 1) {
      const b = list[i]!;
      pos.set(b.at[0], b.at[1], b.at[2]);
      scale.set(
        Math.max(1e-4, b.size[0] + expand * 2),
        Math.max(1e-4, b.size[1] + expand * 2),
        Math.max(1e-4, b.size[2] + expand * 2),
      );
      mat4.compose(pos, im.quaternion, scale);
      im.setMatrixAt(i, mat4);
      if (withColor) im.setColorAt(i, scratchColor.set(b.color));
    }
    im.instanceMatrix.needsUpdate = true;
    if (withColor && im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingBox();
    im.computeBoundingSphere();
    group.add(im);
    materials.push(material);
    triangleCount += unitTris * list.length;
    drawCalls += 1;
  };

  if (normalBoxes.length > 0) {
    // Wichtig: KEIN `vertexColors: true` – `InstancedMesh` nutzt `instanceColor`.
    const mat = new MeshToonMaterial({ color: '#ffffff', gradientMap: gradient });
    fillInstances(normalBoxes, mat, `${id}.koerper`, 0, true);
    const body = group.children[group.children.length - 1] as InstancedMesh;
    body.castShadow = opts.castShadow;
    body.receiveShadow = opts.receiveShadow;
  }

  if (glowBoxes.length > 0) {
    const mat = new MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
    fillInstances(glowBoxes, mat, `${id}.leuchten`, 0, true);
  }

  if (outlineBoxes.length > 0) {
    const mat = new MeshBasicMaterial({ color: opts.outlineColor, side: BackSide });
    fillInstances(outlineBoxes, mat, `${id}.umriss`, opts.outlineThickness, false);
  }

  group.updateMatrixWorld(true);
  const bounds = new Box3();
  if (group.children.length > 0) bounds.setFromObject(group);

  return {
    id,
    group,
    bounds,
    boxCount: boxes.length,
    drawCalls,
    triangleCount,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      gradient.dispose();
      group.clear();
    },
  };
}

/** Baut eine Box-Liste im Toon-Stil (1–3 Draw Calls), wahlweise zusammengeführt oder instanziert. */
export function buildVoxelBoxes(id: string, boxes: readonly VoxelBox[], options: BoxBuilderOptions = {}): BuiltVoxelObject {
  const opts: Required<BoxBuilderOptions> = {
    mode: options.mode ?? 'merged',
    outline: options.outline ?? true,
    outlineThickness: options.outlineThickness ?? DEFAULT_VOXEL_OUTLINE_THICKNESS,
    outlineColor: options.outlineColor ?? VOXEL_OUTLINE_COLOR,
    finish: options.finish ?? ((m) => m),
    castShadow: options.castShadow ?? false,
    receiveShadow: options.receiveShadow ?? true,
  };
  return opts.mode === 'instanced' ? buildInstanced(id, boxes, opts) : buildMerged(id, boxes, opts);
}

/** Baut einen vollständigen `VoxelBlueprint` mit bis zu 3 Draw Calls auf. */
export function buildVoxelBlueprint(blueprint: VoxelBlueprint, options: BoxBuilderOptions = {}): BuiltVoxelObject {
  return buildVoxelBoxes(blueprint.id, blueprint.boxes, options);
}

/** Kurzhelfer für den Instancing-Pfad (`mode: 'instanced'`). */
export function buildVoxelInstances(
  blueprint: VoxelBlueprint,
  options: Omit<BoxBuilderOptions, 'mode'> = {},
): BuiltVoxelObject {
  return buildVoxelBlueprint(blueprint, { ...options, mode: 'instanced' });
}
