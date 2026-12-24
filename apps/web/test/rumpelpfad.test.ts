import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP, type CharacterMoveInput } from '@brett-und-blatt/physik3d/character';
import { sampleMovingPlatform } from '@brett-und-blatt/physik3d/light';
import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import type { PushNeighbor } from '@brett-und-blatt/physik3d/push';
import { describe, expect, it } from 'vitest';
import { CONSOLE_TABS, ROUTES_WITHOUT_PLACE } from '../src/console/consoleTabs';
import {
  COUNTDOWN_MS,
  DECK_HEIGHT,
  DECK_X0,
  PLATFORM_GAP,
  PLATFORM_GAP_X0,
  RACE_MS,
  RESULTS_MS,
  ROUND_MS,
  RUMPEL_BALL_ROADS,
  RUMPEL_BLOCKS,
  RUMPEL_CHECKPOINTS,
  RUMPEL_END_X,
  RUMPEL_GATE_X,
  RUMPEL_GOAL_X,
  RUMPEL_HALF_WIDTH,
  RUMPEL_HILLS,
  RUMPEL_MAX_PLAYERS,
  RUMPEL_PISTONS,
  RUMPEL_PLATFORMS,
  RUMPEL_RAMPS,
  RUMPEL_SECTIONS,
  RUMPEL_SENSORS,
  RUMPEL_SWEEPERS,
  RUMPEL_TILES,
  RUMPEL_WATER_Y,
  TILE_COLS,
  TILE_ROWS,
  addFinish,
  applyRumpelEvent,
  buildRumpelRampTrimesh,
  buildRumpelStaticColliders,
  courseHeightAt,
  createBoard,
  crowdPose,
  goneTileIds,
  isValidRumpelEvent,
  isValidRumpelSnapshot,
  mergeRumpelSnapshot,
  pistonDirection,
  pistonHit,
  pistonZ,
  placeOf,
  roundAt,
  sectionAt,
  slotIndexFor,
  startSlot,
  surfaceAt,
  sweeperAngle,
  sweeperHit,
  tileState,
} from '../src/console/rumpelpfad/rumpelCourse';
import { RUMPEL_DECOR, landHeight } from '../src/console/rumpelpfad/rumpelLandschaft';
import { parseRoute, paths } from '../src/lib/router';

/*
 * Prüft das Hindernisrennen „Rumpelpfad“: Leveldaten, Zeitfunktionen der Hindernisse, Rundenablauf, 64 Startplätze
 * und das Verhalten wichtiger Stellen in der echten Rapier-Simulation.
 */

async function sim(spawn: [number, number, number]) {
  return WorldPhysicsSimulation.create({
    spawn,
    colliders: buildRumpelStaticColliders(),
    platforms: RUMPEL_PLATFORMS,
    sensors: RUMPEL_SENSORS,
  });
}

const FORWARD: CharacterMoveInput = { moveX: 1, moveZ: 0, jumpHeld: false, jumpPressed: false, sprintHeld: false };
const IDLE: CharacterMoveInput = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false, sprintHeld: false };

