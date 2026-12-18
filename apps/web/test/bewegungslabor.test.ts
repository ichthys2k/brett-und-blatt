import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterProfileId } from '@brett-und-blatt/physik3d/character';
import { describe, expect, it } from 'vitest';
import {
  LABOR_BLOCKS,
  LABOR_BOUNCE_SPEED,
  LABOR_CRAWL_CLEARANCE,
  LABOR_CRAWL_LENGTH,
  LABOR_CRAWL_RANGE,
  LABOR_DOUBLEJUMP_BLOCK_ID,
  LABOR_DOUBLEJUMP_HEIGHT,
  LABOR_HANG_BLOCK_ID,
  LABOR_HANG_HEIGHT,
  LABOR_WATERAIR_END_X,
  LABOR_CHAIN_GAP,
  LABOR_CHAIN_HEIGHT,
  LABOR_CONVEYOR_SPEED,
  LABOR_DIVE_GAP,
  LABOR_DIVE_GAP_RANGE,
  LABOR_AIR_ZONES,
  LABOR_FLY_PERCH_HEIGHT,
  LABOR_FLY_RANGE,
  LABOR_GLIDE_GAP,
  LABOR_GLIDE_GAP_RANGE,
  LABOR_POOL_DEPTH,
  LABOR_POOL_RANGE,
  LABOR_WATER_ZONES,
  LABOR_LADDER_ZONES,
  LABOR_LADDER_ZONE_HEIGHT,
  LABOR_LEDGE_BLOCK_HEIGHTS,
  LABOR_TOWER_HEIGHT,
  LABOR_DEFAULT_PROFILE,
  LABOR_GAPS,
  LABOR_END_X,
  LABOR_GAP_END_X,
  LABOR_LEDGE_HEIGHT,
  LABOR_PLATFORMS,
  LABOR_RAMPS,
  LABOR_SENSORS,
  LABOR_SPAWN,
  LABOR_STEP_HEIGHTS,
  LABOR_STEP_X,
  LABOR_WALL_HEIGHT,
  LABOR_WIND_ZONES,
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

/* ---- Oberflächen-Abschnitt (#1760 M1) ---- */

const block = (id: string) => LABOR_BLOCKS.find((b) => b.id === id)!;
const left = (b: { center: readonly number[]; size: readonly number[] }) => b.center[0]! - b.size[0]! / 2;
const NEUTRAL = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false } as const;

