/*
 * Die gespeicherte Fabrik als Teil der offenen Stadt (#2577): nur, was auf den Bauplätzen steht und fährt. Den Boden zeichnet die
 * Welt selbst; sie bekommt dafür die Höhen der Fabrik (`terrainSource`) und beim Verlassen wieder die alten. Läuft daneben das
 * Graben, stellt dessen Ebene das gemeinsame Feld. Im Baumodus kommen Kamera, Zeiger und der Umriss der Bauplätze dazu.
 */
import { BODEN_SCHOTTER_URL, HOLZTRICHTER_URL, TRETRADKRAN_URL } from '@brett-und-blatt/fabrik/modelle';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { bauplaetze, fremdBauten, terrainSource } from '@brett-und-blatt/world-mutschelbach';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BufferGeometry, LineBasicMaterial, LineLoop, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3, type PerspectiveCamera, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BuildSlot } from './buildSlot';
import { clear } from './cleared';
import { footprints, withVillage } from './footprints';
import { CarrierScene, MOST_CARRIERS, MOST_CARRIERS_LIGHT } from './carrierScene';
import { HillCamera, Pointer } from './HillStage';
import { useLightGraphics } from './light';
import { SCHIEBT } from '../echazwerk/BauZeiger';
import type { Runner } from './runner';
import { AreaScene, LineMarks, coursesOf, type Models } from './scene';
import { inWorld } from '@brett-und-blatt/fabrik-gelaende/area';
import { taken } from '@brett-und-blatt/fabrik-gelaende/plots';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { CELL_M, TILE_CELLS } from '@brett-und-blatt/gelaende';
import { villagesKey } from './village';
import { AreaScenes, lineInSight, nearestArea } from './areaScenes';

/** Näher als das gilt man als „an der Fabrik“. */
const NEAR = 30;
const NOTHING: ReadonlySet<number> = new Set();
/** So oft wird geschaut, was in der Nähe liegt (Sekunden). */
const LOOK = 0.25;
const TILE_M = CELL_M * TILE_CELLS;

/** Wo man steht: an welchem Bauplatz (oder keinem) und auf welcher freien Kachel. */
export interface Here {
  area: number | null;
  /** Kachel ohne Bauplatz; `null` auf einem Platz und in den Nebenwelten. */
  free: { tx: number; tz: number } | null;
}
export const NOWHERE: Here = { area: null, free: null };

function hereAt(works: Works, x: number, z: number): Here {
  const { area, away } = nearestArea(works, x, z);
  const [tx, tz] = [Math.floor(x / TILE_M), Math.floor(z / TILE_M)];
  return { area: away < NEAR ? area : null, free: inWorld(x, z) && !taken(works.hills.map((h) => h.area), tx, tz) ? { tx, tz } : null };
}
const same = (a: Here, b: Here): boolean => a.area === b.area && a.free?.tx === b.free?.tx && a.free?.tz === b.free?.tz;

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

