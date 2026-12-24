import { KenneyMerged, KenneyParts } from '@brett-und-blatt/kenney3d';
import { useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { arena } from '../karten/arena';

/*
 * Der Schneekessel der Spielart „Arena“: alle festen Kenney-Teile je Rasterzelle in einem Netz, die Bäume der Kulisse instanziert. Die
 * zusammengefassten Netze bekommen das Material der übrigen Bauten, damit sich Wände zwischen Kamera und Figur ebenso öffnen.
 */

/** Kantenlänge der Zellen (m): wenige Zeichenaufrufe, und was hinter der Kamera liegt, fällt trotzdem weg. */
const CELL = 26;
/** Bis hierher (m von der Mitte) stehen Bäume im Spielfeld; sie kommen mit ins Netz. */
const INSIDE = 44;

export const Arena = memo(function Arena({ material }: { material: THREE.Material }) {
  const root = useRef<THREE.Group>(null);
  const { solid, far } = useMemo(() => {
    const { placements, trees } = arena();
    const inside = trees.filter((t) => Math.hypot(t.pos[0], t.pos[2]) < INSIDE);
    return { solid: [...placements, ...inside], far: trees.filter((t) => !inside.includes(t)) };
  }, []);
  useFrame(() => {
    for (const g of root.current?.children ?? []) {
      if (g.name !== 'kenney-merged' || g.userData.cut === material) continue;
      g.userData.cut = material;
      for (const m of g.children) (m as THREE.Mesh).material = material;
    }
  });
  return (
    <>
      <group ref={root}>
        <KenneyMerged placements={solid} cellSize={CELL} />
      </group>
      <KenneyParts placements={far} />
    </>
  );
});