describe('Bewegungslabor: Oberflächen', () => {
  it('Daten: Eis, zwei Bänder (vor und zurück), Trampolin, Absatz, zwei Windzonen; Ziel am Ende', () => {
    expect(block('surf-eis').surface?.friction).toBeLessThan(0.3);
    expect(block('surf-band-vor').surface?.conveyor).toEqual([LABOR_CONVEYOR_SPEED, 0]);
    expect(block('surf-band-rueck').surface?.conveyor).toEqual([-LABOR_CONVEYOR_SPEED, 0]);
    expect(block('surf-trampolin').surface?.bounce).toBe(LABOR_BOUNCE_SPEED);
    expect(block('surf-absatz').size[1]).toBe(LABOR_LEDGE_HEIGHT);
    expect(LABOR_WIND_ZONES.map((z) => z.id)).toEqual(['wind-rueckenwind', 'wind-aufwind']);
    const goal = LABOR_SENSORS.find((s) => s.kind === 'goal')!;
    expect(goal.position[0]).toBeGreaterThan(left(block('surf-aufwind')));
    expect(goal.position[0]).toBeLessThan(LABOR_END_X);
    // Alle Bodenstreifen schließen lückenlos aneinander an.
    const streifen = LABOR_BLOCKS.filter((b) => b.id.startsWith('surf-') && b.id !== 'surf-absatz');
    for (let i = 1; i < streifen.length; i += 1) {
      expect(left(streifen[i]!)).toBeCloseTo(left(streifen[i - 1]!) + streifen[i - 1]!.size[0], 6);
    }
  });

  /** Setzt die Figur auf den Block, lässt sie zwei Schritte aufsetzen und liefert die Simulation. */
  async function onBlock(id: string, dx = 1) {
    const b = block(id);
    const s = await sim(left(b) + dx);
    for (let i = 0; i < 8; i += 1) s.step(NEUTRAL, FIXED_STEP);
    return s;
  }

  it('Eis: Auslauf deutlich länger als auf Normalboden', async () => {
    const auslauf = async (id: string, dx: number) => {
      const s = await onBlock(id, dx);
      for (let i = 0; i < 30; i += 1) s.step({ ...NEUTRAL, moveX: 1 }, FIXED_STEP);
      const x0 = s.getState().pos[0];
      for (let i = 0; i < 200; i += 1) s.step(NEUTRAL, FIXED_STEP);
      return s.getState().pos[0] - x0;
    };
    const normal = await auslauf('surf-pad-start', 0.2);
    const eis = await auslauf('surf-eis', 0.2);
    expect(eis).toBeGreaterThan(normal * 3);
    expect(eis).toBeGreaterThan(0.5);
  });

  it('Förderbänder tragen ohne Eingabe vorwärts bzw. rückwärts', async () => {
    for (const [id, richtung] of [
      ['surf-band-vor', 1],
      ['surf-band-rueck', -1],
    ] as const) {
      const b = block(id);
      const s = await sim(b.center[0]!);
      for (let i = 0; i < 8; i += 1) s.step(NEUTRAL, FIXED_STEP);
      const x0 = s.getState().pos[0];
      for (let i = 0; i < 60; i += 1) s.step(NEUTRAL, FIXED_STEP);
      expect((s.getState().pos[0] - x0) * richtung).toBeGreaterThan(LABOR_CONVEYOR_SPEED * 0.8);
    }
  });

  it('Trampolin: federt weit über Sprunghöhe, mit gehaltener Taste auf den 5-m-Absatz-Bereich', async () => {
    const b = block('surf-trampolin');
    const hoehe = async (held: boolean) => {
      const s = await sim(b.center[0]!);
      for (let i = 0; i < 8; i += 1) s.step(NEUTRAL, FIXED_STEP);
      s.teleport([b.center[0]!, 1, 0]);
      let max = 0;
      let gelandet = false;
      for (let i = 0; i < 160; i += 1) {
        const st = s.step({ ...NEUTRAL, jumpHeld: held }, FIXED_STEP).state;
        if (st.grounded) gelandet = true;
        if (gelandet || st.vel[1] > 5) max = Math.max(max, st.pos[1]);
      }
      return max;
    };
    const weich = await hoehe(false);
    const hoch = await hoehe(true);
    expect(weich).toBeGreaterThan(3);
    expect(weich).toBeLessThan(LABOR_LEDGE_HEIGHT);
    expect(hoch).toBeGreaterThan(LABOR_LEDGE_HEIGHT + 1);
  });

  it('Rückenwind schiebt am Boden ohne Eingabe, Aufwind trägt in die Höhe', async () => {
    const wind = block('surf-wind');
    const s = await sim(left(wind) + 1);
    for (let i = 0; i < 8; i += 1) s.step(NEUTRAL, FIXED_STEP);
    const x0 = s.getState().pos[0];
    for (let i = 0; i < 60; i += 1) s.step(NEUTRAL, FIXED_STEP);
    expect(s.getState().pos[0] - x0).toBeGreaterThan(2);

    const schacht = block('surf-aufwind');
    const t = await sim(schacht.center[0]!);
    for (let i = 0; i < 8; i += 1) t.step(NEUTRAL, FIXED_STEP);
    let max = 0;
    for (let i = 0; i < 120; i += 1) {
      max = Math.max(max, t.step({ ...NEUTRAL, jumpHeld: i < 90, jumpPressed: i === 0 }, FIXED_STEP).state.pos[1]);
    }
    expect(max).toBeGreaterThan(4);
  });

  it('Lauf über den Oberflächen-Abschnitt ist wiederholbar', async () => {
    const lauf = async () => {
      const s = await sim(left(block('surf-band-vor')) + 1);
      for (let i = 0; i < 200; i += 1) s.step({ ...NEUTRAL, moveX: i % 50 < 30 ? 1 : 0, jumpPressed: i % 70 === 0 }, FIXED_STEP);
      return s.getState();
    };
    expect(await lauf()).toEqual(await lauf());
  });
});

/* ---- Wand-Abschnitt (#1761 M2) ---- */

