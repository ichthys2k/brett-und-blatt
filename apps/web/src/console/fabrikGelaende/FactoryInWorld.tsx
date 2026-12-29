/*
 * Die gespeicherte Fabrik als Teil der offenen Stadt (#2577): nur, was auf den Bauplätzen steht und fährt. Den Boden zeichnet die
 * Welt selbst; sie bekommt dafür die Höhen der Fabrik (`terrainSource`) und beim Verlassen wieder die alten. Läuft daneben das
 * Graben, stellt dessen Ebene das gemeinsame Feld. Im Baumodus kommen Kamera, Zeiger und der Umriss der Bauplätze dazu.
 */
import { BODEN_SCHOTTER_URL, HOLZTRICHTER_URL, TRETRADKRAN_URL } from '@brett-und-blatt/fabrik/modelle';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { fremdBauten, terrainSource } from '@brett-und-blatt/world-mutschelbach';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BufferGeometry, LineBasicMaterial, LineLoop, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3, type PerspectiveCamera, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BuildSlot } from './buildSlot';
import { footprints } from './footprints';
import { CarrierScene, MOST_CARRIERS, MOST_CARRIERS_LIGHT } from './carrierScene';
import { HillCamera, Pointer } from './HillStage';
import { useLightGraphics } from './light';
import { SCHIEBT } from '../echazwerk/BauZeiger';
import type { Runner } from './runner';
import { AreaScene, LineMarks, coursesOf, type Models } from './scene';
import { HANG, TAL } from '@brett-und-blatt/fabrik-gelaende/works';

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

export function FactoryInWorld({ runner, onNear, slot, ownsGround }: {
  runner: Runner;
  onNear: (near: boolean) => void;
  slot: BuildSlot;
  /** Ohne Graben setzt die Fabrik selbst die Höhen der Welt. */
  ownsGround: boolean;
}) {
  const build = useSyncExternalStore(slot.subscribe, slot.get);
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const courses = coursesKey(runner);
  const assets = useAssets();
  const plain = useSchlichterBoden();
  const { sparsam } = useGrafik();
  const phone = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const light = useLightGraphics();
  const still = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const most = sparsam ? 600 : phone ? 1500 : 3000;
  const size = useThree((s) => s.size);
  const [scene, setScene] = useState<{ areas: AreaScene[]; lines: LineMarks; carriers: CarrierScene } | null>(null);
  const near = useRef(false);

  useEffect(() => {
    if (!ownsGround) return undefined;
    const before = terrainSource.field;
    terrainSource.set(runner.works.field);
    return () => terrainSource.set(before);
  }, [runner, ownsGround]);
  useEffect(() => {
    if (!assets) return undefined;
    const { crane, hopper, schotter } = assets;
    const look = plain ? undefined : { schotter };
    const made = {
      areas: runner.works.hills.map((hill) => new AreaScene(hill, { crane, hopper }, look, light)),
      lines: new LineMarks(runner.works),
      carriers: new CarrierScene(runner.works, light ? MOST_CARRIERS_LIGHT : MOST_CARRIERS),
    };
    setScene(made);
    return () => {
      setScene(null);
      made.lines.dispose();
      made.carriers.dispose();
      for (const area of made.areas) area.dispose();
    };
  }, [runner, assets, plain, light]);
  // Aufträge in der Welt weichen dem Gebauten aus; gemeldet wird nur, was sich geändert hat.
  const builds = runner.works.hills.map((hill) => hill.bau.fassung).join();
  useEffect(() => fremdBauten.set(footprints(runner.works.hills)), [runner, builds]);
  useEffect(() => () => fremdBauten.set([]), [runner]);
  // Linien ändern sich beim Bauen.
  useEffect(() => scene?.lines.set(coursesOf(runner.works)), [scene, runner, courses]);
  useEffect(() => () => onNear(false), [onNear]);

  useFrame(({ camera, gl }, dt) => {
    if (!scene) return;
    const away = distance(camera.position.x, camera.position.z);
    // In VR bleibt die Fabrik ausgeblendet: Dafür ist sie nicht gemessen.
    const seen = away < SIGHT && !gl.xr.isPresenting;
    for (const area of scene.areas) area.root.visible = seen;
    scene.lines.mesh.visible = seen && scene.lines.mesh.count > 0;
    scene.carriers.root.visible = seen;
    if (away < NEAR !== near.current) {
      near.current = away < NEAR;
      onNear(near.current);
    }
    const tick = runner.frame(dt, scene.areas.map((a) => (seen ? a.near : NOTHING)));
    if (!seen) return;
    camera.updateMatrixWorld();
    scene.carriers.update(tick, still);
    scene.areas.forEach((area, i) => {
      area.setBuild(runner.works.hills[i]!.bau);
      area.show(camera as PerspectiveCamera, size.height, tick, runner.runs[i]!, runner.pulses[i]!, most / 2, still);
    });
  });

  return scene && (
    <>
      <primitive object={scene.lines.mesh} />
      <primitive object={scene.carriers.root} />
      {scene.areas.map((area, i) => <primitive key={i} object={area.root} />)}
      {build && (
        <>
          <HillCamera runner={runner} active={build.stage.active} building={build.stage.levelling || !SCHIEBT.has(build.stage.bauers[build.stage.active]!.werkzeug.art)} griff={build.stage.griff} surface={build.surface} />
          <Pointer {...build.stage} surface={build.surface} />
          <Borders runner={runner} />
        </>
      )}
    </>
  );
}

const coursesKey = (runner: Runner): string => runner.works.lines().map((l) => (l.from && l.to ? `${l.draft.from.area}:${l.from.at}>${l.draft.to.area}:${l.to.at}:${l.route.ware}` : '')).join('|');

/** Wo gebaut werden darf: ein Rand um jeden Bauplatz, knapp über dem Boden. */
function Borders({ runner }: { runner: Runner }) {
  const loops = useMemo(() => {
    const stuff = new LineBasicMaterial({ color: '#ffe14d' });
    return [HANG, TAL].map(({ corner, side }) => {
      const corners = [[0, 0], [side, 0], [side, side], [0, side]] as const;
      const points = corners.flatMap(([x, z], i) => {
        const [nx, nz] = corners[(i + 1) % 4]!;
        return Array.from({ length: side / 2 }, (_, n) => {
          const [px, pz] = [corner.x + x + ((nx - x) * n * 2) / side, corner.z + z + ((nz - z) * n * 2) / side];
          return new Vector3(px, runner.works.heightAt(px, pz) + 0.3, pz);
        });
      });
      return new LineLoop(new BufferGeometry().setFromPoints(points), stuff);
    });
  }, [runner]);
  useEffect(() => () => {
    for (const loop of loops) loop.geometry.dispose();
    loops[0]!.material.dispose();
  }, [loops]);
  return <>{loops.map((loop, i) => <primitive key={i} object={loop} />)}</>;
}
