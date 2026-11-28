import { describe, expect, it } from 'vitest';
import {
  HINZE_ARRIVES,
  HINZE_STEPS,
  RESIDENTS,
  STAMPBOOK_MAX,
  arrivedResidents,
  bookStampCount,
  buildingRate,
  buyUpgrade,
  canBuyUpgrade,
  createBrezelbach,
  earnedAchievements,
  mergeBrezelbach,
  percentPerStroke,
  recordBookStamps,
  rise,
  sanitizeBrezelbach,
  stampBookFactor,
  upgradeAvailable,
  upgradeById,
  type BrezelbachState,
} from '../src';

const NOW = new Date(2026, 10, 28, 12).getTime();

const rich = (): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e13, spent: 0, clicks: 0, bought: { oven: 5 }, lastTick: NOW, days: {} };
  return s;
};

describe('Stempelbuch und Hinze der Kater (#939)', () => {
  it('Striche wachsen nur, bleiben beim Aufstieg und gleichen sich mit dem Maximum ab', () => {
    let s = recordBookStamps(rich(), 'a', 12);
    expect(bookStampCount(s)).toBe(12);
    expect(recordBookStamps(s, 'a', 5)).toBe(s);
    s = recordBookStamps(s, 'a', 30);
    expect(bookStampCount(s)).toBe(30);
    expect(bookStampCount(rise(s, 'a', NOW))).toBe(30);
    const other = recordBookStamps({ ...rich(), devices: { b: { ...rich().devices.a! } } }, 'b', 44);
    expect(bookStampCount(mergeBrezelbach(s, other))).toBe(44);
    expect(bookStampCount(mergeBrezelbach(other, s))).toBe(44);
    expect(bookStampCount(sanitizeBrezelbach(JSON.parse(JSON.stringify(s))))).toBe(30);
    expect(bookStampCount(sanitizeBrezelbach({ version: 1, devices: { a: { bookStamps: -4 } }, credited: [] }))).toBe(0);
    expect(bookStampCount(recordBookStamps(rich(), 'a', 1e9))).toBe(100_000);
  });

  it('Hinze zieht bei zehn Strichen ein und hat einen Winterspruch', () => {
    expect(RESIDENTS.some((r) => r.id === 'hinze')).toBe(true);
    expect(arrivedResidents(recordBookStamps(rich(), 'a', HINZE_ARRIVES - 1))).not.toContain('hinze');
    expect(arrivedResidents(recordBookStamps(rich(), 'a', HINZE_ARRIVES))).toContain('hinze');
  });

  it('sechs Verbesserungen, freigeschaltet nach Strichen', () => {
    expect(HINZE_STEPS.map((h) => h.threshold)).toEqual([10, 25, 50, 100, 200, 350]);
    let s = rich();
    expect(upgradeAvailable(s, upgradeById('hinze-1')!)).toBe(false);
    s = recordBookStamps(s, 'a', 25);
    expect(upgradeAvailable(s, upgradeById('hinze-1')!)).toBe(true);
    expect(upgradeAvailable(s, upgradeById('hinze-2')!)).toBe(true);
    expect(upgradeAvailable(s, upgradeById('hinze-3')!)).toBe(false);
  });

  it('der Ertrag wächst mit Strichen und dem höchsten gekauften Hinze', () => {
    expect(percentPerStroke([])).toBe(0);
    expect(percentPerStroke(['hinze-1', 'hinze-3'])).toBe(0.15);
    expect(stampBookFactor(100, ['hinze-4'])).toBeCloseTo(1.25, 8);
    expect(stampBookFactor(10_000, ['hinze-6'])).toBeCloseTo(1 + (STAMPBOOK_MAX * 0.5) / 100, 8);
    let s = recordBookStamps(rich(), 'a', 100);
    const before = buildingRate(s, 'oven', 1);
    expect(canBuyUpgrade(s, 'hinze-1')).toBe(true);
    s = buyUpgrade(s, 'a', 'hinze-1');
    expect(buildingRate(s, 'oven', 1) / before).toBeCloseTo(1 + (100 * 0.05) / 100, 6);
    s = buyUpgrade(s, 'a', 'hinze-2');
    expect(buildingRate(s, 'oven', 1) / before).toBeCloseTo(1 + (100 * 0.1) / 100, 6);
    // ohne Striche keine Wirkung
    const flat = buyUpgrade(recordBookStamps(rich(), 'a', 10), 'a', 'hinze-1');
    expect(buildingRate(flat, 'oven', 1) / buildingRate(rich(), 'oven', 1)).toBeCloseTo(1 + (10 * 0.05) / 100, 6);
  });

  it('Stempel „Dickes Stempelbuch“ bei hundert Strichen', () => {
    expect(earnedAchievements(recordBookStamps(rich(), 'a', 99))).not.toContain('dickes-buch');
    expect(earnedAchievements(recordBookStamps(rich(), 'a', 100))).toContain('dickes-buch');
  });
});
