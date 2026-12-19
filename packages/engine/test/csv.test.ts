import { describe, expect, it } from 'vitest';
import { csvSafe } from '../src';

describe('csvSafe (SRV-C-11)', () => {
  it('stellt Formel-Anfängen ein Hochkomma voran', () => {
    for (const bad of ['=HYPERLINK("x")', '+1+1', '-2+3', '@SUM(A1)', '\tTab', '\rCR', '=1']) expect(csvSafe(bad)).toBe(`'${bad}`);
  });
  it('lässt Namen, Zahlen und Platzhalter in Ruhe', () => {
    for (const fine of ['Lea', '🦊 Fuchs', '-', '-3', '+1,5', '', '1-0', 'a=b']) expect(csvSafe(fine)).toBe(fine);
  });
});
