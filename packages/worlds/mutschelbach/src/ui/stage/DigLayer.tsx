import { MATERIALS } from '@brett-und-blatt/gelaende';
import { DigPointer, MATERIAL_COLORS, REACH_M, hitGround, inReach, spotAhead, tappedTree, treeInWay, treeOnWay, withinReach, type Deed, type Spot, type TreeSpot } from '@brett-und-blatt/graben';
import { prefersReducedMotion, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { EffektSchicht, EffektVorrat } from '@brett-und-blatt/welt3d/effekte';
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, type RefObject } from 'react';
import { DoubleSide, Vector3, type Group, type Mesh, type MeshBasicMaterial } from 'three';
import { terrainSource } from '../../abbau';
import { forestSource, treePlace } from '../../forst';
import { treesAround, type DigBinding } from '../../graben';
import { areaOf, digSiteAt } from '../../grabgebiete';
import type { Welt } from '../../welt';
import { Boulders } from './Boulders';
import { JobsLayer } from './JobsLayer';
import { FallingTrees } from './FallingTrees';
import { OreRocks, Stations } from './Stations';
import type { Frame } from './frame/types';

/** Ein Bild lang graben: nach den Eingaben, vor der Bewegung der Figur. */
export type DigStep = (frame: Frame) => void;

export interface DigSceneProps {
  binding: DigBinding;
  /** Die Figur steht am Gebiet, der Modus „graben“ gilt. */
  active: boolean;
  /** Gemeint ist gerade ein Baum, wie zuletzt über `onTree` gemeldet. */
  tree: boolean;
  /** Ein Fenster liegt über der Welt. */
  paused: boolean;
  onNear: (near: boolean) => void;
  onDeeds: (deeds: Deed[]) => void;
  onTree: (tree: boolean) => void;
}

/** So weit sucht ein Zielstrahl den Boden (Meter). */
const RAY_M = 60;
const SWING_MS = 320;
const WOOD = 0xd8b27a;
const COLORS = new Map(MATERIALS.map(({ id, key }) => [id, Number.parseInt(MATERIAL_COLORS[key]!.slice(1), 16)]));

/** Gräbt, schüttet, fällt und pflanzt am eigenen Gebiet und zeichnet Zielring, Brocken und fallende Bäume. */
export function DigLayer({ binding, active, paused, onNear, onDeeds, onTree, welt, pose, stepRef }: DigSceneProps & {
  welt: Welt;
  pose: RefObject<AvatarPoseRefState>;
  stepRef: RefObject<DigStep | null>;
}) {
  const { work, chosen } = binding;
  const ground = binding.ground ?? work;
  const canvas = useThree((s) => s.gl.domElement);
  const camera = useThree((s) => s.camera);
  const pointer = useMemo(() => new DigPointer(), []);
  const effects = useMemo(() => new EffektVorrat({ ruhig: prefersReducedMotion() }), []);
  const ring = useRef<Mesh>(null);
  const ray = useMemo(() => new Vector3(), []);
  const near = useRef(false);
  const swingUntil = useRef(0);
  const aimed = useRef<{ aim: Spot; feet: Spot; working: boolean; tree: boolean } | null>(null);

  const fallingIn = useRef<Group>(null);
  const falling = useRef<FallingTrees | null>(null);
  const atTree = useRef(false);

  useEffect(() => {
    forestSource.set(work.forest, () => work.forestNow);
    return () => forestSource.set(null);
  }, [work]);
  useEffect(() => {
    terrainSource.set(ground);
    return () => terrainSource.set(null);
  }, [ground]);
  useEffect(() => {
    const trees = new FallingTrees(fallingIn.current!, welt.relief.y, (at) => effects.staub(at, { staerke: 3, groesse: 0.35 }));
    falling.current = trees;
    return () => trees.dispose();
  }, [welt, effects]);
  useEffect(() => () => {
    // Damit das nächste Bild „am Gebiet“ neu meldet, falls die Ebene stehen bleibt.
    near.current = false;
    onNear(false);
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

  stepRef.current = ({ s, smp, dt, xrSession, flug, fahrt, rodelt, gondelt, ritt, offen }) => {
    const here = (binding.near ? binding.near(s.pos[0], s.pos[2]) : digSiteAt(areaOf(work), s.pos[0], s.pos[2]) !== null) && !xrSession && !flug && !fahrt && !rodelt && !gondelt && !ritt;
    if (here !== near.current) {
      near.current = here;
      onNear(here);
    }
    const now = performance.now();
    const free = works && here && !offen;
    const held = free ? pointer.held(now) : null;
    const feet: Spot = { x: s.pos[0], z: s.pos[2] };
    const ahead = spotAhead(feet, s.yaw);
    const trees = free ? treesAround(work, welt.relief.y, feet, REACH_M) : [];
    let aim: Spot | null = ahead;
    let tree: TreeSpot | null = null;
    if (held?.at) {
      const box = canvas.getBoundingClientRect();
      const [from, to] = through(((held.at.x - box.left) / box.width) * 2 - 1, 1 - ((held.at.y - box.top) / box.height) * 2);
      aim = hitGround(work, from, to, RAY_M);
      tree = tappedTree(trees, from, to);
    } else {
      if (document.pointerLockElement) aim = withinReach(feet, hitGround(work, ...through(0, 0), RAY_M) ?? ahead);
      if (aim) tree = treeOnWay(trees, feet, aim);
    }
    if (aim) tree ??= treeInWay(trees, aim);
    const digs = free && (held?.kind === 'dig' || smp.edge.primaryHeld);
    const dumps = free && !digs && (held?.kind === 'dump' || smp.edge.secondaryHeld);
    // Wer schüttet oder pflanzt, meint den Boden.
    if (dumps) tree = null;
    if (tree) aim = tree;
    else if (aim && !dumps) aim = work.digAim(aim, feet);
    if ((tree !== null) !== atTree.current) {
      atTree.current = tree !== null;
      onTree(atTree.current);
    }
    aimed.current = free && aim ? { aim, feet, working: digs || dumps, tree: tree !== null } : null;

    // Auch ohne Eingabe: Lockeres rutscht weiter.
    const deeds = work.step(dt, { dig: digs, dump: dumps ? chosen : null, aim, feet, tree });
    for (const deed of deeds) {
      if (deed.kind === 'dug' || deed.kind === 'dumped') effects.spritzer([deed.i * 2, work.cm(deed.i, deed.j) / 100 + 0.15, deed.j * 2], COLORS.get(deed.material)!);
      else if (deed.kind === 'chopped' || deed.kind === 'felled') {
        const { x, z } = treePlace({ i: deed.i, j: deed.j, species: 1, stage: 3 });
        effects.spritzer([x, welt.relief.y(x, z) + 0.9, z], WOOD);
        if (deed.kind === 'felled' && !prefersReducedMotion()) falling.current?.add(deed, feet);
      } else if (deed.kind !== 'planted') continue;
      swingUntil.current = now + SWING_MS;
    }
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
      <Boulders work={work} welt={welt} />
      <JobsLayer work={work} pose={pose} />
      <Suspense fallback={null}>
        <Stations work={work} effects={effects} />
        <OreRocks work={work} welt={welt} />
      </Suspense>
      <mesh ref={ring} name="grabziel" rotation-x={-Math.PI / 2} renderOrder={2} visible={false}>
        <ringGeometry args={[0.8, 1, 32]} />
        <meshBasicMaterial transparent opacity={0.85} depthTest={false} side={DoubleSide} />
      </mesh>
    </>
  );
}
