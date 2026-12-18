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
    ['Schwimmen (#1823)', { ...base, grounded: false, swim: { mode: 'swim' } }, {}, 'schwimmen'],
    ['Tauchen', { ...base, grounded: false, swim: { mode: 'dive' } }, {}, 'tauchen'],
    ['Wasser geht vor Springen', { ...base, grounded: false, vel: [0, 4, 0], swim: { mode: 'swim' } }, { doubleJumpMs: 200 }, 'schwimmen'],
    ['Wasser geht vor Fallen', { ...base, grounded: false, vel: [0, -6, 0], swim: { mode: 'dive' } }, {}, 'tauchen'],
    ['Wasser, aber Modus none', { ...base, grounded: false, vel: [0, -6, 0], swim: { mode: 'none' } }, {}, 'fallen'],
    ['Gleiten', { ...base, grounded: false, vel: [0, -2, 3], glide: { mode: 'glide' } }, {}, 'gleiten'],
    ['Fliegen', { ...base, grounded: false, vel: [0, 1, 3], glide: { mode: 'fly' } }, {}, 'fliegen'],
    ['Gleiten geht vor Springen und Fallen', { ...base, grounded: false, vel: [0, 3, 0], glide: { mode: 'glide' } }, { doubleJumpMs: 200 }, 'gleiten'],
    ['Gleiten am Boden zählt nicht', { ...base, glide: { mode: 'glide' } }, {}, null],
    ['Wandrutschen geht vor Gleiten', { ...base, grounded: false, vel: [0, -2, 0], wall: { mode: 'slide' }, glide: { mode: 'glide' } }, {}, 'wandrutschen'],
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

  it('Bewegung reduzieren: Schwimmen, Tauchen und Gleiten bleiben (ruhig), Fliegen wird zum Gleiten', () => {
    const r = { reducedMotion: true };
    expect(clipForMotion({ ...base, grounded: false, swim: { mode: 'swim' } }, r)).toBe('schwimmen');
    expect(clipForMotion({ ...base, grounded: false, swim: { mode: 'dive' } }, r)).toBe('tauchen');
    expect(clipForMotion({ ...base, grounded: false, glide: { mode: 'glide' } }, r)).toBe('gleiten');
    expect(clipForMotion({ ...base, grounded: false, glide: { mode: 'fly' } }, r)).toBe('gleiten');
    expect(clipForMotion({ ...base, grounded: false, glide: { mode: 'fly' } })).toBe('fliegen');
  });

  it('Vorrang: Stolpern, Hecht, Kante und Leiter gehen vor dem Wasser', () => {
    const wet: MotionClipState = { vel: [0, 0, 0], grounded: false, swim: { mode: 'swim' }, ladder: { active: true }, ledge: { mode: 'none' } };
    expect(clipForMotion(wet)).toBe('kante_greifen');
    expect(clipForMotion({ ...wet, ledge: { mode: 'hang' } })).toBe('kante_greifen');
    expect(clipForMotion({ ...wet, ladder: undefined })).toBe('schwimmen');
    expect(clipForMotion({ ...wet, ladder: undefined, dive: { active: true } })).toBe('hecht');
    expect(clipForMotion({ ...wet, ladder: undefined, stagger: { staggerMs: 100 } })).toBe('stolpern');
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
  const NEW = ['fallen', 'landen', 'doppelsprung', 'ducken', 'kriechen', 'klettern', 'hangeln', 'hochziehen', 'wandrutschen', 'rollen', 'ausrutschen', 'hecht', 'stolpern', 'wandlauf', 'kante_greifen', 'schwimmen', 'tauchen', 'gleiten', 'fliegen'];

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
    for (const id of ['klettern', 'hangeln', 'kriechen', 'wandrutschen', 'wandlauf', 'kante_greifen', 'fallen', 'ducken', 'schwimmen', 'tauchen', 'gleiten', 'fliegen']) expect(figureClip(id)!.loops, id).toBe(Infinity);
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
    expect(WORLD_CLIP_IDS.slice(-6)).toEqual(['ausrutschen', 'hecht', 'stolpern', 'wandlauf', 'kante_greifen', 'gleiten']);
  });

  it('Schwimmen, Tauchen, Gleiten, Fliegen (#1823): alte Namen behalten ihren Platz, nur `gleiten` ist neu am Ende', () => {
    // `schwimmen`, `tauchen` und `fliegen` standen schon im Katalog (mit Ersatz) und behalten ihre Indizes.
    const before = ['stehen', 'warten', 'gehen', 'laufen'];
    for (const id of before) expect(WORLD_CLIP_IDS.indexOf(id)).toBeGreaterThanOrEqual(0);
    expect(WORLD_CLIP_IDS.indexOf('schwimmen')).toBeLessThan(WORLD_CLIP_IDS.indexOf('ausrutschen'));
    expect(WORLD_CLIP_IDS.indexOf('tauchen')).toBeLessThan(WORLD_CLIP_IDS.indexOf('ausrutschen'));
    expect(WORLD_CLIP_IDS.indexOf('fliegen')).toBeLessThan(WORLD_CLIP_IDS.indexOf('ausrutschen'));
    expect(WORLD_CLIP_IDS.indexOf('gleiten')).toBe(WORLD_CLIP_IDS.length - 1);
    expect(indexToClipId(clipIdToIndex('gleiten'))).toBe('gleiten');
  });

  it('Passtier-Ersatz der neuen Clips: Tauchen schwimmt, Gleiten fliegt; alle sind für das Tier abrufbar', () => {
    expect(figureClipFor('tauchen', 'pet')!.id).toBe('schwimmen');
    expect(figureClipFor('gleiten', 'pet')!.id).toBe('fliegen');
    expect(figureClipFor('schwimmen', 'pet')!.id).toBe('schwimmen');
    expect(figureClipFor('fliegen', 'pet')!.id).toBe('fliegen');
  });
});

