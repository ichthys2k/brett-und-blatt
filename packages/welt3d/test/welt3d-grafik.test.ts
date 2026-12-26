import { describe, expect, it } from 'vitest';
import { istPowerVr } from '../src/grafik/schatten';
import { ANLAUF_S, FENSTER_S, dprFuer, liesWahl, naechsteWahl, neuerRegler, zaehleBild, zielFuer, type Regler } from '../src/grafik/stufen';

const rechner = zielFuer({ handy: false, schwach: false });
const handy = zielFuer({ handy: true, schwach: false });

const lauf = (r: Regler, ziel: typeof rechner, sekunden: number, bilderJeS: number): number => {
  let wechsel = 0;
  for (let i = 0; i < sekunden * bilderJeS; i += 1) if (zaehleBild(r, ziel, 1 / bilderJeS)) wechsel += 1;
  return wechsel;
};

describe('Grafikstufen', () => {
  it('liest die Wahl und schaltet reihum', () => {
    expect(liesWahl('quatsch')).toBe('auto');
    expect(naechsteWahl('voll')).toBe('auto');
  });

  it('gibt dem Rechner mehr als dem Handy', () => {
    expect(rechner.start).toBeGreaterThan(handy.start);
    expect(rechner.max).toBeGreaterThan(handy.max);
    expect(dprFuer(4, 1)).toBe(1.25);
    expect(dprFuer(4, 3)).toBe(2);
    expect(dprFuer(0, 3)).toBe(1);
  });

  it('steigt bei flüssigem Bild bis zur höchsten Stufe', () => {
    const r = neuerRegler(rechner);
    lauf(r, rechner, 120, 60);
    expect(r.stufe).toBe(rechner.max);
  });

  it('hält am Handy 30 Bilder, ohne umzuschalten', () => {
    const r = neuerRegler(handy);
    expect(lauf(r, handy, 120, 32)).toBe(0);
  });

  it('geht bei Ruckeln zurück, aber nicht im Anlauf, und danach nicht wieder hinauf', () => {
    const r = neuerRegler(rechner);
    expect(lauf(r, rechner, ANLAUF_S, 40)).toBe(0);
    lauf(r, rechner, 3 * FENSTER_S, 40);
    expect(r.stufe).toBe(rechner.start - 1);
    lauf(r, rechner, 120, 60);
    expect(r.stufe).toBe(rechner.start - 1);
  });

  it('nimmt weit unter dem Ziel zwei Stufen und endet bei der sparsamsten', () => {
    const r = neuerRegler(rechner);
    lauf(r, rechner, ANLAUF_S + 3 * FENSTER_S, 15);
    expect(r.stufe).toBe(rechner.start - 2);
    lauf(r, rechner, 200, 15);
    expect(r.stufe).toBe(0);
  });

  it('beginnt mit der gemerkten Stufe und zählt lange Pausen nicht', () => {
    const r = neuerRegler(handy, 1);
    expect(r.stufe).toBe(1);
    for (let i = 0; i < 100; i += 1) expect(zaehleBild(r, handy, 3)).toBe(false);
  });
});

describe('Schatten auf PowerVR', () => {
  it('erkennt die Grafik des Pixel 10', () => {
    expect(istPowerVr('ANGLE (Imagination Technologies, PowerVR D-Series DXT-48-1536, OpenGL ES 3.2)')).toBe(true);
    expect(istPowerVr('ANGLE (Qualcomm, Adreno (TM) 740, OpenGL ES 3.2)')).toBe(false);
  });
});
