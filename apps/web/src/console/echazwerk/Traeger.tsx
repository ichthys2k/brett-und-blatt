/* Die Figur der ersten Spielstufe: läuft dorthin, wo man holt, bringt oder baut, und zeigt, was sie trägt. */
import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import type { Group, Mesh, MeshLambertMaterial } from 'three';
import { FLAECHE } from './flaeche';
import { WARENFARBE } from './haeuser';
import type { Werk } from './werk';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

/** Felder je Sekunde. */
const TEMPO = 14;

export function Traeger({ ziel, werk }: { ziel: RefObject<{ x: number; z: number }>; werk: Werk }) {
  const figur = useRef<Group>(null);
  const waren = useRef<(Mesh | null)[]>([]);
  const ort = useRef({ ...ziel.current! });
  useFrame(({ clock }, dt) => {
    const g = figur.current;
    if (!g) return;
    const p = ort.current;
    const [dx, dz] = [ziel.current!.x - p.x, ziel.current!.z - p.z];
    const weit = Math.hypot(dx, dz);
    if (weit > 0.01) {
      const schritt = Math.min(1, (Math.min(dt, 0.1) * TEMPO) / weit);
      p.x += dx * schritt;
      p.z += dz * schritt;
      g.rotation.y = Math.atan2(dx, dz);
    }
    g.position.set(FLAECHE.x0 + p.x, weit > 0.05 ? Math.abs(Math.sin(clock.elapsedTime * 12)) * 0.18 : 0, FLAECHE.z0 + p.z);
    const hand = werk.stand.stufe?.hand;
    waren.current.forEach((w, i) => {
      if (!w) return;
      w.visible = Boolean(hand && i < hand.n);
      if (hand) (w.material as MeshLambertMaterial).color.set(WARENFARBE[hand.ware]!);
    });
  });
  return (
    <group
      ref={(g) => {
        figur.current = g;
        if (g) ruesteSaum(g);
      }}
      scale={1.25}
    >
      {[-0.14, 0.14].map((x) => (
        <mesh key={x} position={[x, 0.22, 0]}>
          <boxGeometry args={[0.18, 0.44, 0.22]} />
          <meshLambertMaterial color="#4a3323" />
        </mesh>
      ))}
      <mesh position={[0, 0.76, 0]}>
        <cylinderGeometry args={[0.24, 0.34, 0.68, 10]} />
        <meshLambertMaterial color="#c9502f" />
      </mesh>
      <mesh position={[0, 1.34, 0]}>
        <sphereGeometry args={[0.24, 12, 10]} />
        <meshLambertMaterial color="#f0c8a0" />
      </mesh>
      <mesh position={[0, 1.56, 0]}>
        <cylinderGeometry args={[0.18, 0.3, 0.16, 10]} />
        <meshLambertMaterial color="#2f5d8a" />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} ref={(m) => void (waren.current[i] = m)} position={[0, 1.86 + i * 0.34, 0]} visible={false}>
          <boxGeometry args={[0.34, 0.3, 0.34]} />
          <meshLambertMaterial />
        </mesh>
      ))}
    </group>
  );
}
