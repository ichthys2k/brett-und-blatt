import { describe, expect, it } from 'vitest';
import { himmelBei, landschaftsAnteil, mitLandschaften, setzeStimmung, setzeWirkung, leeresBau, wetterAm, type Landschaft, type Stimmung, type Wirkung } from '../src';

const L: Landschaft = { id: 't', name: 'Test', gebiet: { x0: -100, z0: 100, x1: 100, z1: 300 }, rand: 80, farbe: [100, 200, 100], hemi: 0.5, sonne: 0.5, sicht: 0.25 };

function am(z: number, stimmung?: Stimmung, wirkungen?: readonly Wirkung[], landschaften: readonly Landschaft[] = [L]) {
  const wetter = wetterAm(stimmung, wirkungen, 0, z);
  const basis = himmelBei(stimmung?.zeit ?? 'tag', wetter, 0);
  return { basis, h: mitLandschaften(basis, landschaften, 0, z, stimmung, wetter) };
}

describe('Landschaften', () => {
  it('blendet über den Rand weich und ohne Sprung ein', () => {
    expect(landschaftsAnteil(L, 0, 60)).toBe(0);
    expect(landschaftsAnteil(L, 0, 100)).toBeCloseTo(0.5);
    expect(landschaftsAnteil(L, 0, 140)).toBe(1);
    expect(landschaftsAnteil(L, 180, 200)).toBe(0);
    let vorher = 0;
    for (let z = 50; z <= 150; z += 1) {
      const a = landschaftsAnteil(L, 0, z);
      expect(a).toBeGreaterThanOrEqual(vorher);
      expect(a - vorher).toBeLessThan(0.02);
      vorher = a;
    }
  });

  it('färbt Licht, Himmel und Sicht am hellen klaren Tag', () => {
    const fern = am(0);
    expect(fern.h).toBe(fern.basis);
    const { basis, h } = am(200);
    expect(h.farbe).toEqual([100, 200, 100]);
    expect(h.hemi).toBeCloseTo(basis.hemi * 0.5);
    expect(h.sonne).toBeCloseTo(basis.sonne * 0.5);
    expect(h.sicht).toBeCloseTo(0.25);
    expect(am(100).h.sicht).toBeCloseTo(0.625);
  });

  it('gibt der gesetzten Tageszeit und dem gesetzten Wetter Vorrang', () => {
    const nacht = am(200, { zeit: 'nacht', wetter: 'klar' });
    expect([nacht.h.farbe, nacht.h.hemi, nacht.h.sonne]).toEqual([nacht.basis.farbe, nacht.basis.hemi, nacht.basis.sonne]);
    for (const wetter of ['bewoelkt', 'nebel', 'regen', 'schnee'] as const) {
      const w = am(200, { zeit: 'tag', wetter });
      expect(w.h).toBe(w.basis);
    }
    const bau = setzeWirkung(setzeStimmung(leeresBau('mutschelbach', 'mutschelbach-1'), { zeit: 'tag', wetter: 'klar' }), 'nebel', [0, 0, 200], 40)!;
    const wirk = am(200, bau.stimmung, bau.wirkungen);
    expect(wirk.h).toBe(wirk.basis);
  });

  it('teilt sich überlappende Landschaften', () => {
    const { h } = am(200, undefined, undefined, [L, { ...L, id: 'u', farbe: [200, 100, 100] }]);
    expect(h.farbe).toEqual([150, 150, 100]);
    expect(h.sicht).toBeCloseTo(0.25);
  });
});