describe('Bewegungslabor: Wände', () => {
  it('Daten: hohe Wand, zwei parallele Wände im Abstand 2,5 m, Wandlauf-Wand, Wand ohne Wandsprung; Ziel dahinter', () => {
    expect(block('wand-rutschen').size[1]).toBe(LABOR_WALL_HEIGHT);
    const l = block('wand-kette-links');
    const r = block('wand-kette-rechts');
    expect(r.center[2]! - l.center[2]! - 1).toBeCloseTo(LABOR_CHAIN_GAP, 6);
    expect(l.size[1]).toBe(LABOR_CHAIN_HEIGHT);
    expect(block('wand-lauf').wall).toEqual({ run: true });
    expect(block('wand-keinsprung').wall).toEqual({ noJump: true });
    expect(block('wand-rutschen').wall).toBeUndefined();
    const goal = LABOR_SENSORS.find((s) => s.kind === 'goal')!;
    expect(goal.position[0]).toBeGreaterThan(left(block('wand-boden-keinsprung')));
    expect(goal.position[0]).toBeLessThan(LABOR_END_X);
    const streifen = LABOR_BLOCKS.filter((b) => b.id.startsWith('wand-pad') || b.id.startsWith('wand-boden'));
    for (let i = 1; i < streifen.length; i += 1) {
      expect(left(streifen[i]!)).toBeCloseTo(left(streifen[i - 1]!) + streifen[i - 1]!.size[0], 6);
    }
    // Der Wand-Abschnitt beginnt direkt hinter den Oberflächen.
    expect(left(block('wand-pad-start'))).toBeCloseTo(left(block('surf-pad-6')) + block('surf-pad-6').size[0], 6);
    // Die Collider tragen die Tags.
    const cols = buildLaborStaticColliders();
    expect(cols.find((c) => c.id === 'wand-lauf')).toMatchObject({ wall: { run: true } });
    expect(cols.find((c) => c.id === 'wand-keinsprung')).toMatchObject({ wall: { noJump: true } });
  });

  it('Rutschen: an der hohen Wand fällt die Figur höchstens mit 35 % der Maximalfallgeschwindigkeit', async () => {
    const b = block('wand-rutschen');
    const s = await sim(b.center[0]!);
    // Start unter der Reichweite der Oberkante (8 m), sonst greift die Figur die Kante (M3).
    s.teleport([b.center[0]!, 5.5, 2.6]);
    let minVy = 0;
    for (let i = 0; i < 80; i += 1) {
      const st = s.step({ ...NEUTRAL, moveZ: 1 }, FIXED_STEP).state;
      if (i > 15) minVy = Math.min(minVy, st.vel[1]);
    }
    expect(minVy).toBeGreaterThanOrEqual(-28 * 0.35 - 1e-6);
    expect(minVy).toBeLessThan(-5);
  });

  it('Kette: zwischen den Wänden (2,5 m) kommt man mit Wandsprüngen mehr als 3 Mal höher', async () => {
    const b = block('wand-kette-links');
    const s = await sim(b.center[0]! - 1);
    for (let i = 0; i < 8; i += 1) s.step(NEUTRAL, FIXED_STEP);
    let nach = -1; // erste Wand: -z
    let sprünge = 0;
    let prevLock = 0;
    let maxY = 0;
    for (let i = 0; i < 300; i += 1) {
      const st = s.getState();
      const w = st.wall;
      if (w && w.coyoteMs > 0) nach = -Math.sign(w.normal[2]) || nach;
      const imKontakt = !st.grounded && !!w && w.coyoteMs > 0 && w.lockMs === 0;
      const n = s.step({ ...NEUTRAL, moveZ: st.grounded ? -1 : nach, jumpHeld: true, jumpPressed: st.grounded ? i === 3 : imKontakt }, FIXED_STEP).state;
      if (n.wall && n.wall.lockMs > prevLock) sprünge += 1;
      prevLock = n.wall?.lockMs ?? 0;
      maxY = Math.max(maxY, n.pos[1]);
    }
    expect(sprünge).toBeGreaterThanOrEqual(3);
    expect(maxY).toBeGreaterThan(5);
  });

  it('Wandlauf-Wand trägt länger und höher als die Wand ohne Tag', async () => {
    const messen = async (id: string) => {
      const w = block(id);
      const s = await sim(left(w) + 0.5);
      s.teleport([left(w) + 0.5, 0.05, 2.5]);
      for (let i = 0; i < 8; i += 1) s.step(NEUTRAL, FIXED_STEP);
      let run = 0;
      let maxY = 0;
      for (let i = 0; i < 160; i += 1) {
        const st = s.getState();
        const n = s.step({ moveX: 1, moveZ: i >= 5 ? 1 : 0, jumpHeld: i >= 5, jumpPressed: i === 5 && st.grounded, sprintHeld: false }, FIXED_STEP).state;
        if (n.wall?.mode === 'run') run += 1;
        maxY = Math.max(maxY, n.pos[1]);
      }
      return { run, maxY };
    };
    const lauf = await messen('wand-lauf');
    const normal = await messen('wand-rutschen');
    expect(lauf.run).toBeGreaterThan(30);
    expect(normal.run).toBe(0);
    expect(lauf.maxY).toBeGreaterThan(normal.maxY + 0.8);
  });

  it('an der Wand ohne Wandsprung gibt es kein Rutschen und keinen Wandsprung', async () => {
    const w = block('wand-keinsprung');
    const s = await sim(w.center[0]!);
    s.teleport([w.center[0]!, 6, 2.6]);
    let minVy = 0;
    let wandsprung = false;
    for (let i = 0; i < 60; i += 1) {
      const n = s.step({ ...NEUTRAL, moveZ: 1, jumpHeld: true, jumpPressed: i % 6 === 0 }, FIXED_STEP).state;
      if (n.wall && n.wall.lockMs > 0) wandsprung = true;
      if (i > 15) minVy = Math.min(minVy, n.vel[1]);
    }
    expect(wandsprung).toBe(false);
    expect(minVy).toBeLessThan(-28 * 0.35 - 1);
  });
});

