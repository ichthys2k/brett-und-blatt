import { describe, expect, it } from 'vitest';
import { GUILD_DAY_MS, awayTotalMs, balance, buy, click, createBrezelbach, formatPretzels, formatPretzelsLive, liveStock, liveValue, startGuildDay, tick, type BrezelbachState } from '../src';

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
    for (const seconds of [0, 1, 7.5, 600]) {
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
    // Die Öfen kühlen nach 15 Minuten ab (#943): das ist die nächste Grenze vor dem Ende des Zunfttags.
    expect(live.until).toBe(NOW + 15 * 60_000);
    expect(live.rate).toBeCloseTo(2 * liveStock(village(), 'a', NOW).rate, 1);
    // Auf der offenen Seite beginnt jede Sekunde eine neue Lücke: nach `until` bleibt der Zunfttag, bis er endet.
    let open = tick(s, 'a', NOW + GUILD_DAY_MS - 1000).state;
    open = tick(open, 'a', NOW + GUILD_DAY_MS - 500).state;
    expect(liveStock(open, 'a', NOW + GUILD_DAY_MS - 500).until).toBe(NOW + GUILD_DAY_MS);
    const after = liveStock(tick(open, 'a', NOW + GUILD_DAY_MS + 5000).state, 'a', NOW + GUILD_DAY_MS + 5000);
    expect(after.rate).toBeCloseTo(liveStock(village(), 'a', NOW).rate, 1);
    expect(liveValue(live, NOW + 10 * 60_000)).toBeCloseTo(balance(tick(s, 'a', NOW + 10 * 60_000).state), 6);
  });

  it('hält, wenn die Öfen erkaltet sind (#943)', () => {
    const s = village();
    const live = liveStock(s, 'a', NOW);
    expect(live.until).toBe(NOW + 15 * 60_000);
    const total = awayTotalMs(0);
    const late = liveStock(s, 'a', NOW + total + 100_000);
    expect(late.rate).toBe(0);
    expect(late.base).toBeCloseTo(balance(tick(s, 'a', NOW + total).state), 6);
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

  it('zeigt gleich viele Stellen, auch wenn die letzte eine Null ist (Breite der Kopfzeile bleibt stabil)', () => {
    expect(formatPretzelsLive(2_350_000)).toBe('2,350 Mio.');
    expect(formatPretzelsLive(23_500_000)).toBe('23,50 Mio.');
    expect(formatPretzelsLive(235_000_000)).toBe('235,0 Mio.');
    expect(formatPretzelsLive(7)).toBe('7,0');
    expect(formatPretzelsLive(7.04)).toBe('7,0');
    expect(formatPretzelsLive(0)).toBe('0,0');
  });
});

describe('Zeitstempel aus der Zukunft', () => {
  const future = (days: number): BrezelbachState => {
    const s = village();
    return { ...s, devices: { a: { ...s.devices.a!, lastTick: NOW + days * 86_400_000 } } };
  };

  it('halten das Backen nicht an: nach dem ersten Takt wächst der Vorrat wieder', () => {
    let s = future(5);
    s = tick(s, 'a', NOW).state; // setzt den Zeitstempel auf die Gegenwart zurück
    expect(s.devices.a!.lastTick).toBe(NOW);
    const before = balance(s);
    s = tick(s, 'a', NOW + 1000).state;
    expect(balance(s)).toBeGreaterThan(before);
  });

  it('die Anzeige fällt nicht jede Sekunde zurück: die Gerade passt zur Gutschrift', () => {
    const s = tick(future(5), 'a', NOW).state;
    const live = liveStock(s, 'a', NOW);
    expect(live.rate).toBeGreaterThan(0);
    expect(liveValue(live, NOW + 1000)).toBeCloseTo(balance(tick(s, 'a', NOW + 1000).state), 6);
  });

  it('ein Gerät mit vorgehender Uhr (mehr als eine Minute) zählt nicht als jüngster Takt', () => {
    const s = village();
    const mixed: BrezelbachState = { ...s, devices: { a: { ...s.devices.a!, lastTick: NOW }, b: { ...s.devices.a!, lastTick: NOW + 3 * 86_400_000 } } };
    const t = tick(mixed, 'a', NOW + 10_000);
    expect(t.gained).toBeGreaterThan(0);
  });
});
