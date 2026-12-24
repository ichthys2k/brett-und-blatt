/*
 * Bild der Strecke aus Kenney-Teilen: feste Blöcke und Zierde (zusammengefasst), Plattformen, Räder, Schaukeln, Federn,
 * Fahnen, Ziel, Sterne, Förderbänder und Kugeln. Die Kamera-Strahlen treffen ein unsichtbares, sparsames Netz aus den
 * Kollisionskörpern (`ObstacleProxy`), nicht die vielen Dreiecke der Modelle.
 */
import { KenneyMerged } from '@brett-und-blatt/kenney3d';
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  type Group,
  type Object3D,
} from 'three';
import { buildCourseStaticColliders, buildRampTrimesh, type GipfelCourseSpec, type GipfelPendulumSpec, type GipfelRampSpec, type GipfelWheelSpec } from '../courses';
import { buildSpiral, type SpiralSpec } from '../gelaende';
import { boxTiles, coursePlacements, isDeck } from '../kenneykleid';
import { BALL_WARN_MS, ballRun, ballsAt, type BallTrack } from '../kugeln';
import { pendulumAngle } from '../muehlental';
import type { Erlebnis } from './erlebnis';

type TimeSource = () => number;

/** Sonst unsichtbare Quader und Netze für Kamera-Abstand und Bodenkreis. */
export function ObstacleProxy({ course, loading }: { course: GipfelCourseSpec; loading: boolean }) {
  const geometry = useMemo(() => {
    const pos: number[] = [];
    const index: number[] = [];
    const m = new Matrix4();
    const v = new Vector3();
    const box = new BoxGeometry(1, 1, 1);
    const bridges = new Set(course.bridges.map((b) => b.id));
    for (const c of buildCourseStaticColliders(course)) {
      // Unsichtbare Ränder und geschlossene Brücken halten die Kamera nicht auf.
      if (bridges.has(c.id) || /-rand-/.test(c.id)) continue;
      const base = pos.length / 3;
      if (c.kind === 'cuboid') {
        m.makeRotationY(c.yaw ?? 0).setPosition(c.position[0], c.position[1], c.position[2]);
        const p = box.getAttribute('position');
        for (let i = 0; i < p.count; i += 1) {
          v.fromBufferAttribute(p, i).multiply({ x: c.half[0] * 2, y: c.half[1] * 2, z: c.half[2] * 2 }).applyMatrix4(m);
          pos.push(v.x, v.y, v.z);
        }
        for (const i of box.getIndex()!.array) index.push(base + i);
      } else if (c.kind === 'trimesh') {
        pos.push(...c.vertices);
        for (const i of c.indices) index.push(base + i);
      }
    }
    box.dispose();
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(Float32Array.from(pos), 3));
    geo.setIndex(index);
    return geo;
  }, [course]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    // Bis die Kenney-Teile geladen sind, zeigt dasselbe Netz schlicht den Weg.
    <mesh geometry={geometry} visible={loading} name="gpf-hindernisse">
      <meshLambertMaterial color={course.spiral ? '#e3ecf2' : '#7fb069'} flatShading />
    </mesh>
  );
}

/** Steile Rutschen als glatte Fläche (flache Decks zeichnet das Kenney-Kleid). */
function SlideMesh({ ramp }: { ramp: GipfelRampSpec }) {
  const geometry = useMemo(() => {
    const data = buildRampTrimesh(ramp);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(data.vertices, 3));
    geo.setIndex(new BufferAttribute(data.indices, 1));
    const flat = geo.toNonIndexed();
    geo.dispose();
    flat.computeVertexNormals();
    return flat;
  }, [ramp]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} name={ramp.id}>
      <meshLambertMaterial color={ramp.color} />
    </mesh>
  );
}

