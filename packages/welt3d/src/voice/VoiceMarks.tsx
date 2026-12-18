import { useFrame } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import { CanvasTexture, Group, Sprite, SpriteMaterial, Vector3 } from 'three';
import type { AvatarPoseRefState } from '../avatar/AvatarRig3D';
import { worldVoiceBus } from '../light/voiceBus';

/** Höhe über den Füßen, auf der Kopf und Zeichen sitzen (Figur ≈ 1,8 Blöcke hoch). */
const HEAD_Y = 1.7;
/** Zeichen über den Füßen. */
const ICON_Y = 2.35;

let sharedTexture: CanvasTexture | null = null;

/** Lautsprecher-Zeichen, selbst gezeichnet (kein Emoji): weiße Scheibe, dunkler Lautsprecher mit zwei Schallbögen. */
function speakerTexture(): CanvasTexture {
  if (sharedTexture) return sharedTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  if (g) {
    g.fillStyle = '#fffdf6';
    g.beginPath();
    g.arc(64, 64, 58, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = '#3a2a1a';
    g.stroke();
    g.fillStyle = '#3a2a1a';
    g.beginPath();
    g.moveTo(30, 52);
    g.lineTo(48, 52);
    g.lineTo(68, 34);
    g.lineTo(68, 94);
    g.lineTo(48, 76);
    g.lineTo(30, 76);
    g.closePath();
    g.fill();
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(70, 64, 16, -0.9, 0.9);
    g.stroke();
    g.beginPath();
    g.arc(70, 64, 29, -0.9, 0.9);
    g.stroke();
  }
  sharedTexture = new CanvasTexture(canvas);
  return sharedTexture;
}

export interface VoiceMarksProps {
  /** Pose der eigenen Figur (Hörer). */
  selfPoseRef: RefObject<AvatarPoseRefState | null>;
  /** Kennungen der anderen Mitglieder, die ein Ort haben. */
  memberIds: readonly string[];
  getPoseRef: (id: string) => RefObject<AvatarPoseRefState | null>;
}

/**
 * Nähe-Stimmen in der Welt: meldet dem Sprachchat (`worldVoiceBus`), wo alle stehen und wohin man blickt, und zeigt
 * über dem Kopf jeder sprechenden Figur ein Lautsprecher-Zeichen (auch über dem eigenen).
 */
export function VoiceMarks({ selfPoseRef, memberIds, getPoseRef }: VoiceMarksProps) {
  const groupRef = useRef<Group>(null);
  const sprites = useRef(new Map<string, Sprite>());
  const idsRef = useRef(memberIds);
  idsRef.current = memberIds;
  const forward = useRef(new Vector3());

  useEffect(() => {
    const pool = sprites.current;
    return () => {
      for (const sprite of pool.values()) {
        sprite.removeFromParent();
        sprite.material.dispose();
      }
      pool.clear();
      worldVoiceBus.clear();
    };
  }, []);

  const spriteFor = (id: string): Sprite => {
    let sprite = sprites.current.get(id);
    if (!sprite) {
      sprite = new Sprite(new SpriteMaterial({ map: speakerTexture(), transparent: true, depthTest: false }));
      sprite.scale.set(0.55, 0.55, 1);
      sprite.renderOrder = 20;
      groupRef.current?.add(sprite);
      sprites.current.set(id, sprite);
    }
    return sprite;
  };

  useFrame((state) => {
    const bus = worldVoiceBus;
    const me = selfPoseRef.current;
    if (me) {
      state.camera.getWorldDirection(forward.current);
      bus.publishListener([me.pos[0], me.pos[1] + HEAD_Y, me.pos[2]], [forward.current.x, forward.current.y, forward.current.z]);
    }
    const live = new Set<string>();
    for (const id of idsRef.current) {
      const pose = getPoseRef(id).current;
      if (!pose) continue;
      live.add(id);
      bus.publishPosition(id, [pose.pos[0], pose.pos[1] + HEAD_Y, pose.pos[2]]);
    }
    for (const id of [...bus.positions.keys()]) if (!live.has(id)) bus.forget(id);

    const show = (key: string, pos: readonly [number, number, number] | null, on: boolean) => {
      const sprite = on && pos ? spriteFor(key) : sprites.current.get(key);
      if (!sprite) return;
      sprite.visible = Boolean(on && pos);
      if (on && pos) sprite.position.set(pos[0], pos[1] + ICON_Y, pos[2]);
    };
    for (const id of live) show(id, getPoseRef(id).current?.pos ?? null, bus.speaking.has(id));
    show('self', me?.pos ?? null, bus.selfId !== null && bus.speaking.has(bus.selfId));
    // Weggegangene Mitglieder: Zeichen weg.
    for (const [id, sprite] of sprites.current) if (id !== 'self' && !live.has(id)) sprite.visible = false;
  });

  return <group ref={groupRef} name="welt3d-voice-marks" />;
}
