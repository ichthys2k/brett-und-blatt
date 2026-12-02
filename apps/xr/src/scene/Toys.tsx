/**
 * Spielsachen zum freien Spielen (VR-Taverne T10, #917): Darstellung. `StillToys` zeigt sie ohne
 * Physik (Antippen wirft sie und lädt dazu die Physik), `ToyBodies` als Körper in der Physik-Welt
 * und `HandBodies` als unsichtbare Kugeln an den Händen, damit man sie in der Brille anschubsen kann.
 * Seit #1121 sehen alle im Raum dieselben Würfe: Wer wirft, rechnet und sendet; bei den anderen
 * folgt das Spielzeug als „kinematischer“ Körper, bis es liegt (`toy-sync.ts`).
 */
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { BallCollider, CuboidCollider, CylinderCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BoxGeometry, CanvasTexture, LatheGeometry, MeshStandardMaterial, Quaternion, SRGBColorSpace, Vector2, type Material } from 'three';
import { hands } from '../knock';
import { play } from '../sound';
import { TOYS, TOY_SIZE, toyRestCenter, toyStore, tossVelocity, type Toy } from '../toys';
import { FOLLOW_TIMEOUT_MS, MAX_THROW_MS, PUSH_SPEED, SEND_EVERY_MS, followStep, toySync, type Quat } from '../toy-sync';
import type { Vec3 } from '../world';

/** Körperarten von Rapier (ohne das Paket hier zu laden, es liegt im nachgeladenen Teil). */
const DYNAMIC = 0;
const KINEMATIC = 2;

/** Ruhelage: zuletzt bekannte Lage aus dem Abgleich, sonst der Platz. */
function restPose(toy: Toy): { p: Vec3; q: Quat } {
  return toySync.rest.get(toy.id) ?? { p: toyRestCenter(toy), q: [0, Math.sin(toy.yaw / 2), 0, Math.cos(toy.yaw / 2)] };
}

/** Augen je Fläche in der Reihenfolge von BoxGeometry: +x, −x, +y, −y, +z, −z (wie `dieTop`). */
const DIE_FACES = [1, 6, 2, 5, 3, 4];
const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [
    [0.27, 0.27],
    [0.73, 0.73],
  ],
  3: [
    [0.25, 0.25],
    [0.5, 0.5],
    [0.75, 0.75],
  ],
  4: [
    [0.27, 0.27],
    [0.73, 0.27],
    [0.27, 0.73],
    [0.73, 0.73],
  ],
  5: [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.5, 0.5],
    [0.25, 0.75],
    [0.75, 0.75],
  ],
  6: [
    [0.27, 0.22],
    [0.73, 0.22],
    [0.27, 0.5],
    [0.73, 0.5],
    [0.27, 0.78],
    [0.73, 0.78],
  ],
};

let shared: { die: Material[]; dieGeo: BoxGeometry; pawnGeo: LatheGeometry; cardGeo: BoxGeometry; pawn: Map<string, Material>; card: Map<string, Material[]> } | null = null;

/** Geometrien und Materialien einmal anlegen (alle Spielsachen teilen sie). */
function assets() {
  if (shared) return shared;
  const face = (n: number): Material => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f3e7c9';
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = n === 1 ? '#a3221a' : '#2b1d14';
    for (const [x, y] of PIPS[n]!) {
      ctx.beginPath();
      ctx.arc(x * 64, y * 64, n === 1 ? 9 : 6, 0, Math.PI * 2);
      ctx.fill();
    }
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return new MeshStandardMaterial({ map, roughness: 0.5 });
  };
  const h = TOY_SIZE.kegelHoehe;
  const r = TOY_SIZE.kegelRadius;
  // Spielkegel: breiter Fuß, schmaler Hals, Kugelkopf (Umriss von unten nach oben, Mitte bei halber Höhe).
  const outline = [
    [0, 0],
    [r, 0],
    [r, h * 0.08],
    [r * 0.55, h * 0.45],
    [r * 0.4, h * 0.62],
    [r * 0.62, h * 0.72],
    [r * 0.6, h * 0.86],
    [r * 0.35, h * 0.97],
    [0, h],
  ].map(([x, y]) => new Vector2(x!, y! - h / 2));
  const [cw, ct, cl] = TOY_SIZE.karte;
  shared = {
    die: DIE_FACES.map(face),
    dieGeo: new BoxGeometry(TOY_SIZE.wuerfel, TOY_SIZE.wuerfel, TOY_SIZE.wuerfel),
    pawnGeo: new LatheGeometry(outline, 14),
    cardGeo: new BoxGeometry(cw, ct, cl),
    pawn: new Map(),
    card: new Map(),
  };
  return shared;
}