/* ---- Hecht, Kanten und Leiter (#1762 M3) ---- */

interface MoveRun {
  steps: number;
  sprint?: boolean;
  /** Springt am Boden bei diesem x (Sprungtaste bleibt 40 Schritte gedrückt). */
  jumpAtX?: number;
  /** Hecht so viele Schritte nach dem Absprung (Aktionsflanke). */
  diveAfter?: number;
  /** Abbruch, sobald erfüllt. */
  until?: (s: { pos: readonly number[]; grounded: boolean }) => boolean;
}

function runMove(s: WorldPhysicsSimulation, o: MoveRun) {
  let jumped = -1;
  let maxY = -Infinity;
  let reached = false;
  for (let i = 0; i < o.steps; i += 1) {
    const cur = s.getState();
    const press = o.jumpAtX !== undefined && jumped < 0 && cur.grounded && cur.pos[0] >= o.jumpAtX;
    if (press) jumped = i;
    const held = jumped >= 0 && i - jumped < 40;
    const dive = o.diveAfter !== undefined && jumped >= 0 && i - jumped === o.diveAfter;
    const next = s.step(
      { moveX: 1, moveZ: 0, jumpHeld: held, jumpPressed: press, sprintHeld: o.sprint ?? false, actionPressed: dive },
      FIXED_STEP,
    ).state;
    maxY = Math.max(maxY, next.pos[1]);
    if (o.until?.(next)) {
      reached = true;
      break;
    }
    if (next.pos[1] < -1.5) break;
  }
  return { state: s.getState(), maxY, reached };
}

