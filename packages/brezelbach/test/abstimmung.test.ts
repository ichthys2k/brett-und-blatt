import { describe, expect, it } from 'vitest';
import { UPGRADES, UPGRADE_TIERS, buy, buyUpgrade, buildingRate, createBrezelbach, upgradeAvailable, upgradeById } from '../src';
import { simulate } from './sim';

/** Gemessen mit `sim.ts` vor der Änderung (#878): Stunden bis eraEarned 1e9 (Städtchen) und 1e11 (Stadt). */
const BEFORE = { staedtchen: 3.664, stadt: 10.296 };

describe('Weitere Verbesserungsstufen und dorfweite Verbesserungen (#878)', () => {
  it('acht Stufen je Gebäude, 16 × 8 + 6 Synergien + 6 Klick + 8 Dorf + 6 Hinze Verbesserungen', () => {
    expect(UPGRADE_TIERS).toHaveLength(8);
    expect(UPGRADES).toHaveLength(16 * 8 + 6 + 6 + 8 + 6);
    expect(new Set(UPGRADES.map((u) => u.id)).size).toBe(UPGRADES.length);
    expect(new Set(UPGRADES.map((u) => u.name)).size).toBe(UPGRADES.length);
  });

  it('dorfweite Verbesserung: Schwelle über eraEarned, wirkt auf jedes Gebäude', () => {
    let s = createBrezelbach();
    s.devices.a = { earned: 9_999, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
    const v = upgradeById('village-1')!;
    expect(upgradeAvailable(s, v)).toBe(false);
    s.devices.a.earned = 1e6;
    s = buy(s, 'a', 'dough-bowl', 1);
    const before = buildingRate(s, 'dough-bowl');
    s = buyUpgrade(s, 'a', 'village-1');
    expect(buildingRate(s, 'dough-bowl')).toBeCloseTo(before * 1.05);
  });

  it('Simulation: Städtchen bei 60–100 % der alten Zeit, mit wenigen Rechenschritten', () => {
    const r = simulate();
    // Ereignisweise gerechnet: höchstens ein Zeitschritt je Kauf und ein paar für lange Pausen, im Sekundentakt wären es
    // Zehntausende. Gezählt statt gestoppt, damit ein ausgelasteter Rechner das Ergebnis nicht ändert.
    expect(r.ticks).toBeLessThanOrEqual(r.buys + 10);
    expect(r.buys).toBeLessThan(1_000);
    expect(r.hours).toHaveLength(2);
    expect(r.hours[0]! / BEFORE.staedtchen).toBeGreaterThanOrEqual(0.6);
    expect(r.hours[0]! / BEFORE.staedtchen).toBeLessThanOrEqual(1);
    expect(r.hours[1]! / BEFORE.stadt).toBeGreaterThanOrEqual(0.6);
    expect(r.hours[1]! / BEFORE.stadt).toBeLessThanOrEqual(1);
  });
});
