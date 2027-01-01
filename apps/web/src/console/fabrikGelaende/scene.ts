/*
 * Die Fabrik am Hang in 3D: Boden aus dem Geländefeld, Bänder, Häuser, Waren und Hinweise als wenige instanzierte Netze. Häuser und
 * Hilfen kommen aus dem Echazwerk; die flachen Teile seiner Szene (Fernbild, Schatten, Zaun) passen nicht an einen Hang.
 */
import { BUILDING, BUILDINGS, isHandover, laneDir, laneTier, levelOf } from '@brett-und-blatt/fabrik';
import { CELL_M } from '@brett-und-blatt/gelaende';
import { TerrainSource, KACHEL, WELT_SEED, baueKachel, seedNumber, withTerrain, zieheAbbauNach, type KachelNetz, type Welt } from '@brett-und-blatt/world-mutschelbach';
import {
  BatchedMesh, BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DynamicDrawUsage, Frustum, Group, InstancedBufferAttribute, InstancedMesh,
  Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Quaternion, Sphere, Vector3, type Material, type Object3D, type PerspectiveCamera, type Texture,
} from 'three';
import { hausGeometrie, warenfarbe } from '../echazwerk/haeuser';
import { FarmScene } from './farmScene';
import { STAU, STUECK, type Bau, type Lauf, type Puls } from '@brett-und-blatt/fabrik-gelaende/echazwerk/protokoll';
import { punktAufStrang, pxJeFeld, stufeFuer, wegDerWare, type Stufe } from '../echazwerk/stufen';
import { bakeLight } from './light';
import { EMPTY, FLOWS, STUCK, beltGeometry, beltMaterial, bendOf, heightOn, rampsOf, type Bend } from './belts';
import { HANG, TAL, type Hill } from '@brett-und-blatt/fabrik-gelaende/hill';
import { lampGeometry, lampHeight, lampMaterial, lampOf } from './lamps';
import { WaterScene } from './waterScene';
import { villageAt } from './village';
import { VillageScene } from './villageScene';
import { ProjectScene } from './projectScene';
import { sitePicture } from './cityChurch';
import { WorkScene, type Spot } from './workScene';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';

const SEED = seedNumber(WELT_SEED);
/** So weit reicht die Landschaft rund um das Gebiet (Meter). */
export const VIEW = 380;
const FINE = 90;
const MAX_GOODS = 3000;

const COLORS = Array.from({ length: 128 }, (_, ware) => new Color(warenfarbe(ware)));

/** Die Böden aus `aufbau.json`. Ohne sie (Handy, „Sparsam“) bleibt der Boden schlicht. */
export interface GroundTextures {
  gras: Texture;
  kalk: Texture;
  lehm: Texture;
  schotter: Texture;
}

/** So viele Meter deckt eine Kachel der Böden. */
const GROUND_M = 4;
const LIMESTONE = 4;

/** Anteil Kalk und Lehm je Eckpunkt: was beim Graben und Ebnen freigelegt ist. Alles andere ist Gras. */
export function groundWeights(positions: ArrayLike<number>, surface: (i: number, j: number) => { material: number; grown?: number } | null): Float32Array {
  const weights = new Float32Array((positions.length / 3) * 2);
  for (let p = 0; p * 3 < positions.length; p++) {
    const top = surface(Math.round(positions[p * 3]! / CELL_M), Math.round(positions[p * 3 + 2]! / CELL_M));
    if (top) weights[p * 2 + (top.material === LIMESTONE ? 0 : 1)] = 1 - (top.grown ?? 0);
  }
  return weights;
}

/**
 * Boden mit Höhenlinien (je Meter eine feine, alle fünf eine kräftige) und leichten Flecken, damit man den Hang lesen kann. Beim Bauen
 * kommt das Raster der Baufelder dazu. Ohne Textur, damit es am Handy nichts kostet. `light` (einfache Geräte): ohne Flecken und ohne
 * Lichtrechnung je Bildpunkt, das Licht steckt dann in den Eckpunktfarben (`bakeLight`).
 */
