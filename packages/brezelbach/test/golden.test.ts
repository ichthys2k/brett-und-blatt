import { describe, expect, it } from 'vitest';
import {
  GOLDEN_GAP_MS,
  GOLDEN_PER_DAY,
  GOLDEN_RETRY_MS,
  bookReward,
  buy,
  canClaimGolden,
  claimGolden,
  createBrezelbach,
  earnedAchievements,
  goldenDelay,
  goldenTotal,
  goldenToday,
  goldenValue,
  mergeBrezelbach,
  dayKey,
  rise,
  sanitizeBrezelbach,
  secondsOn,
  type BrezelbachState,
} from '../src';

const NOW = new Date(2026, 10, 27, 12).getTime();
const DAY = 24 * 3600 * 1000;

const rich = (extra = 0): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e9 + extra, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
  return s;
};

describe('Goldene Mutschel (#883)', () => {
  it('Wert: mindestens 50, sonst 5 Minuten Produktion, laufender Zunfttag zählt mit', () => {
    expect(goldenValue(createBrezelbach(), NOW)).toBe(50);
    let s = buy(rich(), 'a', 'oven', 1);
    const rate = 0.8 * (1 + earnedLen(s) / 100);
    expect(goldenValue(s, NOW)).toBeCloseTo(Math.max(rate * 300, 50), 5);
    s = { ...s, devices: { ...s.devices, a: { ...s.devices.a!, guildUntil: { baker: NOW + 1000 } } } };
    expect(goldenValue(s, NOW)).toBeGreaterThan(goldenValue(s, NOW + 5000));
  });

  it('sechs am Tag, die siebte ohne Wirkung, am nächsten Tag wieder', () => {
    let s = rich();
    for (let i = 0; i < GOLDEN_PER_DAY; i++) {
      expect(canClaimGolden(s, NOW)).toBe(true);
      s = claimGolden(s, 'a', NOW).state;
    }
    expect(goldenToday(s, dayKey(NOW))).toBe(6);
    const seventh = claimGolden(s, 'a', NOW);
    expect(seventh.pretzels).toBe(0);
    expect(seventh.state).toBe(s);
    expect(canClaimGolden(s, NOW + DAY)).toBe(true);
  });

  it('zwei Geräte: Summe zählt, Abgleich verliert nichts, Aufstieg lässt den Lebenszähler', () => {
    const base = rich();
    base.devices.b = { ...base.devices.a! };
    let a = claimGolden(claimGolden(base, 'a', NOW).state, 'a', NOW).state;
    const b = claimGolden(base, 'b', NOW).state;
    expect(goldenToday(mergeBrezelbach(a, b), dayKey(NOW))).toBe(3);
    a = mergeBrezelbach(a, b);
    expect(goldenTotal(a)).toBe(3);
    expect(goldenTotal(rise(a, 'a', NOW))).toBe(3);
    const m = mergeBrezelbach(rise(a, 'a', NOW), b);
    expect(goldenTotal(m)).toBeGreaterThanOrEqual(3);
  });

  it('Tagesration der Backzeit bleibt unberührt', () => {
    let s = bookReward(rich(), 'a', { sessionId: 'x', gameId: 'skat', seconds: 100, pretzels: 1, now: NOW });
    s = claimGolden(s, 'a', NOW).state;
    expect(secondsOn(s, dayKey(NOW))).toBe(100);
  });

  it('Wartezeiten aus der Zahl 0..1', () => {
    expect(goldenDelay(0, false)).toBe(GOLDEN_GAP_MS[0]);
    expect(goldenDelay(1, false)).toBe(GOLDEN_GAP_MS[1]);
    expect(goldenDelay(1, true)).toBe(GOLDEN_RETRY_MS[1]);
    expect(goldenDelay(0, true)).toBe(2 * 60_000);
    expect(goldenDelay(0, false)).toBe(4 * 60_000);
  });

  it('Stempel und Bereinigung', () => {
    expect(earnedAchievements(claimGolden(rich(), 'a', NOW).state)).toContain('goldene-brezel');
    const dirty = sanitizeBrezelbach({ version: 1, devices: { a: { goldenCount: -1, days: { '2026-11-27': { seconds: 1, games: {}, golden: 'x' } } } }, credited: [] });
    expect(dirty.devices.a!.goldenCount).toBeUndefined();
    expect(dirty.devices.a!.days['2026-11-27']!.golden).toBeUndefined();
    const ok = sanitizeBrezelbach(JSON.parse(JSON.stringify(claimGolden(rich(), 'a', NOW).state)));
    expect(goldenTotal(ok)).toBe(1);
  });
});

function earnedLen(s: BrezelbachState): number {
  return earnedAchievements(s).length;
}