describe('Rumpelpfad: Leveldaten', () => {
  it('hat Kennungen, die nirgends doppelt vorkommen', () => {
    const ids = [
      ...RUMPEL_BLOCKS.map((b) => b.id),
      ...RUMPEL_TILES.map((t) => t.id),
      ...RUMPEL_RAMPS.map((r) => r.id),
      ...RUMPEL_SENSORS.map((s) => s.id),
      ...RUMPEL_SWEEPERS.map((s) => s.id),
      ...RUMPEL_PISTONS.map((p) => p.id),
      ...RUMPEL_PLATFORMS.map((p) => p.id),
    ];
    const colliderIds = buildRumpelStaticColliders().map((c) => c.id);
    expect(new Set(colliderIds).size).toBe(colliderIds.length);
    expect(ids.filter((id) => colliderIds.includes(id)).length).toBeGreaterThan(0);
    expect(new Set([...RUMPEL_SENSORS.map((s) => s.id)]).size).toBe(RUMPEL_SENSORS.length);
  });

  it('bietet viele verschiedene Hindernisarten', () => {
    expect(RUMPEL_SWEEPERS.length).toBeGreaterThanOrEqual(7);
    expect(RUMPEL_PISTONS.length).toBe(3);
    expect(RUMPEL_TILES).toHaveLength(TILE_ROWS * TILE_COLS);
    expect(RUMPEL_PLATFORMS).toHaveLength(3);
    expect(RUMPEL_RAMPS.some((r) => r.surface?.friction !== undefined)).toBe(true);
    expect(RUMPEL_BLOCKS.some((b) => b.surface?.conveyor)).toBe(true);
    expect(RUMPEL_BLOCKS.some((b) => b.surface?.bounce)).toBe(true);
    expect(RUMPEL_SENSORS.some((s) => s.kind === 'wind')).toBe(true);
    expect(RUMPEL_SENSORS.filter((s) => s.kind === 'checkpoint').length).toBeGreaterThanOrEqual(8);
    expect(RUMPEL_SENSORS.filter((s) => s.kind === 'goal')).toHaveLength(1);
    expect(RUMPEL_GOAL_X).toBeLessThan(RUMPEL_END_X);
    expect(RUMPEL_BALL_ROADS.map((r) => r.id)).toEqual(['kugelberg', 'kugelrinne']);
    expect(RUMPEL_RAMPS).toHaveLength(2);
    for (const ramp of RUMPEL_RAMPS) {
      const mesh = buildRumpelRampTrimesh(ramp);
      expect(mesh.vertices.length).toBe(24);
      expect(mesh.indices.length).toBe(36);
    }
  });

  it('der Weg hat keine Lücken und keine Stufen, nur Bröckelfeld und Plattformen liegen über der Leere', () => {
    let last = courseHeightAt(-15.9);
    for (let x = -15.8; x < RUMPEL_END_X; x += 0.1) {
      const y = courseHeightAt(x);
      expect(Math.abs(y - last), `Stufe bei x=${x.toFixed(1)}`).toBeLessThan(0.2);
      last = y;
      if (x < PLATFORM_GAP_X0 || x > PLATFORM_GAP_X0 + PLATFORM_GAP) expect(surfaceAt(x), `Lücke bei x=${x.toFixed(1)}`).not.toBeNull();
    }
    expect(surfaceAt(PLATFORM_GAP_X0 + PLATFORM_GAP / 2)).toBeNull();
    expect(surfaceAt(10, RUMPEL_HALF_WIDTH + 1)).toBeNull();
    // Es geht wirklich bergauf und bergab.
    expect(courseHeightAt(DECK_X0 + 5)).toBe(DECK_HEIGHT);
    expect(Math.max(...RUMPEL_HILLS.map((h) => h.at(h.x1, 0)))).toBeGreaterThan(8);
  });

  it('nach gut 60 m kommt spätestens ein Rastplatz, und jeder Abschnitt hat einen eigenen Namen', () => {
    const xs = RUMPEL_CHECKPOINTS.map((c) => c.position[0]);
    for (let i = 1; i < xs.length; i += 1) {
      expect(xs[i]!).toBeGreaterThan(xs[i - 1]!);
      expect(xs[i]! - xs[i - 1]!).toBeLessThan(65);
    }
    for (const c of RUMPEL_CHECKPOINTS) expect(surfaceAt(c.position[0]), c.id).not.toBeNull();
    expect(new Set(RUMPEL_SECTIONS.map((s) => s.name)).size).toBe(RUMPEL_SECTIONS.length);
    expect(RUMPEL_SECTIONS.length).toBeGreaterThanOrEqual(10);
    expect(sectionAt(RUMPEL_BALL_ROADS[0]!.x0 + 5).name).toBe('Kugelberg');
  });

  it('Kenney-Zierde: jedes Modell steht im Manifest und nichts davon im Weg', () => {
    expect(RUMPEL_DECOR.length).toBeGreaterThan(100);
    for (const p of RUMPEL_DECOR) {
      expect(hasKenneyModel(p), `${p.kit}/${p.model}`).toBe(true);
      if (p.model === 'flag-banner-long') continue;
      const box = placementBox(p);
      const beside = box.min[2] > RUMPEL_HALF_WIDTH + 0.5 || box.max[2] < -RUMPEL_HALF_WIDTH - 0.5 || box.max[0] < -17 || box.min[0] > RUMPEL_END_X + 1;
      expect(beside, `${p.model} bei ${p.pos.join('/')}`).toBe(true);
    }
    for (let x = -10; x < RUMPEL_END_X; x += 5) for (const z of [-10, 0, 10]) expect(landHeight(x, z)).toBeLessThan(RUMPEL_WATER_Y);
  });
});

