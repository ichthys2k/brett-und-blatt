import { beforeAll, describe, expect, it } from 'vitest';
import {
  COYOTE_TIME_MS,
  DEFAULT_CHARACTER_CONFIG,
  JUMP_BUFFER_MS,
  applySensorOutcome,
  createCharacterMotionState,
  sampleMovingPlatform,
  stepCharacterVelocity,
} from '../src/characterLight';
import { WorldPhysicsSimulation } from '../src/WorldPhysics';

const nodeFs = (
  globalThis as unknown as {
    process: {
      getBuiltinModule(name: 'node:fs'): {
        readFileSync(path: URL, encoding: 'utf8'): string;
      };
    };
  }
).process.getBuiltinModule('node:fs');

beforeAll(async () => {
  // Rapier WASM einmalig vor den Simulationstests laden.
  const sim = await WorldPhysicsSimulation.create({});
  sim.dispose();
});

describe('physik3d W2: Reine Jump-n-Run- & Plattform-Mathe (characterLight)', () => {
  it('Import-Reinheit: light.ts und characterLight.ts enthalten kein Rapier oder React', () => {
    for (const file of ['../src/light.ts', '../src/characterLight.ts']) {
      const src = nodeFs.readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(src, file).not.toMatch(/from\s+['"](?:@dimforge\/rapier|@react-three\/rapier|react)/);
    }
  });

  it('Coyote Time (120 ms) erlaubt Absprung kurz nach Verlassen einer Kante', () => {
    let s = createCharacterMotionState([0, 1, 0]);
    s = { ...s, grounded: false, coyoteMs: COYOTE_TIME_MS };

    // 80 ms nach Kantenverlust noch innerhalb 120 ms -> Sprung gelingt.
    const step1 = stepCharacterVelocity(s, { moveX: 0, moveZ: 0, jumpHeld: true, jumpPressed: false }, 0.08);
    const jump = stepCharacterVelocity(step1.state, { moveX: 0, moveZ: 0, jumpHeld: true, jumpPressed: true }, 0.016);
    expect(jump.jumped).toBe(true);
    expect(jump.state.vel[1]).toBeGreaterThan(8);

    // Nach > 120 ms abgelaufen -> kein Sprung mehr.
    const late1 = stepCharacterVelocity(s, { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false }, 0.08);
    const late2 = stepCharacterVelocity(late1.state, { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false }, 0.06);
    const lateJump = stepCharacterVelocity(late2.state, { moveX: 0, moveZ: 0, jumpHeld: true, jumpPressed: true }, 0.016);
    expect(lateJump.jumped).toBe(false);
  });

  it('Jump Buffering (120 ms) merkt sich Sprungtaste kurz vor dem Aufkommen', () => {
    const falling = { ...createCharacterMotionState([0, 0.2, 0]), grounded: false, coyoteMs: 0 };
    const pressed = stepCharacterVelocity(falling, { moveX: 0, moveZ: 0, jumpHeld: true, jumpPressed: true }, 0.05);
    expect(pressed.jumped).toBe(false);
    expect(pressed.state.jumpBufferMs).toBe(JUMP_BUFFER_MS);

    // 40 ms später am Boden angekommen -> gepufferter Sprung löst sofort aus.
    const landed = { ...pressed.state, grounded: true };
    const next = stepCharacterVelocity(landed, { moveX: 0, moveZ: 0, jumpHeld: true, jumpPressed: false }, 0.04);
    expect(next.jumped).toBe(true);
  });

  it('Variable Sprunghöhe dämpft vy beim frühen Loslassen und begrenzt Diagonalbewegung', () => {
    const start = { ...createCharacterMotionState(), grounded: true };
    const jump = stepCharacterVelocity(start, { moveX: 1, moveZ: 1, jumpHeld: true, jumpPressed: true }, 0.016);
    expect(Math.hypot(jump.state.vel[0], jump.state.vel[2])).toBeLessThanOrEqual(DEFAULT_CHARACTER_CONFIG.walkSpeed + 1e-4);

    const cut = stepCharacterVelocity(jump.state, { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false }, 0.016);
    expect(cut.state.jumpCutApplied).toBe(true);
    expect(cut.state.vel[1]).toBeLessThan(jump.state.vel[1] * 0.6);
  });

  it('sampleMovingPlatform & applySensorOutcome arbeiten deterministisch und kinderfreundlich', () => {
    const plat = { id: 'p1', size: [2, 0.4, 2] as [number, number, number], start: [0, 0, 0] as [number, number, number], end: [4, 0, 0] as [number, number, number], speed: 2, pauseSec: 1 };
    expect(sampleMovingPlatform(plat, 0)[0]).toBeCloseTo(0, 5);
    expect(sampleMovingPlatform(plat, 1)[0]).toBeCloseTo(2, 5);
    expect(sampleMovingPlatform(plat, 2.5)[0]).toBeCloseTo(4, 5); // Endpause
    expect(sampleMovingPlatform(plat, 4)[0]).toBeCloseTo(2, 5); // Rückweg

    let s = createCharacterMotionState([0, 0, 0]);
    const cp = applySensorOutcome(s, { id: 'cp1', kind: 'checkpoint', position: [10, 2, -4] });
    expect(cp.event.action).toBe('checkpoint');
    expect(cp.state.checkpoint).toEqual([10, 2, -4]);

    const boost = applySensorOutcome(cp.state, { id: 'sp1', kind: 'spring', position: [12, 2, -4], boost: 16 });
    expect(boost.event.action).toBe('boost');
    expect(boost.state.vel[1]).toBe(16);

    const hazard = applySensorOutcome(boost.state, { id: 'hz1', kind: 'hazard', position: [14, -5, -4] });
    expect(hazard.event.action).toBe('respawn');
    expect(hazard.state.pos).toEqual([10, 2, -4]);
    expect(hazard.state.vel).toEqual([0, 0, 0]);
  });
});

describe('physik3d W2: Rapier WorldPhysicsSimulation', () => {
  const neutral = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false };

  it('landet stabil auf festem Boden und steigt automatisch über kleine Stufen (autostep)', async () => {
    const sim = await WorldPhysicsSimulation.create({
      spawn: [0, 0.5, 0],
      colliders: [
        { kind: 'cuboid', id: 'boden', position: [0, -0.5, 0], half: [20, 0.5, 20] },
        // Stufe: Oberkante bei y = 0.25 (kleiner als autostepMaxHeight = 0.35).
        { kind: 'cuboid', id: 'stufe', position: [0, 0.125, -2.5], half: [2, 0.125, 1.5] },
      ],
    });

    for (let i = 0; i < 45; i += 1) sim.step(neutral, 1 / 60);
    expect(sim.getState().grounded).toBe(true);
    expect(sim.getState().pos[1]).toBeCloseTo(0, 1);

    for (let i = 0; i < 65; i += 1) {
      sim.step({ moveX: 0, moveZ: -1, jumpHeld: false, jumpPressed: false }, 1 / 60);
    }
    expect(sim.getState().pos[2]).toBeLessThan(-1.5);
    expect(sim.getState().pos[1]).toBeGreaterThan(0.2);
    sim.dispose();
  });

  it('gleitet an Wänden entlang und unterscheidet begehbare Schräge vs. steile Klippe', async () => {
    // Schräge als TriMesh: sanfte Rampe (Steigung ~21°) und Mauer davor.
    const sim = await WorldPhysicsSimulation.create({
      spawn: [0, 0.05, 0],
      colliders: [
        { kind: 'cuboid', id: 'boden', position: [0, -0.5, 0], half: [20, 0.5, 20] },
        // Wand bei z = -1.5: schräg dagegen laufen muss an X entlang gleiten.
        { kind: 'cuboid', id: 'wand', position: [0, 1.5, -2], half: [4, 1.5, 0.5] },
        // Begehbare Rampe rechts: y steigt von 0 auf 1.2 über 3 m Länge (~21.8° < 48°).
        {
          kind: 'cuboid',
          id: 'rampe',
          position: [5, 0.2, -3],
          half: [1.5, 0.1, 2.5],
          yaw: 0,
        },
      ],
    });

    for (let i = 0; i < 15; i += 1) sim.step(neutral, 1 / 60);
    for (let i = 0; i < 50; i += 1) {
      sim.step({ moveX: 1, moveZ: -1, jumpHeld: false, jumpPressed: false }, 1 / 60);
    }
    // Wurde von der Wand bei z ≈ -1.2 aufgehalten, glitt aber deutlich nach +X weiter.
    expect(sim.getState().pos[2]).toBeGreaterThan(-1.6);
    expect(sim.getState().pos[0]).toBeGreaterThan(1.5);
    sim.dispose();

    // TriMesh-Rampe begehen vs. steile Rampe blockieren.
    const gentleVerts = new Float32Array([
      -2, 0, 0,
      2, 0, 0,
      -2, 1.2, -3,
      2, 1.2, -3,
    ]);
    const indices = new Uint32Array([0, 1, 2, 1, 3, 2]);
    const simSlope = await WorldPhysicsSimulation.create({
      spawn: [0, 0.1, 1],
      colliders: [
        { kind: 'cuboid', id: 'boden', position: [0, -0.5, 0], half: [10, 0.5, 10] },
        { kind: 'trimesh', id: 'rampe-flach', vertices: gentleVerts, indices },
      ],
    });
    for (let i = 0; i < 15; i += 1) simSlope.step(neutral, 1 / 60);
    for (let i = 0; i < 65; i += 1) simSlope.step({ moveX: 0, moveZ: -1, jumpHeld: false, jumpPressed: false }, 1 / 60);
    expect(simSlope.getState().pos[1]).toBeGreaterThan(0.4);
    simSlope.dispose();

    // Zu steile Klippe (~65° > maxSlopeClimbAngle 48°) darf nicht erklommen werden.
    const steepVerts = new Float32Array([
      -2, 0, 0,
      2, 0, 0,
      -2, 2.2, -1,
      2, 2.2, -1,
    ]);
    const simCliff = await WorldPhysicsSimulation.create({
      spawn: [0, 0.1, 1],
      colliders: [
        { kind: 'cuboid', id: 'boden', position: [0, -0.5, 0], half: [10, 0.5, 10] },
        { kind: 'trimesh', id: 'klippe-steil', vertices: steepVerts, indices },
      ],
    });
    for (let i = 0; i < 15; i += 1) simCliff.step(neutral, 1 / 60);
    for (let i = 0; i < 65; i += 1) simCliff.step({ moveX: 0, moveZ: -1, jumpHeld: false, jumpPressed: false }, 1 / 60);
    expect(simCliff.getState().pos[1]).toBeLessThan(0.2);
    simCliff.dispose();
  });

  it('nimmt die Figur auf bewegten Plattformen mit und löst Sensoren ohne Blockieren aus', async () => {
    const sim = await WorldPhysicsSimulation.create({
      spawn: [0, 1.15, 0],
      platforms: [
        { id: 'lift', size: [3, 0.4, 3], start: [0, 0.8, 0], end: [4, 0.8, 0], speed: 2 },
      ],
      sensors: [
        { id: 'cp', kind: 'checkpoint', position: [0, 1.5, 0], half: [0.8, 0.8, 0.8] },
        { id: 'spring', kind: 'spring', position: [2, 1.5, 0], half: [0.7, 0.8, 0.7], boost: 12 },
        { id: 'goal', kind: 'goal', position: [-3, 1.5, 0], half: [0.8, 0.8, 0.8] },
      ],
    });

    const eventsSeen: string[] = [];
    // Stehen bleiben auf fahrender Plattform: Figur fährt mit nach +X und löst zuerst `cp`, dann `spring` aus!
    let boosted = false;
    for (let i = 0; i < 90; i += 1) {
      const res = sim.step(neutral, 1 / 60);
      for (const e of res.events) {
        eventsSeen.push(`${e.kind}:${e.action}`);
        if (e.kind === 'spring') boosted = true;
      }
      if (boosted) break;
    }

    expect(eventsSeen).toContain('checkpoint:checkpoint');
    expect(eventsSeen).toContain('spring:boost');
    expect(sim.getState().pos[0]).toBeGreaterThan(0.8);
    expect(sim.getState().vel[1]).toBeGreaterThan(5);
    sim.dispose();
  });

  it('hält an einer Plattform, die aus der Ferne herangefahren ist', async () => {
    // Ferne Plattformen werden nicht je Schritt nachgerechnet; in der Nähe müssen die Abfragen sie trotzdem sehen.
    const sim = await WorldPhysicsSimulation.create({
      spawn: [0, 0, 0],
      colliders: [{ kind: 'cuboid', id: 'boden', half: [60, 0.5, 60], position: [0, -0.5, 0] }],
      platforms: [{ id: 'wand', size: [1, 3, 6], start: [40, 1.5, 0], end: [3, 1.5, 0], speed: 0, positionAt: (t) => [t < 0.5 ? 40 : 3, 1.5, 0] }],
    });
    for (let i = 0; i < 180; i += 1) sim.step({ ...neutral, moveX: 1 }, 1 / 60);
    const [x] = sim.getState().pos;
    expect(x).toBeGreaterThan(1);
    expect(x).toBeLessThan(2.5);
    sim.dispose();
  });

  it('setzt Figur bei Hazard-Sensor kinderfreundlich auf letzten Checkpoint zurück', async () => {
    const sim = await WorldPhysicsSimulation.create({
      spawn: [0, 0.1, 0],
      colliders: [{ kind: 'cuboid', id: 'boden', position: [0, -0.5, 0], half: [20, 0.5, 20] }],
      sensors: [
        { id: 'cp1', kind: 'checkpoint', position: [2, 0.5, 0], half: [0.6, 0.6, 0.6] },
        { id: 'water', kind: 'hazard', position: [5, 0.5, 0], half: [0.8, 0.6, 0.8] },
      ],
    });

    const actions: string[] = [];
    for (let i = 0; i < 120; i += 1) {
      const res = sim.step({ moveX: 1, moveZ: 0, jumpHeld: false, jumpPressed: false }, 1 / 60);
      for (const e of res.events) actions.push(e.action ?? e.kind);
      if (actions.includes('respawn')) break;
    }

    expect(actions).toEqual(['checkpoint', 'respawn']);
    expect(sim.getState().pos[0]).toBeCloseTo(2, 1);
    sim.dispose();
  });

  it('schaltet benannte Brücken-/Tor-Collider über setColliderEnabled um', async () => {
    const sim = await WorldPhysicsSimulation.create({
      spawn: [0, 0.05, 0],
      colliders: [
        { kind: 'cuboid', id: 'boden', position: [0, -0.5, 0], half: [20, 0.5, 20] },
        { kind: 'cuboid', id: 'tor-barriere', position: [2, 1, 0], half: [0.4, 1, 2] },
      ],
    });

    for (let i = 0; i < 10; i += 1) sim.step(neutral, 1 / 60);
    for (let i = 0; i < 45; i += 1) {
      sim.step({ moveX: 1, moveZ: 0, jumpHeld: false, jumpPressed: false }, 1 / 60);
    }
    const blockedX = sim.getState().pos[0];
    expect(blockedX).toBeLessThan(1.7);

    // Nach Deaktivieren des Tores kann die Figur hindurchlaufen; erneutes Aktivieren wird sauber akzeptiert.
    sim.setColliderEnabled('tor-barriere', false);
    sim.setColliderEnabled('unbekannt', false);
    for (let i = 0; i < 45; i += 1) {
      sim.step({ moveX: 1, moveZ: 0, jumpHeld: false, jumpPressed: false }, 1 / 60);
    }
    expect(sim.getState().pos[0]).toBeGreaterThan(2.5);
    sim.setColliderEnabled('tor-barriere', true);
    sim.dispose();
  });
});
