import { DEFAULT_WORLD_MOVEMENT_LIMITS, SPEEDRUN_LEVELS } from '@brett-und-blatt/online';
import { WorldPhysicsSimulation, type CharacterMoveInput, type WorldSensorEvent } from '@brett-und-blatt/physik3d';
import { createRun, formatRunTime, parseStoredRun, runMs, runStorageKey, stepRun } from '@brett-und-blatt/physik3d/run';
import { emptyWorldInput, type WorldInput } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import {
  BUILD_GRID_HALF_SPAN,
  ERLEBNIS_BLOCKS,
  ERLEBNIS_LABELS,
  ERLEBNIS_LADDER_ZONES,
  ERLEBNIS_MILL_HEIGHT,
  ERLEBNIS_PLATFORMS,
  ERLEBNIS_SAIL_PERIOD_MS,
  ERLEBNIS_SENSORS,
  ERLEBNIS_TOWER_HEIGHT,
  ERLEBNIS_WIND_ZONES,
  ERLEBNIS_ZONE,
  LIEFERLAUF_CHECKPOINTS,
  LIEFERLAUF_CONFIG,
  LIEFERLAUF_LEVEL_ID,
  LIEFERLAUF_START,
  LIEFERLAUF_STOPS,
  blockTouchesBuildGrid,
  buildAreaForStage,
  buildErlebnisColliders,
  canPlaceBuilding,
  createStarterVillage,
  findSafePlayerSpot,
  insideBuildArea,
  isNewBest,
  isOnErlebnisStrip,
  isPlayableGround,
  meta,
  millSailAngle,
  subtractRect,
  worldModule,
  worldToGridCell,
  BREZEL3D_CATALOG,
  ISLAND_GRID_SIZE,
} from '../src/index';
import { BREZEL3D_WORLD_BOUNDS } from '../src/net';

/*
 * Erlebnisstreifen „Brezelwiese“ und Brezel-Lieferlauf (Bewegungskern M0 bis M6): Leveldaten, Abstand zum Bauland,
 * Parcours-Reihenfolge, Zeitnahme und einzelne Rapier-Läufe (Eis, Band, Kissen, Aufwind, Mehlkahn, Kante, Leiter, Wandsprung).
 */

interface Box2 {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const footprint = (b: { center: readonly number[]; size: readonly number[] }): Box2 => ({
  x0: b.center[0]! - b.size[0]! / 2,
  x1: b.center[0]! + b.size[0]! / 2,
  z0: b.center[2]! - b.size[2]! / 2,
  z1: b.center[2]! + b.size[2]! / 2,
});
const overlapArea = (a: Box2, b: Box2): number => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0));

/** Bodenplatten (Oberkante y = 0, Dicke 1): alle Blöcke, die direkt auf der Wasserlinie liegen. */
const floorBlocks = ERLEBNIS_BLOCKS.filter((b) => Math.abs(b.center[1] + 0.5) < 1e-9 && b.size[1] === 1);
const solidBlocks = ERLEBNIS_BLOCKS.filter((b) => !floorBlocks.includes(b));

