import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { describe, expect, it } from 'vitest';
import {
  GIPFELSTURM,
  GIPFEL_COURSES,
  GIPFEL_COURSE_ORDER,
  GS_SPIRAL,
  KT_DECKS,
  KT_TOP,
  KULLERTURM,
  MT_LEVEL,
  MT_PENDULUMS,
  MT_WHEELS,
  MUEHLENTAL,
  ballHit,
  ballRun,
  ballsAt,
  blockTiles,
  buildCourseSensors,
  buildCourseStaticColliders,
  buildSpiral,
  courseArea,
  courseCheckpointOrder,
  coursePlacements,
  courseFeatures,
  deckY,
  gondolaAt,
  pathPoint,
  pendulumAt,
  type GipfelCourseSpec,
} from '../src/index';

type Input = Partial<{ moveX: number; moveZ: number; jumpHeld: boolean; jumpPressed: boolean; sprintHeld: boolean }>;
const N = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false } as const;

/** Springt sauber: Taste drücken und halten, bis die Figur wieder steht. */
class Jumper {
  private held = 0;
  input(st: CharacterMotionState, want: boolean): Pick<Input, 'jumpHeld' | 'jumpPressed'> {
    if (this.held > 0) {
      this.held -= 1;
      return { jumpHeld: true, jumpPressed: false };
    }
    if (!want || !st.grounded) return { jumpHeld: false, jumpPressed: false };
    this.held = 30;
    return { jumpHeld: true, jumpPressed: true };
  }
}

async function play(course: GipfelCourseSpec, maxSec: number, policy: (st: CharacterMotionState, sec: number, seen: ReadonlySet<string>) => Input) {
  const s = await WorldPhysicsSimulation.create({
    spawn: [course.spawn[0], course.spawn[1], course.spawn[2]],
    colliders: buildCourseStaticColliders(course),
    platforms: course.platforms,
    sensors: buildCourseSensors(course),
    profile: 'precise',
  });
  const seen = new Set<string>();
  const order: string[] = [];
  let falls = 0;
  let st = s.getState();
  let sec = 0;
  for (; sec < maxSec && !order.includes(`${course.id}-goal`); sec += FIXED_STEP) {
    const r = s.step({ ...N, ...policy(st, sec, seen) }, FIXED_STEP);
    st = r.state;
    for (const e of r.events) {
      if (e.kind === 'hazard') falls += 1;
      if (!seen.has(e.sensorId)) order.push(e.sensorId);
      seen.add(e.sensorId);
    }
  }
  s.dispose();
  return { goal: seen.has(`${course.id}-goal`), flags: order.filter((id) => course.checkpoints.some((c) => c.id === id)), falls, sec, pos: st.pos };
}

describe('Kenney-Kleid aller Kurse', () => {
  it('nutzt nur übernommene Modelle und füllt jeden sichtbaren Block genau aus', () => {
    for (const id of GIPFEL_COURSE_ORDER) {
      const c = GIPFEL_COURSES[id];
      const placed = coursePlacements(c);
      expect(placed.length, id).toBeGreaterThan(20);
      expect(placed.length, id).toBeLessThan(700);
      for (const p of placed) expect(hasKenneyModel(p), `${id}: ${p.kit}/${p.model}`).toBe(true);
      for (const b of c.blocks.filter((o) => !o.hidden)) {
        const boxes = blockTiles(b).map((p) => placementBox(p));
        const top = Math.max(...boxes.map((o) => o.max[1]));
        expect(top, b.id).toBeCloseTo(b.center[1] + b.size[1] / 2, 2);
        for (const axis of [0, 2] as const) {
          const lo = Math.min(...boxes.map((o) => o.min[axis]));
          const hi = Math.max(...boxes.map((o) => o.max[axis]));
          // Höchstens die Grasnarbe steht über (gut 4 % einer Kachel), nichts fehlt am Rand.
          expect(lo, b.id).toBeLessThanOrEqual(b.center[axis] - b.size[axis] / 2 + 0.03);
          expect(hi, b.id).toBeGreaterThanOrEqual(b.center[axis] + b.size[axis] / 2 - 0.03);
          expect(hi - lo, b.id).toBeLessThan(b.size[axis] + 0.35);
        }
      }
    }
  });

  it('fängt Stürze entlang der ganzen Strecke auf', () => {
    for (const id of GIPFEL_COURSE_ORDER) {
      const c = GIPFEL_COURSES[id];
      const hazard = buildCourseSensors(c).find((s) => s.kind === 'hazard')!;
      const a = courseArea(c);
      expect(hazard.position[0] - hazard.half[0], id).toBeLessThan(a.x0 - 20);
      expect(hazard.position[0] + hazard.half[0], id).toBeGreaterThan(a.x1 + 20);
      expect(hazard.position[2] - hazard.half[2], id).toBeLessThan(a.z0 - 20);
      expect(hazard.position[2] + hazard.half[2], id).toBeGreaterThan(a.z1 + 20);
    }
  });
});

