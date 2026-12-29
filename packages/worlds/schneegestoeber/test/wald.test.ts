import { beforeAll, describe, expect, it } from 'vitest';

import {
  FIGURE_RADIUS, TICK_HZ, TREE_MAX_RADIUS, URACHER_KESSEL,
  blockedAt, botInputs, createBots, createRound, heightAt, nearPath, sightLine, slopeAt, stepRound, treesOf, viewFor, woodAround,
  type Figure, type Inputs, type MapSpec, type RoundState, type Tree,
} from '../src';
import { loadUrach } from './hoehen';

beforeAll(loadUrach);

const TREE: Tree = { x: 0, z: 0, r: 1.2, h: 8 };
const BARE: MapSpec = { id: 'wiese', size: 1000, places: [{ id: 'm', name: 'Mitte', class: 'hot', x: 0, z: 0, r: 40 }], obstacles: [], campfires: [], trees: [] };
const WOODED: MapSpec = { ...BARE, id: 'ein-baum', trees: [TREE] };

/** Zwei Figuren (je ein Squad) links und rechts vom Ursprung, Spielphase ohne Sturmfortschritt. */
function duel(map: MapSpec): { s: RoundState; me: Figure; other: Figure } {
  const s = createRound({ seed: 'wald', squadSize: 1, slots: 2, map });
  s.phase = 'play';
  s.items = [];
  s.drops = [];
  s.figures.forEach((f, i) => Object.assign(f, { state: 'up', x: i ? 3.5 : -3.5, y: 0, z: 0, glide: null }));
  return { s, me: s.figures[0]!, other: s.figures[1]! };
}
const run = (s: RoundState, seconds: number, inputs: Inputs = {}): void => {
  for (let i = 0; i < Math.round(seconds * TICK_HZ); i += 1) stepRound(s, inputs);
};
const throwEast: Inputs = { 0: { throw: { yaw: Math.PI / 2, pitch: 0.05, power: 1 } } };

describe('Bäume als Deckung', () => {
  it('ein Wurf bleibt am Baum hängen und trifft dahinter niemanden', () => {
    const free = duel(BARE);
    run(free.s, 0.05, throwEast);
    run(free.s, 2);
    expect(free.other.warmth).toBe(2);

    const { s, other } = duel(WOODED);
    run(s, 0.05, throwEast);
    let last = 0;
    while (s.balls.length) {
      last = s.balls[0]!.x;
      stepRound(s);
    }
    expect(last).toBeLessThan(0);
    expect(other.warmth).toBe(3);
  });

  it('der Baum verdeckt die Sicht; daran vorbei und hoch darüber sieht man', () => {
    expect(sightLine(BARE, [], -6, 0, 6, 0, 1.5)).toBe(true);
    expect(sightLine(WOODED, [], -6, 0, 6, 0, 1.5)).toBe(false);
    expect(sightLine(WOODED, [], -6, 3, 6, 3, 1.5)).toBe(true);
    expect(sightLine(WOODED, [], -6, 0, 6, 0, 1.5, 30, 30)).toBe(true);
    expect(viewFor(duel(WOODED).s, 0).others).toHaveLength(0);
    // Gezeichnet wird trotzdem, wer hinter dem Stamm steht.
    expect(viewFor(duel(WOODED).s, 0).veiled).toHaveLength(1);
    expect(viewFor(duel(BARE).s, 0).veiled).toHaveLength(0);
    expect(viewFor(duel(BARE).s, 0).others).toHaveLength(1);
  });

  it('niemand läuft durch den Stamm, aber man gleitet daran vorbei', () => {
    for (const z of [0, 0.4, -0.9]) {
      const { s, me } = duel(WOODED);
      me.z = z;
      s.figures[1]!.x = 200;
      let closest = Infinity;
      for (let i = 0; i < 4 * TICK_HZ; i += 1) {
        stepRound(s, { 0: { move: { x: 1, z: 0 } } });
        closest = Math.min(closest, Math.hypot(me.x, me.z));
      }
      expect(closest).toBeGreaterThanOrEqual(TREE.r + FIGURE_RADIUS - 0.01);
      expect(me.x).toBeGreaterThan(5);
    }
  });
});

