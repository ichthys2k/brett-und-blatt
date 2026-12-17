import { DEFAULT_FIGURE, FIGURE_IDLE, figureClip } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import {
  ANIM_BLEND_MS,
  ANIM_LAND_MS,
  createFigureAnimState,
  createPetFollowState,
  figureAnimToMix,
  resolveWorldActionClip,
  stepFigureAnim,
  stepPetFollow,
} from '../src/light';
import {
  createAvatarRigRuntime,
  disposeAvatarRigRuntime,
  stepAvatarRigRuntime,
  type AvatarPoseRefState,
} from '../src/avatar/AvatarRig3D';

const nodeFs = (
  globalThis as unknown as {
    process: {
      getBuiltinModule(name: 'node:fs'): {
        readFileSync(path: URL, encoding: 'utf8'): string;
      };
    };
  }
).process.getBuiltinModule('node:fs');

describe('welt3d W1: stepFigureAnim & Passtier-Verfolger', () => {
  it('schaltet sauber zwischen stehen, gehen, laufen, springen, fallen und 180-ms-landen um', () => {
    let s = createFigureAnimState('person', 12345);
    expect(s.clip).toBe('stehen');

    s = stepFigureAnim(s, { vel: [1.2, 0, 0], grounded: true }, 16);
    expect(s.clip).toBe('gehen');
    expect(s.fromClip).toBe('stehen');
    expect(s.blendDurationMs).toBe(ANIM_BLEND_MS);

    // Überblenden läuft nach 220 ms ab.
    s = stepFigureAnim(s, { vel: [1.2, 0, 0], grounded: true }, ANIM_BLEND_MS + 10);
    expect(s.fromClip).toBeNull();

    // Laufen ab 2.6 m/s.
    s = stepFigureAnim(s, { vel: [0, 0, 3.5], grounded: true }, 16);
    expect(s.clip).toBe('laufen');

    // Sprung & Fall.
    s = stepFigureAnim(s, { vel: [0, 2.0, 3.5], grounded: false }, 16);
    expect(s.clip).toBe('springen');
    s = stepFigureAnim(s, { vel: [0, -1.5, 3.5], grounded: false }, 16);
    expect(s.clip).toBe('fallen');

    // Landung hält 180 ms und wechselt dann zur Bewegung/Ruhe.
    s = stepFigureAnim(s, { vel: [0, 0, 0], grounded: true }, 16);
    expect(s.clip).toBe('landen');
    s = stepFigureAnim(s, { vel: [0, 0, 0], grounded: true }, ANIM_LAND_MS + 10);
    expect(s.clip).toBe('stehen');
  });

  it('wrappt laufen über > 2 s, damit Laufen nicht einfriert', () => {
    const runDef = figureClip('laufen')!;
    let s = createFigureAnimState('person', 7);
    for (let i = 0; i < 200; i += 1) {
      s = stepFigureAnim(s, { vel: [0, 0, 3.2], grounded: true }, 16);
    }
    expect(s.clip).toBe('laufen');
    expect(s.clipMs).toBeGreaterThan(3000);
    const mix = figureAnimToMix(s);
    expect(mix.ms).toBeLessThan(runDef.ms);
  });

  it('spielt deterministische Leerlauf-Clips aus FIGURE_IDLE und respektiert reducedMotion', () => {
    let a = createFigureAnimState('person', 99);
    let b = createFigureAnimState('person', 99);
    let seenIdle: string | null = null;
    for (let i = 0; i < 300; i += 1) {
      a = stepFigureAnim(a, { vel: [0, 0, 0], grounded: true }, 50);
      b = stepFigureAnim(b, { vel: [0, 0, 0], grounded: true }, 50);
      if (a.clip !== 'stehen' && !seenIdle) seenIdle = a.clip;
    }
    expect(seenIdle).not.toBeNull();
    expect(FIGURE_IDLE.person).toContain(seenIdle);
    expect(a.clip).toBe(b.clip);
    expect(a.lastIdleClip).toBe(b.lastIdleClip);

    // Bei reducedMotion: weder Leerlauf noch Lande-Impuls noch Überblendung.
    let r = createFigureAnimState('person', 99);
    r = stepFigureAnim(r, { vel: [0, 2, 0], grounded: false, reducedMotion: true }, 16);
    r = stepFigureAnim(r, { vel: [0, 0, 0], grounded: true, reducedMotion: true }, 16);
    expect(r.clip).toBe('stehen');
    expect(r.fromClip).toBeNull();
    for (let i = 0; i < 300; i += 1) {
      r = stepFigureAnim(r, { vel: [0, 0, 0], grounded: true, reducedMotion: true }, 100);
      expect(r.clip).toBe('stehen');
      expect(r.clipMs).toBe(0);
    }
  });

  it('löst Aktions-Aliase (bauen/schlagen/winken/tragen) auf und beendet einmalige over-Clips', () => {
    expect(resolveWorldActionClip('bauen')).toBe('haemmern');
    expect(resolveWorldActionClip('schlagen')).toBe('schlag_1');
    expect(resolveWorldActionClip('winken')).toBe('winken');

    let s = createFigureAnimState('person', 5);
    s = stepFigureAnim(s, { vel: [0, 0, 3], grounded: true, action: 'winken' }, 16);
    expect(s.clip).toBe('laufen');
    expect(s.overClip).toBe('winken');

    // Einmaliges Winken läuft trotz fehlendem neuen action-Impuls bis zum Ende (1600 ms) durch.
    for (let i = 0; i < 110; i += 1) {
      s = stepFigureAnim(s, { vel: [0, 0, 3], grounded: true, action: null }, 16);
    }
    expect(s.overClip).toBeNull();

    // Dauer-Clip `tragen` hält an, solange action gesetzt ist, und endet beim Loslassen.
    s = stepFigureAnim(s, { vel: [0, 0, 1], grounded: true, action: 'tragen' }, 16);
    expect(s.overClip).toBe('tragen');
    s = stepFigureAnim(s, { vel: [0, 0, 1], grounded: true, action: null }, 16);
    expect(s.overClip).toBeNull();
  });

  it('stepPetFollow folgt mit Feder-Abstand, blickt in Laufrichtung und teleportiert ab maxDistance', () => {
    let pet = createPetFollowState([0, 0, 0], 0);
    for (let i = 1; i <= 30; i += 1) {
      pet = stepPetFollow(pet, [0, 0, i * 0.1], 0, true, 1 / 60);
    }
    expect(pet.pos[2]).toBeLessThan(3);
    expect(pet.vel[2]).toBeGreaterThan(0.5);
    expect(Math.abs(pet.yaw)).toBeLessThan(0.35);

    const jumped = stepPetFollow(pet, [50, 0, 0], Math.PI / 2, true, 1 / 60, { maxDistance: 10 });
    expect(Math.hypot(jumped.pos[0] - 50, jumped.pos[2])).toBeLessThan(2);
  });
});

