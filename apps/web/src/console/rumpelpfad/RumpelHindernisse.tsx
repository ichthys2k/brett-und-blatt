/*
 * Alles, was sich auf dem Rumpelpfad nach der Serverzeit bewegt: Drehbalken, Klopfer, Bröckelplatten, Gatter und die Pfeile
 * des Förderbands liegen in einem einzigen Instanz-Netz, die Kugeln in einem je Bahn, dazu die Kugeltore und die runden
 * Schatten. Zusammen höchstens fünf Zeichenaufrufe, gleich wie viele Hindernisse und Läufer unterwegs sind.
 */
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';
import { fleckBild } from '@brett-und-blatt/welt3d/stoffe';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  CircleGeometry,
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  MeshToonMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { pfadgrafikAus } from './rumpelStoff';
import { ballRun, ballsAt, roadLaunches, type BallRoad } from './kugelbahn';
import {
  BAND_LENGTH,
  BAND_SPEED,
  BAND_X0,
  RUMPEL_BALL_ROADS,
  RUMPEL_BLOCKS,
  RUMPEL_HALF_WIDTH,
  RUMPEL_PISTONS,
  RUMPEL_SWEEPERS,
  RUMPEL_TILES,
  goneTileIds,
  pistonZ,
  roundAt,
  surfaceAt,
  sweeperAngle,
  tileState,
} from './rumpelCourse';

export interface RumpelUhr {
  nowMs(): number;
  origin(): number;
}

type Punkt = readonly [number, number, number];

function instanced(geometry: BufferGeometry, material: Material, count: number, name: string): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.setColorAt(0, new Color(1, 1, 1));
  mesh.count = 0;
  return mesh;
}

function drop(mesh: InstancedMesh): void {
  mesh.geometry.dispose();
  (mesh.material as Material).dispose();
  mesh.dispose();
}

/** Schreibt Quader der Reihe nach in das Instanz-Netz. */
class Kisten {
  private readonly o = new Object3D();
  private readonly c = new Color();
  private n = 0;
  constructor(private readonly mesh: InstancedMesh) {}

  start(): void {
    this.n = 0;
  }

  add(x: number, y: number, z: number, sx: number, sy: number, sz: number, color: string, rotY = 0, rotZ = 0): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.o.position.set(x, y, z);
    this.o.rotation.set(0, rotY, rotZ);
    this.o.scale.set(sx, sy, sz);
    this.o.updateMatrix();
    this.mesh.setMatrixAt(this.n, this.o.matrix);
    this.mesh.setColorAt(this.n, this.c.set(color));
    this.n += 1;
  }

  end(): void {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Teile je Drehbalken: gestreift, damit man seine Drehung von weitem sieht. */
const BAR_PARTS = 8;
const GATE = RUMPEL_BLOCKS.find((b) => b.id === 'gate-start')!;
const ARROWS = 5;

function zeichneKisten(k: Kisten, now: number, origin: number): void {
  k.start();
  for (const sw of RUMPEL_SWEEPERS) {
    const a = sweeperAngle(sw, now);
    const w = sw.length / BAR_PARTS;
    for (let i = 0; i < BAR_PARTS; i += 1) {
      const d = (i + 0.5) * w - sw.length / 2;
      const outer = Math.abs(i - (BAR_PARTS - 1) / 2);
      k.add(sw.x + Math.cos(a) * d, sw.bottom + sw.height / 2, sw.z + Math.sin(a) * d, w, sw.height, sw.thickness, Math.round(outer) % 2 === 0 ? '#e2503c' : '#fff4dc', -a);
    }
  }
  for (const p of RUMPEL_PISTONS) {
    const z = pistonZ(p, now);
    const [hx, hy, hz] = p.half;
    k.add(p.x, p.y, z, hx * 2, hy * 2, hz * 1.4, p.color);
    // Dicke Puffer vorn und hinten.
    for (const s of [-1, 1]) k.add(p.x, p.y, z + s * hz * 0.85, hx * 2.04, hy * 2.04, hz * 0.3, '#fff4dc');
    // Laufschiene am Boden: zeigt, wo er hinfährt.
    k.add(p.x, p.y - hy + 0.03, 0, 0.5, 0.06, RUMPEL_HALF_WIDTH * 2, '#a8604a');
  }
  for (const t of RUMPEL_TILES) {
    const st = tileState(t, now);
    if (st === 'gone') continue;
    const shake = st === 'warn' ? Math.sin(now / 22 + t.row) * 0.05 : 0;
    k.add(t.center[0] + shake, t.center[1] - (st === 'warn' ? 0.04 : 0), t.center[2], t.size[0], t.size[1], t.size[2], st === 'warn' ? '#e8503a' : t.row % 2 === 0 ? '#f0c27a' : '#e3a863', 0, shake * 0.4);
  }
  // Gatter: bunte Latten, die beim Start nach unten wegfahren.
  const info = roundAt(now, origin);
  const down = info.phase === 'countdown' ? 0 : Math.min(1, info.raceMs / 350);
  if (down < 1 && info.phase !== 'results') {
    const n = 16;
    for (let i = 0; i < n; i += 1)
      k.add(GATE.center[0], GATE.center[1] - down * GATE.size[1], -GATE.size[2] / 2 + (i + 0.5) * (GATE.size[2] / n), 0.4, GATE.size[1] - (i % 2) * 0.5, GATE.size[2] / n - 0.12, i % 2 === 0 ? '#e2503c' : '#fff4dc');
  }
  // Pfeile auf dem Förderband wandern mit seinem Tempo.
  const y = (surfaceAt(BAND_X0 + 1) ?? 0) + 0.02;
  const pitch = BAND_LENGTH / ARROWS;
  const shift = (((now / 1000) * BAND_SPEED) % pitch) + pitch;
  for (let i = 0; i < ARROWS; i += 1) {
    const x = BAND_X0 + ((i * pitch + shift) % BAND_LENGTH);
    if (x > BAND_X0 + BAND_LENGTH - 1.1 || x < BAND_X0 + 0.6) continue;
    for (const z of [-4.5, 0, 4.5]) for (const s of [-1, 1]) k.add(x, y, z + s * 0.5, 1.5, 0.04, 0.35, '#f5d98a', s * -0.75);
  }
  k.end();
}

/** Kugel mit Streifen als Vertexfarben: So sieht man sie rollen, ohne Textur. */
function kugelGeometry(road: BallRoad): BufferGeometry {
  const geo = new SphereGeometry(road.radius, 24, 16).toNonIndexed();
  const pos = geo.attributes.position!;
  const col = new Float32Array(pos.count * 3);
  const [a, b] = [new Color(road.colors[0]), new Color(road.colors[1])];
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const wedge = Math.floor(((Math.atan2(cz, cx) / (Math.PI * 2) + 1) * 6 + 0.001) % 6);
    const c = Math.abs(cy) > road.radius * 0.86 ? b : wedge % 2 === 0 ? a : b;
    for (let k = 0; k < 3; k += 1) col.set([c.r, c.g, c.b], (i + k) * 3);
  }
  geo.setAttribute('color', new BufferAttribute(col, 3));
  return geo;
}

