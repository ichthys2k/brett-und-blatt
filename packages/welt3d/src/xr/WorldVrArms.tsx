/*
 * Eigene Arme in VR: je Controller ein Klötzchen-Arm (Oberarm, Unterarm, Hand) von der Schulter unter dem Kopf bis zur
 * Hand am Controller. Die Rechnung steht ohne three in `light/vrArms.ts`. Lage von Kopf und Controllern kommt jedes Bild
 * aus dem XR-Bild im Bezugsraum der Sitzung (derselbe wie für die Welt), die Arme hängen deshalb auf Canvas-Ebene.
 * Schreibt zusätzlich den Unterarm je Hand nach `forearmsRef`, damit die Palette des HUD dort hängen kann.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import { BoxGeometry, Group, Mesh, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { armFromGrip, segmentPose, vrArmDims, yawOfDirection, type VrArmLook, type VrHand } from '../light';

export interface VrForearm {
  elbow: readonly [number, number, number];
  wrist: readonly [number, number, number];
}

export interface WorldVrArmsProps {
  look: VrArmLook;
  /** Statur der Figur (`kind`, `gross`, `klein`). */
  build?: string;
  /** Schreibziel für den Unterarm je Hand (Ellbogen, Handgelenk); `null` je Hand, solange der Controller fehlt. */
  forearmsRef?: RefObject<{ left?: VrForearm | null; right?: VrForearm | null }>;
}

const UP = new Vector3(0, 1, 0);
const tmpDir = new Vector3();
const tmpQuat = new Quaternion();

interface ArmMeshes {
  group: Group;
  upper: Mesh;
  lower: Mesh;
  hand: Mesh;
}

function placeBox(mesh: Mesh, a: readonly [number, number, number], b: readonly [number, number, number], thick: number): void {
  const s = segmentPose(a, b);
  mesh.position.set(...s.center);
  tmpDir.set(...s.dir);
  mesh.quaternion.setFromUnitVectors(UP, tmpDir);
  mesh.scale.set(thick, Math.max(s.length, 0.001), thick);
}

/** Klötzchen-Arme an den Controllern (nur Controller mit Griff-Lage; Handtracking zeigt das Gerät selbst). */
export function WorldVrArms({ look, build, forearmsRef }: WorldVrArmsProps) {
  const gl = useThree((s) => s.gl);
  const dims = useMemo(() => vrArmDims(build), [build]);
  const parts = useMemo(() => {
    const geo = new BoxGeometry(1, 1, 1);
    const mats = {
      skin: new MeshLambertMaterial({ color: look.skin }),
      upper: new MeshLambertMaterial({ color: look.upper }),
      lower: new MeshLambertMaterial({ color: look.lower }),
    };
    const make = (): ArmMeshes => {
      const group = new Group();
      group.visible = false;
      const box = (m: MeshLambertMaterial, name: string) => {
        const mesh = new Mesh(geo, m);
        mesh.name = name;
        mesh.frustumCulled = false;
        group.add(mesh);
        return mesh;
      };
      return { group, upper: box(mats.upper, 'arm-oben'), lower: box(mats.lower, 'arm-unten'), hand: box(mats.skin, 'hand') };
    };
    return { geo, mats, arms: { left: make(), right: make() } as Record<VrHand, ArmMeshes> };
    // Farben setzt der Effekt darunter ohne Neuaufbau.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    parts.mats.skin.color.set(look.skin);
    parts.mats.upper.color.set(look.upper);
    parts.mats.lower.color.set(look.lower);
  }, [parts, look.skin, look.upper, look.lower]);
  useEffect(
    () => () => {
      parts.geo.dispose();
      Object.values(parts.mats).forEach((m) => m.dispose());
      if (forearmsRef?.current) {
        forearmsRef.current.left = null;
        forearmsRef.current.right = null;
      }
    },
    [parts, forearmsRef],
  );

  useFrame((state, _dt, frame) => {
    const xrFrame = frame as XRFrame | undefined;
    const session = gl.xr.getSession();
    const space = gl.xr.getReferenceSpace();
    const viewer = xrFrame && space ? xrFrame.getViewerPose(space) : undefined;
    for (const hand of ['left', 'right'] as const) {
      const arm = parts.arms[hand];
      const source = session ? [...session.inputSources].find((x) => x.handedness === hand && x.gripSpace && !x.hand) : undefined;
      const gripPose = source?.gripSpace && xrFrame && space ? xrFrame.getPose(source.gripSpace, space) : undefined;
      if (!viewer || !gripPose) {
        arm.group.visible = false;
        if (forearmsRef?.current) forearmsRef.current[hand] = null;
        continue;
      }
      const hp = viewer.transform.position;
      const hq = viewer.transform.orientation;
      // Blickrichtung des Kopfes (-z gedreht), nur die Waagerechte zählt für die Schulter.
      const fx = -2 * (hq.x * hq.z + hq.w * hq.y);
      const fz = -(1 - 2 * (hq.x * hq.x + hq.y * hq.y));
      const gp = gripPose.transform.position;
      const go = gripPose.transform.orientation;
      const pose = armFromGrip([hp.x, hp.y, hp.z], yawOfDirection([fx, 0, fz]), hand, { pos: [gp.x, gp.y, gp.z], quat: [go.x, go.y, go.z, go.w] }, dims);
      placeBox(arm.upper, pose.shoulder, pose.elbow, dims.thick);
      placeBox(arm.lower, pose.elbow, pose.wrist, dims.thick * 0.92);
      // Handklotz: am Griff, etwas gestreckt in Fingerrichtung.
      arm.hand.position.set(...pose.hand);
      tmpQuat.set(go.x, go.y, go.z, go.w);
      arm.hand.quaternion.copy(tmpQuat);
      arm.hand.scale.set(dims.handSize * 0.8, dims.handSize * 0.55, dims.handSize);
      arm.group.visible = true;
      if (forearmsRef?.current) forearmsRef.current[hand] = { elbow: pose.elbow, wrist: pose.wrist };
    }
  });

  return (
    <>
      <primitive object={parts.arms.left.group} />
      <primitive object={parts.arms.right.group} />
    </>
  );
}
