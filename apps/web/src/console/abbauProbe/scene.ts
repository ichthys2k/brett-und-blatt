/*
 * Zeichnen der Abbau-Probe: das Gelände in 16 Kacheln, von denen nur die geänderten neu hochgeladen werden, der Bagger,
 * fliegende Brocken und auf Wunsch eine Umgebung, die etwa so viele Dreiecke kostet wie die Stadt am Rand der Fabrik.
 */
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, RingGeometry, Sphere, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SCOOP_TICKS, type Excavator } from './excavator';
import { CELL_M, CLAY, ROCK, SAND, SIZE, hash, materialAt, topOf, type Terrain } from './terrain';

const CHUNK = 32;
const CHUNKS = SIZE / CHUNK;
const HALF = (SIZE * CELL_M) / 2;
const CLODS = 90;

export const toWorld = (cell: number): number => cell * CELL_M - HALF;
export const toCell = (metres: number): number => Math.round((metres + HALF) / CELL_M);

const rgb = (hex: string): [number, number, number] => new Color(hex).toArray() as [number, number, number];
const GRASS = rgb('#78a04c');
const LOOSE = { [SAND]: rgb('#e2c27c'), [CLAY]: rgb('#a9653c') } as const;
/** Gesteinsbänder, damit man an der Wand sieht, wie tief man ist. */
const BANDS = [rgb('#c9c4b4'), rgb('#aaa595'), rgb('#d8d2bf'), rgb('#928f85')] as const;
const PAINT = rgb('#ff8a1f');

/** Höhe in Metern an einer Stelle zwischen den Feldern. */
export function heightAt(t: Terrain, x: number, z: number): number {
  const fx = Math.max(0, Math.min(SIZE - 1.001, (x + HALF) / CELL_M));
  const fz = Math.max(0, Math.min(SIZE - 1.001, (z + HALF) / CELL_M));
  const cx = Math.floor(fx);
  const cz = Math.floor(fz);
  const cell = cz * SIZE + cx;
  const a = topOf(t, cell) * (1 - (fx - cx)) + topOf(t, cell + 1) * (fx - cx);
  const b = topOf(t, cell + SIZE) * (1 - (fx - cx)) + topOf(t, cell + SIZE + 1) * (fx - cx);
  return (a * (1 - (fz - cz)) + b * (fz - cz)) / 100;
}

function painted(geometry: BufferGeometry, hex: string): BufferGeometry {
  const color = rgb(hex);
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: count }, () => color).flat()), 3));
  return geometry;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: string) => painted(new BoxGeometry(w, h, d).translate(x, y, z), hex);

export class DigScene {
  readonly root = new Group();
  private readonly chunks: { geometry: BufferGeometry; dirty: boolean }[] = [];
  private readonly digger = new Group();
  private readonly arm: Mesh;
  private readonly ring: Mesh;
  private readonly clods: InstancedMesh;
  private readonly flying = Array.from({ length: CLODS }, () => ({ p: new Vector3(), v: new Vector3(), life: 0 }));
  private nextClod = 0;
  private readonly surroundings = new Group();
  private readonly things: { dispose(): void }[] = [];
  private readonly matrix = new Matrix4();
  private seed = 1;

  constructor(private readonly t: Terrain, private readonly e: Excavator) {
    const ground = this.keep(new MeshLambertMaterial({ vertexColors: true }));
    const index: number[] = [];
    const side = CHUNK + 1;
    for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) {
      const a = z * side + x;
      index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
    }
    const shared = new BufferAttribute(new Uint16Array(index), 1);
    for (let c = 0; c < CHUNKS * CHUNKS; c++) {
      const geometry = this.keep(new BufferGeometry());
      for (const name of ['position', 'normal', 'color']) {
        geometry.setAttribute(name, new BufferAttribute(new Float32Array(side * side * 3), 3).setUsage(DynamicDrawUsage));
      }
      geometry.setIndex(shared);
      const x = toWorld((c % CHUNKS) * CHUNK + CHUNK / 2);
      const z = toWorld(Math.floor(c / CHUNKS) * CHUNK + CHUNK / 2);
      geometry.boundingSphere = new Sphere(new Vector3(x, 15, z), 60);
      this.chunks.push({ geometry, dirty: true });
      this.root.add(new Mesh(geometry, ground));
    }
    t.onChange = (cell) => this.touch(cell);
    this.updateGround();

    const body = this.keep(mergeGeometries([
      box(1.1, 1.1, 5.2, -1.6, 0.55, 0, '#3a3a3c'), box(1.1, 1.1, 5.2, 1.6, 0.55, 0, '#3a3a3c'), box(3.6, 1.6, 4.2, 0, 2, 0.5, '#e8a41c'),
      box(1.5, 1.7, 1.8, -0.9, 3.6, -0.6, '#33566b'), box(1.7, 0.25, 2, -0.9, 4.5, -0.6, '#e8a41c'), box(0.4, 1, 0.4, 1.2, 3.2, 1.8, '#5a5a5a'),
    ]));
    // Der Arm dreht sich um seine Wurzel am Wagen.
    const armShape = this.keep(mergeGeometries([
      box(0.6, 0.7, 4.6, 0, 0, -2.2, '#e8a41c'), box(0.5, 3.4, 0.5, 0, -1.5, -4.4, '#d18f12'), box(1.8, 1.1, 1.3, 0, -3.4, -4.7, '#4b4b4e'),
    ]));
    this.arm = new Mesh(armShape, ground);
    this.arm.position.set(0.7, 3.2, -1);
    this.digger.add(new Mesh(body, ground), this.arm);
    this.digger.rotation.order = 'YXZ';
    this.root.add(this.digger);

