/* Bühne der Fabrik im Gelände: Kamera, Zeiger auf dem Hang, Geisterbild und Messwerte. */
import { BUILDING, BUILDINGS, heightOf, type BuildingNode } from '@brett-und-blatt/fabrik';
import { BODEN_GRAS_URL, BODEN_KALK_URL, BODEN_LEHM_URL, BODEN_SCHOTTER_URL, HOLZTRICHTER_URL, TRETRADKRAN_URL } from '@brett-und-blatt/fabrik/modelle';
import { CELL_M, heightAt } from '@brett-und-blatt/gelaende';
import { gesehenesFeld } from '@brett-und-blatt/welt3d/kruemmung';
import { KenneyParts, type KenneyPlacement } from '@brett-und-blatt/kenney3d';
import { useSchlichterBoden } from '@brett-und-blatt/welt3d/boden';
import { useGrafik } from '@brett-und-blatt/welt3d/grafik';
import type { Welt } from '@brett-und-blatt/world-mutschelbach';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { BoxGeometry, Color, ConeGeometry, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, Raycaster, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2, Vector3, type PerspectiveCamera } from 'three';
import { MapControls } from 'three/examples/jsm/controls/MapControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { SCHIEBT } from '../echazwerk/BauZeiger';
import type { KameraGriff } from '../echazwerk/steuerung';
import type { Bauer } from '../echazwerk/bauer';
import { ZEIGER } from '../echazwerk/bedienung';
import { SecondMeter, type Second } from '../abbauProbe/measure';
import { BED_Y } from './belts';
import { BandScene } from './bandScene';
import { BuildScene } from './buildScene';
import { hitGround } from './figurZiel';
import { useLightGraphics } from './light';
import { HANG, TAL, type Area } from '@brett-und-blatt/fabrik-gelaende/hill';
import type { Runner } from './runner';
import { CarrierScene, MOST_CARRIERS, MOST_CARRIERS_LIGHT } from './carrierScene';
import { AreaScene, GroundScene } from './scene';
import { reachOf, type StoreRef } from '@brett-und-blatt/fabrik-gelaende/works';
import { foreseeHere } from './citySperre';

export { hitGround };

/** Ein Finger, der sich weniger bewegt, tippt. */
const TAP_PX = 10;
const START = { x: 52, y: 50 } as const;
/** So weit lässt sich die Ansicht in der Welt über den Bauplatz hinaus schieben (Meter): bis zur Mitte der Kachel daneben. */
const BEYOND = 48;
/** Bildwinkel der Probe; die Abstände der Kamera sind darauf abgestimmt. */
const FOV = 45;

/** Kamera wie im Echazwerk, dazu der Sprung zum anderen Bauplatz. */
export type HillGrip = KameraGriff & { gehe: (area: number) => void };

export interface StageProps {
  runner: Runner;
  welt: Welt;
  /** Je Bauplatz eine Hand; `active` ist der Platz, an dem gerade gearbeitet wird. */
  bauers: readonly Bauer[];
  active: number;
  onArea: (area: number) => void;
  /** Ebnen in der Hand: Antippen macht Platz statt nachzusehen. */
  levelling: boolean;
  onLevel: (area: number, cell: number) => void;
  /** Antippen beim Ansehen. */
  onTap: (area: number, cell: number) => void;
  /** Antippen außerhalb der Bauplätze, in Metern der Welt. */
  onOutside?: ((x: number, z: number) => void) | undefined;
  /** Maus außerhalb der Bauplätze, in Metern der Welt; `null`, sobald sie wieder auf einem ist. */
  onHover?: ((at: { x: number; z: number } | null) => void) | undefined;
  /** Ziel einer angefangenen Bahn, in Metern der Welt. `true`: Es liegt jenseits des Rands, und dorthin soll sie. */
  onAcross?: ((at: { x: number; z: number } | null) => boolean) | undefined;
  /** Baut das Band über den Rand, das gerade gezeigt wird. */
  onCross?: (() => void) | undefined;
  /** Geisterbild dieses Bands: Mitte der Felder in Metern der Welt. */
  crossing?: { spots: readonly { x: number; y: number; z: number }[]; good: boolean } | undefined;
  /** Wo mit einem Haus in der Hand gerade gezielt wird, in Metern der Welt. */
  aim?: { x: number; z: number } | undefined;
  /** Geisterbild eines Hauses auf einer freien Kachel: Ecke, Größe und Höhe in Metern. */
  outside?: { x: number; z: number; width: number; depth: number; bottom: number; tall: number; good: boolean } | undefined;
  selected: StoreRef | null;
  /** Werkzeug „Halde“: Kantenlänge der Fläche, die am Zeiger gezeigt wird. */
  heap?: number | undefined;
  /** Werkzeug „Graben“: die Felder, die am Zeiger gegraben würden. */
  ditch?: readonly number[] | undefined;
  /** Controller und Tastatur greifen darüber auf die Kamera. */
  griff: RefObject<HillGrip | null>;
  /** Mit Controller oder Tasten zeigt ein Pfeil, wo der Zeiger steht. */
  marker: boolean;
  onMeasure?: ((second: Second & { counts: AreaScene['counts'] }) => void) | undefined;
}

