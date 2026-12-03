/** Knochen nachstellen, ohne dass sich etwas aufschaukelt (wirbelnde Köpfe sitzender Figuren). */
import { AnimationClip, AnimationMixer, Object3D, QuaternionKeyframeTrack } from 'three';
import { describe, expect, it } from 'vitest';
import { boneBase } from '../src/avatar-pose';

describe('Avatar: Knochen nachstellen', () => {
  it('eine Bewegung ohne Kopfspur („sitzen“) lässt den Kopf nicht weiterkreiseln', () => {
    const root = new Object3D();
    const head = new Object3D();
    const arm = new Object3D();
    head.name = 'head';
    arm.name = 'arm';
    root.add(head, arm);
    const mixer = new AnimationMixer(root);
    const sit = new AnimationClip('sit', 1, [new QuaternionKeyframeTrack('arm.quaternion', [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]);
    mixer.clipAction(sit).play();
    const base = boneBase([head, arm]);
    for (let i = 0; i < 100; i += 1) {
      base.restore();
      mixer.update(1 / 72);
      base.capture();
      head.rotation.y += 0.3;
      arm.rotation.x += 0.5;
    }
    expect(head.rotation.y).toBeCloseTo(0.3);
    expect(arm.rotation.x).toBeCloseTo(0.5);
  });
});