describe('Rumpelpfad: Hindernisse nach Serverzeit', () => {
  it('Drehbalken drehen im Takt und zeigen zu gleicher Zeit auf jedem Gerät dieselbe Lage', () => {
    const sw = RUMPEL_SWEEPERS[0]!;
    expect(sweeperAngle(sw, 0)).toBeCloseTo(sweeperAngle(sw, sw.periodMs), 6);
    const quarter = sweeperAngle({ ...sw, offsetMs: 0, dir: 1 }, sw.periodMs / 4);
    expect(quarter).toBeCloseTo(Math.PI / 2, 5);
    const rev = sweeperAngle({ ...sw, offsetMs: 0, dir: -1 }, sw.periodMs / 4);
    expect(rev).toBeCloseTo(-Math.PI / 2, 5);
  });

  it('Drehbalken trifft niedrige Figuren, Springer und weit Entfernte nicht, Stoß in Drehrichtung', () => {
    const sw = { ...RUMPEL_SWEEPERS[0]!, offsetMs: 0, dir: 1 as const };
    // t = 0: Balken liegt entlang +X; Figur 3 m rechts der Säule steht auf dem Balken.
    const onBar = sweeperHit(sw, 0, [sw.x + 3, 0, 0]);
    expect(onBar).not.toBeNull();
    // Dreht mit dir = +1: Tangente (−sin a, cos a) = (0, 1)
    expect(onBar!.dir[0]).toBeCloseTo(0, 5);
    expect(onBar!.dir[1]).toBeCloseTo(1, 5);
    expect(sweeperHit(sw, 0, [sw.x + 3, sw.bottom + sw.height + 0.01, 0])).toBeNull();
    expect(sweeperHit(sw, 0, [sw.x + 3, 0, 3])).toBeNull();
    expect(sweeperHit(sw, 0, [sw.x + 10, 0, 0])).toBeNull();
    const back = sweeperHit({ ...sw, dir: -1 }, 0, [sw.x + 3, 0, 0]);
    expect(back!.dir[1]).toBeCloseTo(-1, 5);
  });

  it('Klopfer fahren quer, schieben in Fahrtrichtung und verfehlen Läufer auf der anderen Seite', () => {
    const p = RUMPEL_PISTONS[0]!;
    const t = p.periodMs / 4 - p.offsetMs; // Sinus am Maximum: Mitte bei z0 + Amplitude
    const z = pistonZ(p, t);
    expect(z).toBeCloseTo(p.z0 + p.amplitude, 4);
    expect(pistonHit(p, t, [p.x, p.y - 0.8, z])).not.toBeNull();
    expect(pistonHit(p, t, [p.x, p.y - 0.8, -z])).toBeNull();
    const tRise = -p.offsetMs; // Phase 0: fährt in +Z
    expect(pistonDirection(p, tRise)).toBe(1);
    expect(pistonDirection(p, tRise + p.periodMs / 2)).toBe(-1);
    expect(pistonHit(p, tRise, [p.x, p.y - 0.8, p.z0])!.dir).toEqual([0, 1]);
    expect(pistonHit(p, tRise, [p.x, p.y + 1.7, p.z0])).toBeNull();
  });

  it('Bröckelplatten: in jeder Reihe stehen immer mindestens drei von fünf, und sie warnen vor dem Verschwinden', () => {
    for (let t = 0; t < 12_000; t += 137) {
      const gone = new Set(goneTileIds(t));
      for (let r = 0; r < TILE_ROWS; r += 1) {
        const standing = RUMPEL_TILES.filter((tile) => tile.row === r && !gone.has(tile.id)).length;
        expect(standing).toBeGreaterThanOrEqual(3);
      }
    }
    const tile = RUMPEL_TILES[0]!;
    const seen = new Set<string>();
    for (let t = 0; t < tile.periodMs; t += 50) seen.add(tileState(tile, t));
    expect([...seen].sort()).toEqual(['gone', 'solid', 'warn']);
  });
});

