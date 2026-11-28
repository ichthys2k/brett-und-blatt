import { describe, expect, it } from 'vitest';
import {
  AWAY_STEP_MS,
  STAFF,
  STAFF_MAX,
  awayBoundaries,
  awayFactorAt,
  awayTotalMs,
  awayWarmMs,
  buy,
  createBrezelbach,
  hireStaff,
  liveStock,
  mergeBrezelbach,
  production,
  rise,
  sanitizeBrezelbach,
  staffLevel,
  startGuildDay,
  tick,
  type BrezelbachState,
} from '../src';

const NOW = new Date(2026, 10, 28, 12).getTime();
const MIN = 60_000;
const HOUR = 60 * MIN;

function baking(): BrezelbachState {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e9, spent: 0, clicks: 0, bought: {}, lastTick: NOW, days: {} };
  return buy(s, 'a', 'oven', 1);
}

const oneMinute = (s: BrezelbachState) => tick(s, 'a', NOW + MIN).gained;

describe('Die Öfen kühlen in der Abwesenheit ab (#943)', () => {
  it('Grundregel: 15 Minuten voll, dann 75, 50, 25 %, danach kalt', () => {
    expect(awayFactorAt(0, 0)).toBe(1);
    expect(awayFactorAt(0, 15 * MIN - 1)).toBe(1);
    expect(awayFactorAt(0, 15 * MIN)).toBe(0.75);
    expect(awayFactorAt(0, 30 * MIN)).toBe(0.5);
    expect(awayFactorAt(0, 45 * MIN)).toBe(0.25);
    expect(awayFactorAt(0, 60 * MIN)).toBe(0);
    expect(awayTotalMs(0)).toBe(60 * MIN);
    expect(awayBoundaries(0)).toEqual([15 * MIN, 30 * MIN, 45 * MIN, 60 * MIN]);
  });

  it('neun Stufen, die volle Phase wächst bis 48 Stunden', () => {
    expect(STAFF).toHaveLength(9);
    expect(STAFF.map((s) => s.fullMs / MIN)).toEqual([15, 30, 60, 120, 240, 480, 720, 1440, 2880]);
    expect(awayFactorAt(STAFF_MAX, 47 * HOUR)).toBe(1);
    expect(awayFactorAt(STAFF_MAX, 48 * HOUR + AWAY_STEP_MS - 1)).toBe(0.75);
    expect(awayWarmMs(STAFF_MAX, 100 * HOUR)).toBe(48 * HOUR + 45 * MIN);
  });

  it('auf der offenen Seite (Lücken von Sekunden) backen die Öfen voll', () => {
    let s = baking();
    let gained = 0;
    for (let i = 1; i <= 120; i++) {
      const r = tick(s, 'a', NOW + i * 1000);
      s = r.state;
      gained += r.gained;
    }
    expect(gained).toBeCloseTo(production(s) * 120, 6);
  });

  it('eine lange Lücke bringt nur die Abkühl-Phasen; ohne Stufe 37,5 Minuten Vollertrag', () => {
    const s = baking();
    const base = oneMinute(s);
    const r = tick(s, 'a', NOW + 5 * HOUR);
    expect(r.capped).toBe(true);
    expect(r.seconds).toBe(3600);
    expect(r.gained).toBeCloseTo(base * 37.5, 6);
  });

  it('Angestellte verlängern die volle Phase: Stufe 3 (2 Std.) backt zwei Stunden voll', () => {
    const s = hireStaff(baking(), 'a', 3);
    const base = oneMinute(s);
    const r = tick(s, 'a', NOW + 2 * HOUR);
    expect(r.gained).toBeCloseTo(base * 120, 6);
    expect(r.capped).toBe(false);
    const long = tick(s, 'a', NOW + 10 * HOUR);
    expect(long.capped).toBe(true);
    // 2 Std. voll, danach 75, 50 und 25 % je 15 Minuten = 142,5 Minuten Vollertrag
    expect(long.gained).toBeCloseTo(base * 142.5, 6);
  });

  it('Zunfttag zählt in jeder Phase mit und der Faktor kommt obendrauf', () => {
    let s = baking();
    s = startGuildDay(s, 'a', 'baker', NOW);
    const base = production(s);
    // Zunfttag läuft 30 Minuten: 15 min ×2·1, 15 min ×2·0,75, danach ×1·0,5 (15 min), ×1·0,25 (15 min)
    const r = tick(s, 'a', NOW + 2 * HOUR);
    expect(r.gained).toBeCloseTo(base * 60 * (15 * 2 + 15 * 2 * 0.75 + 15 * 0.5 + 15 * 0.25), 5);
  });

  it('Live-Vorrat: Rate fällt an den Grenzen, bei kalten Öfen 0', () => {
    const s = baking();
    const warm = liveStock(s, 'a', NOW);
    expect(warm.until).toBe(NOW + 15 * MIN);
    const cooler = liveStock(s, 'a', NOW + 20 * MIN);
    expect(cooler.rate).toBeCloseTo(warm.rate * 0.75, 8);
    expect(cooler.until).toBe(NOW + 30 * MIN);
    expect(liveStock(s, 'a', NOW + 2 * HOUR).rate).toBe(0);
  });

  it('Abgleich: die höchste Stufe zählt, sie bleibt beim Aufstieg; Bereinigung', () => {
    const a = hireStaff(baking(), 'a', 2);
    const b = hireStaff({ ...baking(), devices: { b: { ...baking().devices.a! } } }, 'b', 5);
    expect(staffLevel(mergeBrezelbach(a, b))).toBe(5);
    expect(staffLevel(mergeBrezelbach(b, a))).toBe(5);
    expect(staffLevel(hireStaff(a, 'a', 1))).toBe(2);
    expect(staffLevel(rise(a, 'a', NOW))).toBe(2);
    expect(staffLevel(sanitizeBrezelbach({ version: 1, devices: { a: { staff: 99 } }, credited: [] }))).toBe(STAFF_MAX);
    expect(staffLevel(sanitizeBrezelbach({ version: 1, devices: { a: { staff: 'x' } }, credited: [] }))).toBe(0);
  });
});
