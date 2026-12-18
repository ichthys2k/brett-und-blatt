import { beforeAll, describe, expect, it } from 'vitest';
import {
  FIXED_STEP,
  applySensorOutcome,
  characterConfigFor,
  createCharacterMotionState,
  isGliding,
  isInWater,
  type CharacterEnvironment,
  type CharacterMotionState,
  type WorldSensorSpec,
  type WorldStaticColliderSpec,
} from '../src/characterLight';
import { replayInputs, stepOnFlatGround, type ReplayInput } from '../src/replayLight';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';

/*
 * Schwimmen, Tauchen, Gleiten, Fliegen des Bewegungskerns (#1823): Mathe über den festen Schritt (Replay-Hilfen,
 * ohne Rapier) und ein Rapier-Lauf mit Becken und Gleiter.
 */

beforeAll(async () => {
  const sim = await WorldPhysicsSimulation.create({});
  sim.dispose();
});

const CFG = characterConfigFor('precise');
const SOFT = characterConfigFor('soft');
const NEUTRAL: ReplayInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };
const rep = (n: number, input: Partial<ReplayInput> = {}): ReplayInput[] => Array.from({ length: n }, () => ({ ...NEUTRAL, ...input }));
/** Wasserspiegel auf Höhe 0, Boden weit darunter. */
const WATER: CharacterEnvironment = { water: { surfaceY: 0 } };
const DEEP = { groundY: -50, spawn: [0, -0.6, 0] as [number, number, number], env: WATER };