function groundMaterial(grid: { value: number }, light: boolean, textures?: GroundTextures): MeshLambertMaterial | MeshBasicMaterial {
  const material = light ? new MeshBasicMaterial({ vertexColors: true }) : new MeshLambertMaterial({ vertexColors: true });
  material.customProgramCacheKey = () => (light ? 'hill-light' : textures ? 'hill-textured' : 'hill-plain');
  material.onBeforeCompile = (s) => {
    s.uniforms.uGrid = grid;
    if (textures) {
      // Gras legt nur seine Zeichnung über die Farbe der Landschaft (Wege und Äcker bleiben), Kalk und Lehm bringen ihre Farbe mit.
      Object.assign(s.uniforms, { uGras: { value: textures.gras }, uKalk: { value: textures.kalk }, uLehm: { value: textures.lehm } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aGround;\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = aGround;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vGround;\nuniform sampler2D uGras, uKalk, uLehm;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 tile = vSpot.xz / ${GROUND_M.toFixed(1)};
          diffuseColor.rgb *= mix(1.0, dot(texture2D(uGras, tile).rgb, vec3(0.2126, 0.7152, 0.0722)) / 0.32, 0.6 * clamp(1.0 - vGround.x - vGround.y, 0.0, 1.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uKalk, tile).rgb * 0.82, 0.8 * vGround.x);
          diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(uLehm, tile).rgb * 0.8, 0.55 * vGround.y);`);
    }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSpot;
        uniform float uGrid;
        float spotHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float spotNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(spotHash(i), spotHash(i + vec2(1.0, 0.0)), f.x), mix(spotHash(i + vec2(0.0, 1.0)), spotHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        float ruled(float v, float width) { float w = fwidth(v); return (1.0 - smoothstep(width * w, (width + 1.0) * w, abs(fract(v - 0.5) - 0.5))) * clamp(1.6 - w * 5.0, 0.0, 1.0); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= ${light ? '1.02' : '0.86 + 0.2 * spotNoise(vSpot.xz * 0.35) + 0.12 * spotNoise(vSpot.xz * 1.9)'};
        diffuseColor.rgb *= 1.0 - 0.16 * ruled(vSpot.y, 0.4) - 0.2 * ruled(vSpot.y / 5.0, 0.9);
        vec2 spot;
        ${[HANG, TAL].map(({ corner, side }) => `spot = vSpot.xz - vec2(${corner.x.toFixed(1)}, ${corner.z.toFixed(1)});
        if (spot.x > -0.02 && spot.y > -0.02 && spot.x < ${side.toFixed(1)} && spot.y < ${side.toFixed(1)}) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.75), uGrid * 0.22 * max(ruled(spot.x, 0.2), ruled(spot.y, 0.2)));`).join('\n        ')}`);
  };
  return material;
}

export interface Tile {
  chunk: number;
  strand: number;
  bend: Bend;
  matrix: Matrix4;
  ramp: readonly [number, number, number];
  speed: number;
}

interface GroundTile {
  tx: number;
  tz: number;
  net: KachelNetz;
  base: KachelNetz;
  geometry: BufferGeometry;
  drawn: number;
}

function netGeometry(net: KachelNetz): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(net.positions, 3));
  g.setAttribute('normal', new BufferAttribute(net.normals, 3));
  g.setAttribute('color', new BufferAttribute(net.colors, 3));
  g.setIndex(new BufferAttribute(net.indices, 1));
  return g;
}

/** Eine Schar gleicher Bänder: Form, Lage und Zustand je Exemplar. */
export class BeltSet {
  readonly mesh: InstancedMesh;
  readonly tiles: Tile[] = [];
  private readonly ramp: InstancedBufferAttribute;
  readonly state: InstancedBufferAttribute;
  private readonly speed: InstancedBufferAttribute;

