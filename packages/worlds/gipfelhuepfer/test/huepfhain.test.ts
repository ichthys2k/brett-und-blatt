import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import {
  DEFAULT_STOMP_CONFIG,
  enemyPoseAt,
  firstEnemyContact,
  judgeEnemyContact,
  type EnemySpec,
} from '@brett-und-blatt/physik3d/stomp';
import { describe, expect, it } from 'vitest';
import { GIPFEL_COURSES, HH_LEVEL, HUEPFHAIN, buildCourseSensors, buildCourseStaticColliders, courseFeatures } from '../src/index';

const C = HUEPFHAIN;
const N = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false } as const;
type Inp = Partial<{ moveX: number; jumpHeld: boolean; jumpPressed: boolean; sprintHeld: boolean }>;

async function sim(x: number, y: number) {
  return WorldPhysicsSimulation.create({
    spawn: [x, y, 0],
    colliders: buildCourseStaticColliders(C),
    platforms: C.platforms,
    sensors: buildCourseSensors(C),
    profile: 'precise',
  });
}

async function drive(x: number, y: number, policy: (i: number, st: CharacterMotionState) => Inp, done: (st: CharacterMotionState) => boolean, steps: number) {
  const s = await sim(x, y);
  for (let i = 0; i < 6; i += 1) s.step(N, FIXED_STEP);
  let st = s.getState();
  for (let i = 0; i < steps; i += 1) {
    st = s.step({ ...N, ...policy(i, st) }, FIXED_STEP).state;
    if (done(st)) {
      s.dispose();
      return { ok: true, st };
    }
  }
  s.dispose();
  return { ok: false, st };
}

const walker: EnemySpec = { id: 'w', kind: 'walker', from: [0, 0, 0], to: [4, 0, 0], speed: 2, pauseMs: 500 };
const spiky: EnemySpec = { ...walker, id: 's', kind: 'spiky' };

describe('Gegner: Weg als Funktion der Zeit', () => {
  it('läuft hin und her mit Pausen und ist wiederholbar', () => {
    expect(enemyPoseAt(walker, 0)).toEqual({ pos: [0, 0, 0], dir: 1 });
    expect(enemyPoseAt(walker, 1000).pos[0]).toBe(2);
    expect(enemyPoseAt(walker, 2200)).toEqual({ pos: [4, 0, 0], dir: 1 });
    expect(enemyPoseAt(walker, 3500).dir).toBe(-1);
    expect(enemyPoseAt(walker, 3500).pos[0]).toBe(2);
    expect(enemyPoseAt(walker, 5000).pos[0]).toBe(0);
    expect(enemyPoseAt(walker, 123456)).toEqual(enemyPoseAt(walker, 123456));
    expect(enemyPoseAt({ ...walker, offsetMs: 1000 }, 0).pos[0]).toBe(2);
  });
  it('Flatterkäfer schweben auf und ab', () => {
    const f: EnemySpec = { id: 'f', kind: 'flyer', from: [0, 3, 0], to: [4, 3, 0], speed: 1, bobHeight: 0.4, bobPeriodMs: 2000 };
    expect(enemyPoseAt(f, 500).pos[1]).toBeCloseTo(3.4, 2);
    expect(enemyPoseAt(f, 1500).pos[1]).toBeCloseTo(2.6, 2);
  });
});

describe('Gegner: Draufspringen, Stoß, Igel', () => {
  const at: [number, number, number] = [2, 0, 0];
  it('fallend von oben ist Draufspringen; mit gehaltener Sprungtaste federt es höher', () => {
    const a = judgeEnemyContact(walker, at, [2, 0.8, 0], [0, -4, 0]);
    expect(a).toEqual({ kind: 'stomp', enemyId: 'w', bounce: DEFAULT_STOMP_CONFIG.bounceSpeed });
    const b = judgeEnemyContact(walker, at, [2.2, 0.9, 0], [0, -2, 0], true);
    expect(b).toMatchObject({ kind: 'stomp', bounce: DEFAULT_STOMP_CONFIG.bounceSpeedHeld });
  });
  it('steigende Figur und Seitentreffer ergeben nur einen sanften Stoß weg vom Gegner', () => {
    const rising = judgeEnemyContact(walker, at, [2, 0.8, 0], [0, 5, 0]);
    expect(rising?.kind).toBe('bump');
    const side = judgeEnemyContact(walker, at, [1.4, 0, 0], [3, 0, 0]);
    expect(side).toMatchObject({ kind: 'bump', dir: [-1, 0] });
    if (side?.kind === 'bump') expect(side.strength).toBeLessThanOrEqual(9);
  });
  it('Igelbürste lässt sich nicht betreten, zu weit weg oder zu hoch trifft nicht', () => {
    expect(judgeEnemyContact(spiky, at, [2, 0.8, 0], [0, -4, 0])?.kind).toBe('bump');
    expect(judgeEnemyContact(walker, at, [4, 0, 0], [0, 0, 0])).toBeNull();
    expect(judgeEnemyContact(walker, at, [2, 2, 0], [0, -4, 0])).toBeNull();
  });
  it('besiegte Gegner fehlen; Draufspringen hat Vorrang vor einem Seitenstoß', () => {
    const pos: [number, number, number] = [2, 0.8, 0];
    const vel: [number, number, number] = [0, -4, 0];
    const two = [{ ...spiky, id: 'a', from: [2, 0, 0] as [number, number, number], to: [2, 0, 0] as [number, number, number] }, { ...walker, id: 'b', from: [2, 0, 0] as [number, number, number], to: [2, 0, 0] as [number, number, number] }];
    expect(firstEnemyContact(two, new Set(), 0, pos, vel)?.kind).toBe('stomp');
    expect(firstEnemyContact(two, new Set(['b']), 0, pos, vel)?.kind).toBe('bump');
    expect(firstEnemyContact(two, new Set(['a', 'b']), 0, pos, vel)).toBeNull();
  });
});

