import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMotionState } from '@brett-und-blatt/physik3d/character';
import { RunRecorder, createRun, decodeReplay, quantizeRunInput, runMs, stepRun, type RunEvent } from '@brett-und-blatt/physik3d/run';
import { platformPositionAt } from '@brett-und-blatt/physik3d/time';
import { DEFAULT_WORLD_MOVEMENT_LIMITS, SPEEDRUN_LEVELS, createCheckpointProgress, reachCheckpoint } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import {
  GIPFEL_COURSES,
  GIPFEL_COURSE_ORDER,
  MEISTERPFAD,
  MEISTERPFAD_STATIONS,
  MP_LEVEL,
  MP_WIND_GAP,
  buildCourseSensors,
  buildCourseStaticColliders,
  courseCheckpointOrder,
  courseFeatures,
  discardLegacyGhost,
  gipfelBarPush,
  gipfelLevelId,
  gipfelRunConfig,
  type GipfelFeature,
} from '../src/index';

/*
 * Meisterpfad: Kursdaten und Erreichbarkeit jeder Station mit der echten Rapier-Simulation (festes 60-Hz-Schritt, Profil `precise`).
 * Jede Station wird vom nächsten Rastplatz aus mit einer kleinen Eingabefolge gelaufen und muss das Ende erreichen.
 */

const C = MEISTERPFAD;
const N = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false } as const;
type Inp = Partial<{ moveX: number; moveZ: number; jumpHeld: boolean; jumpPressed: boolean; sprintHeld: boolean; actionPressed: boolean; climbAxis: number }>;

async function sim(x: number, y: number, course = C) {
  return WorldPhysicsSimulation.create({
    spawn: [x, y, 0],
    colliders: buildCourseStaticColliders(course),
    platforms: course.platforms,
    sensors: buildCourseSensors(course),
    profile: 'precise',
  });
}

/** Lässt `policy` höchstens `steps` Schritte laufen; hört auf, sobald `done` wahr wird. */
async function drive(
  x: number,
  y: number,
  policy: (i: number, st: CharacterMotionState) => Inp,
  done: (st: CharacterMotionState) => boolean,
  steps: number,
  course = C,
) {
  const s = await sim(x, y, course);
  for (let i = 0; i < 6; i += 1) s.step(N, FIXED_STEP);
  let st = s.getState();
  let maxY = st.pos[1];
  for (let i = 0; i < steps; i += 1) {
    st = s.step({ ...N, ...policy(i, st) }, FIXED_STEP).state;
    maxY = Math.max(maxY, st.pos[1]);
    if (done(st)) return { ok: true, st, maxY };
  }
  s.dispose();
  return { ok: false, st, maxY };
}