  constructor(bend: Bend, private readonly near: boolean, material: MeshLambertMaterial, most: number) {
    const g = beltGeometry(bend, near);
    this.ramp = new InstancedBufferAttribute(new Float32Array(most * 3), 3);
    this.state = new InstancedBufferAttribute(new Float32Array(most * 4), 4);
    this.speed = new InstancedBufferAttribute(new Float32Array(most), 1);
    g.setAttribute('aRamp', this.ramp);
    g.setAttribute('aState', this.state);
    g.setAttribute('aSpeed', this.speed);
    this.mesh = new InstancedMesh(g, material, most);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  clear(): void {
    this.tiles.length = 0;
  }

  add(tile: Tile): void {
    const n = this.tiles.length;
    this.mesh.setMatrixAt(n, tile.matrix);
    this.ramp.setXYZ(n, ...tile.ramp);
    this.speed.setX(n, this.near ? -tile.speed : tile.speed);
    this.tiles.push(tile);
  }

  upload(): void {
    this.mesh.count = this.tiles.length;
    this.mesh.visible = this.tiles.length > 0;
    for (const a of [this.mesh.instanceMatrix, this.ramp, this.speed]) a.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

export interface Models {
  crane: Object3D;
  hopper: Object3D;
}

/** Die Statuslampen eines Bauplatzes: ein Netz, ein Zeichenaufruf. */
export class LampLayer {
  readonly mesh: Mesh;
  private readonly form;
  private readonly height = { value: 1 };
  private readonly bob = { value: 0 };

  constructor(private readonly hill: Hill) {
    // Jedes Haus mit Lampe ist mindestens 2 × 2 Felder groß.
    this.form = lampGeometry(Math.ceil(hill.area.side ** 2 / 4));
    this.mesh = new Mesh(this.form.geometry, lampMaterial(this.height, this.bob));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** Liest den Zustand der Häuser ab; auf die Grafikkarte geht nur, was sich geändert hat. */
  read(): void {
    const { geometry, lamps } = this.form;
    const { site, area: { side } } = this.hill;
    const list = lamps.array;
    let n = 0;
    let changed = false;
    const put = (i: number, value: number): void => {
      const exact = Math.fround(value);
      if (list[i] === exact) return;
      list[i] = exact;
      changed = true;
    };
    for (const b of site.buildings.values()) {
      const lamp = lampOf(this.hill, b);
      if (lamp === null) continue;
      put(n, (b.at % side) + b.type.width / 2);
      put(n + 1, levelOf(site, b.at, b.type) / 100 + lampHeight(b.type.id));
      put(n + 2, Math.floor(b.at / side) + b.type.height / 2);
      put(n + 3, lamp);
      n += 4;
    }
    geometry.instanceCount = n / 4;
    this.mesh.visible = n > 0;
    if (!changed) return;
    lamps.addUpdateRange(0, n);
    lamps.needsUpdate = true;
  }

  /** Einmal je Bild. `pixels` ist die Höhe des Bilds. */
  show(pixels: number, tick: number, still: boolean): void {
    this.height.value = pixels;
    this.bob.value = still ? 0 : Math.sin(tick / 6) * 0.12;
  }

  dispose(): void {
    this.form.geometry.dispose();
    (this.mesh.material as Material).dispose();
  }
}

/** Ein Stück Linie am Boden: Punkte in Metern der Welt. */
export interface Course {
  points: readonly { x: number; z: number }[];
  ware: number;
}

const MAX_DASHES = 900;

/** Die Linien als Kette kleiner Pfeile in der Farbe ihrer Ware. Mehrere liegen nebeneinander. */
export class LineMarks {
  readonly mesh: InstancedMesh;

  constructor(private readonly works: Works) {
    // Ein flacher Pfeil nach +x, damit man die Richtung der Fahrt sieht.
    const arrow = new ConeGeometry(0.55, 1.4, 3).rotateZ(-Math.PI / 2).scale(1, 0.3, 1);
    this.mesh = new InstancedMesh(arrow, new MeshBasicMaterial(), MAX_DASHES);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, COLORS[0]!);
  }

  set(courses: readonly Course[]): void {
    const { mesh, works } = this;
    const [m, turn, at, size] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(1, 1, 1)];
    const up = new Vector3(0, 1, 0);
    // Weite Linien bekommen weniger Pfeile, damit jede bis zum Ziel zu sehen ist.
    const step = Math.max(1, Math.ceil(courses.reduce((sum, c) => sum + c.points.length, 0) / MAX_DASHES));
    let n = 0;
    courses.forEach(({ points, ware }, line) => {
      const side = (line % 4) * 1.1;
      // An den Enden stehen die Lager, dort bleibt ein Stück frei.
      for (let i = 2; i < points.length - 1 && n < MAX_DASHES; i += step) {
        const [a, b] = [points[i - 1]!, points[i]!];
        const angle = Math.atan2(-(b.z - a.z), b.x - a.x);
        const [x, z] = [(a.x + b.x) / 2 + Math.sin(angle) * side, (a.z + b.z) / 2 + Math.cos(angle) * side];
        mesh.setMatrixAt(n, m.compose(at.set(x, works.heightAt(x, z) + 0.45, z), turn.setFromAxisAngle(up, angle), size));
        mesh.setColorAt(n++, COLORS[ware]!);
      }
    });
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as Material).dispose();
    this.mesh.dispose();
  }
}

/** Die Linien eines Werks, wie sie am Boden verlaufen. */
export function coursesOf(works: Works): Course[] {
  return works.lines().flatMap((l) => (l.from && l.to
    ? [{ points: works.course(l.draft.from, l.draft.to, l.draft.vehicle).samples.map((p) => ({ x: p.x / 100, z: p.z / 100 })), ware: l.route.ware }]
    : []));
}

/** Die Landschaft um beide Plätze samt Gegrabenem, darauf der Verlauf der Linien. */
export class GroundScene {
  readonly root = new Group();
  private readonly trash: { dispose(): void }[] = [];
  private readonly ground: GroundTile[] = [];
  private readonly relief;
  private readonly grid = { value: 0 };
  private readonly lines: LineMarks;

