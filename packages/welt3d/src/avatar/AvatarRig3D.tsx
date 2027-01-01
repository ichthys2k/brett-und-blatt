/*
 * `figur3d`-Avatar-Rig für Echtzeit-Welten (#1611, W1 #1613):
 * mutiert Figur, Passtier und Gelenkposen direkt im `useFrame` (null React-`setState`-Aufrufe pro Frame).
 */
import { serializePlayerFigure, type FigureHead, type FigureSpec } from '@brett-und-blatt/engine';
import { buildFigure3d, type Figure3d, type Figure3dQuality } from '@brett-und-blatt/figur3d';
import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import {
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MeshToonMaterial,
  Vector3,
  type Material,
  type Object3D,
} from 'three';
import {
  createFigureAnimState,
  createPetFollowState,
  figureAnimToMix,
  stepFigureAnim,
  stepPetFollow,
  type FigureAnimInput,
  type FigureAnimState,
  type PetFollowConfig,
  type PetFollowState,
} from '../light/anim';
import type { MotionClipState } from '../light/motionClips';
import { createParaglider, type Paraglider } from './paraglider';
import type { Vec3 } from '../light/types';
import { prefersReducedMotion } from '../camera/WorldCameraRig';
import { figurEffekte, ruesteFigur, type FigurEffekte } from '../stoffe/figur';
import { sparGeraet } from '../grafik/store';
import {
  createHeldBlockAttachment,
  handBoneOf,
  syncHeldBlockOnAvatar,
  type HeldBlockHandle,
  type HeldToolSpec,
} from './heldBlock';

/** Sitzplätze auf einem Reittier (Greif): Lage der Figur und des Begleittiers, samt Neigung. Wird je Bild verändert. */
export interface ReitSitz {
  pos: [number, number, number];
  tier: [number, number, number];
  yaw: number;
  /** Drehung um die Querachse (rotation.x). */
  neigung: number;
  /** Drehung um die Längsachse (rotation.z). */
  rolle: number;
}

export interface AvatarPoseRefState {
  /** Sitzt die Figur auf einem Reittier, wird sie (und das Begleittier) hier gezeichnet statt bei `pos`. */
  sitz?: ReitSitz | null;
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  grounded: boolean;
  action?: string | null;
  /** Optional vorgegebener Haupt-Clip aus dem Netz (`WorldNet`, #1616). */
  clip?: string | null;
  /** Zustand des Bewegungskerns (#1819); wählt Hecht, Kante, Leiter, Wand, Eis, Fallen, Ducken u. a. (`clipForMotion`). */
  motion?: MotionClipState | null;
  motionInput?: FigureAnimInput['motionInput'];
  /** Aufblinken nach einem Treffer (0…1); bei „weniger Bewegung“ bleibt es aus. */
  blitz?: number;
  /** Raureif von den Füßen bis zu diesem Anteil der Höhe (0…1, 1 = ganz vereist). */
  frost?: number;
}

export interface AvatarRigRuntimeOptions {
  height?: number;
  showPet?: boolean;
  quality?: Figure3dQuality;
  head?: FigureHead;
  bot?: boolean;
  outline?: boolean;
  /** Umriss in Tusche (Sticker-Stil), je Teil ein gemeinsames Netz (`figur3d`). */
  tusche?: boolean;
  seed?: number;
  reducedMotion?: boolean;
  initialPos?: Vec3;
  initialYaw?: number;
  petConfig?: PetFollowConfig;
  /** Deckkraft 0..1 (< 1 schaltet Materialien für Geist-Figuren transparent). */
  opacity?: number;
  /** Optionale Tönungsfarbe (z. B. kühles Hellblau für Bestzeit-Geist). */
  tintColor?: string;
  /** Optionale Block-/Werkzeugfarbe am rechten Hand-Knochen (`foreArmR`). */
  heldBlockColor?: string | null;
  /** Materialien eigens anlegen, damit `setAvatarRigFade` die Deckkraft je Bild ändern kann (Schutzblase, #1837). */
  fadeable?: boolean;
}

export interface AvatarRigRuntime {
  /** Gleitschirm über der Figur; entsteht beim ersten Gleiten. */
  paraglider?: Paraglider;
  person: Figure3d;
  pet: Figure3d | null;
  personGroup: Group;
  petGroup: Group | null;
  personAnim: FigureAnimState;
  petAnim: FigureAnimState | null;
  petFollow: PetFollowState | null;
  reducedMotion: boolean;
  petConfig: PetFollowConfig;
  clonedMaterials: Material[];
  /** Zuletzt gesetzte Deckkraft (nur mit `fadeable`). */
  fade?: number;
  heldBlock: HeldBlockHandle;
  /** Uniforms der Figuren-Effekte (Treffer, Raureif) an den Stoffen der Figur. */
  effekte: FigurEffekte;
  /** Höhe der Figur in Metern, Maß für den Raureif. */
  height: number;
  /** Meldet der Nachrüstung nachgeladener Netze, dass die Figur abgebaut ist. */
  verwerfen: () => void;
}