describe('welt3d #1831: Ducken, Kriechen, Rolle, Doppelsprung und Hangeln aus dem Zustand', () => {
  const cases: [string, MotionClipState, Parameters<typeof clipForMotion>[1], string | null][] = [
    ['Ducken im Stand', { ...base, crouch: { ducking: true } }, {}, 'ducken'],
    ['Kriechen: geduckt und in Bewegung', { ...base, vel: [1.5, 0, 0], crouch: { ducking: true } }, {}, 'kriechen'],
    ['Rolle', { ...base, vel: [6, 0, 0], crouch: { ducking: true, rollMs: 400 } }, {}, 'rollen'],
    ['Rolle geht vor Landen', { ...base, crouch: { ducking: true, rollMs: 400 } }, { landRemainingMs: 120 }, 'rollen'],
    ['Landen ohne Rolle', base, { landRemainingMs: 120 }, 'landen'],
    ['Doppelsprung in der Luft', { ...base, grounded: false, vel: [0, 3, 0], doubleJump: { ms: 300 } }, {}, 'doppelsprung'],
    ['Doppelsprung abgelaufen: Springen', { ...base, grounded: false, vel: [0, 3, 0], doubleJump: { ms: 0 } }, {}, 'springen'],
    ['Hangeln an der Kante', { ...base, grounded: false, ledge: { mode: 'hang', shimmy: -1.6 } }, {}, 'hangeln'],
    ['Kante ohne Seitenbewegung', { ...base, grounded: false, ledge: { mode: 'hang', shimmy: 0 } }, {}, 'kante_greifen'],
    ['Eingabefeld überschreibt: Ducken aus', { ...base, crouch: { ducking: true } }, { crouch: false }, null],
    ['Eingabefeld überschreibt: Rolle', base, { rollMs: 200 }, 'rollen'],
    ['Eingabefeld überschreibt: Hangeln aus', { ...base, grounded: false, ledge: { mode: 'hang', shimmy: 1 } }, { hangMove: false }, 'kante_greifen'],
  ];
  for (const [name, state, input, expected] of cases) {
    it(name, () => expect(clipForMotion(state, input)).toBe(expected));
  }

  it('Bewegung reduzieren: keine Rolle und kein Doppelsprung-Wirbel, Ducken bleibt', () => {
    expect(clipForMotion({ ...base, crouch: { ducking: true, rollMs: 300 } }, { reducedMotion: true })).toBe('ducken');
    expect(clipForMotion({ ...base, grounded: false, vel: [0, 3, 0], doubleJump: { ms: 300 } }, { reducedMotion: true })).toBe('springen');
  });

  it('der Zustand des echten Bewegungskerns passt in die strukturellen Typen', async () => {
    const { replayInputs } = await import('@brett-und-blatt/physik3d/replay');
    const sprint = Array.from({ length: 40 }, () => ({ moveX: 0, moveZ: 1, jumpHeld: false, jumpPressed: false, sprintHeld: true }));
    const roll = replayInputs([...sprint, ...sprint.map((i) => ({ ...i, crouchHeld: true }))]);
    expect(clipForMotion(roll.trail[40]!)).toBe('rollen');
    const duck = replayInputs([...sprint.slice(0, 10), ...sprint.slice(0, 40).map(() => ({ moveX: 0, moveZ: 1, jumpHeld: false, jumpPressed: false, crouchHeld: true }))]);
    expect(clipForMotion(duck.final)).toBe('kriechen');
    const jumps = Array.from({ length: 60 }, (_, i) => ({ moveX: 0, moveZ: 0, jumpHeld: true, jumpPressed: i === 2 || i === 20 }));
    const dj = replayInputs(jumps, { env: { doubleJump: true } });
    expect(clipForMotion(dj.trail[21]!)).toBe('doppelsprung');
  });
});

describe('Neigung des Rumpfs (Rückmeldung Cornelius 18.12.2026)', () => {
  it('Hecht, Kriechen, Schwimmen, Tauchen, Gleiten, Fliegen und Rollen kippen den Rumpf nach vorn (rx ≤ 0 am Rumpf)', () => {
    for (const id of ['hecht', 'kriechen', 'schwimmen', 'tauchen', 'gleiten', 'fliegen', 'rollen']) {
      const clip = figureClip(id);
      expect(clip, id).toBeTruthy();
      const rxs = (clip!.tracks.body ?? []).map((key) => key.rx ?? 0);
      expect(Math.min(...rxs), id).toBeLessThan(0);
      expect(Math.max(...rxs), id).toBeLessThanOrEqual(0);
    }
  });
});