  constructor(private readonly works: Works, welt: Welt, private readonly textures?: GroundTextures, private readonly light = false) {
    const source = new TerrainSource();
    source.set(works.field);
    this.relief = withTerrain(welt.relief, source);
    this.buildGround(welt);
    this.lines = this.keep(new LineMarks(works));
    this.root.add(this.lines.mesh);
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.trash.push(thing);
    return thing;
  }

  // ---------------------------------------------------------------- Boden

  private buildGround(welt: Welt): void {
    const stuff = this.keep(groundMaterial(this.grid, this.light, this.textures));
    const [a, b] = [HANG.region, TAL.region];
    const [x0, z0] = [Math.min(a.tx, b.tx) * KACHEL, Math.min(a.tz, b.tz) * KACHEL];
    const [x1, z1] = [Math.max(a.tx + a.tw, b.tx + b.tw) * KACHEL, Math.max(a.tz + a.th, b.tz + b.th) * KACHEL];
    for (let cx = Math.floor((x0 - VIEW) / KACHEL); cx * KACHEL < x1 + VIEW; cx++) for (let cz = Math.floor((z0 - VIEW) / KACHEL); cz * KACHEL < z1 + VIEW; cz++) {
      const [mx, mz] = [(cx + 0.5) * KACHEL, (cz + 0.5) * KACHEL];
      const away = Math.hypot(Math.max(x0 - mx, 0, mx - x1), Math.max(z0 - mz, 0, mz - z1));
      if (away > VIEW) continue;
      const inside = this.works.field.covers(cx, cz);
      // Zwischen den Plätzen feiner, sonst verschwänden die Linien im groben Boden.
      const between = cx * KACHEL >= x0 && cx * KACHEL < x1 && cz * KACHEL >= z0 && cz * KACHEL < z1;
      const net = baueKachel(this.relief, SEED, cx, cz, inside || between ? 2 : away < FINE ? 8 : 16);
      const geometry = this.keep(netGeometry(net));
      if (this.textures) geometry.setAttribute('aGround', new BufferAttribute(inside ? this.weights(net) : new Float32Array((net.positions.length / 3) * 2), 2));
      if (this.light) geometry.setAttribute('color', new BufferAttribute(bakeLight(net.colors, net.normals), 3));
      const mesh = new Mesh(geometry, stuff);
      // Nach Häusern und Bändern: Was sie verdecken, muss der Boden nicht mehr ausrechnen.
      mesh.renderOrder = 1;
      this.root.add(mesh);
      if (inside) this.ground.push({ tx: cx, tz: cz, net, geometry, base: baueKachel(welt.relief, SEED, cx, cz, 2), drawn: this.works.field.revision(cx, cz) });
    }
  }

  private weights(net: KachelNetz): Float32Array {
    return groundWeights(net.positions, (i, j) => this.works.field.surface(i, j));
  }

  /** Zeigt das Raster der Baufelder, solange ein Werkzeug in der Hand ist. */
  showGrid(on: boolean): void {
    this.grid.value = on ? 1 : 0;
  }

  /** Zieht höchstens eine geänderte Kachel je Bild nach. */
  update(): void {
    for (const tile of this.ground) {
      const now = this.works.field.revision(tile.tx, tile.tz);
      if (now === tile.drawn) continue;
      tile.drawn = now;
      zieheAbbauNach(tile.net, tile.base, this.relief, tile.tx, tile.tz, 2);
      if (this.light) bakeLight(tile.net.colors, tile.net.normals, tile.geometry.getAttribute('color').array as Float32Array);
      for (const name of ['position', 'normal', 'color']) tile.geometry.getAttribute(name).needsUpdate = true;
      if (this.textures) {
        const ground = tile.geometry.getAttribute('aGround') as BufferAttribute;
        ground.array.set(this.weights(tile.net));
        ground.needsUpdate = true;
      }
      return;
    }
  }

