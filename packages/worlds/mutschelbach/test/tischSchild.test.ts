import { describe, expect, it } from 'vitest';
import { SCHILD_OBEN, SCHILD_OBEN_AM_RAND, SCHILD_UNTEN, schildImBild } from '../src/tischSchild';

describe('Namensschilder im Blick auf den Tisch', () => {
  it('lässt ein Schild im Bild an seinem Platz', () => {
    expect(schildImBild(0.3, 0.2, 0.08, 0.03, 1100)).toEqual({ x: 0.3, y: 0.2, groesse: 1 });
  });

  it.each([
    [-3, 0, 1100],
    [3, 2, 1100],
    [1, -4, 390],
    [-0.98, 0.99, 390],
  ])('holt ein Schild bei %s/%s ganz ins Bild (%s px)', (x, y, breite) => {
    const halbX = 0.4;
    const halbY = 0.08;
    const lage = schildImBild(x, y, halbX, halbY, breite);
    expect(Math.abs(lage.x) + halbX * lage.groesse).toBeLessThan(1);
    expect(lage.y + halbY * lage.groesse).toBeLessThanOrEqual(SCHILD_OBEN + 1e-9);
    expect(lage.y - halbY * lage.groesse).toBeGreaterThanOrEqual(SCHILD_UNTEN - 1e-9);
  });

  it('setzt ein seitlich herangeholtes Schild unter Karte und Knöpfe', () => {
    const lage = schildImBild(1.5, 0.5, 0.1, 0.03, 1100);
    expect(lage.y + 0.03).toBeCloseTo(SCHILD_OBEN_AM_RAND);
  });

  it('verkleinert zu große Schilder auf höchstens 170 Pixel oder 30 % der Breite', () => {
    expect(schildImBild(0, 0, 0.5, 0.1, 1100).groesse * 0.5 * 1100).toBeCloseTo(170);
    expect(schildImBild(0, 0, 0.5, 0.1, 390).groesse * 0.5).toBeCloseTo(0.3);
  });
});
