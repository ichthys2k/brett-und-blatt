import { beforeAll, describe, expect, it } from 'vitest';

import {
  CLOUD_BELOW, TICK_HZ, URACHER_KESSEL as URACH,
  blockedAt, botInputs, buildingsOf, createBots, createRound, floorAt, gliderFrom, heightAt, perchAt, stepRound, viewFor, withBuilding, zoneAt,
  type Figure, type FigureInput, type KitId, type MapSpec, type RoundState,
} from '../src';
import { wayThrough } from '../src/bau/wege';
import { FrameReader, FrameWriter } from '../src/net';
import { Predictor } from '../src/predict';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

const EVERY = Number(process.env.LANDEN_DICHTE ?? 9);

const BARE: MapSpec = { id: 'landewiese', size: 1000, places: [{ id: 'm', name: 'Mitte', class: 'hot', x: 300, z: 300, r: 40 }], obstacles: [], campfires: [], trees: [] };

/** Figur 0 springt 40 m neben dem Ziel ab und gleitet dorthin; Figur 1 steht weit weg. */
function flight(map: MapSpec, x: number, z: number): { s: RoundState; me: Figure; other: Figure } {
  const s = createRound({ seed: 'landen', squadSize: 1, slots: 2, map });
  s.phase = 'flight';
  s.phaseT = 5;
  s.items = [];
  s.drops = [];
  Object.assign(s.ship, { fx: x - 40, tx: x - 40, x: x - 40, fz: z, tz: z, z });
  Object.assign(s.figures[1]!, { state: 'up', x: 400, z: -400, y: heightAt(map, 400, -400) });
  stepRound(s, { 0: { jump: { x, z } } });
  return { s, me: s.figures[0]!, other: s.figures[1]! };
}
const until = (s: RoundState, seconds: number, done: () => boolean, input: FigureInput = {}): boolean => {
  for (let i = 0; i < seconds * TICK_HZ && !done(); i += 1) stepRound(s, { 0: input });
  return done();
};
const land = (map: MapSpec, x: number, z: number) => {
  const f = flight(map, x, z);
  expect(until(f.s, 60, () => f.me.state === 'up')).toBe(true);
  return f;
};

