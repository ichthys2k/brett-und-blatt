/* Feste Dinge der Figurenzauber-Bühne: Boden und Wände, Holzfigur, Siegel, Laterne, Namen und die Zauberwirkungen. */
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { CanvasTexture, Group, LatheGeometry, Mesh, MeshBasicMaterial, Quaternion, RepeatWrapping, SRGBColorSpace, Vector2, Vector3 } from 'three';
import type { FzEffect, FzMap, Vec3 } from '@brett-und-blatt/world-figurenzauber';
import { center } from './logic';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

/** Die graue Testkarte: alle festen Kästen, dazu Leiter, Trittplatte und Ausgang. */
export function TestKarte({ map }: { map: FzMap }) {
  return (
    <>
      {map.solids.map((b, i) => (
        <mesh key={i} position={center(b)}>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshToonMaterial color={i === 0 ? '#9aa089' : b.h >= 3 && (b.w < 1 || b.d < 1) ? '#8c8f96' : '#a9adb4'} />
        </mesh>
      ))}
      {(map.ladders ?? []).map((b, i) => (
        <group key={`l${i}`} position={center(b)}>
          {Array.from({ length: Math.floor(b.h / 0.35) }, (_, n) => (
            <mesh key={n} position={[0, -b.h / 2 + 0.3 + n * 0.35, 0]}>
              <boxGeometry args={[0.08, 0.06, b.d]} />
              <meshToonMaterial color="#8a5a2b" />
            </mesh>
          ))}
          {[-1, 1].map((side) => (
            <mesh key={side} position={[0, 0, (side * b.d) / 2]}>
              <boxGeometry args={[0.1, b.h, 0.1]} />
              <meshToonMaterial color="#70451f" />
            </mesh>
          ))}
        </group>
      ))}
      {(map.doors ?? []).map((d) =>
        d.plate ? (
          <mesh key={d.id} position={[d.plate.pos[0], 0.02, d.plate.pos[2]]} rotation-x={-Math.PI / 2}>
            <circleGeometry args={[d.plate.radius, 24]} />
            <meshToonMaterial color="#d9a441" />
          </mesh>
        ) : null,
      )}
    </>
  );
}

function woodTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#c99457';
  ctx.fillRect(0, 0, 128, 128);
  // Maserung: unregelmäßige, leicht gewellte Jahresringe.
  for (let i = 0; i < 22; i += 1) {
    ctx.strokeStyle = i % 3 ? 'rgba(122,74,32,0.55)' : 'rgba(238,200,140,0.7)';
    ctx.lineWidth = 1 + (i % 4);
    ctx.beginPath();
    for (let x = 0; x <= 128; x += 8) ctx.lineTo(x, i * 6 + 3 * Math.sin(x / 19 + i * 2.3) + 2 * Math.sin(x / 7 + i));
    ctx.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

/** Profil einer gedrechselten Spielfigur (Radius, Höhe). */
const PAWN: readonly [number, number][] = [
  [0, 0], [0.42, 0], [0.44, 0.06], [0.4, 0.14], [0.27, 0.2], [0.2, 0.42], [0.14, 0.7], [0.12, 0.82], [0.24, 0.86], [0.24, 0.92], [0.12, 0.95],
  [0.19, 1.02], [0.25, 1.13], [0.24, 1.25], [0.17, 1.35], [0.08, 1.4], [0, 1.41],
];

/** Verwandelte stehen als Holz-Spielfigur da. */
export function HolzFigur({ pos, yaw }: { pos: Vec3; yaw: number }) {
  const [geometry, texture] = useMemo(() => [new LatheGeometry(PAWN.map(([r, y]) => new Vector2(r, y)), 28), woodTexture()], []);
  useEffect(
    () => () => {
      geometry.dispose();
      texture.dispose();
    },
    [geometry, texture],
  );
  return (
    <group ref={(g) => void (g && ruesteSaum(g))} position={pos} rotation-y={yaw} name="holzfigur">
      <mesh geometry={geometry}>
        <meshStandardMaterial map={texture} roughness={0.55} />
      </mesh>
      {/* Gemaltes Band und Punkt: man sieht, wohin die Figur geschaut hat. */}
      <mesh position={[0, 0.17, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.31, 0.035, 8, 28]} />
        <meshStandardMaterial color="#8c2f24" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.19, 0.245]}>
        <sphereGeometry args={[0.05, 10, 10]} />
        <meshStandardMaterial color="#3b2413" />
      </mesh>
    </group>
  );
}

/** Namensschild; wird von Wänden verdeckt (verrät also niemanden dahinter). */
export function Name({ text, color = '#2a2016' }: { text: string; color?: string }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 80;
    const ctx = canvas.getContext('2d')!;
    ctx.font = 'bold 44px sans-serif';
    const width = Math.min(380, ctx.measureText(text).width + 36);
    ctx.fillStyle = 'rgba(255,250,235,0.9)';
    ctx.fillRect((384 - width) / 2, 8, width, 64);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 192, 41, 356);
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [text, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={[0, 1.75, 0]} scale={[1.6, 0.34, 1]}>
      <spriteMaterial map={texture} depthWrite={false} transparent />
    </sprite>
  );
}

