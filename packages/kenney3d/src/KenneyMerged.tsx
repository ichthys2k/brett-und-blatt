/*
 * Zusammengefasste Kenney-Teile (K4 #1851): Für große, feste Szenen (das Dorf) baut dieser Renderer je Rasterzelle EIN
 * Netz aus allen Platzierungen der Zelle, gleich aus welchem Paket. Die Farbtafeln der Kenney-Pakete sind Paletten; ihre
 * Farbe wird beim Zusammenfassen je Ecke als Vertex-Farbe übernommen, deshalb genügt ein einziges Material für alle Pakete.
 * So kostet eine Zelle einen Zeichenaufruf, und Zellen außerhalb der Sichtweite (`focusRef`, `maxDistance`) fallen weg.
 * Für bewegte oder wenige Teile bleibt `KenneyParts` (instanziert) der richtige Weg.
 */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState, type RefObject, useRef } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  SRGBColorSpace,
  Vector3,
  type Material,
  type Texture,
} from 'three';

import { groupPlacementsByCell, kenneyKey, type KenneyPlacement } from './light';
import { loadKenneyModel, placementMatrix, type KenneyModelData } from './KenneyParts';

/** Ein Teilnetz, fertig in Modellraum gerechnet: Lage, Normale, Farbe je Ecke und Dreiecke. */
interface BakedPart {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

const bakedCache = new Map<string, BakedPart[]>();
const pixelCache = new WeakMap<object, { data: Uint8ClampedArray; width: number; height: number } | null>();

/** Bildpunkte einer Farbtafel (einmal je Bild); `null`, wenn das Bild sich nicht lesen lässt. */
function texturePixels(tex: Texture | null | undefined): { data: Uint8ClampedArray; width: number; height: number } | null {
  const image = tex?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
  if (!image || !image.width || !image.height) return null;
  const known = pixelCache.get(image);
  if (known !== undefined) return known;
  let out: { data: Uint8ClampedArray; width: number; height: number } | null = null;
  try {
    const canvas =
      typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(image.width, image.height) : Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (ctx) {
      ctx.drawImage(image, 0, 0);
      out = { data: ctx.getImageData(0, 0, image.width, image.height).data, width: image.width, height: image.height };
    }
  } catch {
    out = null;
  }
  pixelCache.set(image, out);
  return out;
}

const tmpColor = new Color();

/** Rechnet ein geladenes Modell einmal in Modellraum-Teilnetze mit Vertex-Farben um. */
function bakeModel(key: string, data: KenneyModelData): BakedPart[] {
  const known = bakedCache.get(key);
  if (known) return known;
  const parts: BakedPart[] = [];
  const v = new Vector3();
  const nrm = new Matrix3();
  for (const part of data.parts) {
    const geo = part.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) continue;
    const normal = geo.getAttribute('normal');
    const uv = geo.getAttribute('uv');
    const mat = part.material as Material & { map?: Texture | null; color?: Color };
    const pixels = texturePixels(mat.map);
    const base = mat.color ?? new Color(1, 1, 1);
    const n = pos.count;
    const positions = new Float32Array(n * 3);
    const normals = new Float32Array(n * 3);
    const colors = new Float32Array(n * 3);
    nrm.getNormalMatrix(part.matrix);
    for (let i = 0; i < n; i += 1) {
      v.fromBufferAttribute(pos, i).applyMatrix4(part.matrix);
      positions.set([v.x, v.y, v.z], i * 3);
      if (normal) v.fromBufferAttribute(normal, i).applyMatrix3(nrm).normalize();
      else v.set(0, 1, 0);
      normals.set([v.x, v.y, v.z], i * 3);
      if (pixels && uv) {
        const u = uv.getX(i);
        const w = uv.getY(i);
        const px = Math.min(pixels.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * pixels.width)));
        const py = Math.min(pixels.height - 1, Math.max(0, Math.floor((w - Math.floor(w)) * pixels.height)));
        const o = (py * pixels.width + px) * 4;
        tmpColor.setRGB(pixels.data[o]! / 255, pixels.data[o + 1]! / 255, pixels.data[o + 2]! / 255, SRGBColorSpace);
      } else tmpColor.setRGB(1, 1, 1);
      tmpColor.multiply(base);
      colors.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3);
    }
    const index = geo.getIndex();
    const indices = index ? Uint32Array.from({ length: index.count }, (_, k) => index.getX(k)) : Uint32Array.from({ length: n }, (_, k) => k);
    parts.push({ positions, normals, colors, indices });
  }
  bakedCache.set(key, parts);
  return parts;
}

