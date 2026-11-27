import { describe, expect, it } from 'vitest';
import {
  UPGRADES,
  BULK_MAX,
  balance,
  buy,
  canBuy,
  maxAffordable,
  priceOf,
  resolveAmount,
  buyUpgrade,
  click,
  clickValue,
  createBrezelbach,
  production,
  rise,
  upgradeAvailable,
  upgradeById,
  type BrezelbachState,
} from '../src';

/** Stand mit Vorrat und Klicks, ohne dass die Klicks echt gemacht werden müssen. */
function rich(clicks = 0, earned = 1e12): BrezelbachState {
  const s = createBrezelbach();
  s.devices.a = { earned, spent: 0, clicks, bought: {}, lastTick: 0, days: {} };
  return s;
}

describe('Klickkraft (#880)', () => {
  it('ohne Verbesserung bringt ein Klick 1', () => {
    const s = createBrezelbach();
    expect(clickValue(s)).toBe(1);
    expect(click(s, 'a').devices.a!.earned).toBe(1);
  });

  it('click-1 verdoppelt den Klick, erst ab 25 Klicks verfügbar', () => {
    const u = upgradeById('click-1')!;
    expect(upgradeAvailable(rich(24), u)).toBe(false);
    expect(upgradeAvailable(rich(25), u)).toBe(true);
    const s = buyUpgrade(rich(25), 'a', 'click-1');
    expect(clickValue(s)).toBe(2);
    expect(click(s, 'a').devices.a!.earned).toBe(s.devices.a!.earned + 2);
  });

  it('click-2 bringt 1 % der Produktion, auch mit Zunfttag', () => {
    let s = rich(100);
    s = buy(s, 'a', 'mill', 1);
    s = buyUpgrade(s, 'a', 'click-2');
    const rate = production(s);
    expect(clickValue(s)).toBeCloseTo(1 + rate / 100);
    s = { ...s, devices: { ...s.devices, a: { ...s.devices.a!, guildUntil: { miller: 10_000 } } } };
    expect(clickValue(s, 0)).toBeGreaterThan(clickValue(s, 20_000));
  });

  it('nach einem Aufstieg ist die Verbesserung weg, aber gleich wieder verfügbar', () => {
    let s = buyUpgrade(rich(25), 'a', 'click-1');
    s = rise(s, 'a', 0);
    expect(clickValue(s)).toBe(1);
    expect(upgradeAvailable(s, upgradeById('click-1')!)).toBe(true);
  });

  it('Kennungen und Namen bleiben eindeutig', () => {
    expect(new Set(UPGRADES.map((u) => u.id)).size).toBe(UPGRADES.length);
    expect(new Set(UPGRADES.map((u) => u.name)).size).toBe(UPGRADES.length);
  });
});

describe('Mehrfachkauf (#876)', () => {
  const withStock = (earned: number): BrezelbachState => {
    const s = createBrezelbach();
    s.devices.a = { earned, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
    return s;
  };

  it('maxAffordable passt genau zum Preis', () => {
    const base = withStock(0);
    const price7 = priceOf(base, 'oven', 7);
    expect(maxAffordable(withStock(price7), 'oven')).toBe(7);
    expect(maxAffordable(withStock(price7 - 1), 'oven')).toBe(6);
    expect(maxAffordable(withStock(0), 'oven')).toBe(0);
    expect(maxAffordable(withStock(-5), 'oven')).toBe(0);
    expect(maxAffordable(withStock(1e300), 'oven')).toBe(BULK_MAX);
  });

  it('Kauf mit Max macht den Vorrat nie negativ', () => {
    for (const earned of [10, 1234, 98765, 4e6]) {
      const s = withStock(earned);
      const n = resolveAmount(s, 'dough-bowl', 'max');
      const after = n > 0 ? buy(s, 'a', 'dough-bowl', n) : s;
      expect(balance(after)).toBeGreaterThanOrEqual(0);
      expect(canBuy(after, 'dough-bowl', 1)).toBe(false);
    }
  });
});
