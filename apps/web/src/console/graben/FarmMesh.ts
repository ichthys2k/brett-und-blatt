/** Zäune, Tore, Äcker, Weideflächen und offene Zaunenden als ein Netz; neu gebaut nur, wenn sich Zäune oder Boden ändern. */
import { isBarrier, cellKey, type CellKey, type FarmCells, type Farms } from '@brett-und-blatt/farmen';
import { heightAt, type HeightField } from '@brett-und-blatt/gelaende';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial, Object3D, PlaneGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Ground = Pick<HeightField, 'cm'>;

const WOOD = new Color('#a9793f');
const GATE = new Color('#6d4423');
const EARTH = new Color('#6b4a2f');
const FURROW = new Color('#4f3420');
const PASTURE = new Color('#a9cf5e');
const OPEN = new Color('#d9563f');

function paint(geometry: BufferGeometry, color: Color): BufferGeometry {
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  return geometry;
}

/** Latte von `a` nach `b`. */
function beam(a: Vector3, b: Vector3, thickness: number, color: Color): BufferGeometry {
  const at = new Object3D();
  at.position.copy(a).lerp(b, 0.5);
  at.lookAt(b);
  at.updateMatrix();
  return paint(new BoxGeometry(thickness, thickness, a.distanceTo(b)), color).applyMatrix4(at.matrix);
}

/** Fläche, die sich dem Boden anschmiegt. */
function patch(ground: Ground, x: number, z: number, lift: number, color: Color): BufferGeometry {
  const plane = new PlaneGeometry(0.96, 0.96, 2, 2).rotateX(-Math.PI / 2).translate(x + 0.5, 0, z + 0.5);
  const position = plane.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < position.count; i++) position.setY(i, heightAt(ground, position.getX(i), position.getZ(i)) + lift);
  plane.computeVertexNormals();
  return paint(plane, color);
}

const foot = (ground: Ground, x: number, z: number, up: number): Vector3 => new Vector3(x + 0.5, heightAt(ground, x + 0.5, z + 0.5) + up, z + 0.5);

export function farmGeometry(cells: FarmCells, farms: Farms, ground: Ground): BufferGeometry | null {
  const parts: BufferGeometry[] = [];
  const barrier = (x: number, z: number): boolean => isBarrier(cells[cellKey(x, z)]);
  const xz = (key: CellKey) => key.split(',').map(Number) as [number, number];
  for (const [key, piece] of Object.entries(cells)) {
    const [x, z] = xz(key as CellKey);
    if (piece === 'field') {
      parts.push(patch(ground, x, z, 0.04, EARTH));
      for (const off of [0.2, 0.5, 0.8]) {
        const end = (dx: number) => new Vector3(x + dx, heightAt(ground, x + dx, z + off) + 0.07, z + off);
        parts.push(beam(end(0.08), end(0.92), 0.08, FURROW));
      }
      continue;
    }
    const color = piece === 'gate' ? GATE : WOOD;
    parts.push(beam(foot(ground, x, z, -0.1), foot(ground, x, z, piece === 'gate' ? 1.25 : 1.05), 0.16, color));
    // Jede Verbindung einmal: nach Osten und Süden, schräg nur, wenn kein Eck dazwischen steht.
    for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [-1, 1]] as const) {
      if (!barrier(x + dx, z + dz) || (dx && dz && (barrier(x + dx, z) || barrier(x, z + dz)))) continue;
      const gate = piece === 'gate' || cells[cellKey(x + dx, z + dz)] === 'gate';
      for (const up of gate ? [0.3, 0.55, 0.8] : [0.45, 0.85]) parts.push(beam(foot(ground, x, z, up), foot(ground, x + dx, z + dz, up), 0.08, gate ? GATE : WOOD));
    }
  }
  for (const pen of farms.pens) {
    if (pen.gates === 0) continue;
    for (const key of pen.cells) if (cells[key] !== 'field') parts.push(patch(ground, ...xz(key), 0.02, PASTURE));
  }
  for (const key of farms.openEnds) {
    const [x, z] = xz(key);
    parts.push(beam(foot(ground, x, z, 1.2), foot(ground, x, z, 1.45), 0.22, OPEN));
  }
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

export class FarmMesh {
  readonly root = new Group();
  private readonly material = new MeshLambertMaterial({ vertexColors: true });
  private mesh: Mesh | null = null;

  show(geometry: BufferGeometry | null): void {
    this.clear();
    if (!geometry) return;
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.name = 'hof';
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.root.add(this.mesh);
  }

  private clear(): void {
    if (!this.mesh) return;
    this.root.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh = null;
  }

  dispose(): void {
    this.clear();
    this.material.dispose();
  }
}