describe('Kullerturm', () => {
  const track = KULLERTURM.balls![0]!;

  it('jede Kugel rollt alle Decks hinunter bis zum Ablauf, immer gleich', () => {
    expect(courseFeatures(KULLERTURM).has('balls')).toBe(true);
    track.launches.forEach((_, i) => {
      const { run, durationMs } = ballRun(track, i);
      expect(durationMs).toBeGreaterThan(30_000);
      expect(durationMs).toBeLessThan(track.limitSec * 1000);
      expect(run.hits.at(-1)!.at[0]).toBeLessThan(-9);
      expect(run.hits.at(-1)!.at[1]).toBeLessThan(2);
    });
    expect(ballsAt(track, 123_456)).toEqual(ballsAt(track, 123_456));
    expect(ballsAt(track, Number.NaN)).toEqual([]);
    expect(ballsAt(track, 200_000).length).toBeLessThan(20);
  });

  it('trifft nur, wer im Weg steht, und stößt mit der Kugel', () => {
    const ball = ballsAt(track, 200_000).find((b) => b.scale === 1 && Math.abs(b.vel[0]) > 2)!;
    const hit = ballHit(track, 200_000, [ball.pos[0], ball.pos[1] - track.radius, ball.pos[2]])!;
    expect(Math.sign(hit.dir[0])).toBe(Math.sign(ball.vel[0]));
    expect(ballHit(track, 200_000, [ball.pos[0], ball.pos[1] + 0.9, ball.pos[2]])).toBeNull();
    // Der Startplatz hinter dem Ablauf ist sicher.
    for (let t = 200_000; t < 230_000; t += 50) expect(ballHit(track, t, KULLERTURM.spawn)).toBeNull();
  });

  it('ist mit der echten Physik von unten bis aufs Dach zu schaffen, die meisten Kugeln lassen sich überspringen', async () => {
    const jump = new Jumper();
    let deck = 0;
    let hits = 0;
    let cooldown = 0;
    const r = await play(KULLERTURM, 120, (st, sec) => {
      while (deck < KT_DECKS && st.grounded && st.pos[1] > deckY(deck, 13 * (deck % 2 ? -1 : 1)) + 1.4) deck += 1;
      const ms = 200_000 + sec * 1000;
      cooldown -= 1;
      if (cooldown <= 0 && ballHit(track, ms, st.pos)) {
        hits += 1;
        cooldown = 60;
      }
      if (deck === KT_DECKS) return { moveX: -1 };
      const dir = deck % 2 ? -1 : 1;
      // Nach dem Federsprung zurück aufs nächste Deck lenken.
      if (!st.grounded && st.pos[1] > deckY(deck, 13 * dir) + 2.2) return { moveX: -dir };
      const near = ballsAt(track, ms).some((b) => b.ageMs > 0 && Math.abs(b.pos[1] - st.pos[1]) < 1.4 && (b.pos[0] - st.pos[0]) * dir > 0 && (b.pos[0] - st.pos[0]) * dir < 2.6);
      return { moveX: dir, ...jump.input(st, near) };
    });
    expect(r.goal, JSON.stringify(r)).toBe(true);
    expect(r.flags).toEqual(courseCheckpointOrder(KULLERTURM));
    expect(r.falls).toBe(0);
    expect(r.pos[1]).toBeGreaterThan(KT_TOP - 0.5);
    expect(hits).toBeLessThanOrEqual(3);
  });
});

