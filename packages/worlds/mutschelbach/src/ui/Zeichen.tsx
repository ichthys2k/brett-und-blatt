import { prefersReducedMotion } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MeshStandardMaterial, OctahedronGeometry, type Mesh } from 'three';
import type { Stelle } from '../geschichtsort';

/** Gelbe Zeichen über den nächsten Zielen einer Geschichte (#2452); wer weniger Bewegung wünscht, sieht sie ruhig. */
export function Zeichen({ stellen }: { stellen: readonly (Stelle & { hoehe: number; id: string })[] }) {
  const [ruhig] = useState(prefersReducedMotion);
  const teile = useMemo(() => ({ geo: new OctahedronGeometry(0.32).scale(0.75, 1.3, 0.75), mat: new MeshStandardMaterial({ color: '#ffcf33', emissive: '#8a5a00', roughness: 0.4 }) }), []);
  useEffect(
    () => () => {
      teile.geo.dispose();
      teile.mat.dispose();
    },
    [teile],
  );
  const refs = useRef(new Map<string, Mesh>());
  useFrame(({ clock }, dt) => {
    for (const s of stellen) {
      const mesh = refs.current.get(s.id);
      if (!mesh) continue;
      mesh.position.y = s.y + s.hoehe + (ruhig ? 0 : Math.sin(clock.elapsedTime * 2.5) * 0.12);
      if (!ruhig) mesh.rotation.y += dt;
    }
  });
  return (
    <>
      {stellen.map((s) => (
        <mesh
          key={s.id}
          geometry={teile.geo}
          material={teile.mat}
          position={[s.x, s.y + s.hoehe, s.z]}
          ref={(mesh) => {
            if (mesh) refs.current.set(s.id, mesh);
            else refs.current.delete(s.id);
          }}
        />
      ))}
    </>
  );
}