describe('Rumpelpfad: Runden und Rangliste', () => {
  it('Phasen folgen aufeinander und wiederholen sich', () => {
    expect(roundAt(0)).toMatchObject({ round: 0, phase: 'countdown', raceMs: 0 });
    expect(roundAt(COUNTDOWN_MS - 1).phase).toBe('countdown');
    expect(roundAt(COUNTDOWN_MS)).toMatchObject({ phase: 'race', raceMs: 0 });
    expect(roundAt(COUNTDOWN_MS + 5000)).toMatchObject({ phase: 'race', raceMs: 5000, remainingMs: RACE_MS - 5000 });
    expect(roundAt(COUNTDOWN_MS + RACE_MS).phase).toBe('results');
    expect(roundAt(ROUND_MS - 1).remainingMs).toBe(1);
    expect(roundAt(ROUND_MS)).toMatchObject({ round: 1, phase: 'countdown' });
    expect(ROUND_MS).toBe(COUNTDOWN_MS + RACE_MS + RESULTS_MS);
    expect(roundAt(Number.NaN).round).toBe(0);
    expect(roundAt(10_000, 4_000).phaseMs).toBe(6_000);
  });

  it('Rangliste nimmt nur die erste gültige Zeit je Läufer und ordnet nach Zeit', () => {
    const board = createBoard(3);
    expect(addFinish(board, { by: 'a', ms: 40_000 })).toBe(true);
    expect(addFinish(board, { by: 'b', ms: 35_000 })).toBe(true);
    expect(addFinish(board, { by: 'a', ms: 1_000 })).toBe(false);
    expect(addFinish(board, { by: 'c', ms: -5 })).toBe(false);
    expect(addFinish(board, { by: 'd', ms: RACE_MS + 1 })).toBe(false);
    expect(board.finishes.map((f) => f.by)).toEqual(['b', 'a']);
    expect(placeOf(board, 'b')).toBe(1);
    expect(placeOf(board, 'a')).toBe(2);
    expect(placeOf(board, 'zz')).toBeNull();
  });

  it('Ereignisse und Stände werden geprüft; fremde Runden zählen nicht', () => {
    expect(isValidRumpelEvent({ type: 'finish', by: 'x', ms: 12_000, round: 2 })).toBe(true);
    expect(isValidRumpelEvent({ type: 'finish', by: '', ms: 12_000, round: 2 })).toBe(false);
    expect(isValidRumpelEvent({ type: 'finish', by: 'x', ms: -1, round: 2 })).toBe(false);
    expect(isValidRumpelEvent({ type: 'finish', by: 'x', ms: 1, round: 1.5 })).toBe(false);
    expect(isValidRumpelEvent({ type: 'other' })).toBe(false);
    const board = createBoard(2);
    expect(applyRumpelEvent(board, { type: 'finish', by: 'x', ms: 9000, round: 2 })).toBe(true);
    expect(applyRumpelEvent(board, { type: 'finish', by: 'y', ms: 9000, round: 1 })).toBe(false);
    const snap = { round: 2, finishes: [{ by: 'y', ms: 8000 }, { by: 'x', ms: 9000 }], rev: 3 };
    expect(isValidRumpelSnapshot(snap)).toBe(true);
    expect(isValidRumpelSnapshot({ ...snap, finishes: [{ by: 'y', ms: 'schnell' }] })).toBe(false);
    expect(isValidRumpelSnapshot({ ...snap, finishes: Array.from({ length: 200 }, (_, i) => ({ by: `p${i}`, ms: 1 })) })).toBe(false);
    expect(mergeRumpelSnapshot(board, snap)).toBe(true);
    expect(board.finishes.map((f) => f.by)).toEqual(['y', 'x']);
    expect(mergeRumpelSnapshot(board, { ...snap, round: 9 })).toBe(false);
  });
});

