/*
 * Die gespeicherte Fabrik als Teil der offenen Stadt (#2577): nur, was auf den Bauplätzen steht und fährt. Den Boden zeichnet die
 * Welt selbst; sie bekommt dafür die Höhen der Fabrik (`terrainSource`) und beim Verlassen wieder die alten. Läuft daneben das
 * Graben, stellt dessen Ebene das gemeinsame Feld. Im Baumodus kommen Kamera, Zeiger und der Umriss der Bauplätze dazu.
 */
import { CityChurch } from './CityChurch';
import { cityChurchOn } from './cityChurch';
import { BODEN_SCHOTTER_URL, HOLZTRICHTER_URL, TRETRADKRAN_URL } from '@brett-und-blatt/fabrik/modelle';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import { bauplaetze, fremdBauten, terrainSource } from '@brett-und-blatt/world-mutschelbach';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BufferGeometry, LineBasicMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3, type PerspectiveCamera, type Texture } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BuildSlot } from './buildSlot';
import { FigurZeiger } from './FigurZeiger';
import { clear } from './cleared';
import { footprints, withVillage } from './footprints';
import { BandScene } from './bandScene';
import { BuildScene } from './buildScene';
import { CarrierScene, MOST_CARRIERS, MOST_CARRIERS_LIGHT } from './carrierScene';
import { HillCamera, Pointer } from './HillStage';
import { useLightGraphics } from './light';
import { SCHIEBT } from '../echazwerk/BauZeiger';
import type { Runner } from './runner';
import { AreaScene, LineMarks, coursesOf, type Models } from './scene';
import { AREA_SIDE, inWorld } from '@brett-und-blatt/fabrik-gelaende/area';
import { taken } from '@brett-und-blatt/fabrik-gelaende/plots';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { CELL_M, TILE_CELLS } from '@brett-und-blatt/gelaende';
import { villagesKey } from './village';
import { AreaScenes, SIGHT, lineInSight, nearestArea } from './areaScenes';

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
  const church = useMemo(cityChurchOn, []);
  const [scene, setScene] = useState<{ runner: Runner; areas: AreaScenes; lines: LineMarks; carriers: CarrierScene; sites: BuildScene; bands: BandScene } | null>(null);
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
    const areas = new AreaScenes(runner.works, (area) => new AreaScene(runner.works.hills[area]!, { crane, hopper }, look, light));
    const made = {
      runner,
      areas,
      lines: new LineMarks(runner.works),
      carriers: new CarrierScene(runner.works, light ? MOST_CARRIERS_LIGHT : MOST_CARRIERS),
      sites: new BuildScene(runner.works),
      bands: new BandScene(runner.works, (area) => areas.drawn.has(area)),
    };
    setScene(made);
    return () => {
      setScene(null);
      made.lines.dispose();
      made.carriers.dispose();
      made.sites.dispose();
      made.bands.dispose();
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
    const { areas, lines, carriers, sites, bands } = scene;
    look.current.wait -= dt;
    // Im Baumodus schaut die Kamera auch auf ferne Plätze, darum zählt fürs Bild sie und nicht die Figur.
    if (look.current.wait <= 0) {
      look.current.wait = LOOK;
      areas.follow(x, z);
      // Die Träger der Baustellen gehen auch ohne Linie in der Nähe.
      look.current.lines = lineInSight(works, x, z) || ((works.fuhrwerk !== null || Boolean(works.erdarbeit?.arbeiter.length)) && nearestArea(works, x, z).away < SIGHT);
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
    sites.root.visible = seen;
    bands.root.visible = seen;
    const tick = runner.frame(dt, works.hills.map((_, i) => (seen ? areas.drawn.get(i)?.near ?? NOTHING : NOTHING)));
    if (!seen) return;
    camera.updateMatrixWorld();
    if (look.current.lines) carriers.update(tick, still);
    sites.update();
    bands.update(tick, still);
    for (const [i, area] of areas.drawn) {
      area.setBuild(works.hills[i]!.bau);
      area.show(camera as PerspectiveCamera, size.height, tick, runner.runs[i] ?? null, runner.pulses[i] ?? null, most / Math.max(2, areas.drawn.size), still, building);
    }
  });

  return scene && (
    <>
      <primitive object={scene.lines.mesh} />
      <primitive object={scene.carriers.root} />
      <primitive object={scene.sites.root} />
      <primitive object={scene.bands.root} />
      <primitive object={scene.areas.root} />
      {church && <CityChurch runner={runner} light={light} still={still} />}
      {build && (
        <>
          {build.onAim
            ? <FigurZeiger runner={runner} stage={build.stage} feet={feet} onAim={build.onAim} />
            : <HillCamera runner={runner} active={build.stage.active} building={building} griff={build.stage.griff} surface={build.surface} />}
          <Pointer {...build.stage} surface={build.surface} passiv={build.onAim !== undefined} />
          {build.stage.aim && <Borders runner={runner} at={build.stage.aim} />}
        </>
      )}
    </>
  );
}

const coursesKey = (runner: Runner): string => runner.works.lines().map((l) => (l.from && l.to ? `${l.draft.from.area}:${l.from.at}>${l.draft.to.area}:${l.to.at}:${l.route.ware}` : '')).join('|');

/** So weit um den Zeiger wird der Streifen angedeutet, auf dem nicht gebaut wird (Meter). */
const REACH = 10;

/** Die Ränder der baubaren Flächen nahe am Zeiger, knapp über dem Boden: Dazwischen liegt der Streifen. */
function Borders({ runner, at }: { runner: Runner; at: { x: number; z: number } }) {
  const count = runner.works.hills.length;
  const stuff = useMemo(() => new LineBasicMaterial({ color: '#ffe14d' }), []);
  const lines = useMemo(() => {
    const areas = runner.works.hills.map((h) => h.area);
    const squares = new Map<string, { x: number; z: number; side: number }>();
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const [tx, tz] = [Math.floor(at.x / TILE_M) + dx, Math.floor(at.z / TILE_M) + dz];
      const own = taken(areas, tx, tz);
      const square = own ? { ...own.corner, side: own.side } : { x: (tx * TILE_CELLS + 2) * CELL_M, z: (tz * TILE_CELLS + 2) * CELL_M, side: AREA_SIDE };
      squares.set(`${square.x},${square.z}`, square);
    }
    const points: Vector3[] = [];
    const point = (x: number, z: number): Vector3 => new Vector3(x, runner.works.heightAt(x, z) + 0.3, z);
    for (const { x, z, side } of squares.values()) {
      for (let n = 0; n < side; n += 2) {
        for (const [ax, az, bx, bz] of [[n, 0, n + 2, 0], [n, side, n + 2, side], [0, n, 0, n + 2], [side, n, side, n + 2]] as const) {
          if (Math.hypot(x + (ax + bx) / 2 - at.x, z + (az + bz) / 2 - at.z) <= REACH) points.push(point(x + ax, z + az), point(x + bx, z + bz));
        }
      }
    }
    return new BufferGeometry().setFromPoints(points);
  }, [runner, count, at.x, at.z]);
  useEffect(() => () => lines.dispose(), [lines]);
  useEffect(() => () => stuff.dispose(), [stuff]);
  return <lineSegments geometry={lines} material={stuff} frustumCulled={false} />;
}
