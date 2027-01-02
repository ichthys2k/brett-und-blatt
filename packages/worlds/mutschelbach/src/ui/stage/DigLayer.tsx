import { MATERIALS } from '@brett-und-blatt/gelaende';
import { CELL_M } from '@brett-und-blatt/gelaende';
import { absenkung } from '@brett-und-blatt/welt3d/kruemmung';
import { DigPointer, GRAB_M, REST_PX, distance, heapAhead, heapsNear, tappedHeap, MATERIAL_COLORS, REACH_M, hitGround, inReach, spotAhead, tappedTree, treeInWay, treeOnWay, withinReach, type Deed, type Spot } from '@brett-und-blatt/graben';
import { prefersReducedMotion, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import type { Heap } from '@brett-und-blatt/werkort';
import { EffektSchicht, EffektVorrat } from '@brett-und-blatt/welt3d/effekte';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { DoubleSide, Vector3, type Group, type Mesh, type MeshBasicMaterial } from 'three';
import { treePlace } from '../../forst';
import { treesAround, type DigBinding, type UseVerb } from '../../graben';
import { areaOf, digSiteAt } from '../../grabgebiete';
import type { Welt } from '../../welt';
import { wildSource, type WildWood } from '../../wildwald';
import { DugLand } from './DugLand';
import { FallingTrees } from './FallingTrees';
import type { Frame } from './frame/types';
import { OrderLayer } from './OrderLayer';
import type { PlanMark } from '../planMarks';

/** Ein Bild lang graben: nach den Eingaben, vor der Bewegung der Figur. */
export type DigStep = (frame: Frame) => void;

export type DigSpot = 'site' | 'tree' | 'heap' | null;

export interface DigSceneProps {
  binding: DigBinding;
  /** Die Figur steht am Gebiet oder an einem fällbaren Baum, der Modus „graben“ gilt. */
  active: boolean;
  /** Was die Grabetaste gerade tut, wie zuletzt über `onVerb` gemeldet. */
  verb: UseVerb;
  /** Ein Fenster liegt über der Welt. */
  paused: boolean;
  /** Am Grabungsgebiet, draußen an einem fällbaren Baum, an Abgelegtem oder an nichts davon. */
  onNear: (near: DigSpot) => void;
  /** Hier gibt es gerade etwas anderes zu benutzen: Dann bleibt es draußen bei der gewöhnlichen Bedienung. */
  busy: () => boolean;
  onDeeds: (deeds: Deed[]) => void;
  onVerb: (verb: UseVerb) => void;
  /** Marken der Geländeaufträge. */
  marks?: readonly PlanMark[];
  /** Beim Planen: Ecken auf dem Boden zeigen statt graben (Meter). `tapped`: gewählt, sonst nur darübergefahren. */
  pick?: ((x: number, z: number, tapped: boolean) => void) | undefined;
}

/** So weit sucht ein Zielstrahl den Boden (Meter). */
const RAY_M = 60;
const SWING_MS = 320;
/** Draußen gilt die Bedienung ab so nah an einem Baum (Meter), und erst weiter weg wieder nicht. */
const TREE_M = { on: 3.5, off: 7 } as const;
const WOOD = 0xd8b27a;
const COLORS = new Map(MATERIALS.map(({ id, key }) => [id, Number.parseInt(MATERIAL_COLORS[key]!.slice(1), 16)]));

/** Gräbt, schüttet, fällt und pflanzt am eigenen Gebiet und zeichnet Zielring, Brocken und fallende Bäume. */
export function DigLayer({ binding, marks, pick, active, paused, onNear, onDeeds, onVerb, busy, wood, welt, pose, stepRef, vr }: DigSceneProps & {
  vr: boolean;
  welt: Welt;
  /** Die Bäume der Welt, die man fällen darf. */
  wood: WildWood;
  pose: RefObject<AvatarPoseRefState>;
  stepRef: RefObject<DigStep | null>;
}) {
  const { work, chosen } = binding;
  const canvas = useThree((s) => s.gl.domElement);
  const camera = useThree((s) => s.camera);
  const pointer = useMemo(() => new DigPointer(), []);
  const effects = useMemo(() => new EffektVorrat({ ruhig: prefersReducedMotion() }), []);
  const ring = useRef<Mesh>(null);
  const ray = useMemo(() => new Vector3(), []);
  const near = useRef<DigSpot>(null);
  const swingUntil = useRef(0);
  const aimed = useRef<{ aim: Spot; feet: Spot; working: boolean; tree: boolean } | null>(null);

  const fallingIn = useRef<Group>(null);
  const falling = useRef<FallingTrees | null>(null);
  const verb = useRef<UseVerb>('dig');

  useEffect(() => {
    const trees = new FallingTrees(fallingIn.current!, welt.relief.y, (at) => effects.staub(at, { staerke: 3, groesse: 0.35 }));
    falling.current = trees;
    return () => trees.dispose();
  }, [welt, effects]);
  useEffect(() => () => {
    // Damit das nächste Bild „am Gebiet“ neu meldet, falls die Ebene stehen bleibt.
    near.current = null;
    onNear(null);
  }, [onNear]);
  const works = active && !paused;
  useEffect(() => {
    if (!works) return undefined;
    return pointer.attach(window, (t) => t === canvas || (t instanceof Element && t.classList.contains('w3d-touch-swipe')));
  }, [works, pointer, canvas]);

  /** Strahl durch eine Bildstelle (−1 bis 1), gesehen von der Kamera des letzten Bilds. */
  const through = (x: number, y: number) => {
    ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    return [camera.position.toArray(), ray.toArray()] as const;
  };
  /** Der Boden, wie er zu sehen ist: Mit Weltkrümmung (Probe) liegt er in der Ferne tiefer, sonst unverändert. */
  const aimField = () => ({ cm: (i: number, j: number) => work.cm(i, j) - Math.round(absenkung(i * CELL_M, j * CELL_M, camera.position) * 100) });
  /** Boden unter einer Stelle im Fenster; `null` = Bildmitte (gefangene Maus). */
  const groundAt = (at: { x: number; y: number } | null): Spot | null => {
    const box = canvas.getBoundingClientRect();
    return hitGround(aimField(), ...(at ? through(((at.x - box.left) / box.width) * 2 - 1, 1 - ((at.y - box.top) / box.height) * 2) : through(0, 0)), RAY_M);
  };

  const picks = useRef({ pick, groundAt });
  picks.current = { pick, groundAt };
  const hover = useRef<{ x: number; y: number } | null>(null);
  const picking = pick !== undefined && !paused;
  useEffect(() => {
    if (!picking) return undefined;
    const onScene = (t: EventTarget | null) => t === canvas || (t instanceof Element && t.classList.contains('w3d-touch-swipe'));
    let press: { id: number; x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      press = e.button === 0 && onScene(e.target) ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') hover.current = onScene(e.target) ? { x: e.clientX, y: e.clientY } : null;
    };
    // Ziehen dreht die Kamera; gewählt ist nur, was kurz angetippt wurde.
    const up = (e: PointerEvent) => {
      if (press?.id !== e.pointerId || Math.hypot(e.clientX - press.x, e.clientY - press.y) > REST_PX) return;
      press = null;
      const spot = picks.current.groundAt(document.pointerLockElement ? null : { x: e.clientX, y: e.clientY });
      if (spot) picks.current.pick?.(spot.x, spot.z, true);
    };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    return () => {
      hover.current = null;
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
    };
  }, [picking, canvas]);

  stepRef.current = ({ s, smp, dt, xrSession, flug, fahrt, rodelt, gondelt, ritt, offen }) => {
    const walks = !xrSession && !flug && !fahrt && !rodelt && !gondelt && !ritt;
    const site = walks && (binding.near ? binding.near(s.pos[0], s.pos[2]) : digSiteAt(areaOf(work), s.pos[0], s.pos[2]) !== null);
    const atWood = walks && !site && !busy() && wildSource.spots({ x: s.pos[0], z: s.pos[2] }, near.current === 'tree' ? TREE_M.off : TREE_M.on).length > 0;
    const mine = walks ? work.heaps.filter((h) => work.mayPick(h)) : [];
    const atHeap = walks && !site && !atWood && !busy() && heapsNear(mine, { x: s.pos[0], z: s.pos[2] }, near.current === 'heap' ? GRAB_M + 1 : GRAB_M).length > 0;
    const here = site ? 'site' : atWood ? 'tree' : atHeap ? 'heap' : null;
    if (here !== near.current) {
      near.current = here;
      onNear(here);
    }
    const now = performance.now();
    const free = works && here !== null && !offen && !picking;
    if (picking && (document.pointerLockElement || hover.current)) {
      const spot = groundAt(document.pointerLockElement ? null : hover.current);
      if (spot) pick!(spot.x, spot.z, false);
    }
    const held = free ? pointer.held(now) : null;
    const feet: Spot = { x: s.pos[0], z: s.pos[2] };
    const ahead = spotAhead(feet, s.yaw);
    const trees = free && here !== 'heap' ? treesAround(work, welt.relief.y, feet, REACH_M) : [];
    let aim: Spot | null = ahead;
    let tree: (typeof trees)[number] | null = null;
    let heap: Heap | null = null;
    if (held?.at) {
      const box = canvas.getBoundingClientRect();
      const [from, to] = through(((held.at.x - box.left) / box.width) * 2 - 1, 1 - ((held.at.y - box.top) / box.height) * 2);
      aim = hitGround(aimField(), from, to, RAY_M);
      if (aim) heap = tappedHeap(mine, aim, feet);
      tree = tappedTree(trees, from, to);
    } else {
      if (document.pointerLockElement) aim = withinReach(feet, hitGround(aimField(), ...through(0, 0), RAY_M) ?? ahead);
      if (aim) tree = treeOnWay(trees, feet, aim);
    }
    if (aim) tree ??= treeInWay(trees, aim);
    // Stehen Baum und Haufen beide vorn, gilt das Nähere; abgelegt wird neben der Figur, also stört es beim Fällen nicht.
    if (free && !held?.at) heap = heapAhead(mine, feet, s.yaw, here === 'heap');
    if (tree && heap) {
      if (held?.at || distance(feet, { x: heap[0] / 10, z: heap[1] / 10 }) < distance(feet, tree)) tree = null;
      else heap = null;
    }
    // Draußen wird nur gefällt, der Boden bleibt heil.
    const digs = free && (site || tree !== null || heap !== null) && (held?.kind === 'dig' || smp.edge.primaryHeld);
    const dumps = free && !digs && (held?.kind === 'dump' || smp.edge.secondaryHeld);
    // Wer schüttet oder pflanzt, meint den Boden.
    if (dumps) tree = heap = null;
    if (tree) aim = tree;
    else if (heap) aim = { x: heap[0] / 10, z: heap[1] / 10 };
    else if (aim && !dumps) aim = work.digAim(aim, feet);
    const does: UseVerb = tree ? 'chop' : heap ? 'pick' : 'dig';
    if (does !== verb.current) {
      verb.current = does;
      onVerb(does);
    }
    aimed.current = free && aim && (site || tree || heap) ? { aim, feet, working: digs || dumps, tree: tree !== null } : null;

    // Auch ohne Eingabe: Lockeres rutscht weiter.
    const deeds = work.step(dt, { dig: digs, dump: dumps ? chosen : null, aim, feet, tree, heap });
    const show = (deed: Deed, from: Spot): boolean => {
      if (deed.kind === 'dug' || deed.kind === 'dumped') effects.spritzer([deed.i * 2, work.cm(deed.i, deed.j) / 100 + 0.15, deed.j * 2], COLORS.get(deed.material)!);
      else if (deed.kind === 'chopped' || deed.kind === 'felled') {
        const { x, z } = treePlace({ i: deed.i, j: deed.j, species: 1, stage: 3 });
        effects.spritzer([x, welt.relief.y(x, z) + 0.9, z], WOOD);
        if (deed.kind === 'felled' && !prefersReducedMotion()) falling.current?.add(deed, from);
      } else if (deed.kind === 'wildChopped' || deed.kind === 'wildFelled') {
        effects.spritzer([deed.x, welt.relief.y(deed.x, deed.z) + 0.9, deed.z], WOOD);
        const stand = deed.kind === 'wildFelled' ? wildSource.at(Math.round(deed.x * 10), Math.round(deed.z * 10)) : null;
        if (stand && !prefersReducedMotion()) falling.current?.addWild(stand, from);
      } else return deed.kind === 'planted' || deed.kind === 'picked';
      return true;
    };
    for (const deed of deeds) if (show(deed, feet)) swingUntil.current = now + SWING_MS;
    for (const { deed } of work.takeOthers()) show(deed, feet);
    if (deeds.length > 0) onDeeds(deeds);
  };
  useEffect(() => () => {
    stepRef.current = null;
  }, [stepRef]);

  // Nach der Haltung der Figur (−1), vor ihrem Zeichnen (0).
  useFrame(({ clock }, delta) => {
    falling.current?.step(delta);
    const now = aimed.current;
    const mark = ring.current;
    if (mark) mark.visible = now !== null;
    if (now && mark) {
      const { aim, feet, working, tree } = now;
      mark.position.set(aim.x, welt.relief.y(aim.x, aim.z) + 0.12, aim.z);
      mark.scale.setScalar((tree ? 1.25 : 1) * (working ? 1 + 0.08 * Math.sin(clock.elapsedTime * 14) : 1));
      (mark.material as MeshBasicMaterial).color.set(inReach(feet, aim) ? '#ffffff' : '#d9563f');
      // Beim Graben blickt die Figur zur Grabstelle.
      if (working) {
        const want = Math.atan2(aim.x - feet.x, aim.z - feet.z);
        const p = pose.current;
        p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * (1 - Math.exp(-delta * 12));
      }
    }
    if (performance.now() < swingUntil.current) pose.current.action = 'bauen';
  }, -0.5);

  return (
    <>
      <EffektSchicht vorrat={effects} />
      <group ref={fallingIn} />
      {marks && marks.length > 0 && <OrderLayer marks={marks} />}
      <DugLand work={work} ground={binding.ground ?? work} wood={wood} welt={welt} pose={pose} effects={effects} vr={vr} tafeln={binding.riddles?.list} />
      <mesh ref={ring} name="grabziel" rotation-x={-Math.PI / 2} renderOrder={2} visible={false}>
        <ringGeometry args={[0.8, 1, 32]} />
        <meshBasicMaterial transparent opacity={0.85} depthTest={false} side={DoubleSide} />
      </mesh>
    </>
  );
}