describe('Erlebnisstreifen: Leveldaten', () => {
  it('Kennungen sind eindeutig, Maße endlich und positiv', () => {
    const ids = ERLEBNIS_BLOCKS.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const b of ERLEBNIS_BLOCKS) {
      expect(b.size.every((v) => Number.isFinite(v) && v > 0)).toBe(true);
      expect(b.center.every((v) => Number.isFinite(v))).toBe(true);
    }
    const sensorIds = [...ERLEBNIS_SENSORS.map((s) => s.id), ...ERLEBNIS_PLATFORMS.map((p) => p.id)];
    expect(new Set(sensorIds).size).toBe(sensorIds.length);
    expect(buildErlebnisColliders()).toHaveLength(ERLEBNIS_BLOCKS.length);
    expect(ERLEBNIS_LABELS.length).toBeGreaterThanOrEqual(6);
  });

  it('Bodenplatten überlappen sich nicht und decken den ganzen Streifen ab', () => {
    const prints = floorBlocks.map(footprint);
    for (let i = 0; i < prints.length; i += 1) {
      for (let j = i + 1; j < prints.length; j += 1) {
        expect(overlapArea(prints[i]!, prints[j]!), `${floorBlocks[i]!.id} / ${floorBlocks[j]!.id}`).toBeLessThan(1e-9);
      }
    }
    const zone = (ERLEBNIS_ZONE.x1 - ERLEBNIS_ZONE.x0) * (ERLEBNIS_ZONE.z1 - ERLEBNIS_ZONE.z0);
    const covered = prints.reduce((sum, p) => sum + (p.x1 - p.x0) * (p.z1 - p.z0), 0);
    expect(covered).toBeCloseTo(zone, 6);
  });

  it('die Streifen-Aufteilung zieht Löcher sauber ab', () => {
    const parts = subtractRect({ x0: 0, x1: 10, z0: 0, z1: 10 }, { x0: 3, x1: 5, z0: 4, z1: 6 });
    expect(parts.reduce((s, p) => s + (p.x1 - p.x0) * (p.z1 - p.z0), 0)).toBeCloseTo(96, 9);
    expect(subtractRect({ x0: 0, x1: 1, z0: 0, z1: 1 }, { x0: 5, x1: 6, z0: 5, z1: 6 })).toHaveLength(1);
  });

  it('der Streifen enthält Eis, Band in beide Richtungen, Kissen, Aufwind, Leiter, Kante und Wandsprung', () => {
    const surfaces = floorBlocks.map((b) => b.surface).filter(Boolean);
    expect(surfaces.some((s) => (s!.friction ?? 1) < 0.5)).toBe(true);
    expect(surfaces.some((s) => (s!.conveyor?.[1] ?? 0) > 0)).toBe(true);
    expect(surfaces.some((s) => (s!.conveyor?.[1] ?? 0) < 0)).toBe(true);
    expect(surfaces.some((s) => (s!.bounce ?? 0) > 0)).toBe(true);
    expect(ERLEBNIS_WIND_ZONES.every((z) => z.kind === 'wind' && z.wind && z.wind[1] > 24)).toBe(true);
    expect(ERLEBNIS_LADDER_ZONES.every((z) => z.kind === 'ladder' && z.normal)).toBe(true);
    // Kantentreppe: Stufen von 2,2 m Höhe aufeinander bis zum Turm.
    const tops = solidBlocks.map((b) => b.center[1] + b.size[1] / 2).sort((a, b) => a - b);
    expect(tops).toContain(ERLEBNIS_TOWER_HEIGHT);
    expect(tops.some((t) => Math.abs(t - 2.2) < 1e-9)).toBe(true);
    expect(tops.some((t) => Math.abs(t - 4.4) < 1e-9)).toBe(true);
    // Wandsprung-Schacht: zwei parallele Wände im Abstand 2,5 m.
    const links = ERLEBNIS_BLOCKS.find((b) => b.id === 'erl-schacht-links')!;
    const rechts = ERLEBNIS_BLOCKS.find((b) => b.id === 'erl-schacht-rechts')!;
    expect(footprint(rechts).z0 - footprint(links).z1).toBeCloseTo(2.5, 9);
    // Der Mehlkahn pendelt in Dachhöhe zwischen Mühlendach und zweiter Kantenstufe (Oberkante höchstens 0,1 m daneben).
    const kahn = ERLEBNIS_PLATFORMS[0]!;
    expect(Math.abs(kahn.start[1] + kahn.size[1] / 2 - ERLEBNIS_MILL_HEIGHT)).toBeLessThan(0.1);
    expect(kahn.start[1] + kahn.size[1] / 2).toBeGreaterThanOrEqual(ERLEBNIS_MILL_HEIGHT);
    expect(kahn.start[1]).toBe(kahn.end[1]);
    const mill = ERLEBNIS_BLOCKS.find((b) => b.id === 'erl-muehle')!;
    const stufe2 = ERLEBNIS_BLOCKS.find((b) => b.id === 'erl-stufe-2')!;
    expect(kahn.start[2] - kahn.size[2] / 2).toBeCloseTo(footprint(mill).z1, 9);
    expect(kahn.end[2] + kahn.size[2] / 2).toBeCloseTo(footprint(stufe2).z0, 9);
    expect(Math.abs(kahn.end[1] + kahn.size[1] / 2 - (stufe2.center[1] + stufe2.size[1] / 2))).toBeLessThan(0.15);
  });

  it('kein Block des Streifens liegt im Bauraster, auch nicht bei Stadtstufe 4', () => {
    for (const b of ERLEBNIS_BLOCKS) expect(blockTouchesBuildGrid(b), b.id).toBe(false);
    for (const s of ERLEBNIS_SENSORS) {
      if (s.id === 'cp-dorfplatz') continue; // der Dorfplatz-Haltepunkt liegt absichtlich auf der Insel (Rücksprung dorthin)
      const f = footprint({ center: s.position, size: [s.half[0] * 2, 1, s.half[2] * 2] });
      expect(f.z0, s.id).toBeGreaterThanOrEqual(BUILD_GRID_HALF_SPAN);
    }
    expect(ERLEBNIS_ZONE.z0).toBeGreaterThan(BUILD_GRID_HALF_SPAN);
    // Das Raster endet bei z = 16: das südlichste Feld der Reihe 15 reicht genau bis dorthin.
    expect(buildAreaForStage(4)).toBe(ISLAND_GRID_SIZE);
    const [, lastRow] = worldToGridCell(0, 15.9);
    expect(lastRow).toBe(ISLAND_GRID_SIZE - 1);
    const spec = BREZEL3D_CATALOG[0]!;
    for (const stage of [0, 1, 2, 3, 4]) {
      const area = buildAreaForStage(stage);
      // Nur Felder innerhalb des offenen Quadrats sind bebaubar, und das liegt immer vor dem Streifen.
      expect(insideBuildArea(ISLAND_GRID_SIZE - 1, ISLAND_GRID_SIZE - 1, 1, 1, area)).toBe(area === ISLAND_GRID_SIZE);
      const lastBuildableRow = Math.floor((ISLAND_GRID_SIZE - area) / 2) + area - 1;
      const worldZ = (lastBuildableRow + 1 - ISLAND_GRID_SIZE / 2) * 2;
      expect(worldZ).toBeLessThanOrEqual(BUILD_GRID_HALF_SPAN);
    }
    // Bauen außerhalb des Rasters bleibt abgelehnt; innerhalb unverändert möglich.
    expect(canPlaceBuilding([], spec.id, 0, ISLAND_GRID_SIZE, 0).ok).toBe(false);
    expect(canPlaceBuilding([], spec.id, 0, 0, 0).ok).toBe(true);
    expect(createStarterVillage().items.length).toBeGreaterThan(0);
  });

  it('Netz-Grenzen decken den Streifen ab, und die einfache Simulation setzt dort nicht zurück', () => {
    expect(BREZEL3D_WORLD_BOUNDS.maxZ).toBeGreaterThanOrEqual(ERLEBNIS_ZONE.z1);
    expect(BREZEL3D_WORLD_BOUNDS.minX).toBeLessThanOrEqual(ERLEBNIS_ZONE.x0);
    expect(isPlayableGround(0, 25)).toBe(true);
    expect(isPlayableGround(0, 40)).toBe(false);
    expect(isPlayableGround(30, 0)).toBe(false);
    expect(isOnErlebnisStrip(0, 25)).toBe(true);
    expect(isOnErlebnisStrip(0, 10)).toBe(false);
    expect(findSafePlayerSpot([], [3, 0.1, 28])).toEqual([3, 0.1, 28]);

    let state = worldModule.setup(1, { mode: 'kreativ', camera: 'third' }, 'erlebnis');
    state = { ...state, players: state.players.map((p) => ({ ...p, motion: { ...p.motion, pos: [0, 0.2, 22] as [number, number, number] } })) };
    for (let i = 0; i < 60; i += 1) {
      const inputs = new Map<string, WorldInput>([['p0', { ...emptyWorldInput(), move: [0, -1] }]]);
      state = worldModule.step(state, inputs, 1 / 60).state;
    }
    // Rückwärts (nach +z, tiefer in den Streifen): bleibt dort und fällt nicht durch den Boden.
    const pos = state.players[0]!.motion.pos;
    expect(pos[2]).toBeGreaterThan(20);
    expect(pos[1]).toBeGreaterThan(-0.5);
  });
});

