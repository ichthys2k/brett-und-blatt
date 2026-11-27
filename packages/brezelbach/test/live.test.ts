import { describe, expect, it } from 'vitest';
import { GUILD_DAY_MS, OFFLINE_CAP_SECONDS, balance, buy, click, createBrezelbach, formatPretzels, formatPretzelsLive, liveStock, liveValue, startGuildDay, tick, type BrezelbachState } from '../src';

const NOW = Date.UTC(2026, 10, 27, 12, 0, 0);

const village = (earned = 1000): BrezelbachState => {
  let s = click(createBrezelbach(), 'a');
  s = { ...s, devices: { a: { ...s.devices.a!, earned, lastTick: NOW } } };
  return buy(s, 'a', 'dough-bowl', 10);
};

describe('Vorrat live (#850)', () => {
  it('ist eine Gerade: stimmt mit der Gutschrift von `tick` überein', () => {
    const s = village();
    const live = liveStock(s, 'a', NOW);
    for (const seconds of [0, 1, 7.5, 3600]) {
      const t = tick(s, 'a', NOW + seconds * 1000).state;
      expect(liveValue(live, NOW + seconds * 1000)).toBeCloseTo(balance(t), 6);
    }
  });

  it('ohne Ertrag oder ohne Uhr wächst nichts', () => {
    expect(liveStock(createBrezelbach(), 'a', NOW).rate).toBe(0);
    const s = click(createBrezelbach(), 'a');
    expect(liveValue(liveStock(s, 'a', NOW), NOW + 60_000)).toBe(1);
  });

  it('wechselt den Ertrag am Ende eines Zunfttags', () => {
    const s = startGuildDay(village(), 'a', 'baker', NOW);
    const live = liveStock(s, 'a', NOW);
    expect(live.until).toBe(NOW + GUILD_DAY_MS);
    expect(live.rate).toBeCloseTo(2 * liveStock(village(), 'a', NOW).rate, 1);
    // nach `until` wird neu gelegt, der Wert bleibt stetig
    const after = liveStock(tick(s, 'a', NOW + GUILD_DAY_MS + 5000).state, 'a', NOW + GUILD_DAY_MS + 5000);
    expect(after.rate).toBeCloseTo(liveStock(village(), 'a', NOW).rate, 1);
    expect(liveValue(live, NOW + GUILD_DAY_MS)).toBeCloseTo(balance(tick(s, 'a', NOW + GUILD_DAY_MS).state), 6);
  });

  it('hält an der Obergrenze der Abwesenheit', () => {
    const s = village();
    const live = liveStock(s, 'a', NOW);
    expect(live.until).toBe(NOW + OFFLINE_CAP_SECONDS * 1000);
    const late = liveStock(s, 'a', NOW + (OFFLINE_CAP_SECONDS + 100) * 1000);
    expect(late.rate).toBe(0);
    expect(late.base).toBeCloseTo(balance(tick(s, 'a', NOW + OFFLINE_CAP_SECONDS * 1000).state), 6);
  });

  it('rechnet bei riesigen Zahlen ohne Mehraufwand und zeigt mehr Stellen', () => {
    let s = village(1e30);
    s = { ...s, devices: { a: { ...s.devices.a!, bought: { 'royal-bakery': 5000 } } } };
    const live = liveStock(s, 'a', NOW);
    expect(Number.isFinite(liveValue(live, NOW + 1000))).toBe(true);
    expect(formatPretzelsLive(2_352_100)).toBe('2,352 Mio.');
    expect(formatPretzels(2_352_100)).toBe('2,35 Mio.');
    expect(formatPretzelsLive(12_345)).toBe(formatPretzels(12_345));
    expect(formatPretzelsLive(1.5e40)).toBe(formatPretzels(1.5e40));
  });
});
