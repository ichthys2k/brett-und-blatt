import { MATERIALS } from '@brett-und-blatt/gelaende';
import { DigPointer, MATERIAL_COLORS, hitGround, inReach, spotAhead, withinReach, type Deed, type Spot } from '@brett-und-blatt/graben';
import { prefersReducedMotion, type AvatarPoseRefState } from '@brett-und-blatt/welt3d';
import { EffektSchicht, EffektVorrat } from '@brett-und-blatt/welt3d/effekte';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { DoubleSide, Vector3, type Mesh, type MeshBasicMaterial } from 'three';
import { terrainSource } from '../../abbau';
import { nearDigSite, type DigBinding } from '../../graben';
import type { Welt } from '../../welt';
import type { Frame } from './frame/types';

/** Ein Bild lang graben: nach den Eingaben, vor der Bewegung der Figur. */
export type DigStep = (frame: Frame) => void;

export interface DigSceneProps {
  binding: DigBinding;
  /** Die Figur steht am Gebiet, der Modus „graben“ gilt. */
  active: boolean;
  /** Ein Fenster liegt über der Welt. */
  paused: boolean;
  onNear: (near: boolean) => void;
  onDeeds: (deeds: Deed[]) => void;
}

/** So weit sucht ein Zielstrahl den Boden (Meter). */
const RAY_M = 60;
const SWING_MS = 320;
const COLORS = new Map(MATERIALS.map(({ id, key }) => [id, Number.parseInt(MATERIAL_COLORS[key]!.slice(1), 16)]));

/** Gräbt und schüttet am eigenen Gebiet und zeichnet Zielring und Brocken. */
export function DigLayer({ binding, active, paused, onNear, onDeeds, welt, pose, stepRef }: DigSceneProps & {
  welt: Welt;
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
  const near = useRef(false);
  const swingUntil = useRef(0);
  const aimed = useRef<{ aim: Spot; feet: Spot; working: boolean } | null>(null);

  useEffect(() => {
    terrainSource.set(work);
    return () => terrainSource.set(null);
  }, [work]);
  useEffect(() => () => onNear(false), [onNear]);
  const works = active && !paused;
  useEffect(() => {
    if (!works) return undefined;
    return pointer.attach(window, (t) => t === canvas || (t instanceof Element && t.classList.contains('w3d-touch-swipe')));
  }, [works, pointer, canvas]);

  /** Boden unter einer Bildstelle (−1 bis 1), gesehen von der Kamera des letzten Bilds. */
  const under = (x: number, y: number): Spot | null => {
    ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    return hitGround(work, [camera.position.x, camera.position.y, camera.position.z], [ray.x, ray.y, ray.z], RAY_M);
  };

  stepRef.current = ({ s, smp, dt, xrSession, flug, fahrt, rodelt, gondelt, ritt, offen }) => {
    const here = nearDigSite(s.pos[0], s.pos[2]) && !xrSession && !flug && !fahrt && !rodelt && !gondelt && !ritt;
    if (here !== near.current) {
      near.current = here;
      onNear(here);
    }
    const now = performance.now();
    const free = works && here && !offen;
    const held = free ? pointer.held(now) : null;
    const feet: Spot = { x: s.pos[0], z: s.pos[2] };
    const ahead = spotAhead(feet, s.yaw);
    let aim: Spot | null = ahead;
    if (held?.at) {
      const box = canvas.getBoundingClientRect();
      aim = under(((held.at.x - box.left) / box.width) * 2 - 1, 1 - ((held.at.y - box.top) / box.height) * 2);
    } else if (document.pointerLockElement) aim = withinReach(feet, under(0, 0) ?? ahead);
    const digs = free && (held?.kind === 'dig' || smp.edge.primaryHeld);
    const dumps = free && !digs && (held?.kind === 'dump' || smp.edge.secondaryHeld);
    aimed.current = free && aim ? { aim, feet, working: digs || dumps } : null;

    // Auch ohne Eingabe: Lockeres rutscht weiter.
    const deeds = work.step(dt, { dig: digs, dump: dumps ? chosen : null, aim, feet });
    for (const deed of deeds) {
      if (deed.kind !== 'dug' && deed.kind !== 'dumped') continue;
      effects.spritzer([deed.i * 2, work.cm(deed.i, deed.j) / 100 + 0.15, deed.j * 2], COLORS.get(deed.material)!);
      swingUntil.current = now + SWING_MS;
    }
    if (deeds.length > 0) onDeeds(deeds);
  };
  useEffect(() => () => {
    stepRef.current = null;
  }, [stepRef]);

  // Nach der Haltung der Figur (−1), vor ihrem Zeichnen (0).
  useFrame(({ clock }, delta) => {
    const now = aimed.current;
    const mark = ring.current;
    if (mark) mark.visible = now !== null;
    if (now && mark) {
      const { aim, feet, working } = now;
      mark.position.set(aim.x, welt.relief.y(aim.x, aim.z) + 0.12, aim.z);
      mark.scale.setScalar(working ? 1 + 0.08 * Math.sin(clock.elapsedTime * 14) : 1);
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
      <mesh ref={ring} name="grabziel" rotation-x={-Math.PI / 2} renderOrder={2} visible={false}>
        <ringGeometry args={[0.8, 1, 32]} />
        <meshBasicMaterial transparent opacity={0.85} depthTest={false} side={DoubleSide} />
      </mesh>
    </>
  );
}
