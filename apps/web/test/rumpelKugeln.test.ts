import { WorldPhysicsSimulation } from '@brett-und-blatt/physik3d';
import { describe, expect, it } from 'vitest';
import { RUMPEL_PAR_MS } from '../src/console/rumpelpfad/hud';
import { BALL_ROAD_HALF_WIDTH, BALL_WARN_MS, ballHit, ballRun, ballsAt, roadHeight, roadHit, roadLaunches, roadRollWorld, launchFrom } from '../src/console/rumpelpfad/kugelbahn';
import { RACE_MS, RUMPEL_BALL_ROADS, RUMPEL_GOAL_X, RUMPEL_PLATFORMS, RUMPEL_SENSORS, buildRumpelStaticColliders, startSlot } from '../src/console/rumpelpfad/rumpelCourse';
import { rollRun } from '@brett-und-blatt/physik3d/roll';
import { laufe } from './rumpelLaeufer';

/*
 * Kugelbahnen des Rumpelpfads: gleich auf jedem Gerät, nie eine sichere Spur, aber immer zu schaffen. Ein Probeläufer
 * bewältigt sie und die ganze Strecke in der echten Rapier-Simulation.
 */
const T0 = 1_800_000_000_000;

const sim = (spawn: [number, number, number]) =>
  WorldPhysicsSimulation.create({ spawn, colliders: buildRumpelStaticColliders(), platforms: RUMPEL_PLATFORMS, sensors: RUMPEL_SENSORS });

describe.each(RUMPEL_BALL_ROADS.map((road) => [road.id, road] as const))('Kugelbahn %s', (_id, road) => {
  it('jede Kugel rollt bis zur Palisade, bleibt auf der Bahn und braucht 4 bis 13 Sekunden', () => {
    for (const launch of roadLaunches(road)) {
      const { run, durationMs } = ballRun(road, launch);
      expect(durationMs).toBeGreaterThan(4000);
      expect(durationMs).toBeLessThan(13_000);
      for (let i = 0; i + 2 < run.path.length; i += 3) {
        const [x, y, z] = [run.path[i]!, run.path[i + 1]!, run.path[i + 2]!];
        expect(Math.abs(z)).toBeLessThan(BALL_ROAD_HALF_WIDTH);
        if (x < road.x1) expect(y - roadHeight(road, x, z)).toBeGreaterThan(road.radius * 0.8);
      }
    }
  });

  it('ist eine reine Funktion der Serverzeit: neu gerechnet Zahl für Zahl gleich, in jeder Reihenfolge abgefragt', () => {
    const launch = roadLaunches(road)[0]!;
    const again = rollRun(roadRollWorld(road), launchFrom(road, launch), [-launch.speed, 0, launch.side], { limit: 14 * 240 });
    expect(Array.from(again.path)).toEqual(Array.from(ballRun(road, launch).run.path));
    const times = Array.from({ length: 40 }, (_, i) => T0 + i * 733);
    const forward = times.map((t) => JSON.stringify(ballsAt(road, t)));
    const backward = [...times].reverse().map((t) => JSON.stringify(ballsAt(road, t)));
    expect(backward.reverse()).toEqual(forward);
    expect(ballsAt(road, Number.NaN)).toEqual([]);
  });

  it('jeder Wurf kündigt sich im Tor an und trifft erst, wenn er rollt', () => {
    const cycle = road.intervalMs * road.pattern.length;
    let warned = 0;
    for (let t = 0; t < cycle; t += 50)
      for (const ball of ballsAt(road, T0 + t)) {
        if (ball.ageMs >= 0) continue;
        warned += 1;
        expect(ball.ageMs).toBeGreaterThanOrEqual(-BALL_WARN_MS);
        expect(ballHit(road, ball, ball.pos)).toBeNull();
      }
    expect(warned).toBeGreaterThan(road.pattern.length);
  });

  it('keine Spur bleibt über die ganze Länge frei, auch nicht am Geländer', () => {
    const cycle = road.intervalMs * road.pattern.length;
    for (const z of [-7.6, -6.4, -5, -3, -1.5, 0, 1.5, 3, 5, 6.4, 7.6]) {
      let spots = 0;
      for (let x = road.x0 + 2; x < road.x1 - 1; x += 3) {
        const pos: [number, number, number] = [x, roadHeight(road, x, z), z];
        for (let t = 0; t < cycle; t += 60)
          if (roadHit(road, T0 + t, pos)) {
            spots += 1;
            break;
          }
      }
      expect(spots, `z=${z}`).toBeGreaterThanOrEqual(4);
    }
  });

  it('hinter der Palisade ist es sicher', () => {
    for (let t = 0; t < 20_000; t += 90) for (const z of [-6, -2, 2, 6]) expect(roadHit(road, T0 + t, [road.palisadeX - 1.2, road.y0, z])).toBeNull();
  });

  it('wer ausweicht, kommt fast ohne Treffer hinauf, rennend wie gehend; Treffer schieben zurück', async () => {
    for (const tempo of [6.5, 4.2]) {
      let hits = 0;
      for (const start of [0, 3700, 9100]) {
        const s = await sim([road.palisadeX - 2.4, road.y0 + 0.1, 0]);
        const lauf = laufe(s, { startMs: T0 + start, untilX: road.x1 + 6, maxSec: 45, tempo });
        s.dispose();
        expect(lauf.ms, `Tempo ${tempo}, Start ${start}`).not.toBeNull();
        hits += lauf.kugeltreffer;
      }
      expect(hits).toBeLessThanOrEqual(4);
    }
  }, 60_000);
});

describe('Rumpelpfad: die ganze Strecke', () => {
  it('ist vom Start bis ins Ziel zu schaffen, auch im Gehen vor Ablauf der Runde', async () => {
    const times: number[] = [];
    for (const [i, tempo] of [6.5, 6.5, 6.5, 4.2].entries()) {
      const s = await sim([...startSlot(i * 9)]);
      s.setColliderEnabled('gate-start', false);
      const lauf = laufe(s, { startMs: T0 + i * 7777, untilX: RUMPEL_GOAL_X - 0.8, maxSec: RACE_MS / 1000, tempo });
      s.dispose();
      expect(lauf.ms, `Lauf ${i}, gekommen bis x=${lauf.x.toFixed(0)}`).not.toBeNull();
      times.push(lauf.ms!);
    }
    // Die Richtzeit für drei Sterne ist rennend erreichbar, aber nicht geschenkt.
    expect(Math.min(...times)).toBeLessThan(RUMPEL_PAR_MS);
    expect(Math.min(...times)).toBeGreaterThan(RUMPEL_PAR_MS * 0.6);
  }, 120_000);

  it('wer stur geradeaus rennt, wird von Kugeln erwischt', async () => {
    let hit = 0;
    for (let i = 0; i < 6; i += 1) {
      const road = RUMPEL_BALL_ROADS[i % 2]!;
      const s = await sim([road.palisadeX + 0.6, road.y0 + 0.1, [0, 2, -4][i % 3]!]);
      if (laufe(s, { startMs: T0 + i * 3100, untilX: road.x1 + 4, maxSec: 30, ausweichen: false }).kugeltreffer > 0) hit += 1;
      s.dispose();
    }
    expect(hit).toBeGreaterThanOrEqual(4);
  }, 60_000);
});
