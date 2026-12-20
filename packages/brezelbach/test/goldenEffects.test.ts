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
  GOLDEN_RAIN_SECONDS,
  drawGoldenEffect,
  focusGuild,
  goldenHash,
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

/** Ein Stand, bei dem die nächste goldene Brezel (jetzt, `NOW`) die gewünschte Wirkung zieht. */
function readyFor(effect: string, base: BrezelbachState = baking()): BrezelbachState {
  let s = claimMany(base, 1);
  for (let n = 1; n < 600; n++) {
    if (drawGoldenEffect(s, 'a', NOW) === effect) return s;
    s = claimGolden(s, 'a', NOW - (n + 1) * DAY).state;
  }
  throw new Error(`keine Ziehung für ${effect} gefunden`);
}

describe('Goldene Mutschel: Zufall bei der Wirkung (#925, #986)', () => {
  it('die erste goldene Mutschel ist immer ein Goldsegen', () => {
    for (const device of ['a', 'b', 'xyz']) expect(drawGoldenEffect(baking(), device, NOW)).toBe('gift');
  });

  it('die Ziehung ist reproduzierbar: gleiche Eingabe, gleiche Wirkung, auf jedem Gerät', () => {
    const s = claimMany(baking(), 3);
    expect(drawGoldenEffect(s, 'a', NOW)).toBe(drawGoldenEffect(s, 'a', NOW));
    expect(goldenHash('x')).toBe(goldenHash('x'));
    expect(goldenHash('x')).not.toBe(goldenHash('y'));
  });

  it('über viele Mutscheln kommen alle sieben Wirkungen vor, keine nimmt überhand', () => {
    const counts = new Map<string, number>();
    let s = claimMany(baking(), 1);
    for (let i = 0; i < 700; i++) {
      const effect = drawGoldenEffect(s, 'a', NOW + i * DAY);
      counts.set(effect, (counts.get(effect) ?? 0) + 1);
      s = claimGolden(s, 'a', NOW + i * DAY).state;
    }
    expect([...counts.keys()].sort()).toEqual([...GOLDEN_EFFECTS].sort());
    for (const n of counts.values()) expect(n).toBeGreaterThan(40);
  });

  it('verschiedene Geräte ziehen an gleichen Tagen unterschiedlich', () => {
    const s = claimMany(baking(), 2);
    const effects = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((d) => drawGoldenEffect(s, d, NOW)));
    expect(effects.size).toBeGreaterThan(2);
  });

  it('Mutschelregen bringt zehn Minuten Produktion, Doppelglück startet beide Schübe', () => {
    const s = claimMany(baking(), 1);
    const per = production(s, NOW);
    // Brezelregen und Doppelglück direkt über die Ziehung finden
    let rain, double;
    for (let i = 0; i < 400 && !(rain && double); i++) {
      const at = NOW + i * DAY;
      const e = drawGoldenEffect(s, 'a', at);
      if (e === 'rain' && !rain) rain = claimGolden(s, 'a', at);
      if (e === 'double' && !double) double = claimGolden(s, 'a', at);
    }
    expect(rain!.pretzels).toBeCloseTo(per * GOLDEN_RAIN_SECONDS, 4);
    expect(double!.effect).toBe('double');
    expect(production(double!.state, NOW + 1000)).toBeGreaterThan(0);
    expect(boostUntil(double!.state, 'glow')).toBeGreaterThan(0);
    expect(boostUntil(double!.state, 'hands')).toBeGreaterThan(0);
  });

  it('Zunftbesuch: eine backende Zunft feiert; ohne backende Zunft wird er zum Goldsegen', () => {
    const s = baking();
    expect(focusGuild(s, 'a', NOW)).toBe('baker');
    expect(focusGuild(createBrezelbach(), 'a', NOW)).toBeNull();
  });

  it('Goldsegen bringt Mutscheln, Ofenglut und Flinke Hände keine sofort', () => {
    const s = baking();
    expect(claimGolden(s, 'a', NOW).pretzels).toBeGreaterThan(0);
    const again = claimMany(s, 1);
    for (let i = 0; i < 60; i++) {
      const r = claimGolden(again, 'a', NOW + i * DAY);
      if (r.effect === 'glow' || r.effect === 'hands') expect(r.pretzels).toBe(0);
      else if (r.effect === 'gift' || r.effect === 'rain') expect(r.pretzels).toBeGreaterThan(0);
    }
  });

  it('Ofenglut: Produktion ×3 für eine Minute, auch beim Klick-Anteil', () => {
    const s = readyFor('glow');
    const base = production(s, NOW);
    const r = claimGolden(s, 'a', NOW);
    expect(r.effect).toBe('glow');
    expect(r.until).toBe(NOW + GLOW_MS);
    expect(production(r.state, NOW + 1000)).toBeCloseTo(base * GLOW_FACTOR, 8);
    expect(production(r.state, NOW + GLOW_MS)).toBeCloseTo(base, 8);
    expect(production(r.state)).toBeCloseTo(base, 8);
  });

  it('Flinke Hände: Klickwert ×10 für 20 Sekunden', () => {
    const s = readyFor('hands');
    const before = clickValue(s, NOW);
    const r = claimGolden(s, 'a', NOW);
    expect(r.effect).toBe('hands');
    expect(clickValue(r.state, NOW + 1000)).toBeCloseTo(before * HANDS_FACTOR, 8);
    expect(clickValue(r.state, NOW + HANDS_MS + 1)).toBeCloseTo(before, 8);
  });

  it('Zunftsegen: die fleißigste Zunft feiert, sonst wird er zum Goldsegen', () => {
    const s = readyFor('guild');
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
    for (let i = 0; i < 120; i++) {
      const effect = drawGoldenEffect(s, 'a', NOW + i * 3 * DAY);
      expect(['gift', 'hands', 'rain', 'double']).toContain(effect);
      s = claimGolden(s, 'a', NOW + i * 3 * DAY).state;
    }
  });

  it('Kombo: Ofenglut und Zunfttag stapeln sich', () => {
    let s = startGuildDay(readyFor('glow'), 'a', 'baker', NOW);
    expect(drawGoldenEffect(s, 'a', NOW)).toBe('glow');
    s = claimGolden(s, 'a', NOW).state;
    // Grundertrag ohne Zunfttag und Schub (Stempel wie „Zunfttag“ zählen schon mit).
    const base = production(s);
    expect(production(s, NOW + 1000)).toBeCloseTo(base * 2 * GLOW_FACTOR, 8);
  });

  it('tick zählt die Ofenglut nur, solange sie läuft', () => {
    let s = readyFor('glow');
    s = tick(s, 'a', NOW).state;
    const base = production(s);
    s = claimGolden(s, 'a', NOW).state;
    const r = tick(s, 'a', NOW + 2 * GLOW_MS);
    // eine Minute ×3, eine Minute ×1
    expect(r.gained).toBeCloseTo(base * (GLOW_MS / 1000) * (GLOW_FACTOR + 1), 6);
  });

  it('Live-Vorrat rechnet am Ende der Ofenglut neu', () => {
    let s = readyFor('glow');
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
