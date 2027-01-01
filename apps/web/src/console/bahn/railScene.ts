/*
 * Das Bild der Bahn: Schotterbett, Schwellen, Schienen, Brückenpfeiler, Mauern, die Pflöcke beim Abstecken und der Zug.
 * Eigene, einfache Körper; je Sorte ein Zeichenaufruf. Damm und Einschnitt sind das Gelände selbst (`earthwork`).
 */
import type { Alignment, Leg } from '@brett-und-blatt/bahn';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial,
  Object3D, Quaternion, Vector3,
} from 'three';
import { warenfarbe } from '../echazwerk/haeuser';
import { placeAt, type Peg } from './railModel';

const HALF = 1.6;
const GAUGE = 0.6;
const PIER_EVERY = 800;

type Height = (x: number, z: number) => number;

/** Band längs der Strecke, `side` Meter neben der Mitte von `a` bis `b`, um `dy` über dem Gleis. */
function ribbon(line: Alignment, a: number, b: number, dy: number): number[] {
  const out: number[] = [];
  const edge = (s: number): [Vector3, Vector3] => {
    const p = placeAt(line, s);
    const [nx, nz] = [Math.sin(p.heading), Math.cos(p.heading)];
    return [new Vector3(p.x + nx * a, p.y + dy, p.z + nz * a), new Vector3(p.x + nx * b, p.y + dy, p.z + nz * b)];
  };
  for (let s = 0; s < line.length; s += 100) {
    const [p, q] = edge(s);
    const [r, t] = edge(Math.min(line.length, s + 100));
    for (const v of [p, q, r, q, t, r]) out.push(v.x, v.y, v.z);
  }
  return out;
}

function mesh(points: number[], color: string): Mesh {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
  geometry.computeVertexNormals();
  return new Mesh(geometry, new MeshLambertMaterial({ color, side: DoubleSide }));
}

function instances(geometry: BufferGeometry, color: string, places: Matrix4[]): InstancedMesh {
  const made = new InstancedMesh(geometry, new MeshLambertMaterial({ color }), Math.max(1, places.length));
  places.forEach((matrix, i) => made.setMatrixAt(i, matrix));
  made.count = places.length;
  made.computeBoundingSphere();
  return made;
}

/** Wände von der Gleiskante bis zum Boden (Stützmauer). */
function skirts(line: Alignment, leg: Leg, height: Height): number[] {
  const out: number[] = [];
  for (let s = leg.from; s < leg.to; s += 200) {
    for (const side of [HALF, -HALF]) {
      const corner = (at: number): [Vector3, Vector3] => {
        const p = placeAt(line, at);
        const x = p.x + Math.sin(p.heading) * side;
        const z = p.z + Math.cos(p.heading) * side;
        return [new Vector3(x, p.y, z), new Vector3(x, Math.min(p.y, height(x, z)) - 0.2, z)];
      };
      const [a, b] = corner(s);
      const [c, d] = corner(Math.min(leg.to, s + 200));
      for (const v of [a, b, c, b, d, c]) out.push(v.x, v.y, v.z);
    }
  }
  return out;
}

/** Eine gebaute Strecke. `height`: der Boden nach dem Erdbau. */
export function railMeshes(line: Alignment, height: Height): Group {
  const group = new Group();
  const bed = ribbon(line, -HALF, HALF, 0.08);
  group.add(mesh(bed, '#9a9389'));
  group.add(mesh([...ribbon(line, -GAUGE - 0.05, -GAUGE + 0.05, 0.28), ...ribbon(line, GAUGE - 0.05, GAUGE + 0.05, 0.28)], '#4a4a52'));
  const sleepers: Matrix4[] = [];
  const dummy = new Object3D();
  for (let s = 0; s <= line.length; s += 120) {
    const p = placeAt(line, s);
    dummy.position.set(p.x, p.y + 0.16, p.z);
    dummy.rotation.set(0, p.heading, 0);
    dummy.updateMatrix();
    sleepers.push(dummy.matrix.clone());
  }
  group.add(instances(new BoxGeometry(0.28, 0.14, 2.1), '#6b4a30', sleepers));
  const piers: Matrix4[] = [];
  const walls: number[] = [];
  for (const leg of line.legs) {
    if (leg.build === 'wall') walls.push(...skirts(line, leg, height));
    if (leg.build !== 'bridge') continue;
    // Träger unter der Fahrbahn.
    for (let s = leg.from; s <= leg.to; s += PIER_EVERY) {
      const p = placeAt(line, s);
      const over = p.y - height(p.x, p.z);
      if (over < 0.4) continue;
      piers.push(new Matrix4().compose(
        new Vector3(p.x, p.y - over / 2 - 0.1, p.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), p.heading), new Vector3(1, over + 0.2, 1),
      ));
    }
    for (let s = leg.from; s < leg.to; s += 200) {
      const p = placeAt(line, s + 100);
      dummy.position.set(p.x, p.y - 0.18, p.z);
      dummy.rotation.set(0, p.heading, p.pitch);
      dummy.updateMatrix();
      const beam = new Mesh(new BoxGeometry(2.05, 0.4, 2 * HALF + 0.2), new MeshLambertMaterial({ color: '#7d5836' }));
      beam.applyMatrix4(dummy.matrix);
      group.add(beam);
    }
  }
  group.add(instances(new BoxGeometry(0.7, 1, 2.6), '#8b8378', piers));
  if (walls.length) group.add(mesh(walls, '#b9b09c'));
  return group;
}

