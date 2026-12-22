import { describe, expect, it } from 'vitest';
import { GelaendeFeld, gelaendeLesen, lesen, schreiben, leeresBau, trage, rampe, folgeGelaende, hoeheBei, type Pinsel } from '../src';

const basis = (x: number, z: number): number => 0.01 * x + 0.002 * z;
const p: Pinsel = { radius: 10, staerke: 1, weich: 0.5 };

describe('Terraforming', () => {
  it('hebt und senkt mit weichem Rand', () => {
    const f = new GelaendeFeld();
    trage(f, basis, 'heben', 0, 0, p, null);
    expect(f.delta(0, 0)).toBeGreaterThan(0.5);
    expect(f.delta(9.5, 0)).toBeLessThan(f.delta(0, 0));
    expect(f.delta(12, 0)).toBe(0);
    for (let i = 0; i < 4; i += 1) trage(f, basis, 'senken', 0, 0, p, null);
    expect(f.delta(0, 0)).toBeLessThan(0);
  });

  it('einebnet auf die Zielhöhe und glättet Spitzen', () => {
    const f = new GelaendeFeld();
    for (let i = 0; i < 20; i += 1) trage(f, basis, 'heben', 0, 0, { radius: 3, staerke: 1, weich: 0.3 }, null);
    const spitze = hoeheBei(f, basis, 0, 0);
    for (let i = 0; i < 10; i += 1) trage(f, basis, 'glaetten', 0, 0, { radius: 8, staerke: 1, weich: 0.5 }, null);
    expect(hoeheBei(f, basis, 0, 0)).toBeLessThan(spitze - 2);
    for (let i = 0; i < 10; i += 1) trage(f, basis, 'einebnen', 0, 0, { radius: 8, staerke: 1, weich: 0 }, null, 3);
    expect(hoeheBei(f, basis, 0, 0)).toBeCloseTo(3, 1);
    expect(hoeheBei(f, basis, 4, 4)).toBeCloseTo(3, 1);
  });

  it('malt Bodenarten und löscht sie wieder', () => {
    const f = new GelaendeFeld();
    trage(f, basis, 'boden', 0, 0, { ...p, boden: 'sand' }, null);
    expect(f.boden(0, 0)).toBe('sand');
    expect(f.boden(30, 0)).toBeNull();
    trage(f, basis, 'boden', 0, 0, { ...p, boden: null }, null);
    expect(f.boden(0, 0)).toBeNull();
  });

  it('macht Striche rückgängig und stellt sie wieder her', () => {
    const f = new GelaendeFeld();
    const strich = f.beginneStrich();
    trage(f, basis, 'heben', 40, 40, p, strich);
    const hoch = f.delta(40, 40);
    expect(hoch).toBeGreaterThan(0);
    const wieder = f.tausche(strich);
    expect(f.delta(40, 40)).toBe(0);
    expect(f.leer()).toBe(true);
    f.tausche(wieder);
    expect(f.delta(40, 40)).toBeCloseTo(hoch, 5);
  });

  it('übersteht Speichern und Lesen verlustfrei (im Rahmen der Auflösung)', () => {
    const f = new GelaendeFeld();
    for (let i = 0; i < 6; i += 1) trage(f, basis, 'heben', 31, -2, { radius: 25, staerke: 1, weich: 0.8 }, null);
    trage(f, basis, 'boden', 31, -2, { ...p, boden: 'fels' }, null);
    const doc = f.zuDoc()!;
    expect(doc.bloecke.length).toBeGreaterThan(1);
    const bau = { ...leeresBau('mutschelbach', 'x'), gelaende: doc };
    const text = schreiben(bau)!;
    expect(text.length).toBeLessThan(60_000);
    const { doc: zurueck, verworfen } = lesen(JSON.parse(text), 'mutschelbach', 'x');
    expect(verworfen).toBe(0);
    const g = GelaendeFeld.ausDoc(zurueck.gelaende);
    for (const [x, z] of [[31, -2], [20, 5], [45, -10], [0, 0]] as const) expect(g.delta(x, z)).toBeCloseTo(f.delta(x, z), 5);
    expect(g.boden(31, -2)).toBe('fels');
  });

  it('verwirft kaputte Blöcke statt zu scheitern', () => {
    const { doc, verworfen } = gelaendeLesen({ k: 1, bloecke: [{ c: [0, 0], h: '!!!' }, { c: [9999, 0], h: 'AA' }, { c: 'x' }, null] }, 1400);
    expect(doc).toBeUndefined();
    expect(verworfen).toBe(4);
  });

  it('baut eine Rampe zwischen zwei Höhen', () => {
    const f = new GelaendeFeld();
    rampe(f, basis, [0, 0], [40, 0], { radius: 5, staerke: 1, weich: 0 }, null, 0, 10);
    expect(hoeheBei(f, basis, 20, 0)).toBeGreaterThan(3);
    expect(hoeheBei(f, basis, 20, 0)).toBeLessThan(7);
    expect(hoeheBei(f, basis, 40, 0)).toBeCloseTo(10, 0);
  });

  it('setzt Teile auf das veränderte Gelände', () => {
    const f = new GelaendeFeld();
    trage(f, basis, 'heben', 0, 0, p, null);
    const [t] = folgeGelaende([{ pos: [0, 0, 0] as [number, number, number] }], f, () => true);
    expect(t!.pos[1]).toBeCloseTo(f.delta(0, 0), 5);
  });
});
