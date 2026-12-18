import { beforeAll, describe, expect, it } from 'vitest';
import {
  FIXED_STEP,
  ICE_FRICTION,
  applyBounce,
  createCharacterMotionState,
  sanitizeSurface,
  slopeSlideAccel,
  stepCharacterVelocity,
  type CharacterEnvironment,
  type SurfaceProps,
  type WorldStaticColliderSpec,
} from '../src/characterLight';
import { jumpScript, replayInputs, type ReplayInput } from '../src/replayLight';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';

/*
 * Oberflächen des Bewegungskerns (#1760 M1): Eis, Förderband, Trampolin, Rutsche, Wind.
 * Reine Mathe über `replayInputs`, dazu Rapier-Läufe mit demselben festen Schritt. Alles deterministisch.
 */

beforeAll(async () => {
  const sim = await WorldPhysicsSimulation.create({});
  sim.dispose();
});

const run = (n: number, input: Partial<ReplayInput>): ReplayInput[] =>
  Array.from({ length: n }, () => ({ moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, ...input }));

/** Läuft 40 Schritte nach +X, lässt dann los und misst den Auslauf bis zum Stillstand (m). */
function bremsweg(surface: SurfaceProps | null): number {
  const inputs = [...run(40, { moveX: 1 }), ...run(240, {})];
  const env: CharacterEnvironment = { surface };
  const lauf = replayInputs(inputs, { env });
  const loslassen = lauf.trail[39]!.pos[0];
  return lauf.final.pos[0] - loslassen;
}

describe('Oberflächen: Eis (friction)', () => {
  it('Eis hat einen deutlich längeren Bremsweg als Normalboden', () => {
    const normal = bremsweg(null);
    const eis = bremsweg({ friction: ICE_FRICTION });
    // gemessen (precise): Normalboden ≈ 0,24 m, Eis ≈ 1,32 m
    expect(normal).toBeGreaterThan(0.2);
    expect(normal).toBeLessThan(0.45);
    expect(eis).toBeGreaterThan(normal * 4);
  });

  it('Eis beschleunigt auch langsamer', () => {
    const v = (surface: SurfaceProps | null) => replayInputs(run(10, { moveX: 1 }), { env: { surface } }).final.vel[0];
    expect(v({ friction: ICE_FRICTION })).toBeLessThan(v(null) * 0.4);
  });

  it('in der Luft wirkt die Bodenreibung nicht', () => {
    const luft = { ...createCharacterMotionState([0, 5, 0]), vel: [3, 0, 0] as [number, number, number] };
    const a = stepCharacterVelocity(luft, run(1, {})[0]!, FIXED_STEP, {}, { surface: { friction: 0.01 } });
    const b = stepCharacterVelocity(luft, run(1, {})[0]!, FIXED_STEP, {}, {});
    expect(a.state.vel[0]).toBeCloseTo(b.state.vel[0], 10);
  });
});

describe('Oberflächen: Förderband (conveyor)', () => {
  it('ohne Eingabe wird die Figur mit Bandgeschwindigkeit bewegt', () => {
    const lauf = replayInputs(run(60, {}), { env: { surface: { conveyor: [2, 0] } } });
    expect(lauf.final.pos[0]).toBeCloseTo(2, 1); // 60 Schritte = 1 s
    expect(lauf.final.vel[0]).toBeCloseTo(0, 5); // Bandtempo steckt nicht in der eigenen Geschwindigkeit
  });

  it('Steuerung bleibt voll: vorwärts schneller, rückwärts gegen das Band langsamer', () => {
    const band = { surface: { conveyor: [2, 0] } as SurfaceProps };
    const mit = replayInputs(run(60, { moveX: 1 }), { env: band }).final.pos[0];
    const ohne = replayInputs(run(60, { moveX: 1 }), {}).final.pos[0];
    const gegen = replayInputs(run(60, { moveX: -1 }), { env: band }).final.pos[0];
    expect(mit).toBeCloseTo(ohne + 2, 1);
    expect(gegen).toBeLessThan(0); // 4,2 m/s gegen 2 m/s Band: es geht rückwärts
    expect(gegen).toBeCloseTo(-ohne + 2, 1);
  });

  it('in der Luft wirkt das Band nicht, beim Absprung bleibt sein Schwung', () => {
    const band = { surface: { conveyor: [3, 0] } as SurfaceProps };
    const lauf = replayInputs(jumpScript({ idle: 2, hold: 30, total: 60 }), { env: band });
    const flug = lauf.trail.find((s) => !s.grounded)!;
    expect(flug.vel[0]).toBeCloseTo(3, 1);
  });
});