/** Der Berg des Gipfelsturms: Wiese am Fuß, Schnee oben, Fels an den Wänden, heller Weg. */
function SpiralMesh({ spec }: { spec: SpiralSpec }) {
  const geometry = useMemo(() => {
    const { vertices, indices } = buildSpiral(spec);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(vertices, 3));
    geo.setIndex(new BufferAttribute(indices, 1));
    const flat = geo.toNonIndexed();
    geo.dispose();
    flat.computeVertexNormals();
    const p = flat.getAttribute('position');
    const n = flat.getAttribute('normal');
    const col = new Float32Array(p.count * 3);
    const c = new Color();
    const tones = { path: new Color('#dccfae'), pathSnow: new Color('#f3f8fc'), rock: new Color('#8d8a90'), rockHigh: new Color('#a7b3c2'), cap: new Color('#eef4f9') };
    for (let i = 0; i < p.count; i += 1) {
      // Je Dreieck ein Ton (Höhe der ersten Ecke), das passt zum Baukasten-Look.
      const y = p.getY(i - (i % 3));
      const t = Math.min(1, Math.max(0, (y - 3) / 8));
      if (n.getY(i) > 0.8) c.copy(tones.path).lerp(tones.pathSnow, t);
      else {
        // Die obere Hälfte jeder Felswand trägt eine Schneekappe.
        const level = (y / spec.pitch) % 1;
        const angle = (((Math.atan2(p.getZ(i - (i % 3)), p.getX(i - (i % 3))) / (Math.PI * 2)) % 1) + 1) % 1;
        const up = (((level - angle) % 1) + 1) % 1;
        c.copy(tones.rock).lerp(tones.rockHigh, t);
        if (up > 0.42 && up < 0.98) c.lerp(tones.cap, 0.8);
      }
      c.multiplyScalar(1 + ((Math.floor(i / 3) * 7) % 5) * 0.035 - 0.07);
      col.set([c.r, c.g, c.b], i * 3);
    }
    flat.setAttribute('color', new BufferAttribute(col, 3));
    return flat;
  }, [spec]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} name="gpf-berg">
      <meshLambertMaterial vertexColors side={DoubleSide} />
    </mesh>
  );
}

export function FesteStrecke({ course, detail, onReady }: { course: GipfelCourseSpec; detail: boolean; onReady: () => void }) {
  const placements = useMemo(() => coursePlacements(course), [course]);
  return (
    <>
      <KenneyMerged placements={placements} cellSize={48} detail={detail} onReady={onReady} />
      {(course.ramps ?? []).filter((r) => !isDeck(r)).map((r) => (
        <SlideMesh key={r.id} ramp={r} />
      ))}
      {course.spiral && <SpiralMesh spec={course.spiral} />}
      <Bandpfeile course={course} />
    </>
  );
}

/** Ein bewegter Quader aus Kenney-Kacheln, Mitte im Ursprung. */
export function KachelQuader({ size, look }: { size: readonly [number, number, number]; look: 'plattform' | 'tuer' | 'aufzug' | 'bruecke' }) {
  const [w, h, d] = size;
  const placements = useMemo(() => boxTiles(look, [w, h, d]), [look, w, h, d]);
  return <KenneyMerged placements={placements} cellSize={400} />;
}