/** Fasst die Platzierungen einer Zelle zu einem Netz zusammen (gespiegelte Platzierungen bekommen gewendete Dreiecke). */
function mergeCell(list: readonly KenneyPlacement[], baked: ReadonlyMap<string, BakedPart[]>): BufferGeometry | null {
  let vertexCount = 0;
  let indexCount = 0;
  for (const p of list) {
    for (const part of baked.get(kenneyKey(p)) ?? []) {
      vertexCount += part.positions.length / 3;
      indexCount += part.indices.length;
    }
  }
  if (vertexCount === 0) return null;
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(indexCount);
  const world = new Matrix4();
  const nrm = new Matrix3();
  const v = new Vector3();
  let vo = 0;
  let io = 0;
  for (const p of list) {
    placementMatrix(p, world);
    nrm.getNormalMatrix(world);
    const flip = world.determinant() < 0;
    for (const part of baked.get(kenneyKey(p)) ?? []) {
      const n = part.positions.length / 3;
      for (let i = 0; i < n; i += 1) {
        v.fromArray(part.positions, i * 3).applyMatrix4(world);
        v.toArray(positions, (vo + i) * 3);
        v.fromArray(part.normals, i * 3).applyMatrix3(nrm).normalize();
        v.toArray(normals, (vo + i) * 3);
      }
      if (p.farbe) {
        tmpColor.setRGB(p.farbe[0] / 255, p.farbe[1] / 255, p.farbe[2] / 255, SRGBColorSpace);
        for (let i = 0; i < n; i += 1) tmpColor.toArray(colors, (vo + i) * 3);
      } else colors.set(part.colors, vo * 3);
      for (let k = 0; k < part.indices.length; k += 3) {
        const a = part.indices[k]! + vo;
        const b = part.indices[k + 1]! + vo;
        const c = part.indices[k + 2]! + vo;
        indices[io + k] = a;
        indices[io + k + 1] = flip ? c : b;
        indices[io + k + 2] = flip ? b : c;
      }
      vo += n;
      io += part.indices.length;
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(positions, 3));
  geo.setAttribute('normal', new BufferAttribute(normals, 3));
  geo.setAttribute('color', new BufferAttribute(colors, 3));
  geo.setIndex(new BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

export interface KenneyMergedProps {
  placements: readonly KenneyPlacement[];
  /** Kantenlänge der Rasterzellen in Metern (Standard 32, zwei Voxel-Chunks). */
  cellSize?: number;
  /** Mitte der Sichtweite (meist die eigene Figur); ohne Angabe zeichnet jede Zelle, die im Blickfeld liegt. */
  focusRef?: RefObject<{ pos: readonly [number, number, number] } | null>;
  /** Sichtweite in Metern um `focusRef` (Zahl oder Abfrage je Bild). */
  maxDistance?: number | (() => number);
  /** Schatten werfen und empfangen (nur sinnvoll, wenn die Szene Schatten zeichnet). */
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Meldet einmal, wenn alle Zellen gebaut sind (Zellen, Dreiecke). */
  onReady?: (info: { cells: number; triangles: number }) => void;
}

/** Zeichnet viele feste Kenney-Teile, je Rasterzelle ein Netz mit einem gemeinsamen Material. */
export function KenneyMerged({ placements, cellSize = 32, focusRef, maxDistance, castShadow, receiveShadow, onReady }: KenneyMergedProps) {
  const [group, setGroup] = useState<Group | null>(null);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), []);
  // Fertige Netze je Zelle: ändert sich nur wenig (gemeinsames Bauen), werden nur die betroffenen Zellen neu gebaut.
  const netze = useRef(new Map<string, { sig: string; geo: NonNullable<ReturnType<typeof mergeCell>> }>());
  useEffect(
    () => () => {
      netze.current.forEach((n) => n.geo.dispose());
      netze.current.clear();
    },
    [],
  );
  useEffect(() => () => material.dispose(), [material]);

  useEffect(() => {
    let alive = true;
    const keys = new Map<string, KenneyPlacement>();
    for (const p of placements) keys.set(kenneyKey(p), p);
    Promise.all(
      [...keys.entries()].map(([key, ref]) =>
        loadKenneyModel(ref).then(
          (data) => [key, bakeModel(key, data)] as const,
          (err: unknown) => {
            console.warn('Kenney-Modell fehlt', key, err);
            return [key, [] as BakedPart[]] as const;
          },
        ),
      ),
    ).then((entries) => {
      if (!alive) return;
      const baked = new Map(entries);
      const g = new Group();
      g.name = 'kenney-merged';
      let triangles = 0;
      const neu: typeof netze.current = new Map();
      for (const cell of groupPlacementsByCell(placements, cellSize)) {
        const sig = `${cellSize}|${JSON.stringify(cell.list)}`;
        const alt = netze.current.get(cell.key);
        const geo = alt?.sig === sig ? alt.geo : mergeCell(cell.list, baked);
        if (!geo) continue;
        neu.set(cell.key, { sig, geo });
        triangles += (geo.getIndex()?.count ?? 0) / 3;
        const mesh = new Mesh(geo, material);
        mesh.name = `kenney-zelle-${cell.key}`;
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = !!castShadow;
        mesh.receiveShadow = !!receiveShadow;
        mesh.userData.cellCenter = [(cell.cx + 0.5) * cellSize, (cell.cz + 0.5) * cellSize];
        g.add(mesh);
      }
      for (const [key, n] of netze.current) if (neu.get(key)?.geo !== n.geo) n.geo.dispose();
      netze.current = neu;
      setGroup(g);
      onReady?.({ cells: g.children.length, triangles });
    });
    return () => {
      alive = false;
    };
    // `onReady` ist nur eine Meldung; neu gebaut wird bei anderen Platzierungen oder Zellen.
  }, [placements, cellSize, material, castShadow, receiveShadow]);

  useFrame(() => {
    if (!group || !focusRef?.current || maxDistance === undefined) return;
    const [fx, , fz] = focusRef.current.pos;
    const reach = (typeof maxDistance === 'function' ? maxDistance() : maxDistance) + cellSize * 0.71;
    const reach2 = reach * reach;
    for (const child of group.children) {
      const [cx, cz] = child.userData.cellCenter as [number, number];
      child.visible = (cx - fx) ** 2 + (cz - fz) ** 2 <= reach2;
    }
  });

  return group ? <primitive object={group} /> : null;
}