describe('Oberflächen: Trampolin (bounce)', () => {
  const trampolin: CharacterEnvironment = { surface: { bounce: 14 } };
  /** Fällt aus 1 m auf den Boden; gemessen wird der höchste Punkt nach der Landung. */
  const hoehe = (held: boolean, env: CharacterEnvironment): number => {
    const lauf = replayInputs(run(120, { jumpHeld: held }), { env, spawn: [0, 1, 0] });
    const landung = lauf.trail.findIndex((s) => s.grounded || s.pos[1] <= 0.001);
    return Math.max(...lauf.trail.slice(landung).map((s) => s.pos[1]));
  };

  it('federt höher als ein normaler Sprung, mit Sprungtaste noch höher', () => {
    const normalSprung = replayInputs(jumpScript({ hold: 120, total: 150 }), {}).maxHeight; // ≈ 1,76 m
    const weich = hoehe(false, trampolin);
    const hoch = hoehe(true, trampolin);
    expect(weich).toBeGreaterThan(normalSprung * 1.2);
    expect(hoch).toBeGreaterThan(weich * 1.4);
  });

  it('Normalboden federt nicht', () => {
    expect(hoehe(false, {})).toBeLessThan(0.01);
  });

  it('federt nicht im Stand und nicht beim bloßen Daraufgehen', () => {
    const s = { ...createCharacterMotionState([0, 0, 0]), grounded: true };
    expect(applyBounce(s, { bounce: 14 }, 0.2, false).bounced).toBe(false);
    expect(applyBounce(s, { bounce: 14 }, 5, false).bounced).toBe(true);
    expect(applyBounce(s, null, 5, false).bounced).toBe(false);
  });
});

describe('Oberflächen: Rutsche (slide)', () => {
  it('Hangabtrieb gibt es erst ab dem Mindestwinkel und zeigt bergab', () => {
    const g = 24;
    const min = (12 * Math.PI) / 180;
    const eben = slopeSlideAccel([0, 1, 0], g, 1, min);
    expect(eben).toEqual([0, 0]);
    const flach = slopeSlideAccel([Math.sin(0.1), Math.cos(0.1), 0], g, 1, min);
    expect(flach).toEqual([0, 0]);
    // Boden steigt nach +X an: Normale zeigt nach -X; bergab ist -X?  Nein: Normale -X heißt, die Fläche fällt nach -X ab.
    const hang = slopeSlideAccel([-Math.sin(0.5), Math.cos(0.5), 0], g, 1, min);
    expect(hang[0]).toBeLessThan(-3);
    expect(hang[1]).toBeCloseTo(0, 10);
  });

  it('auf einer Rutsche beschleunigt die Figur ohne Eingabe talwärts', () => {
    const env: CharacterEnvironment = {
      surface: { friction: ICE_FRICTION, slide: 1 },
      groundNormal: [-Math.sin(0.5), Math.cos(0.5), 0],
    };
    const lauf = replayInputs(run(30, {}), { env });
    expect(lauf.final.vel[0]).toBeLessThan(-1);
  });
});

describe('Oberflächen: Wind', () => {
  const zone = (s: { pos: readonly number[] }): CharacterEnvironment => (s.pos[0] >= 2 ? { wind: [6, 0, 0] } : {});

  it('beschleunigt nur im Volumen', () => {
    // Vor der Zone (x < 2) ohne Eingabe: nichts.
    const draussen = replayInputs(run(60, {}), { env: zone });
    expect(draussen.final.pos[0]).toBe(0);
    // Start in der Zone: Wind wirkt (Boden hält mit groundDecel dagegen, driftet trotzdem).
    const drin = replayInputs(run(60, {}), { env: zone, spawn: [3, 0, 0] });
    expect(drin.final.pos[0]).toBeGreaterThan(3);
  });

  it('hebt in der Luft: Aufwind über der Schwerkraft verlängert den Sprung', () => {
    const sprung = jumpScript({ hold: 120, total: 150 });
    const normal = replayInputs(sprung, {}).maxHeight;
    const wind = replayInputs(sprung, { env: () => ({ wind: [0, 14, 0] }) }).maxHeight;
    expect(wind).toBeGreaterThan(normal * 1.5);
  });
});

describe('Oberflächen: Werte prüfen', () => {
  it('sanitizeSurface begrenzt und verwirft Unbrauchbares', () => {
    expect(sanitizeSurface(null)).toBeNull();
    expect(sanitizeSurface({})).toBeNull();
    expect(sanitizeSurface({ friction: Number.NaN, bounce: -2 })).toBeNull();
    expect(sanitizeSurface({ friction: 9, conveyor: [99, -99], bounce: 99, slide: 99 })).toEqual({
      friction: 2,
      conveyor: [12, -12],
      bounce: 30,
      slide: 4,
    });
  });
});

