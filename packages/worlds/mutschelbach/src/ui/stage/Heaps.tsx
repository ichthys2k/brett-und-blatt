import { WARE } from '@brett-und-blatt/fabrik';
import type { DigWork } from '@brett-und-blatt/graben';
import { kenneyPartGeometry } from '@brett-und-blatt/kenney3d';
import type { KenneyPlacement } from '@brett-und-blatt/kenney3d/light';
import type { AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import type { Heap } from '@brett-und-blatt/werkort';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { BufferGeometry, Group, InstancedMesh, MeshStandardMaterial, Object3D } from 'three';
import type { Welt } from '../../welt';

/** So weit ist Abgelegtes zu sehen, so weit läuft man, bis neu gesammelt wird (Meter). */
const SEEN_M = 70;
const MOVED_M = 15;
/** Der Boden kann sich darunter noch setzen: So oft wird die Höhe nachgesehen. */
const SETTLE_S = 0.5;
/** Teile je Art, und wie viele ein Haufen höchstens zeigt. */
const MOST = 400;
const PIECES = 6;

const WOOD: KenneyPlacement = { kit: 'survival-kit', model: 'resource-wood', pos: [0, 0, 0], scale: 5 };
const BOX: KenneyPlacement = { kit: 'survival-kit', model: 'box', pos: [0, 0, 0], scale: 2.2 };
/** Quer, längs und hoch je Teil (Meter): unten drei, darauf zwei, oben eins. */
const PILE = [[-0.5, 0], [0, 0], [0.5, 0], [-0.25, 1], [0.25, 1], [0, 2]] as const;

function pieces(heap: Heap): number {
  return Math.min(PIECES, Math.ceil(heap[3] / 2));
}

/** Haufen am Boden: Holz als Bündel, alles andere in Kisten; je Art ein Zeichenaufruf. */
export function Heaps({ work, welt, pose }: { work: DigWork; welt: Welt; pose: RefObject<AvatarPoseRefState> }) {
  const group = useMemo(() => {
    const g = new Group();
    g.name = 'haufen';
    for (const part of [WOOD, BOX]) {
      const mesh = new InstancedMesh(new BufferGeometry(), new MeshStandardMaterial({ vertexColors: true, roughness: 1 }), MOST);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.raycast = () => undefined;
      mesh.userData.part = part;
      g.add(mesh);
    }
    return g;
  }, []);
  const drawn = useRef<{ heaps: readonly Heap[] | null; x: number; z: number; at: number }>({ heaps: null, x: 0, z: 0, at: 0 });
  useEffect(() => {
    let gone = false;
    const meshes = group.children as InstancedMesh[];
    for (const mesh of meshes) {
      void kenneyPartGeometry(mesh.userData.part as KenneyPlacement).then((geometry) => {
        if (!geometry) return;
        if (gone) return geometry.dispose();
        mesh.geometry.dispose();
        mesh.geometry = geometry;
      }, () => undefined);
    }
    return () => {
      gone = true;
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        (mesh.material as MeshStandardMaterial).dispose();
        mesh.dispose();
      }
    };
  }, [group]);
  useFrame(({ clock }) => {
    const [x, , z] = pose.current.pos;
    const last = drawn.current;
    const { heaps } = work;
    const now = clock.elapsedTime;
    if (last.heaps === heaps && Math.hypot(x - last.x, z - last.z) < MOVED_M && (heaps.length === 0 || now - last.at < SETTLE_S)) return;
    drawn.current = { heaps, x, z, at: now };
    const near = heaps.filter((h) => Math.hypot(h[0] / 10 - x, h[1] / 10 - z) <= SEEN_M);
    const o = new Object3D();
    (group.children as InstancedMesh[]).forEach((mesh, kind) => {
      let n = 0;
      for (const heap of near) {
        if ((heap[2] === WARE.wood) !== (kind === 0)) continue;
        const [hx, hz] = [heap[0] / 10, heap[1] / 10];
        const y = welt.relief.y(hx, hz);
        const turn = (heap[0] * 7 + heap[1] * 13) % 6;
        for (let k = 0; k < pieces(heap) && n < MOST; k++) {
          const [side, up] = PILE[k]!;
          const [wide, high] = kind === 0 ? [0.42, 0.3] : [0.62, 0.55];
          o.position.set(hx + Math.sin(turn) * side * wide * 2, y + up * high, hz + Math.cos(turn) * side * wide * 2);
          o.rotation.set(0, turn, 0);
          o.updateMatrix();
          mesh.setMatrixAt(n++, o.matrix);
        }
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    });
  });
  return <primitive object={group} />;
}
