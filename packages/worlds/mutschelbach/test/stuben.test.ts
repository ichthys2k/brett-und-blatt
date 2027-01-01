import { describe, expect, it, vi } from 'vitest';
import { NEUE_HAEUSER } from '../src/fachwerk/brettgasse';
import { nebenweltAn } from '../src/nebenwelt/index';
import { haustueren, stuben, stubenNetz, HAUSSTUBE_DECKE } from '../src/nebenwelt/stuben';
import { neueStadt } from '../src/stadtNeu/viertel';
import { buildWelt } from '../src/welt';

// Die zwölf Haustüren der Brettgasse werden an der alten Stadt gezählt.
vi.hoisted(() => {
  Object.assign(globalThis, { location: { hash: '#/welt/mutschelbach?stadt=alt' } });
});

const trifft = (b: { x0: number; z0: number; x1: number; z1: number }, x: number, z: number, r = 0.35) =>
  x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r;

describe('Stuben', () => {
  it('jedes Haus hat eine eigene Stube, die sich an ihrer Lage erkennen lässt', () => {
    expect(stuben()).toHaveLength(NEUE_HAEUSER.length);
    for (const s of stuben()) {
      expect(s.mitte[0] + s.halb).toBeLessThan(3700);
      expect(s.mitte[1]).toBeLessThan(3200);
      expect(nebenweltAn(s.mitte[0], s.mitte[1])).toBe(s);
      expect(nebenweltAn(s.ankunft[0], s.ankunft[1])).toBe(s);
    }
  });

  it('Ankunft und Ausgang liegen frei', () => {
    for (const s of stuben()) {
      for (const [x, z] of [s.ankunft, s.ausgang]) expect(s.blocker.some((b) => trifft(b, x!, z!, 0.25))).toBe(false);
    }
  });

  it('vor den Häusern ist Platz für die Tür, bis auf wenige Zeilenenden', () => {
    expect(haustueren(buildWelt()).length).toBe(12);
    const neu = haustueren(neueStadt(buildWelt()).welt).map((t) => NEUE_HAEUSER[t.stube]!.from);
    // Ohne den Schalter rückt die Brettgasse nicht auseinander; ihre Türen zählt die Prüfung oben.
    expect(neu.filter((f) => f.startsWith('stadtneu-')).length).toBeGreaterThanOrEqual(NEUE_HAEUSER.length - 12 - 3);
  });

  it('das Netz bleibt klein und in seinem Raum', () => {
    stuben().forEach((s, i) => {
      const n = stubenNetz(i);
      expect(n.dreiecke).toBeLessThan(4000);
      for (let k = 0; k < n.p.length; k += 3) {
        expect(Math.abs(n.p[k]! - s.mitte[0])).toBeLessThan(s.halb + 0.5);
        expect(n.p[k + 1]!).toBeLessThanOrEqual(HAUSSTUBE_DECKE + 0.01);
        expect(Math.abs(n.p[k + 2]! - s.mitte[1])).toBeLessThan(s.halb + 0.5);
      }
    });
  });
});
