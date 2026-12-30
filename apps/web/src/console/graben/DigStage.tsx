/*
 * Bühne der Graben-Probe `#/graben`: Figur zu Fuß, Kamera wie in der offenen Welt, Zielring am Boden. Eingaben liest sie an der
 * Stelle, an der später auch die offene Welt gräbt: nach den Eingaben, vor der Bewegung der Figur.
 */
import type { FigureSpec } from '@brett-und-blatt/engine';
import {
  DUNG_REACH, growTimes, manured, alongTrail, feed, findFarms, nextStageAt, settle, stroke, tend, towards, trace, type HoeChoice, type Beast, type FarmCells, type FarmGround, type Farms, type Fed, type Herd, type Piece, type Plot, type Point, type StrokeRefusal, type TendRefusal,
} from '@brett-und-blatt/farmen';
import { heightAt, type MaterialId } from '@brett-und-blatt/gelaende';
import { DigPointer, hitGround, inReach, spotAhead, withinReach, type Choice, type Deed, type DigWork, type Spot } from '@brett-und-blatt/graben';
import { TouchCluster, type HudPlacement } from '@brett-und-blatt/hud';
import type { ActionDef } from '@brett-und-blatt/hud/light';
import { AvatarRig3D, WorldInputManager, WorldTouchControls, prefersReducedMotion, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { EffektSchicht, EffektVorrat } from '@brett-und-blatt/welt3d/effekte';
import { FARBKURVE, GrafikRegler, useGrafikDpr } from '@brett-und-blatt/welt3d/grafik';
import { clampElevation, orbitCamera, zoomOrbit } from '@brett-und-blatt/welt3d/light';
import { Sonne } from '@brett-und-blatt/welt3d/sonne';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, Vector3, type Mesh, type MeshBasicMaterial, type PerspectiveCamera } from 'three';
import { AnimalMesh } from './AnimalMesh';
import { FarmMesh, farmGeometry } from './FarmMesh';
import { GroundMesh } from './GroundMesh';
import { START, TILES_OUT, walk } from './meadow';
import { HOF_HUDS, PROBE_HUD } from './probeHud';
import { FARM_AREA, WILD } from './useFarm';

export interface DigStageProps {
  work: DigWork;
  figure: FigureSpec;
  chosen: Choice;
  /** Gewähltes Hofwerkzeug; `null` = graben und schütten. */
  piece: Piece | null;
  /** Was die Hacke sät. */
  seed: HoeChoice;
  farm: { current: FarmCells };
  onFarm: (cells: FarmCells) => void;
  plot: { current: Plot };
  onPlot: (plot: Plot) => void;
  herd: { current: Herd };
  onHerd: (herd: Herd) => void;
  /** Gefüttert: gelockt, Nachwuchs oder warum nicht. */
  onFed: (fed: Exclude<Fed, { done: 'nothing' }>) => void;
  onRefusal: (refusal: StrokeRefusal | TendRefusal | 'far') => void;
  /** Ein Fenster oder Menü liegt über der Welt. */
  paused: boolean;
  touch: boolean;
  placement: HudPlacement | null;
  onSlotStep: (delta: -1 | 1) => void;
  onDeeds: (deeds: Deed[]) => void;
  /** Farbe der Brocken je Stoff als 0xRRGGBB. */
  colorOf: (material: MaterialId) => number;
}

const WALK = 4.2;
const RUN = 7;
/** So weit sucht ein Zielstrahl den Boden (Meter). */
const RAY_M = 60;
const SKY = '#bfe0ee';
const SUN = [0.55, 0.75, 0.35] as const;
const thumbs = (hud: typeof PROBE_HUD) => hud.modes[0]!.touchActions.map((id) => hud.actions.find((a) => a.id === id)!);
/** Der Wasserspiegel liegt weit unter der Probewiese. */
const DRY_CM = -5000;
const SHOVEL = { kind: 'schaufel', headColor: '#aeb4bb' } as const;
const HOE = { kind: 'spitzhacke', headColor: '#aeb4bb' } as const;
const HAMMER = { kind: 'schlaegel', headColor: '#8a8f96' } as const;