describe('Mühlental', () => {
  it('Gondeln und Schaukeln sind reine Funktionen der Zeit', () => {
    const w = MT_WHEELS[0]!;
    expect(gondolaAt(w, 0, w.periodSec)[0]).toBeCloseTo(gondolaAt(w, 0, 0)[0], 6);
    // Links geht es aufwärts.
    const left = [0, 1, 2, 3].map((i) => i).find((i) => gondolaAt(w, i, 0)[0] < w.center[0] - 3)!;
    expect(gondolaAt(w, left, 0.5)[1]).toBeGreaterThan(gondolaAt(w, left, 0)[1]);
    for (const p of MT_PENDULUMS) for (let s = 0; s < 20; s += 0.5) expect(Math.hypot(pendulumAt(p, s)[0] - p.pivot[0], pendulumAt(p, s)[1] - p.pivot[1])).toBeCloseTo(p.length, 6);
  });

  it('ist mit der echten Physik über Räder und Schaukeln zu schaffen', async () => {
    const jump = new Jumper();
    const stops = [
      { until: -1, edge: -7.2, land: [4, 10], top: MT_LEVEL.ufer },
      { until: 9, edge: 9.6, land: [20.6, 26.2], top: MT_LEVEL.hof },
      { until: 25, edge: 25.9, land: [37.6, 44.6], top: MT_LEVEL.speicher },
      { until: 44, edge: 44.3, land: [64, 77], top: MT_LEVEL.muehle },
    ];
    let leaving = false;
    let aim: ((sec: number) => readonly number[]) | null = null;
    const r = await play(MUEHLENTAL, 150, (st, sec) => {
      const x = st.pos[0];
      const leg = stops.find((s) => x < s.land[0]! - 0.1) ?? null;
      if (!leg) return { moveX: 1 };
      const on = MUEHLENTAL.platforms.find((p) => p.id === st.standingPlatformId);
      const next = MUEHLENTAL.platforms.map((p) => ({ p, a: p.positionAt!(sec), b: p.positionAt!(sec + 0.55) }));
      const jumpTo = (tx: number, ty: number, reach: number) => ty - st.pos[1] < 1.15 && ty - st.pos[1] > -2.2 && Math.abs(tx - x) < reach && tx > x + 0.6;
      if (!st.grounded) {
        // In der Luft auf das nächste Ziel zuhalten.
        if (leaving) return { moveX: 1, ...jump.input(st, false) };
        if (aim) return { moveX: Math.max(-1, Math.min(1, (aim(sec)[0]! - x) * 1.5)), ...jump.input(st, false) };
        const targets = [...next.filter((n) => n.b[0] > x - 0.8 && n.b[1] < st.pos[1] + 1.2).map((n) => n.b[0]), ...(x > leg.land[0]! - 4.5 ? [leg.land[0]! + 0.8] : [])];
        const t = targets.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
        return { moveX: t === undefined ? 0.4 : Math.max(-1, Math.min(1, (t - x) * 1.5)), ...jump.input(st, false) };
      }
      if (on) {
        const here = on.positionAt!(sec);
        leaving = leg.top - st.pos[1] < 1.1 && leg.land[0]! - x < 3.4;
        if (leaving) return { moveX: 1, ...jump.input(st, leg.land[0]! - x > 0.4) };
        const hop = next.find((n) => n.p !== on && n.a[0] > here[0] + 1.5 && jumpTo(n.b[0], n.b[1], 3.6));
        aim = hop && !on.id.startsWith('mt-rad') ? hop.p.positionAt! : null;
        if (aim) return { moveX: 1, ...jump.input(st, true) };
        return { moveX: Math.max(-1, Math.min(1, (here[0] - x) * 2)) };
      }
      leaving = false;
      aim = null;
      if (x < leg.edge - 0.5) return { moveX: 1 };
      const go = next.some((n) => jumpTo(n.b[0], n.b[1] + 0.18, 3.4));
      return go ? { moveX: 1, ...jump.input(st, true) } : { moveX: Math.max(-1, Math.min(1, (leg.edge - 0.3 - x) * 3)) };
    });
    expect(r.goal, JSON.stringify(r)).toBe(true);
    expect(r.flags).toEqual(courseCheckpointOrder(MUEHLENTAL));
  }, 30_000);
});

describe('Gipfelsturm', () => {
  it('das Bergnetz ist gerundet, endlich und klein genug', () => {
    const { vertices, indices } = buildSpiral(GS_SPIRAL);
    expect(indices.length / 3).toBeLessThan(4000);
    for (const v of vertices) expect(Number.isInteger(v * 1024)).toBe(true);
    expect(Math.max(...indices)).toBe(vertices.length / 3 - 1);
  });

  it('Schneekugeln rollen über alle Windungen bis auf die Wiese', () => {
    for (const track of GIPFELSTURM.balls!) {
      track.launches.forEach((_, i) => {
        const { run } = ballRun(track, i);
        expect(run.stop[1]).toBeLessThan(1);
        expect(Math.hypot(run.stop[0], run.stop[2])).toBeGreaterThan(24);
      });
    }
  });

  it('der Weg führt mit der echten Physik an allen Fahnen vorbei zum Gipfel', async () => {
    const jump = new Jumper();
    const logs = GIPFELSTURM.extraColliders!.filter((c) => c.id.startsWith('gs-stamm'));
    let t = 0;
    const r = await play(GIPFELSTURM, 140, (st) => {
      while (t < GS_SPIRAL.turns) {
        const p = pathPoint(GS_SPIRAL, t);
        if (Math.hypot(p[0] - st.pos[0], p[2] - st.pos[2]) > 1.6) break;
        t += 0.004;
      }
      const goal = t >= GS_SPIRAL.turns ? GIPFELSTURM.goalPos : pathPoint(GS_SPIRAL, t);
      const dx = goal[0] - st.pos[0];
      const dz = goal[2] - st.pos[2];
      const len = Math.hypot(dx, dz) || 1;
      const near = logs.some((l) => l.kind === 'cuboid' && Math.hypot(l.position[0] - st.pos[0], l.position[2] - st.pos[2]) < 1.7 && Math.abs(l.position[1] - st.pos[1]) < 1);
      return { moveX: dx / len, moveZ: dz / len, sprintHeld: false, ...jump.input(st, near) };
    });
    expect(r.goal, JSON.stringify({ ...r, t })).toBe(true);
    expect(r.flags).toEqual(courseCheckpointOrder(GIPFELSTURM));
  }, 30_000);
});