export function HillStage(props: StageProps) {
  const { runner, welt, bauers, onMeasure } = props;
  const [crane, hopper] = useLoader(GLTFLoader, [TRETRADKRAN_URL, HOLZTRICHTER_URL]);
  const { sparsam } = useGrafik();
  const light = useLightGraphics();
  // Die leichte Darstellung hat immer den schlichten Boden.
  const plain = useSchlichterBoden() || light;
  const [gras, kalk, lehm, schotter] = useLoader(TextureLoader, [BODEN_GRAS_URL, BODEN_KALK_URL, BODEN_LEHM_URL, BODEN_SCHOTTER_URL]);
  const textures = useMemo(() => {
    for (const texture of [gras!, kalk!, lehm!, schotter!]) {
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
      texture.needsUpdate = true;
    }
    return { gras: gras!, kalk: kalk!, lehm: lehm!, schotter: schotter! };
  }, [gras, kalk, lehm, schotter]);
  const phone = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const still = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const most = sparsam ? 600 : phone ? 1500 : 3000;
  const [scene, setScene] = useState<{ ground: GroundScene; areas: AreaScene[]; carriers: CarrierScene; sites: BuildScene; bands: BandScene } | null>(null);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const look = plain ? undefined : textures;
    const made = {
      ground: new GroundScene(runner.works, welt, look, light),
      // Die Probe zeichnet nur die Landschaft um Hang und Talplatz.
      areas: runner.works.hills.slice(0, 2).map((hill) => new AreaScene(hill, { crane: crane!.scene, hopper: hopper!.scene }, look, light)),
      carriers: new CarrierScene(runner.works, light ? MOST_CARRIERS_LIGHT : MOST_CARRIERS),
      sites: new BuildScene(runner.works),
      bands: new BandScene(runner.works),
    };
    setScene(made);
    return () => {
      setScene(null);
      made.ground.dispose();
      made.carriers.dispose();
      made.sites.dispose();
      made.bands.dispose();
      for (const area of made.areas) area.dispose();
    };
  }, [runner, welt, crane, hopper, plain, light, textures]);

  const building = props.levelling || !SCHIEBT.has(bauers[props.active]!.werkzeug.art);
  useEffect(() => scene?.ground.showGrid(building), [scene, building]);

  // Der Verlauf ändert sich nur beim Umbau einer Linie oder eines Lagers.
  const { works } = runner;
  const courses = works.lines().flatMap((l) => (l.from && l.to ? [{ key: `${l.draft.from.area}:${l.from.at}>${l.draft.to.area}:${l.to.at}:${l.route.ware}`, line: l }] : []));
  const coursesKey = courses.map((c) => c.key).join('|');
  useEffect(() => {
    scene?.ground.setLines(courses.map(({ line }) => ({ points: works.course(line.draft.from, line.draft.to, line.draft.vehicle).samples.map((p) => ({ x: p.x / 100, z: p.z / 100 })), ware: line.route.ware })));
  }, [scene, coursesKey]);

  const meter = useMemo(() => new SecondMeter(), []);
  useFrame(({ camera, gl }, dt) => {
    if (!scene) return;
    // Die Zahlen von `gl.info` gelten noch dem vorigen Bild.
    const { calls, triangles } = gl.info.render;
    const tick = runner.frame(dt, scene.areas.map((a) => a.near));
    const start = performance.now();
    scene.ground.update();
    camera.updateMatrixWorld();
    scene.carriers.update(tick, still);
    scene.sites.update();
    scene.bands.update(tick, still);
    scene.areas.forEach((area, i) => {
      area.setBuild(runner.works.hills[i]!.bau);
      area.show(camera as PerspectiveCamera, size.height, tick, runner.runs[i]!, runner.pulses[i]!, most / 2, still, building);
    });
    const second = meter.add(dt * 1000, runner.compute + performance.now() - start, triangles, calls);
    if (second) onMeasure?.({ ...second, counts: { ...scene.areas[0]!.counts, goods: scene.areas.reduce((n, a) => n + a.counts.goods, 0) } });
  });

  return (
    <>
      <HillCamera runner={runner} active={props.active} building={building} griff={props.griff} />
      <Pointer {...props} />
      {scene && <primitive object={scene.ground.root} />}
      {scene?.areas.map((area, i) => <primitive key={i} object={area.root} />)}
      {scene && <primitive object={scene.carriers.root} />}
      {scene && <primitive object={scene.sites.root} />}
      {scene && <primitive object={scene.bands.root} />}
      <Rocks runner={runner} />
    </>
  );
}