describe('Bewegungslabor: Hecht, Kanten und Leiter', () => {
  it('Daten: Hecht-Lücke, zwei Kantenblöcke knapp über Sprunghöhe, Block ohne Kante, Leiterturm mit Zone; Ziel dahinter', () => {
    expect(LABOR_DIVE_GAP).toBe(6);
    expect(LABOR_DIVE_GAP_RANGE.x1 - LABOR_DIVE_GAP_RANGE.x0).toBeCloseTo(LABOR_DIVE_GAP, 6);
    expect(LABOR_LEDGE_BLOCK_HEIGHTS).toEqual([2.2, 2.6]);
    for (const h of LABOR_LEDGE_BLOCK_HEIGHTS) {
      expect(block(`bew-kante-${h}`).size[1]).toBe(h);
      expect(h).toBeGreaterThan(1.76); // höher als jeder Sprung
    }
    expect(block('bew-kante-keine').wall).toEqual({ noLedge: true });
    expect(block('bew-kante-keine').size[1]).toBe(LABOR_LEDGE_BLOCK_HEIGHTS[0]);
    expect(block('bew-leiter-turm').size[1]).toBe(LABOR_TOWER_HEIGHT);
    expect(LABOR_LADDER_ZONES).toHaveLength(1);
    const zone = LABOR_LADDER_ZONES[0]!;
    expect(zone.kind).toBe('ladder');
    expect(zone.normal).toEqual([-1, 0, 0]);
    expect(zone.position[1] + zone.half[1]).toBeCloseTo(LABOR_LADDER_ZONE_HEIGHT, 6);
    expect(zone.position[1] + zone.half[1]).toBeGreaterThan(LABOR_TOWER_HEIGHT); // ragt über die Kante
    // Die Zone liegt vor der linken Turmwand.
    expect(zone.position[0] + zone.half[0]).toBeCloseTo(left(block('bew-leiter-turm')), 6);
    const goal = LABOR_SENSORS.find((s) => s.kind === 'goal')!;
    expect(goal.position[0]).toBeGreaterThan(left(block('bew-leiter-turm')));
    expect(goal.position[0]).toBeLessThan(LABOR_END_X);
    // Der Abschnitt beginnt direkt hinter den Wänden; Bodenstreifen schließen aneinander an (außer an der Lücke).
    expect(left(block('bew-pad-start'))).toBeCloseTo(left(block('wand-pad-end')) + block('wand-pad-end').size[0], 6);
    const gapRight = left(block('bew-dive-pad-1'));
    expect(gapRight - (left(block('bew-dive-pad-0')) + block('bew-dive-pad-0').size[0])).toBeCloseTo(LABOR_DIVE_GAP, 6);
    // Die Collider tragen das Tag.
    expect(buildLaborStaticColliders().find((c) => c.id === 'bew-kante-keine')).toMatchObject({ wall: { noLedge: true } });
  });

  it('Hecht-Lücke 6 m: Sprint-Sprung allein scheitert, Sprung plus Hecht in der Luft gelingt (auch gehend)', async () => {
    const x0 = LABOR_DIVE_GAP_RANGE.x0;
    const cross = async (o: Partial<MoveRun>) =>
      runMove(await sim(x0 - 4), {
        steps: 220,
        jumpAtX: x0 - 0.1,
        until: (s) => s.grounded && s.pos[0] > LABOR_DIVE_GAP_RANGE.x1 + 0.3 && s.pos[1] > -0.1,
        ...o,
      }).reached;
    expect(await cross({ sprint: true })).toBe(false);
    expect(await cross({ sprint: true, diveAfter: 8 })).toBe(true);
    expect(await cross({ sprint: false, diveAfter: 6 })).toBe(true);
    expect(await cross({ sprint: true, diveAfter: 20 })).toBe(true);
  });

  it('Kantenblöcke: 2,2 m und 2,6 m sind per Sprung nicht zu erreichen, mit Kante greifen und Hochziehen schon', async () => {
    for (const h of LABOR_LEDGE_BLOCK_HEIGHTS) {
      const b = block(`bew-kante-${h}`);
      const s = await sim(left(b) - 3);
      const r = runMove(s, {
        steps: 260,
        jumpAtX: left(b) - 0.6,
        until: (st) => st.grounded && Math.abs(st.pos[1] - h) < 0.1,
      });
      expect(r.reached).toBe(true);
    }
  });

  it('Block mit noLedge: gleiche Höhe, aber die Figur greift keine Kante', async () => {
    const b = block('bew-kante-keine');
    const s = await sim(left(b) - 3);
    s.teleport([left(b) - 3, 0.08, b.center[2]!]);
    const r = runMove(s, { steps: 200, jumpAtX: left(b) - 0.6 });
    expect(r.maxY).toBeLessThan(LABOR_LEDGE_BLOCK_HEIGHTS[0]! - 0.3);
    expect(r.state.pos[1]).toBeLessThan(0.1);
  });

  it('Leiterturm: hinaufklettern mit Stick vor und oben auf den Turm hüpfen', async () => {
    const turm = block('bew-leiter-turm');
    const zone = LABOR_LADDER_ZONES[0]!;
    const s = await sim(zone.position[0]);
    for (let i = 0; i < 8; i += 1) s.step(NEUTRAL, FIXED_STEP);
    let top = false;
    for (let i = 0; i < 400 && !top; i += 1) {
      const st = s.step({ ...NEUTRAL, climbAxis: 1 }, FIXED_STEP).state;
      if (st.grounded && Math.abs(st.pos[1] - LABOR_TOWER_HEIGHT) < 0.1 && st.pos[0] > left(turm)) top = true;
    }
    expect(top).toBe(true);
  });

  it('Lauf über Hecht-Lücke und Kante ist wiederholbar', async () => {
    const lauf = async () => {
      const x0 = LABOR_DIVE_GAP_RANGE.x0;
      const s = await sim(x0 - 4);
      return runMove(s, { steps: 120, jumpAtX: x0 - 0.1, sprint: true, diveAfter: 8 }).state;
    };
    expect(await lauf()).toEqual(await lauf());
  });
});

