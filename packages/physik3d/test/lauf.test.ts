import { beforeAll, describe, expect, it } from 'vitest';
import { FIXED_STEP, characterConfigFor } from '../src/characterLight';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';
import {
  GHOST_INTERVAL_STEPS,
  GhostRecorder,
  RUN_REPLAY_TOLERANCE,
  RunRecorder,
  createRun,
  decodeGhost,
  decodeReplay,
  encodeGhost,
  encodeReplay,
  formatRunDelta,
  formatRunTime,
  ghostAt,
  ghostStepAtX,
  parseStoredRun,
  quantizeRunInput,
  runMs,
  runStepsToMs,
  stepRun,
  type RunConfig,
  type RunEvent,
} from '../src/runLight';
import type { ReplayInput } from '../src/replayLight';

/* Speedrun (#1765, M6): Zeitnahme, Aufzeichnung, Geisterspur. */
beforeAll(async () => {
  const sim = await WorldPhysicsSimulation.create({});
  sim.dispose();
});

const CONFIG: RunConfig = { checkpoints: ['a', 'b'] };
const idle: ReplayInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };
const forward: ReplayInput = { moveX: 1, moveZ: 0, jumpHeld: false, jumpPressed: false };
const at = (x: number): [number, number, number] => [x, 0, 0];
const cp = (sensorId: string): RunEvent => ({ sensorId, kind: 'checkpoint', action: 'checkpoint' });
const goal: RunEvent = { sensorId: 'ziel', kind: 'goal' };

describe('Zeitnahme (stepRun)', () => {
  it('die Uhr startet erst mit der ersten Eingabe; Vorlauf zählt nicht', () => {
    let run = createRun(at(0));
    for (let i = 0; i < 10; i += 1) run = stepRun(run, CONFIG, { input: idle, pos: at(0) });
    expect(run).toMatchObject({ phase: 'ready', steps: 0, lead: 10 });
    run = stepRun(run, CONFIG, { input: forward, pos: at(0.01) });
    expect(run).toMatchObject({ phase: 'running', steps: 1, lead: 10 });
  });

  it('Verlassen des Startpunkts startet die Uhr auch ohne Eingabe (Stoß, Band)', () => {
    const run = stepRun(createRun(at(0)), CONFIG, { input: idle, pos: at(0.8) });
    expect(run.phase).toBe('running');
  });

  it('Ziel stoppt nur nach allen Checkpoints in Reihenfolge; Rücksprung zählt weiter', () => {
    let run = createRun(at(0));
    const step = (events: RunEvent[] = []) => (run = stepRun(run, CONFIG, { input: forward, pos: at(1), events }));
    step();
    step([goal]);
    expect(run).toMatchObject({ phase: 'running', goalBlocked: true });
    step([cp('b')]); // übersprungen: abgelehnt
    expect(run.reached).toBe(-1);
    step([cp('a')]);
    step([{ sensorId: 'hazard', kind: 'hazard', action: 'respawn' }]);
    step([cp('a')]); // derselbe: nichts Neues
    step([cp('b')]);
    expect(run).toMatchObject({ reached: 1, respawns: 1, phase: 'running' });
    const stepsBefore = run.steps;
    step([goal]);
    expect(run.phase).toBe('finished');
    expect(run.steps).toBe(stepsBefore + 1);
    expect(stepRun(run, CONFIG, { input: forward, pos: at(2) })).toBe(run);
  });

  it('Zeit in festen Schritten: 60 Schritte = 1000 ms, 3 Schritte = 50 ms', () => {
    expect(runStepsToMs(60)).toBe(1000);
    expect(runStepsToMs(3)).toBe(50);
    expect(runMs({ steps: 600 })).toBe(10_000);
    expect(formatRunTime(61_230)).toBe('1:01.23');
    expect(formatRunDelta(-1200)).toBe('-1,20');
    expect(formatRunDelta(530)).toBe('+0,53');
  });
});

