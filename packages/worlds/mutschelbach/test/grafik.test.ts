import { describe, expect, it } from 'vitest';
import { ANLAUF_S, FENSTER_S, liesWahl, naechsteWahl, neuerZaehler, zaehleBild } from '../src/grafik';

const lauf = (z: ReturnType<typeof neuerZaehler>, sekunden: number, bilderJeS: number): boolean => {
  let langsam = false;
  for (let i = 0; i < sekunden * bilderJeS; i += 1) langsam = zaehleBild(z, 1 / bilderJeS) || langsam;
  return langsam;
};

describe('Grafikstufe', () => {
  it('liest die Wahl und schaltet reihum', () => {
    expect(liesWahl(null)).toBe('auto');
    expect(liesWahl('quatsch')).toBe('auto');
    expect(liesWahl('sparsam')).toBe('sparsam');
    expect(naechsteWahl('auto')).toBe('sparsam');
    expect(naechsteWahl('voll')).toBe('auto');
  });

  it('bleibt bei flüssigem Bild voll', () => {
    expect(lauf(neuerZaehler(), 60, 60)).toBe(false);
    expect(lauf(neuerZaehler(), 60, 30)).toBe(false);
  });

  it('schaltet bei dauerhaftem Ruckeln um, aber nicht im Anlauf', () => {
    expect(lauf(neuerZaehler(), ANLAUF_S, 15)).toBe(false);
    expect(lauf(neuerZaehler(), ANLAUF_S + 3 * FENSTER_S, 15)).toBe(true);
    // Auch ein sehr langsames Gerät wird erkannt.
    expect(lauf(neuerZaehler(), ANLAUF_S + 4 * FENSTER_S, 1)).toBe(true);
  });

  it('ein einzelnes langsames Fenster und lange Pausen reichen nicht', () => {
    const z = neuerZaehler();
    lauf(z, ANLAUF_S, 60);
    expect(lauf(z, FENSTER_S, 15)).toBe(false);
    expect(lauf(z, FENSTER_S, 60)).toBe(false);
    for (let i = 0; i < 100; i += 1) expect(zaehleBild(z, 3)).toBe(false);
    expect(lauf(z, FENSTER_S, 15)).toBe(false);
  });
});