/* ---- Wasser und Luft (#1823) ---- */

describe('Bewegungslabor: Wasser und Luft', () => {
  const nothing = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false } as const;

  it('Daten: Becken mit Spiegel auf 0, Gleit-Zone über der Lücke, Auftriebssäule neben der hohen Plattform; Ziel dahinter', () => {
    expect(LABOR_WATER_ZONES).toHaveLength(1);
    const w = LABOR_WATER_ZONES[0]!;
    expect(w.position[1] + w.half[1]).toBeCloseTo(0, 6);
    expect(w.half[1] * 2).toBeCloseTo(LABOR_POOL_DEPTH, 6);
    expect(LABOR_AIR_ZONES.map((z) => z.kind)).toEqual(['glide', 'fly']);
    expect(LABOR_GLIDE_GAP_RANGE.x1 - LABOR_GLIDE_GAP_RANGE.x0).toBeCloseTo(LABOR_GLIDE_GAP, 6);
    // Bonus hinter dem Ziel: außerhalb der Zeitnahme (Ziel und Checkpoints der Strecke bleiben wie sie waren).
    const goal = LABOR_SENSORS.find((s) => s.kind === 'goal')!;
    expect(goal.position[0]).toBeLessThan(LABOR_POOL_RANGE.x0);
    expect(LABOR_FLY_RANGE.x1).toBeLessThan(LABOR_END_X);
    expect(LABOR_POOL_RANGE.x0).toBeGreaterThan(left(block('bew-pad-end')));
    expect(LABOR_SENSORS.filter((s) => s.kind === 'checkpoint' && s.position[0] > goal.position[0]).map((s) => s.id)).toEqual(['cp-wasser', 'cp-gleiter', 'cp-ducken', 'cp-doppelsprung', 'cp-hangeln']);
  });

  it('Becken: hineinspringen, schwimmen, tauchen und am anderen Ufer heraus', async () => {
    const s = await sim(LABOR_POOL_RANGE.x0 - 3);
    for (let i = 0; i < 8; i += 1) s.step(nothing, FIXED_STEP);
    let swam = false;
    let dove = false;
    let out = false;
    for (let i = 0; i < 900 && !out; i += 1) {
      const st = s.getState();
      // Erst ins Wasser laufen, mittendrin kurz abtauchen, dann zum rechten Ufer.
      const mid = st.pos[0] > (LABOR_POOL_RANGE.x0 + LABOR_POOL_RANGE.x1) / 2 - 1 && st.pos[0] < (LABOR_POOL_RANGE.x0 + LABOR_POOL_RANGE.x1) / 2 + 1;
      const n = s.step({ ...nothing, moveX: 1, climbAxis: mid && !dove ? -1 : 0 }, FIXED_STEP).state;
      if (n.swim?.mode === 'swim') swam = true;
      if (n.swim?.mode === 'dive') dove = true;
      if (n.grounded && n.pos[0] > LABOR_POOL_RANGE.x1 + 0.5 && n.pos[1] > -0.05) out = true;
    }
    expect(swam).toBe(true);
    expect(dove).toBe(true);
    expect(out).toBe(true);
  });

  it('Gleiter-Lücke 8 m: Sprint-Sprung allein scheitert, mit gehaltener Sprungtaste (Gleiten) gelingt sie', async () => {
    const x0 = LABOR_GLIDE_GAP_RANGE.x0;
    const cross = async (hold: number) => {
      const s = await sim(x0 - 4);
      let jumped = -1;
      let glided = false;
      for (let i = 0; i < 300; i += 1) {
        const cur = s.getState();
        const press = jumped < 0 && cur.grounded && cur.pos[0] >= x0 - 0.1;
        if (press) jumped = i;
        const held = jumped >= 0 && i - jumped < hold;
        const n = s.step({ moveX: 1, moveZ: 0, jumpHeld: held, jumpPressed: press, sprintHeld: true }, FIXED_STEP).state;
        if (n.glide?.mode === 'glide') glided = true;
        if (n.grounded && n.pos[0] > LABOR_GLIDE_GAP_RANGE.x1 + 0.3 && n.pos[1] > -0.1) return { reached: true, glided };
        if (n.pos[1] < -1.5) break;
      }
      return { reached: false, glided };
    };
    const short = await cross(12);
    expect(short.reached).toBe(false);
    expect(short.glided).toBe(false);
    const long = await cross(200);
    expect(long.glided).toBe(true);
    expect(long.reached).toBe(true);
  });

  it('Auftriebssäule: mit gehaltener Sprungtaste steigen und auf die hohe Plattform fliegen', async () => {
    const s = await sim(LABOR_FLY_RANGE.x0 - 1);
    for (let i = 0; i < 8; i += 1) s.step(nothing, FIXED_STEP);
    let flew = false;
    let onPerch = false;
    for (let i = 0; i < 700 && !onPerch; i += 1) {
      const st = s.getState();
      // Zuerst nach oben (Sprungtaste), über der Plattformhöhe nach vorn.
      const high = st.pos[1] > LABOR_FLY_PERCH_HEIGHT + 0.8;
      const n = s.step({ moveX: high || st.pos[0] < LABOR_FLY_RANGE.x0 + 1 ? 1 : 0, moveZ: 0, jumpHeld: !high || st.pos[0] < LABOR_FLY_RANGE.x1, jumpPressed: i === 8 }, FIXED_STEP).state;
      if (n.glide?.mode === 'fly') flew = true;
      if (n.grounded && Math.abs(n.pos[1] - LABOR_FLY_PERCH_HEIGHT) < 0.1) onPerch = true;
    }
    expect(flew).toBe(true);
    expect(onPerch).toBe(true);
  });

  it('Lauf durch Becken und über die Gleiter-Lücke ist wiederholbar', async () => {
    const lauf = async () => {
      const s = await sim(LABOR_POOL_RANGE.x0 - 3);
      for (let i = 0; i < 240; i += 1) s.step({ ...nothing, moveX: 1, climbAxis: i > 60 && i < 90 ? -1 : 0 }, FIXED_STEP);
      return s.getState();
    };
    expect(await lauf()).toEqual(await lauf());
  });
});