describe('Rumpelpfad: 64 Läufer', () => {
  it('64 Startplätze liegen links vom Gatter, ohne Überlappung und auf dem Boden', () => {
    const slots = Array.from({ length: RUMPEL_MAX_PLAYERS }, (_, i) => startSlot(i));
    let closest = Infinity;
    for (let i = 0; i < slots.length; i += 1) {
      const s = slots[i]!;
      expect(s[0]).toBeLessThan(RUMPEL_GATE_X - 0.8);
      expect(s[0]).toBeGreaterThan(-15.5);
      expect(Math.abs(s[2])).toBeLessThan(RUMPEL_HALF_WIDTH - 0.5);
      for (let j = i + 1; j < slots.length; j += 1) {
        closest = Math.min(closest, Math.hypot(s[0] - slots[j]![0], s[2] - slots[j]![2]));
      }
    }
    expect(closest).toBeGreaterThan(1.69);
    // Mehr als 64 teilen sich Plätze reihum, nie außerhalb.
    expect(startSlot(64)).toEqual(startSlot(0));
    expect(startSlot(-1)).toEqual(startSlot(63));
  });

  it('Platz ergibt sich aus der Rangfolge der Kennungen und ist für alle verschieden', () => {
    const ids = Array.from({ length: 64 }, (_, i) => `m${String(i).padStart(2, '0')}x`);
    const idx = ids.map((id) => slotIndexFor(ids, id));
    expect(new Set(idx).size).toBe(64);
    // Reihenfolge der Mitglieder spielt keine Rolle.
    expect(slotIndexFor([...ids].reverse(), ids[10]!)).toBe(idx[10]);
    expect(slotIndexFor([], null)).toBe(3);
  });

  it('Testgeister laufen vom Start ins Ziel und bleiben auf dem Weg', () => {
    for (let i = 0; i < RUMPEL_MAX_PLAYERS - 1; i += 1) {
      const start = crowdPose(i, 0);
      expect(start.pos).toEqual(startSlot(i));
      const mid = crowdPose(i, 20_000);
      expect(mid.pos[0]).toBeGreaterThan(start.pos[0]);
      expect(Math.abs(mid.pos[2])).toBeLessThanOrEqual(RUMPEL_HALF_WIDTH - 1);
      const end = crowdPose(i, RACE_MS);
      expect(end.pos[0]).toBeGreaterThan(DECK_X0);
      expect(end.pos[0]).toBeLessThan(RUMPEL_GOAL_X);
      expect(end.vel).toEqual([0, 0, 0]);
    }
  });

  it('Simulation bleibt mit 63 Nachbarn im Takt (Weichkollision, keine Fehler)', async () => {
    const s = await sim([...startSlot(10)]);
    const neighbors: PushNeighbor[] = Array.from({ length: 63 }, (_, i) => {
      const p = startSlot(i >= 10 ? i + 1 : i);
      return { id: `n${i}`, pos: [p[0], p[1], p[2]] as const, vel: [0, 0, 0] as const };
    });
    const begin = performance.now();
    for (let i = 0; i < 120; i += 1) s.step(IDLE, FIXED_STEP, neighbors);
    const perStep = (performance.now() - begin) / 120;
    expect(Number.isFinite(s.getState().pos[0])).toBe(true);
    expect(perStep).toBeLessThan(20);
  });
});

