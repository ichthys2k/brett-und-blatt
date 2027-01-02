import { describe, expect, it } from 'vitest';
import { ansichtenAn, ansichtenDerHoehen, ansichtenVon, feldBlock, feldVor, gleicheAnsicht, neueHoehen } from '../src/ansichten';
import { BIBER_SAETZE, biberTipp } from '../src/ansichtenBiber';

describe('Drei Ansichten', () => {
  it('stellt das Feld vor die Figur, vorne zu ihr, rechts rechts von ihr', () => {
    const feld = feldVor([10.5, 4, 10.5], [0.1, -0.9]);
    // Blick nach Norden (−z): vordere linke Ecke zwei Blöcke voraus, einen nach links.
    expect(feld.origin).toEqual([9, 4, 8]);
    expect(feldBlock(feld, 2, 0, 0)).toEqual([11, 4, 8]);
    expect(feldBlock(feld, 0, 1, 2)).toEqual([9, 5, 6]);
    const ost = feldVor([0.5, 1, 0.5], [1, 0]);
    expect(feldBlock(ost, 2, 0, 0)).toEqual([2, 1, 1]);
  });

  it('zeigt die Ansichten richtig herum', () => {
    // Ein Turm aus zwei Blöcken vorne rechts.
    const a = ansichtenVon((u, h, d) => u === 2 && d === 0 && h < 2);
    expect(a.vorne).toEqual([[false, false, false], [false, false, true], [false, false, true]]);
    expect(a.rechts).toEqual([[false, false, false], [true, false, false], [true, false, false]]);
    expect(a.oben).toEqual([[false, false, false], [false, false, false], [false, false, true]]);
  });

  it('stellt nur lösbare Aufgaben', () => {
    let seed = 1;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 50; i++) {
      const hoehen = neueHoehen(random, 1 + (i % 4));
      const ziel = ansichtenDerHoehen(hoehen);
      const gebaut = ansichtenVon((u, h, d) => hoehen[d]![u]! > h);
      expect(gleicheAnsicht(ziel.vorne, gebaut.vorne) && gleicheAnsicht(ziel.rechts, gebaut.rechts) && gleicheAnsicht(ziel.oben, gebaut.oben)).toBe(true);
    }
  });
});

it('ist nur mit dem Link an', () => {
  expect(ansichtenAn({ search: '', hash: '#/welt/kloetzchenland?ansichten=1' })).toBe(true);
  expect(ansichtenAn({ search: '', hash: '#/welt/kloetzchenland' })).toBe(false);
});

describe('Baumeister Biber', () => {
  const ziel = ansichtenDerHoehen([[2, 0, 0], [0, 0, 0], [0, 0, 1]]);
  const stand = (hoehen: number[][]) => ansichtenDerHoehen(hoehen);

  it('hilft erst allgemein, dann mit der Stelle, von oben nach Höhen', () => {
    const leer = stand([[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
    expect(biberTipp(leer, ziel, false)).toContain('Von oben');
    expect(biberTipp(leer, ziel, true)).toBe('In der hinteren Reihe rechts fehlt noch ein Block.');
    const flach = stand([[1, 0, 0], [0, 0, 0], [0, 0, 1]]);
    expect(biberTipp(flach, ziel, true)).toBe('Von vorne ist die linke Spalte noch zu niedrig.');
    expect(biberTipp(ziel, ziel, true)).toContain('Geschafft');
  });

  it('sagt nur feste Sätze', () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 100; i++) {
      const a = ansichtenDerHoehen(neueHoehen(random));
      const b = ansichtenDerHoehen(neueHoehen(random));
      for (const genau of [false, true]) expect(BIBER_SAETZE).toContain(biberTipp(a, b, genau));
    }
    expect(new Set(BIBER_SAETZE).size).toBe(BIBER_SAETZE.length);
  });
});
