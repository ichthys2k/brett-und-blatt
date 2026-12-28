import { figureBlocks, type FigureSpec } from '@brett-und-blatt/engine';
import { KIEPE_URL } from '@brett-und-blatt/fabrik/modelle';
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Größe in Klötzchen der Figur; das Modell ist 0,8 m hoch und 0,73 m tief. */
const HEIGHT = 9;
const SCALE = HEIGHT / 0.8;
const HALF_DEPTH = 0.363 * SCALE;

/** Die Rückentrage der eigenen Figur. `bone` ist irgendein Knochen der Figur, etwa die Hand; getragen wird am Rumpf. */
export function Kiepe({ spec, bone }: { spec: FigureSpec; bone: RefObject<Object3D | null> }) {
  const { scene } = useLoader(GLTFLoader, KIEPE_URL);
  const kiepe = useMemo(() => {
    const [x, y, z] = figureBlocks(spec, 'person').anchors.ruecken!.at;
    const copy = scene.clone();
    copy.name = 'kiepe';
    copy.position.set(x, y - HEIGHT / 2 + 1, z - HALF_DEPTH);
    copy.scale.setScalar(SCALE);
    copy.traverse((o) => {
      o.raycast = () => undefined;
      if (o instanceof Mesh) o.castShadow = true;
    });
    return copy;
  }, [scene, spec]);
  useEffect(() => () => {
    kiepe.removeFromParent();
  }, [kiepe]);
  // Die Figur wird bei neuem Aussehen neu gebaut, darum wird der Rumpf je Bild nachgesehen.
  useFrame(() => {
    let body = bone.current;
    while (body && body.name !== 'body') body = body.parent;
    if (body && kiepe.parent !== body) body.add(kiepe);
  });
  return null;
}