describe('Rumpelpfad: Stellen in der Simulation', () => {
  it('Gatter hält zurück, solange es zu ist, und gibt den Weg frei, sobald es offen ist', async () => {
    const closed = await sim([...startSlot(0)]);
    for (let i = 0; i < 300; i += 1) closed.step(FORWARD, FIXED_STEP);
    expect(closed.getState().pos[0]).toBeLessThan(RUMPEL_GATE_X);

    const open = await sim([...startSlot(0)]);
    open.setColliderEnabled('gate-start', false);
    for (let i = 0; i < 300; i += 1) open.step(FORWARD, FIXED_STEP);
    expect(open.getState().pos[0]).toBeGreaterThan(RUMPEL_GATE_X + 8);
  });

  it('Eine Bröckelplatte trägt, solange sie steht, und fällt zum Rastplatz zurück, wenn sie fehlt', async () => {
    const tile = RUMPEL_TILES.find((t) => t.row === 1 && t.id.endsWith('-2'))!;
    const standing = await sim([tile.center[0], 0.3, tile.center[2]]);
    for (let i = 0; i < 90; i += 1) standing.step(IDLE, FIXED_STEP);
    expect(standing.getState().grounded).toBe(true);
    expect(standing.getState().pos[1]).toBeGreaterThan(-0.1);

    const gone = await sim([tile.center[0], 0.3, tile.center[2]]);
    gone.setColliderEnabled(tile.id, false);
    let respawned = false;
    for (let i = 0; i < 240 && !respawned; i += 1) {
      const res = gone.step(IDLE, FIXED_STEP);
      respawned = res.events.some((e) => e.kind === 'hazard' || e.action === 'respawn');
    }
    expect(respawned).toBe(true);
  });

  it('Das Rückwärtsband trägt eine stehende Figur zurück', async () => {
    const band = RUMPEL_BLOCKS.find((b) => b.id === 'band')!;
    const s = await sim([band.center[0] + 2, courseHeightAt(band.center[0]) + 0.08, 0]);
    const x0 = s.getState().pos[0];
    for (let i = 0; i < 90; i += 1) s.step(IDLE, FIXED_STEP);
    expect(s.getState().pos[0]).toBeLessThan(x0 - 1);
  });

  it('Der Absturz in die Leere endet am letzten Rastplatz', async () => {
    const s = await sim([RUMPEL_BLOCKS.find((b) => b.id === 'brk-in')!.center[0] + 1, 0.08, 0]);
    s.teleport([57, 3, 9.5]);
    let respawned = false;
    for (let i = 0; i < 300 && !respawned; i += 1) {
      respawned = s.step(IDLE, FIXED_STEP).events.some((e) => e.kind === 'hazard' || e.action === 'respawn');
    }
    expect(respawned).toBe(true);
  });
});