describe('Erlebnisstreifen: Serverzeit', () => {
  it('der Flügelwinkel hängt nur von der gemeinsamen Zeit ab und ist periodisch', () => {
    const t = 123_456;
    expect(millSailAngle(t)).toBe(millSailAngle(t));
    expect(millSailAngle(t)).toBeCloseTo(millSailAngle(t + ERLEBNIS_SAIL_PERIOD_MS), 9);
    expect(millSailAngle(0)).toBe(0);
    expect(millSailAngle(ERLEBNIS_SAIL_PERIOD_MS / 4)).toBeCloseTo(Math.PI / 2, 9);
    for (const x of [0, 1, 5_000, 99_999]) {
      expect(millSailAngle(x)).toBeGreaterThanOrEqual(0);
      expect(millSailAngle(x)).toBeLessThan(Math.PI * 2);
    }
  });
});

describe('Mutschel-Lieferlauf: Strecke und Zeitnahme', () => {
  it('der Server kennt den Lieferlauf (#1824): gleiche Haltepunkte, Mindestzeit nie über der Strecke bei Höchsttempo', () => {
    const rule = SPEEDRUN_LEVELS[LIEFERLAUF_LEVEL_ID];
    expect(rule).toBeDefined();
    expect(rule!.profile).toBe('precise');
    expect([...rule!.checkpoints]).toEqual([...LIEFERLAUF_CHECKPOINTS]);
    expect(rule!.maxSkip ?? 0).toBe(LIEFERLAUF_CONFIG.maxSkip ?? 0);
    let meters = 0;
    let at: readonly number[] = LIEFERLAUF_START;
    for (const stop of LIEFERLAUF_STOPS) {
      meters += Math.hypot(stop.position[0] - at[0]!, stop.position[2] - at[2]!);
      at = stop.position;
    }
    expect(rule!.minMs).toBeLessThanOrEqual(((meters - 3) / DEFAULT_WORLD_MOVEMENT_LIMITS.maxHorizontalSpeed) * 1000);
    expect(rule!.fastMs).toBeGreaterThan(rule!.minMs);
  });

  it('Haltepunkte stehen in Streckenreihenfolge, das Ziel kommt zuletzt', () => {
    expect(LIEFERLAUF_STOPS.map((s) => s.kind)).toEqual(['checkpoint', 'checkpoint', 'checkpoint', 'goal']);
    expect(LIEFERLAUF_CHECKPOINTS).toEqual(['cp-liefer-teich', 'cp-liefer-backstube', 'cp-liefer-muehle']);
    expect(LIEFERLAUF_CONFIG.checkpoints).toEqual(LIEFERLAUF_CHECKPOINTS);
    expect(LIEFERLAUF_LEVEL_ID).toBe('brezelbach-3d-lieferlauf');
    // Alle Sensoren sind echte Sensoren des Streifens.
    for (const stop of LIEFERLAUF_STOPS) expect(ERLEBNIS_SENSORS.some((s) => s.id === stop.id && s.kind === stop.kind)).toBe(true);
    // Start am Rastplatz, vor dem ersten Haltepunkt, innerhalb des Rast-Sensors.
    const rast = ERLEBNIS_SENSORS.find((s) => s.id === 'cp-rast')!;
    expect(Math.abs(LIEFERLAUF_START[0] - rast.position[0])).toBeLessThan(rast.half[0]);
    expect(Math.abs(LIEFERLAUF_START[2] - rast.position[2])).toBeLessThan(rast.half[2]);
    expect(LIEFERLAUF_STOPS[0]!.position[2]).toBeGreaterThan(LIEFERLAUF_START[2]);
  });

  it('jeder Haltepunkt steht über Boden, auf dem man stehen kann, und im Streifen', () => {
    for (const stop of LIEFERLAUF_STOPS) {
      expect(isOnErlebnisStrip(stop.position[0], stop.position[2]), stop.id).toBe(true);
      const under = ERLEBNIS_BLOCKS.filter((b) => {
        const f = footprint(b);
        return stop.position[0] >= f.x0 && stop.position[0] <= f.x1 && stop.position[2] >= f.z0 && stop.position[2] <= f.z1;
      });
      const top = Math.max(...under.map((b) => b.center[1] + b.size[1] / 2));
      expect(stop.position[1] - top, stop.id).toBeGreaterThan(0);
      expect(stop.position[1] - top, stop.id).toBeLessThan(1);
    }
  });

  const step = (run: ReturnType<typeof createRun>, events: { sensorId: string; kind: string; action?: string }[], move = 1) =>
    stepRun(run, LIEFERLAUF_CONFIG, { input: { moveX: move, moveZ: 0, jumpPressed: false, actionPressed: false }, pos: [0, 0, 20], events });

  it('Haltepunkte zählen nur in der Reihenfolge, das Ziel erst nach allen', () => {
    let run = createRun(LIEFERLAUF_START);
    // Falsche Reihenfolge: der zweite Punkt vor dem ersten zählt nicht.
    run = step(run, [{ sensorId: 'cp-liefer-backstube', kind: 'checkpoint', action: 'checkpoint' }]);
    expect(run.reached).toBe(-1);
    // Ziel zu früh: blockiert, Uhr läuft weiter.
    run = step(run, [{ sensorId: 'goal-liefer', kind: 'goal' }]);
    expect(run.phase).toBe('running');
    expect(run.goalBlocked).toBe(true);
    for (const id of LIEFERLAUF_CHECKPOINTS) run = step(run, [{ sensorId: id, kind: 'checkpoint', action: 'checkpoint' }]);
    expect(run.reached).toBe(LIEFERLAUF_CHECKPOINTS.length - 1);
    run = step(run, [{ sensorId: 'goal-liefer', kind: 'goal' }]);
    expect(run.phase).toBe('finished');
    expect(runMs(run)).toBeGreaterThan(0);
  });

  it('Rücksprung zählt mit und stoppt die Uhr nicht; ohne Eingabe läuft sie nicht an', () => {
    let run = createRun(LIEFERLAUF_START);
    run = stepRun(run, LIEFERLAUF_CONFIG, { input: { moveX: 0, moveZ: 0, jumpPressed: false, actionPressed: false }, pos: [...LIEFERLAUF_START] });
    expect(run.phase).toBe('ready');
    expect(run.steps).toBe(0);
    run = step(run, [{ sensorId: 'haz', kind: 'hazard', action: 'respawn' }]);
    expect(run.phase).toBe('running');
    expect(run.respawns).toBe(1);
  });

  it('Bestzeit: neue Bestzeit bei fehlendem Eintrag oder kürzerer Zeit, Speicherformat prüft sich selbst', () => {
    expect(isNewBest(50_000, null)).toBe(true);
    expect(isNewBest(50_000, { ms: 60_000 })).toBe(true);
    expect(isNewBest(60_000, { ms: 60_000 })).toBe(false);
    expect(isNewBest(70_000, { ms: 60_000 })).toBe(false);
    expect(runStorageKey(LIEFERLAUF_LEVEL_ID)).toBe('brett-und-blatt:lauf:brezelbach-3d-lieferlauf');
    expect(parseStoredRun('kaputt')).toBeNull();
    expect(parseStoredRun(JSON.stringify({ v: 1, ms: 61_230, at: 1, replay: 'r', ghost: 'g', respawns: 0 }))?.ms).toBe(61_230);
    expect(formatRunTime(61_230)).toBe('1:01.23');
  });
});

