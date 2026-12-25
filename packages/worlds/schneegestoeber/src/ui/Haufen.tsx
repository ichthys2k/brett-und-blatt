import { useFrame } from '@react-three/fiber';
import { memo, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';

import { heightAt, type MapSpec } from '../map';
import { PILES, VORRAT_REACH } from '../modi';
import type { ClientStore } from './store';

/*
 * Die Schneehaufen der Spielart „Schneeballvorrat“: ein Berg aus Kugeln, ein blauer Ring am Boden (so weit reicht er) und eine
 * Fahne, die man auch hinter Kisten sieht. Instanziert, drei Zeichenaufrufe für alle Haufen.
 */

/** Kugeln eines Haufens: Versatz und Radius. */
const BALLS: readonly (readonly [number, number, number, number])[] = [
  [-0.42, 0.25, -0.2, 0.34], [0.42, 0.25, -0.2, 0.34], [0, 0.25, 0.45, 0.34], [0, 0.27, -0.1, 0.4], [-0.2, 0.66, 0.08, 0.3], [0.22, 0.64, 0.05, 0.29], [0, 0.96, 0.02, 0.24],
];

export const Haufen = memo(function Haufen({ map, store }: { map: MapSpec; store: ClientStore }) {
  const group = useRef<THREE.Group>(null);
  const balls = useRef<THREE.InstancedMesh>(null);
  const rings = useRef<THREE.InstancedMesh>(null);
  const flags = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const put = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, size: number, flat = false) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(flat ? -Math.PI / 2 : 0, 0, 0);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    };
    PILES.forEach((p, i) => {
      const y = heightAt(map, p.x, p.z);
      BALLS.forEach(([x, dy, z, r], k) => put(balls.current!, i * BALLS.length + k, p.x + x, y + dy, p.z + z, r));
      put(rings.current!, i, p.x, y + 0.08, p.z, 1, true);
      put(flags.current!, i, p.x, y + 2.3, p.z, 1);
    });
    for (const m of [balls, rings, flags]) {
      m.current!.instanceMatrix.needsUpdate = true;
      m.current!.computeBoundingSphere();
    }
  }, [map]);
  useFrame(() => {
    if (group.current) group.current.visible = store.view?.mode === 'vorrat';
  });
  return (
    <group ref={group} visible={false}>
      <instancedMesh ref={balls} args={[undefined, undefined, PILES.length * BALLS.length]}>
        <icosahedronGeometry args={[1, 1]} />
        <meshLambertMaterial color="#f4f9ff" emissive="#31465e" />
      </instancedMesh>
      <instancedMesh ref={rings} args={[undefined, undefined, PILES.length]}>
        <ringGeometry args={[VORRAT_REACH - 0.25, VORRAT_REACH, 32]} />
        <meshBasicMaterial color="#1f6fd0" transparent opacity={0.75} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={flags} args={[undefined, undefined, PILES.length]}>
        <octahedronGeometry args={[0.32]} />
        <meshBasicMaterial color="#2a86e8" />
      </instancedMesh>
    </group>
  );
});
