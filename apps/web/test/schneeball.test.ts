import { SNOWBALL, THROW_DT, aimFromPull, launchThrow, simulateThrow, stepThrow, throwableContractChecks, type ThrowAim } from '@brett-und-blatt/welt3d/light';
import { describe, expect, it } from 'vitest';
import {
  SNOW_BALLS,
  SNOW_MAX_POINTS,
  SNOW_ORIGIN,
  SNOW_TARGETS,
  loadSnowBest,
  newSnowState,
  saveSnowBest,
  snowStars,
  snowTargetsAt,
  snowThrown,
} from '../src/console/schneeball/snowCourse';
import { parseRoute, paths } from '../src/lib/router';

function memoryStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
}

/** Sucht für ein Ziel einen Wurf, der es zu einer Startzeit trifft (grobes Raster über Richtung und Stärke). */
function solve(id: string, startSteps: number): ThrowAim | null {
  const at = (flight: number) => snowTargetsAt(startSteps + flight);
  for (let power = 0.14; power <= 1.0001; power += 0.02) {
    for (let yaw = -0.7; yaw <= 0.7001; yaw += 0.01) {
      const aim = { yaw, pitch: 0.5, power };
      const r = simulateThrow(SNOW_ORIGIN, aim, SNOWBALL, at);
      if (r?.ball.hitId === id) return aim;
    }
  }
  return null;
}

describe('Wurf-Baustein', () => {
  for (const check of throwableContractChecks(SNOWBALL, snowTargetsAt, SNOW_ORIGIN)) it(check.name, check.run);

  it('wirft nach vorn und fällt auf den Boden', () => {
    const r = simulateThrow(SNOW_ORIGIN, { yaw: 0, pitch: 0.5, power: 0.6 }, SNOWBALL, () => [])!;
    expect(r.ball.phase).toBe('landed');
    expect(r.ball.z).toBeLessThan(-3);
    expect(r.ball.y).toBeCloseTo(SNOWBALL.radius, 5);
  });

  it('lenkt mit positivem Gierwinkel nach rechts', () => {
    const r = simulateThrow(SNOW_ORIGIN, { yaw: 0.4, pitch: 0.5, power: 0.6 }, SNOWBALL, () => [])!;
    expect(r.ball.x).toBeGreaterThan(1);
  });

  it('meldet einen Treffer ohne Schaden: nur Kennung, Ball endet', () => {
    const b = launchThrow([0, 1.4, 0], { yaw: 0, pitch: 0, power: 1 }, SNOWBALL)!;
    const target = [{ id: 'ziel', spheres: [{ x: 0, y: 1.4, z: -3, r: 0.5 }] }];
    let n = 0;
    while (b.phase === 'flying' && n++ < 2000) stepThrow(b, SNOWBALL, () => target);
    expect(b.phase).toBe('hit');
    expect(b.hitId).toBe('ziel');
  });

  it('liest die Schleuder-Geste', () => {
    expect(aimFromPull(0, 10, 100)).toBeNull();
    const straight = aimFromPull(0, 100, 100)!;
    expect(straight.yaw).toBeCloseTo(0);
    expect(straight.power).toBe(1);
    expect(aimFromPull(-40, 80, 100)!.yaw).toBeGreaterThan(0);
    expect(aimFromPull(40, 80, 100)!.yaw).toBeLessThan(0);
    expect(aimFromPull(Number.NaN, 80, 100)).toBeNull();
  });
});

describe('Schneeballwiese', () => {
  it('jedes Ziel ist zu jeder Zeit erreichbar', () => {
    for (const def of SNOW_TARGETS) {
      for (const start of [0, 120, 240, 360, 480, 600]) {
        expect(solve(def.id, start), `${def.id} bei ${start}`).not.toBeNull();
      }
    }
  });

  it('zählt Treffer je Ziel nur einmal und bis der Beutel leer ist', () => {
    let s = newSnowState();
    const first = snowThrown(s, 'gold');
    expect(first.gained).toBe(5);
    s = first.state;
    expect(snowThrown(s, 'gold').gained).toBe(0);
    s = snowThrown(s, 'gold').state;
    s = snowThrown(s, null).state;
    expect(s.points).toBe(5);
    expect(s.ballsLeft).toBe(SNOW_BALLS - 3);
    for (let i = 0; i < 20; i++) s = snowThrown(s, 'mann-links').state;
    expect(s.ballsLeft).toBe(0);
    expect(s.points).toBe(6);
    expect(snowThrown(s, 'mann-mitte').state).toBe(s);
  });

  it('gibt Sterne nach Punkten und höchstens die Summe aller Ziele', () => {
    expect(snowStars(4)).toBe(0);
    expect(snowStars(5)).toBe(1);
    expect(snowStars(15)).toBe(3);
    expect(SNOW_MAX_POINTS).toBeGreaterThanOrEqual(15);
  });

  it('bewegte Ziele sind eine Funktion der Zeit', () => {
    const a = snowTargetsAt(0).find((t) => t.id === 'scheibe-nah')!;
    const b = snowTargetsAt(0).find((t) => t.id === 'scheibe-nah')!;
    const c = snowTargetsAt(Math.round(1 / THROW_DT)).find((t) => t.id === 'scheibe-nah')!;
    expect(a).toEqual(b);
    expect(c.spheres[0]!.x).not.toBe(a.spheres[0]!.x);
  });

  it('speichert den Bestwert nur nach oben', () => {
    const store = memoryStore();
    expect(loadSnowBest(store)).toBeNull();
    expect(saveSnowBest(7, store)).toBe(7);
    expect(saveSnowBest(3, store)).toBe(7);
    expect(saveSnowBest(11, store)).toBe(11);
    expect(loadSnowBest(store)).toBe(11);
  });

  it('liest #/schneeball', () => {
    expect(parseRoute('#/schneeball')).toEqual({ name: 'snowball' });
    expect(parseRoute(paths.schneeball)).toEqual({ name: 'snowball' });
  });
});
