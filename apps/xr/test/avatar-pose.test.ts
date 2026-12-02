/** Knochen nachstellen, ohne dass sich etwas aufschaukelt (wirbelnde Köpfe sitzender Figuren). */
import { AnimationClip, AnimationMixer, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { armQuaternion, boneBase } from '../src/avatar-pose';

describe('Avatar: Kopf und Arme', () => {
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

  it('der Arm zeigt in die gewünschte Richtung und schlägt über dem Kopf nicht um', () => {
    for (const dir of [new Vector3(0, -1, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0), new Vector3(0.6, 0.8, 0)]) {
      const pointed = new Vector3(0, -1, 0).applyQuaternion(armQuaternion(dir.clone().normalize()));
      expect(pointed.distanceTo(dir.normalize())).toBeLessThan(1e-6);
    }
    expect(armQuaternion(new Vector3(0, -1, 0)).angleTo(new Quaternion())).toBeLessThan(1e-6);
    // Zwei Richtungen dicht um „senkrecht nach oben“ geben fast dieselbe Drehung.
    const a = armQuaternion(new Vector3(0.02, 1, 0).normalize());
    const b = armQuaternion(new Vector3(-0.02, 1, 0).normalize());
    expect(a.angleTo(b)).toBeLessThan(0.2);
  });
});
