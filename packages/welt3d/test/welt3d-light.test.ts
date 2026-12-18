/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_FRAME_DT,
  WORLD_REACTION_MS,
  ownReactionClip,
  DEFAULT_MAX_SUBSTEPS,
  FIXED_DT_WEB,
  FIXED_DT_XR,
  advanceFixedLoop,
  clampWorldInput,
  createFixedLoop,
  emptyWorldInput,
  worldContractChecks,
  type AnyWorldModule,
  type WorldInput,
  type WorldModule,
} from '../src/light';

const nodeFs = (
  globalThis as unknown as {
    process: {
      getBuiltinModule(name: 'node:fs'): {
        readdirSync(path: URL): string[];
        readFileSync(path: URL, encoding: 'utf8'): string;
      };
    };
  }
).process.getBuiltinModule('node:fs');

interface SampleState {
  tick: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  score: number;
}

const sampleWorld: WorldModule<SampleState, { kind: 'jump'; tick: number }> = {
  info: {
    id: 'probe-welt',
    name: 'Probewelt',
    description: 'Kleines Testmodell für worldContractChecks.',
    genre: 'jump-and-run',
    players: { min: 1, max: 4 },
    cameras: ['third', 'side25d'],
    vrCamera: 'vrDiorama',
    howToPlay: ['Mit Pfeilen oder Stick laufen, mit Leertaste springen.'],
    draft: true,
  },
  setup(_seats, _options, seed) {
    const startX = seed.length % 3;
    return { tick: 0, x: startX, z: 0, vx: 0, vz: 0, score: 0 };
  },
  step(state, inputs, dt) {
    const input = inputs.get('p0') ?? emptyWorldInput();
    const clean = clampWorldInput(input);
    const speed = clean.sprintHeld ? 6 : 4;
    const vx = clean.move[0] * speed;
    const vz = clean.move[1] * speed;
    const events: { kind: 'jump'; tick: number }[] = [];
    let score = state.score;
    if (clean.jumpPressed) {
      events.push({ kind: 'jump', tick: state.tick });
      score += 1;
    }
    return {
      state: {
        tick: state.tick + 1,
        x: state.x + vx * dt,
        z: state.z + vz * dt,
        vx,
        vz,
        score,
      },
      events,
    };
  },
  snapshot(state) {
    return { ...state };
  },
  restore(snap) {
    return { ...snap };
  },
  contextOf(state) {
    return {
      worldId: 'probe-welt',
      camera: 'third',
      tick: state.tick,
      player: {
        pos: [state.x, 0, state.z],
        vel: [state.vx, 0, state.vz],
        grounded: true,
        clip: Math.hypot(state.vx, state.vz) > 0.1 ? 'laufen' : 'stehen',
        score: state.score,
      },
      nearbyObjects: [{ id: 'ziel', kind: 'goal', pos: [10, 0, 0], dist: Math.hypot(10 - state.x, state.z) }],
    };
  },
};