const MAX_BALLS = 16;
/** Kugeln weiter weg liegen im Nebel und werden nicht gerechnet. */
const BALL_VIEW = 150;
const MAX_SHADOWS = 100;

/** Kugeln, Tore und alle übrigen Hindernisse; `schatten` sammelt Fußpunkte der Läufer für die runden Schatten. */
export function RumpelHindernisse({ clock, focusRef, laeufer }: { clock: RumpelUhr; focusRef: RefObject<{ pos: Punkt } | null>; laeufer: () => Iterable<Punkt> }) {
  const teile = useMemo(() => {
    const kisten = instanced(new BoxGeometry(1, 1, 1), new MeshToonMaterial(), 220, 'rmp-hindernisse');
    const kugeln = RUMPEL_BALL_ROADS.map((road) => instanced(kugelGeometry(road), new MeshToonMaterial({ vertexColors: true }), MAX_BALLS, `rmp-${road.id}`));
    const tore = instanced(new CircleGeometry(1, 24), new MeshBasicMaterial(), RUMPEL_BALL_ROADS.reduce((n, r) => n + r.gates.length * 2, 0), 'rmp-tore');
    // Weicher Fleck statt harter Scheibe, dazu ein heller Saum an Kugeln und Hindernissen.
    const neu = !pfadgrafikAus();
    const bild = neu ? fleckBild() : null;
    const schatten = instanced(
      neu ? new PlaneGeometry(2.8, 2.8) : new CircleGeometry(1, 16),
      new MeshBasicMaterial({ color: '#4a3524', alphaMap: bild, transparent: true, opacity: neu ? 0.55 : 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      MAX_SHADOWS,
      'rmp-schatten',
    );
    if (neu) for (const m of [kisten, ...kugeln]) ruesteSaum(m.material as Material);
    return { kisten, kugeln, tore, schatten, bild, schreiber: new Kisten(kisten), rollen: new Map<string, { q: Quaternion; p: Vector3; seen: number }>() };
  }, []);
  useEffect(
    () => () => {
      [teile.kisten, teile.tore, teile.schatten, ...teile.kugeln].forEach(drop);
      teile.bild?.dispose();
    },
    [teile],
  );

  // Alle Würfe schon vor dem ersten Rollen durchrechnen, je Bild einen: sonst ruckelt es, wenn die erste Kugel startet.
  const offen = useMemo(() => RUMPEL_BALL_ROADS.flatMap((road) => roadLaunches(road).map((launch) => ({ road, launch }))), []);

  const hilfe = useMemo(() => ({ m: new Matrix4(), o: new Object3D(), q: new Quaternion(), v: new Vector3(), axis: new Vector3(), s: new Vector3(), n: new Vector3(), flat: new Vector3(0, 0, 1), c: new Color(), c2: new Color(), frame: 0 }), []);

  useFrame(() => {
    const now = clock.nowMs();
    zeichneKisten(teile.schreiber, now, clock.origin());
    const next = offen.pop();
    if (next) ballRun(next.road, next.launch);

    const { m, o, q, v, axis, s, n, flat, c } = hilfe;
    hilfe.frame += 1;
    let shadows = 0;
    const schatten = (x: number, y: number, z: number, r: number) => {
      const ground = surfaceAt(x, z);
      if (ground === null || shadows >= MAX_SHADOWS || y < ground - 0.6) return;
      // Schräg auf den Hang gelegt; mit der Höhe wird er kleiner.
      const dx = (surfaceAt(x + 0.3, z) ?? ground) - (surfaceAt(x - 0.3, z) ?? ground);
      const dz = (surfaceAt(x, z + 0.3) ?? ground) - (surfaceAt(x, z - 0.3) ?? ground);
      n.set(Math.abs(dx) > 0.6 ? 0 : -dx / 0.6, 1, Math.abs(dz) > 0.6 ? 0 : -dz / 0.6).normalize();
      q.setFromUnitVectors(flat, n);
      const size = r * Math.max(0.35, 1 - (y - ground) * 0.12);
      m.compose(v.set(x + n.x * 0.05, ground + 0.05, z + n.z * 0.05), q, s.set(size, size, size));
      teile.schatten.setMatrixAt(shadows, m);
      shadows += 1;
    };

    let tor = 0;
    const [fx] = focusRef.current?.pos ?? [0, 0, 0];
    RUMPEL_BALL_ROADS.forEach((road, i) => {
      const mesh = teile.kugeln[i]!;
      const near = fx > road.palisadeX - BALL_VIEW && fx < road.x1 + BALL_VIEW;
      mesh.visible = near;
      const warn = new Set<number>();
      let count = 0;
      if (near) {
        for (const ball of ballsAt(road, now)) {
          if (ball.ageMs < 0) warn.add(ball.gate);
          if (count >= MAX_BALLS) continue;
          let roll = teile.rollen.get(ball.key);
          if (!roll) teile.rollen.set(ball.key, (roll = { q: new Quaternion(), p: new Vector3(...ball.pos), seen: 0 }));
          v.set(...ball.pos).sub(roll.p);
          const way = Math.hypot(v.x, v.z);
          if (way > 1e-4) {
            axis.set(v.z / way, 0, -v.x / way);
            roll.q.premultiply(q.setFromAxisAngle(axis, way / road.radius));
          }
          roll.p.set(...ball.pos);
          roll.seen = hilfe.frame;
          m.compose(roll.p, roll.q, s.setScalar(Math.max(0.05, ball.scale)));
          mesh.setMatrixAt(count, m);
          count += 1;
          if (ball.ageMs > 0) schatten(ball.pos[0], ball.pos[1] - road.radius, ball.pos[2], road.radius * 0.95);
        }
        // Tor: dunkle Öffnung, darum ein Ring, der vor dem Wurf aufleuchtet.
        const y = road.y1 + 2.4 + road.radius;
        road.gates.forEach((z, g) => {
          const glow = warn.has(g) ? 0.5 + 0.5 * Math.sin(now / 60) : 0;
          for (const ring of [true, false]) {
            o.position.set(road.x1 + 0.4 - (ring ? 0.02 : 0.04), y, z);
            o.rotation.set(0, -Math.PI / 2, 0);
            o.scale.setScalar(road.radius * (ring ? 1.14 + glow * 0.08 : 0.98));
            o.updateMatrix();
            teile.tore.setMatrixAt(tor, o.matrix);
            c.set(ring ? '#fff4dc' : '#4d3f5e');
            if (ring && warn.has(g)) c.set('#ffb52e').lerp(hilfe.c2.set('#ff5a36'), glow);
            teile.tore.setColorAt(tor, c);
            tor += 1;
          }
        });
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    });
    teile.tore.count = tor;
    teile.tore.visible = tor > 0;
    teile.tore.instanceMatrix.needsUpdate = true;
    if (teile.tore.instanceColor) teile.tore.instanceColor.needsUpdate = true;
    if (hilfe.frame % 60 === 0) for (const [key, roll] of teile.rollen) if (hilfe.frame - roll.seen > 60) teile.rollen.delete(key);

    const gone = new Set(goneTileIds(now));
    for (const p of laeufer()) {
      // Über einer fehlenden Platte gibt es keinen Boden für einen Schatten.
      if (p[0] > 45 && p[0] < 67 && RUMPEL_TILES.some((t) => gone.has(t.id) && Math.abs(t.center[0] - p[0]) < 1.65 && Math.abs(t.center[2] - p[2]) < 1.6)) continue;
      schatten(p[0], p[1], p[2], 0.42);
    }
    teile.schatten.count = shadows;
    teile.schatten.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <primitive object={teile.kisten} />
      {teile.kugeln.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
      <primitive object={teile.tore} />
      <primitive object={teile.schatten} />
    </>
  );
}
