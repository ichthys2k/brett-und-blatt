/** Schwebende Glühwürmchen bzw. warme Lichtstäubchen (#1482, als Baustein #1498): ein einziger Zeichenaufruf. */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Object3D, type InstancedMesh } from 'three';
import { reducedMotion } from './licht';

/** Schwebende Glühwürmchen / warme Lichtstäubchen in einem einzigen Draw-Call. */
export function EveningFireflies({ vr = false }: { vr?: boolean }) {
  const meshRef = useRef<InstancedMesh>(null);
  const count = vr ? 18 : 36;
  const dummy = useMemo(() => new Object3D(), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + (i % 3) * 0.4;
        const r = vr ? 0.24 + ((i * 37) % 100) / 100 * 0.28 : 0.28 + ((i * 37) % 100) / 100 * 0.42;
        return {
          x: Math.cos(a) * r,
          z: Math.sin(a) * r,
          y: (vr ? 0.04 : 0.05) + ((i * 53) % 100) / 100 * (vr ? 0.16 : 0.24),
          speed: 0.45 + ((i * 29) % 100) / 100 * 0.55,
          phase: i * 1.37,
          scale: (0.0032 + ((i * 19) % 10) * 0.00028) * (vr ? 0.85 : 1),
        };
      }),
    [count, vr],
  );

  useFrame(({ clock }) => {
    const inst = meshRef.current;
    if (!inst) return;
    const t = reducedMotion() ? 0 : clock.getElapsedTime();
    for (let i = 0; i < count; i++) {
      const p = seeds[i]!;
      const bob = Math.sin(t * p.speed + p.phase) * 0.024;
      const driftX = Math.cos(t * p.speed * 0.6 + p.phase) * 0.018;
      const driftZ = Math.sin(t * p.speed * 0.5 + p.phase * 1.3) * 0.018;
      const pulse = 0.65 + 0.35 * Math.sin(t * 2.4 + p.phase * 2);
      dummy.position.set(p.x + driftX, p.y + bob, p.z + driftZ);
      dummy.scale.setScalar(p.scale * pulse);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshBasicMaterial color="#ffd580" transparent opacity={0.82} toneMapped={false} />
    </instancedMesh>
  );
}