    this.ring = new Mesh(this.keep(new RingGeometry(3.6, 4.4, 32).rotateX(-Math.PI / 2)), this.keep(new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthTest: false })));
    this.ring.renderOrder = 2;
    this.ring.visible = false;
    this.root.add(this.ring);

    this.clods = this.keep(new InstancedMesh(this.keep(new BoxGeometry(0.55, 0.55, 0.55)), this.keep(new MeshLambertMaterial({ color: '#ffffff' })), CLODS));
    this.clods.frustumCulled = false;
    this.clods.count = 0;
    for (let i = 0; i < CLODS; i++) this.clods.setColorAt(i, new Color('#ffffff'));
    this.root.add(this.clods);

    this.buildSurroundings();
    this.root.add(this.surroundings);
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.things.push(thing);
    return thing;
  }

  private random(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Wiese ringsum und 3.000 Bäume in Gruppen, zusammen etwa 165.000 Dreiecke. */
  private buildSurroundings(): void {
    const material = this.keep(new MeshLambertMaterial({ vertexColors: true }));
    const meadow = this.keep(painted(new PlaneGeometry(1400, 1400, 70, 70).rotateX(-Math.PI / 2).translate(0, -0.6, 0), '#7a9d50'));
    const at = meadow.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const far = Math.max(Math.abs(at.getX(i)), Math.abs(at.getZ(i))) - 180;
      if (far > 0) at.setY(i, -0.6 + Math.min(1, far / 300) * (30 + 24 * Math.sin(at.getX(i) / 90) * Math.cos(at.getZ(i) / 110)));
    }
    meadow.computeVertexNormals();
    this.surroundings.add(new Mesh(meadow, material));
    const parts = [
      painted(new CylinderGeometry(0.35, 0.5, 2.4, 5, 1).translate(0, 1.2, 0), '#6d4a2c'), painted(new ConeGeometry(2.6, 4.4, 8).translate(0, 4.2, 0), '#4c7a3a'),
      painted(new ConeGeometry(1.9, 3.6, 8).translate(0, 6.6, 0), '#588a42'),
    ];
    const tree = this.keep(mergeGeometries(parts));
    for (const part of [...parts]) part.dispose();
    const groups = 36;
    for (let g = 0; g < groups; g++) {
      const angle = (g / groups) * Math.PI * 2;
      const far = 185 + (g % 3) * 45;
      const wood = this.keep(new InstancedMesh(tree, material, 83));
      for (let i = 0; i < 83; i++) {
        const x = Math.cos(angle) * far + (this.random() - 0.5) * 60;
        const z = Math.sin(angle) * far + (this.random() - 0.5) * 60;
        const rise = Math.max(Math.abs(x), Math.abs(z)) - 180;
        const y = rise > 0 ? Math.min(1, rise / 300) * (30 + 24 * Math.sin(x / 90) * Math.cos(z / 110)) : 0;
        const size = 0.8 + this.random() * 0.7;
        wood.setMatrixAt(i, this.matrix.makeScale(size, size, size).setPosition(x, y - 1, z));
      }
      // Immer alle Bäume rechnen, auch die hinter der Kamera: So ist die Last in jeder Blickrichtung gleich.
      wood.frustumCulled = false;
      this.surroundings.add(wood);
    }
  }

  showSurroundings(on: boolean): void {
    // Die Wiese bleibt immer, nur die Bäume fallen weg.
    this.surroundings.children.forEach((child, i) => (child.visible = i === 0 || on));
  }

  /** Merkt die Kacheln vor, deren Ecken, Neigungen oder Farben ein Feld berührt. */
  private touch(cell: number): void {
    const x = cell % SIZE;
    const z = (cell / SIZE) | 0;
    const last = CHUNKS - 1;
    for (let cz = Math.max(0, Math.floor((z - 2) / CHUNK)); cz <= Math.min(last, Math.floor((z + 1) / CHUNK)); cz++) {
      for (let cx = Math.max(0, Math.floor((x - 2) / CHUNK)); cx <= Math.min(last, Math.floor((x + 1) / CHUNK)); cx++) this.chunks[cz * CHUNKS + cx]!.dirty = true;
    }
  }

  /** Lädt geänderte Kacheln neu hoch. */
  updateGround(): void {
    this.chunks.forEach((chunk, c) => {
      if (!chunk.dirty) return;
      chunk.dirty = false;
      const position = chunk.geometry.getAttribute('position') as BufferAttribute;
      const normal = chunk.geometry.getAttribute('normal') as BufferAttribute;
      const color = chunk.geometry.getAttribute('color') as BufferAttribute;
      const x0 = (c % CHUNKS) * CHUNK;
      const z0 = Math.floor(c / CHUNKS) * CHUNK;
      let i = 0;
      for (let z = z0; z <= z0 + CHUNK; z++) {
        for (let x = x0; x <= x0 + CHUNK; x++, i += 3) this.writeVertex(position.array, normal.array, color.array, i, Math.min(x, SIZE - 1), Math.min(z, SIZE - 1));
      }
      position.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
    });
  }

  private writeVertex(p: ArrayLike<number> & Record<number, number>, n: Record<number, number>, c: Record<number, number>, i: number, x: number, z: number): void {
    const { t } = this;
    const cell = z * SIZE + x;
    const top = topOf(t, cell);
    p[i] = toWorld(x);
    p[i + 1] = top / 100;
    p[i + 2] = toWorld(z);
    const dx = (topOf(t, x > 0 ? cell - 1 : cell) - topOf(t, x < SIZE - 1 ? cell + 1 : cell)) / 100;
    const dz = (topOf(t, z > 0 ? cell - SIZE : cell) - topOf(t, z < SIZE - 1 ? cell + SIZE : cell)) / 100;
    const length = Math.sqrt(dx * dx + dz * dz + 16);
    n[i] = dx / length;
    n[i + 1] = 4 / length;
    n[i + 2] = dz / length;
    const material = materialAt(t, cell);
    const tone = !t.bare[cell] ? GRASS
      : material === ROCK ? BANDS[((Math.floor(top / 170) % 4) + 4) % 4]! : LOOSE[material];
    const shade = 0.93 + hash(x, z) * 0.14;
    const mix = this.e.area[cell] ? 0.4 : 0;
    for (let k = 0; k < 3; k++) c[i + k] = tone[k]! * shade * (1 - mix) + PAINT[k]! * mix;
  }

  /** Brocken an einer Grabstelle (Feld), in der Farbe des Materials. */
  spray(cell: number, count: number): void {
    const material = materialAt(this.t, cell);
    const tone = new Color().fromArray(material === ROCK ? BANDS[1] : LOOSE[material]);
    for (let i = 0; i < count; i++) {
      const at = this.nextClod;
      this.nextClod = (at + 1) % CLODS;
      const clod = this.flying[at]!;
      clod.p.set(toWorld(cell % SIZE) + (this.random() - 0.5) * 3, topOf(this.t, cell) / 100 + 0.5, toWorld((cell / SIZE) | 0) + (this.random() - 0.5) * 3);
      clod.v.set((this.random() - 0.5) * 7, 4 + this.random() * 5, (this.random() - 0.5) * 7);
      clod.life = 0.9;
      this.clods.setColorAt(at, tone);
    }
    if (this.clods.instanceColor) this.clods.instanceColor.needsUpdate = true;
  }

  pointAt(x: number, z: number, visible: boolean): void {
    this.ring.visible = visible;
    if (visible) this.ring.position.set(x, heightAt(this.t, x, z) + 0.4, z);
  }

  /** Bewegt Bagger und Brocken; `dt` in Sekunden. */
  animate(dt: number): void {
    const { digger, e, t } = this;
    const x = toWorld(e.x / 100);
    const z = toWorld(e.z / 100);
    const soft = 1 - Math.exp(-dt * 10);
    digger.position.x += (x - digger.position.x) * soft;
    digger.position.z += (z - digger.position.z) * soft;
    const { x: px, z: pz } = digger.position;
    digger.position.y += (heightAt(t, px, pz) - digger.position.y) * soft;
    if (e.target >= 0) {
      const want = Math.atan2(px - toWorld(e.target % SIZE), pz - toWorld((e.target / SIZE) | 0));
      digger.rotation.y += Math.atan2(Math.sin(want - digger.rotation.y), Math.cos(want - digger.rotation.y)) * soft * 0.6;
    }
    const fx = -Math.sin(digger.rotation.y);
    const fz = -Math.cos(digger.rotation.y);
    const pitch = Math.atan2(heightAt(t, px + fx * 3, pz + fz * 3) - heightAt(t, px - fx * 3, pz - fz * 3), 6);
    digger.rotation.x += (Math.max(-0.6, Math.min(0.6, pitch)) - digger.rotation.x) * soft;
    const swing = e.scoop > 0 ? Math.sin((e.scoop / SCOOP_TICKS) * Math.PI) * 0.55 : 0.25;
    this.arm.rotation.x += (swing - 0.1 - this.arm.rotation.x) * soft;

    let count = 0;
    this.flying.forEach((clod, i) => {
      if (clod.life > 0) {
        clod.life -= dt;
        clod.v.y -= 18 * dt;
        clod.p.addScaledVector(clod.v, dt);
        count = i + 1;
      }
      const size = Math.max(0, Math.min(1, clod.life * 3));
      this.clods.setMatrixAt(i, this.matrix.makeScale(size, size, size).setPosition(clod.p));
    });
    this.clods.count = count;
    if (count) this.clods.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    delete this.t.onChange;
    for (const thing of this.things) thing.dispose();
  }
}
