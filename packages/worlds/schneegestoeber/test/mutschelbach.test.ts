import { WASSER_Y } from '@brett-und-blatt/world-mutschelbach';
import { beforeAll, describe, expect, it } from 'vitest';
import { MAPS, MUTSCHELBACH as map, REGIONS, mapById, TICK_HZ, blockedAt, botFor, botInputs, createRound, heightAt, inArea, installMutschelbach, stepRound } from '../src';

/* Die Karte entsteht aus der Welt: Ändert sich Mutschelbach so, dass hier nicht mehr gespielt werden kann, fällt es hier auf. */

beforeAll(() => installMutschelbach(), 120_000);

describe('Karte Mutschelbach', () => {
  it('steht zur Wahl und kommt aus der Welt', () => {
    expect(MAPS).toContain(map);
    expect(map.places.length).toBeGreaterThan(8);
    expect(map.obstacles.length).toBeGreaterThan(200);
    expect(map.trees!.length).toBeGreaterThan(200);
    expect(map.ice).toBe(WASSER_Y);
  });

  it('hat an jedem Ort ein freies Lagerfeuer', () => {
    expect(map.campfires).toHaveLength(map.places.length);
    for (const fire of map.campfires) expect(blockedAt(map, [], fire.x, fire.z), `${fire.x}/${fire.z}`).toBe(false);
  });

  it('friert die Gewässer zu', () => {
    for (let x = -1400; x <= 1400; x += 50) for (let z = -1400; z <= 1400; z += 50) expect(heightAt(map, x, z)).toBeGreaterThanOrEqual(WASSER_Y - 1e-6);
  });

  it('spielt eine Runde mit Bots zu Ende', { timeout: 180_000 }, () => {
    const s = createRound({ seed: 'mutschelbach', squadSize: 2, slots: 16, botLevel: 'mittel', map });
    expect(map.places.filter((p) => inArea(s.area, p)).length).toBeGreaterThanOrEqual(4);
    const bots = s.figures.map((f) => botFor(s, f));
    while (s.phase !== 'over' && s.tick < 20 * 60 * TICK_HZ) stepRound(s, botInputs(s, bots));
    expect(s.phase).toBe('over');
    expect(s.winner).not.toBeNull();
  });

  it.each(REGIONS.slice(1).map((r) => r.id))('Gebiet %s: Orte, freie Feuer und eine Runde bis zum Sieg', { timeout: 300_000 }, async (id) => {
    await installMutschelbach(id);
    const region = mapById(id)!;
    expect(region.places.length).toBeGreaterThanOrEqual(5);
    for (const fire of region.campfires) expect(blockedAt(region, [], fire.x, fire.z), `${fire.x}/${fire.z}`).toBe(false);
    const s = createRound({ seed: id, squadSize: 2, slots: 16, botLevel: 'mittel', map: region });
    const bots = s.figures.map((f) => botFor(s, f));
    while (s.phase !== 'over' && s.tick < 20 * 60 * TICK_HZ) stepRound(s, botInputs(s, bots));
    expect(s.phase).toBe('over');
    expect(s.winner).not.toBeNull();
  });
});