describe('Rumpelpfad: nicht zu umgehen (Meldung 23.12.2026)', () => {
  it('jeder Drehbalken und Klopfer erreicht beide Ränder des Wegs', () => {
    // Äußerste Stellen, an denen eine Figur noch steht (Körperradius 0,3 m).
    const edges = [-(RUMPEL_HALF_WIDTH - 0.3), RUMPEL_HALF_WIDTH - 0.3];
    for (const z of edges) {
      for (const sw of RUMPEL_SWEEPERS) {
        const hit = Array.from({ length: sw.periodMs / 20 }, (_, i) => i * 20).some((t) => sweeperHit(sw, t, [sw.x, sw.bottom, z]));
        expect(hit, `${sw.id} bei z=${z}`).toBe(true);
      }
      for (const p of RUMPEL_PISTONS) {
        const hit = Array.from({ length: p.periodMs / 20 }, (_, i) => i * 20).some((t) => pistonHit(p, t, [p.x, p.y - 0.8, z]));
        expect(hit, `${p.id} bei z=${z}`).toBe(true);
      }
    }
  });

  it('niemand springt auf die Geländer und läuft obendrüber vorbei', async () => {
    const rail = RUMPEL_BLOCKS.find((b) => b.id === 'klo-rail-r')!;
    const s = await sim([rail.center[0], courseHeightAt(rail.center[0]) + 0.08, RUMPEL_HALF_WIDTH - 1]);
    const towardRail: CharacterMoveInput = { ...IDLE, moveZ: 1, sprintHeld: true };
    let highest = 0;
    for (let i = 0; i < 360; i += 1) {
      const press = i % 20 === 0;
      s.step({ ...towardRail, jumpHeld: i % 20 < 14, jumpPressed: press, actionPressed: i % 45 === 10 }, FIXED_STEP);
      const pos = s.getState().pos;
      highest = Math.max(highest, pos[2]);
    }
    expect(highest).toBeLessThan(RUMPEL_HALF_WIDTH);
  });
});

describe('Rumpelpfad: Route', () => {
  it('liest #/rumpelpfad mit und ohne Raumcode', () => {
    expect(parseRoute('#/rumpelpfad')).toEqual({ name: 'obstacleRace' });
    expect(parseRoute(paths.obstacleRace)).toEqual({ name: 'obstacleRace' });
    const code = '🍎🍎🍎🍎';
    expect(parseRoute(paths.obstacleRaceRoom(code))).toEqual({ name: 'obstacleRace', code });
    expect(parseRoute(paths.obstacleRaceRoom(code, { fallback: true }))).toEqual({ name: 'obstacleRace', code, fallback: true });
  });

  it('steht ohne Platz im Menü (Werkzeugseite)', () => {
    expect(ROUTES_WITHOUT_PLACE).toContain('obstacleRace');
    expect(CONSOLE_TABS.length).toBeGreaterThan(0);
  });
});

describe('Rumpelpfad: bewegte Plattformen', () => {
  it('nehmen eine stehende Figur ohne Rutschen mit (Hin- und Rückweg)', async () => {
    const spec = RUMPEL_PLATFORMS[1]!;
    const t0 = 100;
    const s = await sim([sampleMovingPlatform(spec, t0)[0], spec.start[1] + 0.5, 0]);
    let t = t0;
    const rel: number[] = [];
    for (let i = 0; i < 480; i += 1) {
      t += FIXED_STEP;
      const r = s.step(IDLE, FIXED_STEP, [], t);
      if (i >= 30) rel.push(r.state.pos[0] - sampleMovingPlatform(spec, t)[0]);
    }
    // Nach der Landung bleibt der Abstand zur Plattformmitte konstant, die Figur fährt in jedem Schritt mit.
    expect(Math.max(...rel) - Math.min(...rel)).toBeLessThan(0.02);
  });
});

describe('Rumpelpfad im Runden-Rahmen (A1 #2108)', () => {
  it('round-report wird wie finish angenommen, andere Runden und Etappen nicht', () => {
    const board = createBoard(3);
    const ev = (over: Record<string, unknown>) => ({ type: 'round-report', report: { by: 'a', ms: 5000, points: 0, round: 3, stage: 'lauf', ...over } });
    expect(isValidRumpelEvent(ev({}))).toBe(true);
    expect(isValidRumpelEvent(ev({ ms: 1e9 }))).toBe(false);
    expect(applyRumpelEvent(board, ev({}) as never)).toBe(true);
    expect(applyRumpelEvent(board, ev({}) as never)).toBe(false);
    expect(applyRumpelEvent(board, ev({ by: 'b', round: 2 }) as never)).toBe(false);
    expect(applyRumpelEvent(board, ev({ by: 'b', stage: 'andere' }) as never)).toBe(false);
  });
});