describe('Wald auf dem Uracher Kessel', () => {
  const map = URACHER_KESSEL;

  it('gehört zur Karte: auf jedem Gerät gleich, begrenzt, nicht im Spielstand', () => {
    const trees = treesOf(map);
    expect(trees.length).toBeGreaterThan(10_000);
    expect(trees.length).toBeLessThan(45_000);
    // Die Karte aus einem übergebenen Spielstand hat denselben Wald.
    const s = createRound({ seed: 'wald', squadSize: 1, slots: 16, map });
    const copy = JSON.parse(JSON.stringify(s)) as RoundState;
    expect(treesOf(copy.map)).toBe(trees);
    expect(JSON.stringify(s)).not.toContain('"trees"');
  });

  it('Orte, Wege und Lagerfeuer bleiben frei, die meisten Bäume stehen an Hängen und Rändern', () => {
    let sloped = 0;
    for (const t of treesOf(map)) {
      expect(t.r).toBeLessThanOrEqual(TREE_MAX_RADIUS);
      expect(map.places.every((p) => Math.hypot(p.x - t.x, p.z - t.z) >= p.r + 10)).toBe(true);
      expect((nearPath(map, t.x, t.z)?.d ?? 99)).toBeGreaterThanOrEqual(7);
      expect(map.campfires.every((c) => Math.hypot(c.x - t.x, c.z - t.z) >= 10)).toBe(true);
      if (slopeAt(map, t.x, t.z).steep > 0.16) sloped += 1;
    }
    expect(sloped / treesOf(map).length).toBeGreaterThan(0.6);
  });

  it('die Darstellung zeigt genau die Bäume, die in den Regeln im Weg stehen', () => {
    const all = new Set(treesOf(map));
    const at = treesOf(map)[1234]!;
    const shown = woodAround(map, at.x, at.z, 260, 1100);
    expect(shown[0]).toBe(at);
    expect(shown.length).toBeLessThan(1100);
    expect(shown.every((t) => all.has(t) && blockedAt(map, [], t.x, t.z) && !sightLine(map, [], t.x - 3, t.z, t.x + 3, t.z, 1.2, heightAt(map, t.x, t.z) + 1.2, heightAt(map, t.x, t.z) + 1.2))).toBe(true);
  });
});

describe('Bots pendeln nicht', () => {
  // Runden, in denen früher viele Figuren über 20 s zwischen zwei Zielen hin und her liefen.
  for (const seed of ['lauf-2-16', 'lauf-2-20', 'lauf-2-21']) {
    it(`${seed}: höchstens eine Figur hängt kurz, keine über 60 s`, () => {
      const s = createRound({ seed, squadSize: 2, slots: 16, map: URACHER_KESSEL });
      const bots = createBots(s);
      const marks = new Map<number, { x: number; z: number; t: number }>();
      const hung = new Set<number>();
      let longest = 0;
      while (s.phase !== 'over' && s.tick < 20 * 60 * TICK_HZ) {
        stepRound(s, botInputs(s, bots));
        if (s.phase !== 'play' || s.tick % TICK_HZ !== 0) continue;
        for (const b of bots) {
          const f = s.figures[b.id]!;
          const m = marks.get(b.id);
          const walks = f.state === 'up' && b.held.move && Math.hypot(b.held.move.x, b.held.move.z) > 0.5;
          if (!walks || !m || Math.hypot(f.x - m.x, f.z - m.z) > 3) marks.set(b.id, { x: f.x, z: f.z, t: s.phaseT });
          else {
            longest = Math.max(longest, s.phaseT - m.t);
            if (s.phaseT - m.t > 20) hung.add(b.id);
          }
        }
      }
      expect(hung.size).toBeLessThanOrEqual(1);
      expect(longest).toBeLessThan(60);
    });
  }
});
