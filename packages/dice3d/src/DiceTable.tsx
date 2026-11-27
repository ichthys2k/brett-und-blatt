import { useEffect, useRef, type CSSProperties } from 'react';
import {
  AmbientLight,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { layoutDice, poseAt, THROW_MS, throwDone, type DieThrow } from './motion';
import { diceSet, type DiceSet, type DiceSetId } from './sets';
import { buildDieShape, restHeight, restingQuaternion, type DieFaces, type DieShape } from './shapes';
import { feltTexture, labelTexture, surfaceTexture } from './textures';

/*
 * Würfeltisch in 3D (#811): echte Körper für W2 bis W20 und Prozentwürfel auf einem Filztisch. Das Ergebnis kommt
 * von außen (fair ausgelost), der Tisch zeigt nur den Wurf und landet genau darauf. Gezeichnet wird nur, solange sich
 * etwas bewegt – danach steht das Bild, der Akku wird geschont.
 */

export interface TableDie {
  sides: number;
  /** Wert 1 … sides (bei Prozentwürfeln der Wert des W10: 10 = „00“ bzw. „0“). */
  value: number;
  faces?: DieFaces;
  /** Gehalten: bleibt beim Wurf liegen, Ring in Akzentfarbe. */
  held?: boolean;
  /** Fällt weg (z. B. Nachteil): blass. */
  dim?: boolean;
  /** Natürliche 20 bzw. 1: Leuchten in Gold bzw. Rot nach dem Landen. */
  crit?: 'hit' | 'miss' | null;
}

export interface DiceTableProps {
  dice: readonly TableDie[];
  /** Wechselt dieser Wert, rollen alle nicht gehaltenen Würfel neu herein. */
  rollKey: number;
  setId?: DiceSetId;
  /** Ohne Flug: Würfel liegen sofort (prefers-reduced-motion). */
  calm?: boolean;
  felt?: string;
  accent?: string;
  /** Antippen eines Würfels (Index in `dice`). */
  onDieTap?: (index: number) => void;
  /** Wischen über den Tisch: neu würfeln. */
  onFlick?: () => void;
  /** Wird nach dem Landen aufgerufen (für Klang und Ansage). */
  onSettled?: () => void;
  className?: string;
  style?: CSSProperties;
}

interface DieObject {
  sides: number;
  faces: DieFaces;
  shape: DieShape;
  group: Group;
  body: Mesh;
  bodyMat: MeshPhysicalMaterial;
  ring: Mesh;
  dynamicLabel: Mesh | null;
  setId: DiceSetId;
  spot: Vector3;
  throw: DieThrow | null;
  crit: TableDie['crit'];
  critStart: number;
}

const shapeCache = new Map<string, DieShape>();
const shapeOf = (sides: number, faces: DieFaces) => {
  const key = `${sides}|${faces}`;
  let s = shapeCache.get(key);
  if (!s) shapeCache.set(key, (s = buildDieShape(sides, faces)));
  return s;
};

const labelMats = new Map<string, MeshStandardMaterial>();
function labelMaterial(tex: Texture, set: DiceSet): MeshStandardMaterial {
  const key = `${tex.uuid}|${set.id}`;
  let m = labelMats.get(key);
  if (!m) {
    m = new MeshStandardMaterial({ map: tex, transparent: true, roughness: Math.min(0.6, set.roughness + 0.1), metalness: set.metalness * 0.5, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    labelMats.set(key, m);
  }
  return m;
}

const PLANE = new PlaneGeometry(1, 1);

function buildDie(sides: number, faces: DieFaces, set: DiceSet, accent: string): DieObject {
  const shape = shapeOf(sides, faces);
  const surface = surfaceTexture(set);
  const bodyMat = new MeshPhysicalMaterial({
    color: surface ? '#ffffff' : set.color,
    map: surface,
    roughness: set.roughness,
    metalness: set.metalness,
    clearcoat: set.clearcoat,
    clearcoatRoughness: 0.4,
    transparent: set.opacity < 1,
    opacity: set.opacity,
    flatShading: true,
  });
  const body = new Mesh(shape.geometry, bodyMat);
  body.castShadow = true;
  const group = new Group();
  group.add(body);
  let dynamicLabel: Mesh | null = null;
  const basis = new Matrix4();
  for (const spot of shape.labels) {
    const mesh = new Mesh(PLANE, labelMaterial(labelTexture(spot.text, spot.style, set), set));
    const x = new Vector3().crossVectors(spot.up, spot.normal).normalize();
    basis.makeBasis(x, spot.up, spot.normal);
    mesh.quaternion.setFromRotationMatrix(basis);
    mesh.position.copy(spot.position).addScaledVector(spot.normal, 0.004);
    mesh.scale.setScalar(spot.size);
    body.add(mesh);
    if (spot.dynamic) dynamicLabel = mesh;
  }
  const ring = new Mesh(new RingGeometry(shape.radius * 1.02, shape.radius * 1.18, 48), new MeshStandardMaterial({ color: accent, emissive: new Color(accent), emissiveIntensity: 0.5, transparent: true, opacity: 0.9 }));
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  return { sides, faces, shape, group, body, bodyMat, ring, dynamicLabel, setId: set.id, spot: new Vector3(), throw: null, crit: null, critStart: 0 };
}

function disposeDie(d: DieObject) {
  d.bodyMat.dispose();
  d.ring.geometry.dispose();
  (d.ring.material as MeshStandardMaterial).dispose();
}

export default function DiceTable({ dice, rollKey, setId, calm, felt = '#2f5d3a', accent = '#f2c14e', onDieTap, onFlick, onSettled, className = '', style }: DiceTableProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const world = useRef<{
    renderer: WebGLRenderer;
    scene: Scene;
    camera: PerspectiveCamera;
    dice: DieObject[];
    frame: number;
    t0: number;
    kick: () => void;
    fit: () => void;
    width: number;
    depth: number;
  } | null>(null);
  const lastRoll = useRef<number | null>(null);
  const flickFrom = useRef<Vector3 | null>(null);
  const handlers = useRef({ onDieTap, onFlick, onSettled });
  handlers.current = { onDieTap, onFlick, onSettled };

  // Einmal: Renderer, Szene, Licht, Tisch.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    renderer.domElement.setAttribute('aria-hidden', 'true');
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    host.appendChild(renderer.domElement);

    const scene = new Scene();
    scene.background = new Color(felt).multiplyScalar(0.55);
    const pmrem = new PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.35;

    scene.add(new AmbientLight('#ffffff', 0.25));
    scene.add(new HemisphereLight('#fff6e5', '#20301f', 0.55));
    const sun = new DirectionalLight('#fff1d6', 2.1);
    sun.position.set(-4, 11, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -12;
    sun.shadow.camera.right = 12;
    sun.shadow.camera.top = 12;
    sun.shadow.camera.bottom = -12;
    sun.shadow.radius = 4;
    sun.shadow.bias = -0.0008;
    scene.add(sun);

    const table = new Mesh(new CircleGeometry(30, 64), new MeshStandardMaterial({ map: feltTexture(felt), roughness: 0.95 }));
    table.rotation.x = -Math.PI / 2;
    table.receiveShadow = true;
    scene.add(table);

    const camera = new PerspectiveCamera(32, 1, 0.1, 200);
    const w = {
      renderer,
      scene,
      camera,
      dice: [] as DieObject[],
      frame: 0,
      t0: 0,
      width: 2,
      depth: 2,
      kick: () => {},
      fit: () => {},
    };
    const render = () => renderer.render(scene, camera);
    w.fit = () => {
      const rect = host.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const elev = (82 * Math.PI) / 180;
      const half = Math.tan((camera.fov * Math.PI) / 360);
      const halfW = w.width / 2 + 1.1;
      const halfD = w.depth / 2 + 1.1;
      const vertical = halfD * Math.sin(elev) + 1.2;
      const dist = Math.max(vertical / half, halfW / (half * camera.aspect), 7.5);
      camera.position.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist);
      camera.lookAt(0, 0.3, 0);
      camera.updateProjectionMatrix();
      render();
    };
    let settledSent = true;
    const tick = () => {
      const now = performance.now() - w.t0;
      let moving = false;
      for (const d of w.dice) {
        if (d.throw) {
          const pose = poseAt(d.throw, now);
          d.group.position.copy(pose.position);
          d.group.quaternion.copy(pose.quaternion);
          d.ring.position.set(pose.position.x, 0.01, pose.position.z);
          if (throwDone(d.throw, now)) {
            d.throw = null;
            if (d.crit) d.critStart = performance.now();
          } else moving = true;
        }
        if (d.crit && !d.throw) {
          const age = (performance.now() - d.critStart) / 1000;
          const glow = d.crit === 'hit' ? new Color('#ffcc33') : new Color('#ff2a2a');
          d.bodyMat.emissive.copy(glow);
          // Kurz hell aufleuchten, dann leise weiterglimmen.
          d.bodyMat.emissiveIntensity = age < 1.4 ? 0.25 + 0.75 * Math.abs(Math.sin(age * 6)) * (1 - age / 1.4) : 0.22;
          if (age < 1.4) moving = true;
        }
      }
      render();
      if (moving) w.frame = requestAnimationFrame(tick);
      else {
        w.frame = 0;
        if (!settledSent) {
          settledSent = true;
          handlers.current.onSettled?.();
        }
      }
    };
    w.kick = () => {
      settledSent = false;
      if (!w.frame) w.frame = requestAnimationFrame(tick);
    };
    world.current = w;
    const ro = new ResizeObserver(() => w.fit());
    ro.observe(host);
    w.fit();

    // Antippen und Wischen.
    const ray = new Raycaster();
    let down: { x: number; y: number; t: number } | null = null;
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY, t: performance.now() };
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      const dist = Math.hypot(dx, dy);
      const fast = performance.now() - down.t < 700;
      down = null;
      if (dist > 40 && fast) {
        // Der Wurf kommt aus der Gegenrichtung des Wischens herein.
        flickFrom.current = new Vector3(-dx, 0, -dy).normalize();
        handlers.current.onFlick?.();
        return;
      }
      if (dist > 12) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const p = new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(p, camera);
      const hit = ray.intersectObjects(w.dice.map((d) => d.body), false)[0];
      if (!hit) return;
      const idx = w.dice.findIndex((d) => d.body === hit.object);
      if (idx >= 0) handlers.current.onDieTap?.(idx);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(w.frame);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      for (const d of w.dice) disposeDie(d);
      table.geometry.dispose();
      (table.material as MeshStandardMaterial).dispose();
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      world.current = null;
    };
    // Der Tisch wird nur einmal aufgebaut; Filzfarbe gilt ab dem Aufbau.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Würfel anlegen, werfen oder nur Markierungen anpassen.
  useEffect(() => {
    const w = world.current;
    if (!w) return;
    const set = diceSet(setId);
    const rolled = lastRoll.current !== rollKey;
    lastRoll.current = rollKey;

    // Würfel, deren Art oder Set nicht mehr passt, neu bauen.
    const next: DieObject[] = dice.map((spec, i) => {
      const faces = spec.faces ?? 'standard';
      const old = w.dice[i];
      if (old && old.sides === spec.sides && old.faces === faces && old.setId === set.id) return old;
      if (old) {
        w.scene.remove(old.group, old.ring);
        disposeDie(old);
      }
      const d = buildDie(spec.sides, faces, set, accent);
      w.scene.add(d.group, d.ring);
      return d;
    });
    for (const old of w.dice.slice(dice.length)) {
      w.scene.remove(old.group, old.ring);
      disposeDie(old);
    }
    const countChanged = next.length !== w.dice.length || next.some((d, i) => d !== w.dice[i]);
    w.dice = next;

    const host = hostRef.current;
    const aspect = host ? host.clientWidth / Math.max(1, host.clientHeight) : 1.6;
    if (rolled || countChanged) {
      const { spots, width, depth } = layoutDice(next.length, aspect, Math.random);
      w.width = width;
      w.depth = depth;
      w.fit();
      const from = flickFrom.current ?? new Vector3(Math.random() < 0.5 ? -0.8 : 0.8, 0, 1).normalize();
      flickFrom.current = null;
      let order = 0;
      next.forEach((d, i) => {
        const spec = dice[i]!;
        // Gehaltene Würfel bleiben, wo sie liegen (nur beim reinen Neuwurf).
        if (spec.held && rolled && !countChanged && !d.throw) return;
        d.spot.copy(spots[i]!);
        const finalQ = restingQuaternion(d.shape, Math.max(1, Math.min(d.sides, spec.value)), (Math.random() - 0.5) * 0.6, Math.floor(Math.random() * 4));
        const restY = restHeight(d.shape, finalQ);
        if (d.dynamicLabel) d.dynamicLabel.material = labelMaterial(labelTexture(String(spec.value), 'number', set), set);
        d.crit = spec.crit ?? null;
        d.bodyMat.emissiveIntensity = 0;
        if (calm || !rolled) {
          d.throw = null;
          d.group.position.set(d.spot.x, restY, d.spot.z);
          d.group.quaternion.copy(finalQ);
          d.ring.position.set(d.spot.x, 0.01, d.spot.z);
          if (d.crit) d.critStart = performance.now();
          return;
        }
        const start = d.spot.clone().addScaledVector(from, 7 + Math.random() * 2);
        d.throw = {
          from: start,
          to: d.spot.clone(),
          restY,
          radius: d.shape.radius,
          finalQ,
          spinAxis: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
          spinTurns: 2.2 + Math.random() * 1.6,
          delayMs: order++ * 45,
          durationMs: THROW_MS,
        };
      });
      w.t0 = performance.now();
    }
    // Markierungen: gehalten, weggefallen.
    next.forEach((d, i) => {
      const spec = dice[i]!;
      d.ring.visible = !!spec.held;
      const opacity = spec.dim ? 0.38 : set.opacity;
      d.bodyMat.transparent = opacity < 1;
      d.bodyMat.opacity = opacity;
      d.bodyMat.needsUpdate = true;
      if (!rolled && !countChanged && d.crit !== (spec.crit ?? null)) {
        d.crit = spec.crit ?? null;
        if (!d.crit) d.bodyMat.emissiveIntensity = 0;
        else d.critStart = performance.now();
      }
    });
    w.kick();
  }, [dice, rollKey, setId, calm, accent]);

  return <div ref={hostRef} className={`dice3d-table ${className}`.trim()} style={{ position: 'relative', width: '100%', height: 'clamp(220px, 46vh, 420px)', borderRadius: 16, overflow: 'hidden', ...style }} />;
}