    setLines(courses: readonly Course[]): void {
    this.lines.set(courses);
  }

  dispose(): void {
    for (const thing of this.trash) thing.dispose();
  }
}

/** Was auf einem Bauplatz steht und fährt. */
export class AreaScene {
  readonly root = new Group();
  /** Stücke, deren Waren einzeln zu sehen sind. */
  near: ReadonlySet<number> = new Set();
  counts = { near: 0, middle: 0, far: 0, goods: 0, stuck: 0 };

  private readonly trash: { dispose(): void }[] = [];
  /** Baufläche: Ursprung ist ihre Ecke, die Höhen sind die der Welt. */
  private readonly plot = new Group();
  private readonly clock = { value: 0 };
  private readonly side: number;
  private readonly columns: number;
  private readonly beltStuff = this.keep(beltMaterial(this.clock));
  private readonly houseStuff = this.keep(new MeshLambertMaterial({ vertexColors: true }));
  private belts: BeltSet[] = [];
  private houses: BatchedMesh | null = null;
  private houseForm = new Map<number, number>();
  private houseList: { instance: number; type: number; chunk: number }[] = [];
  private readonly water: WaterScene;
  private readonly work: WorkScene;
  private readonly farm: FarmScene;
  private readonly village: VillageScene;
  private readonly project: ProjectScene;
  private readonly bases: InstancedMesh;
  /** Pflöcke rings um jede Halde, damit man auch die leere findet. */
  private readonly pegs: InstancedMesh;
  private readonly goods: InstancedMesh;
  private readonly lamps: LampLayer;
  private readonly quarryParts: InstancedMesh[] = [];
  private bau: Bau | null = null;
  private tiles: Tile[] = [];
  private ramps: Float32Array[] = [];
  private levels: (Stufe | null)[] = [];
  private shown: number[] = [];
  private pulse: Puls | null = null;
  private readonly matrix = new Matrix4();
  private readonly frustum = new Frustum();
  private readonly sphere = new Sphere(new Vector3(), (STUECK * Math.SQRT2) / 2 + 4);
  private readonly at: [number, number, number] = [0, 0, 0];

  constructor(private readonly hill: Hill, models: Models, textures?: Pick<GroundTextures, 'schotter'>, light = false) {
    this.side = hill.area.side;
    this.columns = Math.ceil(this.side / STUECK);
    this.plot.position.set(hill.area.corner.x, 0, hill.area.corner.z);
    this.root.add(this.plot);
    this.water = this.keep(new WaterScene(hill));
    this.plot.add(this.water.root);
    this.work = this.keep(new WorkScene(hill.site, light ? 1 : 3));
    this.plot.add(this.work.root);
    this.farm = this.keep(new FarmScene());
    this.plot.add(this.farm.group);
    this.village = this.keep(new VillageScene(light));
    this.plot.add(this.village.root);
    this.project = this.keep(new ProjectScene(light));
    this.plot.add(this.project.root);

    this.bases = this.instances(this.keep(new BoxGeometry(1, 0.9, 1).translate(0, -0.45, 0)), this.keep(new MeshLambertMaterial(textures ? { map: textures.schotter } : { color: '#b9ad93' })), 600);
    this.pegs = this.instances(this.keep(new BoxGeometry(0.2, 0.9, 0.2).translate(0, 0.45, 0)), this.keep(new MeshLambertMaterial({ color: '#8a3b1d' })), 400);
    this.goods = this.instances(this.keep(new CylinderGeometry(0.15, 0.22, 0.28, 5).translate(0, 0.14, 0)), this.keep(new MeshLambertMaterial({ flatShading: true })), MAX_GOODS);
    this.goods.instanceMatrix.setUsage(DynamicDrawUsage);
    this.goods.setColorAt(0, COLORS[0]!);
    this.goods.instanceColor!.setUsage(DynamicDrawUsage);
    this.lamps = this.keep(new LampLayer(hill));
    this.plot.add(this.lamps.mesh);
    for (const model of [models.crane, models.hopper]) {
      model.traverse((o) => {
        if (o instanceof Mesh) this.quarryParts.push(this.instances(o.geometry as BufferGeometry, o.material as Material, 60));
      });
    }
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.trash.push(thing);
    return thing;
  }

