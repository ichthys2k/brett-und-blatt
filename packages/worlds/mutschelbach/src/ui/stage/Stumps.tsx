import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import { bodenFehlt } from '../../abbau';
import type { Welt } from '../../welt';
import { wildSource } from '../../wildwald';
import { stumpfForm } from '../Forst';

/** So weit sind Stümpfe zu sehen, so weit läuft man, bis neu gesammelt wird (Meter), und so viele höchstens. */
const SEEN_M = 90;
const MOVED_M = 25;
const MOST = 400;

/** Stümpfe der Bäume, die draußen in der Welt gefällt sind: ein Zeichenaufruf. */
export function Stumps({ welt, pose }: { welt: Welt; pose: RefObject<AvatarPoseRefState> }) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(stumpfForm(), new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), MOST);
    m.count = 0;
    m.frustumCulled = false;
    m.name = 'stuempfe';
    return m;
  }, []);
  useEffect(() => () => {
    mesh.geometry.dispose();
    (mesh.material as MeshStandardMaterial).dispose();
    mesh.dispose();
  }, [mesh]);
  const drawn = useRef({ version: -1, x: 0, z: 0 });
  useFrame(() => {
    const [x, , z] = pose.current.pos;
    const last = drawn.current;
    if (last.version === wildSource.version && Math.hypot(x - last.x, z - last.z) < MOVED_M) return;
    drawn.current = { version: wildSource.version, x, z };
    const o = new Object3D();
    const stumps = wildSource.stumps(x, z, SEEN_M).filter((s) => !bodenFehlt(welt.relief, s.x, s.z)).slice(-MOST);
    stumps.forEach((s, n) => {
      o.position.set(s.x, welt.relief.y(s.x, s.z), s.z);
      o.rotation.set(0, s.x, 0);
      o.scale.setScalar(Math.min(0.55, Math.max(0.2, s.r * 0.13)));
      o.updateMatrix();
      mesh.setMatrixAt(n, o.matrix);
    });
    mesh.count = stumps.length;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