function measureFit(figure: Figure3d, scale: number): [number, number, number] {
  const centre = new Vector3();
  figure.bounds.getCenter(centre);
  return [-centre.x * scale, -figure.bounds.min.y * scale, -centre.z * scale];
}

function applyAppearanceOverride(root: Group, opacity: number, tintColor?: string, force = false): Material[] {
  const isTransparent = Number.isFinite(opacity) && opacity < 0.999;
  const hasTint = typeof tintColor === 'string' && tintColor.length > 0;
  if (!isTransparent && !hasTint && !force) return [];

  const clampedOpacity = Math.max(0.05, Math.min(1, opacity));
  const tint = hasTint ? new Color(tintColor) : null;
  const cloned: Material[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof Mesh) || !obj.material) return;
    const convert = (src: Material): Material => {
      const mat = src.clone();
      if (isTransparent) {
        mat.transparent = true;
        mat.opacity = clampedOpacity;
        mat.depthWrite = false;
      }
      if (
        tint &&
        (mat instanceof MeshToonMaterial || mat instanceof MeshStandardMaterial || mat instanceof MeshBasicMaterial)
      ) {
        mat.color.lerp(tint, 0.55);
      }
      cloned.push(mat);
      return mat;
    };
    obj.material = Array.isArray(obj.material) ? obj.material.map(convert) : convert(obj.material);
  });

  return cloned;
}

const ohneRand = (root: Object3D): void => {
  root.traverse((o) => {
    if (o.name === 'figur.rand.umriss') o.visible = false;
  });
};

