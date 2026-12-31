import { describe, expect, it } from 'vitest';
import { bauHaus, hausHoehe, type Stufe } from '../src/fachwerk/bauen';
import { hausNetz, istErsetzt, NEUE_HAEUSER, stehendeHaeuser, stufenJeHaus } from '../src/fachwerk/brettgasse';
import { ohneHaeuser } from '../src/haeuserWeichen';
import { holeSpielWelt } from '../src/welt';

const STUFEN: readonly Stufe[] = [0, 1, 2];
const welt = holeSpielWelt();

describe('Neue Häuser an der Brettgasse', () => {
  it('ersetzt jedes Haus der Brettgasse samt Gasthaus', () => {
    expect(NEUE_HAEUSER).toHaveLength(12);
    expect(stehendeHaeuser(welt.teile)).toHaveLength(12);
    expect(welt.teile.filter(istErsetzt).length).toBeGreaterThan(100);
  });

  it('weicht Bauplätzen wie die alten Häuser', () => {
    const frei = ohneHaeuser(welt, [{ x0: -49, z0: -38, x1: -47, z1: -36 }]);
    // Stoßen zwei Dächer aneinander, zählen sie für die Bauplätze als ein Haus.
    const bleibt = stehendeHaeuser(frei.teile);
    expect(bleibt.length).toBeLessThan(12);
    expect(bleibt.some((h) => h.x === -48 && h.z === -36.6)).toBe(false);
  });

  it('hält die Dreiecke je Stufe im Rahmen', () => {
    for (const h of NEUE_HAEUSER) {
      const [nah, mittel, fern] = STUFEN.map((s) => bauHaus(h.rezept, s).dreiecke);
      expect(nah).toBeLessThan(11000);
      expect(mittel).toBeLessThan(160);
      expect(fern).toBeLessThan(40);
    }
  });

  it('bleibt auf der Grundfläche, mit etwas Überstand, und hat saubere Zahlen', () => {
    for (const h of NEUE_HAEUSER) {
      for (const stufe of STUFEN) {
        const n = hausNetz(h, stufe);
        for (const zahl of [...n.p, ...n.n, ...n.c, ...n.t]) expect(Number.isFinite(zahl)).toBe(true);
        const { first } = hausHoehe(h.rezept);
        for (let i = 0; i < n.p.length; i += 3) {
          expect(Math.abs(n.p[i]! - h.x)).toBeLessThanOrEqual(h.rezept.w / 2 + 0.6);
          expect(Math.abs(n.p[i + 2]! - h.z)).toBeLessThanOrEqual(h.rezept.d / 2 + 1.2);
          expect(n.p[i + 1]!).toBeGreaterThanOrEqual(-0.01);
          expect(n.p[i + 1]!).toBeLessThanOrEqual(first + 1.8);
        }
      }
    }
  });

  it('ist bei jedem Bau gleich', () => {
    expect(bauHaus(NEUE_HAEUSER[3]!.rezept, 0).p).toEqual(bauHaus(NEUE_HAEUSER[3]!.rezept, 0).p);
  });

  it('baut nah nur so viele Häuser, wie die Grafikstufe erlaubt', () => {
    const sparsam = stufenJeHaus(NEUE_HAEUSER, -30, -27.6, 0);
    expect(sparsam.filter((s) => s === 0).length).toBeLessThanOrEqual(3);
    expect(sparsam).not.toContain(2);
    expect(stufenJeHaus(NEUE_HAEUSER, 200, 200, 4).every((s) => s === 2)).toBe(true);
  });
});