describe('Erlebnisstreifen in Rapier', () => {
  const base: CharacterMoveInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, sprintHeld: false, actionPressed: false, climbAxis: 0 };

  async function make(spawn: [number, number, number]) {
    return WorldPhysicsSimulation.create({
      spawn,
      colliders: buildErlebnisColliders(),
      platforms: ERLEBNIS_PLATFORMS,
      sensors: [{ id: 'b3d-water-hazard', kind: 'hazard', position: [0, -3.5, 0], half: [45, 1.5, 45] }, ...ERLEBNIS_SENSORS],
      profile: 'precise',
    });
  }

  it('der Rastplatz trägt die Figur und löst den Rast-Haltepunkt aus', async () => {
    const sim = await make([...LIEFERLAUF_START]);
    const events: WorldSensorEvent[] = [];
    let last = sim.getState();
    for (let i = 0; i < 40; i += 1) {
      const res = sim.step(base, 1 / 60);
      events.push(...res.events);
      last = res.state;
    }
    expect(last.grounded).toBe(true);
    expect(Math.abs(last.pos[1])).toBeLessThan(0.1);
    expect(events.some((e) => e.sensorId === 'cp-rast' && e.action === 'checkpoint')).toBe(true);
    sim.dispose();
  });

  it('Eis hat einen viel längeren Auslauf als die Wiese', async () => {
    const auslauf = async (spawn: [number, number, number]) => {
      const sim = await make(spawn);
      let x = 0;
      for (let i = 0; i < 40; i += 1) x = sim.step({ ...base, moveX: 1 }, 1 / 60).state.pos[0];
      const losgelassen = x;
      for (let i = 0; i < 120; i += 1) x = sim.step(base, 1 / 60).state.pos[0];
      sim.dispose();
      return x - losgelassen;
    };
    const eis = await auslauf([-12.8, 0.08, 25]);
    const wiese = await auslauf([-12.8, 0.08, 18.6]);
    expect(wiese).toBeLessThan(0.6);
    expect(eis).toBeGreaterThan(wiese * 3);
  });

  it('das Bäckerei-Band trägt die Figur, das Rückband zurück, das Teigkissen wirft nach oben', async () => {
    const treiben = async (spawn: [number, number, number]) => {
      const sim = await make(spawn);
      let z = spawn[2];
      for (let i = 0; i < 60; i += 1) z = sim.step(base, 1 / 60).state.pos[2];
      sim.dispose();
      return z - spawn[2];
    };
    expect(await treiben([-2.25, 0.08, 22])).toBeGreaterThan(2);
    expect(await treiben([1.75, 0.08, 30])).toBeLessThan(-2);

    const sim = await make([-2.25, 2.5, 30.5]);
    let peakAfterLanding = 0;
    let landed = false;
    for (let i = 0; i < 150; i += 1) {
      const st = sim.step(base, 1 / 60).state;
      if (st.pos[1] < 0.3) landed = true;
      if (landed) peakAfterLanding = Math.max(peakAfterLanding, st.pos[1]);
    }
    sim.dispose();
    expect(landed).toBe(true);
    expect(peakAfterLanding).toBeGreaterThan(2.5);
  });

  it('der Aufwind trägt von selbst auf die Dachterrasse der Mühle', async () => {
    const sim = await make([6, 0.08, 23]);
    let maxY = 0;
    let last = sim.getState();
    for (let i = 0; i < 200; i += 1) {
      last = sim.step({ ...base, moveX: 1 }, 1 / 60).state;
      maxY = Math.max(maxY, last.pos[1]);
    }
    sim.dispose();
    expect(maxY).toBeGreaterThan(ERLEBNIS_MILL_HEIGHT - 0.2);
    expect(maxY).toBeLessThan(ERLEBNIS_MILL_HEIGHT + 3);
  });

  it('der Mehlkahn fährt nach der gemeinsamen Zeit und trägt die Figur vom Mühlendach zur Turmstufe', async () => {
    const kahn = ERLEBNIS_PLATFORMS[0]!;
    const sim = await make([9, ERLEBNIS_MILL_HEIGHT + 0.1, 24]);
    let maxZ = 24;
    const bei: number[] = [];
    for (let i = 0; i < 60 * 10; i += 1) {
      // Läuft am Anfang auf den wartenden Kahn, bleibt dann stehen und fährt mit.
      const res = sim.step({ ...base, moveZ: i < 50 ? 1 : 0 }, 1 / 60, [], i / 60);
      maxZ = Math.max(maxZ, res.state.pos[2]);
      if (i % 60 === 0) bei.push(res.platformPositions.get(kahn.id)![2]);
    }
    sim.dispose();
    // Der Kahn war auf beiden Seiten, und die Figur ist mit gefahren (weit über die Dachkante hinaus, in die Lücke zum Turm).
    expect(Math.min(...bei)).toBeCloseTo(kahn.start[2], 1);
    expect(Math.max(...bei)).toBeCloseTo(kahn.end[2], 1);
    expect(maxZ).toBeGreaterThan(27.5);
  });

  it('die Serverzeit bestimmt die Lage des Kahns: gleiche Zeit, gleiche Stelle', async () => {
    const kahn = ERLEBNIS_PLATFORMS[0]!;
    const stelle = async (t: number) => {
      const sim = await make([0, 0.08, 18.6]);
      const res = sim.step(base, 1 / 60, [], t);
      sim.dispose();
      return res.platformPositions.get(kahn.id)![2];
    };
    expect(await stelle(3.3)).toBeCloseTo(await stelle(3.3), 9);
    expect(await stelle(3.3)).not.toBeCloseTo(await stelle(5.3), 3);
  });

  it('die Kantentreppe führt mit Sprüngen und Kanten-Greifen bis auf den Turm', async () => {
    const sim = await make([13.5, 0.08, 31.5]);
    let maxY = 0;
    for (let i = 0; i < 400; i += 1) {
      const jump = i % 45 === 0;
      const st = sim.step({ ...base, moveX: -1, jumpPressed: jump, jumpHeld: jump || i % 45 < 20 }, 1 / 60).state;
      maxY = Math.max(maxY, st.pos[1]);
    }
    sim.dispose();
    expect(maxY).toBeGreaterThan(ERLEBNIS_TOWER_HEIGHT - 0.2);
  });

  it('die Leiter bringt die Figur auf den Turm', async () => {
    const sim = await make([2, 0.08, 31.5]);
    let last = sim.getState();
    for (let i = 0; i < 300; i += 1) last = sim.step({ ...base, moveX: i < 60 ? 1 : 0, climbAxis: 1 }, 1 / 60).state;
    sim.dispose();
    expect(last.grounded).toBe(true);
    expect(last.pos[1]).toBeGreaterThan(ERLEBNIS_TOWER_HEIGHT - 0.2);
  });

  it('der Wandsprung-Schacht steigt über mehrere Sprünge bis zum Wandrand', async () => {
    const sim = await make([-9, 0.05, 32.15]);
    let letzteNormaleZ = -1;
    let maxY = 0;
    for (let i = 0; i < 260; i += 1) {
      const st = sim.getState();
      const w = st.wall;
      const imKontakt = !st.grounded && !!w && w.coyoteMs > 0 && !w.noJump && w.lockMs === 0;
      if (w && w.coyoteMs > 0) letzteNormaleZ = Math.sign(w.normal[2]) || letzteNormaleZ;
      const moveZ = st.grounded ? -1 : -letzteNormaleZ;
      const press = st.grounded ? i === 5 : imKontakt;
      maxY = Math.max(maxY, sim.step({ ...base, moveZ, jumpHeld: true, jumpPressed: press }, 1 / 60).state.pos[1]);
    }
    sim.dispose();
    expect(maxY).toBeGreaterThan(4.5);
  });

  it('der ganze Lieferlauf lässt sich über die Sensoren der Reihe nach abschließen', async () => {
    const sim = await make([...LIEFERLAUF_START]);
    let run = createRun(LIEFERLAUF_START);
    const feed = (events: readonly WorldSensorEvent[], pos: readonly [number, number, number]) => {
      run = stepRun(run, LIEFERLAUF_CONFIG, { input: { moveX: 1, moveZ: 0, jumpPressed: false, actionPressed: false }, pos, events });
    };
    for (const stop of LIEFERLAUF_STOPS) {
      sim.teleport([stop.position[0], stop.position[1], stop.position[2]]);
      const events: WorldSensorEvent[] = [];
      let pos: readonly [number, number, number] = stop.position;
      for (let i = 0; i < 4; i += 1) {
        const res = sim.step(base, 1 / 60);
        events.push(...res.events);
        pos = res.state.pos;
      }
      expect(events.some((e) => e.sensorId === stop.id), stop.id).toBe(true);
      feed(events, pos);
    }
    sim.dispose();
    expect(run.phase).toBe('finished');
    expect(run.reached).toBe(LIEFERLAUF_CHECKPOINTS.length - 1);
    expect(run.respawns).toBe(0);
  });

  it('Wer vom Rand fällt, springt zum letzten Haltepunkt zurück (kein Schaden)', async () => {
    const sim = await make([0, 0.08, 18.6]);
    for (let i = 0; i < 10; i += 1) sim.step(base, 1 / 60);
    sim.teleport([0, 0.5, 40]);
    let respawned = false;
    let last = sim.getState();
    for (let i = 0; i < 180 && !respawned; i += 1) {
      const res = sim.step(base, 1 / 60);
      last = res.state;
      respawned = res.events.some((e) => e.action === 'respawn');
    }
    sim.dispose();
    expect(respawned).toBe(true);
    expect(Math.abs(last.pos[0])).toBeLessThan(3);
    expect(last.pos[2]).toBeLessThan(21);
  });
});

describe('Hilfe und Steckbrief', () => {
  it('howToPlay erwähnt Hecht, Mutschelwiese und Lieferlauf', () => {
    const text = meta.howToPlay.join(' ');
    expect(text).toContain('Hecht');
    expect(text).toContain('Mutschelwiese');
    expect(text).toContain('Lieferlauf');
  });
});
