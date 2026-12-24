import { beforeAll, describe, expect, it } from 'vitest';

import {
  LICHTENSTEIN, MAX_SLOPE, TICK_HZ, URACHER_KESSEL, botFor, botInputs, climbable, createRound, heightAt, moveStep, slopeAt, standable, stepRound, wayOut,
  type MapSpec, type RoundState, type Vec2,
} from '../src';
import { loadLichtenstein, loadUrach } from './hoehen';

beforeAll(async () => {
  await loadUrach();
  await loadLichtenstein();
});

/** Stellen aus den Bot-Runden (`scripts/schneegestoeber-runden.mjs` mit ORTE=1), an denen früher jemand hing, mit dem Streifziel von damals. */
const SPOTS: readonly [name: string, map: MapSpec, at: Vec2, target: Vec2][] = [
  ['Ziel in der Wand unter dem Trauf', LICHTENSTEIN, { x: 616.2, z: -117.2 }, { x: 619, z: -115 }],
  ['Ziel knapp hinter der Wand', LICHTENSTEIN, { x: 221.6, z: 488.1 }, { x: 230, z: 506 }],
  ['auf einem Absatz im Steilhang', URACHER_KESSEL, { x: -1096.4, z: -237.4 }, { x: -1041, z: -183.2 }],
];

/** Ein Bot allein an der Stelle, der Sturm weit weg, das andere Squad ohne Bewegung am anderen Ende. */
function alone(map: MapSpec, at: Vec2): RoundState {
  const s = createRound({ seed: 'klemme', map, slots: 8, squadSize: 4 });
  s.phase = 'play';
  s.items = [];
  s.drops = [];
  s.sleds = [];
  s.storm = { ...s.storm, t: 1e6, x: at.x, z: at.z, r: 5000, next: { x: at.x, z: at.z, r: 5000 } };
  for (const f of s.figures) Object.assign(f, { state: 'out', warmth: 0 });
  const stand = (id: number, p: Vec2): void => void Object.assign(s.figures[id]!, { state: 'up', x: p.x, z: p.z, y: heightAt(map, p.x, p.z), glide: null, warmth: 3, balls: 8, bar: [null, null, null, null, null, null] });
  stand(0, at);
  stand(4, { x: 0, z: map === URACHER_KESSEL ? 1500 : -1200 });
  return s;
}

/** Längste Zeit in Sekunden, die der Bot läuft, ohne 3 m weit zu kommen (Maß des Runden-Skripts), und wie weit er sich höchstens entfernt. */
function longestJam(s: RoundState, target: Vec2, seconds: number): { jam: number; far: number } {
  const bot = Object.assign(botFor(s, s.figures[0]!), { target, targetLeft: 30 * TICK_HZ });
  const me = s.figures[0]!;
  const start = { x: me.x, z: me.z };
  let [from, since, jam, far] = [start, s.tick, 0, 0];
  for (let i = 0; i < seconds * TICK_HZ; i += 1) {
    stepRound(s, botInputs(s, [bot]));
    const walks = bot.held.move && Math.hypot(bot.held.move.x, bot.held.move.z) > 0.5;
    if (!walks || Math.hypot(me.x - from.x, me.z - from.z) > 3) [from, since] = [{ x: me.x, z: me.z }, s.tick];
    jam = Math.max(jam, (s.tick - since) / TICK_HZ);
    far = Math.max(far, Math.hypot(me.x - start.x, me.z - start.z));
  }
  return { jam, far };
}

describe('Bots hängen nicht fest', () => {
  for (const [name, map, at, target] of SPOTS) {
    it(`${name}: höchstens 12 Sekunden, dann geht es weiter`, () => {
      const { jam, far } = longestJam(alone(map, at), target, 60);
      expect(jam).toBeLessThan(12);
      expect(far).toBeGreaterThan(20);
    });
  }

  it('pendelt nicht endlos zwischen einem Fund an der Sichtgrenze und dem Streifziel', () => {
    const at = { x: 13.6, z: 935.6 };
    const s = alone(URACHER_KESSEL, at);
    s.items = [{ id: 900, type: 'soup', rarity: 2, count: 1, x: 46.4, z: 985.1 }];
    expect(longestJam(s, { x: 32, z: 940 }, 60).jam).toBeLessThan(12);
  });

  it('der Weg aus der Klemme lässt sich Schritt für Schritt laufen', () => {
    const at = SPOTS[2]![2];
    const way = wayOut(URACHER_KESSEL, [], at, 15)!;
    const end = way.at(-1)!;
    expect(Math.hypot(end.x - at.x, end.z - at.z)).toBeGreaterThanOrEqual(15);
    expect(standable(URACHER_KESSEL, end)).toBe(true);
    way.forEach((p, i) => i > 0 && expect(climbable(URACHER_KESSEL, way[i - 1]!.x, way[i - 1]!.z, p.x, p.z)).toBe(true));
    const f = alone(URACHER_KESSEL, at).figures[0]!;
    let n = 0;
    for (let i = 0; i < 30 * TICK_HZ && n < way.length; i += 1) {
      const d = Math.hypot(way[n]!.x - f.x, way[n]!.z - f.z);
      if (d < 0.3) n += 1;
      else moveStep({ map: URACHER_KESSEL, walls: [] }, f, { move: { x: (way[n]!.x - f.x) / d, z: (way[n]!.z - f.z) / d } });
    }
    expect(n).toBe(way.length);
  });

  it('als Streifziel taugt kein Punkt im Steilhang', () => {
    const wall = { x: 619, z: -115 };
    expect(slopeAt(LICHTENSTEIN, wall.x, wall.z).steep).toBeGreaterThan(MAX_SLOPE * 0.8);
    expect(standable(LICHTENSTEIN, wall)).toBe(false);
    expect(standable(LICHTENSTEIN, LICHTENSTEIN.campfires[0]!)).toBe(true);
  });
});