export function Siegel({ pos }: { pos: Vec3 }) {
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.y = clock.elapsedTime;
    ref.current.position.y = 0.8 + Math.sin(clock.elapsedTime * 2) * 0.08;
  });
  return (
    <group position={pos}>
      <mesh ref={ref}>
        <octahedronGeometry args={[0.32]} />
        <meshStandardMaterial color="#ffd34d" emissive="#a86f00" emissiveIntensity={0.7} userData={{ glut: 2 }} />
      </mesh>
      <mesh position={[0, 0.02, 0]} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.45, 0.6, 24]} />
        <meshBasicMaterial color="#ffd34d" />
      </mesh>
    </group>
  );
}

export function Laterne({ scale = 1 }: { scale?: number }) {
  return (
    <group scale={scale}>
      <mesh position={[0, 0.2, 0]}>
        <boxGeometry args={[0.24, 0.3, 0.24]} />
        <meshStandardMaterial color="#fff1a8" emissive="#ffc93c" emissiveIntensity={1.2} userData={{ glut: 1.6 }} />
      </mesh>
      {[0.03, 0.38].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[0.3, 0.06, 0.3]} />
          <meshStandardMaterial color="#3a3f4a" />
        </mesh>
      ))}
    </group>
  );
}

export interface LiveEffect extends FzEffect {
  id: number;
}

const DURATION: Record<FzEffect['kind'], number> = { touch: 0.8, card: 0.9, lantern: 1.4 };

function Wirkung({ effect, onDone }: { effect: LiveEffect; onDone: (id: number) => void }) {
  const age = useRef(0);
  const group = useRef<Group>(null);
  const mover = useRef<Group>(null);
  const { from, to, length, turn } = useMemo(() => {
    const a = new Vector3(...effect.from);
    const b = new Vector3(...effect.to);
    const dir = b.clone().sub(a);
    return { from: a, to: b, length: Math.max(0.5, dir.length()), turn: new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), dir.normalize()) };
  }, [effect]);
  useFrame((_, dt) => {
    age.current += Math.min(dt, 0.1);
    const t = age.current / DURATION[effect.kind];
    if (t >= 1) return onDone(effect.id);
    if (effect.kind === 'card' && mover.current) {
      mover.current.position.lerpVectors(from, to, Math.min(1, t * 2.2));
      mover.current.rotation.set(0.3, age.current * 16, 0);
    }
    if (effect.kind === 'touch' && mover.current) mover.current.scale.setScalar(0.4 + t * 1.6);
    group.current?.traverse((o) => {
      const m = (o as Mesh).material;
      if (m instanceof MeshBasicMaterial && m.userData.fade) m.opacity = (m.userData.fade as number) * (1 - t * t);
    });
  });
  return (
    <group ref={group}>
      {effect.kind === 'lantern' && (
        <group position={from} quaternion={turn}>
          <mesh position={[0, -length / 2, 0]}>
            <coneGeometry args={[Math.max(0.6, length * 0.18), length, 24, 1, true]} />
            <meshBasicMaterial color="#ffe37a" transparent opacity={0.5} depthWrite={false} side={2} userData={{ fade: 0.5 }} />
          </mesh>
        </group>
      )}
      {effect.kind === 'card' && (
        <group ref={mover} position={from}>
          <mesh>
            <boxGeometry args={[0.34, 0.02, 0.5]} />
            <meshBasicMaterial color="#fbf6e9" />
          </mesh>
          <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2}>
            <circleGeometry args={[0.1, 4]} />
            <meshBasicMaterial color="#7a3fb0" />
          </mesh>
        </group>
      )}
      {effect.kind !== 'lantern' && (
        <group ref={effect.kind === 'touch' ? mover : undefined} position={to}>
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.55, 0.05, 8, 24]} />
            <meshBasicMaterial color="#b98cf0" transparent opacity={0.9} userData={{ fade: 0.9 }} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Zeigt, was in `queue` eingeht, und räumt es wieder weg. */
export function Wirkungen({ queue }: { queue: RefObject<LiveEffect[]> }) {
  const [shown, setShown] = useState<readonly LiveEffect[]>([]);
  useFrame(() => {
    if (!queue.current.length) return;
    const next = queue.current.splice(0);
    setShown((prev) => [...prev, ...next].slice(-12));
  });
  return (
    <>
      {shown.map((e) => (
        <Wirkung key={e.id} effect={e} onDone={(id) => setShown((prev) => prev.filter((x) => x.id !== id))} />
      ))}
    </>
  );
}
