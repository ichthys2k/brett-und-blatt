import { describe, expect, it } from 'vitest';
import {
  GLOW_FACTOR,
  GLOW_MS,
  GOLDEN_EFFECTS,
  GUILD_DAY_MAX_AHEAD_MS,
  HANDS_FACTOR,
  HANDS_MS,
  boostUntil,
  buy,
  claimGolden,
  clickValue,
  createBrezelbach,
  extendBoost,
  guildDayUntil,
  liveStock,
  mergeBrezelbach,
  nextGoldenEffect,
  plannedGoldenEffect,
  production,
  rise,
  runningBoosts,
  sanitizeBrezelbach,
  startBoost,
  startGuildDay,
  tick,
  type BrezelbachState,
} from '../src';

const NOW = new Date(2026, 10, 28, 12).getTime();
const DAY = 24 * 3600 * 1000;

/** Ein Stand mit Ertrag (ein Backofen) und gestellter Uhr. */
function baking(): BrezelbachState {
  let s = createBrezelbach();
  s.devices.a = { earned: 1e9, spent: 0, clicks: 0, bought: {}, lastTick: NOW, days: {} };
  s = buy(s, 'a', 'oven', 1);
  return s;
}

/** Holt so viele goldene Brezeln ab (über mehrere Tage, damit die Tagesgrenze nicht greift). */
function claimMany(s: BrezelbachState, n: number): BrezelbachState {
  for (let i = 0; i < n; i++) s = claimGolden(s, 'a', NOW - (i + 1) * DAY).state;
  return s;
}

