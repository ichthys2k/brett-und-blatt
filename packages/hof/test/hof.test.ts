import { describe, expect, it } from 'vitest';
import { PLANTS, PLOTS_START, WATER_PER_DAY, WATER_PER_GAME, createHof, dayKey, earnWater, harvest, mergeHof, plantById, plotStatus, sanitizeHof, sow, spendStock, stock, water, waterBalance, type HofState } from '../src';

const NOW = new Date(2027, 4, 10, 12).getTime();
const MIN = 60_000;

/** Ein Hof mit genug Wasser für alles. */
function wet(): HofState {
  let s = createHof();
  for (let i = 0; i < 4; i++) s = earnWater(s, 'a', NOW + i * 24 * 3600_000, WATER_PER_DAY).state;
  return s;
}

describe('Wasser aus Partien', () => {
  it('eine Partie bringt Wasser, höchstens die Tagesration', () => {
    let s = createHof();
    expect(earnWater(s, 'a', NOW).gained).toBe(WATER_PER_GAME);
    for (let i = 0; i < 20; i++) s = earnWater(s, 'a', NOW + i).state;
    expect(waterBalance(s)).toBe(WATER_PER_DAY);
    expect(earnWater(s, 'a', NOW).gained).toBe(0);
  });

  it('am nächsten Tag gibt es wieder Wasser; die Tagesration gilt über alle Geräte', () => {
    let s = earnWater(createHof(), 'a', NOW, WATER_PER_DAY).state;
    expect(earnWater(s, 'b', NOW).gained).toBe(0);
    s = earnWater(s, 'b', NOW + 24 * 3600_000).state;
    expect(waterBalance(s)).toBe(WATER_PER_DAY + WATER_PER_GAME);
    expect(dayKey(NOW)).toBe('2027-05-10');
  });

  it('ungültige Mengen bringen nichts', () => {
    for (const bad of [0, -3, Number.NaN]) expect(earnWater(createHof(), 'a', NOW, bad).gained).toBe(0);
  });
});

describe('Säen, Gießen, Ernten', () => {
  it('der Kreislauf: säen, gießen, warten, ernten', () => {
    const weizen = plantById('weizen')!;
    let s = sow(wet(), 'a', 0, 'weizen', NOW);
    expect(plotStatus(s, 0, NOW)).toBe('growing');
    for (let i = 0; i < weizen.water; i++) s = water(s, 'a', 0, NOW);
    expect(plotStatus(s, 0, NOW + weizen.growMs - 1)).toBe('growing');
    expect(plotStatus(s, 0, NOW + weizen.growMs)).toBe('ready');
    s = harvest(s, 'a', 0, NOW + weizen.growMs);
    expect(stock(s).weizen).toBe(weizen.yield);
    expect(plotStatus(s, 0, NOW + weizen.growMs)).toBe('empty');
  });

  it('Zeit allein reicht nicht, Gießen allein auch nicht', () => {
    const weizen = plantById('weizen')!;
    const s = sow(wet(), 'a', 0, 'weizen', NOW);
    expect(plotStatus(s, 0, NOW + 10 * weizen.growMs)).toBe('thirsty');
    expect(harvest(s, 'a', 0, NOW + 10 * weizen.growMs)).toBe(s);
    let w = s;
    for (let i = 0; i < weizen.water; i++) w = water(w, 'a', 0, NOW);
    expect(harvest(w, 'a', 0, NOW + MIN)).toBe(w);
  });

  it('nichts verwelkt: auch nach Tagen ist das Beet noch reif', () => {
    const weizen = plantById('weizen')!;
    let s = sow(wet(), 'a', 1, 'weizen', NOW);
    for (let i = 0; i < weizen.water; i++) s = water(s, 'a', 1, NOW);
    expect(plotStatus(s, 1, NOW + 30 * 24 * 3600_000)).toBe('ready');
  });

  it('gegossen wird nur, was Wasser braucht, und nur mit Wasser im Vorrat', () => {
    const dry = sow(createHof(), 'a', 0, 'weizen', NOW);
    expect(water(dry, 'a', 0, NOW)).toBe(dry);
    let s = sow(wet(), 'a', 0, 'weizen', NOW);
    const before = waterBalance(s);
    s = water(water(water(s, 'a', 0, NOW), 'a', 0, NOW), 'a', 0, NOW);
    expect(waterBalance(s)).toBe(before - plantById('weizen')!.water);
  });

  it('gesät wird nur auf ein leeres, vorhandenes Beet', () => {
    const s = sow(createHof(), 'a', 0, 'weizen', NOW);
    expect(sow(s, 'a', 0, 'honig', NOW)).toBe(s);
    expect(sow(createHof(), 'a', PLOTS_START, 'weizen', NOW).plots).toEqual({});
    expect(sow(createHof(), 'a', -1, 'weizen', NOW).plots).toEqual({});
    expect(sow(createHof(), 'a', 0, 'unkraut' as never, NOW).plots).toEqual({});
  });

  it('alle fünf Pflanzen wachsen und geben Ernte', () => {
    let s = wet();
    PLANTS.forEach((p, i) => {
      if (i >= PLOTS_START) return;
      s = sow(s, 'a', i, p.id, NOW);
      for (let k = 0; k < p.water; k++) s = water(s, 'a', i, NOW);
      s = harvest(s, 'a', i, NOW + p.growMs);
      expect(stock(s)[p.id]).toBe(p.yield);
    });
  });

  it('Ernte lässt sich als Zutat verbrauchen, aber nie mehr als da ist', () => {
    let s = sow(wet(), 'a', 0, 'weizen', NOW);
    const weizen = plantById('weizen')!;
    for (let i = 0; i < weizen.water; i++) s = water(s, 'a', 0, NOW);
    s = harvest(s, 'a', 0, NOW + weizen.growMs);
    expect(spendStock(s, 'a', 'weizen', weizen.yield + 1)).toBe(s);
    s = spendStock(s, 'a', 'weizen', 2);
    expect(stock(s).weizen).toBe(weizen.yield - 2);
  });
});

