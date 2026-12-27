import { describe, expect, it } from 'vitest';
import { buildRelief, schlittenBahn } from '../src/relief';
import { BREITE, punktBei } from '../src/schlitten/bahn';
import { TAKT, schritt, startSchlitten, zielS, type Lenkung } from '../src/schlitten/fahrt';

const relief = buildRelief();
const bahn = schlittenBahn();

/** Fährt mit einem einfachen Lenker, der die Mitte hält. */
function fahre(wie: (seite: number) => Partial<Lenkung>): ReturnType<typeof startSchlitten> {
  const f = startSchlitten(bahn);
  while (f.ziel === null && f.takte * TAKT < 400) {
    const seite = Math.max(-1, Math.min(1, -f.d * 0.25 - f.quer * 0.2 + punktBei(bahn, f.s + f.v * 0.5).k * f.v * f.v * 0.04));
    schritt(bahn, f, { seite, ducken: false, bremsen: false, sprung: false, ...wie(seite) });
  }
  return f;
}

describe('Schlittenbahn', () => {
  it('ist lang, fällt überall und hat Schanzen', () => {
    expect(bahn.laenge).toBeGreaterThan(2100);
    expect(bahn.schanzen.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < bahn.punkte.length; i += 1) expect(bahn.punkte[i]!.y).toBeLessThan(bahn.punkte[i - 1]!.y);
  });

  it('dauert etwa zwei Minuten und endet im Ziel', () => {
    const f = fahre(() => ({}));
    expect(f.ziel).not.toBeNull();
    expect(f.ziel!).toBeGreaterThan(90);
    expect(f.ziel!).toBeLessThan(160);
    expect(f.zwischen).toHaveLength(3);
    expect(f.s).toBeGreaterThanOrEqual(zielS(bahn));
  });

  it('wird geduckt schneller', () => {
    expect(fahre(() => ({ ducken: true })).ziel!).toBeLessThan(fahre(() => ({})).ziel! - 3);
  });

  it('kommt auch ohne Lenken an und bleibt zwischen den Wällen', () => {
    const f = fahre(() => ({ seite: 0 }));
    expect(f.ziel).not.toBeNull();
    expect(Math.abs(f.d)).toBeLessThanOrEqual(BREITE + 2.6);
  });

  it('liegt über dem Berg', () => {
    for (let s = 6; s < bahn.laenge - 6; s += 12) {
      const p = punktBei(bahn, s);
      expect(p.y - relief.y(p.x, p.z), `bei ${s} m`).toBeGreaterThan(0.1);
    }
  });
});
