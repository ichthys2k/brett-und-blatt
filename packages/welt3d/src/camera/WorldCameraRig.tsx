/*
 * Drei-Plattformen-Kamera-Rig (#1611, W1 #1613): steuert `third`, `first`, `side25d`, `topdown`
 * und `vrDiorama` imperativ in `useFrame` ohne React-Neurendern.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  BackSide,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  ShaderMaterial,
  SphereGeometry,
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

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

const VIGNETTE_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const VIGNETTE_FRAG = /* glsl */ `
uniform float uVignette;
varying vec3 vDir;
void main() {
  float forward = -vDir.z;
  float edge = 1.0 - smoothstep(0.55, 0.92, forward);
  gl_FragColor = vec4(0.0, 0.0, 0.0, edge * uVignette * 0.9);
}`;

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
  const smoothVignette = useRef(0);

  const scratch = useMemo(
    () => ({
      raycaster: new Raycaster(),
      origin: new Vector3(),
      dir: new Vector3(),
    }),
    [],
  );

  const shade = useMemo(() => {
    const geom = new SphereGeometry(0.32, 24, 16);
    const mat = new ShaderMaterial({
      uniforms: { uVignette: { value: 0 } },
      vertexShader: VIGNETTE_VERT,
      fragmentShader: VIGNETTE_FRAG,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: BackSide,
    });
    const mesh = new Mesh(geom, mat);
    mesh.renderOrder = 100;
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  }, []);

  useEffect(
    () => () => {
      shade.geometry.dispose();
      (shade.material as ShaderMaterial).dispose();
    },
    [shade],
  );

  useFrame((_, dt) => {
    const reduced = config?.reducedMotion ?? prefersReducedMotion();
    const targetVignette = reduced ? 0 : Math.max(0, Math.min(1, comfortVignetteRef?.current ?? 0));
    smoothVignette.current += (targetVignette - smoothVignette.current) * Math.min(1, dt * 8);
    const vignetteMat = shade.material as ShaderMaterial;
    vignetteMat.uniforms.uVignette!.value = smoothVignette.current;
    shade.visible = gl.xr.isPresenting && smoothVignette.current > 0.01;
    if (shade.visible) {
      camera.getWorldPosition(shade.position);
      camera.getWorldQuaternion(shade.quaternion);
    }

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

  return <primitive object={shade} />;
}