  private instances(form: BufferGeometry, material: Material, most: number): InstancedMesh {
    const mesh = this.keep(new InstancedMesh(form, material, most));
    mesh.frustumCulled = false;
    mesh.count = 0;
    this.plot.add(mesh);
    return mesh;
  }

  // ---------------------------------------------------------------- Bau

  setBuild(bau: Bau): void {
    if (bau === this.bau) return;
    this.bau = bau;
    this.pulse = null;
    const { site } = this.hill;
    const chunkOf = (cell: number): number => Math.floor(Math.floor(cell / this.side) / STUECK) * this.columns + Math.floor((cell % this.side) / STUECK);
    this.ramps = bau.straenge.map((s) => rampsOf(site, s, bau.spuren));
    this.tiles = [];
    bau.straenge.forEach((s, strand) => {
      let into = s.eintritt;
      s.spuren.forEach((lane, i) => {
        const value = bau.spuren[lane]!;
        const out = laneDir(value);
        const cell = lane >> 1;
        const r = this.ramps[strand]!;
        this.tiles.push({
          chunk: chunkOf(cell), strand, bend: bendOf(into, out), ramp: [r[i * 3]!, r[i * 3 + 1]!, r[i * 3 + 2]!], speed: laneTier(value) === 2 ? 0.2 : 0.1,
          matrix: new Matrix4().makeRotationY((-out * Math.PI) / 2).setPosition((cell % this.side) + 0.5, 0, Math.floor(cell / this.side) + 0.5),
        });
        into = out;
      });
    });
    for (const b of this.belts) {
      this.plot.remove(b.mesh);
      b.dispose();
    }
    this.belts = [true, false].flatMap((near) => ([-1, 0, 1] as const).map((bend) => new BeltSet(bend, near, this.beltStuff, Math.max(1, this.tiles.filter((t) => t.bend === bend).length))));
    this.plot.add(...this.belts.map((b) => b.mesh));
    this.buildHouses(bau, chunkOf);
    this.placePegs();
    this.water.setBuild();
    this.levels = new Array<Stufe | null>(this.columns * this.columns).fill(null);
  }

  private placePegs(): void {
    this.pegs.count = 0;
    for (const { x, y, width, height } of this.hill.heaps) {
      for (let dy = 0; dy <= height; dy += CELL_M) for (let dx = 0; dx <= width; dx += CELL_M) {
        if (dx > 0 && dy > 0 && dx < width && dy < height) continue;
        const cm = this.hill.cm((x + dx) / CELL_M, (y + dy) / CELL_M);
        this.pegs.setMatrixAt(this.pegs.count++, this.matrix.makeTranslation(x + dx, cm / 100, y + dy));
      }
    }
    this.pegs.instanceMatrix.needsUpdate = true;
  }

