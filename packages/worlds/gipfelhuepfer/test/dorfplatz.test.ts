/*
 * Kurs 8 „Dorfplatz“ (#1851, Etappe C): Daten aus Kenney-Teilen und Erreichbarkeit mit der echten Simulation. Ein
 * gehender Fahrer läuft von Wegpunkt zu Wegpunkt (Brunnen, drei Marktstände, Burgtor) und erreicht alle Fahnen und das
 * Ziel ohne Springen; Häuser, Burgmauer und Rand halten ihn auf.
 */
import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { FIXED_STEP } from '@brett-und-blatt/physik3d/character';
import { hasKenneyModel, placementBox } from '@brett-und-blatt/kenney3d/light';
import { SPEEDRUN_LEVELS } from '@brett-und-blatt/online';
import { describe, expect, it } from 'vitest';
import {
  DORFPLATZ,
  DP_BOUND_HALF,
  DP_HOUSES,
  GIPFEL_COURSES,
  GIPFEL_COURSE_ORDER,
  buildCourseSensors,
  buildCourseStaticColliders,
  buildCourseTerrainBoxes,
  courseCheckpointOrder,
  gipfelLevelId,
} from '../src/index';

const C = DORFPLATZ;
const N = { moveX: 0, moveZ: 0, jumpHeld: false, jumpPressed: false } as const;

describe('Dorfplatz: Daten', () => {
  it('ist der vorletzte Kurs (achter), frei begehbar in der Verfolgerkamera, ganz aus Kenney-Teilen', () => {
    expect(GIPFEL_COURSE_ORDER.at(-2)).toBe('dorfplatz');
    expect(GIPFEL_COURSES.dorfplatz).toBe(C);
    expect(C.defaultCamera).toBe('third');
    expect(buildCourseTerrainBoxes(C)).toEqual([]);
    expect(C.deco).toEqual([]);
    for (const p of C.kenney!) expect(hasKenneyModel(p), `${p.kit}/${p.model}`).toBe(true);
    const kits = new Set(C.kenney!.map((p) => p.kit));
    for (const kit of ['fantasy-town-kit', 'castle-kit', 'mini-shop', 'platformer-kit']) expect(kits.has(kit), kit).toBe(true);
  });

  it('bleibt im Rahmen von gut 40 × 40 m und hält die Zeichenaufrufe klein (ein InstancedMesh je Modell)', () => {
    for (const p of C.kenney!) {
      const b = placementBox(p);
      expect(Math.max(Math.abs(b.min[0]), Math.abs(b.max[0]), Math.abs(b.min[2]), Math.abs(b.max[2])), p.model).toBeLessThanOrEqual(DP_BOUND_HALF + 1.5);
    }
    // Je Modell ein Zeichenaufruf (wenige Modelle haben zwei Teilnetze); der Rest der Welt braucht etwa 70.
    expect(new Set(C.kenney!.map((p) => `${p.kit}/${p.model}`)).size).toBeLessThanOrEqual(26);
  });

  it('Häuser, Mauer, Türme, Brunnen und Stände haben Kollision, Laternen, Bänke, Bäume und Blumen keine', () => {
    for (const h of DP_HOUSES) expect(C.blocks.some((b) => b.id === `dp-haus-${h.id}`), h.id).toBe(true);
    const solid = new Set(C.kenney!.filter((p) => p.solid).map((p) => p.model));
    for (const m of ['wall', 'tower-square-base', 'gate', 'fountain-round-detail', 'stall-red', 'stall-green']) expect(solid.has(m), m).toBe(true);
    for (const m of ['lantern', 'stall-bench', 'tree-pine', 'tree-high-round', 'flowers', 'fence']) expect(solid.has(m), m).toBe(false);
    expect(C.blocks.every((b) => b.hidden)).toBe(true);
    expect(buildCourseStaticColliders(C).length).toBe(C.blocks.length);
  });

  it('Fahnen in Wegreihenfolge, Server-Strecke passt dazu', () => {
    expect(courseCheckpointOrder(C)).toEqual(['dp-cp-brunnen', 'dp-cp-kasse', 'dp-cp-korb', 'dp-cp-obst']);
    expect(SPEEDRUN_LEVELS[gipfelLevelId('dorfplatz')]!.checkpoints).toEqual(courseCheckpointOrder(C));
    const sensors = buildCourseSensors(C);
    for (const kind of ['goal', 'hazard', 'checkpoint', 'spring', 'collectible'] as const) expect(sensors.some((s) => s.kind === kind), kind).toBe(true);
  });
});