describe('Landen auf Dächern und Plattformen', () => {
  it.each([
    ['huette', 1, 1.2, 3], ['fachwerk', 1, 1.2, 7], ['scheune', 1.5, 1, 6.5], ['turm', 0.5, 0.5, 9],
  ] as const)('%s: der Gleitflug endet oben, nicht im Haus', (kit, x, z, least) => {
    const map = withBuilding(BARE, kit, 0, 0);
    const { s, me } = land(map, x, z);
    expect(me.y).toBeGreaterThan(least);
    expect(me.y).toBeCloseTo(perchAt(map, me.x, me.z)!, 5);
    expect(Math.hypot(me.x - x, me.z - z)).toBeLessThan(1);
    // Oben bleibt sie stehen, kein Rutschen und kein Durchfallen.
    const y = me.y;
    until(s, 1, () => false);
    expect(me.y).toBeCloseTo(y, 5);
    // Der Rahmen trägt die Höhe zum Gast.
    expect(new FrameReader().read(new FrameWriter().write(viewFor(s, 0), 0), map)!.view.own[0]!.y).toBeCloseTo(y, 1);
  });

  it('Bergfried und Wehrgang der Ruine tragen, Felsbauten nicht', () => {
    const map = withBuilding(BARE, 'ruine', 0, 0);
    expect(land(map, -4, -13).me.y).toBeGreaterThan(8.9);
    expect(land(map, -11.6, 9).me.y).toBeCloseTo(2.26, 1);
    for (const kit of ['hoehle', 'wasserfall'] as const) {
      const rock = withBuilding(BARE, kit, 0, 0);
      const b = buildingsOf(rock)[0]!;
      const { me } = land(rock, b.x, b.z - 2);
      expect(me.y, kit).toBeCloseTo(0, 5);
    }
  });

  it('auf Kanten und Zinnen landet niemand', () => {
    const map = withBuilding(BARE, 'huette', 0, 0);
    const b = buildingsOf(map)[0]!;
    expect(perchAt(map, b.x0, 0)).toBeNull();
    expect(perchAt(map, b.x0 - 1, 0)).toBe(0);
    expect(perchAt(withBuilding(BARE, 'turm', 0, 0), 3.4, 0)).toBeNull();
  });

  it.each(['huette', 'fachwerk', 'scheune'] as const)('%s: vom Dach kommt man nach jeder Seite wieder herunter', (kit) => {
    const map = withBuilding(BARE, kit, 0, 0);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const { s, me } = land(map, 0.6, 0.8);
      expect(until(s, 6, () => me.y < 0.1, { move: { x, z } }), `${x}/${z}`).toBe(true);
      until(s, 0.5, () => false);
      expect(blockedAt(map, [], me.x, me.z)).toBe(false);
    }
  });

  it('der Gast sagt den Lauf über das Dach und den Sturz genauso voraus wie die Leitung', () => {
    const map = withBuilding(BARE, 'fachwerk', 0, 0);
    const { s, me } = land(map, 0.6, 0.8);
    const p = new Predictor();
    const world = { map, walls: s.walls };
    const held = { move: { x: 0, z: 1 } };
    p.sent(1);
    p.correct(world, me, [1, 0]);
    for (let i = 0; i < 3 * TICK_HZ; i += 1) {
      stepRound(s, { 0: held });
      p.advance(world, held, 1 / TICK_HZ + 1e-9);
    }
    const seen = p.spot(true)!;
    expect(me.y).toBeCloseTo(0, 5);
    expect(Math.hypot(seen.x - me.x, seen.y - me.y, seen.z - me.z)).toBeLessThan(0.4);
  });

  it.each(['huette', 'fachwerk', 'scheune', 'turm', 'gasthof'] as const)('ein Bot, der auf dem Dach landet, findet zu einem Fund auf der Wiese: %s', (kit) => {
    const map = withBuilding(BARE, kit, 0, 0);
    for (const [x, z] of [[0.6, 0.8], [-1.4, -1.6], [2, -1]] as const) {
      const { s, me } = land(map, x, z);
      s.phase = 'play';
      s.phaseT = 0;
      s.items = [{ id: 900, type: 'scarf', rarity: 1, count: 1, x: -10, z: 24 }];
      const bots = createBots(s);
      let done = false;
      for (let i = 0; i < 90 * TICK_HZ && !done; i += 1) {
        s.figures[1]!.x = 400;
        stepRound(s, { 0: botInputs(s, bots)[0]! });
        done = s.items.length === 0;
      }
      expect(done, `${x}/${z}: bei ${me.x.toFixed(1)}/${me.y.toFixed(1)}/${me.z.toFixed(1)}`).toBe(true);
    }
  });

  it('auf der Karte „Uracher Kessel“ trägt jedes Haus, und von jedem Landeplatz führt ein Weg ins Freie', () => {
    const { s, me } = flight(URACH, 0, 0);
    s.phase = 'play';
    s.storm.r = 1e5;
    /** Schmale Stellen (Torbalken) kennt die Wegsuche nicht: Dort muss es reichen, in eine Richtung loszulaufen. */
    const climbsDown = (x: number, y: number, z: number): boolean =>
      Array.from({ length: 16 }, (_, i) => (i / 8) * Math.PI).some((a) => {
        Object.assign(me, { state: 'up', glide: null, x, y, z });
        return until(s, 6, () => me.y < y - 0.9, { move: { x: Math.cos(a), z: Math.sin(a) } });
      });
    const kits: readonly KitId[] = ['huette', 'fachwerk', 'scheune', 'turm', 'ruine'];
    for (const b of buildingsOf(URACH).filter((q) => (kits as readonly string[]).includes(q.kit))) {
      let high = 0;
      const door = [[b.x0 - 2, b.z], [b.x1 + 2, b.z], [b.x, b.z0 - 2], [b.x, b.z1 + 2]].map(([x, z]) => ({ x: x!, z: z!, y: heightAt(URACH, x!, z!) })).filter((p) => !blockedAt(URACH, [], p.x, p.z));
      for (let x = b.x0; x <= b.x1; x += 1.3) {
        for (let z = b.z0; z <= b.z1; z += 1.3) {
          const y = perchAt(URACH, x, z);
          if (y !== null && y > heightAt(URACH, x, z) + 1 && !blockedAt(URACH, [], x, z, undefined, true, y)) {
            high += 1;
            // Stichprobe: nicht jeder Punkt, sonst dauert der Test zu lange.
            if ((high - 1) % EVERY !== 0) continue;
            const free = door.some((to) => {
              const end = wayThrough(URACH, b, { x, y, z }, to)?.at(-1);
              return end !== undefined && Math.hypot(end.x - to.x, end.z - to.z) < 1.5;
            });
            expect(free || climbsDown(x, y, z), `${b.place}: ${b.kit} bei ${x.toFixed(1)}/${z.toFixed(1)}/${y.toFixed(1)}`).toBe(true);
          }
        }
      }
      expect(high, `${b.place}: ${b.kit}`).toBeGreaterThan(3);
    }
  });

  it('unter einem Dach öffnet sich der Gleitschirm nicht', () => {
    const cliff: MapSpec = { ...BARE, id: 'kante', hills: [{ x: 0, z: 0, r: 60, h: 40 }] };
    const map = withBuilding(cliff, 'huette', 14, 0);
    const y = floorAt(map, 14, 0, heightAt(map, 14, 0) + 1.5);
    expect(gliderFrom(map, { x: 14, y, z: 0 }, Math.PI / 2)).toBeNull();
    expect(gliderFrom(map, { x: 14, y: perchAt(map, 14, 1)!, z: 1 }, Math.PI / 2)).not.toBeNull();
  });
});

