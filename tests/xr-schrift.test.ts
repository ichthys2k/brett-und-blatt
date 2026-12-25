import { describe, expect, it } from 'vitest';
import { FLOOR_PX, LINE_FACTOR, fitText, wrapLine, wrapLines } from '../apps/xr/src/scene/text-fit';

/** Feste Breite je Zeichen: halbe Schriftgröße. */
const measure = (text: string, size: number) => text.length * size * 0.5;

describe('VR-Schrift mit Zeilenumbruch', () => {
  it('lässt kurze Zeilen in der Wunschgröße', () => {
    expect(fitText(['Hallo'], { width: 400, height: 100, size: 40 }, measure)).toEqual({ lines: ['Hallo'], size: 40 });
  });

  it('bricht lange Zeilen um, statt unlesbar klein zu werden', () => {
    const fit = fitText(['eins zwei drei vier fünf sechs'], { width: 300, height: 100, size: 40 }, measure);
    expect(fit.lines.length).toBeGreaterThan(1);
    expect(fit.size).toBeGreaterThanOrEqual(Math.round(40 * 0.68));
    expect(fit.lines.length * fit.size * LINE_FACTOR).toBeLessThanOrEqual(100);
    expect(fit.lines.every((l) => measure(l, fit.size) <= 300)).toBe(true);
    expect(fit.lines.join(' ')).toBe('eins zwei drei vier fünf sechs');
  });

  it('teilt ein überlanges Wort erst an der Untergrenze', () => {
    const word = 'Donaudampfschifffahrtsgesellschaft';
    expect(wrapLine(word, 200, 20, measure).join('')).toBe(word);
    expect(wrapLine(word, 200, 20, measure, false)).toEqual([word]);
  });

  it('schneidet auch im Notfall nichts ab', () => {
    const text = Array.from({ length: 60 }, (_, i) => `w${i}`).join(' ');
    const fit = fitText([text], { width: 200, height: 40, size: 30 }, measure);
    expect(fit.size).toBe(FLOOR_PX);
    expect(fit.lines.join(' ')).toBe(text);
  });

  it('behält Leerzeilen beim Umbrechen für wachsende Fenster', () => {
    expect(wrapLines(['a', '', 'b'], 100, 20, measure)).toEqual(['a', '', 'b']);
  });
});
