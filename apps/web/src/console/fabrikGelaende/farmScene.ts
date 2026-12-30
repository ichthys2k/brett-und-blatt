/*
 * Höfe im Bild (#2577): Zäune mit Latten zu ihren Nachbarn, Ackerstücke mit dem, was darauf wächst, und die Tiere im Gehege.
 * Nur Darstellung; was zählt, rechnet `fabrik-gelaende/src/farms.ts`.
 */
import { BUILDING, WARE, levelOf, type Site } from '@brett-und-blatt/fabrik';
import { yards } from '@brett-und-blatt/fabrik-gelaende/farms';
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three';

type Box = readonly [x: number, y: number, z: number, w: number, h: number, d: number, color: string];

/** Mehrere Klötze als eine Form mit Eckenfarben, Füße bei y = 0. */
function shape(boxes: readonly Box[]): BufferGeometry {
  const parts = boxes.map(([x, y, z, w, h, d, color]) => {
    const box = new BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed();
    const { r, g, b } = new Color(color);
    const count = box.getAttribute('position').count;
    box.setAttribute('color', new BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => [r, g, b][i % 3]!), 3));
    return box;
  });
  const out = new BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    const all = parts.map((p) => p.getAttribute(name).array as Float32Array);
    const array = new Float32Array(all.reduce((n, a) => n + a.length, 0));
    all.reduce((at, a) => (array.set(a, at), at + a.length), 0);
    out.setAttribute(name, new BufferAttribute(array, 3));
  }
  for (const p of parts) p.dispose();
  return out;
}

const WOOD = '#a9743f';
const POST = shape([[0, 0, 0, 0.16, 0.85, 0.16, '#8a5a30']]);
/** Zwei Latten von der Feldmitte ein Feld nach Osten. */
const RAILS = shape([[0.5, 0.3, 0, 1, 0.1, 0.07, WOOD], [0.5, 0.6, 0, 1, 0.1, 0.07, WOOD]]);
const SOIL = shape([[0, 0, 0, 0.96, 0.05, 0.96, '#8a6446'], [0, 0.05, -0.25, 0.9, 0.04, 0.16, '#6f4d33'], [0, 0.05, 0.25, 0.9, 0.04, 0.16, '#6f4d33']]);
const tufts = (color: string, top: string): BufferGeometry => shape([-0.25, 0.25].flatMap((z) => [-0.3, 0, 0.3].flatMap((x): Box[] =>
  [[x, 0.08, z, 0.06, 0.26, 0.06, color], [x, 0.32, z, 0.12, 0.12, 0.12, top]])));
const CROPS: Readonly<Record<number, BufferGeometry>> = {
  [WARE.grain]: tufts('#b9a04a', '#e8c65a'),
  [WARE.flax]: tufts('#5c8f4a', '#7ea6e8'),
  [WARE.madder]: tufts('#4f7d3a', '#c4453f'),
};

/** Ein Tier mit Blick nach Osten: Rumpf, Kopf, vier oder zwei Beine. */
function animal(body: string, head: string, w: number, h: number, leg: number, legs = 4): BufferGeometry {
  const d = w * 0.55;
  const feet: Box[] = (legs === 4 ? [[-0.35, -0.3], [-0.35, 0.3], [0.35, -0.3], [0.35, 0.3]] : [[0, -0.25], [0, 0.25]])
    .map(([x, z]) => [x! * w, 0, z! * d, 0.06, leg, 0.06, '#4a3526']);
  return shape([...feet, [0, leg, 0, w, h, d, body], [w / 2 + h * 0.2, leg + h * 0.55, 0, h * 0.55, h * 0.65, d * 0.6, head]]);
}
const ANIMALS: Readonly<Record<number, BufferGeometry>> = {
  [BUILDING['hen-run']]: animal('#f7f2e4', '#d9483b', 0.3, 0.22, 0.12, 2),
  [BUILDING['sheep-pen']]: animal('#f4f1e6', '#3a3140', 0.62, 0.38, 0.22),
  [BUILDING['goat-pen']]: animal('#c9a06c', '#8a6a4a', 0.55, 0.32, 0.28),
  [BUILDING['cow-pen']]: animal('#f1ece2', '#4a3526', 0.85, 0.48, 0.32),
  [BUILDING.ranch]: animal('#9a6a48', '#6b4426', 0.85, 0.48, 0.32),
};

interface Put { geometry: BufferGeometry; matrix: Matrix4 }

export class FarmScene {
  readonly group = new Group();
  private readonly stuff = new MeshLambertMaterial({ vertexColors: true });

  set(site: Site): void {
    this.clear();
    const puts: Put[] = [];
    const height = (cell: number): number => {
      const b = site.buildings.get(site.owner[cell]!);
      return (b ? levelOf(site, b.at, b.type) : site.heights?.[cell] ?? 0) / 100 + 0.06;
    };
    const put = (geometry: BufferGeometry, cell: number, turn = 0): void => {
      const at = new Vector3((cell % site.width) + 0.5, height(cell), Math.floor(cell / site.width) + 0.5);
      puts.push({ geometry, matrix: new Matrix4().compose(at, new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn), new Vector3(1, 1, 1)) });
    };
    const fence = (cell: number): boolean => site.buildings.get(site.owner[cell]!)?.type.id === BUILDING.fence;
    for (const b of site.buildings.values()) {
      if (b.type.id === BUILDING['field-plot']) put(SOIL, b.at);
      if (b.type.id !== BUILDING.fence) continue;
      put(POST, b.at);
      if (b.at % site.width < site.width - 1 && fence(b.at + 1)) put(RAILS, b.at);
      if (b.at + site.width < site.width * site.height && fence(b.at + site.width)) put(RAILS, b.at, -Math.PI / 2);
    }
    for (const [id, { herd, cells }] of yards(site)) {
      const b = site.buildings.get(id)!;
      if (b.type.id === BUILDING['farm-field']) {
        const crop = CROPS[b.recipe?.outputs[0]?.[0] ?? -1];
        if (crop) for (const cell of cells) put(crop, cell);
        continue;
      }
      // Fest durchgemischt, damit sie nicht in Reihen stehen.
      const sorted = [...cells].sort((a, c) => ((a * 40503) % 65521) - ((c * 40503) % 65521) || a - c);
      for (let i = 0; i < herd; i++) {
        // Gleichmäßig verteilt, jedes schaut anderswohin.
        const cell = sorted[Math.floor(((i + 0.5) * sorted.length) / herd)]!;
        put(ANIMALS[b.type.id]!, cell, ((cell * 7 + i * 3) % 8) * (Math.PI / 4));
      }
    }
    for (const geometry of new Set(puts.map((p) => p.geometry))) {
      const mine = puts.filter((p) => p.geometry === geometry);
      const mesh = new InstancedMesh(geometry, this.stuff, mine.length);
      mine.forEach((p, i) => mesh.setMatrixAt(i, p.matrix));
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
  }

  private clear(): void {
    for (const mesh of this.group.children as InstancedMesh[]) mesh.dispose();
    this.group.clear();
  }

  dispose(): void {
    this.clear();
    this.stuff.dispose();
  }
}
