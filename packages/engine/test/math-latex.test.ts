import { describe, expect, it } from 'vitest';
import { checkTypedAnswer, latexToAnswer } from '../src';

/** Formeleditor → Antworttext (#1893): Jede Umwandlung muss von `checkTypedAnswer` wie die getippte Fassung verstanden werden. */
describe('latexToAnswer', () => {
  const cases: [string, string, string][] = [
    ['\\frac{3}{4}', '3/4', '0,75'],
    ['\\frac{1}{2}', '1/2', '2/4'],
    ['2x+3', '2x+3', '3+2x'],
    ['x^{2}-1', 'x^2-1', '(x-1)(x+1)'],
    ['x^2', 'x^2', 'x²'],
    ['\\frac{x+1}{2}', '(x+1)/2', '(x+1):2'],
    ['\\sqrt{2}', 'sqrt(2)', '√2'],
    ['\\left(a+b\\right)\\left(a-b\\right)', '(a+b)(a-b)', 'a²-b²'],
    ['-\\frac{2}{3}', '-2/3', '−2/3'],
    ['3{,}5', '3,5', '3,5'],
    ['12\\%', '12%', '12%'],
  ];
  for (const [latex, text, correct] of cases) {
    it(`${latex} → ${text}`, () => {
      expect(latexToAnswer(latex)).toBe(text);
      expect(checkTypedAnswer(latexToAnswer(latex)!, correct)).toBe(true);
    });
  }
  it('Malpunkt und Mal-Zeichen', () => {
    expect(latexToAnswer('3\\cdot 4')).toBe('3*4');
    expect(latexToAnswer('a\\times b')).toBe('a*b');
  });
  it('verschachtelte Brüche und Potenzen', () => {
    expect(latexToAnswer('\\frac{1}{\\frac{1}{2}}')).toBe('1/(1/2)');
    expect(latexToAnswer('x^{\\frac{1}{2}}')).toBe('x^(1/2)');
    expect(latexToAnswer('2^{10}')).toBe('2^10');
  });
  it('lehnt Unverstandenes ab', () => {
    for (const bad of ['', '  ', '\\int x', '\\frac{1}{}', '\\frac{}{2}', 'x_1', '\\sqrt[3]{8}', '\\pm 1', '\\placeholder{}+1', '\\frac{1', 'a}']) {
      expect(latexToAnswer(bad), bad).toBeNull();
    }
  });
  it('begrenzt die Länge', () => {
    expect(latexToAnswer('1+'.repeat(300))).toBeNull();
  });
});
