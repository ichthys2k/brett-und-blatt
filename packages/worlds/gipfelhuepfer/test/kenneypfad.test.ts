/*
 * Kurs 7 „Bunter Pfad“ (#1851): Daten aus Kenney-Teilen und Erreichbarkeit mit der echten Simulation. Ein einfacher
 * „Kinder-Fahrer“ läuft nur gehend (ohne Sprinten) nach rechts und springt an Kanten und vor Stufen; er muss alle Fahnen
 * und das Ziel erreichen. Ohne Springen endet der Lauf in der ersten Lücke (sanfter Rücksprung).
 */
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import {
  GIPFEL_COURSES,
  GIPFEL_COURSE_ORDER,
  KENNEYPFAD,
  KP_LEVEL,
  buildCourseSensors,
  buildCourseStaticColliders,
  buildCourseTerrainBoxes,
} from '../src/index';

const C = KENNEYPFAD;
const N = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false } as const;

interface Box {
  x0: number;
  x1: number;
  top: number;
}
const boxes: Box[] = C.blocks.map((b) => ({ x0: b.center[0] - b.size[0] / 2, x1: b.center[0] + b.size[0] / 2, top: b.center[1] + b.size[1] / 2 }));

describe('Bunter Pfad: Daten', () => {
  it('ist der siebte Kurs, ganz aus Teilen des Platformer Kit, ohne Voxel-Podeste', () => {
    expect(GIPFEL_COURSE_ORDER.at(-1)).toBe('kenneypfad');
    expect(GIPFEL_COURSES.kenneypfad).toBe(C);
    expect(C.difficulty).toBe('leicht');
    expect(C.kenney!.length).toBeGreaterThan(30);
    for (const p of C.kenney!) expect(hasKenneyModel(p), `${p.kit}/${p.model}`).toBe(true);
    expect(buildCourseTerrainBoxes(C)).toEqual([]);
    expect(C.deco).toEqual([]);
  });

  it('jedes tragende Teil steckt in einem Kollisionsblock, Deko hat keine Kollision', () => {
    for (const p of C.kenney!.filter((q) => q.solid)) {
      const w = placementBox(p);
      const inside = C.blocks.some(
        (b) =>
          w.min[0] >= b.center[0] - b.size[0] / 2 - 1e-3 &&
          w.max[0] <= b.center[0] + b.size[0] / 2 + 1e-3 &&
          Math.abs(w.max[1] - (b.center[1] + b.size[1] / 2)) < 1e-3,
      );
      expect(inside, `${p.model} bei x=${p.pos[0]}`).toBe(true);
    }
    expect(buildCourseStaticColliders(C).length).toBe(C.blocks.length);
    expect(C.kenney!.some((p) => !p.solid)).toBe(true);
  });

  it('Kinderregeln: Lücken höchstens 2,2 m, Stufen höchstens 1 m, Fahnen, Sterne und Ziel stehen auf Boden', () => {
    // Laufweg entlang x: tragende Oberflächen an z = 0 der Reihe nach.
    const path = [...boxes].filter((b) => b.top <= KP_LEVEL.hoch + 0.01).sort((a, b) => a.x0 - b.x0);
    const surfaces: Box[] = [];
    for (const b of path) {
      const last = surfaces.at(-1);
      // Kisten liegen auf dem Boden (Hindernis, kein Teil des Bodens).
      if (last && b.x0 >= last.x0 && b.x1 <= last.x1) continue;
      surfaces.push(b);
    }
    for (let i = 1; i < surfaces.length; i += 1) {
      const a = surfaces[i - 1]!;
      const b = surfaces[i]!;
      expect(b.x0 - a.x1, `Lücke vor x=${b.x0}`).toBeLessThanOrEqual(2.25);
      expect(b.top - a.top, `Stufe bei x=${b.x0}`).toBeLessThanOrEqual(1.01);
    }
    const onGround = (x: number, y: number) => boxes.some((b) => x >= b.x0 && x <= b.x1 && Math.abs(b.top - y) < 0.01);
    for (const cp of C.checkpoints) expect(onGround(cp.pos[0], cp.pos[1]), cp.id).toBe(true);
    expect(onGround(C.goalPos[0], C.goalPos[1])).toBe(true);
    expect(onGround(C.spawn[0], 0)).toBe(true);
    const xs = C.checkpoints.map((c) => c.pos[0]);
    expect([...xs].sort((a, b) => a - b)).toEqual(xs);
    expect(C.stars.length).toBeGreaterThanOrEqual(5);
    expect(new Set(C.stars.map((s) => s.id)).size).toBe(C.stars.length);
  });
});

async function sim(x: number, y: number) {
  return WorldPhysicsSimulation.create({
    spawn: [x, y, 0],
    colliders: buildCourseStaticColliders(C),
    platforms: C.platforms,
    sensors: buildCourseSensors(C),
    profile: 'precise',
  });
}

/** Springt an Kanten und vor höheren Blöcken; sonst gehen. */
function kidPolicy(st: CharacterMotionState): { jump: boolean } {
  if (!st.grounded) return { jump: false };
  const [x, y] = st.pos;
  const under = boxes.filter((b) => x >= b.x0 - 0.05 && x <= b.x1 + 0.05 && Math.abs(b.top - y) < 0.15);
  const edge = under.length > 0 && Math.max(...under.map((b) => b.x1)) - x < 0.7;
  const wall = boxes.some((b) => b.x0 > x && b.x0 - x < 0.9 && b.top > y + 0.3 && b.top - y < 1.6);
  return { jump: edge || wall };
}

async function run(policy: (st: CharacterMotionState) => { jump: boolean }, steps: number) {
  const s = await sim(C.spawn[0], C.spawn[1]);
  for (let i = 0; i < 6; i += 1) s.step(N, FIXED_STEP);
  let st = s.getState();
  const hits = new Set<string>();
  let held = 0;
  let falls = 0;
  for (let i = 0; i < steps; i += 1) {
    const { jump } = policy(st);
    if (jump) held = 30;
    const out = s.step({ ...N, moveX: 1, jumpPressed: jump, jumpHeld: held > 0 }, FIXED_STEP);
    held = Math.max(0, held - 1);
    st = out.state;
    for (const ev of out.events) {
      hits.add(ev.sensorId);
      if (ev.kind === 'hazard') falls += 1;
    }
    if (hits.has(`${C.id}-goal`)) break;
    if (falls > 0) break;
  }
  s.dispose();
  return { hits, falls, st };
}

describe('Bunter Pfad: Erreichbarkeit mit der echten Simulation', () => {
  it('gehend mit Sprüngen an Kanten und Stufen: alle Fahnen und das Ziel, ohne Sturz', async () => {
    const r = await run(kidPolicy, 60 * 90);
    expect(r.falls).toBe(0);
    for (const cp of C.checkpoints) expect(r.hits.has(cp.id), cp.id).toBe(true);
    expect(r.hits.has(`${C.id}-goal`)).toBe(true);
  });

  it('ohne Springen fällt man in die erste Lücke (sanfter Rücksprung über die Fallzone)', async () => {
    const r = await run(() => ({ jump: false }), 60 * 20);
    expect(r.falls).toBeGreaterThan(0);
    expect(r.hits.has('kp-cp-1')).toBe(false);
  });
});