/** Baut Kind + optionales Passtier einmalig als wiederverwendbare Three.js-Laufzeit. */
export function createAvatarRigRuntime(spec: FigureSpec, options: AvatarRigRuntimeOptions = {}): AvatarRigRuntime {
  const height = options.height ?? 1.35;
  const quality = options.quality ?? 'einfach';
  const outline = options.outline ?? true;
  const tusche = options.tusche ?? false;
  const seed = options.seed ?? 0x57454c54;
  const reducedMotion = options.reducedMotion ?? prefersReducedMotion();
  const initialPos: Vec3 = options.initialPos ?? [0, 0, 0];
  const initialYaw = options.initialYaw ?? 0;
  const petConfig = options.petConfig ?? {};
  const opacity = options.opacity ?? 1;
  const tintColor = options.tintColor;
  // Auf schwachen Geräten weniger Ecken und kein weißer Sticker-Rand: Figuren sind dort ein großer Teil der Dreiecke.
  const grob = sparGeraet();

  const person = buildFigure3d(spec, {
    who: 'person',
    quality,
    outline,
    tusche,
    merge: true,
    grob,
    ...(options.head ? { head: options.head } : {}),
    ...(options.bot ? { bot: true } : {}),
  });
  const personSize = new Vector3();
  person.bounds.getSize(personSize);
  const scale = height / Math.max(1e-6, personSize.y);
  const personOffset = measureFit(person, scale);
  person.root.scale.setScalar(scale);
  person.root.position.set(personOffset[0], personOffset[1], personOffset[2]);

  const clonedMaterials: Material[] = applyAppearanceOverride(person.root, opacity, tintColor, options.fadeable === true);

  // Nach den Kopien: `clone` nimmt den Shader-Zusatz nicht mit.
  const effekte = figurEffekte();
  ruesteFigur(person.root, effekte);
  if (grob) ohneRand(person.root);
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
    const builtPet = buildFigure3d(spec, { who: 'pet', quality, outline, tusche, merge: true, grob });
    // Die gezeichneten Stile liefern keine Klötzchen-Teile, nur Netze.
    if (builtPet.root.children.length > 0) {
      pet = builtPet;
      if (grob) ohneRand(builtPet.root);
      const petOffset = measureFit(builtPet, scale);
      builtPet.root.scale.setScalar(scale);
      builtPet.root.position.set(petOffset[0], petOffset[1], petOffset[2]);
      clonedMaterials.push(...applyAppearanceOverride(builtPet.root, opacity, tintColor, options.fadeable === true));
      // Das Tier bekommt nur den Kantensaum.
      ruesteFigur(builtPet.root, figurEffekte());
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

  const heldBlock = createHeldBlockAttachment();
  syncHeldBlockOnAvatar(heldBlock, person.root, options.heldBlockColor);

  const runtime: AvatarRigRuntime = {
    person,
    pet,
    personGroup,
    petGroup,
    personAnim: createFigureAnimState('person', seed),
    petAnim,
    petFollow,
    reducedMotion,
    petConfig,
    clonedMaterials,
    heldBlock,
    effekte,
    height,
    verwerfen: () => void (verworfen = true),
  };
  // Kenney-Stil: Die Netze kommen erst später und teilen ihre Stoffe mit allen Figuren des Modells. Darum bekommt jede Figur
  // dann einmal eigene Kopien, an denen Treffer, Frost, Deckkraft und Tönung nur sie betreffen.
  let verworfen = false;
  void person.ready?.then(() => {
    if (verworfen) return;
    clonedMaterials.push(...applyAppearanceOverride(person.root, opacity, tintColor, true));
    ruesteFigur(person.root, effekte);
    runtime.fade = undefined;
  });
  return runtime;
}

/** Schreitet die Posen von Mensch und Passtier imperativ um `dt` Sekunden fort (ohne React-State). */
export function stepAvatarRigRuntime(runtime: AvatarRigRuntime, pose: AvatarPoseRefState, dt: number): void {
  const safeDt = Number.isFinite(dt) && dt >= 0 ? Math.min(dt, 0.25) : 0;
  const dtMs = safeDt * 1000;

  const sitz = pose.sitz ?? null;
  runtime.personGroup.position.set(...(sitz?.pos ?? pose.pos));
  runtime.personGroup.rotation.set(sitz?.neigung ?? 0, sitz?.yaw ?? pose.yaw, sitz?.rolle ?? 0, 'YXZ');

  const personClip = pose.clip && pose.clip.length > 0 ? pose.clip : null;
  runtime.personAnim = stepFigureAnim(
    runtime.personAnim,
    {
      vel: pose.vel,
      grounded: pose.grounded,
      action: pose.action ?? null,
      reducedMotion: runtime.reducedMotion,
      ...(personClip ? { forcedClip: personClip } : {}),
      ...(pose.motion ? { motion: pose.motion } : {}),
      ...(pose.motionInput ? { motionInput: pose.motionInput } : {}),
    },
    dtMs,
  );

  // Schirm über allen, die gleiten (auch Mitspieler, von denen nur der Clip bekannt ist); beim Fliegen in Aufwinden nicht.
  const offen = runtime.personAnim.clip === 'gleiten' && pose.motion?.glide?.mode !== 'fly';
  if (offen && !runtime.paraglider) {
    runtime.paraglider = createParaglider();
    runtime.personGroup.add(runtime.paraglider.group);
  }
  runtime.paraglider?.update(offen, safeDt);

  const { uStBlitz, uStFrost, uStFuss, uStHoehe } = runtime.effekte;
  uStBlitz.value = runtime.reducedMotion ? 0 : Math.max(0, Math.min(1, pose.blitz ?? 0));
  uStFrost.value = Math.max(0, Math.min(1, pose.frost ?? 0));
  if (uStFrost.value > 0) {
    runtime.personGroup.updateWorldMatrix(true, false);
    const welt = runtime.personGroup.matrixWorld.elements;
    uStFuss.value = welt[13]!;
    uStHoehe.value = runtime.height * Math.hypot(welt[4]!, welt[5]!, welt[6]!);
  }

  const personMix = figureAnimToMix(runtime.personAnim);
  runtime.person.pose(personMix.clipId, personMix.ms, {
    ...(personMix.from ? { from: personMix.from } : {}),
    ...(personMix.over ? { over: personMix.over } : {}),
  });

  if (runtime.pet && runtime.petGroup && runtime.petAnim && runtime.petFollow) {
    // Auf dem Reittier hat das Begleittier seinen eigenen Platz; sonst folgt es zu Fuß.
    runtime.petFollow = sitz
      ? { pos: [sitz.tier[0], sitz.tier[1], sitz.tier[2]], vel: [0, 0, 0], yaw: sitz.yaw, grounded: true }
      : stepPetFollow(runtime.petFollow, pose.pos, pose.yaw, pose.grounded, safeDt, runtime.petConfig);
    runtime.petGroup.position.set(runtime.petFollow.pos[0], runtime.petFollow.pos[1], runtime.petFollow.pos[2]);
    runtime.petGroup.rotation.set(sitz?.neigung ?? 0, runtime.petFollow.yaw, sitz?.rolle ?? 0, 'YXZ');

    runtime.petAnim = stepFigureAnim(
      runtime.petAnim,
      {
        vel: runtime.petFollow.vel,
        grounded: runtime.petFollow.grounded,
        action: sitz ? 'sitzen' : (pose.action ?? null),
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

/**
 * Setzt die Deckkraft (0..1) einer Runtime, die mit `fadeable` gebaut wurde. Unter 1 wird durchsichtig gezeichnet
 * (ohne Tiefenschreiben), bei 1 wieder voll deckend. Ändert nichts, wenn der Wert gleich blieb.
 */
export function setAvatarRigFade(runtime: AvatarRigRuntime, fade: number): void {
  const a = Number.isFinite(fade) ? Math.max(0, Math.min(1, fade)) : 1;
  if (runtime.fade === a) return;
  runtime.fade = a;
  const solid = a >= 0.999;
  for (const mat of runtime.clonedMaterials) {
    mat.transparent = !solid;
    mat.opacity = a;
    mat.depthWrite = solid;
  }
}

export function disposeAvatarRigRuntime(runtime: AvatarRigRuntime): void {
  runtime.verwerfen();
  runtime.heldBlock.dispose();
  runtime.paraglider?.dispose();
  for (const mat of runtime.clonedMaterials) mat.dispose();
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
  /** Umriss in Tusche (Sticker-Stil), je Teil ein gemeinsames Netz (`figur3d`). */
  tusche?: boolean;
  reducedMotion?: boolean;
  seed?: number;
  petConfig?: PetFollowConfig;
  opacity?: number;
  tintColor?: string;
  heldBlockColor?: string | null;
  /** Werkzeug in der Hand statt des Würfels (Welten-Ausbau 3.D, #1841). */
  heldTool?: HeldToolSpec | null;
  /** Bekommt den Unterarm der rechten Hand, damit die Welt Werkzeuge vieler Figuren in einem Aufruf zeichnen kann. */
  handBoneRef?: RefObject<Object3D | null>;
  /** Deckkraft je Bild (0..1) aus einem Ref, ohne Neuaufbau; die Figur wird dafür mit eigenen Materialien gebaut (#1837). */
  fadeRef?: RefObject<number>;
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
  tusche = false,
  reducedMotion,
  seed,
  petConfig,
  opacity,
  tintColor,
  heldBlockColor,
  heldTool,
  handBoneRef,
  fadeRef,
}: AvatarRig3DProps) {
  const fadeable = fadeRef !== undefined;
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
      tusche,
      ...(head ? { head } : {}),
      ...(bot ? { bot: true } : {}),
      ...(reducedMotion !== undefined ? { reducedMotion } : {}),
      ...(seed !== undefined ? { seed } : {}),
      ...(petConfig !== undefined ? { petConfig } : {}),
      ...(opacity !== undefined ? { opacity } : {}),
      ...(tintColor !== undefined ? { tintColor } : {}),
      ...(heldBlockColor !== undefined ? { heldBlockColor } : {}),
      ...(fadeable ? { fadeable } : {}),
      ...(initial ? { initialPos: initial.pos, initialYaw: initial.yaw } : {}),
    });
    runtime.personGroup.visible = !hidePerson;
    holder.add(runtime.personGroup);
    if (runtime.petGroup) holder.add(runtime.petGroup);
    if (initial) stepAvatarRigRuntime(runtime, initial, 0);
    if (clipRef) clipRef.current = runtime.personAnim.clip;
    runtimeRef.current = runtime;
    if (handBoneRef) handBoneRef.current = handBoneOf(runtime.person.root);

    return () => {
      holder.remove(runtime.personGroup);
      if (runtime.petGroup) holder.remove(runtime.petGroup);
      disposeAvatarRigRuntime(runtime);
      runtimeRef.current = null;
      if (handBoneRef) handBoneRef.current = null;
    };
    // `spec` steckt vollständig in `specText`; `hidePerson`/`heldBlockColor` schalten ohne Neuaufbau.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specText, height, showPet, quality, head, bot, outline, tusche, reducedMotion, seed, opacity, tintColor, fadeable]);

  useEffect(() => {
    if (runtimeRef.current) runtimeRef.current.personGroup.visible = !hidePerson;
  }, [hidePerson]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (runtime) syncHeldBlockOnAvatar(runtime.heldBlock, runtime.person.root, heldBlockColor, heldTool);
  }, [heldBlockColor, heldTool?.kind, heldTool?.headColor]);

  useFrame((_, dt) => {
    const runtime = runtimeRef.current;
    const pose = poseRef.current;
    if (!runtime || !pose) return;
    runtime.personGroup.visible = !hidePerson;
    if (fadeRef) setAvatarRigFade(runtime, fadeRef.current ?? 1);
    stepAvatarRigRuntime(runtime, pose, dt);
    if (clipRef) clipRef.current = runtime.personAnim.clip;
  });

  return <group ref={containerRef} name="welt3d-avatar-rig" />;
}
