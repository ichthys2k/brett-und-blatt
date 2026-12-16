/*
 * `figur3d`-Avatar-Rig für Echtzeit-Welten (#1611, W1 #1613):
 * mutiert Figur, Passtier und Gelenkposen direkt im `useFrame` (null React-`setState`-Aufrufe pro Frame).
 */
import { serializePlayerFigure, type FigureHead, type FigureSpec } from '@brett-und-blatt/engine';
import { buildFigure3d, type Figure3d, type Figure3dQuality } from '@brett-und-blatt/figur3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { Group, Vector3 } from 'three';
import {
  createFigureAnimState,
  createPetFollowState,
  figureAnimToMix,
  stepFigureAnim,
  stepPetFollow,
  type FigureAnimState,
  type PetFollowConfig,
  type PetFollowState,
} from '../light/anim';
import type { Vec3 } from '../light/types';
import { prefersReducedMotion } from '../camera/WorldCameraRig';

export interface AvatarPoseRefState {
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  grounded: boolean;
  action?: string | null;
  /** Optional vorgegebener Haupt-Clip aus dem Netz (`WorldNet`, #1616). */
  clip?: string | null;
}

export interface AvatarRigRuntimeOptions {
  height?: number;
  showPet?: boolean;
  quality?: Figure3dQuality;
  head?: FigureHead;
  bot?: boolean;
  outline?: boolean;
  seed?: number;
  reducedMotion?: boolean;
  initialPos?: Vec3;
  initialYaw?: number;
  petConfig?: PetFollowConfig;
}

export interface AvatarRigRuntime {
  person: Figure3d;
  pet: Figure3d | null;
  personGroup: Group;
  petGroup: Group | null;
  personAnim: FigureAnimState;
  petAnim: FigureAnimState | null;
  petFollow: PetFollowState | null;
  reducedMotion: boolean;
  petConfig: PetFollowConfig;
}

function measureFit(figure: Figure3d, scale: number): [number, number, number] {
  const centre = new Vector3();
  figure.bounds.getCenter(centre);
  return [-centre.x * scale, -figure.bounds.min.y * scale, -centre.z * scale];
}

/** Baut Kind + optionales Passtier einmalig als wiederverwendbare Three.js-Laufzeit. */
export function createAvatarRigRuntime(spec: FigureSpec, options: AvatarRigRuntimeOptions = {}): AvatarRigRuntime {
  const height = options.height ?? 1.35;
  const quality = options.quality ?? 'einfach';
  const outline = options.outline ?? true;
  const seed = options.seed ?? 0x57454c54;
  const reducedMotion = options.reducedMotion ?? prefersReducedMotion();
  const initialPos: Vec3 = options.initialPos ?? [0, 0, 0];
  const initialYaw = options.initialYaw ?? 0;
  const petConfig = options.petConfig ?? {};

  const person = buildFigure3d(spec, {
    who: 'person',
    quality,
    outline,
    ...(options.head ? { head: options.head } : {}),
    ...(options.bot ? { bot: true } : {}),
  });
  const personSize = new Vector3();
  person.bounds.getSize(personSize);
  const scale = height / Math.max(1e-6, personSize.y);
  const personOffset = measureFit(person, scale);
  person.root.scale.setScalar(scale);
  person.root.position.set(personOffset[0], personOffset[1], personOffset[2]);

  const personGroup = new Group();
  personGroup.name = 'welt3d-avatar-person';
  personGroup.position.set(initialPos[0], initialPos[1], initialPos[2]);
  personGroup.rotation.y = initialYaw;
  personGroup.add(person.root);

  let pet: Figure3d | null = null;
  let petGroup: Group | null = null;
  let petAnim: FigureAnimState | null = null;
  let petFollow: PetFollowState | null = null;

  if (options.showPet !== false && spec.pet.kind !== 'keins') {
    const builtPet = buildFigure3d(spec, { who: 'pet', quality, outline });
    if (builtPet.pet) {
      pet = builtPet;
      const petOffset = measureFit(builtPet, scale);
      builtPet.root.scale.setScalar(scale);
      builtPet.root.position.set(petOffset[0], petOffset[1], petOffset[2]);
      petFollow = createPetFollowState(initialPos, initialYaw, petConfig);
      petGroup = new Group();
      petGroup.name = 'welt3d-avatar-pet';
      petGroup.position.set(petFollow.pos[0], petFollow.pos[1], petFollow.pos[2]);
      petGroup.rotation.y = petFollow.yaw;
      petGroup.add(builtPet.root);
      petAnim = createFigureAnimState('pet', seed ^ 0x9e3779b9);
    } else {
      builtPet.dispose();
    }
  }

  return {
    person,
    pet,
    personGroup,
    petGroup,
    personAnim: createFigureAnimState('person', seed),
    petAnim,
    petFollow,
    reducedMotion,
    petConfig,
  };
}