describe('welt3d W1: AvatarRigRuntime (120 Three.js-Frames)', () => {
  it('baut Kind + Passtier mit Füßen auf y=0, bewegt und animiert sie über 120 Bilder ohne Fehler', () => {
    const runtime = createAvatarRigRuntime(DEFAULT_FIGURE, { height: 1.4, quality: 'einfach', seed: 42 });
    expect(runtime.person).toBeTruthy();
    expect(runtime.pet).not.toBeNull();
    expect(runtime.petGroup).not.toBeNull();

    // Laufzeit über 120 Frames: stehen → gehen → laufen → springen → landen + winken
    const pose: AvatarPoseRefState = { pos: [0, 0, 0], vel: [0, 0, 0], yaw: 0, grounded: true, action: null };
    let runningStillAdvances = false;
    let armAngleBefore = 0;

    for (let f = 0; f < 120; f += 1) {
      if (f < 20) {
        pose.vel = [0, 0, 1.2];
        pose.pos = [0, 0, f * 0.02];
      } else if (f < 70) {
        pose.vel = [0, 0, 3.2];
        pose.pos = [0, 0, f * 0.05];
        pose.action = f === 30 ? 'winken' : null;
      } else if (f < 95) {
        pose.vel = [0, f < 82 ? 2.5 : -2.0, 2.0];
        pose.pos = [0, Math.max(0, 1 - Math.abs(f - 82) * 0.08), f * 0.05];
        pose.grounded = false;
      } else {
        pose.vel = [0, 0, 0];
        pose.pos = [0, 0, f * 0.05];
        pose.grounded = true;
      }
      stepAvatarRigRuntime(runtime, pose, 1 / 60);
      if (f === 25) armAngleBefore = runtime.person.person!.bones.get('legL')!.rotation.x;
      if (f === 40 && Math.abs(runtime.person.person!.bones.get('legL')!.rotation.x - armAngleBefore) > 0.01) {
        runningStillAdvances = true;
      }
    }

    expect(runningStillAdvances).toBe(true);
    expect(runtime.personGroup.position.z).toBeGreaterThan(5);
    expect(runtime.petGroup!.position.z).toBeGreaterThan(2);

    // AvatarRig3D selbst darf keinerlei useState/useReducer nutzen.
    const src = nodeFs.readFileSync(new URL('../src/avatar/AvatarRig3D.tsx', import.meta.url), 'utf8');
    expect(src).not.toMatch(/\b(?:useState|useReducer)\b/);

    disposeAvatarRigRuntime(runtime);
  });

  it('unterstützt durchscheinende Geist-Materialien mit opacity und tintColor', () => {
    const runtime = createAvatarRigRuntime(DEFAULT_FIGURE, {
      height: 1.35,
      showPet: false,
      opacity: 0.42,
      tintColor: '#8bd4ff',
      seed: 7,
    });
    expect(runtime.clonedMaterials.length).toBeGreaterThan(0);
    for (const mat of runtime.clonedMaterials) {
      expect(mat.transparent).toBe(true);
      expect(mat.opacity).toBeCloseTo(0.42, 3);
      expect(mat.depthWrite).toBe(false);
    }
    disposeAvatarRigRuntime(runtime);
  });
});
