import { describe, expect, it } from 'vitest';
import {
  annehmen,
  entferneWesen,
  istLeer,
  lageBei,
  leeresBau,
  lesen,
  REVIER,
  schreiben,
  setzeWesen,
  unterschied,
  WESEN_KOSTEN,
  wesenBei,
  zerlegen,
  zusammensetzen,
  ZONE_BUDGET,
  type LebensRaum,
  type WeltBau,
} from '../src';

const leer = () => leeresBau('mutschelbach', 'mutschelbach-1');
const mitHof = () => setzeWesen(setzeWesen(leer(), 'kuh', [0, 0, 0], 10, 4)!, 'bewohner', [20, 0, 0], 8, 2, 3)!;
/** Eine Wand bei x = 3 mit nichts dahinter. */
const raum: LebensRaum = { frei: (x) => x < 3, sitze: [{ x: 18, z: 0, yaw: 1 }] };

describe('Bewohner und Tiere', () => {
  it('speichert Reviere in Grenzen und übergeht Unbekanntes', () => {
    const doc = mitHof();
    expect(istLeer(doc)).toBe(false);
    expect(lesen(JSON.parse(schreiben(doc)!), 'mutschelbach', 'mutschelbach-1')).toEqual({ doc, verworfen: 0 });
    const r = lesen({ ...leer(), wesen: [{ id: 'l1', a: 'drache', p: [0, 0, 0], r: 5, n: 1 }, { id: 'l2', a: 'bewohner', p: [0, 0, 0], r: 999, n: 99, s: 99 }] }, 'mutschelbach', 'mutschelbach-1');
    expect(r.verworfen).toBe(1);
    expect(r.doc.wesen).toEqual([{ id: 'l2', a: 'bewohner', p: [0, 0, 0], r: REVIER.max, n: 3 }]);
    expect(wesenBei(doc, 1, 1)?.a).toBe('kuh');
    expect(entferneWesen(entferneWesen(doc, 'l1'), 'l2').wesen).toBeUndefined();
  });

  it('bleibt im Revier, nie im Festen, für alle gleich und ohne Sprünge', () => {
    const w = setzeWesen(leer(), 'hund', [0, 0, 0], 10, 1)!.wesen![0]!;
    let vor = lageBei(w, 0, 0, raum);
    let gegangen = 0;
    for (let t = 100; t < 200_000; t += 100) {
      const l = lageBei(w, 0, t, raum);
      expect(l).toEqual(lageBei(w, 0, t, raum));
      expect(l.x).toBeLessThan(3);
      expect(Math.hypot(l.x, l.z)).toBeLessThanOrEqual(10.01);
      const schritt = Math.hypot(l.x - vor.x, l.z - vor.z);
      expect(schritt).toBeLessThan(0.5);
      gegangen += schritt;
      vor = l;
    }
    expect(gegangen).toBeGreaterThan(20);
  });

  it('setzt Bewohner manchmal auf die Bank', () => {
    const w = mitHof().wesen![1]!;
    const umg: LebensRaum = { frei: () => true, sitze: raum.sitze! };
    const tun = new Set<string>();
    for (let t = 0; t < 600_000; t += 500) tun.add(lageBei(w, 0, t, umg).tut);
    expect(tun).toContain('sitzen');
    expect(tun).toContain('gehen');
  });

  it('gleicht sich beim gemeinsamen Bauen ab und zählt ins Baubudget', () => {
    const doc = mitHof();
    const r = annehmen(new Map(), unterschied(new Map(), zerlegen(doc)), false);
    expect(r.abgelehnt).toBeUndefined();
    expect(zusammensetzen(r.stand, doc.welt, doc.basis)).toEqual(doc);
    let voll: WeltBau = leer();
    for (let i = 0; i <= ZONE_BUDGET / (3 * WESEN_KOSTEN.bewohner); i += 1) voll = setzeWesen(voll, 'bewohner', [1, 0, 1], 3, 3)!;
    expect(annehmen(new Map(), unterschied(new Map(), zerlegen(voll)), false).abgelehnt).toBe('budget');
  });
});
