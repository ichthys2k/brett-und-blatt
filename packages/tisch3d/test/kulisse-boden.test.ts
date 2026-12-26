import { describe, expect, it } from 'vitest';
import { VORLAGEN } from '../src/kulissen/diorama/bauen';
import { KARTE_HALB, bodenBild } from '../src/kulissen/diorama/bodenbild';

const doc = VORLAGEN.find((v) => v.id === 'bauernhof')!.doc();
const punkt = (bild: Uint8Array, seite: number, x: number, z: number): number[] => {
  const i = Math.floor(((x + KARTE_HALB) / (KARTE_HALB * 2)) * seite);
  const j = Math.floor(((z + KARTE_HALB) / (KARTE_HALB * 2)) * seite);
  return [...bild.slice((j * seite + i) * 4, (j * seite + i) * 4 + 3)];
};

describe('Farbkarte des Kulissenbodens', () => {
  const seite = 256;
  const bild = bodenBild(doc, seite);

  it('zeigt Matsch braun und Wiese grün an den Stellen der Kulissendatei', () => {
    const matsch = punkt(bild, seite, -18, 0);
    const wiese = punkt(bild, seite, 0, 2);
    expect(matsch[0]!).toBeGreaterThan(matsch[1]!);
    expect(wiese[1]!).toBeGreaterThan(wiese[0]!);
  });

  it('ist bei gleicher Datei immer gleich und deckend', () => {
    expect(bodenBild(doc, seite)).toEqual(bild);
    expect(bild.filter((_, i) => i % 4 === 3).every((a) => a === 255)).toBe(true);
  });
});