describe('welt3d/light: Eingaben & Loop', () => {
  it('emptyWorldInput liefert frische neutrale Eingaben', () => {
    const a = emptyWorldInput();
    const b = emptyWorldInput();
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
    expect(a.move).toEqual([0, 0]);
    expect(a.jumpPressed).toBe(false);
  });

  it('clampWorldInput normiert Diagonalbewegung und fängt NaN/Infinity ab', () => {
    const diag = clampWorldInput({ move: [1, 1] });
    expect(Math.hypot(diag.move[0], diag.move[1])).toBeCloseTo(1, 6);

    const dirty = clampWorldInput({
      move: [Number.NaN, 50],
      lookDelta: [Number.POSITIVE_INFINITY, -10],
      lookYaw: Number.NaN,
      emote: '',
    });
    expect(dirty.move).toEqual([0, 1]);
    expect(dirty.lookDelta).toEqual([0, -Math.PI]);
    expect(dirty.lookYaw).toBe(0);
    expect(dirty.emote).toBeNull();

    const clamped = clampWorldInput({ lookDelta: [10, Number.NEGATIVE_INFINITY] });
    expect(clamped.lookDelta).toEqual([Math.PI, 0]);
  });

  it('advanceFixedLoop schaltet exakt in Festzeitschritten (60 Hz und 72 Hz)', () => {
    let loop = createFixedLoop();
    const ticks: number[] = [];
    const r1 = advanceFixedLoop(loop, FIXED_DT_WEB * 2.5, (_dt, tick) => ticks.push(tick), { fixedDt: FIXED_DT_WEB });
    expect(r1.steps).toBe(2);
    expect(ticks).toEqual([0, 1]);
    expect(r1.alpha).toBeCloseTo(0.5, 5);
    expect(r1.dropped).toBe(false);
    expect(r1.loop.tick).toBe(2);

    loop = r1.loop;
    const r2 = advanceFixedLoop(loop, FIXED_DT_XR, () => {}, { fixedDt: FIXED_DT_XR });
    expect(r2.steps).toBe(1);
    expect(r2.loop.tick).toBe(3);
  });

  it('advanceFixedLoop kappt Ausreißer über maxFrameDt und maxSubsteps und ignoriert negative/NaN-dt', () => {
    const start = createFixedLoop();
    const neg = advanceFixedLoop(start, -1, () => {});
    expect(neg.steps).toBe(0);
    const nan = advanceFixedLoop(start, Number.NaN, () => {});
    expect(nan.steps).toBe(0);

    let count = 0;
    const spike = advanceFixedLoop(start, DEFAULT_MAX_FRAME_DT * 4, () => {
      count += 1;
    });
    expect(count).toBe(DEFAULT_MAX_SUBSTEPS);
    expect(spike.steps).toBe(DEFAULT_MAX_SUBSTEPS);
    expect(spike.dropped).toBe(true);
    expect(spike.alpha).toBeGreaterThanOrEqual(0);
    expect(spike.alpha).toBeLessThan(1);
  });
});

describe('welt3d/light: worldContractChecks', () => {
  for (const check of worldContractChecks(sampleWorld)) {
    it(check.name, check.run);
  }

  it('erkennt nicht-deterministische Simulationen', () => {
    let counter = 0;
    const broken: AnyWorldModule = {
      ...sampleWorld,
      step(state, inputs, dt) {
        counter += 1;
        const base = sampleWorld.step(state, inputs, dt);
        return { state: { ...base.state, score: base.state.score + counter }, events: base.events };
      },
    };
    const detCheck = worldContractChecks(broken)[1]!;
    expect(() => detCheck.run()).toThrow(/nicht deterministisch|weicht ab/);
  });

  it('erkennt NaN im Zustand über Snapshot- und Rand-Prüfung', () => {
    const broken: AnyWorldModule = {
      ...sampleWorld,
      step(state) {
        return { state: { ...state, x: Number.NaN }, events: [] };
      },
    };
    const snapCheck = worldContractChecks(broken)[2]!;
    expect(() => snapCheck.run()).toThrow(/Ungültige Zahl/);
  });
});

describe('welt3d/light: Import-Reinheit', () => {
  it('enthält keine Abhängigkeiten auf three, React, Rapier oder DOM-Globals', () => {
    const dir = new URL('../src/light/', import.meta.url);
    const files = nodeFs.readdirSync(dir).filter((name) => name.endsWith('.ts'));
    expect(files.length).toBeGreaterThanOrEqual(4);
    for (const file of files) {
      const src = nodeFs.readFileSync(new URL(file, dir), 'utf8');
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');
      expect(src, file).not.toMatch(/from\s+['"](?:three|react|@react-three|@dimforge\/rapier)/);
      expect(code, file).not.toMatch(/\b(?:window|document)\b/);
    }
  });
});

describe('ownReactionClip (#1585)', () => {
  const r = { clip: 'winken', at: 1000 };
  it('spielt die Reaktion kurz, im Stehen', () => {
    expect(ownReactionClip(r, 1500, { speedXZ: 0, grounded: true })).toBe('winken');
  });
  it('endet nach der Laufzeit, beim Loslaufen und in der Luft', () => {
    expect(ownReactionClip(r, 1000 + WORLD_REACTION_MS + 1, { speedXZ: 0, grounded: true })).toBeNull();
    expect(ownReactionClip(r, 1500, { speedXZ: 3, grounded: true })).toBeNull();
    expect(ownReactionClip(r, 1500, { speedXZ: 0, grounded: false })).toBeNull();
  });
  it('ohne Reaktion oder mit Zeit vor dem Auslösen nichts', () => {
    expect(ownReactionClip(null, 1500, { speedXZ: 0, grounded: true })).toBeNull();
    expect(ownReactionClip(r, 500, { speedXZ: 0, grounded: true })).toBeNull();
  });
});
