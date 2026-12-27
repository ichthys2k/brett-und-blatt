/**
 * Avatar mit Körper (VR-Taverne T4, #911; W3 #1615): Kenney-Figur (CC0, `figures.ts`) oder
 * optionale eigene Pass-`figur3d` mit automatischem Rückfall auf die Kenney-Figur. Gespeist aus Kopf
 * (Lage und Blick), Händen (falls Brille mit Controllern oder Handtracking) und „sitzt“.
 */
import { figureClipFor, type FigureSpec } from '@brett-und-blatt/engine';
import { buildFigure3d, type Figure3d } from '@brett-und-blatt/figur3d';
import { useFrame, useLoader } from '@react-three/fiber';
import { Component, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { AnimationMixer, LoopOnce, Quaternion, Vector3, type AnimationAction, type Bone, type Group, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { sleeveColor, type V3 } from '../arm-rig';
import { boneBase } from '../avatar-pose';
import { useArms } from './ArmLimbs';
import { AVATAR_SCALE, followYaw, gaitFor, headTurn, pitchOf, yawOf, type Gait } from '../avatar-rig';
import {
  PASS_FIGURE_ID,
  figureModel,
  isPassFigure,
  readLocalPassFigureSpec,
  type AvatarChoice,
  type FigureId,
} from '../figures';
import { talkNod } from '../voice-room';
import { modelUrl } from './Model';
import { ruesteSaum } from '@brett-und-blatt/figur3d/effekte';

/** Was der Avatar in jedem Bild braucht (im Koordinatensystem seiner Elterngruppe). */
export interface AvatarInput {
  /** Kopf: Lage und Drehung (Blick −z). */
  head: Vector3;
  headQuat: Quaternion;
  left: Vector3 | null;
  right: Vector3 | null;
  seated: boolean;
  /** Pegel der Stimme (T6, 0…1): Kopf nickt leicht beim Sprechen (die Figuren haben keinen Mund). */
  talk?: number;
  /** Geste (T5): einmal abspielen, sobald sich `at` ändert. */
  emote?: { clip: string; at: number; /** Katalog-Clip der Klötzchen-Figur (#1585), vor `clip`. */ catalog?: string } | null;
}

const CLIPS: Record<Gait, string> = { idle: 'idle', walk: 'walk', sprint: 'sprint', sit: 'sit' };
const PASS_CLIPS: Record<Gait, string> = { idle: 'stehen', walk: 'gehen', sprint: 'laufen', sit: 'sitzen' };
const PASS_EMOTES: Readonly<Record<string, string>> = {
  'interact-right': 'winken',
  'interact-left': 'winken',
  'pick-up': 'jubeln',
  'emote-yes': 'nicken',
  'emote-no': 'denkt',
};

function KenneyAvatar({ figure, input }: { figure: FigureId; input: () => AvatarInput | null }) {
  const gltf = useLoader(GLTFLoader, modelUrl(figureModel(figure)), (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const rig = useMemo(() => {
    const root = cloneSkinned(gltf.scene) as Group;
    const mixer = new AnimationMixer(root);
    const actions = new Map<string, AnimationAction>();
    for (const clip of gltf.animations) actions.set(clip.name, mixer.clipAction(clip));
    const bone = (name: string) => root.getObjectByName(name) as Bone | undefined;
    root.traverse((o: Object3D) => {
      // Figuren werfen keine Schatten und sind auch nicht anklickbar (Strahl und Finger gehen hindurch).
      o.raycast = () => undefined;
    });
    const head = bone('head');
    const armL = bone('arm-left');
    const armR = bone('arm-right');
    return { root, mixer, actions, head, armL, armR, base: boneBase([head, armL, armR]) };
  }, [gltf]);
  useEffect(() => () => {
    rig.mixer.stopAllAction();
  }, [rig]);
  const holder = useRef<Group>(null);
  const state = useRef({ bodyYaw: Number.NaN, gait: 'idle' as Gait, last: new Vector3(), speed: 0, current: null as AnimationAction | null, emoteAt: 0, emoting: null as AnimationAction | null });
  const tmp = useMemo(() => ({ shoulder: new Vector3() }), []);
  const arms = useArms(sleeveColor(figure));

  const play = (gait: Gait) => {
    const s = state.current;
    const next = rig.actions.get(CLIPS[gait]) ?? rig.actions.get('idle');
    if (!next || next === s.current) return;
    next.reset().fadeIn(0.25).play();
    s.current?.fadeOut(0.25);
    s.current = next;
  };

  useFrame((_, dt) => {
    const g = holder.current;
    const d = input();
    if (!g) return;
    g.visible = Boolean(d);
    for (const arm of arms) arm.group.visible = false;
    if (!d) return;
    const s = state.current;
    const t = Math.min(dt, 0.1);
    // Kopf und Arme zuerst zurück auf die Bewegung, sonst schaukeln sich eigene Drehungen auf.
    rig.base.restore();
    // Geschwindigkeit am Boden (geglättet)
    const moved = Math.hypot(d.head.x - s.last.x, d.head.z - s.last.z);
    s.speed += ((t > 0 ? moved / t : 0) - s.speed) * Math.min(1, t * 6);
    s.last.copy(d.head);
    s.gait = gaitFor(s.speed, d.seated, s.gait);
    // Geste: einmal abspielen (nicht im Sitzen, sonst steht die Figur auf), danach zurück zur Gangart.
    if (d.emote && d.emote.at !== s.emoteAt) {
      s.emoteAt = d.emote.at;
      const clip = d.emote.clip ? rig.actions.get(d.emote.clip) : undefined;
      if (clip && s.gait !== 'sit' && Date.now() - d.emote.at < 3000) {
        clip.reset().setLoop(LoopOnce, 1).fadeIn(0.15).play();
        s.current?.fadeOut(0.15);
        s.current = clip;
        s.emoting = clip;
      }
    }
    if (s.emoting && (!s.emoting.isRunning() || s.gait === 'walk' || s.gait === 'sprint')) s.emoting = null;
    if (!s.emoting) play(s.gait);
    const headYaw = yawOf(d.headQuat);
    if (Number.isNaN(s.bodyYaw)) s.bodyYaw = headYaw;
    s.bodyYaw = followYaw(s.bodyYaw, headYaw, s.gait === 'walk' || s.gait === 'sprint', t * 4);
    // Figur schaut entlang +z, die Kamera entlang −z: eine halbe Drehung dazu.
    g.position.set(d.head.x, 0, d.head.z);
    g.rotation.set(0, s.bodyYaw + Math.PI, 0);
    rig.mixer.update(t);
    rig.base.capture();
    // Nach der Animation: Kopf mit Blick; zu bekannten Händen reichen gezeichnete Arme.
    const turn = headTurn(headYaw, s.bodyYaw, pitchOf(d.headQuat));
    if (rig.head) {
      rig.head.rotation.y += turn.yaw;
      rig.head.rotation.x += -turn.pitch + talkNod(d.talk ?? 0, performance.now() / 1000);
    }
    g.updateMatrixWorld(true);
    for (const [bone, hand, side, arm] of [
      [rig.armL, d.left, -1, arms[0]],
      [rig.armR, d.right, 1, arms[1]],
    ] as const) {
      if (!bone) continue;
      // Der kurze Arm der Figur verschwindet, solange ein Arm bis zur Hand gezeichnet wird.
      bone.scale.setScalar(hand ? 0.001 : 1);
      if (!hand || !g.parent) continue;
      // Die halbe Drehung spiegelt nicht: der linke Arm der Figur ist der linke der Person.
      bone.getWorldPosition(tmp.shoulder);
      g.parent.worldToLocal(tmp.shoulder);
      const shoulder: V3 = [tmp.shoulder.x, tmp.shoulder.y, tmp.shoulder.z];
      arm.update(shoulder, [hand.x, hand.y, hand.z], s.bodyYaw, side);
    }
  });

  return (
    <>
      <group ref={holder} scale={AVATAR_SCALE}>
        <primitive object={rig.root} />
      </group>
      <primitive object={arms[0].group} />
      <primitive object={arms[1].group} />
    </>
  );
}

function PassFigur3dAvatar({ spec, input }: { spec: FigureSpec; input: () => AvatarInput | null }) {
  const fig = useMemo<Figure3d>(() => {
    const built = buildFigure3d(spec, { who: 'person', quality: 'einfach', outline: true });
    const size = new Vector3();
    const center = new Vector3();
    built.bounds.getSize(size);
    built.bounds.getCenter(center);
    const scale = (AVATAR_SCALE * 0.78) / Math.max(1e-5, size.y);
    built.root.scale.setScalar(scale);
    built.root.position.set(-center.x * scale, -built.bounds.min.y * scale, -center.z * scale);
    built.root.traverse((o: Object3D) => {
      o.raycast = () => undefined;
    });
    ruesteSaum(built.root);
    return built;
  }, [spec]);

  useEffect(() => () => fig.dispose(), [fig]);

  const holder = useRef<Group>(null);
  const state = useRef({
    bodyYaw: Number.NaN,
    gait: 'idle' as Gait,
    last: new Vector3(),
    speed: 0,
    elapsedMs: 0,
    emoteAt: 0,
    emoteClip: null as string | null,
    emoteMs: 0,
  });
  const tmp = useMemo(() => ({ shoulder: new Vector3() }), []);
  const arms = useArms(sleeveColor(PASS_FIGURE_ID));

  useFrame((_, dt) => {
    const g = holder.current;
    const d = input();
    if (!g) return;
    g.visible = Boolean(d);
    for (const arm of arms) arm.group.visible = false;
    if (!d) return;

    const s = state.current;
    const t = Math.min(dt, 0.1);
    const dtMs = t * 1000;
    s.elapsedMs += dtMs;

    const moved = Math.hypot(d.head.x - s.last.x, d.head.z - s.last.z);
    s.speed += ((t > 0 ? moved / t : 0) - s.speed) * Math.min(1, t * 6);
    s.last.copy(d.head);
    s.gait = gaitFor(s.speed, d.seated, s.gait);

    if (d.emote && d.emote.at !== s.emoteAt) {
      s.emoteAt = d.emote.at;
      const mapped = d.emote.catalog && figureClipFor(d.emote.catalog) ? d.emote.catalog : PASS_EMOTES[d.emote.clip];
      if (mapped && s.gait !== 'sit' && Date.now() - d.emote.at < 3000) {
        s.emoteClip = mapped;
        s.emoteMs = 0;
      }
    }

    if (s.gait === 'walk' || s.gait === 'sprint' || s.gait === 'sit') s.emoteClip = null;

    if (s.emoteClip) {
      s.emoteMs += dtMs;
      const done = fig.pose(s.emoteClip, s.emoteMs);
      if (done) s.emoteClip = null;
    } else {
      fig.pose(PASS_CLIPS[s.gait], s.elapsedMs);
    }

    const headYaw = yawOf(d.headQuat);
    if (Number.isNaN(s.bodyYaw)) s.bodyYaw = headYaw;
    s.bodyYaw = followYaw(s.bodyYaw, headYaw, s.gait === 'walk' || s.gait === 'sprint', t * 4);
    g.position.set(d.head.x, 0, d.head.z);
    g.rotation.set(0, s.bodyYaw + Math.PI, 0);

    const turn = headTurn(headYaw, s.bodyYaw, pitchOf(d.headQuat));
    const headBone = fig.person?.bones.get('head');
    if (headBone) {
      headBone.rotation.y += turn.yaw;
      headBone.rotation.x += -turn.pitch + talkNod(d.talk ?? 0, performance.now() / 1000);
    }

    g.updateMatrixWorld(true);
    const armL = fig.person?.bones.get('armL');
    const armR = fig.person?.bones.get('armR');
    for (const [bone, hand, side, arm] of [
      [armL, d.left, -1, arms[0]],
      [armR, d.right, 1, arms[1]],
    ] as const) {
      if (!bone) continue;
      bone.scale.setScalar(hand ? 0.001 : 1);
      if (!hand || !g.parent) continue;
      bone.getWorldPosition(tmp.shoulder);
      g.parent.worldToLocal(tmp.shoulder);
      const shoulder: V3 = [tmp.shoulder.x, tmp.shoulder.y, tmp.shoulder.z];
      arm.update(shoulder, [hand.x, hand.y, hand.z], s.bodyYaw, side);
    }
  });

  return (
    <>
      <group ref={holder}>
        <primitive object={fig.root} />
      </group>
      <primitive object={arms[0].group} />
      <primitive object={arms[1].group} />
    </>
  );
}

class AvatarFallbackBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Avatar({
  figure,
  input,
  fallbackFigure = 'female-a',
  spec,
  seed = 'gast',
}: {
  figure: AvatarChoice;
  input: () => AvatarInput | null;
  fallbackFigure?: FigureId;
  spec?: FigureSpec | null;
  seed?: string;
}) {
  const passSpec = useMemo(() => (isPassFigure(figure) ? spec ?? readLocalPassFigureSpec(seed) : null), [figure, spec, seed]);

  if (isPassFigure(figure) && passSpec) {
    return (
      <AvatarFallbackBoundary fallback={<KenneyAvatar figure={fallbackFigure} input={input} />}>
        <PassFigur3dAvatar spec={passSpec} input={input} />
      </AvatarFallbackBoundary>
    );
  }
  return <KenneyAvatar figure={isPassFigure(figure) ? fallbackFigure : figure} input={input} />;
}

/** Sitzende Figur an einem festen Platz (Bots am Spieltisch: der Roboter). */
export function SeatedFigure({ figure, at, yaw, cheer = false }: { figure: FigureId; at: [number, number, number]; yaw: number; cheer?: boolean }) {
  const input = useMemo<AvatarInput>(() => ({ head: new Vector3(at[0], 1.2, at[2]), headQuat: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw), left: null, right: null, seated: true }), [at, yaw]);
  const hop = useRef<Group>(null);
  const hands = useMemo(() => [new Vector3(), new Vector3()] as const, []);
  // Siegerjubel: Arme hoch, winken und am Platz hüpfen (die Sitz-Bewegung bleibt, sonst stünde die Figur auf).
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 6;
    if (hop.current) hop.current.position.y = cheer ? Math.abs(Math.sin(t)) * 0.07 : 0;
    if (cheer) {
      const side = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      hands.forEach((hand, i) => hand.copy(input.head).addScaledVector(side, (i === 0 ? -1 : 1) * (0.26 + Math.sin(t) * 0.05)).setY(1.32 + Math.sin(t + i) * 0.05));
    }
    input.left = cheer ? hands[0] : null;
    input.right = cheer ? hands[1] : null;
  });
  return (
    <group ref={hop}>
      <KenneyAvatar figure={figure} input={() => input} />
    </group>
  );
}