describe('Oberflächen in Rapier (festes Schrittmaß)', () => {
  const boden = (surface?: SurfaceProps): WorldStaticColliderSpec => ({
    kind: 'cuboid',
    id: 'boden',
    position: [0, -0.5, 0],
    half: [40, 0.5, 4],
    ...(surface ? { surface } : {}),
  });
  const tippen = (moveX: number) => ({ moveX, moveZ: 0, jumpHeld: false, jumpPressed: false });

  async function auslauf(surface?: SurfaceProps): Promise<number> {
    const sim = await WorldPhysicsSimulation.create({ spawn: [-30, 0.05, 0], colliders: [boden(surface)] });
    for (let i = 0; i < 40; i += 1) sim.step(tippen(1), FIXED_STEP);
    const x0 = sim.getState().pos[0];
    for (let i = 0; i < 240; i += 1) sim.step(tippen(0), FIXED_STEP);
    const x1 = sim.getState().pos[0];
    sim.dispose();
    return x1 - x0;
  }

  it('Eis: Bremsweg deutlich länger als auf Normalboden', async () => {
    const normal = await auslauf();
    const eis = await auslauf({ friction: ICE_FRICTION });
    expect(normal).toBeLessThan(0.6);
    expect(eis).toBeGreaterThan(normal * 3);
    expect(await auslauf({ friction: ICE_FRICTION })).toBe(eis); // wiederholbar
  });

  it('Förderband: ohne Eingabe wird die Figur mitgenommen', async () => {
    const sim = await WorldPhysicsSimulation.create({ spawn: [-30, 0.05, 0], colliders: [boden({ conveyor: [2, 0] })] });
    for (let i = 0; i < 10; i += 1) sim.step(tippen(0), FIXED_STEP); // aufsetzen
    const x0 = sim.getState().pos[0];
    for (let i = 0; i < 60; i += 1) sim.step(tippen(0), FIXED_STEP);
    expect(sim.getState().pos[0] - x0).toBeCloseTo(2, 0);
    // Steuerung voll: gegen das Band laufen kommt voran (4,2 > 2 m/s).
    for (let i = 0; i < 60; i += 1) sim.step(tippen(-1), FIXED_STEP);
    expect(sim.getState().pos[0]).toBeLessThan(x0 + 2);
    sim.dispose();
  });

  it('Trampolin: Absprunghöhe größer als beim normalen Sprung', async () => {
    const maxHoehe = async (surface?: SurfaceProps, sprung = false) => {
      const sim = await WorldPhysicsSimulation.create({ spawn: [0, 0.05, 0], colliders: [boden(surface)] });
      for (let i = 0; i < 10; i += 1) sim.step(tippen(0), FIXED_STEP);
      let max = 0;
      if (sprung) {
        for (let i = 0; i < 90; i += 1) {
          max = Math.max(max, sim.step({ ...tippen(0), jumpHeld: i < 40, jumpPressed: i === 0 }, FIXED_STEP).state.pos[1]);
        }
      } else {
        sim.teleport([0, 2, 0]);
        let gelandet = false;
        for (let i = 0; i < 120; i += 1) {
          const st = sim.step(tippen(0), FIXED_STEP).state;
          if (st.grounded || (st.vel[1] > 0 && st.pos[1] < 1.9)) gelandet = true;
          if (gelandet) max = Math.max(max, st.pos[1]);
        }
      }
      sim.dispose();
      return max;
    };
    const normal = await maxHoehe(undefined, true);
    const feder = await maxHoehe({ bounce: 14 });
    expect(normal).toBeGreaterThan(1.5);
    expect(feder).toBeGreaterThan(normal * 1.2);
    expect(await maxHoehe(undefined)).toBeLessThan(0.2); // Normalboden federt nicht
  });

  it('Wind: wirkt nur im Volumen und erzeugt kein Ereignis', async () => {
    const sim = await WorldPhysicsSimulation.create({
      spawn: [-3, 0.05, 0],
      colliders: [boden()],
      sensors: [{ id: 'wind1', kind: 'wind', position: [3, 1, 0], half: [2, 2, 4], wind: [40, 0, 0] }],
    });
    for (let i = 0; i < 30; i += 1) sim.step(tippen(0), FIXED_STEP);
    expect(sim.getState().pos[0]).toBeCloseTo(-3, 2); // draußen: unberührt
    sim.teleport([2.2, 0.05, 0]);
    let events = 0;
    for (let i = 0; i < 40; i += 1) events += sim.step(tippen(0), FIXED_STEP).events.length;
    expect(events).toBe(0);
    expect(sim.getState().pos[0]).toBeGreaterThan(2.4);
    sim.dispose();
  });
});