/** Laufende Pfeile auf Förderbändern. */
function Bandpfeile({ course }: { course: GipfelCourseSpec }) {
  const belts = useMemo(() => {
    const out: { id: string; at: [number, number, number]; w: number; d: number; tilt: number; speed: number }[] = [];
    for (const b of course.blocks) {
      const v = b.surface?.conveyor;
      if (v) out.push({ id: b.id, at: [b.center[0], b.center[1] + b.size[1] / 2 + 0.03, b.center[2]], w: b.size[0], d: b.size[2], tilt: 0, speed: v[0] });
    }
    for (const r of course.ramps ?? []) {
      const v = r.surface?.conveyor;
      if (v) out.push({ id: r.id, at: [(r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2 + 0.07, (r.z0 + r.z1) / 2], w: r.x1 - r.x0, d: r.z1 - r.z0, tilt: Math.atan2(r.y1 - r.y0, r.x1 - r.x0), speed: v[0] });
    }
    return out;
  }, [course]);
  return belts.map((b) => <Pfeilband key={b.id} {...b} />);
}

function Pfeilband({ at, w, d, tilt, speed }: { at: [number, number, number]; w: number; d: number; tilt: number; speed: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.strokeStyle = '#ffd34d';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(44, 26);
      ctx.lineTo(84, 64);
      ctx.lineTo(44, 102);
      ctx.stroke();
    }
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.wrapS = RepeatWrapping;
    t.repeat.set((Math.sign(speed) || 1) * Math.max(1, Math.round(w / 1.8)), 1);
    return t;
  }, [w, speed]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame((_, dt) => {
    texture.offset.x = (texture.offset.x - (Math.abs(speed) * Math.min(dt, 0.1)) / 1.8) % 1;
  });
  return (
    <group position={at} rotation={[0, 0, tilt]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, Math.min(d, 1.8)]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  );
}

const SPRING: readonly KenneyPlacement[] = [{ kit: 'platformer-kit', model: 'spring', pos: [0, 0, 0], scale: 1.75 }];
const FLAG_GOAL: readonly KenneyPlacement[] = [
  { kit: 'platformer-kit', model: 'flag', pos: [-1.35, 0, 0], scale: 2.9 },
  { kit: 'platformer-kit', model: 'flag', pos: [1.35, 0, 0], scale: 2.9 },
  { kit: 'platformer-kit', model: 'stones', pos: [0, 0, 0], scale: [3.2, 1.4, 2.4] },
];
const STAR: readonly KenneyPlacement[] = [{ kit: 'platformer-kit', model: 'star', pos: [0, -0.36, 0], scale: 2 }];
const STAR_GOAL: readonly KenneyPlacement[] = [{ kit: 'platformer-kit', model: 'star', pos: [0, -0.6, 0], scale: 3.4 }];

/** Sprungfeder, die beim Auslösen kurz zusammen- und hochschnellt. */
export function Feder({ id, pos, erlebnis }: { id: string; pos: readonly [number, number, number]; erlebnis: Erlebnis }) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const t = (performance.now() - (erlebnis.springs.get(id) ?? -1e9)) / 1000;
    const sy = t < 0.9 ? 1 + Math.sin(t * 26) * 0.75 * Math.exp(-t * 6) : 1;
    g.scale.set(1 / Math.sqrt(Math.max(0.4, sy)), sy, 1 / Math.sqrt(Math.max(0.4, sy)));
  });
  return (
    <group ref={ref} position={[pos[0], pos[1], pos[2]]}>
      <KenneyMerged placements={SPRING} cellSize={400} />
    </group>
  );
}

/** Fahnen der Kontrollpunkte: grau und klein, nach dem Erreichen farbig und groß. */
export function Fahnen({ course, active }: { course: GipfelCourseSpec; active: readonly string[] }) {
  const [waiting, done] = useMemo(() => {
    const flags = (on: boolean): KenneyPlacement[] =>
      course.checkpoints
        .filter((c) => active.includes(c.id) === on)
        .map((c) => ({ kit: 'platformer-kit', model: 'flag', pos: [c.pos[0], c.pos[1], c.pos[2] - 0.5], scale: on ? 2.3 : 1.6, ...(on ? {} : { farbe: [176, 180, 186] as const }) }));
    return [flags(false), flags(true)];
  }, [course, active]);
  return (
    <>
      {waiting.length > 0 && <KenneyMerged placements={waiting} cellSize={400} />}
      {done.length > 0 && <KenneyMerged placements={done} cellSize={400} />}
    </>
  );
}