function Scene({ manager, pointer, work, figure, chosen, piece, seed, farm, onFarm, plot, onPlot, herd, onHerd, onFed, onRefusal, paused, onDeeds, colorOf, zoom }: DigStageProps & {
  manager: WorldInputManager;
  pointer: DigPointer;
  zoom: { current: number };
}) {
  const canvas = useThree((s) => s.gl.domElement);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const ground = useMemo(() => new GroundMesh(work, TILES_OUT), []);
  const effects = useMemo(() => new EffektVorrat({ ruhig: prefersReducedMotion() }), []);
  const self = useRef({ ...START, yaw: 0, pitch: 0.42 });
  const pose = useRef<AvatarPoseRefState>({ pos: [START.x, START.y, START.z], vel: [0, 0, 0], yaw: Math.PI, grounded: true, action: null });
  const ring = useRef<Mesh>(null);
  const ray = useMemo(() => new Vector3(), []);
  const swingUntil = useRef(0);
  const hof = useMemo(() => new FarmMesh(), []);
  const farmGround: FarmGround = useMemo(() => ({ field: work, waterCm: DRY_CM }), [work]);
  /** Stand, aus dem das Netz gebaut ist. */
  const drawn = useRef<{ cells: FarmCells; plot: Plot; until: number; changes: number; work: DigWork } | null>(null);
  /** Beim laufenden Drücken schon gemeldet. */
  const told = useRef(false);
  const beasts = useMemo(() => new AnimalMesh(), []);
  useEffect(() => () => beasts.dispose(), [beasts]);
  const farms = useRef<Farms>({ pens: [], fields: [], openEnds: [] });
  const trail = useRef<Point[]>([]);
  /** Wo die folgenden Tiere gerade laufen; gesichert wird erst, wenn sie bleiben. */
  const walking = useRef(new Map<Beast, { x: number; z: number; yaw: number }>());
  /** Dieses Drücken galt einem Tier oder dem Boden; `null` = Taste ist los. */
  const press = useRef<'animal' | 'ground' | null>(null);
  useEffect(() => () => {
    hof.dispose();
    drawn.current = null;
  }, [hof]);

  useEffect(() => {
    ground.use(work);
    self.current = { ...START, yaw: 0, pitch: 0.42 };
    pose.current.yaw = Math.PI;
  }, [ground, work]);
  useEffect(() => () => ground.dispose(), [ground]);
  useEffect(() => manager.attach(canvas, window), [manager, canvas]);
  useEffect(() => pointer.attach(window, (t) => t === canvas || (t instanceof Element && t.classList.contains('w3d-touch-swipe'))), [pointer, canvas]);
  useEffect(() => {
    if (paused) pointer.clear();
  }, [paused, pointer]);

  /** Boden unter einer Bildstelle (−1 bis 1), gesehen von der Kamera des letzten Bilds. */
  const under = (x: number, y: number): Spot | null => {
    ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    return hitGround(work, [camera.position.x, camera.position.y, camera.position.z], [ray.x, ray.y, ray.z], RAY_M);
  };

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const s = self.current;
    const sample = manager.sample(dt);
    s.yaw += sample.input.lookDelta[0];
    s.pitch = clampElevation(s.pitch - sample.input.lookDelta[1]);

    const now = performance.now();
    const held = paused ? null : pointer.held(now);
    const feet: Spot = { x: s.x, z: s.z };
    const ahead = spotAhead(feet, s.yaw);
    let aim: Spot | null = ahead;
    if (held?.at) {
      const box = canvas.getBoundingClientRect();
      aim = under(((held.at.x - box.left) / box.width) * 2 - 1, 1 - ((held.at.y - box.top) / box.height) * 2);
    } else if (document.pointerLockElement === canvas) aim = withinReach(feet, under(0, 0) ?? ahead);
    const digs = !paused && (held?.kind === 'dig' || sample.edge.primaryHeld);
    const dumps = !paused && !digs && (held?.kind === 'dump' || sample.edge.secondaryHeld);

    const clockNow = Date.now();
    if (!(digs || dumps)) press.current = null;
    else if (press.current === null) {
      press.current = 'ground';
      if (digs && aim && inReach(feet, aim)) {
        const fed = feed({ herd: herd.current, plot: plot.current, farms: farms.current, wild: WILD, aim, now: clockNow });
        if (fed.done !== 'nothing') {
          press.current = 'animal';
          swingUntil.current = now + 320;
          if (fed.done !== 'refused') {
            onHerd(fed.herd);
            onPlot(fed.plot);
          }
          onFed(fed);
        }
      }
    }
    // Wer füttert, gräbt und baut dabei nicht.
    const onGround = press.current !== 'animal';
    const deeds = work.step(delta, { dig: digs && !piece && onGround, dump: dumps && !piece && onGround ? chosen : null, aim, feet });
    if (!(digs || dumps)) told.current = false;
    else if (piece && aim && onGround) {
      let refusal: StrokeRefusal | TendRefusal | 'far' | null = inReach(feet, aim) ? null : 'far';
      if (!refusal) {
        const before = { cells: farm.current, plot: plot.current };
        const done = stroke({ cells: farm.current, area: FARM_AREA, ground: farmGround, piece, take: dumps, aim, feet });
        refusal = done.refusal;
        if (done.cells !== farm.current) onFarm(done.cells);
        // Die Hacke sät gleich und erntet, was reif ist.
        if ((piece === 'field' || piece === 'hive') && !dumps) {
          const tended = tend({ cells: farm.current, plot: plot.current, area: FARM_AREA, ground: farmGround, seed: seed === 'well' || seed === 'hive' ? 'grain' : seed, aim, now: clockNow,
            manured: manured(herd.current, farms.current, aim.x, aim.z, DUNG_REACH) });
          refusal ??= tended.refusal;
          if (tended.plot !== plot.current) onPlot(tended.plot);
        }
        if (farm.current !== before.cells || plot.current !== before.plot) swingUntil.current = now + 320;
      }
      if (refusal && !told.current) {
        told.current = true;
        onRefusal(refusal);
      }
    }
    const last = drawn.current;
    if (!last || last.cells !== farm.current || last.plot !== plot.current || clockNow >= last.until || last.changes !== work.changes || last.work !== work) {
      drawn.current = { cells: farm.current, plot: plot.current, until: nextStageAt(plot.current, clockNow, growTimes(farm.current, farmGround)) ?? Infinity, changes: work.changes, work };
      farms.current = findFarms(farm.current, FARM_AREA, farmGround);
      hof.show(farmGeometry(farm.current, farms.current, work, plot.current, clockNow, growTimes(farm.current, farmGround)));
    }
    // Folgende Tiere laufen der Figur nach und bleiben, wo sie in ein Gehege mit Platz kommen.
    trace(trail.current, feet);
    let rank = 0;
    let moved = herd.current;
    herd.current.animals.forEach((beast, index) => {
      if (beast.home) return;
      const from = walking.current.get(beast) ?? { x: beast.x, z: beast.z, yaw: 0 };
      const to = alongTrail(trail.current, 1.5 + 1.1 * rank++) ?? from;
      const next = towards(from, to, RUN * dt);
      const yaw = Math.hypot(next.x - from.x, next.z - from.z) > 0.005 ? Math.atan2(next.x - from.x, next.z - from.z) : from.yaw;
      const spot = { ...next, yaw };
      walking.current.set(beast, spot);
      const there = { ...beast, x: spot.x, z: spot.z };
      const stay = settle({ animals: moved.animals.map((b, k) => (k === index ? there : b)), away: moved.away }, farms.current);
      if (stay.animals[index]!.home) moved = stay;
    });
    if (moved !== herd.current) onHerd(moved);
    beasts.show(herd.current, WILD, (beast) => walking.current.get(beast) ?? { x: beast.x, z: beast.z, yaw: (beast.x * 7 + beast.z * 3) % 6.28 }, work, clockNow, clock.elapsedTime);
    for (const deed of deeds) {
      if (deed.kind !== 'dug' && deed.kind !== 'dumped') continue;
      const at = [deed.i * 2, work.cm(deed.i, deed.j) / 100 + 0.15, deed.j * 2] as const;
      effects.spritzer(at, colorOf(deed.material));
      swingUntil.current = now + 320;
    }
    if (deeds.length > 0) onDeeds(deeds);
    ground.update();

    const [mx, mz] = paused ? [0, 0] : sample.input.move;
    const speed = (sample.input.sprintHeld ? RUN : WALK) / Math.max(1, Math.hypot(mx, mz));
    const vx = (mx * Math.cos(s.yaw) - mz * Math.sin(s.yaw)) * speed;
    const vz = (-mx * Math.sin(s.yaw) - mz * Math.cos(s.yaw)) * speed;
    const next = walk(s, work, vx, vz, !paused && sample.input.jumpHeld, dt, (x, z) => farm.current[`${x},${z}`] === 'fence');
    const p = pose.current;
    p.vel = [(next.x - s.x) / Math.max(dt, 0.001), next.vy, (next.z - s.z) / Math.max(dt, 0.001)];
    p.pos = [next.x, next.y, next.z];
    p.grounded = next.grounded;
    // Beim Graben blickt die Figur zur Grabstelle, sonst dorthin, wohin sie geht.
    const face = (digs || dumps) && aim ? [aim.x - next.x, aim.z - next.z] : Math.hypot(vx, vz) > 0.2 ? [vx, vz] : null;
    if (face) {
      const want = Math.atan2(face[0]!, face[1]!);
      p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * (1 - Math.exp(-dt * 12));
    }
    p.action = now < swingUntil.current ? 'bauen' : null;
    Object.assign(s, next);

    const view = orbitCamera({ feet: [s.x, s.y, s.z], yaw: s.yaw, elevation: s.pitch, distance: zoom.current, ground: (x, z) => heightAt(work, x, z) });
    camera.position.set(...view.position);
    camera.lookAt(...view.target);
    camera.updateMatrixWorld();

    const mark = ring.current;
    if (mark) {
      mark.visible = aim !== null;
      if (aim) {
        mark.position.set(aim.x, heightAt(work, aim.x, aim.z) + 0.12, aim.z);
        mark.scale.setScalar(digs || dumps ? 1 + 0.08 * Math.sin(clock.elapsedTime * 14) : 1);
        (mark.material as MeshBasicMaterial).color.set(inReach(feet, aim) ? '#ffffff' : '#d9563f');
      }
    }
  });

  return (
    <>
      <primitive object={ground.root} />
      <primitive object={hof.root} />
      <primitive object={beasts.root} />
      <AvatarRig3D spec={figure} poseRef={pose} heldTool={piece === 'field' ? HOE : piece ? HAMMER : SHOVEL} />
      <EffektSchicht vorrat={effects} />
      <mesh ref={ring} name="ziel" rotation-x={-Math.PI / 2} renderOrder={2}>
        <ringGeometry args={[0.8, 1, 32]} />
        <meshBasicMaterial transparent opacity={0.85} depthTest={false} side={DoubleSide} />
      </mesh>
    </>
  );
}