  private buildHouses(bau: Bau, chunkOf: (cell: number) => number): void {
    if (this.houses) {
      this.plot.remove(this.houses);
      this.houses.dispose();
      this.houses = null;
    }
    this.houseList = [];
    this.bases.count = 0;
    for (const part of this.quarryParts) part.count = 0;
    // Steinbruch, Graben und Wasserrad haben eigene Formen.
    // Übergaben zeichnet `bandScene.ts` als Teil ihres Bands.
    const flat = (type: number): boolean => type === BUILDING.fence || type === BUILDING['field-plot'] || isHandover({ id: type });
    const own = (type: number): boolean => type === BUILDING.quarry || type === BUILDING.channel || flat(type) || BUILDINGS[type]!.drive?.source === 'stream';
    const plain = bau.gebaeude.filter((b) => !own(b.type));
    const forms = [...new Set(plain.map((b) => b.type))].flatMap((type) => ([0, 1, 2] as const).map((level) => ({ type, level, form: hausGeometrie(type, level, true) })));
    if (forms.length > 0) {
      const mesh = new BatchedMesh(plain.length, forms.reduce((n, f) => n + f.form.getAttribute('position').count, 0), 0, this.houseStuff);
      mesh.sortObjects = false;
      mesh.frustumCulled = false;
      this.houseForm = new Map(forms.map((f) => [f.type * 3 + f.level, mesh.addGeometry(f.form)]));
      for (const f of forms) f.form.dispose();
      this.houses = mesh;
      this.plot.add(mesh);
    }
    const spots: Spot[] = [];
    for (const b of bau.gebaeude) {
      if (b.type === BUILDING.channel || flat(b.type)) continue;
      const type = BUILDINGS[b.type]!;
      const [x, z] = [(b.at % this.side) + type.width / 2, Math.floor(b.at / this.side) + type.height / 2];
      const y = levelOf(this.hill.site, b.at, type) / 100 + 0.06;
      this.bases.setMatrixAt(this.bases.count++, this.matrix.makeScale(type.width - 0.02, 1, type.height - 0.02).setPosition(x, y, z));
      const yaw = b.type === BUILDING.quarry ? this.placeQuarry(b.id, b.at, x, y, z) : 0;
      spots.push({ id: b.id, type: b.type, x, y, z, yaw });
      if (b.type !== BUILDING.quarry && !own(b.type)) {
        const instance = this.houses!.addInstance(this.houseForm.get(b.type * 3 + 2)!);
        this.houses!.setMatrixAt(instance, this.matrix.makeTranslation(x, y, z));
        this.houseList.push({ instance, type: b.type, chunk: chunkOf(b.at) });
      }
    }
    this.work.set(spots);
    this.farm.set(this.hill.site);
    for (const mesh of [this.bases, ...this.quarryParts]) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Der Tretradkran steht hinten und greift zur Grube, vorn der Holztrichter. Zurück kommt die Richtung zur Grube. */
  private placeQuarry(id: number, at: number, x: number, y: number, z: number): number {
    // Ohne Vorkommen (der ganze Boden ist aus Kalk) steht er irgendwie herum.
    const deposit = this.hill.site.buildings.get(id)?.deposit ?? this.hill.site.deposits.get(1);
    let [px, pz, n] = [0, 0, 0];
    for (const cell of deposit?.area ?? []) {
      const [dx, dz] = [(cell % this.side) + 0.5 - x, Math.floor(cell / this.side) + 0.5 - z];
      if (Math.hypot(dx, dz) > 6) continue;
      [px, pz, n] = [px + dx, pz + dz, n + 1];
    }
    const turn = n > 0 ? Math.atan2(-pz, px) : (at % 4) * (Math.PI / 2);
    const [cx, cz] = [Math.cos(turn), -Math.sin(turn)];
    const [crane, hopper] = [this.quarryParts[0]!, this.quarryParts[1]!];
    const put = (mesh: InstancedMesh, ox: number, oz: number, scale: number, angle: number): void => {
      mesh.setMatrixAt(mesh.count++, this.matrix.compose(new Vector3(x + ox, y, z + oz), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angle), new Vector3(scale, scale, scale)));
    };
    put(crane, cx * 0.45, cz * 0.45, 0.62, turn);
    put(hopper, -cx * 0.68, -cz * 0.68, 0.55, turn - Math.PI / 2);
    return turn;
  }

  // ---------------------------------------------------------------- Bild

  /** Einmal je Bild. `tick` mit Nachkommastellen, `still` hält die Muster an, `low` duckt die Siedlung, solange gebaut wird. */
  show(camera: PerspectiveCamera, pixels: number, tick: number, run: Lauf | null, pulse: Puls | null, most: number, still: boolean, low = false): void {
    if (!this.bau) return;
    // Beide Bandarten wiederholen sich nach 10 Takten; so bleibt die Zahl im Shader klein.
    this.clock.value = still ? 0 : tick % 10;
    if (this.sort(camera, pixels)) this.place();
    if (pulse && pulse !== this.pulse && pulse.fassung === this.bau.fassung) {
      const old = this.pulse;
      this.pulse = pulse;
      if (!old || old.straenge.some((v, i) => v !== pulse.straenge[i])) this.paint();
      this.lamps.read();
      this.village.set(villageAt(this.hill), tick);
      this.project.set(sitePicture(this.hill));
    }
    this.village.update(tick, still, low);
    this.project.update(tick, still);
    this.water.show(tick, still);
    this.work.update(tick, still);
    this.lamps.show(pixels, tick, still);
    this.placeGoods(run, tick, most);
  }