/** Ziel: zwei große Fahnen auf Trittsteinen, darüber dreht sich ein großer Stern. */
export function Ziel({ pos }: { pos: readonly [number, number, number] }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    g.rotation.y = clock.elapsedTime * 1.4;
    g.position.y = 2.9 + Math.sin(clock.elapsedTime * 2) * 0.12;
  });
  return (
    <group position={[pos[0], pos[1], pos[2]]}>
      <KenneyMerged placements={FLAG_GOAL} cellSize={400} />
      <group ref={ref}>
        <KenneyMerged placements={STAR_GOAL} cellSize={400} />
      </group>
    </group>
  );
}

export function SternBild() {
  return <KenneyMerged placements={STAR} cellSize={400} />;
}

/** Mühlrad hinter seinen Gondeln; der Winkel folgt der ersten Gondel, also genau der Physik. */
export function Rad({ wheel, platformRefs, foot }: { wheel: GipfelWheelSpec; platformRefs: RefObject<Map<string, Object3D>>; foot: number }) {
  const ref = useRef<Group>(null);
  const { radius } = wheel;
  const wheelParts = useMemo<KenneyPlacement[]>(() => [{ kit: 'fantasy-town-kit', model: 'watermill', pos: [0, 0, 0], rotY: 90, scale: [0.9, (radius + 0.5) / 0.9, (radius + 0.5) / 0.9] }], [radius]);
  const post = useMemo(() => boxTiles('tuer', [0.8, wheel.center[1] - foot, 0.7]), [wheel, foot]);
  useFrame(() => {
    const first = platformRefs.current.get(`${wheel.id}-gondel-1`);
    if (first && ref.current) ref.current.rotation.z = Math.atan2(first.position.y - wheel.center[1], first.position.x - wheel.center[0]);
  });
  return (
    <group position={[wheel.center[0], wheel.center[1], wheel.center[2] - 1.95]}>
      <group ref={ref}>
        <KenneyMerged placements={wheelParts} cellSize={400} />
      </group>
      <group position={[0, -(wheel.center[1] - foot) / 2, -0.85]}>
        <KenneyMerged placements={post} cellSize={400} />
      </group>
    </group>
  );
}

/** Seile und Galgen einer Schaukel. */
export function Schaukel({ pendulum, platformRefs, foot }: { pendulum: GipfelPendulumSpec; platformRefs: RefObject<Map<string, Object3D>>; foot: number }) {
  const ref = useRef<Group>(null);
  const { pivot, length } = pendulum;
  const high = pivot[1] - foot + 0.4;
  const frame = useMemo(() => {
    const post = boxTiles('tuer', [0.7, high, 0.7]).map((p) => ({ ...p, pos: [p.pos[0], p.pos[1] + foot + high / 2, p.pos[2] - 2.6] as const }));
    const beam = boxTiles('tuer', [0.5, 0.5, 4.4]).map((p) => ({ ...p, pos: [p.pos[0], p.pos[1] + pivot[1] + 0.25, p.pos[2] - 0.7] as const }));
    return [...post, ...beam];
  }, [high, foot, pivot]);
  useFrame(() => {
    const plat = platformRefs.current.get(pendulum.id);
    if (plat && ref.current) ref.current.rotation.z = Math.atan2(plat.position.x - pivot[0], pivot[1] - plat.position.y);
  });
  return (
    <>
      <group position={[pivot[0], 0, 0]}>
        <KenneyMerged placements={frame} cellSize={400} />
      </group>
      <group ref={ref} position={[pivot[0], pivot[1], pivot[2]]} rotation={[0, 0, pendulumAngle(pendulum, 0)]}>
        {[-1.1, 1.1].map((z) => (
          <mesh key={z} position={[0, -length / 2, z]}>
            <cylinderGeometry args={[0.05, 0.05, length, 6]} />
            <meshLambertMaterial color="#c9a36a" />
          </mesh>
        ))}
      </group>
    </>
  );
}

const MAX_BALLS = 24;