describe('Schwimmen: an der Oberfläche', () => {
  it('schwebt ohne Schwerkraft auf Schwimmhöhe (Füße 1 m unter dem Spiegel) und ruht dort', () => {
    const r = replayInputs(rep(240), DEEP);
    expect(r.final.swim?.mode).toBe('swim');
    expect(isInWater(r.final)).toBe(true);
    expect(r.final.pos[1]).toBeCloseTo(-CFG.waterFloatDepth, 1);
    expect(Math.abs(r.final.vel[1])).toBeLessThan(0.05);
    expect(r.final.grounded).toBe(false);
    expect(r.final.swim!.airMs).toBe(CFG.airMaxMs);
  });

  it('Stick bewegt mit Schwimmtempo, Sprint ist schneller, ohne Stick bremst das Wasser', () => {
    const swim = replayInputs([...rep(120), ...rep(60, { moveZ: 1 })], DEEP).final;
    expect(swim.vel[2]).toBeCloseTo(CFG.waterSwimSpeed, 3);
    const sprint = replayInputs([...rep(120), ...rep(60, { moveZ: 1, sprintHeld: true })], DEEP).final;
    expect(sprint.vel[2]).toBeCloseTo(CFG.waterSprintSpeed, 3);
    const stop = replayInputs([...rep(120), ...rep(30, { moveZ: 1 }), ...rep(40)], DEEP).final;
    expect(stop.vel[2]).toBeCloseTo(0, 3);
  });

  it('flaches Wasser (unter 0,45 m) ist kein Schwimmen: normale Schwerkraft und Gehen', () => {
    const r = replayInputs(rep(5), { ...DEEP, spawn: [0, -0.3, 0] });
    expect(r.final.swim).toBeUndefined();
    expect(r.final.vel[1]).toBeLessThan(-1);
  });

  it('Sprung an der Oberfläche hüpft heraus, danach kurz keine Wasserbindung', () => {
    const r = replayInputs([...rep(200), { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, ...rep(60, { jumpHeld: true })], DEEP);
    const hopIndex = 200;
    expect(r.trail[hopIndex]!.vel[1]).toBeGreaterThan(CFG.waterJumpSpeed - 1);
    expect(r.trail[hopIndex]!.swim?.mode).toBe('none');
    expect(r.trail[hopIndex]!.swim!.cooldownMs).toBeGreaterThan(0);
    const peak = Math.max(...r.trail.map((s) => s.pos[1]));
    expect(peak).toBeGreaterThan(0.3); // Füße kommen über den Spiegel
    expect(peak).toBeLessThan(1);
  });

  it('nach dem Hüpfen fängt das Wasser die Figur wieder', () => {
    const r = replayInputs([...rep(200), { ...NEUTRAL, jumpPressed: true, jumpHeld: true }, ...rep(400)], DEEP);
    expect(r.final.swim?.mode).toBe('swim');
    expect(r.final.pos[1]).toBeCloseTo(-CFG.waterFloatDepth, 1);
  });
});

describe('Tauchen: unter Wasser', () => {
  it('Stick zurück taucht ab, Luftvorrat sinkt, ohne Stick trägt ein sanfter Auftrieb wieder nach oben', () => {
    const down = replayInputs([...rep(100), ...rep(60, { climbAxis: -1 })], DEEP);
    expect(down.final.swim?.mode).toBe('dive');
    expect(down.final.pos[1]).toBeLessThan(-CFG.waterDiveDepth);
    expect(down.final.swim!.airMs).toBeLessThan(CFG.airMaxMs);
    expect(down.final.vel[1]).toBeCloseTo(-CFG.waterVerticalSpeed, 3);
    const up = replayInputs([...rep(100), ...rep(60, { climbAxis: -1 }), ...rep(400)], DEEP);
    expect(up.final.swim?.mode).toBe('swim');
    expect(up.final.pos[1]).toBeCloseTo(-CFG.waterFloatDepth, 1);
    expect(up.final.swim!.airMs).toBe(CFG.airMaxMs);
  });

  it('ohne Eingabe steigt sie mit dem Auftrieb, Sprungtaste taucht schneller auf', () => {
    const start = { ...DEEP, spawn: [0, -3, 0] as [number, number, number] };
    const buoy = replayInputs(rep(10), start).final;
    expect(buoy.swim?.mode).toBe('dive');
    expect(buoy.vel[1]).toBeCloseTo(CFG.waterBuoyancySpeed, 2);
    const rise = replayInputs(rep(20, { jumpHeld: true }), start).final;
    expect(rise.vel[1]).toBeCloseTo(CFG.waterVerticalSpeed, 2);
  });

  it('Hysterese: zwischen Tauch- und Auftauchtiefe bleibt der Zustand, wie er war', () => {
    const at = (mode: 'swim' | 'dive', depth: number) => {
      const s: CharacterMotionState = { ...createCharacterMotionState([0, -depth, 0]), swim: { mode, airMs: CFG.airMaxMs, cooldownMs: 0 } };
      return stepOnFlatGround(s, NEUTRAL, CFG, -50, WATER).swim!.mode;
    };
    expect(at('swim', 1.15)).toBe('swim');
    expect(at('dive', 1.15)).toBe('dive');
    expect(at('swim', 1.3)).toBe('dive');
    expect(at('dive', 1.0)).toBe('swim');
  });

  it('Fall ins Wasser wird schnell gebremst', () => {
    const r = replayInputs(rep(90), { ...DEEP, spawn: [0, 3, 0] });
    const entered = r.trail.findIndex((s) => s.swim);
    expect(entered).toBeGreaterThan(0);
    expect(Math.min(...r.trail.map((s) => s.pos[1]))).toBeGreaterThan(-5);
    expect(r.final.swim).toBeDefined();
  });

  it('Luftvorrat ist nur ein Wert: auch bei 0 geht alles weiter', () => {
    const r = replayInputs(rep(1500, { climbAxis: -1 }), { ...DEEP, spawn: [0, -2, 0] });
    expect(r.final.swim!.airMs).toBe(0);
    expect(r.final.swim!.mode).toBe('dive');
  });
});

describe('Wasser: Verträglichkeit mit dem Rest', () => {
  it('ohne Wasser, Gleiter und Aufwind bleiben Zustände und Läufe unverändert (kein swim/glide-Feld)', () => {
    const inputs: ReplayInput[] = [...rep(30, { moveZ: 1 }), { ...NEUTRAL, jumpPressed: true, jumpHeld: true, moveZ: 1 }, ...rep(80, { jumpHeld: true, moveZ: 1 })];
    const a = replayInputs(inputs);
    const b = replayInputs(inputs, { env: { water: null, glide: false, fly: false } });
    expect(b.trail).toEqual(a.trail);
    for (const s of a.trail) {
      expect('swim' in s).toBe(false);
      expect('glide' in s).toBe(false);
    }
  });

  it('der Lauf ist wiederholbar und das weiche Profil schwimmt gleich', () => {
    const inputs = [...rep(60, { moveZ: 1 }), ...rep(60, { climbAxis: -1 }), ...rep(60)];
    expect(replayInputs(inputs, DEEP).trail).toEqual(replayInputs(inputs, DEEP).trail);
    expect(replayInputs(inputs, { ...DEEP, profile: 'soft' }).final.swim?.mode).toBeDefined();
    expect(SOFT.waterSwimSpeed).toBe(CFG.waterSwimSpeed);
  });

  it('Hecht in Wasserzone: Wasser geht vor (Aktionsknopf ändert nichts)', () => {
    const r = replayInputs([...rep(60), { ...NEUTRAL, actionPressed: true }, ...rep(10)], DEEP);
    expect(r.final.dive?.active).toBe(false);
    expect(r.final.swim?.mode).toBe('swim');
  });

  it('Stolpern, Leiter und Kante: außerhalb des Wassers laufen Sperrzeit und Luftvorrat fort', () => {
    const s: CharacterMotionState = { ...createCharacterMotionState([0, 5, 0]), swim: { mode: 'none', airMs: 1000, cooldownMs: 200 } };
    const n = stepOnFlatGround(s, NEUTRAL, CFG, -50);
    expect(n.swim!.cooldownMs).toBeCloseTo(200 - 1000 / 60, 6);
    expect(n.swim!.airMs).toBeGreaterThan(1000);
    const done: CharacterMotionState = { ...createCharacterMotionState([0, 5, 0]), swim: { mode: 'none', airMs: CFG.airMaxMs, cooldownMs: 0 } };
    expect(stepOnFlatGround(done, NEUTRAL, CFG, -50).swim).toBeUndefined();
  });

  it('Rücksprung zum Checkpoint (Gefahr) beendet Schwimmen und Gleiten', () => {
    const s: CharacterMotionState = { ...createCharacterMotionState([0, 5, 0]), swim: { mode: 'dive', airMs: 5, cooldownMs: 0 }, glide: { mode: 'glide' } };
    const { state } = applySensorOutcome(s, { id: 'h', kind: 'hazard', position: [0, 0, 0] });
    expect(isInWater(state)).toBe(false);
    expect(isGliding(state)).toBe(false);
    expect('swim' in state).toBe(false);
  });
});

describe('Gleiten und Fliegen', () => {
  /** Hoch über dem Boden starten, damit die Landung nicht stört. */
  const AIR = { groundY: -50, spawn: [0, 0, 0] as [number, number, number] };
  const jump = (hold: number, total: number, move: Partial<ReplayInput> = {}): ReplayInput[] =>
    Array.from({ length: total }, (_, i) => ({ ...NEUTRAL, ...move, jumpPressed: i === 0, jumpHeld: i < hold }));
  const GLIDE: CharacterEnvironment = { glide: true };

  it('mit gehaltener Sprungtaste sinkt die Figur nach dem Scheitel nur langsam, ohne Gleiter nicht', () => {
    const r = replayInputs(jump(200, 120), { ...AIR, env: GLIDE });
    const after = r.trail.slice(60);
    expect(after.every((s) => s.glide?.mode === 'glide')).toBe(true);
    expect(isGliding(after[0]!)).toBe(true);
    expect(Math.min(...after.map((s) => s.vel[1]))).toBeGreaterThan(-CFG.glideFallSpeed - 0.05);
    expect(after[after.length - 1]!.vel[1]).toBeCloseTo(-CFG.glideFallSpeed, 1);
    const plain = replayInputs(jump(200, 120), AIR);
    expect(Math.min(...plain.trail.map((s) => s.vel[1]))).toBeLessThan(-10);
    expect(plain.trail.some((s) => s.glide)).toBe(false);
  });

  it('Taste loslassen beendet das Gleiten, der Fall wird wieder schnell', () => {
    const inputs: ReplayInput[] = Array.from({ length: 140 }, (_, i) => ({ ...NEUTRAL, jumpPressed: i === 0, jumpHeld: i < 70 }));
    const r = replayInputs(inputs, { ...AIR, env: GLIDE });
    expect(r.trail[60]!.glide?.mode).toBe('glide');
    expect(r.final.glide).toBeUndefined();
    expect(r.final.vel[1]).toBeLessThan(-8);
  });

  it('Steuerung nach vorn: Stick lenkt mit Gleittempo, ohne Stick trägt die Blickrichtung', () => {
    const r = replayInputs(jump(300, 200, { moveZ: 1 }), { ...AIR, env: GLIDE });
    expect(r.final.vel[2]).toBeCloseTo(CFG.glideSpeed, 2);
    const idle = replayInputs(
      Array.from({ length: 200 }, (_, i) => ({ ...NEUTRAL, jumpPressed: i === 0, jumpHeld: true, moveZ: i < 30 ? 1 : 0 })),
      { ...AIR, env: GLIDE },
    );
    expect(idle.final.vel[2]).toBeCloseTo(CFG.glideMinSpeed, 2);
    const walk = replayInputs(jump(300, 200, { moveZ: 1 }), AIR);
    expect(r.final.pos[2]).toBeGreaterThan(walk.final.pos[2] + 3);
  });

  it('am Boden und im Aufstieg wird nicht geglitten, Landen beendet es', () => {
    const r = replayInputs(jump(200, 400), { groundY: 0, env: GLIDE });
    expect(r.trail[5]!.glide).toBeUndefined();
    expect(r.final.grounded).toBe(true);
    expect(r.final.glide).toBeUndefined();
  });

  it('Gleiter-Fähigkeit ohne Taste ändert nichts am Sprung (Höhe wie sonst)', () => {
    const a = replayInputs(jump(10, 80), { groundY: 0 });
    const b = replayInputs(jump(10, 80), { groundY: 0, env: GLIDE });
    expect(b.trail).toEqual(a.trail);
  });

  const FLY: CharacterEnvironment = { fly: true };
  it('Auftriebszone: Schweben ohne Schwerkraft, Sprungtaste steigt, Stick zurück sinkt', () => {
    const start = { groundY: -50, spawn: [0, 5, 0] as [number, number, number], env: FLY };
    const hover = replayInputs(rep(120), { ...start, spawn: [0, 5, 0] });
    // Erster Schritt ist noch der Zustand am Boden (grounded = true im Replay-Start); danach schwebt die Figur.
    expect(hover.final.glide?.mode).toBe('fly');
    expect(isGliding(hover.final)).toBe(true);
    expect(hover.final.vel[1]).toBeCloseTo(-CFG.flySinkSpeed, 2);
    const up = replayInputs([...rep(20), ...rep(60, { jumpHeld: true })], start).final;
    expect(up.vel[1]).toBeCloseTo(CFG.flyUpSpeed, 2);
    expect(up.pos[1]).toBeGreaterThan(5);
    const dive = replayInputs([...rep(20), ...rep(60, { climbAxis: -1 })], start).final;
    expect(dive.vel[1]).toBeCloseTo(-CFG.flyDownSpeed, 2);
    const fwd = replayInputs([...rep(20), ...rep(80, { moveZ: 1 })], start).final;
    expect(fwd.vel[2]).toBeCloseTo(CFG.flySpeed, 2);
  });

  it('Fliegen geht vor Gleiten; Wasser geht vor beidem', () => {
    const both = replayInputs([{ ...NEUTRAL, jumpPressed: true, jumpHeld: true }, ...rep(60, { jumpHeld: true })], { ...AIR, env: { fly: true, glide: true } });
    expect(both.final.glide?.mode).toBe('fly');
    const wet = replayInputs(rep(60, { jumpHeld: true }), { ...DEEP, env: { ...WATER, fly: true, glide: true } });
    expect(wet.final.glide).toBeUndefined();
    expect(wet.final.swim).toBeDefined();
  });
});

describe('Schwimmen, Gleiten und Fliegen in Rapier', () => {
  /** Becken: Boden bei y = -2 (Spiegel 0), Rand rundum Boden auf y = 0. */
  const floor: WorldStaticColliderSpec = { kind: 'cuboid', id: 'boden', position: [0, -2.5, 0], half: [30, 0.5, 30] };
  const bank: WorldStaticColliderSpec = { kind: 'cuboid', id: 'ufer', position: [8, -1, 0], half: [4, 1, 10] };
  const pool: WorldSensorSpec = { id: 'becken', kind: 'water', position: [0, -1, 0], half: [4, 1, 10] };
  const glideZone: WorldSensorSpec = { id: 'gleitzone', kind: 'glide', position: [0, 5, 0], half: [10, 8, 60] };
  const flyZone: WorldSensorSpec = { id: 'auftrieb', kind: 'fly', position: [0, 5, 0], half: [10, 8, 60] };

  it('fällt ins Becken, schwimmt auf, taucht ab und springt am Ufer heraus', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [0, 1, 0], colliders: [floor, bank], sensors: [pool] });
    for (let i = 0; i < 120; i += 1) sim.step(NEUTRAL, FIXED_STEP);
    expect(sim.getState().swim?.mode).toBe('swim');
    expect(sim.getState().pos[1]).toBeGreaterThan(-1.2);
    expect(sim.getState().pos[1]).toBeLessThan(-0.8);
    for (let i = 0; i < 40; i += 1) sim.step({ ...NEUTRAL, climbAxis: -1 }, FIXED_STEP);
    expect(sim.getState().swim?.mode).toBe('dive');
    for (let i = 0; i < 200; i += 1) sim.step(NEUTRAL, FIXED_STEP);
    expect(sim.getState().swim?.mode).toBe('swim');
    // Zum Ufer schwimmen (+x) und dort heraus: das Ufer ist Boden auf Höhe 0, die Kante ist greifbar.
    let out = false;
    for (let i = 0; i < 400 && !out; i += 1) {
      const s = sim.step({ ...NEUTRAL, moveX: 1 }, FIXED_STEP).state;
      out = s.grounded && s.pos[0] > 4 && s.pos[1] > -0.05;
    }
    expect(out).toBe(true);
    expect(isInWater(sim.getState())).toBe(false);
    sim.dispose();
  });

  it('Gleitzone und Auftriebszone wirken über Sensoren; der Lauf ist wiederholbar', async () => {
    const lauf = async (zone: WorldSensorSpec) => {
      const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.08, 0], colliders: [{ ...floor, position: [0, -0.5, 0] }], sensors: [{ ...zone, position: [0, 5, 0] }] });
      let minVy = 0;
      for (let i = 0; i < 160; i += 1) {
        const s = sim.step({ ...NEUTRAL, moveZ: 1, jumpPressed: i === 10, jumpHeld: i >= 10 }, FIXED_STEP).state;
        if (i > 60) minVy = Math.min(minVy, s.vel[1]);
      }
      const end = sim.getState();
      sim.dispose();
      return { end, minVy };
    };
    const g = await lauf(glideZone);
    // Die Zone beginnt erst auf 0 m Höhe: zu Beginn am Boden gilt sie nicht, in der Luft schon (Sensor über die ganze Höhe).
    expect(g.minVy).toBeGreaterThan(-CFG.glideFallSpeed - 0.1);
    expect(await lauf(glideZone)).toEqual(g);
    const f = await lauf(flyZone);
    expect(f.end.glide?.mode).toBe('fly');
    expect(f.end.pos[1]).toBeGreaterThan(1);
  });

  it('Option glider erlaubt das Gleiten überall', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [0, 3, 0], colliders: [{ ...floor, position: [0, -0.5, 0] }], glider: true });
    let minVy = 0;
    for (let i = 0; i < 30; i += 1) minVy = Math.min(minVy, sim.step({ ...NEUTRAL, jumpHeld: true }, FIXED_STEP).state.vel[1]);
    expect(minVy).toBeGreaterThan(-CFG.glideFallSpeed - 0.1);
    expect(sim.getState().glide?.mode).toBe('glide');
    sim.dispose();
  });
});
