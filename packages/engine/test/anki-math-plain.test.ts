import { describe, expect, it } from 'vitest';
import { hasMath, mathToPlain, splitMath, texToPlain } from '../src';

describe('Formeln als Klartext (#1181)', () => {
  it('Brüche, gemischte Zahlen und Rechenzeichen', () => {
    expect(texToPlain('\\frac{3}{4}')).toBe('3/4');
    expect(texToPlain('2\\frac{1}{3}')).toBe('2 1/3');
    expect(texToPlain('\\frac{3 \\cdot 4}{12} = 1')).toBe('(3 · 4)/12 = 1');
    expect(texToPlain('\\tfrac12 + \\dfrac{1}{4}')).toBe('1/2 + 1/4');
    expect(texToPlain('\\left(\\frac{3}{4} - \\frac{1}{2}\\right) : \\frac{1}{8}')).toBe('(3/4 - 1/2) : 1/8');
    expect(texToPlain('a \\cdot (b + c) = a \\cdot b + a \\cdot c')).toBe('a · (b + c) = a · b + a · c');
    expect(texToPlain('x^2 + 10^{-3} \\le \\pi')).toBe('x² + 10⁻³ ≤ π');
    expect(texToPlain('15 \\text{ min}')).toBe('15 min');
    expect(texToPlain('\\frac{\\frac{2}{3}}{\\frac{4}{5}}')).toBe('(2/3)/(4/5)');
    expect(texToPlain('\\sqrt{16} = 4')).toBe('√16 = 4');
  });
  it('Text mit Formeln', () => {
    expect(mathToPlain('Wie viel ist \\(\\frac{1}{3}\\) von \\(\\frac{3}{5}\\)?')).toBe('Wie viel ist 1/3 von 3/5?');
    expect(mathToPlain('ohne Formel')).toBe('ohne Formel');
    expect(hasMath('\\(x\\)')).toBe(true);
    expect(splitMath('a \\[x^2\\] b')).toEqual([{ text: 'a ' }, { tex: 'x^2', display: true }, { text: ' b' }]);
    expect(splitMath('nur \\( offen')).toEqual([{ text: 'nur \\( offen' }]);
  });

  it('bleibt bei sehr vielen offenen Anfängen schnell (PKG-6)', () => {
    const start = Date.now();
    expect(splitMath('\\('.repeat(60_000))).toEqual([{ text: '\\('.repeat(60_000) }]);
    expect(Date.now() - start).toBeLessThan(500);
  });
});
