import { figureBlocks, type FigureSpec } from '@brett-und-blatt/engine';
import { KIEPE_URL } from '@brett-und-blatt/fabrik/modelle';
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { Mesh, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Größe in Klötzchen der Figur; das Modell ist 0,8 m hoch, der Korb oben 0,73 m weit. */
const HEIGHT = 9;
const MODEL_HEIGHT = 0.8;
/** Der Korb ist rund und nach unten schmaler: Er liegt ein Stück im Rücken, sonst bliebe von der Seite ein Spalt. */
const MODEL_CONTACT = 0.23;

/** Setzt die Trage so an den Rücken, dass sie an `at` anliegt. */
function place(kiepe: Object3D, height: number, at: readonly [number, number, number], lift: number): void {
  const scale = height / MODEL_HEIGHT;
  kiepe.scale.setScalar(scale);
  kiepe.position.set(at[0], at[1] - height / 2 + lift, at[2] - MODEL_CONTACT * scale);
}

/**
 * Hängt die Trage an den Rücken. Die gezeichneten Stile bringen dafür einen Halter mit, ihr Rumpf ist kleiner als
 * der aus Klötzchen; dort gilt der Ankerpunkt des Bauplans.
 */
export function wearKiepe(kiepe: Object3D, body: Object3D, spec: FigureSpec): void {
  const back = body.children.find((child) => child.name === 'ruecken.halter');
  const parent = back ?? body;
  if (kiepe.parent === parent) return;
  if (back) place(kiepe, Number(back.userData.height) * 1.05, [0, 0, 0], 0);
  else place(kiepe, HEIGHT, figureBlocks(spec, 'person').anchors.ruecken!.at, 1);
  parent.add(kiepe);
}

/** Die Rückentrage der eigenen Figur. `bone` ist irgendein Knochen der Figur, etwa die Hand; getragen wird am Rumpf. */
export function Kiepe({ spec, bone }: { spec: FigureSpec; bone: RefObject<Object3D | null> }) {
  const { scene } = useLoader(GLTFLoader, KIEPE_URL);
  const kiepe = useMemo(() => {
    const copy = scene.clone();
    copy.name = 'kiepe';
    copy.traverse((o) => {
      o.raycast = () => undefined;
      if (o instanceof Mesh) o.castShadow = true;
    });
    return copy;
  }, [scene]);
  useEffect(() => () => {
    kiepe.removeFromParent();
  }, [kiepe]);
  // Die Figur wird bei neuem Aussehen neu gebaut, darum wird der Rumpf je Bild nachgesehen.
  useFrame(() => {
    let body = bone.current;
    while (body && body.name !== 'body') body = body.parent;
    if (body) wearKiepe(kiepe, body, spec);
  });
  return null;
}