function pawnMaterial(color: string): Material {
  const a = assets();
  let m = a.pawn.get(color);
  if (!m) a.pawn.set(color, (m = new MeshStandardMaterial({ color, roughness: 0.45 })));
  return m;
}

function cardMaterials(color: string): Material[] {
  const a = assets();
  let m = a.card.get(color);
  if (!m) {
    const edge = new MeshStandardMaterial({ color: '#efe6d2', roughness: 0.8 });
    const back = new MeshStandardMaterial({ color, roughness: 0.7 });
    // Rücken oben, Vorderseite (hell) unten: Werte gibt es keine, es sind nur Spielsachen.
    m = [edge, edge, back, edge, edge, edge];
    a.card.set(color, m);
  }
  return m;
}

/** Das Bild eines Spielzeugs (ohne Lage). */
function ToyMesh({ toy, onClick }: { toy: Toy; onClick?: (e: ThreeEvent<MouseEvent>) => void }) {
  const a = assets();
  const name = toy.kind === 'wuerfel' ? 'Würfel' : toy.kind === 'kegel' ? 'Spielkegel' : 'Karte';
  if (toy.kind === 'wuerfel') return <mesh geometry={a.dieGeo} material={a.die} onClick={onClick} name={name} />;
  if (toy.kind === 'kegel') return <mesh geometry={a.pawnGeo} material={pawnMaterial(toy.color)} onClick={onClick} name={name} />;
  return <mesh geometry={a.cardGeo} material={cardMaterials(toy.color)} onClick={onClick} name={name} />;
}

const useLive = () => useSyncExternalStore((fn) => toyStore.subscribe(fn), () => toyStore.live);

/** Spielsachen ohne Physik: still an ihrem Platz; Antippen wirft (und lädt die Physik). */
export function StillToys() {
  const live = useLive();
  if (live) return null;
  return (
    <group name="spielsachen">
      {TOYS.map((toy) => (
        <group key={toy.id} position={restPose(toy).p} quaternion={restPose(toy).q}>
          <ToyMesh
            toy={toy}
            onClick={(e) => {
              e.stopPropagation();
              toyStore.toss(toy.id);
            }}
          />
        </group>
      ))}
    </group>
  );
}

let lastSound = 0;

