/*
 * Drei-Plattformen-Kamera-Rig (#1611, W1 #1613): steuert `third`, `first`, `side25d`, `topdown`
 * und `vrDiorama` imperativ in `useFrame` ohne React-Neurendern.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import {
  PerspectiveCamera,
  Raycaster,
  Vector3,
  type Group,
  type Object3D,
} from 'three';
import {
  computeDioramaTransform,
  createCameraRigState,
  stepCameraRig,
  type WorldCameraConfig,
  type WorldCameraTarget,
} from '../light/cameraMath';
import type { Vec3, WorldCameraMode } from '../light/types';
import { ComfortShade, prefersReducedMotion } from './ComfortShade';

export { prefersReducedMotion };

export interface WorldCameraRigProps {
  mode: WorldCameraMode;
  targetRef: RefObject<WorldCameraTarget | null>;
  obstaclesRef?: RefObject<readonly Object3D[] | null>;
  dioramaGroupRef?: RefObject<Group | null>;
  dioramaBounds?: { center: Vec3; span: number; tableCenter?: Vec3; tableWidth?: number };
  comfortVignetteRef?: RefObject<number | null>;
  config?: WorldCameraConfig;
}

export function WorldCameraRig({
  mode,
  targetRef,
  obstaclesRef,
  dioramaGroupRef,
  dioramaBounds,
  comfortVignetteRef,
  config,
}: WorldCameraRigProps) {
  const { camera, gl } = useThree();
  const rigRef = useRef(createCameraRigState());

  const scratch = useMemo(
    () => ({
      raycaster: new Raycaster(),
      origin: new Vector3(),
      dir: new Vector3(),
    }),
    [],
  );

  useFrame((_, dt) => {
    const reduced = config?.reducedMotion ?? prefersReducedMotion();
    if (gl.xr.isPresenting) {
      // In aktiver VR-Sitzung lenkt das Headset die Kamera; im Diorama wird nur der Tisch-Maßstab angepasst.
      if (mode === 'vrDiorama' && dioramaGroupRef?.current && dioramaBounds) {
        const t = computeDioramaTransform(
          dioramaBounds.center,
          dioramaBounds.span,
          dioramaBounds.tableCenter,
          dioramaBounds.tableWidth,
        );
        dioramaGroupRef.current.scale.setScalar(t.scale);
        dioramaGroupRef.current.position.set(t.position[0], t.position[1], t.position[2]);
      } else if (dioramaGroupRef?.current && dioramaGroupRef.current.scale.x !== 1) {
        // Ich-Ansicht in VR (#2063): nach dem Tischmodell wieder die Welt in ihrer Größe.
        dioramaGroupRef.current.scale.setScalar(1);
        dioramaGroupRef.current.position.set(0, 0, 0);
      }
      return;
    }

    const target = targetRef.current;
    if (!target) return;

    let obstacleDistance: number | null = null;
    if (mode === 'third' && obstaclesRef?.current && obstaclesRef.current.length > 0) {
      const thirdHeight = config?.thirdHeight ?? 1.45;
      const desiredDist = config?.thirdDistance ?? 4.8;
      const camPitch = Math.max(-1.15, Math.min(0.45, target.pitch - 0.18));
      const cosP = Math.cos(camPitch);
      // Richtung vom Fokus zur Kamera.
      scratch.dir.set(Math.sin(target.yaw) * cosP, -Math.sin(camPitch), Math.cos(target.yaw) * cosP).normalize();
      scratch.origin.set(target.pos[0], target.pos[1] + thirdHeight, target.pos[2]);
      scratch.raycaster.set(scratch.origin, scratch.dir);
      scratch.raycaster.near = 0.15;
      scratch.raycaster.far = desiredDist;
      const hits = scratch.raycaster.intersectObjects(obstaclesRef.current as Object3D[], true);
      if (hits.length > 0) obstacleDistance = hits[0]!.distance;
    }

    const next = stepCameraRig(
      rigRef.current,
      mode,
      target,
      dt,
      { ...config, reducedMotion: reduced },
      obstacleDistance,
    );
    rigRef.current = next;

    camera.position.set(next.position[0], next.position[1], next.position[2]);
    camera.lookAt(next.lookAt[0], next.lookAt[1], next.lookAt[2]);
    if (camera instanceof PerspectiveCamera && Math.abs(camera.fov - next.fov) > 0.05) {
      camera.fov = next.fov;
      camera.updateProjectionMatrix();
    }
  });

  return <ComfortShade {...(comfortVignetteRef ? { levelRef: comfortVignetteRef } : {})} {...(config?.reducedMotion !== undefined ? { reducedMotion: config.reducedMotion } : {})} />;
}
