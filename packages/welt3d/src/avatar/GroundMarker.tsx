/*
 * Bodenkreis als Tiefenhilfe (#1759 M0): ein weicher Schattenkreis auf dem Boden unter der Figur,
 * optional mit Lotlinie, damit man beim Springen die Landestelle abschätzen kann.
 * Der Boden unter der Figur kommt am Boden aus der Pose, in der Luft aus einem Strahl nach unten
 * gegen `obstaclesRef`. Arbeitet imperativ in `useFrame` (kein React-State pro Bild).
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import { DoubleSide, Group, Mesh, Raycaster, Vector3, type Object3D } from 'three';
import { GROUND_MARKER_BASE_RADIUS, groundMarkerLook } from '../light/groundMarker';
import type { AvatarPoseRefState } from './AvatarRig3D';

export interface GroundMarkerProps {
  poseRef: RefObject<AvatarPoseRefState>;
  /** Objekte, auf denen die Figur landen kann (für den Strahl nach unten). */
  obstaclesRef?: RefObject<readonly Object3D[] | null>;
  /** Schaltbar; Standard an. */
  enabled?: boolean;
  /** Lotlinie zusätzlich zum Kreis (nur in der Luft sichtbar). */
  plumb?: boolean;
  radius?: number;
  color?: string;
}

const DOWN = new Vector3(0, -1, 0);
const MAX_RAY = 30;

export function GroundMarker({
  poseRef,
  obstaclesRef,
  enabled = true,
  plumb = false,
  radius = GROUND_MARKER_BASE_RADIUS,
  color = '#2b2118',
}: GroundMarkerProps) {
  const groupRef = useRef<Group>(null);
  const discRef = useRef<Mesh>(null);
  const plumbRef = useRef<Mesh>(null);
  const caster = useMemo(() => {
    const r = new Raycaster();
    r.far = MAX_RAY;
    return r;
  }, []);
  const origin = useMemo(() => new Vector3(), []);

  useFrame(() => {
    const group = groupRef.current;
    const disc = discRef.current;
    if (!group || !disc) return;
    if (!enabled) {
      group.visible = false;
      return;
    }
    const pose = poseRef.current;
    const [x, y, z] = pose.pos;
    let groundY = Number.NaN;
    if (pose.grounded) {
      groundY = y;
    } else if (obstaclesRef?.current && obstaclesRef.current.length > 0) {
      origin.set(x, y + 0.3, z);
      caster.set(origin, DOWN);
      const hit = caster.intersectObjects(obstaclesRef.current as Object3D[], true)[0];
      if (hit) groundY = hit.point.y;
    } else {
      groundY = 0;
    }

    const look = groundMarkerLook(y - groundY, radius);
    group.visible = look.opacity > 0.01;
    if (!group.visible) return;
    group.position.set(x, groundY + 0.02, z);
    disc.scale.setScalar(look.radius);
    (disc.material as { opacity: number }).opacity = look.opacity;

    const line = plumbRef.current;
    if (line) {
      const show = plumb && look.plumbLength > 0;
      line.visible = show;
      if (show) {
        line.scale.set(1, look.plumbLength, 1);
        line.position.set(0, look.plumbLength / 2, 0);
      }
    }
  });

  return (
    <group ref={groupRef} name="bodenkreis" visible={false} renderOrder={2}>
      <mesh ref={discRef} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} depthWrite={false} side={DoubleSide} />
      </mesh>
      <mesh ref={plumbRef} visible={false}>
        <cylinderGeometry args={[0.012, 0.012, 1, 6]} />
        <meshBasicMaterial color={color} transparent opacity={0.45} depthWrite={false} />
      </mesh>
    </group>
  );
}