function ToyBody({ toy }: { toy: Toy }) {
  const rb = useRef<RapierRigidBody>(null);
  const [seenTidy, setSeenTidy] = useState(toyStore.tidyRequest);
  const sync = useRef({ sentAt: 0, since: 0, calmSince: 0, kinematic: false });
  const [start] = useState(() => restPose(toy));
  const throwNow = () => {
    const n = toyStore.tosses.get(toy.id);
    const body = rb.current;
    if (n === undefined || !body) return;
    const v = tossVelocity(toy.kind, n);
    // Ich werfe: ab jetzt rechnet dieses Gerät und sendet die Lage (#1121).
    toySync.claim(toy.id);
    sync.current.since = performance.now();
    sync.current.calmSince = 0;
    body.setBodyType(DYNAMIC as never, true);
    body.wakeUp();
    body.setLinvel({ x: v.linear[0], y: v.linear[1], z: v.linear[2] }, true);
    body.setAngvel({ x: v.angular[0], y: v.angular[1], z: v.angular[2] }, true);
    toyStore.done(toy.id);
  };
  // Würfe, die vor dem Laden der Physik angetippt wurden, und neue Würfe.
  useEffect(() => {
    throwNow();
    return toyStore.subscribe(throwNow);
  });
  const setKinematic = (body: RapierRigidBody, on: boolean) => {
    if (sync.current.kinematic === on) return;
    sync.current.kinematic = on;
    body.setBodyType((on ? KINEMATIC : DYNAMIC) as never, true);
    if (!on) {
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  };
  useFrame((_, dt) => {
    const body = rb.current;
    if (!body) return;
    if (toyStore.tidyRequest !== seenTidy) {
      // Aufräumen: zurück an den Platz, ruhig (auch, wenn es gerade jemand anderem folgte).
      setKinematic(body, false);
      const [x, y, z] = toyRestCenter(toy);
      body.setTranslation({ x, y, z }, true);
      body.setRotation({ x: 0, y: Math.sin(toy.yaw / 2), z: 0, w: Math.cos(toy.yaw / 2) }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      setSeenTidy(toyStore.tidyRequest);
      return;
    }
    const now = performance.now();
    const seenP = body.translation();
    const seenQ = body.rotation();
    const seen = toySync.seen.get(toy.id);
    if (seen) {
      seen.p[0] = seenP.x; seen.p[1] = seenP.y; seen.p[2] = seenP.z;
      seen.q[0] = seenQ.x; seen.q[1] = seenQ.y; seen.q[2] = seenQ.z; seen.q[3] = seenQ.w;
    } else toySync.seen.set(toy.id, { p: [seenP.x, seenP.y, seenP.z], q: [seenQ.x, seenQ.y, seenQ.z, seenQ.w] });
    const follow = toySync.follow.get(toy.id);
    if (follow) {
      // Jemand anderes rechnet: nur folgen.
      setKinematic(body, true);
      const at = body.translation();
      const k = followStep(dt);
      const target = { x: at.x + (follow.p[0] - at.x) * k, y: at.y + (follow.p[1] - at.y) * k, z: at.z + (follow.p[2] - at.z) * k };
      const r = body.rotation();
      const q = new Quaternion(r.x, r.y, r.z, r.w).slerp(new Quaternion(...follow.q), k);
      const close = Math.hypot(follow.p[0] - target.x, follow.p[1] - target.y, follow.p[2] - target.z) < 0.002;
      if (follow.rest && close) {
        // Liegt: genau auf die gemeldete Lage, dann wieder der eigenen Physik übergeben.
        body.setTranslation({ x: follow.p[0], y: follow.p[1], z: follow.p[2] }, true);
        body.setRotation({ x: follow.q[0], y: follow.q[1], z: follow.q[2], w: follow.q[3] }, true);
        setKinematic(body, false);
        // Schlafen legen, damit die eigene Physik es nicht doch noch ein Stück weiterrollt (bis jemand es anstößt).
        body.sleep();
        toySync.release(toy.id);
        return;
      }
      body.setNextKinematicTranslation(target);
      body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
      // Der Werfende schweigt (Verbindung weg): Es bleibt, wo es gerade ist.
      if (!follow.rest && Date.now() - follow.at > FOLLOW_TIMEOUT_MS) {
        setKinematic(body, false);
        toySync.release(toy.id);
      }
      return;
    }
    setKinematic(body, false);
    const v = body.linvel();
    const speed = Math.hypot(v.x, v.y, v.z);
    if (!toySync.isMine(toy.id)) {
      // Liegt bei niemandem: Wer es hier anschubst (Hände in der Brille), rechnet ab jetzt.
      if (body.isSleeping() || speed < PUSH_SPEED || toySync.owner.has(toy.id)) return;
      toySync.claim(toy.id);
      sync.current.since = now;
      sync.current.calmSince = 0;
    }
    const w = body.angvel();
    const calm = body.isSleeping() || (speed < 0.05 && Math.hypot(w.x, w.y, w.z) < 0.5);
    if (!calm) sync.current.calmSince = 0;
    else if (sync.current.calmSince === 0) sync.current.calmSince = now;
    const rest = (calm && now - sync.current.calmSince > 500) || now - sync.current.since > MAX_THROW_MS;
    if (!rest && now - sync.current.sentAt < SEND_EVERY_MS) return;
    sync.current.sentAt = now;
    const p = body.translation();
    const r = body.rotation();
    toySync.report({ id: toy.id, p: [p.x, p.y, p.z], q: [r.x, r.y, r.z, r.w], rest });
    if (rest) {
      // Hier wie bei den anderen genau an dieser Stelle liegen lassen (sonst rollt es hier noch weiter).
      body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      body.setAngvel({ x: 0, y: 0, z: 0 }, false);
      body.sleep();
    }
  });
  const half = toy.kind === 'wuerfel' ? TOY_SIZE.wuerfel / 2 : 0;
  return (
    <RigidBody
      ref={rb}
      position={start.p}
      quaternion={start.q}
      colliders={false}
      restitution={toy.kind === 'karte' ? 0.05 : 0.3}
      friction={toy.kind === 'karte' ? 0.9 : 0.6}
      linearDamping={toy.kind === 'karte' ? 2 : 0.15}
      angularDamping={toy.kind === 'karte' ? 2 : 0.3}
      ccd
      onCollisionEnter={({ target }) => {
        const now = performance.now();
        const v = target.rigidBody?.linvel();
        if (!v || now - lastSound < 160 || Math.hypot(v.x, v.y, v.z) < 0.3 || toy.kind === 'karte') return;
        lastSound = now;
        play('stein-fallen');
      }}
    >
      {toy.kind === 'wuerfel' && <CuboidCollider args={[half, half, half]} />}
      {toy.kind === 'kegel' && <CylinderCollider args={[TOY_SIZE.kegelHoehe / 2, TOY_SIZE.kegelRadius]} />}
      {toy.kind === 'karte' && <CuboidCollider args={[TOY_SIZE.karte[0] / 2, TOY_SIZE.karte[1] / 2 + 0.0005, TOY_SIZE.karte[2] / 2]} />}
      <ToyMesh
        toy={toy}
        onClick={(e) => {
          e.stopPropagation();
          toyStore.toss(toy.id);
        }}
      />
    </RigidBody>
  );
}

/** Spielsachen in der Physik-Welt; solange sie da sind, verschwinden die stillen Bilder. */
export function ToyBodies() {
  useEffect(() => {
    toyStore.setLive(true);
    return () => toyStore.setLive(false);
  }, []);
  return (
    <>
      {TOYS.map((toy) => (
        <ToyBody key={toy.id} toy={toy} />
      ))}
    </>
  );
}

const HAND_SLOTS = 4;

/** Unsichtbare Kugeln an den Händen (Brille): Sie schieben Spielsachen und umgeworfene Figuren an. */
export function HandBodies() {
  const refs = useMemo(() => Array.from({ length: HAND_SLOTS }, () => ({ current: null as RapierRigidBody | null })), []);
  useFrame(() => {
    refs.forEach((ref, i) => {
      const body = ref.current;
      if (!body) return;
      const h = hands.points[i];
      // Ohne Hand weit weg parken (unter dem Boden), damit sie nichts berührt.
      body.setNextKinematicTranslation(h ? { x: h.at[0], y: h.at[1], z: h.at[2] } : { x: 0, y: -10 - i, z: 0 });
    });
  });
  return (
    <>
      {refs.map((ref, i) => (
        <RigidBody key={i} ref={(b) => void (ref.current = b)} type="kinematicPosition" colliders={false} position={[0, -10 - i, 0]}>
          <BallCollider args={[0.035]} />
        </RigidBody>
      ))}
    </>
  );
}
