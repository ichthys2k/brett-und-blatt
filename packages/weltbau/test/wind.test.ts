import { describe, expect, it } from 'vitest';
import { DONNER_KLAENGE, donnerAm, dunst, wetterleuchten, windAm } from '../src';

const klar = { wolken: 0, regen: 0, schnee: 0, nebel: 0, sand: 0 };

describe('Wind', () => {
  const zeiten = Array.from({ length: 2000 }, (_, i) => i * 700);
  const mittel = (w: typeof klar) => zeiten.reduce((s, t) => s + windAm(w, t).staerke, 0) / zeiten.length;

  it('bleibt zwischen 0 und 1 und ändert sich ohne Sprünge', () => {
    let alt = windAm(klar, 0).staerke;
    for (let t = 100; t < 120_000; t += 100) {
      const { staerke } = windAm(klar, t);
      expect(staerke).toBeGreaterThan(0);
      expect(staerke).toBeLessThanOrEqual(1);
      expect(Math.abs(staerke - alt)).toBeLessThan(0.05);
      alt = staerke;
    }
  });

  it('weht bei Regen und Sand kräftiger, im Nebel schwächer', () => {
    expect(mittel({ ...klar, regen: 1, wolken: 0.8 })).toBeGreaterThan(mittel(klar));
    expect(mittel({ ...klar, sand: 1 })).toBeGreaterThan(mittel(klar));
    expect(mittel({ ...klar, nebel: 1 })).toBeLessThan(mittel(klar));
  });
});

describe('Wetterleuchten', () => {
  it('ist selten, weich und auf allen Geräten gleich', () => {
    const werte = Array.from({ length: 36_000 }, (_, i) => wetterleuchten(i * 100));
    const hell = werte.filter((w) => w.staerke > 0.1).length / werte.length;
    expect(hell).toBeGreaterThan(0);
    expect(hell).toBeLessThan(0.08);
    for (let i = 1; i < werte.length; i += 1) expect(Math.abs(werte[i]!.staerke - werte[i - 1]!.staerke)).toBeLessThan(0.4);
    expect(wetterleuchten(123_456)).toEqual(wetterleuchten(123_456));
  });
});

describe('Dunst', () => {
  const basis = { nebel: 0, daemmer: 0, nacht: 0, nass: 0, sand: 0, schnee: 0 };
  it('liegt bei Nebel und in der Dämmerung, nicht mittags und nicht im Sand', () => {
    expect(dunst(basis)).toBe(0);
    expect(dunst({ ...basis, nebel: 1 })).toBe(1);
    expect(dunst({ ...basis, daemmer: 1 })).toBeGreaterThan(0.7);
    expect(dunst({ ...basis, daemmer: 1, sand: 1 })).toBe(0);
  });
});

describe('Donnergrollen', () => {
  it('kommt nur nach einem Leuchten, einige Sekunden später, mit allen fünf Klängen', () => {
    const gehoert = new Set<string>();
    for (let fenster = 0; fenster < 400; fenster += 1) {
      const d = donnerAm(fenster * 24_000);
      const leuchtet = Array.from({ length: 240 }, (_, i) => wetterleuchten(fenster * 24_000 + i * 100).staerke > 0).indexOf(true);
      expect(d === null).toBe(leuchtet < 0);
      if (!d) continue;
      const abstand = d.ab - (fenster * 24_000 + leuchtet * 100);
      expect(abstand).toBeGreaterThan(2800);
      expect(abstand).toBeLessThan(6200);
      expect(d.ab).toBeLessThan((fenster + 1) * 24_000);
      gehoert.add(d.name);
    }
    expect([...gehoert].sort()).toEqual([...DONNER_KLAENGE].sort());
  });
});