async function sim(x: number, y: number, z: number) {
  return WorldPhysicsSimulation.create({
    spawn: [x, y, z],
    colliders: buildCourseStaticColliders(C),
    platforms: C.platforms,
    sensors: buildCourseSensors(C),
    profile: 'precise',
  });
}

/** Läuft gehend die Wegpunkte ab (Eingabe in Weltrichtung); meldet erreichte Sensoren, Stürze und die Endlage. */
async function walk(start: readonly [number, number, number], points: readonly (readonly [number, number])[], steps: number, stopAt?: string) {
  const s = await sim(...start);
  for (let i = 0; i < 6; i += 1) s.step(N, FIXED_STEP);
  const hits = new Set<string>();
  let falls = 0;
  let at = 0;
  let st = s.getState();
  for (let i = 0; i < steps && at < points.length; i += 1) {
    const [tx, tz] = points[at]!;
    const dx = tx - st.pos[0];
    const dz = tz - st.pos[2];
    const len = Math.hypot(dx, dz);
    if (len < 0.4) {
      at += 1;
      continue;
    }
    const out = s.step({ ...N, moveX: dx / len, moveZ: dz / len }, FIXED_STEP);
    st = out.state;
    for (const ev of out.events) {
      hits.add(ev.sensorId);
      if (ev.kind === 'hazard') falls += 1;
    }
    if (stopAt && hits.has(stopAt)) break;
  }
  s.dispose();
  return { hits, falls, st, reachedAll: at >= points.length };
}

describe('Dorfplatz: Erreichbarkeit mit der echten Simulation', () => {
  it('gehend ohne Springen: Brunnen, drei Marktstände und das Burgtor, ohne Sturz', async () => {
    const route = [
      [0, 5.2],
      [6.8, 7.2],
      [6.8, 0.6],
      [6.8, -6],
      [0, -12],
      [0, -15.2],
    ] as const;
    const r = await walk(C.spawn, route, 60 * 60, `${C.id}-goal`);
    expect(r.falls).toBe(0);
    for (const cp of C.checkpoints) expect(r.hits.has(cp.id), cp.id).toBe(true);
    expect(r.hits.has(`${C.id}-goal`)).toBe(true);
  });

  it('Häuser und Burgmauer halten auf, niemand läuft durch Wände', async () => {
    // Nach Westen gegen das mittlere Westhaus (Vorderseite bei x = −14,4).
    const west = await walk([-10, 0.04, 0], [[-25, 0]], 60 * 6);
    expect(west.st.pos[0]).toBeGreaterThan(-14.5);
    // Nach Norden gegen die Mauer (Südseite bei z = −16,5).
    const nord = await walk([9, 0.04, -10], [[9, -25]], 60 * 6);
    expect(nord.st.pos[2]).toBeGreaterThan(-16.6);
    expect(nord.falls).toBe(0);
  });

  it('die Sprungfeder trägt auf den Wehrgang zum Stern; hinter der Mauer hält der Rand', async () => {
    const r = await walk([-10.5, 0.04, -12.6], [[-10.5, -25]], 60 * 6);
    expect(r.hits.has('dp-spring-mauer')).toBe(true);
    expect(r.hits.has('dp-star-6')).toBe(true);
    expect(r.st.pos[1]).toBeGreaterThan(3.5);
    expect(r.falls).toBe(0);
  });

  it('der unsichtbare Rand hält die Figur auf dem Platz', async () => {
    const sued = await walk([0, 0.04, 16], [[0, 40]], 60 * 8);
    expect(sued.st.pos[2]).toBeLessThan(DP_BOUND_HALF);
    expect(sued.falls).toBe(0);
    expect(sued.st.pos[1]).toBeGreaterThan(-0.5);
  });
});
