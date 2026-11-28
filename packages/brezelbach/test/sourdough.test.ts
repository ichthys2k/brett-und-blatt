import { describe, expect, it } from 'vitest';
import {
  LEVEL_MAX,
  SOURDOUGH_FEED_MS,
  SOURDOUGH_JAR,
  SOURDOUGH_RIPE_MS,
  applyReward,
  buildingRate,
  canLevelUp,
  createBrezelbach,
  earnedAchievements,
  harvestSourdough,
  jarCount,
  levelCost,
  levelOf,
  levelUp,
  mergeBrezelbach,
  nextRipeIn,
  rise,
  sanitizeBrezelbach,
  sourdoughActive,
  sourdoughBalance,
  sourdoughUnits,
  tick,
  type BrezelbachState,
} from '../src';

const NOW = new Date(2026, 10, 28, 8).getTime();
const H = 3600 * 1000;

/** Ein Stand über der Million mit gestellter Uhr; `tick` stellt den Sauerteig an. */
function started(at = NOW): BrezelbachState {
  const s = createBrezelbach();
  s.devices.a = { earned: 2e6, spent: 0, clicks: 0, bought: { oven: 3 }, lastTick: at - 1000, days: {} };
  return tick(s, 'a', at).state;
}

describe('Sauerteig und Gebäudestufen (#928)', () => {
  it('erst ab einer Million angestellt', () => {
    const s = createBrezelbach();
    s.devices.a = { earned: 999_999, spent: 0, clicks: 0, bought: {}, lastTick: NOW - 1000, days: {} };
    expect(sourdoughActive(tick(s, 'a', NOW).state)).toBe(false);
    expect(sourdoughActive(started())).toBe(true);
  });

  it('reift in 20 Stunden, höchstens drei im Topf', () => {
    const s = started();
    expect(jarCount(s, NOW + SOURDOUGH_RIPE_MS - 1)).toBe(0);
    expect(nextRipeIn(s, NOW)).toBe(SOURDOUGH_RIPE_MS);
    expect(jarCount(s, NOW + SOURDOUGH_RIPE_MS)).toBe(1);
    expect(jarCount(s, NOW + 10 * SOURDOUGH_RIPE_MS)).toBe(SOURDOUGH_JAR);
    expect(nextRipeIn(s, NOW + 10 * SOURDOUGH_RIPE_MS)).toBeNull();
  });

  it('Ernte leert den Topf; Zeit bei vollem Topf reift nichts nach', () => {
    const s = started();
    const later = NOW + 10 * SOURDOUGH_RIPE_MS;
    const r = harvestSourdough(s, 'a', later);
    expect(r.count).toBe(3);
    expect(r.units).toBe(3);
    expect(jarCount(r.state, later)).toBe(0);
    expect(nextRipeIn(r.state, later)).toBe(SOURDOUGH_RIPE_MS);
    expect(harvestSourdough(r.state, 'a', later).count).toBe(0);
  });

  it('jeder siebte Ansatz zählt doppelt', () => {
    expect(sourdoughUnits(6)).toBe(6);
    expect(sourdoughUnits(7)).toBe(8);
    expect(sourdoughUnits(14)).toBe(16);
  });

  it('Füttern: erste gewertete Partie des Tages, einmal je Tag, +4 Stunden', () => {
    let s = started();
    s = applyReward(s, 'a', { sessionId: 'p1', gameId: 'skat', outcome: 'win', opponent: 'medium', durationMs: 10 * 60_000 }, NOW + H).state;
    expect(nextRipeIn(s, NOW + H)).toBe(SOURDOUGH_RIPE_MS - H - SOURDOUGH_FEED_MS);
    s = applyReward(s, 'a', { sessionId: 'p2', gameId: 'uno', outcome: 'win', opponent: 'medium', durationMs: 10 * 60_000 }, NOW + 2 * H).state;
    expect(nextRipeIn(s, NOW + 2 * H)).toBe(SOURDOUGH_RIPE_MS - 2 * H - SOURDOUGH_FEED_MS);
  });

  it('Stufen: Stufe n kostet n, +3 % je Stufe, höchstens 10, bleiben beim Aufstieg', () => {
    let s = started();
    // 20 Ansätze ernten (über viele Tage)
    for (let d = 1; d <= 8; d++) s = harvestSourdough(s, 'a', NOW + d * 3 * SOURDOUGH_RIPE_MS).state;
    const units = sourdoughBalance(s);
    expect(units).toBe(sourdoughUnits(24));
    const base = buildingRate(s, 'oven', 1);
    s = levelUp(s, 'a', 'oven');
    expect(levelOf(s, 'oven')).toBe(1);
    expect(sourdoughBalance(s)).toBe(units - 1);
    expect(buildingRate(s, 'oven', 1) / base).toBeCloseTo(1.03, 2);
    s = levelUp(levelUp(s, 'a', 'oven'), 'a', 'oven');
    expect(levelOf(s, 'oven')).toBe(3);
    expect(sourdoughBalance(s)).toBe(units - levelCost(1) - levelCost(2) - levelCost(3));
    const risen = rise({ ...s, devices: { ...s.devices, a: { ...s.devices.a!, earned: 1e12 } } }, 'a', NOW);
    expect(levelOf(risen, 'oven')).toBe(3);
    expect(sourdoughBalance(risen)).toBe(sourdoughBalance(s));
    expect(earnedAchievements(s)).toEqual(expect.arrayContaining(['erster-ansatz', 'erste-stufe']));
  });

  it('ohne genug Ansätze und über Stufe 10 nichts', () => {
    const s = started();
    expect(canLevelUp(s, 'oven')).toBe(false);
    expect(levelUp(s, 'a', 'oven')).toBe(s);
    const full = { ...s, devices: { ...s.devices, a: { ...s.devices.a!, levels: { oven: LEVEL_MAX }, sourdough: { ...s.devices.a!.sourdough!, harvested: 500 } } } };
    expect(canLevelUp(full, 'oven')).toBe(false);
  });

  it('Abgleich: kommutativ, idempotent, nichts geht verloren; Bereinigung', () => {
    const base = started();
    const two: BrezelbachState = { ...base, devices: { ...base.devices, b: { earned: 0, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} } } };
    const a = harvestSourdough(two, 'a', NOW + SOURDOUGH_RIPE_MS).state;
    const b = harvestSourdough(two, 'b', NOW + 2 * SOURDOUGH_RIPE_MS).state;
    const ab = mergeBrezelbach(a, b);
    expect(JSON.stringify(mergeBrezelbach(b, a))).toBe(JSON.stringify(ab));
    expect(JSON.stringify(mergeBrezelbach(ab, ab))).toBe(JSON.stringify(ab));
    expect(sourdoughBalance(ab)).toBe(3);
    const clean = sanitizeBrezelbach(JSON.parse(JSON.stringify(ab)));
    expect(sourdoughBalance(clean)).toBe(3);
    const dirty = sanitizeBrezelbach({ version: 1, devices: { a: { levels: { oven: 99, foo: 2 }, sourdough: { started: 'x', harvested: -3, fed: ['nope'] } } }, credited: [] });
    expect(dirty.devices.a!.levels).toEqual({ oven: LEVEL_MAX });
    expect(dirty.devices.a!.sourdough).toBeUndefined();
  });
});