/** Schreitet die Posen von Mensch und Passtier imperativ um `dt` Sekunden fort (ohne React-State). */
export function stepAvatarRigRuntime(runtime: AvatarRigRuntime, pose: AvatarPoseRefState, dt: number): void {
  const safeDt = Number.isFinite(dt) && dt >= 0 ? Math.min(dt, 0.25) : 0;
  const dtMs = safeDt * 1000;

  runtime.personGroup.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
  runtime.personGroup.rotation.y = pose.yaw;

  const personClip = pose.clip && pose.clip.length > 0 ? pose.clip : null;
  runtime.personAnim = stepFigureAnim(
    runtime.personAnim,
    {
      vel: pose.vel,
      grounded: pose.grounded,
      action: pose.action ?? null,
      reducedMotion: runtime.reducedMotion,
      ...(personClip ? { forcedClip: personClip } : {}),
    },
    dtMs,
  );

  const personMix = figureAnimToMix(runtime.personAnim);
  runtime.person.pose(personMix.clipId, personMix.ms, {
    ...(personMix.from ? { from: personMix.from } : {}),
    ...(personMix.over ? { over: personMix.over } : {}),
  });

  if (runtime.pet && runtime.petGroup && runtime.petAnim && runtime.petFollow) {
    runtime.petFollow = stepPetFollow(
      runtime.petFollow,
      pose.pos,
      pose.yaw,
      pose.grounded,
      safeDt,
      runtime.petConfig,
    );
    runtime.petGroup.position.set(runtime.petFollow.pos[0], runtime.petFollow.pos[1], runtime.petFollow.pos[2]);
    runtime.petGroup.rotation.y = runtime.petFollow.yaw;

    runtime.petAnim = stepFigureAnim(
      runtime.petAnim,
      {
        vel: runtime.petFollow.vel,
        grounded: runtime.petFollow.grounded,
        action: pose.action ?? null,
        reducedMotion: runtime.reducedMotion,
      },
      dtMs,
    );

    const petMix = figureAnimToMix(runtime.petAnim);
    runtime.pet.pose(petMix.clipId, petMix.ms, {
      ...(petMix.from ? { from: petMix.from } : {}),
      ...(petMix.over ? { over: petMix.over } : {}),
    });
  }
}

export function disposeAvatarRigRuntime(runtime: AvatarRigRuntime): void {
  runtime.person.dispose();
  runtime.personGroup.clear();
  runtime.pet?.dispose();
  runtime.petGroup?.clear();
}

export interface AvatarRig3DProps {
  spec: FigureSpec;
  poseRef: RefObject<AvatarPoseRefState | null>;
  clipRef?: RefObject<string>;
  hidePerson?: boolean;
  height?: number;
  showPet?: boolean;
  quality?: Figure3dQuality;
  head?: FigureHead;
  bot?: boolean;
  outline?: boolean;
  reducedMotion?: boolean;
  seed?: number;
  petConfig?: PetFollowConfig;
}

export function AvatarRig3D({
  spec,
  poseRef,
  clipRef,
  hidePerson = false,
  height = 1.35,
  showPet = true,
  quality = 'einfach',
  head,
  bot,
  outline = true,
  reducedMotion,
  seed,
  petConfig,
}: AvatarRig3DProps) {
  const containerRef = useRef<Group>(null);
  const runtimeRef = useRef<AvatarRigRuntime | null>(null);
  const specText = serializePlayerFigure(spec);

  useEffect(() => {
    const holder = containerRef.current;
    if (!holder) return;
    const initial = poseRef.current;
    const runtime = createAvatarRigRuntime(spec, {
      height,
      showPet,
      quality,
      outline,
      ...(head ? { head } : {}),
      ...(bot ? { bot: true } : {}),
      ...(reducedMotion !== undefined ? { reducedMotion } : {}),
      ...(seed !== undefined ? { seed } : {}),
      ...(petConfig !== undefined ? { petConfig } : {}),
      ...(initial ? { initialPos: initial.pos, initialYaw: initial.yaw } : {}),
    });
    runtime.personGroup.visible = !hidePerson;
    holder.add(runtime.personGroup);
    if (runtime.petGroup) holder.add(runtime.petGroup);
    if (initial) stepAvatarRigRuntime(runtime, initial, 0);
    if (clipRef) clipRef.current = runtime.personAnim.clip;
    runtimeRef.current = runtime;

    return () => {
      holder.remove(runtime.personGroup);
      if (runtime.petGroup) holder.remove(runtime.petGroup);
      disposeAvatarRigRuntime(runtime);
      runtimeRef.current = null;
    };
    // `spec` steckt vollständig in `specText`; `hidePerson` schaltet nur Sichtbarkeit ohne Neuaufbau.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specText, height, showPet, quality, head, bot, outline, reducedMotion, seed]);

  useEffect(() => {
    if (runtimeRef.current) runtimeRef.current.personGroup.visible = !hidePerson;
  }, [hidePerson]);

  useFrame((_, dt) => {
    const runtime = runtimeRef.current;
    const pose = poseRef.current;
    if (!runtime || !pose) return;
    runtime.personGroup.visible = !hidePerson;
    stepAvatarRigRuntime(runtime, pose, dt);
    if (clipRef) clipRef.current = runtime.personAnim.clip;
  });

  return <group ref={containerRef} name="welt3d-avatar-rig" />;
}