describe('Aufzeichnung', () => {
  const script = (): ReplayInput[] => {
    const out: ReplayInput[] = [];
    for (let i = 0; i < 1800; i += 1) {
      out.push({ moveX: i % 400 < 200 ? 0.73 : -0.4, moveZ: 1, jumpHeld: i % 90 < 30, jumpPressed: i % 90 === 0, sprintHeld: i > 600, actionPressed: i % 300 === 7, climbAxis: 0 });
    }
    return out.map(quantizeRunInput);
  };

  it('Runden ist idempotent und klemmt auf -1 bis 1', () => {
    const q = quantizeRunInput({ moveX: 0.7312, moveZ: -3, jumpHeld: true, jumpPressed: false });
    expect(quantizeRunInput(q)).toEqual(q);
    expect(q.moveZ).toBe(-1);
    expect(Math.abs(q.moveX - 0.7312)).toBeLessThanOrEqual(1 / 32 + 1e-9);
  });

  it('encodeReplay und decodeReplay sind verlustfrei und tragen Version, Profil, Kennung und Vorlauf', () => {
    const inputs = script();
    const text = encodeReplay(inputs, { level: 'bewegungslabor-precise', profile: 'precise', lead: 42 });
    const back = decodeReplay(text);
    expect(back).toMatchObject({ version: 1, profile: 'precise', level: 'bewegungslabor-precise', steps: 1800, lead: 42 });
    expect(back!.inputs).toEqual(inputs.map((i) => ({ ...i, climbAxis: 0, sprintHeld: i.sprintHeld === true })));
    expect(decodeReplay(encodeReplay(inputs, { level: 'x', profile: 'soft' }))!.profile).toBe('soft');
  });

  it('ist kompakt: 30 s mit wechselnden Eingaben bleiben unter 2 KB, eine Minute Dauerlauf unter 100 Byte', () => {
    expect(encodeReplay(script(), { level: 'bewegungslabor-precise', profile: 'precise' }).length).toBeLessThan(2000);
    const straight = Array.from({ length: 3600 }, () => ({ ...forward, sprintHeld: true }));
    expect(encodeReplay(straight, { level: 'bewegungslabor-precise', profile: 'precise' }).length).toBeLessThan(100);
  });

  it('lehnt beschädigte oder gefälschte Aufzeichnungen ab', () => {
    const good = encodeReplay(script(), { level: 'l', profile: 'precise' });
    expect(decodeReplay('')).toBeNull();
    expect(decodeReplay('AAAA')).toBeNull();
    expect(decodeReplay(good.slice(0, -4))).toBeNull(); // abgeschnitten
    expect(decodeReplay(good + 'AAAAA')).toBeNull(); // Rest
    expect(decodeReplay(good.replace(/^../, 'AB'))).toBeNull(); // falsche Kennung
    expect(decodeReplay('B$$$')).toBeNull();
  });

  it('RunRecorder gibt dieselbe Folge wieder und setzt zurück', () => {
    const rec = new RunRecorder();
    const inputs = script().slice(0, 300);
    for (const i of inputs) rec.push(i);
    expect(rec.steps).toBe(300);
    expect(rec.inputs()).toHaveLength(300);
    rec.reset();
    expect(rec.steps).toBe(0);
  });
});

describe('Geisterspur', () => {
  it('Aufnahme alle 6 Schritte, Kodierung auf Zentimeter, Abspielen interpoliert', () => {
    const rec = new GhostRecorder();
    rec.start([0, 0, 0]);
    for (let i = 1; i <= 60; i += 1) rec.push([i * 0.1, i === 30 ? 1 : 0, 0.01 * i]);
    const track = rec.track();
    expect(track.points).toHaveLength(1 + 60 / GHOST_INTERVAL_STEPS);
    const back = decodeGhost(encodeGhost(track))!;
    expect(back.every).toBe(GHOST_INTERVAL_STEPS);
    expect(back.points).toHaveLength(track.points.length);
    for (let i = 0; i < back.points.length; i += 1) for (let k = 0; k < 3; k += 1) expect(Math.abs(back.points[i]![k]! - track.points[i]![k]!)).toBeLessThanOrEqual(0.005 + 1e-9);
    // Schritt 3 liegt in der Mitte zwischen Punkt 0 und 1.
    expect(ghostAt(track, 3)!.pos[0]).toBeCloseTo(0.3, 6);
    expect(ghostAt(track, 1000)!.done).toBe(true);
    expect(ghostStepAtX(track, 3)).toBeCloseTo(30, 5);
    expect(ghostStepAtX(track, 99)).toBeNull();
    expect(decodeGhost('AAAA')).toBeNull();
  });

  it('eine lokale Bestzeit wird nur gelesen, wenn sie vollständig ist', () => {
    const ok = JSON.stringify({ v: 1, ms: 5000, at: 1, replay: 'abc', ghost: 'def', respawns: 0 });
    expect(parseStoredRun(ok)?.ms).toBe(5000);
    expect(parseStoredRun('{"v":2}')).toBeNull();
    expect(parseStoredRun('kaputt')).toBeNull();
    expect(parseStoredRun(null)).toBeNull();
  });
});

