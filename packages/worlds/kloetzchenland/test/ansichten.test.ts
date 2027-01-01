import { describe, expect, it } from 'vitest';
import { ansichtenAn, ansichtenDerHoehen, ansichtenVon, feldBlock, feldFrei, feldVor, gleicheAnsicht, neueHoehen } from '../src/ansichten';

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

  it('will ebenen, freien Platz', () => {
    const feld = feldVor([0.5, 1, 0.5], [0, 1]);
    const boden = (_x: number, y: number) => y < 1;
    expect(feldFrei(feld, boden)).toBe(true);
    const [bx, by, bz] = feldBlock(feld, 1, 0, 1);
    expect(feldFrei(feld, (x, y, z) => boden(x, y) || (x === bx && y === by && z === bz))).toBe(false);
    expect(feldFrei(feld, () => false)).toBe(false);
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
      const hoehen = neueHoehen(random);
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
