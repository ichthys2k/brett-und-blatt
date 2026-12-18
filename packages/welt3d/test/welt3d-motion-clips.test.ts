import { FIGURE_BONES, FIGURE_CATALOG, figureClip, figureClipFor, sampleFigureClip } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import { clipForMotion, createFigureAnimState, stepFigureAnim, type MotionClipState } from '../src/light';
import { WORLD_CLIP_IDS, clipIdToIndex, indexToClipId } from '../src/light';

const base: MotionClipState = { vel: [0, 0, 0], grounded: true };

describe('welt3d #1819: Zustand des Bewegungskerns -> Clip', () => {
  const cases: [string, MotionClipState, Parameters<typeof clipForMotion>[1], string | null][] = [
    ['am Boden ohne Besonderheit', base, {}, null],
    ['Stolpern', { ...base, stagger: { staggerMs: 300 } }, {}, 'stolpern'],
    ['Hecht', { ...base, dive: { active: true } }, {}, 'hecht'],
    ['Kante hängen', { ...base, grounded: false, ledge: { mode: 'hang' } }, {}, 'kante_greifen'],
    ['Hochziehen', { ...base, grounded: false, ledge: { mode: 'mantle' } }, {}, 'hochziehen'],
    ['Leiter steigen', { ...base, vel: [0, 3, 0], ladder: { active: true } }, {}, 'klettern'],
    ['Leiter ruhig', { ...base, ladder: { active: true } }, {}, 'kante_greifen'],
    ['Hangeln', { ...base, vel: [1, 0, 0], ladder: { active: true } }, { hangMove: true }, 'hangeln'],
    ['Wandrutschen', { ...base, grounded: false, vel: [0, -2, 0], wall: { mode: 'slide' } }, {}, 'wandrutschen'],
    ['Wandlauf', { ...base, grounded: false, vel: [3, 0, 0], wall: { mode: 'run' } }, {}, 'wandlauf'],
    ['Ausrutschen auf Eis', { ...base, vel: [2, 0, 0] }, { surfaceFriction: 0.15, steering: false }, 'ausrutschen'],
    ['Eis, aber gelenkt', { ...base, vel: [2, 0, 0] }, { surfaceFriction: 0.15, steering: true }, null],
    ['Eis, kaum Tempo', { ...base, vel: [0.2, 0, 0] }, { surfaceFriction: 0.15 }, null],
    ['normaler Boden rutscht nicht', { ...base, vel: [2, 0, 0] }, { surfaceFriction: 1 }, null],
    ['Doppelsprung', { ...base, grounded: false, vel: [0, 3, 0] }, { doubleJumpMs: 200 }, 'doppelsprung'],
    ['Springen', { ...base, grounded: false, vel: [0, 3, 0] }, {}, 'springen'],
    ['Fallen', { ...base, grounded: false, vel: [0, -4, 0] }, {}, 'fallen'],
    ['Landen', base, { landRemainingMs: 100 }, 'landen'],
    ['Rolle', base, { rollMs: 300 }, 'rollen'],
    ['Kriechen', { ...base, vel: [0.5, 0, 0] }, { crawl: true }, 'kriechen'],
    ['Kriechen ohne Tempo ist Ducken', base, { crawl: true, crouch: true }, 'ducken'],
    ['Ducken', base, { crouch: true }, 'ducken'],
  ];
  for (const [name, state, input, expected] of cases) {
    it(name, () => expect(clipForMotion(state, input)).toBe(expected));
  }

  it('Vorrang: Stolpern vor Hecht vor Kante vor Leiter vor Wand vor Eis vor Fallen', () => {
    const all: MotionClipState = {
      vel: [2, -3, 0],
      grounded: false,
      stagger: { staggerMs: 100 },
      dive: { active: true },
      ledge: { mode: 'hang' },
      ladder: { active: true },
      wall: { mode: 'slide' },
    };
    expect(clipForMotion(all)).toBe('stolpern');
    expect(clipForMotion({ ...all, stagger: { staggerMs: 0 } })).toBe('hecht');
    expect(clipForMotion({ ...all, stagger: { staggerMs: 0 }, dive: { active: false } })).toBe('kante_greifen');
    expect(clipForMotion({ ...all, stagger: undefined, dive: undefined, ledge: { mode: 'none' } })).toBe('klettern');
    expect(clipForMotion({ ...all, stagger: undefined, dive: undefined, ledge: undefined, ladder: { active: false } })).toBe('wandrutschen');
    expect(clipForMotion({ ...all, grounded: true, wall: undefined, stagger: undefined, dive: undefined, ledge: undefined, ladder: undefined }, { surfaceFriction: 0.1 })).toBe('ausrutschen');
  });

  it('bei „Bewegung reduzieren“ keine Wackler, aber Leiter, Kante und Fallen bleiben', () => {
    expect(clipForMotion({ ...base, stagger: { staggerMs: 100 } }, { reducedMotion: true })).toBeNull();
    expect(clipForMotion({ ...base, vel: [2, 0, 0] }, { surfaceFriction: 0.1, reducedMotion: true })).toBeNull();
    expect(clipForMotion({ ...base, ladder: { active: true }, vel: [0, 2, 0] }, { reducedMotion: true })).toBe('klettern');
    expect(clipForMotion({ ...base, grounded: false, vel: [0, -2, 0] }, { reducedMotion: true })).toBe('fallen');
  });

  it('jeder gewählte Clip ist ein gebauter Clip (kein Ersatz) und für das Tier abrufbar', () => {
    for (const [, state, input, expected] of cases) {
      if (!expected) continue;
      expect(figureClip(expected), expected).toBeDefined();
      expect(figureClipFor(expected, 'pet'), expected).toBeDefined();
    }
  });

  it('stepFigureAnim spielt den Clip des Kerns und fällt ohne `motion` auf die Geschwindigkeit zurück', () => {
    let s = createFigureAnimState('person');
    s = stepFigureAnim(s, { vel: [0, 0, 0], grounded: false, motion: { ...base, grounded: false, ledge: { mode: 'hang' } } }, 16);
    expect(s.clip).toBe('kante_greifen');
    s = stepFigureAnim(s, { vel: [0, 0, 0], grounded: false, motion: { ...base, grounded: false, ledge: { mode: 'mantle' } } }, 16);
    expect(s.clip).toBe('hochziehen');
    expect(s.fromClip).toBe('kante_greifen');
    let t = createFigureAnimState('person');
    t = stepFigureAnim(t, { vel: [0, -3, 0], grounded: false }, 16);
    expect(t.clip).toBe('fallen');
    t = stepFigureAnim(t, { vel: [0, 0, 0], grounded: true, motion: base, motionInput: { crouch: true } }, 16);
    expect(t.clip).toBe('landen');
    t = stepFigureAnim(t, { vel: [0, 0, 0], grounded: true, motion: base, motionInput: { crouch: true } }, 400);
    expect(t.clip).toBe('ducken');
  });

  it('ein erzwungener Clip (Netz) geht vor dem Zustand des Kerns', () => {
    const s = stepFigureAnim(createFigureAnimState('person'), { vel: [0, 0, 0], grounded: true, forcedClip: 'winken', motion: { ...base, dive: { active: true } } }, 16);
    expect(s.clip).toBe('winken');
  });
});