describe('Abgleich und Bereinigung', () => {
  it('Wasser und Ernte: je Gerät der größere Wert, kommutativ und idempotent', () => {
    const a = earnWater(createHof(), 'a', NOW).state;
    const b = earnWater(createHof(), 'b', NOW + 1).state;
    const ab = mergeHof(a, b);
    expect(waterBalance(ab)).toBe(waterBalance(mergeHof(b, a)));
    expect(mergeHof(ab, ab)).toEqual(ab);
    expect(mergeHof(a, a)).toEqual(a);
  });

  it('Beete: die jüngste Änderung gewinnt, in beiden Richtungen', () => {
    const base = sow(wet(), 'a', 0, 'weizen', NOW);
    const later = sow(water(base, 'a', 0, NOW + MIN), 'a', 1, 'honig', NOW + 2 * MIN);
    const merged = mergeHof(base, later);
    expect(merged.plots['0']!.watered).toBe(1);
    expect(merged.plots['1']!.plant).toBe('honig');
    expect(mergeHof(later, base).plots).toEqual(merged.plots);
    expect(mergeHof(merged, later)).toEqual(merged);
  });

  it('Bereinigung wirft nicht und verwirft Kaputtes', () => {
    expect(sanitizeHof(null)).toEqual(createHof());
    expect(sanitizeHof('x')).toEqual(createHof());
    const dirty = sanitizeHof({ version: 1, devices: { a: { waterEarned: -5, harvested: { weizen: 'x', honig: 4, unkraut: 9 }, waterDays: { kaputt: 3, '2027-01-01': 2 } } }, plots: { '0': { plant: 'weizen', sownAt: NOW, watered: 1, at: 5 }, '99': { plant: 'weizen', sownAt: NOW, at: 1 }, '1': { plant: 'unkraut', sownAt: NOW, at: 2 } } });
    expect(dirty.devices.a).toEqual({ waterEarned: 0, waterUsed: 0, waterDays: { '2027-01-01': 2 }, harvested: { honig: 4 }, spent: {} });
    expect(Object.keys(dirty.plots).sort()).toEqual(['0', '1']);
    expect(dirty.plots['1']).toEqual({ at: 2 });
    expect(JSON.parse(JSON.stringify(dirty))).toEqual(dirty);
  });
});
