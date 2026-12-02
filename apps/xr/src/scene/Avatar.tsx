/**
 * Avatar mit Körper (VR-Taverne T4, #911): eine Kenney-Figur (CC0, `figures.ts`) mit eigenem Skelett
 * und eigenen Bewegungen je Person. Gespeist aus Kopf (Lage und Blick), Händen (falls Brille mit
 * Controllern oder Handtracking) und „sitzt“: Gangart aus der Geschwindigkeit (stehen, gehen,
 * laufen, sitzen), Rumpf folgt dem Blick mit Verzögerung, Kopf neigt und dreht sich, Arme reichen
 * bis zu den Händen (`ArmLimbs.tsx`). Rechnung in `avatar-rig.ts` und `arm-rig.ts`.
 */
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AnimationMixer, LoopOnce, Quaternion, Vector3, type AnimationAction, type Bone, type Group, type Object3D } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { sleeveColor, type V3 } from '../arm-rig';
import { boneBase } from '../avatar-pose';
import { useArms } from './ArmLimbs';
import { AVATAR_SCALE, followYaw, gaitFor, headTurn, pitchOf, yawOf, type Gait } from '../avatar-rig';
import { figureModel, type FigureId } from '../figures';
import { talkNod } from '../voice-room';
import { modelUrl } from './Model';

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
  emote?: { clip: string; at: number } | null;
}

const CLIPS: Record<Gait, string> = { idle: 'idle', walk: 'walk', sprint: 'sprint', sit: 'sit' };

export function Avatar({ figure, input }: { figure: FigureId; input: () => AvatarInput | null }) {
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
      const clip = rig.actions.get(d.emote.clip);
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

/** Sitzende Figur an einem festen Platz (Bots am Spieltisch: der Roboter). */
export function SeatedFigure({ figure, at, yaw }: { figure: FigureId; at: [number, number, number]; yaw: number }) {
  const input = useMemo<AvatarInput>(() => ({ head: new Vector3(at[0], 1.2, at[2]), headQuat: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw), left: null, right: null, seated: true }), [at, yaw]);
  return <Avatar figure={figure} input={() => input} />;
}
