import { describe, expect, it } from 'vitest';
import { BUILDINGS, SCENE_ASPECT, SCENE_PLACES, buy, createBrezelbach, villageScene, type BrezelbachState } from '../src';

const rich = (): BrezelbachState => {
  const s = createBrezelbach();
  return { ...s, devices: { a: { earned: 1e20, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} } } };
};

describe('Sichtbares Dorf (#864)', () => {
  it('jedes Gebäude hat genau einen Platz innerhalb der Szene', () => {
    expect(Object.keys(SCENE_PLACES).sort()).toEqual(BUILDINGS.map((b) => b.id).sort());
    for (const p of Object.values(SCENE_PLACES)) {
      expect(p.x - p.size / 2).toBeGreaterThanOrEqual(0);
      expect(p.x + p.size / 2).toBeLessThanOrEqual(100);
      expect(p.y - p.size * SCENE_ASPECT).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(100);
    }
    // keine zwei Gebäude auf demselben Platz
    const keys = Object.values(SCENE_PLACES).map((p) => `${p.x}/${p.y}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('zeigt nur gekaufte Gebäude, von hinten nach vorn', () => {
    expect(villageScene(createBrezelbach())).toEqual([]);
    let s = rich();
    s = buy(s, 'a', 'dough-bowl', 3);
    s = buy(s, 'a', 'royal-bakery', 1);
    s = buy(s, 'a', 'oven', 1);
    const scene = villageScene(s);
    expect(scene.map((i) => [i.id, i.count])).toEqual([['royal-bakery', 1], ['dough-bowl', 3], ['oven', 1]]);
    for (let i = 1; i < scene.length; i += 1) expect(scene[i]!.y).toBeGreaterThanOrEqual(scene[i - 1]!.y);
  });
});
