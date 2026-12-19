import { describe, expect, it } from 'vitest';
import { answerToolError, checkTypedAnswer, isFormulaTool, latexToAnswer, parseAnswerTool, suggestsFormula, toolField } from '../src';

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

describe('suggestsFormula (#1893)', () => {
  it('Terme, Gleichungen, Wurzeln und Hochzahlen brauchen den Editor', () => {
    for (const a of ['2x+3', '(a+b)^2', 'x=2', 'y = 2x + 3', '3\\sqrt{2}', '3√2', 'x²', 'a^2+2ab+b^2', '\\(x^2\\)']) expect(suggestsFormula(a), a).toBe(true);
  });
  it('Wörter, Zahlen und Größen nicht', () => {
    for (const a of ['Berlin', '3/4', '0,5', '12', '5 cm', '3 m', 'A', 'Das ist x', '25 %', '']) expect(suggestsFormula(a), a).toBe(false);
  });
  it('toolField', () => {
    expect(toolField(undefined, 'x²+1')).toEqual({ tool: 'formel()' });
    expect(toolField('waage(2; 3; 1; 5)', 'x²+1')).toEqual({ tool: 'waage(2; 3; 1; 5)' });
    expect(toolField(undefined, 'Paris')).toEqual({});
  });
  it('formel() ist ein gültiger Werkzeugaufruf, aber kein Antwort-Werkzeug', () => {
    expect(isFormulaTool('formel()')).toBe(true);
    expect(isFormulaTool('formel(1)')).toBe(false);
    expect(answerToolError('formel()')).toBeNull();
    expect(parseAnswerTool('formel()')).toBeNull();
  });
});
