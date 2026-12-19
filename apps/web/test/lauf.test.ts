import { DEFAULT_WORLD_MOVEMENT_LIMITS, SPEEDRUN_LEVELS, createCheckpointProgress, reachCheckpoint, summarizeReplay } from '@brett-und-blatt/online';
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP } from '@brett-und-blatt/physik3d/character';
import { RUN_REPLAY_TOLERANCE, RunRecorder, createRun, decodeReplay, encodeReplay, quantizeRunInput, stepRun, type RunEvent } from '@brett-und-blatt/physik3d/run';
import { describe, expect, it } from 'vitest';
import { LABOR_RUN_CHECKPOINTS, LABOR_RUN_CONFIG, laborLevelId } from '../src/console/bewegungslabor/lauf';
import { LABOR_END_X, LABOR_PLATFORMS, LABOR_SENSORS, LABOR_SPAWN, buildLaborStaticColliders } from '../src/console/bewegungslabor/laborCourse';

/* Speedrun im Bewegungslabor (#1765, M6): Server und Parcours müssen dasselbe meinen. */

describe('Strecke und Server stimmen überein', () => {
  it('der Server kennt beide Profile des Labors mit denselben Checkpoints in Streckenreihenfolge', () => {
    for (const profile of ['precise', 'soft'] as const) {
      const rule = SPEEDRUN_LEVELS[laborLevelId(profile)];
      expect(rule, profile).toBeDefined();
      expect(rule!.profile).toBe(profile);
      expect([...rule!.checkpoints]).toEqual([...LABOR_RUN_CHECKPOINTS]);
    }
    const xs = LABOR_RUN_CHECKPOINTS.map((id) => LABOR_SENSORS.find((s) => s.id === id)!.position[0]);
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it('die Mindestzeit liegt nicht über der Strecke bei Höchsttempo (nie ein echter Lauf wird abgelehnt)', () => {
    const goal = LABOR_SENSORS.find((s) => s.kind === 'goal')!;
    const seconds = (goal.position[0] - LABOR_SPAWN[0]) / DEFAULT_WORLD_MOVEMENT_LIMITS.maxHorizontalSpeed;
    for (const rule of Object.values(SPEEDRUN_LEVELS)) {
      expect(rule.minMs).toBeLessThanOrEqual(seconds * 1000);
      expect(rule.fastMs).toBeGreaterThan(rule.minMs);
    }
    expect(LABOR_END_X).toBeGreaterThan(goal.position[0]);
  });
});

describe('Zwei Leser desselben Formats', () => {
  it('summarizeReplay (Server) und decodeReplay (Client) lesen dasselbe', () => {
    const rec = new RunRecorder();
    for (let i = 0; i < 1234; i += 1) rec.push(quantizeRunInput({ moveX: i % 300 < 150 ? 1 : 0.4, moveZ: 0, jumpHeld: i % 70 < 20, jumpPressed: i % 70 === 0, sprintHeld: true }));
    const text = rec.encode({ level: laborLevelId('soft'), profile: 'soft', lead: 17 });
    const client = decodeReplay(text)!;
    const server = summarizeReplay(text)!;
    expect(server).toMatchObject({ level: client.level, profile: client.profile, steps: client.steps, lead: client.lead });
    expect(server.runs).toBeGreaterThan(3);
    expect(summarizeReplay(text.slice(0, -3))).toBeNull();
    expect(decodeReplay(text.slice(0, -3))).toBeNull();
  });

  it('die Checkpoint-Reihenfolge der Zeitnahme entspricht reachCheckpoint aus der Plausibilität', () => {
    const ids = ['a', 'b', 'c'];
    const cases = [['a', 'b', 'c'], ['b', 'a', 'c'], ['a', 'c', 'b'], ['a', 'a', 'b', 'x', 'c'], ['c']];
    for (const order of cases) {
      let progress = createCheckpointProgress(ids);
      let run = createRun([0, 0, 0]);
      for (const id of order) {
        const outcome = reachCheckpoint(progress, id, 0);
        if (outcome.ok) progress = outcome.progress;
        const ev: RunEvent = { sensorId: id, kind: 'checkpoint', action: 'checkpoint' };
        run = stepRun(run, { checkpoints: ids }, { input: { moveX: 1, moveZ: 0, jumpPressed: false, actionPressed: false }, pos: [1, 0, 0], events: [ev] });
      }
      expect(run.reached, order.join()).toBe(progress.reached);
    }
  });
});

describe('Lauf im echten Parcours (Rapier)', () => {
  async function drive(inputs: readonly Parameters<typeof quantizeRunInput>[0][], steps: number) {
    const sim = await WorldPhysicsSimulation.create({
      spawn: [LABOR_SPAWN[0], LABOR_SPAWN[1], LABOR_SPAWN[2]],
      colliders: buildLaborStaticColliders(),
      platforms: LABOR_PLATFORMS,
      sensors: LABOR_SENSORS,
      profile: 'precise',
    });
    const rec = new RunRecorder();
    let run = createRun(LABOR_SPAWN);
    for (let i = 0; i < steps; i += 1) {
      const input = quantizeRunInput(inputs[i] ?? { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false });
      const res = sim.step(input as never, FIXED_STEP);
      rec.push(input);
      run = stepRun(run, LABOR_RUN_CONFIG, { input, pos: res.state.pos, events: res.events });
    }
    const end = sim.getState().pos;
    sim.dispose();
    return { run, rec, end };
  }

  it('Aufzeichnen und Abspielen ergibt dieselbe Zeit und Lage innerhalb der Toleranz; die Aufzeichnung ist klein', async () => {
    // 20 s Lauf in +X mit wechselndem Tempo und Sprüngen (Stufen, Treppe), 30 Schritte Vorlauf.
    const inputs = Array.from({ length: 1200 }, (_, i) => ({
      moveX: i < 30 ? 0 : 1,
      moveZ: i >= 30 && i % 400 < 40 ? 0.35 : 0,
      jumpHeld: i >= 30 && (i - 30) % 90 < 25,
      jumpPressed: i >= 30 && (i - 30) % 90 === 0,
      sprintHeld: i % 500 > 100,
    }));
    const first = await drive(inputs, 1200);
    expect(first.run.phase).not.toBe('ready');
    expect(first.run.lead).toBe(30);
    const text = first.rec.encode({ level: laborLevelId('precise'), profile: 'precise', lead: first.run.lead });
    expect(text.length).toBeLessThan(1500); // ein paar hundert Byte bis wenige KB je Lauf
    const decoded = decodeReplay(text)!;
    const second = await drive(decoded.inputs, decoded.steps);
    expect(Math.abs(second.run.steps - first.run.steps)).toBeLessThanOrEqual(RUN_REPLAY_TOLERANCE.steps);
    expect(second.run.reached).toBe(first.run.reached);
    expect(Math.hypot(second.end[0] - first.end[0], second.end[2] - first.end[2])).toBeLessThanOrEqual(RUN_REPLAY_TOLERANCE.meters);
    expect(encodeReplay(decoded.inputs, { level: decoded.level, profile: decoded.profile, lead: decoded.lead })).toBe(text);
  });
});