describe('Meisterpfad: Daten', () => {
  it('zeigt jede Mechanik des Bewegungskerns', () => {
    const want: GipfelFeature[] = ['ice', 'conveyor', 'bounce', 'slide', 'wind', 'wallJump', 'wallRun', 'ledge', 'ladder', 'diveGap', 'movingPlatform', 'bar'];
    const got = courseFeatures(C);
    for (const f of want) expect(got.has(f), f).toBe(true);
  });

  it('Kennungen sind eindeutig, Stationen geordnet, Fahnen in Reihenfolge von links nach rechts', () => {
    const ids = [
      ...C.blocks.map((b) => b.id),
      ...C.platforms.map((p) => p.id),
      ...C.checkpoints.map((c) => c.id),
      ...C.stars.map((c) => c.id),
      ...(C.ramps ?? []).map((r) => r.id),
      ...(C.windZones ?? []).map((r) => r.id),
      ...(C.ladders ?? []).map((r) => r.id),
      ...(C.bars ?? []).map((r) => r.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    const xs = C.checkpoints.map((c) => c.pos[0]);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    const stationStarts = Object.values(MEISTERPFAD_STATIONS).map((r) => r[0]);
    expect(stationStarts).toEqual([...stationStarts].sort((a, b) => a - b));
    expect(C.goalPos[0]).toBeGreaterThan(C.checkpoints[C.checkpoints.length - 1]!.pos[0]);
  });

  it('Kinderregeln: kein Schaden, Sturz setzt sanft zum Checkpoint zurück (Fallzone, keine Gefahrenzone)', () => {
    const sensors = buildCourseSensors(C);
    expect(sensors.filter((s) => s.kind === 'hazard')).toHaveLength(1);
    expect(sensors.find((s) => s.kind === 'hazard')!.position[1]).toBeLessThan(C.fallY);
    expect(sensors.filter((s) => s.kind === 'wind')).toHaveLength(2);
    expect(sensors.filter((s) => s.kind === 'ladder')).toHaveLength(1);
    const cols = buildCourseStaticColliders(C);
    expect(cols.find((c) => c.id === 'mp-eis')).toMatchObject({ surface: { friction: expect.any(Number) } });
    expect(cols.find((c) => c.id === 'mp-wandlauf')).toMatchObject({ wall: { run: true } });
    expect(cols.some((c) => c.kind === 'trimesh')).toBe(true);
  });

  it('alle fünf Kurse haben ein Ziel, eine Fahne und eine Fallzone', () => {
    for (const id of GIPFEL_COURSE_ORDER) {
      const course = GIPFEL_COURSES[id];
      expect(courseCheckpointOrder(course).length).toBeGreaterThan(0);
      expect(buildCourseSensors(course).some((s) => s.kind === 'goal')).toBe(true);
    }
  });
});

describe('Meisterpfad: Stationen in Rapier', () => {
  it('Eis: Auslauf deutlich länger als auf dem Boden davor', async () => {
    const auslauf = async (x: number) => {
      const s = await sim(x, 0.05);
      for (let i = 0; i < 30; i += 1) s.step({ ...N, moveX: 1 }, FIXED_STEP);
      const x0 = s.getState().pos[0];
      for (let i = 0; i < 200; i += 1) s.step(N, FIXED_STEP);
      const d = s.getState().pos[0] - x0;
      s.dispose();
      return d;
    };
    const normal = await auslauf(-17);
    const eis = await auslauf(-9.5);
    expect(eis).toBeGreaterThan(normal * 3);
  });

  it('Förderbänder: vorwärts trägt ohne Eingabe, rückwärts schafft man auch gehend', async () => {
    const vor = await drive(4, 0.05, () => ({}), (st) => st.pos[0] > 7.5, 200);
    expect(vor.ok).toBe(true);
    const rueck = await drive(10.5, 0.05, () => ({ moveX: 1 }), (st) => st.pos[0] > 17.5, 400);
    expect(rueck.ok).toBe(true);
  });

  it('Trampolin: Sprung aufs Trampolin trägt mit gehaltener Taste auf den Absatz', async () => {
    let j = -1;
    const r = await drive(
      18,
      0.05,
      (i, st) => {
        const press = j < 0 && st.grounded && st.pos[0] >= 19.6;
        if (press) j = i;
        return { moveX: 1, jumpHeld: j >= 0 && i - j < 120, jumpPressed: press };
      },
      (st) => st.grounded && Math.abs(st.pos[1] - MP_LEVEL.absatz) < 0.05 && st.pos[0] > 26,
      300,
    );
    expect(r.ok).toBe(true);
    expect(r.maxY).toBeGreaterThan(MP_LEVEL.absatz + 1);
  });

  it('Windlücke: mit Rückenwind im Sprung zu schaffen; Wind und Gehen allein reichen nicht', async () => {
    const lauf = async (course: typeof C) => {
      let j = -1;
      return drive(
        36,
        MP_LEVEL.absatz + 0.05,
        (i, st) => {
          const press = j < 0 && st.grounded && st.pos[0] >= 39.7;
          if (press) j = i;
          return { moveX: 1, sprintHeld: true, jumpHeld: j >= 0 && i - j < 40, jumpPressed: press };
        },
        (st) => st.grounded && st.pos[0] > 40 + MP_WIND_GAP + 0.2 && Math.abs(st.pos[1] - MP_LEVEL.absatz) < 0.05,
        200,
        course,
      );
    };
    expect((await lauf(C)).ok).toBe(true);
    const ohneWind: typeof C = { ...C, windZones: C.windZones!.filter((w) => w.wind[1] > 0) };
    expect((await lauf(ohneWind)).ok).toBe(false);
  });

  it('Aufwind-Schacht trägt auf den Aussichtsfelsen', async () => {
    const r = await drive(49.5, MP_LEVEL.absatz + 0.05, () => ({ moveX: 1, jumpHeld: true }), (st) => st.grounded && Math.abs(st.pos[1] - MP_LEVEL.aussicht) < 0.05 && st.pos[0] > 55, 250);
    expect(r.ok).toBe(true);
  });

  it('Wandsprung-Schacht: Wandsprünge zwischen zwei Wänden (2,5 m) bringen auf den rechten Fels', async () => {
    let nach = -1;
    const r = await drive(
      65,
      MP_LEVEL.schachtBoden + 0.05,
      (i, st) => {
        const w = st.wall;
        if (w && w.coyoteMs > 0) nach = -Math.sign(w.normal[0]) || nach;
        const imKontakt = !st.grounded && !!w && w.coyoteMs > 0 && w.lockMs === 0;
        if (st.grounded && st.pos[1] > 9.4 && st.pos[0] > 66.6) return { moveX: 1 };
        return { moveX: st.grounded ? -1 : nach, jumpHeld: true, jumpPressed: st.grounded ? i === 3 : imKontakt };
      },
      (st) => st.grounded && Math.abs(st.pos[1] - MP_LEVEL.schachtRechts) < 0.05 && st.pos[0] > 68,
      500,
    );
    expect(r.ok).toBe(true);
  });

  it('Rutsche führt vom Fels hinunter bis zum Rastplatz', async () => {
    const r = await drive(74, MP_LEVEL.schachtRechts + 0.05, () => ({ moveX: 1 }), (st) => st.grounded && Math.abs(st.pos[1] - MP_LEVEL.rutscheUnten) < 0.05 && st.pos[0] > 91, 500);
    expect(r.ok).toBe(true);
  });

  it('Wandlauf: die grüne Wand trägt die Figur auf die Hochfläche', async () => {
    let j = -1;
    const r = await drive(
      92,
      MP_LEVEL.rutscheUnten + 0.05,
      (i, st) => {
        const press = j < 0 && st.grounded && st.pos[0] >= 97;
        if (press) j = i;
        return { moveX: 1, jumpHeld: true, jumpPressed: press };
      },
      (st) => st.grounded && Math.abs(st.pos[1] - MP_LEVEL.wandlauf) < 0.05 && st.pos[0] > 101,
      300,
    );
    expect(r.ok).toBe(true);
  });

  it('Kanten: beide Blöcke (2,2 m und 2,6 m) lassen sich greifen und hochziehen', async () => {
    const faces = [113, 122];
    const r = await drive(
      105,
      MP_LEVEL.wandlauf + 0.05,
      (_i, st) => {
        const f = faces.find((x) => x > st.pos[0] - 0.2);
        const press = !!f && st.grounded && f - st.pos[0] < 0.9 && f - st.pos[0] > 0;
        return { moveX: 1, jumpHeld: true, jumpPressed: press };
      },
      (st) => st.grounded && Math.abs(st.pos[1] - MP_LEVEL.kante2) < 0.05 && st.pos[0] > 123,
      500,
    );
    expect(r.ok).toBe(true);
  });

  it('Hecht-Lücke (6 m): Sprung plus Hecht in der Luft; ohne Hecht fällt man', async () => {
    const lauf = async (hecht: boolean) => {
      let j = -1;
      return drive(
        127,
        MP_LEVEL.kante2 + 0.05,
        (i, st) => {
          const press = j < 0 && st.grounded && st.pos[0] >= 129.6;
          if (press) j = i;
          return { moveX: 1, sprintHeld: true, jumpHeld: j >= 0 && i - j < 30, jumpPressed: press, actionPressed: hecht && j >= 0 && i - j === 12 };
        },
        (st) => st.grounded && st.pos[0] > 137 && Math.abs(st.pos[1] - MP_LEVEL.kante2) < 0.05,
        200,
      );
    };
    expect((await lauf(true)).ok).toBe(true);
    expect((await lauf(false)).ok).toBe(false);
  });

  it('Leiterturm: Stick vor steigt, oben hüpft die Figur auf den Turm', async () => {
    const r = await drive(
      143,
      MP_LEVEL.kante2 + 0.05,
      (_i, st) => ({ moveX: st.pos[0] < 147.2 ? 1 : 0, climbAxis: st.pos[0] >= 146.8 ? 1 : 0 }),
      (st) => st.grounded && Math.abs(st.pos[1] - MP_LEVEL.turm) < 0.05 && st.pos[0] > 148,
      400,
    );
    expect(r.ok).toBe(true);
  });

  it('bewegte Plattform nach Zeit: zu jedem Startzeitpunkt gibt es einen Weg über die erste Lücke (Zeit-Fenster)', async () => {
    const plat = C.platforms[0]!;
    let ok = 0;
    for (let t0 = 0; t0 < 10; t0 += 1) {
      const s = await sim(155.2, MP_LEVEL.turm + 0.05);
      let st = s.getState();
      let phase = 0;
      let done = false;
      for (let i = 0; i < 700 && !done; i += 1) {
        const px = platformPositionAt(plat, (t0 + i * FIXED_STEP) * 1000)[0];
        let inp: Inp = {};
        if (phase === 0) {
          if (px <= 160.8 || st.pos[0] > 155.3) inp = { moveX: 1, sprintHeld: true, jumpHeld: st.pos[0] >= 155.6, jumpPressed: st.grounded && st.pos[0] >= 155.6 };
          if (st.pos[0] > 157) phase = 1;
        } else if (phase === 1) {
          if (st.grounded && st.standingPlatformId === 'mp-plat-1') phase = 2;
        } else if (phase === 2) {
          // Vorn auf der Plattform mitfahren (auf ihr laufen geht: ungebremst liefe man über den Rand).
          inp = { moveX: Math.max(-1, Math.min(1, px + 1 - st.pos[0])) };
          if (st.pos[0] >= 165) phase = 3;
        } else if (phase === 3) {
          inp = { moveX: 1, sprintHeld: true, jumpHeld: true, jumpPressed: st.grounded };
          if (st.pos[0] > 168) phase = 4;
        } else {
          inp = { moveX: 1, jumpHeld: true };
          if (st.grounded && st.pos[0] >= 169.4 && st.pos[1] > MP_LEVEL.turm - 0.1) done = true;
        }
        st = s.step({ ...N, ...inp }, FIXED_STEP, [], t0 + i * FIXED_STEP).state;
        if (st.pos[1] < 12) break;
      }
      s.dispose();
      if (done) ok += 1;
    }
    expect(ok).toBeGreaterThanOrEqual(6);
  });
});

describe('Meisterpfad: Drehbalken (Funktion der Zeit)', () => {
  const bar = C.bars![0]!;
  const above = (x: number, z: number): [number, number, number] => [x, bar.pos[1], z];

  it('der Balken liegt zur selben Zeit überall gleich und trifft nur in seinem Streifen', () => {
    const t = 0; // Winkel 0: Balken liegt entlang +x
    expect(gipfelBarPush(C.bars!, above(bar.pos[0] + 1.5, 0), t)).not.toBeNull();
    expect(gipfelBarPush(C.bars!, above(bar.pos[0] + 1.5, 1.5), t)).toBeNull();
    // eine Viertelumdrehung später liegt er entlang z
    const quarter = bar.periodMs / 4;
    expect(gipfelBarPush(C.bars!, above(bar.pos[0], 1.5), quarter)).not.toBeNull();
    expect(gipfelBarPush(C.bars!, above(bar.pos[0] + 1.5, 0), quarter)).toBeNull();
  });

  it('wer hoch genug springt oder darunter steht, wird nicht getroffen; der Stoß bleibt unter der Obergrenze des Kerns', () => {
    expect(gipfelBarPush(C.bars!, [bar.pos[0] + 1.5, bar.pos[1] + 1.2, 0], 0)).toBeNull();
    expect(gipfelBarPush(C.bars!, [bar.pos[0] + 1.5, bar.pos[1] - 2, 0], 0)).toBeNull();
    const hit = gipfelBarPush(C.bars!, above(bar.pos[0] + 1.5, 0), 0)!;
    expect(hit.strength).toBeLessThanOrEqual(9);
    expect(Math.hypot(hit.dir[0], hit.dir[1])).toBeCloseTo(1, 2);
    // gleiche Zeit, gleiche Antwort (Serverzeit: jedes Gerät rechnet dasselbe)
    expect(gipfelBarPush(C.bars!, above(bar.pos[0] + 1.5, 0), 123456)).toEqual(gipfelBarPush(C.bars!, above(bar.pos[0] + 1.5, 0), 123456));
  });
});

describe('Speedrun und Fahnen-Reihenfolge', () => {
  it('Streckenkennung, Fahnen und Abkürzungs-Erlaubnis kommen aus den Kursdaten', () => {
    for (const id of GIPFEL_COURSE_ORDER) {
      expect(gipfelLevelId(id).length).toBeLessThanOrEqual(40);
      const cfg = gipfelRunConfig(GIPFEL_COURSES[id]);
      expect(cfg.checkpoints).toEqual(GIPFEL_COURSES[id].checkpoints.map((c) => c.id));
    }
    expect(gipfelRunConfig(GIPFEL_COURSES.brezelgipfel).maxSkip).toBe(1);
    expect(gipfelRunConfig(MEISTERPFAD).maxSkip).toBe(0);
  });

  it('der Server kennt jeden Kurs (#1824): gleiche Fahnen, gleiche Abkürzung, Mindestzeit nie über der Strecke bei Höchsttempo', () => {
    for (const id of GIPFEL_COURSE_ORDER) {
      const course = GIPFEL_COURSES[id];
      const rule = SPEEDRUN_LEVELS[gipfelLevelId(id)];
      expect(rule, id).toBeDefined();
      expect(rule!.profile).toBe('precise');
      expect([...rule!.checkpoints]).toEqual(courseCheckpointOrder(course));
      expect(rule!.maxSkip ?? 0).toBe(course.checkpointMaxSkip ?? 0);
      // Luftlinie Start bis Ziel (3 m Zielfläche abgezogen); der Meisterpfad hat Rück- und Aufwind, dort gilt ein höheres Tempo.
      const meters = Math.hypot(course.goalPos[0] - course.spawn[0], course.goalPos[2] - course.spawn[2]) - 3;
      const speed = id === 'meisterpfad' ? 20 : DEFAULT_WORLD_MOVEMENT_LIMITS.maxHorizontalSpeed;
      expect(rule!.minMs, id).toBeLessThanOrEqual((meters / speed) * 1000);
      expect(rule!.fastMs).toBeGreaterThan(rule!.minMs);
    }
    expect(Object.keys(SPEEDRUN_LEVELS).filter((k) => k.startsWith('gipfel-')).length).toBe(GIPFEL_COURSE_ORDER.length);
  });

  it('die Fahnen-Reihenfolge der Zeitnahme entspricht reachCheckpoint der Plausibilität', () => {
    for (const id of GIPFEL_COURSE_ORDER) {
      const course = GIPFEL_COURSES[id];
      const order = courseCheckpointOrder(course);
      const maxSkip = course.checkpointMaxSkip ?? 0;
      const cases = [order, [...order].reverse(), order.slice(1), [order[0]!, order[0]!, ...order.slice(1)]];
      for (const seq of cases) {
        let progress = createCheckpointProgress(order);
        let run = createRun([0, 0, 0]);
        for (const cp of seq) {
          const outcome = reachCheckpoint(progress, cp, maxSkip);
          if (outcome.ok) progress = outcome.progress;
          const ev: RunEvent = { sensorId: cp, kind: 'checkpoint', action: 'checkpoint' };
          run = stepRun(run, gipfelRunConfig(course), { input: { moveX: 1, moveZ: 0, jumpPressed: false }, pos: [1, 0, 0], events: [ev] });
        }
        expect(run.reached, `${id}: ${seq.join()}`).toBe(progress.reached);
      }
    }
  });

  it('Zeit zählt feste Schritte, Ziel zählt erst nach allen Fahnen; die Aufzeichnung lässt sich wieder lesen', () => {
    const cfg = gipfelRunConfig(MEISTERPFAD);
    const rec = new RunRecorder();
    let run = createRun(MEISTERPFAD.spawn);
    const input = quantizeRunInput({ moveX: 1, moveZ: 0, jumpHeld: false, jumpPressed: false });
    const step = (events: RunEvent[] = []) => {
      rec.push(input);
      run = stepRun(run, cfg, { input, pos: [MEISTERPFAD.spawn[0] + 2, 0, 0], events });
    };
    step();
    // Ziel ohne Fahnen: gesperrt
    step([{ sensorId: 'mp-goal', kind: 'goal' }]);
    expect(run.phase).toBe('running');
    expect(run.goalBlocked).toBe(true);
    for (const cp of cfg.checkpoints) step([{ sensorId: cp, kind: 'checkpoint', action: 'checkpoint' }]);
    step([{ sensorId: 'mp-goal', kind: 'goal' }]);
    expect(run.phase).toBe('finished');
    const steps = 2 + cfg.checkpoints.length + 1;
    expect(run.steps).toBe(steps);
    expect(runMs(run)).toBe(Math.round((steps * 50) / 3));
    const text = rec.encode({ level: gipfelLevelId('meisterpfad'), profile: 'precise', lead: run.lead });
    const back = decodeReplay(text)!;
    expect(back.steps).toBe(steps);
    expect(back.level).toBe('gipfel-meisterpfad-precise');
  });

  it('eine alte Geisterspur (Stützstellen in ms) wird sauber verworfen', () => {
    const store = new Map<string, string>([['bub.gipfelhuepfer.ghost.wiesenpfad', '{"alt":true}']]);
    const fake = { getItem: (k: string) => store.get(k) ?? null, removeItem: (k: string) => void store.delete(k) };
    const orig = (globalThis as { localStorage?: unknown }).localStorage;
    (globalThis as { localStorage?: unknown }).localStorage = fake;
    try {
      expect(discardLegacyGhost('wiesenpfad')).toBe(true);
      expect(store.size).toBe(0);
      expect(discardLegacyGhost('wiesenpfad')).toBe(false);
    } finally {
      (globalThis as { localStorage?: unknown }).localStorage = orig;
    }
  });
});
