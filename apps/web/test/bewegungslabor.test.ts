import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterProfileId } from '@brett-und-blatt/physik3d/character';
import { describe, expect, it } from 'vitest';
import {
  LABOR_BLOCKS,
  LABOR_DEFAULT_PROFILE,
  LABOR_GAPS,
  LABOR_GAP_END_X,
  LABOR_PLATFORMS,
  LABOR_RAMPS,
  LABOR_SENSORS,
  LABOR_SPAWN,
  LABOR_STEP_HEIGHTS,
  LABOR_STEP_X,
  buildLaborRampTrimesh,
  buildLaborStaticColliders,
  laborRampAngleDeg,
} from '../src/console/bewegungslabor/laborCourse';

/*
 * Prüft den Parcours „Bewegungslabor“ (#1759 M0) gegen die echte Rapier-Simulation:
 * Die Messlatten müssen sich so verhalten, wie das Spielgefühl es verspricht.
 */

async function sim(spawnX: number, profile: CharacterProfileId = 'precise') {
  return WorldPhysicsSimulation.create({
    spawn: [spawnX, LABOR_SPAWN[1], 0],
    colliders: buildLaborStaticColliders(),
    platforms: LABOR_PLATFORMS,
    sensors: LABOR_SENSORS,
    profile,
  });
}

interface RunOptions {
  steps: number;
  /** Springt, sobald x diese Marke erreicht ist (nur einmal, am Boden). */
  jumpAtX?: number;
  sprint?: boolean;
  /** Abbruch, sobald erfüllt. */
  until?: (s: { pos: readonly number[]; grounded: boolean }) => boolean;
}

/** Läuft in +X im festen Schritt; liefert Endzustand, höchsten und tiefsten Fußpunkt. */
function run(s: WorldPhysicsSimulation, o: RunOptions) {
  let jumped = -1;
  let maxY = -Infinity;
  let minY = Infinity;
  let reached = false;
  for (let i = 0; i < o.steps; i += 1) {
    const cur = s.getState();
    const press = o.jumpAtX !== undefined && jumped < 0 && cur.grounded && cur.pos[0] >= o.jumpAtX;
    if (press) jumped = i;
    const held = jumped >= 0 && i - jumped < 40;
    const next = s.step({ moveX: 1, moveZ: 0, jumpHeld: held, jumpPressed: press, sprintHeld: o.sprint ?? false }, FIXED_STEP).state;
    maxY = Math.max(maxY, next.pos[1]);
    minY = Math.min(minY, next.pos[1]);
    if (o.until?.(next)) {
      reached = true;
      break;
    }
    if (next.pos[1] < -1.5) break;
  }
  return { state: s.getState(), maxY, minY, reached };
}

describe('Bewegungslabor: Daten', () => {
  it('hat Stufen, Treppe, zwei Schrägen, fünf Lücken und eine bewegte Plattform', () => {
    expect(LABOR_STEP_HEIGHTS).toEqual([0.5, 1, 1.5, 2]);
    expect(LABOR_STEP_X).toHaveLength(LABOR_STEP_HEIGHTS.length);
    expect(LABOR_GAPS.map((g) => g.width)).toEqual([1, 2, 3, 4, 5]);
    expect(LABOR_PLATFORMS).toHaveLength(1);
    expect(LABOR_BLOCKS.filter((b) => b.id.startsWith('stair-')).length).toBeGreaterThan(10);
    const winkel = LABOR_RAMPS.map((r) => Math.round(laborRampAngleDeg(r)));
    expect(winkel).toEqual([30, 30, 50, 50]);
  });

  it('Kennungen sind eindeutig und das Rampennetz ist geschlossen', () => {
    const ids = [...LABOR_BLOCKS.map((b) => b.id), ...LABOR_RAMPS.map((r) => r.id), ...LABOR_SENSORS.map((s) => s.id)];
    expect(new Set(ids).size).toBe(ids.length);
    const mesh = buildLaborRampTrimesh(LABOR_RAMPS[0]!);
    expect(mesh.vertices.length).toBe(24);
    expect(mesh.indices.length).toBe(36);
    expect(LABOR_DEFAULT_PROFILE).toBe('precise');
  });
});

