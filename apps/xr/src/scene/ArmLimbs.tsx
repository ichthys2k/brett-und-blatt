/**
 * Gezeichnete Arme (Oberarm, Ellbogen, Unterarm) von der Schulter bis zur Hand. `OwnArms` zeigt die
 * eigenen in der Ich-Sicht der Brille; dieselben Arme tragen die Figuren der anderen (`Avatar.tsx`).
 * Rechnung in `arm-rig.ts`. Strahl und Finger gehen hindurch.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { elbowFor, shoulderFromHead, sleeveColor, type Side, type V3 } from '../arm-rig';
import { followYaw, yawOf } from '../avatar-rig';
import { presence } from '../presence';
import { trackedHand } from '../tracked-hand';
import { originToWorld } from '../xr-origin';

const UP = new Vector3(0, 1, 0);

export function createArm(color: string) {
  const material = new MeshStandardMaterial({ color, roughness: 0.8, emissive: color, emissiveIntensity: 0.25 });
  const tube = new CylinderGeometry(0.026, 0.034, 1, 10);
  const ball = new SphereGeometry(0.036, 12, 10);
  const upper = new Mesh(tube, material);
  const fore = new Mesh(tube, material);
  const joints = [new Mesh(ball, material), new Mesh(ball, material)];
  const group = new Group();
  group.add(upper, fore, ...joints);
  group.visible = false;
  group.traverse((o) => {
    o.raycast = () => undefined;
  });
  const a = new Vector3();
  const b = new Vector3();
  const segment = (mesh: Mesh, from: V3, to: V3) => {
    a.set(...from);
    b.set(...to).sub(a);
    const length = b.length();
    mesh.position.copy(a).addScaledVector(b, 0.5);
    mesh.scale.set(1, Math.max(length, 1e-4), 1);
    if (length > 1e-6) mesh.quaternion.setFromUnitVectors(UP, b.divideScalar(length));
  };
  return {
    group,
    /** Alle Lagen im System der Elterngruppe; `short` lässt den Unterarm vor der Hand enden. */
    update(shoulder: V3, hand: V3, bodyYaw: number, side: Side, short = 0) {
      const elbow = elbowFor(shoulder, hand, bodyYaw, side);
      const d = Math.hypot(hand[0] - elbow[0], hand[1] - elbow[1], hand[2] - elbow[2]);
      const k = d > 1e-6 ? Math.max(0, 1 - short / d) : 1;
      segment(upper, shoulder, elbow);
      segment(fore, elbow, [elbow[0] + (hand[0] - elbow[0]) * k, elbow[1] + (hand[1] - elbow[1]) * k, elbow[2] + (hand[2] - elbow[2]) * k]);
      joints[0]!.position.set(...shoulder);
      joints[1]!.position.set(...elbow);
      group.visible = true;
    },
    dispose() {
      material.dispose();
      tube.dispose();
      ball.dispose();
    },
  };
}

export function useArms(color: string) {
  const arms = useMemo(() => [createArm(color), createArm(color)] as const, [color]);
  useEffect(() => () => arms.forEach((a) => a.dispose()), [arms]);
  return arms;
}

/** Eigene Arme in der Ich-Sicht (nur in der Brille in VR; in Mixed Reality sieht man die echten). */
export function OwnArms() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const arms = useArms(sleeveColor(presence.figure));
  const body = useRef(Number.NaN);
  const tmp = useMemo(() => ({ p: new Vector3(), q: new Quaternion() }), []);
  useFrame((_, dt, frame: XRFrame | undefined) => {
    for (const arm of arms) arm.group.visible = false;
    const session = gl.xr.getSession();
    const space = gl.xr.getReferenceSpace();
    if (!frame || !session || !space) return;
    camera.getWorldPosition(tmp.p);
    camera.getWorldQuaternion(tmp.q);
    const headYaw = yawOf(tmp.q);
    body.current = Number.isNaN(body.current) ? headYaw : followYaw(body.current, headYaw, false, Math.min(dt, 0.1) * 4);
    const head: V3 = [tmp.p.x, tmp.p.y, tmp.p.z];
    for (const source of session.inputSources) {
      if (source.handedness !== 'left' && source.handedness !== 'right') continue;
      const local = trackedHand(frame, space, source);
      if (!local) continue;
      const side: Side = source.handedness === 'left' ? -1 : 1;
      const hand = originToWorld({ x: local[0], y: local[1], z: local[2] });
      // Vor der eigenen Hand enden, damit Controller bzw. Handmodell frei bleiben.
      arms[side < 0 ? 0 : 1].update(shoulderFromHead(head, body.current, side), hand, body.current, side, source.hand ? 0.02 : 0.07);
    }
  });
  return (
    <>
      <primitive object={arms[0].group} />
      <primitive object={arms[1].group} />
    </>
  );
}