describe('Pulverwolken im Haus', () => {
  const map = withBuilding(BARE, 'fachwerk', 0, 0);
  /** Pulverball platzt an der Wand des Geschosses mit Fußboden `y`. */
  const burst = (y: number): RoundState => {
    const { s } = flight(map, 60, 60);
    s.phase = 'play';
    s.balls = [{ id: 1, squad: 0, thrower: 0, kind: 'powder', splash: 0, x: 2, y: y + 1.6, z: 1, vx: 14, vy: 0, vz: 0, steps: 0 }];
    until(s, 2, () => s.clouds.length > 0);
    return s;
  };

  it('die Wolke liegt auf dem Fußboden, auf dem der Ball platzt, auch im Rahmen', () => {
    const upper = floorAt(map, 2, 1, 3);
    expect(burst(upper).clouds[0]!.y).toBeCloseTo(upper, 5);
    expect(Math.abs((burst(floorAt(map, 2, 1, 0.3)).clouds[0]!.y ?? 0))).toBeLessThan(0.1);
    const s = burst(upper);
    const view = viewFor(s, 0);
    view.clouds = s.clouds;
    expect(new FrameReader().read(new FrameWriter().write(view, 0), map)!.view.clouds[0]!.y).toBeCloseTo(upper, 1);
  });

  it('im Obergeschoss verdeckt sie oben, nicht unten auf der Straße', () => {
    const s = burst(floorAt(map, 2, 1, 3));
    const [a, b] = [s.figures[0]!, s.figures[1]!];
    const cloud = s.clouds[0]!;
    // Zwei Figuren vor dem Haus, die Wolke liegt waagrecht dazwischen, aber ein Geschoss höher.
    Object.assign(a, { state: 'up', glide: null, x: cloud.x - 6, z: 7, y: 0 });
    Object.assign(b, { state: 'up', x: cloud.x + 6, z: 7, y: 0 });
    s.clouds = [{ ...cloud, z: 5 }];
    expect(cloud.y! - CLOUD_BELOW).toBeGreaterThan(1.5);
    expect(viewFor(s, 0).others).toHaveLength(1);
    s.clouds = [{ x: cloud.x, z: 5, t: 5 }];
    expect(viewFor(s, 0).others).toHaveLength(0);
    expect(zoneAt(map, cloud.x, cloud.z)).not.toBeNull();
  });
});