describe('Bewegungslabor: Messlatten in der Simulation', () => {
  it('Stufe 0,5 m ist beim Gehen ein Hindernis, 1,5 m lässt sich mit Sprung erklimmen', async () => {
    const x05 = LABOR_STEP_X[0]!;
    const walk = run(await sim(x05 - 4), { steps: 120 });
    expect(walk.maxY).toBeLessThan(0.2);
    expect(walk.state.pos[0]).toBeLessThan(x05 - 0.7);

    const x15 = LABOR_STEP_X[2]!;
    const jump = run(await sim(x15 - 4), {
      steps: 150,
      jumpAtX: x15 - 1.6,
      until: (s) => s.grounded && Math.abs(s.pos[1] - 1.5) < 0.05,
    });
    expect(jump.reached).toBe(true);
  });

  it('Treppe (Stufen 0,2 m) wird ohne Sprung erstiegen', async () => {
    const r = run(await sim(22), { steps: 200, until: (s) => s.pos[1] > 1.5 });
    expect(r.reached).toBe(true);
  });

  it('Schräge 30° ist begehbar, Schräge 50° nicht', async () => {
    const r30 = run(await sim(34), { steps: 200, until: (s) => s.pos[1] > 1.4 });
    expect(r30.reached).toBe(true);
    const r50 = run(await sim(48), { steps: 200 });
    expect(r50.maxY).toBeLessThan(0.4);
  });

  it('Lücken: Gehen schafft 3 m, Rennen schafft 5 m, Gehen scheitert an 4 m', async () => {
    const cross = async (width: number, sprint: boolean) => {
      const g = LABOR_GAPS.find((x) => x.width === width)!;
      return run(await sim(g.x0 - 3), {
        steps: 200,
        jumpAtX: g.x0 - 0.1,
        sprint,
        until: (s) => s.grounded && s.pos[0] > g.x1 + 0.3 && s.pos[1] > -0.1,
      }).reached;
    };
    expect(await cross(3, false)).toBe(true);
    expect(await cross(4, false)).toBe(false);
    expect(await cross(5, true)).toBe(true);
  });

  it('dieselbe Eingabefolge ergibt in der Simulation exakt denselben Lauf (Wiederholbarkeit)', async () => {
    const lauf = async () => {
      const s = await sim(LABOR_GAPS[2]!.x0 - 3);
      return run(s, { steps: 120, jumpAtX: LABOR_GAPS[2]!.x0 - 0.1 }).state;
    };
    expect(await lauf()).toEqual(await lauf());
  });

  it('weiches Profil lässt die Figur nach dem Loslassen weiter rutschen', async () => {
    const auslauf = async (profile: CharacterProfileId) => {
      const s = await sim(0, profile);
      for (let i = 0; i < 40; i += 1) s.step({ moveX: 1, moveZ: 0, jumpHeld: false, jumpPressed: false }, FIXED_STEP);
      const x0 = s.getState().pos[0];
      for (let i = 0; i < 40; i += 1) s.step({ moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false }, FIXED_STEP);
      return s.getState().pos[0] - x0;
    };
    expect(await auslauf('soft')).toBeGreaterThan((await auslauf('precise')) + 0.2);
  });

  it('Ziel und Rastplätze liegen hinter dem letzten Lückenstück', () => {
    const goal = LABOR_SENSORS.find((s) => s.kind === 'goal')!;
    expect(goal.position[0]).toBeGreaterThan(LABOR_GAP_END_X);
  });
});

describe('Bewegungslabor: Sprungmesser', () => {
  it('misst Höhe und Weite zwischen Absprung und Landung und ignoriert Kleinsthüpfer', async () => {
    const { JumpMeter } = await import('../src/console/bewegungslabor/laborCourse');
    const m = new JumpMeter();
    m.update(true, [0, 0, 0]);
    m.update(false, [0.2, 0.3, 0]);
    m.update(false, [1.5, 1.7, 0]);
    m.update(false, [3, 0.4, 0]);
    const r = m.update(true, [3.2, 0, 0]);
    expect(r?.height).toBeCloseTo(1.7, 5);
    expect(r?.distance).toBeCloseTo(3.2, 5);
    m.update(false, [3.2, 0.05, 0]);
    expect(m.update(true, [3.3, 0, 0])?.height).toBeCloseTo(1.7, 5);
    m.reset();
    expect(m.last).toBeNull();
  });
});

describe('Bewegungslabor: Route', () => {
  it('#/bewegungslabor führt zur Werkzeugseite', async () => {
    const { parseRoute, paths } = await import('../src/lib/router');
    expect(parseRoute('#/bewegungslabor')).toEqual({ name: 'movementLab' });
    expect(parseRoute(paths.movementLab)).toEqual({ name: 'movementLab' });
  });
});
