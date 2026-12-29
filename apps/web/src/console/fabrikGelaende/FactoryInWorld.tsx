/*
 * Die gespeicherte Fabrik als Teil der offenen Stadt (#2577): nur, was auf den Bauplätzen steht und fährt. Den Boden zeichnet die
 * Welt selbst; sie bekommt dafür die Höhen der Fabrik (`terrainSource`) und beim Verlassen wieder die alten.
 */
import { BODEN_SCHOTTER_URL, HOLZTRICHTER_URL, TRETRADKRAN_URL } from '@brett-und-blatt/fabrik/modelle';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { terrainSource } from '@brett-und-blatt/world-mutschelbach';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RepeatWrapping, SRGBColorSpace, TextureLoader, type PerspectiveCamera, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Runner } from './runner';
import { AreaScene, LineMarks, coursesOf, type Models } from './scene';
import { HANG, TAL } from './works';

/** Bis zu diesem Abstand (Meter vom Rand) ist die Fabrik zu sehen; dahinter rechnet sie nur noch. */
const SIGHT = 250;
/** Näher als das gilt man als „an der Fabrik“. */
const NEAR = 30;
const NOTHING: ReadonlySet<number> = new Set();

const distance = (x: number, z: number): number => Math.min(...[HANG, TAL].map(({ corner, side }) =>
  Math.hypot(Math.max(corner.x - x, 0, x - corner.x - side), Math.max(corner.z - z, 0, z - corner.z - side))));

/** Modelle und Boden der Fabrik. Ohne Suspense: In der Welt kam der erneute Versuch nach dem Laden nicht. */
function useAssets(): (Models & { schotter: Texture }) | null {
  const [assets, setAssets] = useState<(Models & { schotter: Texture }) | null>(null);
  useEffect(() => {
    let gone = false;
    const gltf = new GLTFLoader();
    void Promise.all([gltf.loadAsync(TRETRADKRAN_URL), gltf.loadAsync(HOLZTRICHTER_URL), new TextureLoader().loadAsync(BODEN_SCHOTTER_URL)]).then(([crane, hopper, schotter]) => {
      if (gone) return;
      schotter.wrapS = schotter.wrapT = RepeatWrapping;
      schotter.colorSpace = SRGBColorSpace;
      setAssets({ crane: crane.scene, hopper: hopper.scene, schotter });
    }).catch((error: unknown) => console.warn('Fabrik in der Welt: Modelle fehlen', error));
    return () => {
      gone = true;
    };
  }, []);
  return assets;
}

export function FactoryInWorld({ runner, onNear }: { runner: Runner; onNear: (near: boolean) => void }) {
  const assets = useAssets();
  const plain = useSchlichterBoden();
  const { sparsam } = useGrafik();
  const phone = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const still = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const most = sparsam ? 600 : phone ? 1500 : 3000;
  const size = useThree((s) => s.size);
  const [scene, setScene] = useState<{ areas: AreaScene[]; lines: LineMarks } | null>(null);
  const near = useRef(false);

  useEffect(() => {
    const before = terrainSource.field;
    terrainSource.set(runner.works.field);
    return () => terrainSource.set(before);
  }, [runner]);
  useEffect(() => {
    if (!assets) return undefined;
    const { crane, hopper, schotter } = assets;
    const look = plain ? undefined : { schotter };
    const made = {
      areas: runner.works.hills.map((hill) => new AreaScene(hill, { crane, hopper }, look)),
      lines: new LineMarks(runner.works),
    };
    made.lines.set(coursesOf(runner.works));
    setScene(made);
    return () => {
      setScene(null);
      made.lines.dispose();
      for (const area of made.areas) area.dispose();
    };
  }, [runner, assets, plain]);
  useEffect(() => () => onNear(false), [onNear]);

  useFrame(({ camera, gl }, dt) => {
    if (!scene) return;
    const away = distance(camera.position.x, camera.position.z);
    // In VR bleibt die Fabrik ausgeblendet: Dafür ist sie nicht gemessen.
    const seen = away < SIGHT && !gl.xr.isPresenting;
    for (const area of scene.areas) area.root.visible = seen;
    scene.lines.mesh.visible = seen && scene.lines.mesh.count > 0;
    if (away < NEAR !== near.current) {
      near.current = away < NEAR;
      onNear(near.current);
    }
    const tick = runner.frame(dt, scene.areas.map((a) => (seen ? a.near : NOTHING)));
    if (!seen) return;
    camera.updateMatrixWorld();
    scene.areas.forEach((area, i) => {
      area.setBuild(runner.works.hills[i]!.bau);
      area.show(camera as PerspectiveCamera, size.height, tick, runner.runs[i]!, runner.pulses[i]!, most / 2, still);
    });
  });

  return scene && (
    <>
      <primitive object={scene.lines.mesh} />
      {scene.areas.map((area, i) => <primitive key={i} object={area.root} />)}
    </>
  );
}
