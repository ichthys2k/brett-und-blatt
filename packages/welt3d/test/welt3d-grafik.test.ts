import { describe, expect, it } from 'vitest';
import { istPowerVr } from '../src/grafik/schatten';
import { ANLAUF_S, FENSTER_S, dprFuer, istSparGeraet, liesWahl, naechsteWahl, naechsterTakt, neuerRegler, taktFuer, zaehleBild, zielFuer, type Regler } from '../src/grafik/stufen';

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

  it('behält am Handy bei 32 Bildern die Stufe und begrenzt einmal auf 30', () => {
    const r = neuerRegler(handy);
    expect(lauf(r, handy, 120, 32)).toBe(1);
    expect(r.stufe).toBe(handy.start);
    expect(taktFuer('auto', { handy: true, schwach: false }, handy, r.gedrosselt)).toBe(30);
  });

  it('lässt flüssige Handys und den Rechner ohne Grenze', () => {
    const r = neuerRegler(handy);
    lauf(r, handy, 120, 60);
    expect(r.gedrosselt).toBe(false);
    const p = neuerRegler(rechner);
    lauf(p, rechner, 120, 30);
    expect(p.gedrosselt).toBe(false);
  });

  it('hält ein Fire-Tablet bei 30 Bildern und niedriger Stufe, auch nach gemerkter hoher', () => {
    const silk = 'Mozilla/5.0 (Linux; Android 11; KFTRWI) AppleWebKit/537.36 (KHTML, like Gecko) Silk/128.3 like Chrome/128.0 Safari/537.36';
    expect(istSparGeraet(silk, undefined)).toBe(true);
    expect(istSparGeraet('Mozilla/5.0 (Linux; Android 16; Pixel 10 Pro XL)', 8)).toBe(false);
    expect(istSparGeraet('Mozilla/5.0 (iPhone)', undefined)).toBe(false);
    const geraet = { handy: true, schwach: true, sparen: true };
    const ziel = zielFuer(geraet);
    const r = neuerRegler(ziel, 3);
    // Mit fester Grenze werden nie mehr als 30 Bilder gemessen, also geht es nicht hinauf.
    lauf(r, ziel, 120, 30);
    expect(r.stufe).toBe(0);
    expect(dprFuer(r.stufe, 1.5, true)).toBe(0.75);
    expect(taktFuer('auto', geraet, ziel, false)).toBe(30);
    expect(taktFuer('voll', geraet, ziel, false)).toBe(0);
    expect(taktFuer('sparsam', { handy: false, schwach: true }, rechner, false)).toBe(0);
  });

  it('gibt Bilder gleichmäßig im Takt frei', () => {
    for (const hz of [60, 90, 120]) {
      let faellig = 0;
      let bilder = 0;
      for (let i = 0; i < hz * 10; i += 1) {
        const naechste = naechsterTakt(faellig, 1000 + (i * 1000) / hz, 30);
        if (naechste === null) continue;
        faellig = naechste;
        bilder += 1;
      }
      expect(bilder).toBeGreaterThanOrEqual(298);
      expect(bilder).toBeLessThanOrEqual(302);
    }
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
