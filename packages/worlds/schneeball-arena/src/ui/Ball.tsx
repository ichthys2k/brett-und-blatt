import { TEAM_INFO } from '@brett-und-blatt/strategie/light';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group, Mesh, MeshBasicMaterial } from 'three';

import { TUNE } from '../tuning';
import type { ArenaSession } from './session';

/* Die große Schneekugel in der Bühne: rollt zwischen den Rahmen weich, wächst, und ein Ring zeigt, wie nah man mithilft. */

/** Flocken auf der Oberfläche (Einheitsvektoren): Ohne sie sähe man die Kugel nicht rollen. */
const DIMPLES = Array.from({ length: 14 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 14;
  const a = i * 2.39996;
  const r = Math.sqrt(1 - y * y);
  return [Math.cos(a) * r, y, Math.sin(a) * r] as const;
});

export function Ball({ session }: { session: ArenaSession }) {
  const root = useRef<Group>(null);
  const body = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const shadow = useRef<Mesh>(null);
  const shown = useRef<{ x: number; z: number; r: number } | null>(null);

  useFrame((_, delta) => {
    const g = root.current;
    const ball = session.frame?.ball;
    if (!g) return;
    g.visible = Boolean(ball);
    if (!ball) {
      shown.current = null;
      return;
    }
    const [tx, tz, tr, push] = [ball[0]! / 10, ball[1]! / 10, ball[2]! / 10, ball[3]!];
    const k = Math.min(1, delta * 8);
    const s = (shown.current ??= { x: tx, z: tz, r: tr });
    const dx = (tx - s.x) * k;
    s.x += dx;
    s.z += (tz - s.z) * k;
    s.r += (tr - s.r) * k;
    g.position.set(s.x, 0, s.z);
    const b = body.current!;
    b.position.y = s.r;
    b.scale.setScalar(s.r);
    b.rotation.z -= dx / Math.max(0.5, s.r);
    shadow.current!.scale.setScalar(s.r * 1.15);
    ring.current!.scale.setScalar(s.r + TUNE.ball.reach);
    (ring.current!.material as MeshBasicMaterial).color.set(push === 1 || push === 2 ? TEAM_INFO[push].color : push === 3 ? '#ffd84a' : '#7d8ca3');
  });

  return (
    <group ref={root} visible={false} name="grosse-kugel">
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial color="#1b2340" transparent opacity={0.3} depthWrite={false} />
      </mesh>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[0.95, 1, 48]} />
        <meshBasicMaterial transparent opacity={0.85} depthWrite={false} />
      </mesh>
      <group ref={body}>
        <mesh>
          <icosahedronGeometry args={[1, 2]} />
          <meshStandardMaterial color="#e9f1fb" flatShading roughness={0.95} />
        </mesh>
        {DIMPLES.map((p, i) => (
          <mesh key={i} position={[p[0] * 0.95, p[1] * 0.95, p[2] * 0.95]}>
            <icosahedronGeometry args={[0.14 + (i % 3) * 0.04, 0]} />
            <meshStandardMaterial color={i % 2 ? '#c3d3ea' : '#ffffff'} flatShading roughness={1} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
