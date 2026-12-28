/** Tiere der Probe als einfache Klötzchen; die richtigen Modelle wählt Cornelius noch aus. */
import { isYoung, wildReady, type Animal, type Beast, type Herd, type WildSpot } from '@brett-und-blatt/farmen';
import { heightAt, type HeightField } from '@brett-und-blatt/gelaende';
import { BoxGeometry, BufferGeometry, Color, Group, Mesh, MeshLambertMaterial } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './FarmMesh';

/** `[Breite, Höhe, Tiefe, x, y, z, Farbe]`; die Nase zeigt nach +z. */
type Box = readonly [number, number, number, number, number, number, string];

const legs = (x: number, z: number, height: number, width: number, color: string): Box[] =>
  [-1, 1].flatMap((sx) => [-1, 1].map((sz): Box => [width, height, width, sx * x, height / 2, sz * z, color]));

const SHAPES: Record<Animal, readonly Box[]> = {
  chicken: [
    [0.3, 0.28, 0.4, 0, 0.32, 0, '#f4efe2'], [0.2, 0.22, 0.18, 0, 0.56, 0.2, '#f4efe2'], [0.08, 0.06, 0.1, 0, 0.55, 0.34, '#e59b2b'],
    [0.06, 0.1, 0.12, 0, 0.72, 0.2, '#c23b2e'], ...legs(0.08, 0.02, 0.18, 0.05, '#e59b2b'),
  ],
  sheep: [
    [0.62, 0.52, 0.86, 0, 0.62, 0, '#efe9dc'], [0.3, 0.32, 0.3, 0, 0.86, 0.52, '#4a4039'], [0.34, 0.14, 0.24, 0, 1.06, 0.48, '#efe9dc'],
    ...legs(0.2, 0.28, 0.38, 0.13, '#4a4039'),
  ],
  goat: [
    [0.46, 0.44, 0.8, 0, 0.66, 0, '#a98d6b'], [0.26, 0.3, 0.3, 0, 0.98, 0.46, '#a98d6b'], [0.06, 0.22, 0.06, -0.08, 1.22, 0.42, '#5b5048'],
    [0.06, 0.22, 0.06, 0.08, 1.22, 0.42, '#5b5048'], [0.08, 0.16, 0.08, 0, 0.78, 0.6, '#e8dfd0'], ...legs(0.15, 0.27, 0.46, 0.1, '#6d5a45'),
  ],
  cow: [
    [0.76, 0.66, 1.2, 0, 0.86, 0, '#f1ece4'], [0.78, 0.4, 0.42, 0, 0.98, -0.2, '#4b3529'], [0.44, 0.44, 0.38, 0, 1.18, 0.74, '#4b3529'],
    [0.3, 0.18, 0.1, 0, 1.06, 0.96, '#e0a9a0'], [0.08, 0.14, 0.08, -0.2, 1.47, 0.72, '#d9cfae'], [0.08, 0.14, 0.08, 0.2, 1.47, 0.72, '#d9cfae'],
    ...legs(0.25, 0.42, 0.54, 0.17, '#4b3529'),
  ],
};

export class AnimalMesh {
  readonly root = new Group();
  private readonly material = new MeshLambertMaterial({ vertexColors: true });
  private readonly shapes = new Map<Animal, BufferGeometry>();
  private readonly pool: Mesh[] = [];

  private shape(kind: Animal): BufferGeometry {
    let geometry = this.shapes.get(kind);
    if (!geometry) {
      const parts = SHAPES[kind].map(([w, h, d, x, y, z, color]) => paint(new BoxGeometry(w, h, d), new Color(color)).translate(x, y, z));
      geometry = mergeGeometries(parts);
      for (const part of parts) part.dispose();
      this.shapes.set(kind, geometry);
    }
    return geometry;
  }

  /** Einmal je Bild: eigene Tiere (`at` sagt, wo ein folgendes gerade läuft) und die wilden. */
  show(herd: Herd, wild: readonly WildSpot[], at: (beast: Beast, index: number) => { x: number; z: number; yaw: number }, ground: Pick<HeightField, 'cm'>, now: number, seconds: number): void {
    let used = 0;
    const put = (kind: Animal, x: number, z: number, yaw: number, scale: number) => {
      let mesh = this.pool[used];
      if (!mesh) {
        mesh = new Mesh(this.shape(kind), this.material);
        mesh.name = 'tier';
        mesh.castShadow = true;
        this.pool.push(mesh);
        this.root.add(mesh);
      }
      mesh.geometry = this.shape(kind);
      mesh.visible = true;
      mesh.position.set(x, heightAt(ground, x, z) + Math.max(0, Math.sin(seconds * 2 + used * 1.7)) * 0.03, z);
      mesh.rotation.y = yaw;
      mesh.scale.setScalar(scale);
      used++;
    };
    herd.animals.forEach((beast, index) => {
      const p = at(beast, index);
      put(beast.kind, p.x, p.z, p.yaw, isYoung(beast, now) ? 0.55 : 1);
    });
    wild.forEach((spot, i) => {
      if (wildReady(herd, spot.kind, now)) put(spot.kind, spot.x, spot.z, i * 1.9 + Math.sin(seconds * 0.3 + i) * 0.6, 1);
    });
    for (let i = used; i < this.pool.length; i++) this.pool[i]!.visible = false;
  }

  dispose(): void {
    for (const geometry of this.shapes.values()) geometry.dispose();
    this.material.dispose();
  }
}