export default function DigStage(props: DigStageProps) {
  const { paused, touch, placement, onSlotStep } = props;
  const zoom = useRef(7);
  const step = useRef(onSlotStep);
  step.current = onSlotStep;
  const manager = useMemo(
    () => new WorldInputManager({
      padLayout: { hud: true, dpad: 'hud' },
      onToolStep: (delta) => step.current(delta),
      onZoom: (steps) => {
        zoom.current = zoomOrbit(zoom.current, steps);
      },
    }),
    [],
  );
  const pointer = useMemo(() => new DigPointer(), []);
  const dpr = useGrafikDpr();
  useEffect(() => manager.setSuspended(paused), [manager, paused]);

  const press = (action: ActionDef, down: boolean) => {
    if (action.worldInput === 'jump' || action.worldInput === 'primary' || action.worldInput === 'secondary') manager.setTouchButton(action.worldInput, down);
  };
  const zones = placement?.rects;

  return (
    <div className="grb-stage" onContextMenu={(e) => e.preventDefault()}>
      <Canvas dpr={dpr} shadows camera={{ fov: 55, near: 0.1, far: 400 }} gl={{ ...FARBKURVE, antialias: true, powerPreference: 'high-performance' }}>
        <GrafikRegler />
        <color attach="background" args={[SKY]} />
        <fog attach="fog" args={[SKY, 90, 260]} />
        <hemisphereLight args={['#fff7e4', '#7d8a58', 1.3]} />
        <Sonne richtung={SUN} intensity={2} />
        <Scene {...props} manager={manager} pointer={pointer} zoom={zoom} />
      </Canvas>
      {placement && zones && (
        <WorldTouchControls
          manager={manager}
          forceShow={touch}
          zones={{ ...(zones.touchMove ? { move: zones.touchMove } : {}), ...(zones.touchActions ? { actions: zones.touchActions } : {}) }}
          mirrored={placement.mirrored}
          swipeLook
          swipeHold
          cluster={<TouchCluster actions={thumbs(props.piece ? HOF_HUDS[props.seed] : PROBE_HUD)} onPress={press} mirrored={placement.mirrored} factor={placement.factor} />}
        />
      )}
    </div>
  );
}
