import { describe, expect, it, vi } from 'vitest';
import { bauHaus, hausHoehe, type Stufe } from '../src/fachwerk/bauen';
import { hausNetz, inDieWelt, istErsetzt, NEUE_HAEUSER, stehendeHaeuser, stufenJeHaus } from '../src/fachwerk/brettgasse';
import { ohneHaeuser } from '../src/haeuserWeichen';
import { NEUE_HAEUSER as ZEILEN } from '../src/stadtNeu/haeuser';
import { holeSpielWelt } from '../src/welt';

// Die Häuser der Brettgasse gibt es so nur in der alten Stadt.
vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

const STUFEN: readonly Stufe[] = [0, 1, 2];
const welt = holeSpielWelt();

const GASSE = NEUE_HAEUSER.filter((h) => !h.from.startsWith('stadtneu-'));

describe('Neue Häuser der neuen Stadt', () => {
  it('ersetzt jedes Haus der Brettgasse samt Gasthaus', () => {
    expect(GASSE).toHaveLength(12);
    expect(stehendeHaeuser(welt.teile)).toHaveLength(12);
    expect(welt.teile.filter(istErsetzt).length).toBeGreaterThan(100);
  });

  it('baut jedes Zeilenhaus der neuen Stadt, mit der Tür zur richtigen Seite', () => {
    expect(NEUE_HAEUSER.length).toBe(GASSE.length + ZEILEN.length);
    expect(stehendeHaeuser(welt.teile, ZEILEN)).toHaveLength(NEUE_HAEUSER.length);
    const seite = { s: [0, 1], n: [0, -1], o: [1, 0], w: [-1, 0] } as const;
    for (const z of ZEILEN) {
      const h = NEUE_HAEUSER.find((e) => e.from === z.from)!;
      const [x, y] = inDieWelt(h, 0, h.rezept.d / 2);
      expect(x).toBeCloseTo(z.cx + (seite[z.front][0] * z.w) / 2);
      expect(y).toBeCloseTo(z.cz + (seite[z.front][1] * z.d) / 2);
    }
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
        expect([n.p, n.n, n.c, n.t].every((l) => l.every(Number.isFinite))).toBe(true);
        // Die größte Überschreitung je Achse; einzeln geprüft dauerte der Test Minuten.
        const { first } = hausHoehe(h.rezept);
        const quer = Math.abs(Math.sin(h.drehung)) > 0.5;
        const [bx, bz] = quer ? [h.rezept.d / 2 + 1.2, h.rezept.w / 2 + 0.6] : [h.rezept.w / 2 + 0.6, h.rezept.d / 2 + 1.2];
        let weit = 0, tief = 0, hoch = 0;
        for (let i = 0; i < n.p.length; i += 3) {
          weit = Math.max(weit, Math.abs(n.p[i]! - h.x) - bx, Math.abs(n.p[i + 2]! - h.z) - bz);
          tief = Math.min(tief, n.p[i + 1]!);
          hoch = Math.max(hoch, n.p[i + 1]! - first - 1.8);
        }
        expect([weit, tief < -0.01, hoch]).toEqual([0, false, 0]);
      }
    }
  });

  it('ist bei jedem Bau gleich', () => {
    expect(bauHaus(NEUE_HAEUSER[3]!.rezept, 0).p).toEqual(bauHaus(NEUE_HAEUSER[3]!.rezept, 0).p);
  });

  it('baut nah nur so viele Häuser, wie die Grafikstufe erlaubt', () => {
    const sparsam = stufenJeHaus(NEUE_HAEUSER, -30, -27.6, 0);
    expect(sparsam.filter((s) => s === 0).length).toBeLessThanOrEqual(3);
    expect(sparsam[0]).not.toBe(2);
    expect(stufenJeHaus(NEUE_HAEUSER, 500, 500, 4).every((s) => s === 2)).toBe(true);
  });
});