describe('Wiederholbarkeit mit Rapier', () => {
  /** Kleine Strecke: Boden, ein Checkpoint, ein Graben mit Rücksetz-Zone, Ziel. */
  const options = () => ({
    spawn: [0, 0.08, 0] as [number, number, number],
    colliders: [
      { kind: 'cuboid' as const, id: 'boden', position: [30, -0.5, 0] as [number, number, number], half: [40, 0.5, 4] as [number, number, number] },
    ],
    sensors: [
      { id: 'a', kind: 'checkpoint' as const, position: [8, 1, 0] as [number, number, number], half: [0.5, 1, 4] as [number, number, number] },
      { id: 'b', kind: 'checkpoint' as const, position: [16, 1, 0] as [number, number, number], half: [0.5, 1, 4] as [number, number, number] },
      { id: 'ziel', kind: 'goal' as const, position: [24, 1, 0] as [number, number, number], half: [0.8, 1, 4] as [number, number, number] },
    ],
    profile: 'precise' as const,
  });
  const CFG: RunConfig = { checkpoints: ['a', 'b'] };

  async function drive(inputs: readonly ReplayInput[]) {
    const sim = await WorldPhysicsSimulation.create(options());
    let run = createRun([0, 0.08, 0]);
    const rec = new RunRecorder();
    const ghost = new GhostRecorder();
    ghost.start([0, 0.08, 0]);
    let i = 0;
    for (; i < inputs.length && run.phase !== 'finished'; i += 1) {
      const input = quantizeRunInput(inputs[i]!);
      const res = sim.step({ ...input, moveX: input.moveX, moveZ: input.moveZ } as never, FIXED_STEP);
      rec.push(input);
      ghost.push(res.state.pos);
      run = stepRun(run, CFG, { input, pos: res.state.pos, events: res.events });
    }
    const end = sim.getState().pos;
    sim.dispose();
    return { run, rec, ghost, end, steps: i };
  }

  // Lauf in +X: 30 Schritte Ruhe, dann mit Sprüngen nach vorn.
  const scripted = (): ReplayInput[] =>
    Array.from({ length: 900 }, (_, i) => ({
      moveX: i < 30 ? 0 : 1,
      moveZ: 0,
      jumpHeld: i > 60 && i % 80 < 20,
      jumpPressed: i > 60 && i % 80 === 0,
      sprintHeld: i > 100,
    }));

  it('ein Lauf erreicht das Ziel; Aufzeichnen und Abspielen ergeben dieselbe Endzeit und Position', async () => {
    const first = await drive(scripted());
    expect(first.run.phase).toBe('finished');
    expect(first.run.reached).toBe(1);
    expect(first.run.lead).toBe(30);
    expect(first.rec.steps).toBe(first.run.lead + first.run.steps);

    const replay = encodeReplay(first.rec.inputs(), { level: 'test', profile: 'precise', lead: first.run.lead });
    const decoded = decodeReplay(replay)!;
    expect(decoded.steps).toBe(first.rec.steps);
    const second = await drive(decoded.inputs);
    expect(second.run.phase).toBe('finished');
    // Messwert (gleiche Maschine, gleicher Prozess): gleiche Schrittzahl und Position; zugesichert wird nur die Toleranz.
    expect(second.run.steps).toBe(first.run.steps);
    expect(second.end).toEqual(first.end);
    expect(Math.abs(second.run.steps - first.run.steps)).toBeLessThanOrEqual(RUN_REPLAY_TOLERANCE.steps);
    expect(Math.hypot(second.end[0] - first.end[0], second.end[2] - first.end[2])).toBeLessThanOrEqual(RUN_REPLAY_TOLERANCE.meters);
    expect(runStepsToMs(first.run.steps)).toBeGreaterThan(2000);
  });

  it('die Geisterspur folgt dem Lauf bis zum Ziel', async () => {
    const first = await drive(scripted());
    const track = decodeGhost(encodeGhost(first.ghost.track()))!;
    const total = first.run.lead + first.run.steps;
    const last = ghostAt(track, total)!;
    expect(Math.abs(last.pos[0] - first.end[0])).toBeLessThan(1);
    // Mitten im Lauf liegt der Geist zwischen Start und Ziel.
    const mid = ghostAt(track, Math.round(total / 2))!;
    expect(mid.pos[0]).toBeGreaterThan(2);
    expect(mid.pos[0]).toBeLessThan(first.end[0]);
  });

  it('Konfiguration ist nicht nötig: gleiche Eingaben sind unabhängig vom Bildtakt (fester Schritt)', () => {
    expect(characterConfigFor('precise')).toBeDefined();
    expect(FIXED_STEP).toBeCloseTo(1 / 60, 12);
  });
});
