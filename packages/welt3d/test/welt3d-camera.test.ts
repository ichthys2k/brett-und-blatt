import { describe, expect, it } from 'vitest';
import { computeDioramaTransform, createCameraRigState, stepCameraRig } from '../src/light';

describe('welt3d W1: CameraMath (alle 5 Modi)', () => {
  it('third: steht hinter dem Ziel und zieht bei Hindernis rasch heran', () => {
    let cam = stepCameraRig(
      createCameraRigState(),
      'third',
      { pos: [0, 0, 0], yaw: 0, pitch: 0 },
      1 / 60,
    );
    expect(cam.position[2]).toBeGreaterThan(2);
    expect(cam.position[1]).toBeGreaterThan(1.4);
    expect(cam.currentDistance).toBeCloseTo(4.8, 3);

    cam = stepCameraRig(
      cam,
      'third',
      { pos: [0, 0, 0], yaw: 0, pitch: 0 },
      1 / 60,
      {},
      2.0,
    );
    expect(cam.currentDistance).toBeCloseTo(1.65, 3);

    // Ohne Hindernis gleitet die Kamera weich zurück (nach 1 Schritt erst teilweise, nach 60 Schritten voll).
    cam = stepCameraRig(cam, 'third', { pos: [0, 0, 0], yaw: 0, pitch: 0 }, 1 / 60, {}, null);
    expect(cam.currentDistance).toBeGreaterThan(1.7);
    expect(cam.currentDistance).toBeLessThan(4.0);
    for (let i = 0; i < 60; i += 1) {
      cam = stepCameraRig(cam, 'third', { pos: [0, 0, 0], yaw: 0, pitch: 0 }, 1 / 60, {}, null);
    }
    expect(cam.currentDistance).toBeCloseTo(4.8, 1);
  });

  it('first: setzt Augenhöhe und Blickrichtung ohne Kopf-Wackeln', () => {
    const cam = stepCameraRig(
      createCameraRigState(),
      'first',
      { pos: [2, 1, -3], yaw: Math.PI / 2, pitch: 0.2 },
      1 / 60,
      { firstEyeHeight: 1.6 },
    );
    expect(cam.position).toEqual([2, 2.6, -3]);
    expect(cam.lookAt[0]).toBeLessThan(2);
    expect(cam.lookAt[1]).toBeGreaterThan(2.6);
  });

  it('side25d: nutzt vertikale Totzone und Vorausblick (aus bei reducedMotion)', () => {
    const init = stepCameraRig(
      createCameraRigState(),
      'side25d',
      { pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, pitch: 0 },
      1 / 60,
      { sideVerticalDeadzone: 0.6 },
    );
    const smallHop = stepCameraRig(
      init,
      'side25d',
      { pos: [0, 0.4, 0], vel: [5, 2, 0], yaw: 0, pitch: 0 },
      0.1,
      { sideVerticalDeadzone: 0.6, sideLookAhead: 0.5 },
    );
    expect(smallHop.lookAt[1]).toBeCloseTo(init.lookAt[1], 5);
    expect(smallHop.lookAt[0]).toBeGreaterThan(0.5);

    const reduced = stepCameraRig(
      init,
      'side25d',
      { pos: [0, 0, 0], vel: [8, 0, 0], yaw: 0, pitch: 0 },
      0.2,
      { reducedMotion: true, sideLookAhead: 0.5 },
    );
    expect(reduced.lookAt[0]).toBeCloseTo(0, 5);
  });

  it('topdown: unterstützt Schrägansicht von oben, Zoom und Drehung', () => {
    const camNear = stepCameraRig(
      createCameraRigState(),
      'topdown',
      { pos: [0, 0, 0], yaw: 0, pitch: 0 },
      1 / 60,
      { topdownZoom: 2 },
    );
    const camFar = stepCameraRig(
      createCameraRigState(),
      'topdown',
      { pos: [0, 0, 0], yaw: 0, pitch: 0 },
      1 / 60,
      { topdownZoom: 0.5 },
    );
    expect(camNear.position[1]).toBeGreaterThan(3);
    expect(camFar.position[1]).toBeGreaterThan(camNear.position[1]);
    expect(camFar.currentDistance).toBeCloseTo(28, 3);
  });

  it('vrDiorama & computeDioramaTransform halten die Ansicht ruhig und skalieren auf Tischgröße', () => {
    const c1 = stepCameraRig(
      createCameraRigState(),
      'vrDiorama',
      { pos: [0, 0, 0], yaw: 0, pitch: 0 },
      1 / 60,
      { dioramaCenter: [1, 0, -2] },
    );
    const c2 = stepCameraRig(
      c1,
      'vrDiorama',
      { pos: [12, 8, -5], yaw: 2, pitch: -1 },
      1 / 60,
      { dioramaCenter: [1, 0, -2] },
    );
    expect(c2.position).toEqual(c1.position);
    expect(c2.lookAt).toEqual([1, 0, -2]);

    const t = computeDioramaTransform([4, 0, -2], 12, [0, 0.85, -0.75], 1.2);
    expect(t.scale).toBeCloseTo(0.1, 6);
    expect(4 * t.scale + t.position[0]).toBeCloseTo(0, 6);
    expect(0 * t.scale + t.position[1]).toBeCloseTo(0.85, 6);
    expect(-2 * t.scale + t.position[2]).toBeCloseTo(-0.75, 6);
  });
});
