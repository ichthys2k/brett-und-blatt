/**
 * Spielsachen zum freien Spielen (VR-Taverne T10, #917): Darstellung. `StillToys` zeigt sie ohne
 * Physik (Antippen wirft sie und lädt dazu die Physik), `ToyBodies` als Körper in der Physik-Welt
 * und `HandBodies` als unsichtbare Kugeln an den Händen, damit man sie in der Brille anschubsen kann.
 */
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { BallCollider, CuboidCollider, CylinderCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BoxGeometry, CanvasTexture, LatheGeometry, MeshStandardMaterial, SRGBColorSpace, Vector2, type Material } from 'three';
import { hands } from '../knock';
import { play } from '../sound';
import { TOYS, TOY_SIZE, toyRestCenter, toyStore, tossVelocity, type Toy } from '../toys';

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
        <group key={toy.id} position={toyRestCenter(toy)} rotation={[0, toy.yaw, 0]}>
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
  const throwNow = () => {
    const n = toyStore.tosses.get(toy.id);
    const body = rb.current;
    if (n === undefined || !body) return;
    const v = tossVelocity(toy.kind, n);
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
  useFrame(() => {
    const body = rb.current;
    if (!body || toyStore.tidyRequest === seenTidy) return;
    // Aufräumen: zurück an den Platz, ruhig.
    const [x, y, z] = toyRestCenter(toy);
    body.setTranslation({ x, y, z }, true);
    body.setRotation({ x: 0, y: Math.sin(toy.yaw / 2), z: 0, w: Math.cos(toy.yaw / 2) }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    setSeenTidy(toyStore.tidyRequest);
  });
  const half = toy.kind === 'wuerfel' ? TOY_SIZE.wuerfel / 2 : 0;
  return (
    <RigidBody
      ref={rb}
      position={toyRestCenter(toy)}
      rotation={[0, toy.yaw, 0]}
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
