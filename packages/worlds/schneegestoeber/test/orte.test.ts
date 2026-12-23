import { readFileSync } from 'node:fs';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import {
  TICK_HZ, URACHER_KESSEL as URACH,
  areaOf, blockedAt, botInputs, buildingsOf, createBots, createRound, floorAt, heightAt, sightLine, stepRound, treesOf, viewFor, withBuilding, zoneAt,
  type Figure, type FigureInput, type Inputs, type KitId, type MapSpec, type RoundState,
} from '../src';
import { outlines } from '../src/bau/orte';
import { wayThrough } from '../src/bau/wege';
import { FrameReader, FrameWriter } from '../src/net';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

const BARE: MapSpec = { id: 'bauwiese', size: 1000, places: [{ id: 'm', name: 'Mitte', class: 'hot', x: 300, z: 300, r: 40 }], obstacles: [], campfires: [], trees: [] };
const HUT = withBuilding(BARE, 'huette', 0, 0);

/** Zwei Figuren (je ein Squad) an festen Stellen, Spielphase ohne Funde und ohne Sturmfortschritt. */
function duel(map: MapSpec, a: readonly [number, number, number?], b: readonly [number, number, number?] = [200, 200]): { s: RoundState; me: Figure; other: Figure } {
  const s = createRound({ seed: 'orte', squadSize: 1, slots: 2, map });
  s.phase = 'play';
  s.items = [];
  s.drops = [];
  [a, b].forEach(([x, z, y], i) => Object.assign(s.figures[i]!, { state: 'up', x, z, y: floorAt(map, x, z, y ?? 0.3), glide: null }));
  return { s, me: s.figures[0]!, other: s.figures[1]! };
}
const run = (s: RoundState, seconds: number, inputs: Inputs = {}): void => {
  for (let i = 0; i < Math.round(seconds * TICK_HZ); i += 1) stepRound(s, inputs);
};
const go = (x: number, z: number): Inputs => ({ 0: { move: { x, z } } as FigureInput });
const east: Inputs = { 0: { throw: { yaw: Math.PI / 2, pitch: 0.05, power: 1 } } };

describe('Häuser in den Regeln', () => {
  it('ein Wurf zerplatzt an der Wand und fliegt durchs Fenster', () => {
    // Gleiche Entfernung, einmal auf Höhe des Fensters (z = 0), einmal vor der geschlossenen Wand (z = 1,8).
    const open = duel(HUT, [-6, 0], [1, 0]);
    run(open.s, 0.05, east);
    run(open.s, 2);
    expect(open.other.warmth).toBe(2);

    const shut = duel(HUT, [-6, 1.8], [1, 1.8]);
    run(shut.s, 0.05, east);
    let last = -6;
    while (shut.s.balls.length) {
      last = shut.s.balls[0]!.x;
      stepRound(shut.s);
    }
    expect(last).toBeGreaterThan(-5);
    expect(last).toBeLessThan(-3);
    expect(shut.other.warmth).toBe(3);
  });

  it('die Wand hält auf, durch die Tür geht es hinein und wieder heraus', () => {
    const wall = duel(HUT, [2.2, 7]);
    run(wall.s, 4, go(0, -1));
    expect(wall.me.z).toBeGreaterThan(2.9);

    const door = duel(HUT, [0, 7]);
    run(door.s, 4, go(0, -1));
    expect(door.me.z).toBeLessThan(0);
    expect(door.me.z).toBeGreaterThan(-2.9);
    run(door.s, 4, go(0, 1));
    expect(door.me.z).toBeGreaterThan(4);
  });

  it('die Rampe führt ins Obergeschoss; dort trägt der Boden, darunter bleibt Platz', () => {
    const map = withBuilding(BARE, 'fachwerk', 0, 0);
    const { s, me } = duel(map, [-3.7, 3.4]);
    run(s, 4, go(0, -1));
    expect(me.y).toBeGreaterThan(2.8);
    expect(floorAt(map, 0, 2, 3)).toBeGreaterThan(2.8);
    expect(floorAt(map, 0, 2, 0.2)).toBeLessThan(0.3);
  });

  it('Wände verdecken die Sicht, Fenster und Türen nicht', () => {
    expect(sightLine(HUT, [], -8, 1.8, 0, 1.8, 1.5)).toBe(false);
    expect(sightLine(HUT, [], -8, 0, 0, 0, 1.5)).toBe(true);
    expect(sightLine(HUT, [], 0, 8, 0, 0, 1.5)).toBe(true);
    expect(viewFor(duel(HUT, [-8, 1.8], [0, 1.8]).s, 0).others).toHaveLength(0);
    expect(viewFor(duel(HUT, [-8, 0], [0, 0]).s, 0).others).toHaveLength(1);
  });

  it('ein Fund im Obergeschoss lässt sich nur dort aufheben und behält im Rahmen seine Höhe', () => {
    const map = withBuilding(BARE, 'fachwerk', 0, 0);
    const y = floorAt(map, 1, 2, 3);
    const lay = (s: RoundState): void => void (s.items = [{ id: 900, type: 'scarf', rarity: 1, count: 1, x: 1, z: 2, y }]);
    const below = duel(map, [1, 2, 0.2]);
    lay(below.s);
    run(below.s, 0.1, { 0: { pickup: true } as FigureInput });
    expect(below.s.items).toHaveLength(1);
    const above = duel(map, [1, 2, 3]);
    lay(above.s);
    const view = new FrameReader().read(new FrameWriter().write(viewFor(above.s, 0), 0), map)!.view;
    expect(view.items[0]!.y).toBeCloseTo(y, 0);
    run(above.s, 0.1, { 0: { pickup: true } as FigureInput });
    expect(above.s.items).toHaveLength(0);
  });
});