export function FactoryInWorld({ runner, feet, onHere, slot, ownsGround }: {
  runner: Runner;
  /** Wo die eigene Figur steht; `null`, solange es noch niemand weiß. */
  feet: () => { x: number; z: number } | null;
  onHere: (here: Here) => void;
  slot: BuildSlot;
  /** Ohne Graben setzt die Fabrik selbst die Höhen der Welt. */
  ownsGround: boolean;
}) {
  const build = useSyncExternalStore(slot.subscribe, slot.get);
  useSyncExternalStore(runner.subscribe, () => runner.version);
  const building = build !== null && (build.stage.levelling || !SCHIEBT.has(build.stage.bauers[build.stage.active]!.werkzeug.art));
  const courses = coursesKey(runner);
  const assets = useAssets();
  const plain = useSchlichterBoden();
  const { sparsam } = useGrafik();
  const phone = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const light = useLightGraphics();
  const still = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const most = sparsam ? 600 : phone ? 1500 : 3000;
  const size = useThree((s) => s.size);
  const [scene, setScene] = useState<{ runner: Runner; areas: AreaScenes; lines: LineMarks; carriers: CarrierScene } | null>(null);
  const here = useRef<Here>(NOWHERE);
  const look = useRef({ wait: 0, lines: false });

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
      runner,
      areas: new AreaScenes(runner.works, (area) => new AreaScene(runner.works.hills[area]!, { crane, hopper }, look, light)),
      lines: new LineMarks(runner.works),
      carriers: new CarrierScene(runner.works, light ? MOST_CARRIERS_LIGHT : MOST_CARRIERS),
    };
    setScene(made);
    return () => {
      setScene(null);
      made.lines.dispose();
      made.carriers.dispose();
      made.areas.dispose();
    };
  }, [runner, assets, plain, light]);
  // Aufträge in der Welt weichen dem Gebauten aus; gemeldet wird nur, was sich geändert hat.
  const builds = runner.works.hills.map((hill) => hill.bau.fassung).join() + villagesKey(runner.works);
  useEffect(() => fremdBauten.set(footprints(runner.works.hills.map(withVillage))), [runner, builds]);
  useEffect(() => () => fremdBauten.set([]), [runner]);
  // Wo ein Bauplatz liegt, stehen in der Welt keine Wohnhäuser; ohne die Fabrik kommen sie wieder.
  useEffect(() => bauplaetze.set(runner.works.hills.map(({ area }) => clear(area))), [runner, builds, runner.works.hills.length]);
  useEffect(() => () => bauplaetze.set([]), [runner]);
  // Linien ändern sich beim Bauen.
  useEffect(() => scene?.lines.set(coursesOf(runner.works)), [scene, runner, courses]);
  useEffect(() => () => {
    here.current = NOWHERE;
    onHere(NOWHERE);
  }, [onHere]);

  useFrame(({ camera, gl }, dt) => {
    // Nach einem neuen Stand gehört die Szene noch ein Bild lang zum alten, und der kann mehr Plätze haben.
    if (scene?.runner !== runner) return;
    const { works } = runner;
    const { x, z } = camera.position;
    const { areas, lines, carriers } = scene;
    look.current.wait -= dt;
    // Im Baumodus schaut die Kamera auch auf ferne Plätze, darum zählt fürs Bild sie und nicht die Figur.
    if (look.current.wait <= 0) {
      look.current.wait = LOOK;
      areas.follow(x, z);
      look.current.lines = lineInSight(works, x, z);
      const at = feet() ?? { x, z };
      const now = hereAt(works, at.x, at.z);
      if (!same(now, here.current)) {
        here.current = now;
        onHere(now);
      }
    }
    // In VR bleibt die Fabrik ausgeblendet: Dafür ist sie nicht gemessen.
    const seen = !gl.xr.isPresenting;
    areas.root.visible = seen;
    lines.mesh.visible = seen && look.current.lines && lines.mesh.count > 0;
    carriers.root.visible = seen && look.current.lines;
    const tick = runner.frame(dt, works.hills.map((_, i) => (seen ? areas.drawn.get(i)?.near ?? NOTHING : NOTHING)));
    if (!seen) return;
    camera.updateMatrixWorld();
    if (look.current.lines) carriers.update(tick, still);
    for (const [i, area] of areas.drawn) {
      area.setBuild(works.hills[i]!.bau);
      area.show(camera as PerspectiveCamera, size.height, tick, runner.runs[i] ?? null, runner.pulses[i] ?? null, most / Math.max(2, areas.drawn.size), still, building);
    }
  });

  return scene && (
    <>
      <primitive object={scene.lines.mesh} />
      <primitive object={scene.carriers.root} />
      <primitive object={scene.areas.root} />
      {build && (
        <>
          <HillCamera runner={runner} active={build.stage.active} building={building} griff={build.stage.griff} surface={build.surface} />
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
  const count = runner.works.hills.length;
  const loops = useMemo(() => {
    const stuff = new LineBasicMaterial({ color: '#ffe14d' });
    return runner.works.hills.map(({ area: { corner, side } }) => {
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
  }, [runner, count]);
  useEffect(() => () => {
    for (const loop of loops) loop.geometry.dispose();
    loops[0]!.material.dispose();
  }, [loops]);
  return <>{loops.map((loop, i) => <primitive key={i} object={loop} />)}</>;
}