  private sort(camera: PerspectiveCamera, pixels: number): boolean {
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const shown: number[] = [];
    let changed = false;
    this.levels.forEach((before, i) => {
      const [x, z] = [((i % this.columns) + 0.5) * STUECK, (Math.floor(i / this.columns) + 0.5) * STUECK];
      const cell = Math.min(this.side - 1, Math.floor(z)) * this.side + Math.min(this.side - 1, Math.floor(x));
      this.sphere.center.set(this.hill.area.corner.x + x, (this.hill.site.heights?.[cell] ?? 0) / 100, this.hill.area.corner.z + z);
      const away = Math.hypot(
        Math.max(0, Math.abs(camera.position.x - this.sphere.center.x) - STUECK / 2), camera.position.y - this.sphere.center.y,
        Math.max(0, Math.abs(camera.position.z - this.sphere.center.z) - STUECK / 2),
      );
      const level = stufeFuer(pxJeFeld(away, pixels, camera.fov), before);
      if (level !== before) {
        this.levels[i] = level;
        changed = true;
      }
      if (this.frustum.intersectsSphere(this.sphere)) shown.push(i);
    });
    if (shown.length !== this.shown.length || shown.some((s, i) => s !== this.shown[i])) changed = true;
    this.shown = shown;
    return changed;
  }

  private place(): void {
    const shown = new Set(this.shown);
    this.near = new Set(this.shown.filter((s) => this.levels[s] === 0));
    for (const b of this.belts) b.clear();
    for (const tile of this.tiles) if (shown.has(tile.chunk)) this.belts[(this.levels[tile.chunk] === 0 ? 0 : 3) + tile.bend + 1]!.add(tile);
    for (const b of this.belts) b.upload();
    this.paint();
    for (const h of this.houseList) {
      this.houses!.setVisibleAt(h.instance, shown.has(h.chunk));
      this.houses!.setGeometryIdAt(h.instance, this.houseForm.get(h.type * 3 + this.levels[h.chunk]!)!);
    }
    const count = (level: Stufe): number => this.shown.filter((s) => this.levels[s] === level).length;
    this.counts = { ...this.counts, near: count(0), middle: count(1), far: count(2) };
  }

  /** Farbe und Zustand je Band: was vorn auf dem Strang liegt und ob es fließt. */
  private paint(): void {
    for (const set of this.belts) {
      set.tiles.forEach((tile, i) => {
        const value = this.pulse?.straenge[tile.strand] ?? 0;
        const ware = (value & (STAU - 1)) - 1;
        const c = COLORS[Math.max(0, ware)]!;
        set.state.setXYZW(i, c.r, c.g, c.b, ware < 0 ? EMPTY : value & STAU ? STUCK : FLOWS);
      });
      set.state.needsUpdate = true;
    }
    this.counts.stuck = this.pulse?.straenge.reduce((n, v) => n + (v & STAU ? 1 : 0), 0) ?? 0;
  }

  private placeGoods(run: Lauf | null, tick: number, most: number): void {
    const { goods, bau, at, matrix } = this;
    let n = 0;
    if (run && bau && this.near.size > 0 && run.fassung === bau.fassung) {
      const since = tick - run.takt;
      const limit = Math.min(MAX_GOODS, most);
      const { zeilen } = run;
      for (let i = 0; i < zeilen.length && n < limit;) {
        const strand = zeilen[i]!;
        const s = bau.straenge[strand]!;
        const count = zeilen[i + 1]!;
        const left = zeilen[i + 2]! + since;
        i += 3;
        for (let j = 0; j < count && n < limit; j++) {
          const value = zeilen[i + j]!;
          const way = wegDerWare(s.spuren.length, s.taktJeFeld, j, Math.floor(value / 256) + since, left);
          punktAufStrang(s, bau.spuren, this.side, way, at);
          // Ein langer Strang reicht in Stücke hinein, die Punkte statt Waren zeigen.
          if (!this.near.has(Math.floor(at[2] / STUECK) * this.columns + Math.floor(at[0] / STUECK))) continue;
          goods.setMatrixAt(n, matrix.makeTranslation(at[0], heightOn(this.ramps[strand]!, way), at[2]));
          goods.setColorAt(n, COLORS[value % 256]!);
          n++;
        }
        i += count;
      }
    }
    goods.count = n;
    goods.visible = n > 0;
    this.counts.goods = n;
    if (n === 0) return;
    for (const [a, each] of [[goods.instanceMatrix, 16], [goods.instanceColor!, 3]] as const) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * each);
      a.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const b of this.belts) b.dispose();
    this.houses?.dispose();
    for (const thing of this.trash) thing.dispose();
  }
}

