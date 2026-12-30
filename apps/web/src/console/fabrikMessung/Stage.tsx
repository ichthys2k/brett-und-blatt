/*
 * Einfacher 3D-Prüfstand (K4): ein voller Werkort schräg von oben. Bahnen, Gebäude und Waren sind instanziert, die
 * Landschaft ist ein schlichtes Gelände mit rund 40.000 Dreiecken. Die Fabrik rechnet dabei in echtem Tempo mit.
 */
import { TICKS_PER_SECOND, advanceFactory, laneDir, laneTier, warePosition, type BuildingKind, type Factory, type Site } from '@brett-und-blatt/fabrik';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshLambertMaterial,
  PerspectiveCamera, PlaneGeometry,
} from 'three';
import { frameStats, type FrameStats } from './measure';

const SETTLE_MS = 1000;
const MEASURE_MS = 5000;
/** Auf sehr langsamen Geräten wird länger gemessen, bis genug Bilder da sind. */
const MIN_FRAMES = 20;
const LIMIT_MS = 30_000;
const PITCH = (52 * Math.PI) / 180;
const FOV = 45;

export interface StageProps {
  factory: Factory;
  edit?: (() => void) | undefined;
  landscape: boolean;
  wareLimit: number;
  dpr: number;
  onDone: (stats: FrameStats) => void;
}

const HOUSE_COLORS: Record<BuildingKind, string> = { machine: '#b4532a', router: '#d8b13a', sorter: '#8a5fb8', store: '#7a6a55', yard: '#35618f', target: '#2f8a57', wheel: '#6b4424', shaft: '#8a6a40', drive: '#6b4424', rod: '#8a6a40', channel: '#4b8fb8', pond: '#4b8fb8', tip: '#8a6446', fence: '#a9743f', scoop: '#8a6446' };
const WARE_COLORS = ['#e8c34a', '#4aa3e8', '#8a5a2b', '#c07850', '#d8d0c0', '#f2f2f2', '#dfe8ee', '#b83a4b'].map((c) => new Color(c));

/** Flaches Bahnstück mit Pfeil nach Osten. */
function beltGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  const p = [-0.5, 0, -0.35, -0.5, 0, 0.35, 0.5, 0, 0.35, 0.5, 0, -0.35, -0.15, 0.01, -0.2, -0.15, 0.01, 0.2, 0.25, 0.01, 0];
  const color = [...Array.from({ length: 4 }, () => [0.32, 0.33, 0.36]), ...Array.from({ length: 3 }, () => [0.75, 0.76, 0.8])].flat();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6]);
  g.computeVertexNormals();
  return g;
}