describe('Bewegungslabor: Ducken, Doppelsprung und Hangeln (#1831)', () => {
  const nothing = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false } as const;
  const block = (id: string) => LABOR_BLOCKS.find((b) => b.id === id)!;
  async function simAt(x: number, z: number, doubleJump = false) {
    const s = await WorldPhysicsSimulation.create({
      spawn: [x, LABOR_SPAWN[1], z],
      colliders: buildLaborStaticColliders(),
      platforms: LABOR_PLATFORMS,
      sensors: LABOR_SENSORS,
      ...(doubleJump ? { doubleJump: true } : {}),
    });
    for (let i = 0; i < 8; i += 1) s.step(nothing, FIXED_STEP);
    return s;
  }

  it('Daten: Bonus hinter Wasser und Luft, niedrige Decke, Block für den Doppelsprung, Kantenblock; Zeitnahme bleibt wie sie war', async () => {
    const goal = LABOR_SENSORS.find((s) => s.kind === 'goal')!;
    expect(LABOR_CRAWL_RANGE.x0).toBeGreaterThan(LABOR_WATERAIR_END_X);
    expect(LABOR_CRAWL_RANGE.x1 - LABOR_CRAWL_RANGE.x0).toBeCloseTo(LABOR_CRAWL_LENGTH, 6);
    const roof = block('dk-tunnel-decke');
    expect(roof.center[1] - roof.size[1] / 2).toBeCloseTo(LABOR_CRAWL_CLEARANCE, 6);
    // Zwischen stehender (1,4 m) und geduckter Kapsel (0,8 m).
    expect(LABOR_CRAWL_CLEARANCE).toBeGreaterThan(0.8);
    expect(LABOR_CRAWL_CLEARANCE).toBeLessThan(1.4);
    expect(block(LABOR_DOUBLEJUMP_BLOCK_ID).size[1]).toBeCloseTo(LABOR_DOUBLEJUMP_HEIGHT, 6);
    expect(block(LABOR_HANG_BLOCK_ID).size[1]).toBeCloseTo(LABOR_HANG_HEIGHT, 6);
    expect(LABOR_END_X).toBeGreaterThan(block(LABOR_HANG_BLOCK_ID).center[0]);
    // Der Doppelsprung-Block steht nur auf einer Hälfte: der Weg führt auf der anderen vorbei.
    expect(block(LABOR_DOUBLEJUMP_BLOCK_ID).center[2] + block(LABOR_DOUBLEJUMP_BLOCK_ID).size[2] / 2).toBeLessThanOrEqual(0);
    const { LABOR_RUN_CHECKPOINTS } = await import('../src/console/bewegungslabor/lauf');
    for (const id of ['cp-ducken', 'cp-doppelsprung', 'cp-hangeln']) {
      expect(LABOR_RUN_CHECKPOINTS).not.toContain(id);
      expect(LABOR_SENSORS.find((s) => s.id === id)!.position[0]).toBeGreaterThan(goal.position[0]);
    }
  });

  it('Kriech-Tunnel: stehend kommt man nicht hinein, geduckt kriecht man hindurch und steht dahinter wieder auf', async () => {
    const standing = await simAt(LABOR_CRAWL_RANGE.x0 - 3, 0);
    for (let i = 0; i < 300; i += 1) standing.step({ ...nothing, moveX: 1 }, FIXED_STEP);
    expect(standing.getState().pos[0]).toBeLessThan(LABOR_CRAWL_RANGE.x0);
    const s = await simAt(LABOR_CRAWL_RANGE.x0 - 3, 0);
    let ducked = false;
    for (let i = 0; i < 700; i += 1) {
      const st = s.getState();
      // Die Taste wird nur bis zur Tunnelmitte gehalten: unter der Decke bleibt die Figur auch ohne sie geduckt.
      const n = s.step({ ...nothing, moveX: 1, crouchHeld: st.pos[0] < LABOR_CRAWL_RANGE.x0 + LABOR_CRAWL_LENGTH / 2 }, FIXED_STEP).state;
      if (n.crouch?.ducking && n.pos[0] > LABOR_CRAWL_RANGE.x0 + 2 && n.pos[0] < LABOR_CRAWL_RANGE.x1 - 0.5) ducked = true;
    }
    expect(ducked).toBe(true);
    expect(s.getState().pos[0]).toBeGreaterThan(LABOR_CRAWL_RANGE.x1 + 1);
    expect(s.getState().crouch).toBeUndefined();
  });

  it('Doppelsprung-Block: mit Fähigkeit erreichbar, ohne nicht (auch nicht mit Kante greifen)', async () => {
    const b = block(LABOR_DOUBLEJUMP_BLOCK_ID);
    const wallX = b.center[0] - b.size[0] / 2;
    const climb = async (doubleJump: boolean) => {
      const s = await simAt(wallX - 4, b.center[2]!, doubleJump);
      let jumped = false;
      let second = false;
      let top = false;
      for (let i = 0; i < 400 && !top; i += 1) {
        const st = s.getState();
        const press = !jumped && st.grounded && st.pos[0] >= wallX - 2.4;
        if (press) jumped = true;
        const press2 = jumped && !second && !st.grounded && st.vel[1] <= 0.3 && st.pos[1] > 1.2;
        if (press2) second = true;
        const n = s.step({ moveX: 1, moveZ: 0, jumpHeld: jumped, jumpPressed: press || press2, sprintHeld: false }, FIXED_STEP).state;
        if (n.grounded && n.pos[1] > LABOR_DOUBLEJUMP_HEIGHT - 0.1) top = true;
      }
      return top;
    };
    expect(await climb(true)).toBe(true);
    expect(await climb(false)).toBe(false);
  });

  it('Kantenblock: greifen, seitlich hangeln, hochziehen; der Lauf ist wiederholbar', async () => {
    const b = block(LABOR_HANG_BLOCK_ID);
    const wallX = b.center[0] - b.size[0] / 2;
    const lauf = async () => {
      const s = await simAt(wallX - 4, -2);
      let jumped = false;
      let hung = false;
      let z0 = 0;
      for (let i = 0; i < 160 && !hung; i += 1) {
        const st = s.getState();
        const press = !jumped && st.grounded && st.pos[0] >= wallX - 1.1;
        if (press) jumped = true;
        hung = s.step({ moveX: 1, moveZ: 0, jumpHeld: jumped, jumpPressed: press }, FIXED_STEP).state.ledge?.mode === 'hang';
      }
      expect(hung).toBe(true);
      z0 = s.getState().pos[2];
      for (let i = 0; i < 90; i += 1) expect(s.step({ ...nothing, moveZ: 1 }, FIXED_STEP).state.ledge?.mode).toBe('hang');
      expect(s.getState().pos[2] - z0).toBeGreaterThan(1.8);
      let up = false;
      for (let i = 0; i < 90 && !up; i += 1) {
        const n = s.step({ ...nothing, jumpPressed: i === 0 }, FIXED_STEP).state;
        up = n.grounded && n.pos[1] > LABOR_HANG_HEIGHT - 0.1;
      }
      expect(up).toBe(true);
      return s.getState();
    };
    expect(await lauf()).toEqual(await lauf());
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