describe('welt3d #1819: neue Clips im Katalog und im Pose-Paket', () => {
  const NEW = ['fallen', 'landen', 'doppelsprung', 'ducken', 'kriechen', 'klettern', 'hangeln', 'hochziehen', 'wandrutschen', 'rollen', 'ausrutschen', 'hecht', 'stolpern', 'wandlauf', 'kante_greifen'];

  it('jeder neue Clip ist gebaut, mit gültigen Gelenken, und jeder Katalogname gehört zu einem Clip', () => {
    for (const id of NEW) {
      const clip = figureClip(id);
      expect(clip, id).toBeDefined();
      expect(FIGURE_CATALOG.some((e) => e.id === id), id).toBe(true);
      expect(figureClipFor(id)!.id).toBe(id);
      expect(clip!.ms).toBeGreaterThan(0);
      for (const bone of Object.keys(clip!.tracks)) expect(FIGURE_BONES).toContain(bone);
      if (clip!.pet) expect(figureClip(clip!.pet)).toBeDefined();
      const pose = sampleFigureClip(clip!, clip!.ms * 0.4, { depth: true });
      for (const value of Object.values(pose.bones)) for (const n of Object.values(value!)) expect(Number.isFinite(n)).toBe(true);
    }
  });

  it('Dauerzustände schleifen, Ereignisse laufen einmal', () => {
    for (const id of ['klettern', 'hangeln', 'kriechen', 'wandrutschen', 'wandlauf', 'kante_greifen', 'fallen', 'ducken']) expect(figureClip(id)!.loops, id).toBe(Infinity);
    for (const id of ['landen', 'hochziehen', 'hecht', 'stolpern', 'ausrutschen', 'doppelsprung', 'rollen']) expect(figureClip(id)!.loops, id).toBe(1);
  });

  it('Stolpern zeigt Sternchen; kein Clip lässt die Figur hinfallen (Rumpf bleibt unter 90° seitlich)', () => {
    expect(figureClip('stolpern')!.fx?.some((f) => f.fx === 'sterne')).toBe(true);
    for (const id of NEW) {
      for (const key of figureClip(id)!.tracks.body ?? []) expect(Math.abs(key.rot ?? 0), id).toBeLessThan(30);
    }
  });

  it('Clip-Indizes im Pose-Paket bleiben stabil: bestehende Namen vor den neuen, neue am Ende', () => {
    expect(WORLD_CLIP_IDS[0]).toBe('stehen');
    expect(indexToClipId(clipIdToIndex('schlafen'))).toBe('schlafen');
    const first = WORLD_CLIP_IDS.indexOf('schulter');
    for (const id of ['ausrutschen', 'hecht', 'stolpern', 'wandlauf', 'kante_greifen']) {
      expect(WORLD_CLIP_IDS.indexOf(id), id).toBeGreaterThan(first);
      expect(indexToClipId(clipIdToIndex(id))).toBe(id);
    }
    expect(WORLD_CLIP_IDS.slice(-5)).toEqual(['ausrutschen', 'hecht', 'stolpern', 'wandlauf', 'kante_greifen']);
  });
});