/** Felsbrocken am Rand des Vorkommens, damit man es von weitem findet. */
function Rocks({ runner }: { runner: Runner }) {
  const placements = useMemo(() => {
    const { field } = runner.works;
    return [[37.5, 21, 4.6], [39, 25.5, 3.2], [63.5, 22, 4.2], [64.5, 27, 5], [48, 19.4, 3.6], [57, 18.8, 4.8]].map(([x, y, scale], i): KenneyPlacement => ({
      kit: 'survival-kit', model: 'resource-stone-large', pos: [HANG.corner.x + x!, heightAt(field, HANG.corner.x + x!, HANG.corner.z + y!) - 0.1, HANG.corner.z + y!], rotY: i * 73, scale: scale!,
    }));
  }, [runner]);
  return <KenneyParts placements={placements} />;
}

/** Schiebt, dreht und zoomt wie im Echazwerk; der Blickpunkt liegt immer auf dem Hang. */
export function HillCamera({ runner, active, building, griff, surface }: {
  runner: Runner; active: number; building: boolean; griff: StageProps['griff'];
  /** In der offenen Welt: Fläche, die die Gesten annimmt. Die Welt stellt ihre Kamera in jedem Bild selbst; wir überschreiben sie danach. */
  surface?: HTMLElement | undefined;
}) {
  const { camera, gl } = useThree();
  const element = surface ?? gl.domElement;
  /** Die Kamera, die die Gesten führen. In der Welt eine eigene, weil die der Welt jedes Bild neu gestellt wird. */
  const eye = useMemo(() => (surface ? (camera as PerspectiveCamera).clone() : (camera as PerspectiveCamera)), [camera, surface]);
  useEffect(() => {
    if (!surface) return undefined;
    const world = camera as PerspectiveCamera;
    const fov = world.fov;
    world.fov = FOV;
    world.updateProjectionMatrix();
    return () => {
      world.fov = fov;
      world.updateProjectionMatrix();
    };
  }, [camera, surface]);
  const controls = useRef<MapControls | null>(null);
  /** Punkt, der im Bild bleiben soll, und Ausschlag des rechten Sticks. */
  const followed = useRef<Vector3 | null>(null);
  const stick = useRef({ x: 0, y: 0 });
  const { field } = runner.works;
  // Die Kamera bleibt, wo sie ist, wenn ein neuer Stand ein neues Höhenfeld bringt.
  const ground = useRef(field);
  ground.current = field;
  /** Der Bauplatz, in dessen Feldern Zeiger und Kamera rechnen. */
  const area = useRef<Area>(HANG);
  area.current = runner.works.hills[active]!.area;
  const hills = useRef(runner.works.hills);
  hills.current = runner.works.hills;
  useEffect(() => {
    const cam = eye;
    const tall = cam.aspect < 1;
    const c = new MapControls(cam, element);
    const look = (x: number, y: number, away: number, tilt: number, turn: number): void => {
      const [t, r] = [MathUtils.degToRad(tilt), MathUtils.degToRad(turn)];
      c.target.set(HANG.corner.x + x, heightAt(ground.current, HANG.corner.x + x, HANG.corner.z + y), HANG.corner.z + y);
      cam.position.set(Math.sin(r) * Math.cos(t), Math.sin(t), Math.cos(r) * Math.cos(t)).multiplyScalar(away).add(c.target);
      c.update();
    };
    c.enableDamping = true;
    c.dampingFactor = 0.12;
    c.minDistance = 8;
    c.maxDistance = tall ? 240 : 170;
    c.minPolarAngle = MathUtils.degToRad(12);
    c.maxPolarAngle = MathUtils.degToRad(74);
    const [away, tilt] = [tall ? 58 : 46, tall ? 44 : 36];
    /** Der Platz `at` aus der gewohnten Höhe: am Hang die Beispielfabrik, sonst die Mitte. */
    const show = ({ corner, side }: Area): void => {
      const goal = corner === HANG.corner ? { x: START.x, y: START.y } : { x: corner.x + side / 2 - HANG.corner.x, y: corner.z + side / 2 - HANG.corner.z };
      look(goal.x, goal.y, away, tilt, -28);
    };
    show(area.current);
    controls.current = c;
    // Wer selbst schiebt, dem folgt die Kamera nicht mehr.
    const own = (): void => void (followed.current = null);
    c.addEventListener('start', own);
    griff.current = {
      zoome: (factor) => {
        const away = cam.position.clone().sub(c.target);
        cam.position.copy(c.target).add(away.setLength(MathUtils.clamp(away.length() * factor, c.minDistance, c.maxDistance)));
      },
      // Am Hang gibt es keinen Bahnhof.
      bahnhof: () => {},
      mitte: () => [c.target.x - area.current.corner.x, c.target.z - area.current.corner.z],
      viertel: () => Math.round(c.getAzimuthalAngle() / (Math.PI / 2)),
      folge: (x, y) => {
        const { corner } = area.current;
        followed.current = new Vector3(corner.x + x, heightAt(ground.current, corner.x + x, corner.z + y), corner.z + y);
      },
      gehe: (to) => {
        followed.current = null;
        show(hills.current[to]!.area);
      },
      schiebe: (x, y) => {
        stick.current = { x, y };
        if (x || y) followed.current = null;
      },
    };
    // Prüfhaken für Bilder und Messungen: Ziel in Feldern, Abstand, Neigung und Drehung in Grad.
    const w = window as unknown as { __hillLook?: typeof look };
    w.__hillLook = look;
    return () => {
      delete w.__hillLook;
      c.dispose();
      controls.current = null;
      griff.current = null;
    };
  }, [eye, element, griff]);
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const { mouseButtons, touches } = ZEIGER[building ? 'bauen' : 'schauen'];
    c.mouseButtons = { ...mouseButtons };
    c.touches = { ...touches };
  }, [building, eye, element]);
  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    const shift = (dx: number, dz: number): void => {
      c.target.x += dx;
      c.target.z += dz;
      eye.position.x += dx;
      eye.position.z += dz;
    };
    // Rechter Stick: in Blickrichtung schieben, aus der Ferne schneller.
    const { x: sx, y: sy } = stick.current;
    if (sx || sy) {
      const turn = c.getAzimuthalAngle();
      const far = c.getDistance() * Math.min(dt, 0.1);
      shift((sx * Math.cos(turn) + sy * Math.sin(turn)) * far, (sy * Math.cos(turn) - sx * Math.sin(turn)) * far);
    }
    // Der Zeiger bleibt im mittleren Teil des Bilds, über der Werkzeugleiste.
    if (followed.current) {
      const seen = followed.current.clone().project(eye);
      if (Math.abs(seen.x) > 0.55 || seen.y > 0.4 || seen.y < -0.2) {
        const part = Math.min(1, dt * 5);
        shift((followed.current.x - c.target.x) * part, (followed.current.z - c.target.z) * part);
      }
    }
    c.update();
    // Hang und Talplatz liegen beieinander und teilen sich einen Rahmen. In der Welt reicht er etwas weiter, bis zum Platz daneben.
    const places = active < 2 ? [HANG, TAL] : [area.current];
    const beyond = surface ? BEYOND : 0;
    const [x, z] = (['x', 'z'] as const).map((k) =>
      MathUtils.clamp(c.target[k], Math.min(...places.map((p) => p.corner[k])) - beyond, Math.max(...places.map((p) => p.corner[k] + p.side)) + beyond));
    const by = new Vector3(x!, heightAt(field, x!, z!), z!).sub(c.target);
    c.target.add(by);
    eye.position.add(by);
    // Nie durch einen Hang hindurch.
    const floor = heightAt(field, eye.position.x, eye.position.z) + 2;
    if (eye.position.y < floor) eye.position.y = floor;
    if (eye === camera) return;
    camera.position.copy(eye.position);
    camera.quaternion.copy(eye.quaternion);
    camera.updateMatrixWorld();
    // Die Welt stellt ihre Kamera bei -1; danach, noch vor dem Zeichnen, kommt unsere.
  }, surface ? -0.9 : -1);
  return null;
}

