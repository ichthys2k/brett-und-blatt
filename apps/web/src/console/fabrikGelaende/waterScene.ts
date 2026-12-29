/*
 * Wasser auf einem Bauplatz (#2577, D6): die Quelle, die Gräben mit fließendem oder trockenem Bett und die Wasserräder, die sich
 * drehen, solange Wasser kommt. Alles folgt aus dem Bau (`flow` rechnet der Kern), nichts wird gespeichert.
 */
import { BUILDING, neighbour, type BuildingNode } from '@brett-und-blatt/fabrik';
import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry, TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isWheel, type Hill } from '@brett-und-blatt/fabrik-gelaende/hill';

const MAX_ARMS = 4_000;
/** Halbmesser der Räder in Metern. */
const RADIUS = 0.95;

/** Ein Stück Bett von der Feldmitte zur Seite +x, je Richtung gedreht. */
function arm(width: number): BufferGeometry {
  return new PlaneGeometry(0.5 + width / 2, width).rotateX(-Math.PI / 2).translate(0.25 - width / 4, 0, 0);
}

/** Wasser mit Streifen, die mit `aWay` nach außen (1) oder innen (-1) laufen; 0 ist trocken. */
function waterMaterial(clock: { value: number }): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  material.customProgramCacheKey = () => 'hill-water';
  material.onBeforeCompile = (s) => {
    s.uniforms.uClock = clock;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aWay;\nvarying float vWay;\nvarying vec2 vArm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = aWay;\nvArm = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uClock;\nvarying float vWay;\nvarying vec2 vArm;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vWay == 0.0) diffuseColor.rgb = vec3(0.30, 0.20, 0.11) * (1.0 - 0.45 * step(0.9, fract(vArm.x * 3.1 + vArm.y * 4.3)));
        else diffuseColor.rgb = vec3(0.05, 0.27, 0.62) + 0.35 * smoothstep(0.55, 1.0, sin((vArm.x * vWay * 2.0 - uClock * 1.6) * 6.2832));`);
  };
  return material;
}

/** Schaufelrad in der x-y-Ebene, dreht sich um z. */
function wheelGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [new TorusGeometry(RADIUS, 0.06, 5, 16).translate(0, 0, 0.16), new TorusGeometry(RADIUS, 0.06, 5, 16).translate(0, 0, -0.16), new CylinderGeometry(0.12, 0.12, 0.55, 8).rotateX(Math.PI / 2)];
  for (let i = 0; i < 8; i++) {
    const turn = (i / 8) * Math.PI * 2;
    parts.push(new BoxGeometry(RADIUS, 0.08, 0.08).translate(RADIUS / 2, 0, 0).rotateZ(turn), new BoxGeometry(0.3, 0.07, 0.46).translate(RADIUS + 0.05, 0, 0).rotateZ(turn));
  }
  return mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
}

export class WaterScene {
  readonly root = new Group();
  private readonly clock = { value: 0 };
  private readonly trash: { dispose(): void }[] = [];
  private readonly bed: InstancedMesh;
  private readonly water: InstancedMesh;
  private readonly way = new InstancedBufferAttribute(new Float32Array(MAX_ARMS), 1);
  private readonly spring = new Group();
  private readonly wheels = new Group();
  private readonly wheelForm = this.keep(wheelGeometry());
  private readonly wood = this.keep(new MeshLambertMaterial({ color: '#8a5f3a' }));
  private readonly stone = this.keep(new MeshLambertMaterial({ color: '#a9a398' }));
  private readonly roof = this.keep(new MeshLambertMaterial({ color: '#b04a32' }));
  private readonly post = this.keep(new BoxGeometry(0.16, 1.05, 0.16).translate(0, 0.52, 0));
  private readonly hut = this.keep(new BoxGeometry(1.7, 0.9, 0.8).translate(0, 0.45, 0));
  private readonly lid = this.keep(new CylinderGeometry(0.02, 0.62, 1.8, 4).rotateZ(Math.PI / 2).scale(1, 0.8, 1));

  constructor(private readonly hill: Hill) {
    this.bed = this.keep(new InstancedMesh(this.keep(arm(0.92)), this.keep(new MeshLambertMaterial({ color: '#4a3220' })), MAX_ARMS));
    const form = this.keep(arm(0.66));
    form.setAttribute('aWay', this.way);
    this.water = this.keep(new InstancedMesh(form, this.keep(waterMaterial(this.clock)), MAX_ARMS));
    for (const mesh of [this.bed, this.water]) {
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
    }
    const ring = new Mesh(this.keep(new TorusGeometry(0.55, 0.18, 6, 12).rotateX(Math.PI / 2).translate(0, 0.16, 0)), this.stone);
    const pool = this.keep(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0.2, 0));
    pool.setAttribute('aWay', new Float32BufferAttribute([1, 1, 1, 1], 1));
    const eye = new Mesh(pool, this.water.material);
    const stone = new Mesh(this.keep(new BoxGeometry(0.5, 1.6, 0.5).translate(0, 0.8, -0.65)), this.stone);
    this.spring.add(ring, eye, stone);
    this.root.add(this.bed, this.water, this.spring, this.wheels);
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.trash.push(thing);
    return thing;
  }

  setBuild(): void {
    const { site, intake, area: { side } } = this.hill;
    const at = (cell: number): [number, number, number] => [(cell % side) + 0.5, (site.heights?.[cell] ?? 0) / 100, Math.floor(cell / side) + 0.5];
    const channel = (cell: number): BuildingNode | null => {
      const b = cell < 0 ? undefined : site.buildings.get(site.owner[cell]!);
      return b?.type.id === BUILDING.channel ? b : null;
    };
    /** Verbundenes Wasser in Richtung `dir`, auch unter einer Bahn hindurch. */
    const linked = (cell: number, dir: number): number => {
      let next = neighbour(cell, dir, site.width, site.height);
      if (next >= 0 && !site.owner[next] && site.lanes[next * 2]) next = neighbour(next, dir, site.width, site.height);
      return next >= 0 && (next === intake || channel(next)) ? next : -1;
    };
    // Wie weit ein Feld von der Quelle weg ist, gibt die Richtung der Streifen.
    const far = new Map<number, number>(intake === null ? [] : [[intake, 0]]);
    for (const [cell, d] of far) for (let dir = 0; dir < 4; dir++) {
      const next = linked(cell, dir);
      if (next >= 0 && !far.has(next)) far.set(next, d + 1);
    }
    const matrix = new Matrix4();
    let n = 0;
    const lay = (cell: number, dir: number, way: number): void => {
      if (n >= MAX_ARMS) return;
      const [x, y, z] = at(cell);
      matrix.makeRotationY((-dir * Math.PI) / 2);
      // Die Richtungen des Kerns: 0 ist +x, dann im Uhrzeigersinn.
      this.bed.setMatrixAt(n, matrix.setPosition(x, y + 0.04, z));
      this.water.setMatrixAt(n, matrix.setPosition(x, y + 0.07, z));
      this.way.setX(n++, way);
    };
    this.wheels.clear();
    for (const b of site.buildings.values()) {
      if (isWheel(b)) this.addWheel(b, (cell, dir) => linked(cell, dir));
      if (b.type.id !== BUILDING.channel) continue;
      let arms = 0;
      for (let dir = 0; dir < 4; dir++) {
        const next = linked(b.at, dir);
        if (next < 0) continue;
        arms++;
        lay(b.at, dir, b.flow === 0 ? 0 : (far.get(next) ?? Infinity) < (far.get(b.at) ?? Infinity) ? -1 : 1);
      }
      // Ein einzelnes Stück ohne Nachbarn.
      if (arms === 0) lay(b.at, 0, b.flow === 0 ? 0 : 1);
    }
    for (const mesh of [this.bed, this.water]) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.way.needsUpdate = true;
    this.spring.visible = intake !== null;
    if (intake !== null) this.spring.position.set(...at(intake));
  }

  /** Das Rad steht an der Seite zum Wasser, dahinter ein kleines Mühlenhaus. */
  private addWheel(b: BuildingNode, linked: (cell: number, dir: number) => number): void {
    const { site, area: { side } } = this.hill;
    const cells = [0, 1, side, side + 1].map((d) => b.at + d);
    const dir = [0, 1, 2, 3].find((d) => cells.some((cell) => linked(cell, d) >= 0)) ?? 1;
    const mill = new Group();
    mill.position.set((b.at % side) + 1, (site.heights?.[b.at] ?? 0) / 100, Math.floor(b.at / side) + 1);
    // Lokal zeigt +z zum Wasser.
    mill.rotation.y = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][dir]!;
    const wheel = new Mesh(this.wheelForm, this.wood);
    wheel.position.set(0, 1.05, 0.72);
    wheel.userData.spins = b.flow > 0;
    const posts = [-0.55, 0.55].map((x) => new Mesh(this.post, this.stone));
    posts.forEach((p, i) => p.position.set(i ? 0.2 : -0.2, 0, 0.32));
    const house = new Mesh(this.hut, this.stone);
    house.position.set(0, 0, -0.45);
    const top = new Mesh(this.lid, this.roof);
    top.position.set(0, 1.25, -0.45);
    mill.add(wheel, house, top, ...posts);
    this.wheels.add(mill);
  }

  /** Einmal je Bild; `still` hält Wasser und Räder an. */
  show(tick: number, still: boolean): void {
    if (still) return;
    this.clock.value = (tick % 200) / 20;
    for (const mill of this.wheels.children) {
      const wheel = mill.children[0]!;
      if (wheel.userData.spins) wheel.rotation.z = -(tick % 2000) * 0.06283;
    }
  }

  dispose(): void {
    for (const thing of this.trash) thing.dispose();
  }
}