/** Gelände rund um den Werkort: 141 × 141 Felder, also 39.762 Dreiecke, unter der Baufläche eben. */
function landscapeGeometry(width: number, depth: number): BufferGeometry {
  const size = Math.max(width, depth) * 4;
  const g = new PlaneGeometry(size, size, 141, 141).rotateX(-Math.PI / 2);
  const position = g.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const color = new Color();
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const outside = Math.max(Math.abs(x) - width / 2, Math.abs(z) - depth / 2, 0);
    const hill = (Math.sin(x * 0.07) + Math.cos(z * 0.05) + Math.sin((x + z) * 0.021) * 2 + 3) * 2.2;
    const height = hill * Math.min(1, outside / 30);
    position.setY(i, height - 0.15);
    color.set('#5f8f4e').lerp(new Color('#b7a878'), Math.min(1, height / 18));
    color.toArray(colors, i * 3);
  }
  g.setAttribute('color', new BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

/** Alle Gegenstände eines Werkorts als wenige instanzierte Netze. */
class SiteScene {
  readonly root = new Group();
  private readonly belts: InstancedMesh[];
  private readonly houses: InstancedMesh[] = [];
  private readonly roofs: InstancedMesh;
  private readonly wares: InstancedMesh;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly matrix = new Matrix4();

  constructor(private readonly site: Site, landscape: boolean, private readonly wareLimit: number) {
    const { width, height } = site;
    const keep = <T extends { dispose(): void }>(thing: T): T => {
      this.disposables.push(thing);
      return thing;
    };
    const lambert = (color: string) => keep(new MeshLambertMaterial({ color }));
    const painted = keep(new MeshLambertMaterial({ vertexColors: true }));
    const instanced = (geometry: BufferGeometry, material: MeshLambertMaterial, count: number) => {
      const mesh = keep(new InstancedMesh(geometry, material, count));
      mesh.frustumCulled = false;
      mesh.count = 0;
      this.root.add(mesh);
      return mesh;
    };
    const belt = keep(beltGeometry());
    this.belts = [instanced(belt, painted, width * height * 2), instanced(belt, keep(new MeshLambertMaterial({ vertexColors: true, color: '#ffb060' })), width * height * 2)];
    // Umbauten setzen Gebäude dazu, darum gleich Platz für alle Felder.
    const box = keep(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
    for (const kind of Object.keys(HOUSE_COLORS) as BuildingKind[]) {
      const mesh = instanced(box, lambert(HOUSE_COLORS[kind]), Math.ceil((width * height) / (kind === 'router' || kind === 'sorter' ? 1 : 4)));
      mesh.userData.kind = kind;
      this.houses.push(mesh);
    }
    this.roofs = instanced(keep(new ConeGeometry(0.72, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0)), lambert('#6e3b2c'), (width * height) / 4);
    this.wares = instanced(keep(new BoxGeometry(0.4, 0.3, 0.4)), lambert('#ffffff'), wareLimit);
    this.wares.instanceMatrix.setUsage(DynamicDrawUsage);
    for (let i = 0; i < wareLimit; i++) this.wares.setColorAt(i, WARE_COLORS[0]!);

    const ground = keep(new PlaneGeometry(width, height).rotateX(-Math.PI / 2).translate(0, -0.05, 0));
    this.root.add(new InstancedMesh(ground, lambert('#8fae6b'), 1));
    if (landscape) {
      const land = new InstancedMesh(keep(landscapeGeometry(width, height)), painted, 1);
      this.root.add(land);
    }
    this.build();
  }

  private x(cell: number): number {
    return (cell % this.site.width) + 0.5 - this.site.width / 2;
  }

  private z(cell: number): number {
    return Math.floor(cell / this.site.width) + 0.5 - this.site.height / 2;
  }

  /** Bahnen und Gebäude neu setzen, nach jedem Umbau. */
  build(): void {
    const { site, matrix } = this;
    for (const mesh of this.belts) mesh.count = 0;
    site.lanes.forEach((value, lane) => {
      if (!value) return;
      const mesh = this.belts[laneTier(value) - 1]!;
      const cell = lane >> 1;
      matrix.makeRotationY((-laneDir(value) * Math.PI) / 2).setPosition(this.x(cell), lane & 1 ? 0.45 : 0.02, this.z(cell));
      mesh.setMatrixAt(mesh.count++, matrix);
    });
    for (const mesh of this.houses) mesh.count = 0;
    this.roofs.count = 0;
    for (const b of site.buildings.values()) {
      const { kind, width, height } = b.type;
      const mesh = this.houses.find((m) => m.userData.kind === kind)!;
      const x = this.x(b.at) + (width - 1) / 2;
      const z = this.z(b.at) + (height - 1) / 2;
      const tall = kind === 'router' || kind === 'sorter' ? 0.35 : 1;
      matrix.makeScale(width * 0.86, tall, height * 0.86).setPosition(x, 0, z);
      mesh.setMatrixAt(mesh.count++, matrix);
      if (kind === 'machine' || kind === 'yard') {
        matrix.makeScale(width * 0.9, 0.8, height * 0.9).setPosition(x, tall, z);
        this.roofs.setMatrixAt(this.roofs.count++, matrix);
      }
    }
    for (const mesh of [...this.belts, ...this.houses, this.roofs]) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Waren zum Zeitpunkt `time` (Takte, auch zwischen zwei Takten). */
  moveWares(time: number): void {
    const { matrix, wares } = this;
    let n = 0;
    for (const strand of this.site.strands.values()) {
      for (let j = 0; j < strand.count && n < this.wareLimit; j++) {
        const along = warePosition(strand, j, time);
        const i = Math.floor(along);
        const from = strand.lanes[i]!;
        const to = strand.lanes[i + 1] ?? from;
        const part = along - i;
        matrix.makeTranslation(
          this.x(from >> 1) * (1 - part) + this.x(to >> 1) * part,
          (from & 1 ? 0.65 : 0.22),
          this.z(from >> 1) * (1 - part) + this.z(to >> 1) * part,
        );
        wares.setMatrixAt(n, matrix);
        wares.setColorAt(n, WARE_COLORS[strand.ware[(strand.head + j) % strand.lanes.length]! % WARE_COLORS.length]!);
        n++;
      }
    }
    wares.count = n;
    wares.instanceMatrix.needsUpdate = true;
    if (wares.instanceColor) wares.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    for (const thing of this.disposables) thing.dispose();
  }
}

function Scene({ factory, edit, landscape, wareLimit, onDone }: Omit<StageProps, 'dpr'>) {
  const site = factory.sites[0]!;
  const scene = useMemo(() => new SiteScene(site, landscape, wareLimit), [site, landscape, wareLimit]);
  useEffect(() => () => scene.dispose(), [scene]);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const run = useRef({ start: 0, last: 0, tick: site.tick, edited: 0, times: [] as number[], calls: 0, triangles: 0, done: false });

  useFrame(({ gl }) => {
    const r = run.current;
    const now = performance.now();
    if (!r.start) {
      r.start = now;
      r.last = now;
    }
    const passed = now - r.start;
    const dt = now - r.last;
    r.last = now;
    // Echtes Tempo, aber höchstens eine Spielsekunde je Bild, sonst schaukelt sich ein langsames Gerät auf.
    r.tick += Math.min(TICKS_PER_SECOND, (dt / 1000) * TICKS_PER_SECOND);
    if (edit && passed - r.edited >= 1000) {
      r.edited = passed;
      edit();
      scene.build();
    }
    advanceFactory(factory, Math.floor(r.tick));
    scene.moveWares(Math.max(site.tick, r.tick));

    // Ganzer Werkort im Bild, leicht schwenkend.
    const half = Math.tan((FOV * Math.PI) / 360);
    const dist = 1.08 * Math.max(site.width / 2 / (half * (size.width / size.height)), ((site.height / 2) * Math.sin(PITCH)) / half) + site.height / 4;
    const pan = Math.sin(passed / 1500) * site.width * 0.03;
    camera.position.set(pan, dist * Math.sin(PITCH), dist * Math.cos(PITCH));
    camera.lookAt(pan, 0, 0);
    camera.far = dist * 4;
    camera.updateProjectionMatrix();

    if (r.done || passed < SETTLE_MS) return;
    // Die Zähler gehören zum zuletzt gezeichneten Bild.
    r.calls = Math.max(r.calls, gl.info.render.calls);
    r.triangles = Math.max(r.triangles, gl.info.render.triangles);
    r.times.push(dt);
    const measured = passed - SETTLE_MS;
    if ((measured >= MEASURE_MS && r.times.length >= MIN_FRAMES) || measured >= LIMIT_MS) {
      r.done = true;
      onDone(frameStats(r.times, r.calls, r.triangles));
    }
  });

  return (
    <>
      <color attach="background" args={['#bcd4e6']} />
      <hemisphereLight args={['#ffffff', '#55664a', 1.6]} />
      <directionalLight position={[30, 60, 20]} intensity={1.4} />
      <primitive object={scene.root} />
    </>
  );
}

export default function Stage({ dpr, ...props }: StageProps) {
  return (
    <Canvas dpr={dpr} camera={{ fov: FOV, near: 1, far: 2000 }} gl={{ antialias: true, powerPreference: 'high-performance' }}>
      <Scene {...props} />
    </Canvas>
  );
}