/** Finger und Maus auf dem Hang, dazu das Geisterbild. */
export function Pointer(props: Omit<StageProps, 'welt' | 'onMeasure'> & {
  surface?: HTMLElement | undefined;
  /** Nur die Vorschau, ohne Zeiger-Ereignisse (Figurensicht). */
  passiv?: boolean;
}) {
  const { runner, bauers, active, marker, selected, surface, passiv } = props;
  const { camera, gl } = useThree();
  const ghost = useRef<InstancedMesh>(null);
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    if (passiv) return undefined;
    const el = surface ?? gl.domElement;
    const ray = new Raycaster();
    const fingers = new Set<number>();
    let leads: number | null = null;
    let from: [number, number] = [0, 0];
    let moved = false;
    /** Der gezogene Weg ist über den Rand hinaus. */
    let across = false;
    /** Gedrückt jenseits des Rands, während eine Bahn angefangen ist: wo. */
    let beyond: [number, number] | null = null;
    let ready = false;
    /** Gedrückt neben den Plätzen: wo. */
    let outside: [number, number] | null = null;
    /**
     * Ein Tipp daneben kann die Anzeige umbauen, noch bevor der Browser daraus einen Klick macht; der träfe dann den Knopf,
     * der gerade unter den Finger gerückt ist.
     */
    let swallow = false;
    const touchEnd = (e: Event): void => {
      if (swallow) e.preventDefault();
      swallow = false;
    };
    /** Die Hand, mit der gerade gearbeitet wird; beim Drücken auf den anderen Platz wechselt sie. */
    let at = latest.current.active;
    const hand = (): Bauer => latest.current.bauers[at]!;
    const go = (area: number): void => {
      if (area === at) return;
      at = area;
      latest.current.onArea(area);
    };
    const hitAt = (e: PointerEvent): Vector3 | null => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      return hitGround(gesehenesFeld(runner.works.field, ray.ray.origin, CELL_M), ray.ray.origin, ray.ray.direction);
    };
    /** Feld unter dem Finger. Ohne `inside` auf irgendeinem Platz, sonst auf den jetzigen begrenzt. */
    const spot = (e: PointerEvent, inside = false): { area: number; x: number; y: number; cell: number } | null => {
      const hit = hitAt(e);
      if (!hit) return null;
      for (const [area, { area: { corner, side } }] of runner.works.hills.entries()) {
        if (inside && area !== at) continue;
        let [x, y] = [hit.x - corner.x, hit.z - corner.z];
        if (!inside && (x < 0 || y < 0 || x >= side || y >= side)) continue;
        [x, y] = [MathUtils.clamp(x, 0, side - 0.01), MathUtils.clamp(y, 0, side - 0.01)];
        return { area, x, y, cell: Math.floor(y) * side + Math.floor(x) };
      }
      return null;
    };
    /** Führt die angefangene Bahn über den Rand dorthin? */
    const crosses = (e: PointerEvent): boolean => {
      // Auch Wellen und Zäune melden sich, wenn man sie über den Rand zieht: Sie gehen nicht hinüber, und das steht dann da.
      const hit = hand().weg || (leads !== null && hand().werkzeug.art === 'haus') ? hitAt(e) : null;
      return hit !== null && (latest.current.onAcross?.(hit) ?? false);
    };
    const pans = (): boolean => latest.current.levelling || SCHIEBT.has(hand().werkzeug.art);
    const tap = (cell: number): void => {
      if (latest.current.levelling) latest.current.onLevel(at, cell);
      else latest.current.onTap(at, cell);
    };
    const down = (e: PointerEvent): void => {
      if (e.pointerType === 'touch') fingers.add(e.pointerId);
      if (fingers.size > 1) {
        hand().merkeZweiFinger();
        if (leads !== null) hand().brich();
        leads = null;
        outside = null;
        beyond = null;
        across = false;
        return;
      }
      at = latest.current.active;
      const shown = latest.current.crossing;
      if (e.button === 0 && crosses(e)) {
        beyond = [e.clientX, e.clientY];
        // Der erste Tipp zeigt das Band, der zweite dorthin baut es; mit der Maus ist es schon beim Zeigen zu sehen.
        const [goal, hit] = [shown?.spots.at(-1), hitAt(e)];
        ready = goal !== undefined && hit !== null && Math.hypot(hit.x - goal.x, hit.z - goal.z) < 1.5;
        return;
      }
      const s = e.button === 0 ? spot(e) : null;
      outside = !s && e.button === 0 && latest.current.onOutside ? [e.clientX, e.clientY] : null;
      if (!s) return;
      latest.current.onHover?.(null);
      // Beim Ansehen wechselt erst das Antippen den Platz, nicht schon das Schieben.
      if (!pans()) go(s.area);
      leads = e.pointerId;
      from = [e.clientX, e.clientY];
      moved = false;
      if (!pans()) hand().druecke(s.cell);
    };
    const move = (e: PointerEvent): void => {
      if (leads === null) {
        if (e.pointerType === 'mouse' && e.buttons === 0 && e.target === el) {
          at = latest.current.active;
          if (crosses(e)) return;
          const s = spot(e);
          if (s && !pans()) go(s.area);
          hand().setzeZeiger(s && s.area === at ? s.cell : null);
          latest.current.onHover?.(s ? null : hitAt(e));
        }
        return;
      }
      if (e.pointerId !== leads) return;
      if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) > TAP_PX) moved = true;
      if (!moved || pans()) return;
      const s = spot(e, true);
      const over = crosses(e);
      // Beim Verlassen noch bis zum Rand; danach bleibt der Weg hier, wie er ist.
      if (s && !(over && across)) hand().ziehe(s.cell, s.x, s.y);
      if (over && !across) crosses(e);
      across = over;
    };
    const up = (e: PointerEvent): void => {
      fingers.delete(e.pointerId);
      if (beyond && leads === null) {
        const tapped = Math.hypot(e.clientX - beyond[0], e.clientY - beyond[1]) <= TAP_PX;
        beyond = null;
        if (tapped && ready) latest.current.onCross?.();
        return;
      }
      if (outside && leads === null) {
        const hit = Math.hypot(e.clientX - outside[0], e.clientY - outside[1]) <= TAP_PX ? hitAt(e) : null;
        outside = null;
        swallow = hit !== null && e.pointerType === 'touch';
        if (hit) latest.current.onOutside?.(hit.x, hit.z);
        return;
      }
      if (e.pointerId !== leads) return;
      leads = null;
      // Auch ein Tipp auf den Platz öffnet Karten (etwa die eines Lagers) unter dem Finger: der Klick danach träfe sie.
      swallow = e.pointerType === 'touch';
      if (across) {
        across = false;
        latest.current.onCross?.();
        return;
      }
      if (pans()) {
        const s = moved ? null : spot(e);
        if (s) {
          go(s.area);
          tap(s.cell);
        }
        return;
      }
      const s = spot(e, true);
      if (!s) return void hand().brich();
      hand().lasseLos(s.cell);
      if (e.pointerType === 'touch') hand().setzeZeiger(null);
    };
    const cancel = (e: PointerEvent): void => {
      fingers.delete(e.pointerId);
      outside = null;
      beyond = null;
      across = false;
      if (e.pointerId !== leads) return;
      leads = null;
      hand().brich();
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('touchend', touchEnd, { passive: false });
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('touchend', touchEnd);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, [camera, gl, runner, surface, passiv]);

  const [form, stuff] = useMemo(() => [new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new MeshBasicMaterial({ transparent: true, opacity: 0.62, depthWrite: false })], []);
  useEffect(() => () => {
    form.dispose();
    stuff.dispose();
  }, [form, stuff]);
  const drawn = useRef('');
  // Ein neuer Stand zählt von vorn; sonst bliebe das alte Geisterbild stehen.
  useEffect(() => void (drawn.current = ''), [runner, bauers]);
  const pin = useMemo(() => {
    const made = new Mesh(new ConeGeometry(0.45, 1.1, 4).rotateX(Math.PI), new MeshBasicMaterial({ color: '#21d4fd' }));
    made.visible = false;
    return made;
  }, []);
  useEffect(() => () => {
    pin.geometry.dispose();
    pin.material.dispose();
  }, [pin]);
  useFrame(() => {
    const bauer = bauers[active]!;
    const hill = runner.works.hills[active]!;
    const at = bauer.zeiger;
    pin.visible = marker && at !== null;
    // Über den Häusern, damit man ihn auch dahinter sieht.
    if (at !== null) {
      const { corner, side } = hill.area;
      pin.position.set(corner.x + (at % side) + 0.5, heightOf(hill.site, at) / 100 + 4, corner.z + Math.floor(at / side) + 0.5);
    }
    const mesh = ghost.current;
    // `runner.version` steigt auch mit jedem Puls; so wandern die Marken über den bedienten Häusern mit.
    const { heap, ditch, outside, crossing } = latest.current;
    const key = `${active}:${bauer.stand}:${selected?.area}:${selected?.id}:${runner.version}:${heap}:${ditch?.join()}:${outside && Object.values(outside).join()}:${crossing && crossing.spots.map((s) => `${s.x},${s.z}`).join()}:${crossing?.good}`;
    if (!mesh || drawn.current === key) return;
    drawn.current = key;
    const m = new Matrix4();
    let n = 0;
    /** Ein Kästchen über dem Feld (x, y) eines Platzes, `dx` und `dz` verschieben es im Feld. */
    const box = (area: number, cell: number, bottom: number, tall: number, color: string, wide = 0.92, deep = 0.92, dx = 0, dz = 0): void => {
      if (n >= MAX_GHOST) return;
      const { corner, side } = runner.works.hills[area]!.area;
      mesh.setMatrixAt(n, m.makeScale(wide, tall, deep).setPosition(corner.x + (cell % side) + 0.5 + dx, bottom, corner.z + Math.floor(cell / side) + 0.5 + dz));
      mesh.setColorAt(n++, new Color(color));
    };
    const ground = (area: number, cell: number): number => heightOf(runner.works.hills[area]!.site, cell) / 100 + BED_Y;
    /** So weit reicht der Träger: ein Rahmen am Boden, dazu eine Marke über jeder bedienten Werkstatt. */
    const reach = (area: number, cellAt: number, width: number, height: number, far: number, served: readonly BuildingNode[]): void => {
      const { side } = runner.works.hills[area]!.area;
      const [x, y] = [cellAt % side, Math.floor(cellAt / side)];
      const [x0, y0, x1, y1] = [Math.max(0, x - far - 1), Math.max(0, y - far - 1), Math.min(side - 1, x + width + far), Math.min(side - 1, y + height + far)];
      const edge = (cx: number, cy: number, w: number, d: number, dx: number, dz: number): void => box(area, cy * side + cx, ground(area, cy * side + cx), 0.14, '#ffe14d', w, d, dx, dz);
      for (let cx = x0; cx <= x1; cx++) {
        edge(cx, y0, 1, 0.24, 0, -0.38);
        edge(cx, y1, 1, 0.24, 0, 0.38);
      }
      for (let cy = y0; cy <= y1; cy++) {
        edge(x0, cy, 0.24, 1, -0.38, 0);
        edge(x1, cy, 0.24, 1, 0.38, 0);
      }
      for (const b of served) box(area, b.at, ground(area, b.at) + 2.6, 0.45, '#ffe14d', 0.6, 0.6, (b.type.width - 1) / 2, (b.type.height - 1) / 2);
    };
    const { bahn, haeuser, falsch, weg, anfang, zeiger } = bauer.vorschau;
    if (outside) {
      const { x, z, width, depth, bottom, tall, good } = outside;
      mesh.setMatrixAt(n, m.makeScale(width - 0.08, tall, depth - 0.08).setPosition(x + width / 2, bottom, z + depth / 2));
      mesh.setColorAt(n++, new Color(good ? '#35d07f' : '#ff4b3a'));
    }
    for (const { x, y, z } of crossing?.spots ?? []) {
      if (n >= MAX_GHOST) break;
      mesh.setMatrixAt(n, m.makeScale(0.94, 0.2, 0.94).setPosition(x, y + BED_Y, z));
      mesh.setColorAt(n++, new Color(crossing!.good ? '#35d07f' : '#ff4b3a'));
    }
    for (const c of bahn) box(active, c.at, ground(active, c.at) + (c.bridge ? 0.5 : 0), 0.18, '#35d07f');
    for (const cell of falsch) box(active, cell, ground(active, cell), 0.2, '#ff4b3a');
    for (const cell of weg) box(active, cell, ground(active, cell), 0.3, '#ff9a2e');
    if (anfang !== null) box(active, anfang, ground(active, anfang), 0.35, '#ffe14d');
    const { side } = hill.area;
    for (const h of haeuser) {
      const place = h.geht && zeiger !== null && bauer.werkzeug.art === 'haus' ? foreseeHere(hill, h.type, zeiger, bauer.werkzeug.ware) : null;
      const good = h.geht && typeof place !== 'string';
      const { width, height } = BUILDINGS[h.type]!;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const cell = h.at + y * side + x;
        box(active, cell, place && typeof place !== 'string' ? place.level / 100 : ground(active, cell), ghostHeight(h.type), good ? '#35d07f' : '#ff4b3a');
      }
      const far = reachOf(h.type);
      if (far !== undefined && h.at % side <= side - width) {
        const near = [...hill.site.buildings.values()].filter((b) => b.type.kind === 'machine' && gap(b.at, b.type, h.at, BUILDINGS[h.type]!, side) <= far);
        reach(active, h.at, width, height, far, near);
      }
    }
    const store = selected ? runner.works.store(selected) : null;
    if (selected && store?.type.reach !== undefined) reach(selected.area, store.at, store.type.width, store.type.height, store.type.reach, store.near);
    // Umriss der Halde, die hier entstünde.
    if (heap !== undefined && zeiger !== null && !hill.heapAt(zeiger)) {
      const { at, size } = hill.heapPlace(zeiger, heap);
      const color = hill.foreseeHeap(zeiger, heap) === null ? '#35d07f' : '#ff4b3a';
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        if (x > 0 && y > 0 && x < size - 1 && y < size - 1) continue;
        const cell = at + y * side + x;
        box(active, cell, ground(active, cell), 0.35, color);
      }
    }
    for (const cell of ditch ?? []) box(active, cell, ground(active, cell), 0.16, '#3fb8ff');
    if (zeiger !== null && haeuser.length === 0) box(active, zeiger, ground(active, zeiger), 0.08, '#ffe14d');
    mesh.count = n;
    mesh.visible = n > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={ghost} args={[form, stuff, MAX_GHOST]} frustumCulled={false} visible={false} />
      <primitive object={pin} />
    </>
  );
}

/** So hoch zeichnet das Geisterbild ein Haus (Meter). */
export const ghostHeight = (type: number): number => (type === BUILDING.quarry || type === BUILDING.warehouse ? 2.4 : type === BUILDING['stack-yard'] ? 0.8 : 1.5);

/** Freie Felder zwischen zwei Häusern, wie der Kern sie für den Träger zählt. */
function gap(a: number, sizeA: { width: number; height: number }, b: number, sizeB: { width: number; height: number }, side: number): number {
  const one = (from: number, size: number, other: number, width: number): number => Math.max(other - (from + size), from - (other + width), 0);
  return Math.max(one(a % side, sizeA.width, b % side, sizeB.width), one(Math.floor(a / side), sizeA.height, Math.floor(b / side), sizeB.height));
}

const MAX_GHOST = 900;