describe('Goldene Brezel: wechselnde Wirkungen (#925)', () => {
  it('feste Reihenfolge: Goldsegen, Ofenglut, Flinke Hände, Zunftsegen, dann von vorn', () => {
    let s = baking();
    const seen: string[] = [];
    for (let i = 0; i < 8; i++) {
      const r = claimGolden(s, 'a', NOW + i * DAY);
      seen.push(r.effect!);
      s = r.state;
    }
    expect(seen).toEqual([...GOLDEN_EFFECTS, ...GOLDEN_EFFECTS]);
  });

  it('Goldsegen bringt Brezeln, die anderen keine sofort', () => {
    const s = baking();
    expect(claimGolden(s, 'a', NOW).pretzels).toBeGreaterThan(0);
    expect(claimGolden(claimMany(s, 1), 'a', NOW).pretzels).toBe(0);
  });

  it('Ofenglut: Produktion ×3 für eine Minute, auch beim Klick-Anteil', () => {
    const s = claimMany(baking(), 1);
    expect(plannedGoldenEffect(s)).toBe('glow');
    const base = production(s, NOW);
    const r = claimGolden(s, 'a', NOW);
    expect(r.effect).toBe('glow');
    expect(r.until).toBe(NOW + GLOW_MS);
    expect(production(r.state, NOW + 1000)).toBeCloseTo(base * GLOW_FACTOR, 8);
    expect(production(r.state, NOW + GLOW_MS)).toBeCloseTo(base, 8);
    expect(production(r.state)).toBeCloseTo(base, 8);
  });

  it('Flinke Hände: Klickwert ×10 für 20 Sekunden', () => {
    const s = claimMany(baking(), 2);
    const before = clickValue(s, NOW);
    const r = claimGolden(s, 'a', NOW);
    expect(r.effect).toBe('hands');
    expect(clickValue(r.state, NOW + 1000)).toBeCloseTo(before * HANDS_FACTOR, 8);
    expect(clickValue(r.state, NOW + HANDS_MS + 1)).toBeCloseTo(before, 8);
  });

  it('Zunftsegen: die fleißigste Zunft feiert, sonst wird er zum Goldsegen', () => {
    const s = claimMany(baking(), 3);
    const r = claimGolden(s, 'a', NOW);
    expect(r.effect).toBe('guild');
    expect(r.guild).toBe('baker');
    expect(guildDayUntil(r.state, 'baker')).toBeGreaterThan(NOW);
    // Reicht der Zunfttag schon bis zur Obergrenze voraus, gibt es stattdessen einen Goldsegen.
    let full = s;
    for (let i = 0; i < 6; i++) full = startGuildDay(full, 'a', 'baker', NOW);
    expect(guildDayUntil(full, 'baker')).toBe(NOW + GUILD_DAY_MAX_AHEAD_MS);
    const g = claimGolden(full, 'a', NOW);
    expect(g.effect).toBe('gift');
    expect(g.pretzels).toBeGreaterThan(0);
  });

  it('ohne Produktion werden Ofenglut und Zunftsegen zum Goldsegen', () => {
    let s = createBrezelbach();
    s = claimGolden(s, 'a', NOW - DAY).state;
    expect(plannedGoldenEffect(s)).toBe('glow');
    expect(nextGoldenEffect(s, NOW)).toBe('gift');
    expect(claimGolden(s, 'a', NOW).pretzels).toBe(50);
  });

  it('Kombo: Ofenglut und Zunfttag stapeln sich', () => {
    let s = startGuildDay(claimMany(baking(), 1), 'a', 'baker', NOW);
    s = claimGolden(s, 'a', NOW).state;
    // Grundertrag ohne Zunfttag und Schub (Stempel wie „Zunfttag“ zählen schon mit).
    const base = production(s);
    expect(production(s, NOW + 1000)).toBeCloseTo(base * 2 * GLOW_FACTOR, 8);
  });

  it('tick zählt die Ofenglut nur, solange sie läuft', () => {
    let s = claimMany(baking(), 1);
    s = tick(s, 'a', NOW).state;
    const base = production(s);
    s = claimGolden(s, 'a', NOW).state;
    const r = tick(s, 'a', NOW + 2 * GLOW_MS);
    // eine Minute ×3, eine Minute ×1
    expect(r.gained).toBeCloseTo(base * (GLOW_MS / 1000) * (GLOW_FACTOR + 1), 6);
  });

  it('Live-Vorrat rechnet am Ende der Ofenglut neu', () => {
    let s = claimMany(baking(), 1);
    s = tick(s, 'a', NOW).state;
    s = claimGolden(s, 'a', NOW).state;
    expect(liveStock(s, 'a', NOW + 1000).until).toBe(NOW + GLOW_MS);
  });

  it('ein laufender Schub verlängert sich, höchstens drei Dauern voraus', () => {
    expect(extendBoost('glow', 0, NOW)).toBe(NOW + GLOW_MS);
    expect(extendBoost('glow', NOW + GLOW_MS, NOW)).toBe(NOW + 2 * GLOW_MS);
    expect(extendBoost('glow', NOW + 3 * GLOW_MS, NOW)).toBe(NOW + 3 * GLOW_MS);
    let s = baking();
    for (let i = 0; i < 5; i++) s = startBoost(s, 'a', 'hands', NOW);
    expect(boostUntil(s, 'hands')).toBe(NOW + 3 * HANDS_MS);
    expect(runningBoosts(s, NOW).map((b) => b.kind)).toEqual(['hands']);
  });

  it('Abgleich: das spätere Ende gilt, kommutativ; Bereinigung; Aufstieg räumt die Schübe', () => {
    const base = baking();
    const a = startBoost(base, 'a', 'glow', NOW);
    const b = startBoost({ ...base, devices: { ...base.devices, b: { ...base.devices.a! } } }, 'b', 'glow', NOW + 10_000);
    const ab = mergeBrezelbach(a, b);
    expect(boostUntil(ab, 'glow')).toBe(NOW + 10_000 + GLOW_MS);
    expect(boostUntil(mergeBrezelbach(b, a), 'glow')).toBe(boostUntil(ab, 'glow'));
    const clean = sanitizeBrezelbach(JSON.parse(JSON.stringify(ab)));
    expect(boostUntil(clean, 'glow')).toBe(boostUntil(ab, 'glow'));
    const dirty = sanitizeBrezelbach({ version: 1, devices: { a: { goldenUntil: { glow: 'x', hands: -5, foo: 7 } } }, credited: [] });
    expect(dirty.devices.a!.goldenUntil).toBeUndefined();
    expect(boostUntil(rise(a, 'a', NOW), 'glow')).toBe(0);
  });
});