/** Eine Planung: Schotterbett und Schienen durchsichtig, schwach auch dort, wo Boden davor liegt. */
export function ghostMeshes(line: Alignment, tint = '#8fd3ff'): Group {
  const group = new Group();
  const bed = ribbon(line, -HALF, HALF, 0.12);
  const rails = [...ribbon(line, -GAUGE - 0.12, -GAUGE + 0.12, 0.3), ...ribbon(line, GAUGE - 0.12, GAUGE + 0.12, 0.3)];
  for (const [points, color] of [[bed, tint], [rails, '#ffffff']] as const) {
    for (const [opacity, depthTest] of [[0.45, true], [0.18, false]] as const) {
      const made = mesh(points, color);
      Object.assign(made.material as MeshLambertMaterial, { transparent: true, opacity, depthTest, depthWrite: false });
      group.add(made);
    }
  }
  return group;
}

/** Pflöcke und die gerade Verbindung dazwischen, solange abgesteckt wird. */
export function pegMeshes(pegs: readonly Peg[], height: Height, chosen: number): Group {
  const group = new Group();
  const posts = pegs.map((p) => new Matrix4().compose(new Vector3(p.x, height(p.x, p.z) + p.up / 2 + 2, p.z), new Quaternion(), new Vector3(1, p.up + 4, 1)));
  const made = instances(new CylinderGeometry(1.3, 1.3, 1, 10), '#ffffff', posts);
  pegs.forEach((_, i) => made.setColorAt(i, new Color(i === chosen ? '#ffd36b' : '#c9502f')));
  group.add(made);
  const way: number[] = [];
  for (let i = 1; i < pegs.length; i++) {
    const [a, b] = [pegs[i - 1]!, pegs[i]!];
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [nx, nz] = [(-(b.z - a.z) / length) * 0.8, ((b.x - a.x) / length) * 0.8];
    const ay = height(a.x, a.z) + a.up + 0.6;
    const by = height(b.x, b.z) + b.up + 0.6;
    way.push(a.x + nx, ay, a.z + nz, a.x - nx, ay, a.z - nz, b.x + nx, by, b.z + nz, a.x - nx, ay, a.z - nz, b.x - nx, by, b.z - nz, b.x + nx, by, b.z + nz);
  }
  group.add(mesh(way, '#ffe14d'));
  return group;
}

/** Gelbe Pfeile, die von oben auf Lager zeigen. */
export function arrowMeshes(at: readonly { x: number; z: number }[], height: Height): Group {
  const group = new Group();
  const spots = at.map((p) => new Matrix4().compose(new Vector3(p.x, height(p.x, p.z) + 9, p.z), new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI), new Vector3(1, 1, 1)));
  if (spots.length > 0) group.add(instances(new ConeGeometry(3.5, 7, 8), '#ffe14d', spots));
  return group;
}

export function disposeGroup(group: Group): void {
  group.traverse((object) => {
    if (object instanceof Mesh) {
      object.geometry.dispose();
      (object.material as MeshLambertMaterial).dispose();
      if (object instanceof InstancedMesh) object.dispose();
    }
  });
}

const box = (w: number, h: number, d: number, color: string, x: number, y: number, z = 0): Mesh => {
  const made = new Mesh(new BoxGeometry(w, h, d), new MeshLambertMaterial({ color }));
  made.position.set(x, y, z);
  return made;
};

/** Räder einer Achse, quer zur Fahrt. */
function wheels(into: Group, x: number, radius: number): void {
  for (const z of [-GAUGE, GAUGE]) {
    const wheel = new Mesh(new CylinderGeometry(radius, radius, 0.16, 12), new MeshLambertMaterial({ color: '#26242a' }));
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(x, radius, z);
    into.add(wheel);
  }
}

/** Länge eines Wagens samt Kupplung in cm: so weit fährt jeder hinter dem vorigen. */
export const CAR = 420;

/** Lok und zwei Wagen. `load(ware)` füllt oder leert die Wagen. */
export function trainMeshes(): { cars: Group[]; load: (ware: number) => void } {
  const loco = new Group();
  loco.add(box(3.6, 0.35, 1.5, '#2d2a30', 0, 0.75));
  const boiler = new Mesh(new CylinderGeometry(0.65, 0.65, 2.2, 14), new MeshLambertMaterial({ color: '#2f5d43' }));
  boiler.rotation.z = Math.PI / 2;
  boiler.position.set(0.55, 1.55, 0);
  loco.add(boiler, box(1.2, 1.7, 1.5, '#2f5d43', -1.2, 1.75), box(1.45, 0.16, 1.75, '#7a2f22', -1.2, 2.68));
  loco.add(box(0.34, 0.8, 0.34, '#2d2a30', 1.3, 2.45), box(0.3, 0.5, 1.6, '#c9502f', 1.95, 0.75));
  for (const x of [-1.1, 0.1, 1.2]) wheels(loco, x, 0.45);
  const loads: Mesh[] = [];
  const cars = [loco, new Group(), new Group()];
  for (const wagon of cars.slice(1)) {
    wagon.add(box(3.4, 0.25, 1.6, '#4a3a30', 0, 0.75));
    for (const z of [-0.75, 0.75]) wagon.add(box(3.4, 0.7, 0.14, '#8a6038', 0, 1.22, z));
    for (const x of [-1.65, 1.65]) wagon.add(box(0.14, 0.7, 1.6, '#8a6038', x, 1.22));
    for (const x of [-1.1, 1.1]) wheels(wagon, x, 0.38);
    const cargo = box(2.9, 0.75, 1.25, '#ffffff', 0, 1.4);
    wagon.add(cargo);
    loads.push(cargo);
  }
  return {
    cars,
    load: (ware) => {
      for (const cargo of loads) {
        cargo.visible = ware >= 0;
        if (ware >= 0) (cargo.material as MeshLambertMaterial).color.set(warenfarbe(ware));
      }
    },
  };
}
