import { describe, expect, it } from 'vitest';
import { RESIDENTS, RESIDENT_EFFECTS, arrivedResidents, buildingRate, buy, createBrezelbach, residentEffectText, residentPercent, owned, BUILDINGS, type BrezelbachState } from '../src';

const rich = (): BrezelbachState => {
  const s = createBrezelbach();
  s.devices.a = { earned: 1e15, spent: 0, clicks: 1, bought: {}, lastTick: 0, days: {} };
  return s;
};

describe('Bewohner mit Wirkung (#926)', () => {
  it('jeder Bewohner außer Hinze hat eine Wirkung mit echten Gebäuden und einem Satz', () => {
    for (const r of RESIDENTS) {
      if (r.id === 'hinze') {
        expect(RESIDENT_EFFECTS[r.id]).toBeUndefined();
        continue;
      }
      const e = RESIDENT_EFFECTS[r.id]!;
      expect(e, r.id).toBeDefined();
      expect(BUILDINGS.some((b) => b.id === e.building)).toBe(true);
      expect(BUILDINGS.some((b) => b.id === e.source)).toBe(true);
      expect(e.percent).toBeGreaterThan(0);
      expect(e.percent).toBeLessThanOrEqual(1);
      expect(residentEffectText(r.id)).toMatch(/\+/);
    }
    expect(residentEffectText('hinze')).toBeNull();
    expect(residentEffectText('dachs')).toBe('Mühle am Bach +1 % je Mutschelstube');
    expect(residentEffectText('herald')).toBe('Marktstand +0,5 % je Teigschüssel');
  });

  it('Müller Dachs: Mühlen +1 % je Mutschelstube, erst wenn er eingezogen ist', () => {
    let s = buy(rich(), 'a', 'pretzel-shop', 4);
    const before = buildingRate(s, 'mill', 1);
    expect(arrivedResidents(s)).not.toContain('dachs');
    s = buy(s, 'a', 'mill', 1);
    expect(arrivedResidents(s)).toContain('dachs');
    expect(buildingRate(s, 'mill', 1) / before).toBeCloseTo(1.04, 6);
    expect(residentPercent(s, 'mill', (id) => owned(s, id))).toBe(4);
    // Bäckerin Gans (Brezelstube gebaut) gibt den Backöfen dasselbe, aber nicht den Mühlen doppelt
    expect(residentPercent(s, 'oven', (id) => owned(s, id))).toBe(4);
    expect(residentPercent(s, 'dough-bowl', (id) => owned(s, id))).toBe(0);
  });

  it('zwei Bewohner auf dieselbe Art addieren sich (Marktstand)', () => {
    let s = rich();
    s = buy(s, 'a', 'dough-bowl', 10);
    s = buy(s, 'a', 'bridge', 6);
    s = buy(s, 'a', 'market-stall', 1);
    // Ausrufer (0,5 % je Teigschüssel) und Krämerin Fuchs (1 % je Brücke)
    expect(residentPercent(s, 'market-stall', (id) => owned(s, id))).toBeCloseTo(0.5 * 10 + 1 * 6, 8);
  });
});