/** Rollende Kugeln aller Bahnen eines Kurses als ein Instanznetz; meldet die Nähe für den Rollklang. */
export function Kugeln({ tracks, clock, focusRef, onNear }: { tracks: readonly BallTrack[]; clock: RefObject<TimeSource>; focusRef: RefObject<{ pos: readonly number[] }>; onNear: (distance: number) => void }) {
  const snow = tracks[0]!.look === 'schnee';
  const mesh = useMemo(() => {
    const geo = new IcosahedronGeometry(1, snow ? 1 : 2);
    const p = geo.getAttribute('position');
    const col = new Float32Array(p.count * 3);
    const c = new Color();
    for (let i = 0; i < p.count; i += 3) {
      // Je Dreieck ein Ton: Schneekugeln leicht gescheckt, Holzkugeln mit bunten Reifen – so sieht man sie rollen.
      const mid = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
      if (snow) c.set((i / 3) % 4 === 0 ? '#c9dcea' : '#fbfdff');
      else c.set(Math.abs(mid) < 0.22 ? '#fff3d6' : mid > 0 ? '#e4553f' : '#f0a531');
      for (let k = 0; k < 3; k += 1) col.set([c.r, c.g, c.b], (i + k) * 3);
    }
    geo.setAttribute('color', new BufferAttribute(col, 3));
    const m = new InstancedMesh(geo, new MeshLambertMaterial({ vertexColors: true, flatShading: snow }), MAX_BALLS);
    m.name = 'gpf-kugeln';
    m.frustumCulled = false;
    m.count = 0;
    return m;
  }, [snow]);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as MeshLambertMaterial).dispose();
      mesh.dispose();
    },
    [mesh],
  );
  const spin = useRef(new Map<string, Quaternion>());
  const tmp = useMemo(() => ({ m: new Matrix4(), q: new Quaternion(), axis: new Vector3(), p: new Vector3(), s: new Vector3() }), []);
  // Würfe einen je Bild vorrechnen, damit der erste nicht ruckelt.
  const queue = useRef<[BallTrack, number][]>([]);
  useEffect(() => {
    queue.current = tracks.flatMap((t) => t.launches.map((_, i): [BallTrack, number] => [t, i]));
  }, [tracks]);
  useFrame((_, rawDt) => {
    const job = queue.current.shift();
    if (job) {
      ballRun(...job);
      return;
    }
    const dt = Math.min(rawDt, 0.1);
    const live = tracks.flatMap((track) => ballsAt(track, clock.current()).map((ball) => ({ ball, r: track.radius }))).slice(0, MAX_BALLS);
    const keep = new Set<string>();
    live.forEach(({ ball, r }, i) => {
      keep.add(ball.key);
      let q = spin.current.get(ball.key);
      if (!q) spin.current.set(ball.key, (q = new Quaternion()));
      const v = Math.hypot(ball.vel[0], ball.vel[2]);
      if (v > 0.05) {
        tmp.axis.set(ball.vel[2] / v, 0, -ball.vel[0] / v);
        q.premultiply(tmp.q.setFromAxisAngle(tmp.axis, (v * dt) / r));
      }
      const size = r * ball.scale;
      const wobble = ball.ageMs < 0 ? Math.sin((ball.ageMs / BALL_WARN_MS) * 40) * 0.06 : 0;
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p.set(ball.pos[0] + wobble, ball.pos[1], ball.pos[2]), q, tmp.s.setScalar(size)));
    });
    for (const key of spin.current.keys()) if (!keep.has(key)) spin.current.delete(key);
    mesh.count = live.length;
    mesh.instanceMatrix.needsUpdate = true;
    const [x, y, z] = focusRef.current.pos as [number, number, number];
    let nearest = Infinity;
    for (const { ball } of live) if (ball.ageMs > 0) nearest = Math.min(nearest, Math.hypot(ball.pos[0] - x, ball.pos[1] - y, ball.pos[2] - z));
    onNear(nearest);
  });
  return <primitive object={mesh} />;
}
