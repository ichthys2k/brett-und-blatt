import { CELL_M } from '@brett-und-blatt/gelaende';
import type { DigWork } from '@brett-und-blatt/graben';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { areaOf, rockRevision } from '../../grabgebiete';
import type { Welt } from '../../welt';

/** Kalksteinbrocken über dem Kalk; sie stehen auf dem Boden und verschwinden, wo man gräbt. */
export function Boulders({ work, welt }: { work: DigWork; welt: Welt }) {
  const { boulders } = areaOf(work);
  const mesh = useMemo(() => {
    const m = new InstancedMesh(new IcosahedronGeometry(1, 0), new MeshStandardMaterial({ color: '#cfc8b2', roughness: 1, flatShading: true }), boulders.length);
    m.name = 'felsbrocken';
    return m;
  }, [boulders]);
  useEffect(() => () => {
    mesh.geometry.dispose();
    (mesh.material as MeshStandardMaterial).dispose();
    mesh.dispose();
  }, [mesh]);
  const seen = useRef('');
  const epoch = useRef<{ work: DigWork; n: number }>({ work, n: 0 });
  if (epoch.current.work !== work) epoch.current = { work, n: epoch.current.n + 1 };
  useFrame(() => {
    const now = `${epoch.current.n}:${rockRevision(work)}`;
    if (now === seen.current) return;
    seen.current = now;
    const o = new Object3D();
    boulders.forEach(({ i, j, r, turn }, n) => {
      const [x, z] = [i * CELL_M, j * CELL_M];
      o.position.set(x, welt.relief.y(x, z) + r * 0.25, z);
      o.rotation.set(turn, turn * 2, 0);
      o.scale.setScalar(work.surface(i, j) ? 0 : r);
      o.updateMatrix();
      mesh.setMatrixAt(n, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  });
  return <primitive object={mesh} />;
}
