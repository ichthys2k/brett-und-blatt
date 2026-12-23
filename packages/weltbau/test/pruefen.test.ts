import { describe, expect, it } from 'vitest';
import { erreichbar, leeresBau, neuerAuftrag, neueStation, pruefeStadt, setzeWesen } from '../src';

const leer = () => leeresBau('mutschelbach', 'mutschelbach-1');
/** Ein abgeschlossener Kasten um (20, 0). */
const frei = (x: number, z: number) => !(Math.max(Math.abs(x - 20), Math.abs(z)) >= 4 && Math.max(Math.abs(x - 20), Math.abs(z)) <= 5);

describe('Prüflauf', () => {
  it('findet, was zu Fuß nicht erreichbar ist', () => {
    const hin = erreichbar(frei, [0, 0], [[20, 0], [0, 20]]);
    expect(hin(20, 0, 2)).toBe(false);
    expect(hin(0, 20, 2)).toBe(true);
  });

  it('meldet unfertige und unerreichbare Aufträge und Reviere ohne Platz', () => {
    const r = neuerAuftrag(leer(), { a: 'rundgang', t: 0 }, [0, 0, 8])!;
    let doc = r.doc;
    expect(pruefeStadt(doc, frei, [0, 0]).map((b) => b.art)).toEqual(['auftrag']);
    doc = neueStation(doc, r.id, [20, 0, 0])!;
    expect(pruefeStadt(doc, frei, [0, 0])).toMatchObject([{ art: 'station', fehler: true, p: [20, 0] }]);
    doc = setzeWesen(leer(), 'kuh', [0, 0, 0], 5, 1)!;
    expect(pruefeStadt(doc, () => false, [0, 0])).toMatchObject([{ art: 'wesen', fehler: true }]);
    expect(pruefeStadt(doc, () => true, [0, 0])).toEqual([]);
  });
});