describe('Bots und Orte', () => {
  it.each(['huette', 'scheune', 'fachwerk', 'turm', 'gasthof', 'haeusle'] as const)('ein Bot holt den Fund im Haus und kommt wieder heraus: %s', (kit) => {
    const map = withBuilding(BARE, kit, 0, 0);
    const { s, me } = duel(map, [3, 16], [400, 400]);
    const b = buildingsOf(map)[0]!;
    const spot = b.loot[b.loot.length - 1]!;
    s.items = [{ id: 900, type: 'scarf', rarity: 1, count: 1, x: spot.x, z: spot.z, y: spot.y }];
    const bots = createBots(s);
    const step = (until: () => boolean, seconds: number): boolean => {
      for (let i = 0; i < seconds * TICK_HZ && !until(); i += 1) {
        s.figures[1]!.x = 400;
        const all = botInputs(s, bots);
        stepRound(s, { 0: all[0]! });
      }
      return until();
    };
    expect(step(() => s.items.length === 0, 90)).toBe(true);
    // Ein neuer Fund weit draußen lockt ihn wieder heraus.
    s.items = [{ id: 901, type: 'cocoa', rarity: 1, count: 1, x: -10, z: 30 }];
    expect(step(() => zoneAt(map, me.x, me.z) === null, 90)).toBe(true);
  });
});

describe('Orte der Karte „Uracher Kessel“', () => {
  it('Bauten entstehen auf jedem Gerät gleich und stehen nicht im Spielstand', async () => {
    // Zweites Gerät: dieselben Module frisch geladen, ohne die gemerkten Bauten des ersten.
    vi.resetModules();
    const second = await import('../src');
    const { installRelief } = await import('../src/relief');
    await installRelief('urach-10m', readFileSync(new URL('../data/urach-10m.bin', import.meta.url)));
    expect(second.buildingsOf(second.URACHER_KESSEL)).not.toBe(buildingsOf(URACH));
    expect(JSON.stringify(second.buildingsOf(second.URACHER_KESSEL))).toBe(JSON.stringify(buildingsOf(URACH)));
    const text = JSON.stringify(createRound({ seed: 'x', squadSize: 1, map: URACH }));
    expect(text).not.toContain('"parts"');
    expect(text).not.toContain('"trims"');
  });

  it('die Bausätze kommen vor, die Ruine einmal, zwei Höhlen', () => {
    const count = (kit: KitId): number => buildingsOf(URACH).filter((b) => b.kit === kit).length;
    for (const kit of ['huette', 'scheune', 'fachwerk', 'turm', 'ruine', 'hoehle', 'wasserfall'] as const) expect(count(kit), kit).toBeGreaterThan(0);
    expect(count('ruine')).toBe(1);
    expect(count('wasserfall')).toBe(1);
    expect(count('hoehle')).toBeGreaterThanOrEqual(2);
  });

  it('nichts steht ineinander, kein Baum im Haus, alles auf der Karte, jedes mit Umriss', () => {
    const all = buildingsOf(URACH);
    const area = areaOf(URACH);
    all.forEach((b, i) => {
      expect(Math.max(Math.abs(b.x0), Math.abs(b.x1)), b.place).toBeLessThan(area.w / 2);
      expect(Math.max(Math.abs(b.z0), Math.abs(b.z1)), b.place).toBeLessThan(area.d / 2);
      expect(outlines(b).length).toBeGreaterThan(0);
      for (const o of all.slice(i + 1)) expect(b.x0 < o.x1 && o.x0 < b.x1 && b.z0 < o.z1 && o.z0 < b.z1, `${b.place}: ${b.kit} und ${o.kit}`).toBe(false);
    });
    expect(treesOf(URACH).filter((t) => { const b = zoneAt(URACH, t.x, t.z); return b && t.x > b.x0 && t.x < b.x1 && t.z > b.z0 && t.z < b.z1; })).toHaveLength(0);
  });

  it('jeder Fundplatz ist von draußen zu Fuß erreichbar und man kommt wieder weg', () => {
    for (const b of buildingsOf(URACH)) {
      const starts = [[b.x0 - 2, b.z], [b.x1 + 2, b.z], [b.x, b.z0 - 2], [b.x, b.z1 + 2]]
        .map(([x, z]) => ({ x: x!, z: z!, y: heightAt(URACH, x!, z!) }))
        .filter((p) => !blockedAt(URACH, [], p.x, p.z));
      for (const spot of b.loot) {
        expect(starts.some((p) => wayThrough(URACH, b, p, spot) && wayThrough(URACH, b, spot, p)), `${b.place}: ${b.kit} bei ${spot.x.toFixed(1)}/${spot.z.toFixed(1)}/${spot.y.toFixed(1)}`).toBe(true);
      }
    }
  });

  it('an jedem Ort liegen die meisten Funde in den Bauten', () => {
    const s = createRound({ seed: 'funde', squadSize: 1, slots: 32, map: URACH });
    const near = s.items.filter((i) => URACH.places.some((p) => Math.hypot(i.x - p.x, i.z - p.z) <= p.r));
    expect(near.length).toBeGreaterThan(50);
    expect(near.filter((i) => zoneAt(URACH, i.x, i.z)).length / near.length).toBeGreaterThan(0.5);
  });
});
