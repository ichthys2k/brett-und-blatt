import { describe, expect, it } from 'vitest';
import { HOF_BOOST_CAP, buildingRate, buy, createBrezelbach, hofBoostPercent, mergeBrezelbach, sanitizeBrezelbach, setHofBoost, type BrezelbachState } from '../src';

const NOW = new Date(2027, 0, 10, 12).getTime();

function baking(): BrezelbachState {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e12, spent: 0, clicks: 0, bought: {}, lastTick: NOW, days: {} };
  return buy(s, 'a', 'mill', 3);
}

describe('Zutaten vom Hof (H4)', () => {
  it('die Prozent lassen die Gebäudeart mehr backen', () => {
    const s = baking();
    const base = buildingRate(s, 'mill');
    const boosted = setHofBoost(s, 'a', 'mill', 10);
    expect(hofBoostPercent(boosted, 'mill')).toBe(10);
    expect(buildingRate(boosted, 'mill')).toBeGreaterThan(base);
    expect(buildingRate(boosted, 'oven')).toBe(buildingRate(s, 'oven'));
  });

  it('nur steigend, höchstens bis zur Obergrenze', () => {
    let s = setHofBoost(baking(), 'a', 'mill', 8);
    expect(setHofBoost(s, 'a', 'mill', 5)).toBe(s);
    s = setHofBoost(s, 'a', 'mill', 999);
    expect(hofBoostPercent(s, 'mill')).toBe(HOF_BOOST_CAP);
  });

  it('Abgleich: der größere Wert gilt, kommutativ und idempotent; Bereinigung', () => {
    const a = setHofBoost(baking(), 'a', 'mill', 5);
    const b = setHofBoost(baking(), 'b', 'mill', 13);
    const m = mergeBrezelbach(a, b);
    expect(hofBoostPercent(m, 'mill')).toBe(13);
    expect(hofBoostPercent(mergeBrezelbach(b, a), 'mill')).toBe(13);
    expect(hofBoostPercent(mergeBrezelbach(m, m), 'mill')).toBe(13);
    const dirty = sanitizeBrezelbach({ version: 1, devices: { a: { hofBoost: { mill: 999, oven: -3, unfug: 5 } } }, credited: [] });
    expect(dirty.devices.a!.hofBoost).toEqual({ mill: HOF_BOOST_CAP });
  });
});