describe('Hüpfhain: Daten', () => {
  it('ist ein Kurs, hat Seitenkamera, Gegner aller drei Arten und zeigt Plattformen und Balken', () => {
    expect(GIPFEL_COURSES.huepfhain).toBe(C);
    expect(C.defaultCamera).toBe('side25d');
    const kinds = new Set((C.enemies ?? []).map((e) => e.kind));
    expect([...kinds].sort()).toEqual(['flyer', 'spiky', 'walker']);
    const f = courseFeatures(C);
    expect(f.has('movingPlatform')).toBe(true);
    expect(f.has('bar')).toBe(true);
  });
  it('Kennungen sind eindeutig, Fahnen von links nach rechts, Gegner stehen auf Boden oder schweben darüber', () => {
    const ids = [...C.blocks, ...(C.enemies ?? []), ...C.platforms, ...C.checkpoints, ...C.stars, ...C.springs].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    const xs = C.checkpoints.map((c) => c.pos[0]);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    for (const e of C.enemies ?? []) {
      for (const p of [e.from, e.to]) {
        const under = C.blocks.find((b) => p[0] >= b.center[0] - b.size[0] / 2 && p[0] <= b.center[0] + b.size[0] / 2);
        const ground = under ? under.center[1] + under.size[1] / 2 : -Infinity;
        if (e.kind === 'flyer') expect(p[1]).toBeGreaterThanOrEqual(ground - 3);
        else expect(p[1], e.id).toBeCloseTo(ground, 2);
      }
    }
  });
});

describe('Hüpfhain: Erreichbarkeit mit der echten Simulation', () => {
  it('die erste Lücke (4 m) ist mit Sprung zu schaffen, ohne Sprung fällt man', async () => {
    let j = -1;
    const mit = await drive(
      8,
      0.05,
      (i, st) => {
        const press = j < 0 && st.grounded && st.pos[0] >= 11.2;
        if (press) j = i;
        return { moveX: 1, sprintHeld: true, jumpHeld: j >= 0 && i - j < 40, jumpPressed: press };
      },
      (st) => st.grounded && st.pos[0] > 16.2 && Math.abs(st.pos[1]) < 0.05,
      240,
    );
    expect(mit.ok).toBe(true);
    const ohne = await drive(8, 0.05, () => ({ moveX: 1 }), (st) => st.pos[0] > 16.2 && st.grounded, 240);
    expect(ohne.ok).toBe(false);
  });

  it('die Stufen (+1 m, +1 m) sind laufend und springend erreichbar', async () => {
    const r = await drive(
      26,
      0.05,
      (i, st) => ({ moveX: 1, jumpHeld: st.grounded && i % 5 === 0, jumpPressed: st.grounded }),
      (st) => st.grounded && st.pos[0] > 37 && Math.abs(st.pos[1] - HH_LEVEL.stufe2) < 0.05,
      400,
    );
    expect(r.ok).toBe(true);
  });

  it('Draufspringen auf einen Moosbrummer trägt höher als ein Sprung allein', async () => {
    const s = await sim(-3.5, 0.05);
    for (let i = 0; i < 6; i += 1) s.step(N, FIXED_STEP);
    // Figur über dem Gegner fallen lassen, dann abfedern.
    s.teleport([-3.5, 2.5, 0]);
    let st = s.getState();
    for (let i = 0; i < 200; i += 1) {
      st = s.step(N, FIXED_STEP).state;
      if (st.vel[1] < -3 && st.pos[1] < 1) break;
    }
    s.bounce(DEFAULT_STOMP_CONFIG.bounceSpeedHeld);
    let maxY = st.pos[1];
    for (let i = 0; i < 90; i += 1) {
      st = s.step(N, FIXED_STEP).state;
      maxY = Math.max(maxY, st.pos[1]);
    }
    s.dispose();
    // 13 m/s bei g = 24: rund 3,5 m Steighöhe, deutlich mehr als ein Sprung (~1,5 m).
    expect(maxY).toBeGreaterThan(3);
  });
});
